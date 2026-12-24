/**
 * HYDRA — Web Host Bridge (Single Shared Audio Engine Runtime)
 *
 * Connects the platform-independent `HydraEditor` to the existing single
 * `AudioContext` + `AudioWorkletNode` (`hydra-processor.js` + `hydra_dsp.wasm`)
 * owned by `host/web/main.js`.
 *
 * Strictly enforces:
 * - Zero duplicate AudioContext or AudioWorkletNode instantiation.
 * - Zero feedback loops (host -> editor uses `syncHostParameter`, which never emits UiEvents).
 * - Exact compatibility with `host/web/presetSerialization.js` (v1/v2 JSON).
 */

import {
  UI_EVENT_CHANGE_PARAM,
  UI_EVENT_RESET_PARAM_DEFAULT,
  UI_EVENT_SELECT_PRESET,
  UI_EVENT_SET_PARAM_INSTANT,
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

export class HydraWebBridge {
  private editor: HydraEditor;
  private runtime: HydraWebRuntime;
  private unsubscribe: (() => void) | null = null;
  private syncingFromEditor = false;

  constructor(editor: HydraEditor, runtime: HydraWebRuntime) {
    this.editor = editor;
    this.runtime = runtime;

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

  public dispose(): void {
    if (this.unsubscribe) {
      this.unsubscribe();
      this.unsubscribe = null;
    }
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

  /**
   * Drains all pending user gestures from `editor.events` and forwards them
   * to the shared AudioWorklet runtime without creating feedback loops.
   */
  public flushEditorEvents(): number {
    const q = this.editor.events;
    const count = q.count;
    if (count === 0) return 0;

    this.syncingFromEditor = true;
    try {
      for (let i = 0; i < count; i++) {
        const evType = q.types[i];
        const idA = q.idA[i];
        const valA = q.valA[i];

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
        } else if (evType === UI_EVENT_SELECT_PRESET) {
          const snapshot = this.exportEditorControlState();
          this.runtime.applyControlState(snapshot, this.editor.state.presetName);
        } else if (evType === UI_EVENT_TOGGLE_BYPASS) {
          this.runtime.setBypass(valA >= 0.5);
        }
      }
    } finally {
      q.clear();
      this.syncingFromEditor = false;
    }

    return count;
  }
}
