/**
 * HYDRA — Web Host Bridge (Single Shared Audio Engine Runtime)
 *
 * Connects the platform-independent `HydraEditor` to the existing single
 * `AudioContext` + `AudioWorkletNode` (`hydra-processor.js` + `hydra_dsp.wasm`)
 * owned by `host/web/main.js`, plus the M3.1 Web host preset/preferences adapter.
 *
 * Strictly enforces:
 * - Zero duplicate AudioContext or AudioWorkletNode instantiation.
 * - Zero feedback loops (host -> editor uses `syncHostParameter`, which never emits UiEvents).
 * - Exact compatibility with `host/web/presetSerialization.js` (v1/v2 JSON).
 * - Zero duplicate workflow engine logic (A/B, Undo/Redo, Locks, Numeric Entry live in `HydraEditor`).
 */

import {
  UI_EVENT_AB_STATE_CHANGED,
  UI_EVENT_APPLY_PARAM_BATCH,
  UI_EVENT_CHANGE_PARAM,
  UI_EVENT_PREFS_CHANGED,
  UI_EVENT_PRESET_DELETE,
  UI_EVENT_PRESET_EXPORT,
  UI_EVENT_PRESET_IMPORT,
  UI_EVENT_PRESET_LOAD_USER,
  UI_EVENT_PRESET_RENAME,
  UI_EVENT_PRESET_SAVE,
  UI_EVENT_PRESET_SAVE_AS,
  UI_EVENT_RESET_PARAM_DEFAULT,
  UI_EVENT_SELECT_PRESET,
  UI_EVENT_SELECT_USER_PRESET,
  UI_EVENT_SET_PARAM_INSTANT,
  UI_EVENT_SET_UI_SCALE,
  UI_EVENT_TOGGLE_BYPASS,
  UI_EVENT_TRIGGER_TAP_TEMPO,
} from '../../../ui/warehouse/core/UiEvents';
import { HydraEditor } from '../../../ui/hydra/editor/HydraEditor';
import {
  findHydraParamIdByKey,
  getHydraParamDescriptor,
  HYDRA_PARAM_CATALOG,
} from '../../../ui/hydra/model/HydraParamCatalog';
import { HYDRA_PARAM_COUNT, HYDRA_PARAM_RESET } from '../../../ui/hydra/model/HydraParamIds';
import {
  controlStateToFloatArray,
  sanitizeDownloadFilename,
  serializePortablePresetJson,
  WebPresetStore,
  WebUserPreferences,
} from './WebPresetStore';

export interface HydraTransportTelemetry {
  bpm?: number;
  playing?: boolean;
  musicalPos?: number;
  barIndex?: number;
  beatIndex?: number;
  num?: number;
  reverseClamped?: boolean;
  reverseRequestedMs?: number;
  reverseEffectiveMs?: number;
  tapTempo?: {
    status?: number;
    estimatedBpm?: number;
    tapCount?: number;
    confidence?: number;
  };
  midiClock?: {
    syncStatus?: number;
    estimatedBpm?: number;
    estimatedJitterMs?: number;
    phaseErrorBeats?: number;
    tempoSource?: number;
  };
}

export interface HydraRuntimeSnapshot {
  audioStarted: boolean;
  workletReady?: boolean;
  audioContextState?: string;
  connected: boolean;
  bypassed: boolean;
  playing: boolean;
  repeatEnabled: boolean;
  micActive: boolean;
  recording: boolean;
  lowPowerMode: boolean;
  loadedFileName: string;
  statusMessage: string;
  statusState: string;
  actionFeedback: string;
  latencyReport: string;
  tempoSource: number;
  midiInputs: Array<{ id: string; name: string }>;
  selectedMidiInputId: string;
  controlState: Record<string, number>;
}

export interface HydraWebRuntime {
  getSnapshot(): HydraRuntimeSnapshot;
  startAudio(): Promise<void>;
  toggleConnect(): Promise<boolean>;
  setBypass(enabled: boolean): void;
  resetDsp(): Promise<void>;
  loadAudioFile(file: File): Promise<void>;
  playAudio(): Promise<void>;
  stopAudio(): void;
  toggleRepeat(): boolean;
  toggleMicInput(): Promise<boolean>;
  toggleLiveRecording(): Promise<{ active: boolean; downloadUrl?: string; fileName?: string }>;
  runOfflineRender(): Promise<{ downloadUrl?: string; fileName?: string }>;
  runStressTest(): Promise<void>;
  setParamByKey(key: string, value: number): void;
  applyControlState(controlState: Record<string, number>, presetLabel?: string): void;
  exportPresetJson(): void;
  importPresetFile(file: File): Promise<void>;
  triggerTapTempo(): void;
  resetTapTempo(): void;
  setTempoSource(source: number): void;
  transportCommand(cmd: 'transportPlay' | 'transportPause' | 'transportStop' | 'transportReset'): void;
  selectMidiInput(id: string): void;
  resetMidiClock(): void;
  subscribe(listener: HydraRuntimeListener): () => void;
}

export interface HydraRuntimeListener {
  onParamChange?: (key: string, value: number) => void;
  onControlStateApplied?: (controlState: Record<string, number>, label?: string) => void;
  onBypassChange?: (bypassed: boolean) => void;
  onTelemetry?: (data: HydraTransportTelemetry) => void;
  onStateChange?: (snapshot: HydraRuntimeSnapshot) => void;
}

export interface HydraWebBridgeHooks {
  presetStore?: WebPresetStore;
  onScaleChanged?: (scalePercent: number) => void;
  onAnimationPausedChanged?: (paused: boolean) => void;
  onRequestImportFile?: (onTextLoaded: (jsonText: string) => void) => void;
  onRequestRepaint?: () => void;
}

export class HydraWebBridge {
  private editor: HydraEditor;
  private runtime: HydraWebRuntime;
  private presetStore: WebPresetStore;
  private hooks: HydraWebBridgeHooks;
  private unsubscribe: (() => void) | null = null;
  private syncingFromEditor = false;
  private pendingFailedPrefMask = 0;

  constructor(editor: HydraEditor, runtime: HydraWebRuntime, hooks: HydraWebBridgeHooks = {}) {
    this.editor = editor;
    this.runtime = runtime;
    this.hooks = hooks;
    this.presetStore = hooks.presetStore || new WebPresetStore();

    // Load persisted Web preferences & user presets into the shared editor
    const prefs = this.presetStore.loadPreferences();
    this.editor.syncHostPreferences(
      prefs.mixLock ? 1 : 0,
      prefs.tempoLock ? 1 : 0,
      prefs.uiScalePercent,
      prefs.animationPaused ? 1 : 0,
      prefs.contextualHelp ? 1 : 0
    );
    this.syncUserPresetListIntoEditor();

    // Initial pull from the single shared host runtime (zero events emitted)
    const snap = runtime.getSnapshot();
    this.syncControlStateIntoEditor(snap.controlState, '');
    this.editor.syncHostBypass(snap.bypassed);
    this.editor.syncHostRoutingState(!snap.audioStarted ? 1 : snap.connected ? 0 : 2);

    this.unsubscribe = runtime.subscribe({
      onParamChange: (key, value) => {
        if (this.syncingFromEditor) return;
        const id = findHydraParamIdByKey(key);
        if (id >= 0 && id !== HYDRA_PARAM_RESET) {
          this.editor.syncHostParameter(id, value);
        }
      },
      onControlStateApplied: (controlState, label) => {
        if (this.syncingFromEditor) return;
        this.syncControlStateIntoEditor(controlState, label || 'Imported Preset');
      },
      onBypassChange: (bypassed) => {
        if (this.syncingFromEditor) return;
        this.editor.syncHostBypass(bypassed);
      },
      onStateChange: (nextSnap) => {
        this.editor.syncHostRoutingState(!nextSnap.audioStarted ? 1 : nextSnap.connected ? 0 : 2);
      },
      onTelemetry: (data) => {
        this.editor.syncTransportTelemetry(
          Number(data.bpm ?? this.editor.state.transportBpm),
          Boolean(data.playing),
          Number(data.musicalPos ?? 0),
          Number(data.tapTempo?.status ?? 0),
          Boolean(data.reverseClamped),
          Number(data.reverseRequestedMs ?? 0),
          Number(data.reverseEffectiveMs ?? 0)
        );
      },
    });
  }

  public getPresetStore(): WebPresetStore {
    return this.presetStore;
  }

  public dispose(): void {
    if (this.unsubscribe) {
      this.unsubscribe();
      this.unsubscribe = null;
    }
  }

  public syncUserPresetListIntoEditor(): void {
    const list = this.presetStore.list();
    const st = this.editor.state;
    const n = Math.min(list.length, st.userPresetNames.length);
    st.userPresetCount = n;
    for (let i = 0; i < n; i++) {
      st.userPresetNames[i] = list[i].name;
      st.userPresetCategories[i] = list[i].category || 'User';
    }
    st.dirty.markFull(st.width, st.height);
  }

  public syncControlStateIntoEditor(controlState: Record<string, number>, presetLabel: string): void {
    const arr = new Float64Array(HYDRA_PARAM_COUNT);
    for (let i = 0; i < HYDRA_PARAM_COUNT; i++) {
      const desc = HYDRA_PARAM_CATALOG[i];
      const raw = controlState[desc.key];
      arr[i] = typeof raw === 'number' && Number.isFinite(raw) ? raw : desc.defaultValue;
    }
    this.editor.applyParameterSnapshot(arr, presetLabel);
  }

  public exportEditorControlState(): Record<string, number> {
    const out: Record<string, number> = {};
    for (let i = 0; i < HYDRA_PARAM_COUNT; i++) {
      if (i === HYDRA_PARAM_RESET) continue;
      const desc = HYDRA_PARAM_CATALOG[i];
      out[desc.key] = this.editor.getParameterValue(i);
    }
    return out;
  }

  public importPresetJsonText(jsonText: string): boolean {
    const res = this.presetStore.importJsonText(jsonText);
    if (res.index < 0 || !res.record) {
      this.editor.state.setBrowserStatus(res.status, 2400);
      this.hooks.onRequestRepaint?.();
      return false;
    }
    this.syncUserPresetListIntoEditor();
    const arr = controlStateToFloatArray(res.record.engineParams);
    this.editor.applyHostUserPreset(arr, res.index, res.record.name, true, true);
    this.editor.state.setBrowserStatus(res.status, 2400);
    this.flushEditorEvents();
    this.hooks.onRequestRepaint?.();
    return true;
  }

  private triggerBrowserJsonExport(presetName: string, engineParams: Record<string, number>): void {
    const json = serializePortablePresetJson({
      name: presetName,
      category: 'User',
      author: '',
      description: '',
      engineParams,
    });
    if (typeof document !== 'undefined' && typeof URL !== 'undefined' && typeof Blob !== 'undefined') {
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${sanitizeDownloadFilename(presetName)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  }

  /**
   * Drains all pending user gestures from `editor.events` and forwards them
   * to the shared AudioWorklet runtime & Web preset/preferences adapter without feedback loops.
   */
  public flushEditorEvents(): number {
    const q = this.editor.events;
    const count = q.count;
    if (count === 0) return 0;

    // Copy current queue before clearing so re-entrant events (e.g. loading user preset) are handled cleanly
    const evTypes = new Int32Array(count);
    const evIdA = new Int32Array(count);
    const evIdB = new Int32Array(count);
    const evValA = new Float64Array(count);
    for (let i = 0; i < count; i++) {
      evTypes[i] = q.types[i];
      evIdA[i] = q.idA[i];
      evIdB[i] = q.idB[i];
      evValA[i] = q.valA[i];
    }
    q.clear();

    let batchAppliedThisFlush = false;
    this.syncingFromEditor = true;
    try {
      for (let i = 0; i < count; i++) {
        const evType = evTypes[i];
        const idA = evIdA[i];
        const idB = evIdB[i];
        const valA = evValA[i];

        if (
          evType === UI_EVENT_CHANGE_PARAM ||
          evType === UI_EVENT_SET_PARAM_INSTANT ||
          evType === UI_EVENT_RESET_PARAM_DEFAULT
        ) {
          const desc = getHydraParamDescriptor(idA);
          if (desc && idA !== HYDRA_PARAM_RESET) {
            this.runtime.setParamByKey(desc.key, valA);
          }
        } else if (evType === UI_EVENT_TRIGGER_TAP_TEMPO) {
          this.runtime.triggerTapTempo();
        } else if (evType === UI_EVENT_SELECT_PRESET || evType === UI_EVENT_APPLY_PARAM_BATCH) {
          if (!batchAppliedThisFlush) {
            const snapshot = this.exportEditorControlState();
            this.runtime.applyControlState(snapshot, this.editor.state.presetName);
            batchAppliedThisFlush = true;
          }
        } else if (evType === UI_EVENT_TOGGLE_BYPASS) {
          this.runtime.setBypass(valA >= 0.5);
        } else if (evType === UI_EVENT_AB_STATE_CHANGED) {
          // A/B state is already tracked live in editor.state; no audio thread call needed here.
        } else if (evType === UI_EVENT_PRESET_SAVE || evType === UI_EVENT_PRESET_SAVE_AS) {
          const desiredName = this.editor.state.pendingHostText || this.editor.state.presetName;
          const overwriteIdx = evType === UI_EVENT_PRESET_SAVE ? idA : -1;
          const snapshot = this.exportEditorControlState();
          const saved = this.presetStore.savePreset(desiredName, snapshot, overwriteIdx);
          this.syncUserPresetListIntoEditor();
          if (saved.index >= 0 && saved.record) {
            const arr = controlStateToFloatArray(saved.record.engineParams);
            this.editor.applyHostUserPreset(arr, saved.index, saved.record.name, false, false);
          }
          this.editor.state.setBrowserStatus(saved.status, 2400);
        } else if (evType === UI_EVENT_PRESET_LOAD_USER || evType === UI_EVENT_SELECT_USER_PRESET) {
          const rec = this.presetStore.getPreset(idA);
          if (rec) {
            const arr = controlStateToFloatArray(rec.engineParams);
            this.editor.applyHostUserPreset(arr, idA, rec.name, true, true);
            const snapshot = this.exportEditorControlState();
            this.runtime.applyControlState(snapshot, rec.name);
            this.editor.state.setBrowserStatus(`LOADED: ${rec.name}`, 2000);
            batchAppliedThisFlush = true;
          }
        } else if (evType === UI_EVENT_PRESET_RENAME) {
          const newName = this.editor.state.pendingHostText;
          const res = this.presetStore.renamePreset(idA, newName);
          this.syncUserPresetListIntoEditor();
          if (res.index >= 0 && res.name) {
            if (this.editor.state.presetIsUser !== 0 && this.editor.state.presetIndex === idA) {
              this.editor.state.presetIndex = res.index;
              this.editor.state.presetName = res.name;
              if (this.editor.state.activeSlot === 0) {
                this.editor.state.slotAPresetIndex = res.index;
                this.editor.state.slotAPresetName = res.name;
              } else {
                this.editor.state.slotBPresetIndex = res.index;
                this.editor.state.slotBPresetName = res.name;
              }
            }
          }
          this.editor.state.setBrowserStatus(res.status, 2400);
        } else if (evType === UI_EVENT_PRESET_DELETE) {
          const res = this.presetStore.deletePreset(idA);
          this.syncUserPresetListIntoEditor();
          if (res.ok && this.editor.state.presetIsUser !== 0) {
            if (this.editor.state.presetIndex === idA) {
              this.editor.state.presetIsUser = 0;
              this.editor.state.presetIndex = 0;
              this.editor.state.presetModified = 1;
            } else if (this.editor.state.presetIndex > idA) {
              this.editor.state.presetIndex -= 1;
            }
          }
          this.editor.state.setBrowserStatus(res.status, 2400);
        } else if (evType === UI_EVENT_PRESET_IMPORT) {
          if (this.hooks.onRequestImportFile) {
            this.hooks.onRequestImportFile((jsonText) => {
              this.importPresetJsonText(jsonText);
            });
          }
        } else if (evType === UI_EVENT_PRESET_EXPORT) {
          const name = this.editor.state.pendingHostText || this.editor.state.presetName;
          const snapshot = this.exportEditorControlState();
          this.triggerBrowserJsonExport(name, snapshot);
          this.editor.state.setBrowserStatus('EXPORTED JSON', 2000);
        } else if (evType === UI_EVENT_SET_UI_SCALE) {
          this.hooks.onScaleChanged?.(idA);
        } else if (evType === UI_EVENT_PREFS_CHANGED) {
          const mixLock = (idA & 1) !== 0;
          const tempoLock = (idA & 2) !== 0;
          const animationPaused = (idA & 4) !== 0;
          const contextualHelp = (idA & 8) === 0;
          const rawMask = (idA >>> 8) & 31;
          const changedMask = rawMask !== 0 ? rawMask : 31;
          const effectiveMask = changedMask | this.pendingFailedPrefMask;
          const patch: Partial<WebUserPreferences> = {};
          if ((effectiveMask & 1) !== 0) patch.mixLock = mixLock;
          if ((effectiveMask & 2) !== 0) patch.tempoLock = tempoLock;
          if ((effectiveMask & 4) !== 0) patch.animationPaused = animationPaused;
          if ((effectiveMask & 8) !== 0) patch.contextualHelp = contextualHelp;
          if ((effectiveMask & 16) !== 0) patch.uiScalePercent = idB;
          const saved = this.presetStore.updatePreferences(patch);
          if (saved) {
            this.pendingFailedPrefMask = 0;
            this.editor.setPreferenceStatus('', 0);
          } else {
            this.pendingFailedPrefMask = effectiveMask;
            this.editor.setPreferenceStatus(
              'Preference applied for this session only. Unable to save settings.',
              1
            );
          }
          if ((changedMask & 4) !== 0) {
            this.hooks.onAnimationPausedChanged?.(animationPaused);
          }
        }
      }
    } finally {
      this.syncingFromEditor = false;
    }

    // Drain any follow-up events queued during preset load (e.g. AB_STATE_CHANGED)
    if (this.editor.events.count > 0) {
      this.editor.events.clear();
    }

    return count;
  }
}
