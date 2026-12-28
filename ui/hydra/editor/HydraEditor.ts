/**
 * HYDRA — Platform-Independent Graphical Editor Controller & Renderer (M3.1)
 *
 * Generates the complete 1200x760 RenderCommandBuffer, processes platform-
 * independent pointer/wheel/keyboard/timing events, owns canonical shared
 * A/B comparison, 64-op Undo/Redo, Mix/Tempo Locks, Preset Browser, inline
 * Numeric Entry, and Settings/UI Scaling, and emits DAW-compatible parameter
 * gesture events via `UiEventQueue`.
 *
 * ZERO DOM, browser, React, CSS, Web Audio, or filesystem dependencies.
 * Compiles strictly with `@geastack/compiler@1.0.101` for native VST3 VSTGUI.
 */

import { drawPresetHeader } from '../../warehouse/controls/PresetHeader';
import { drawToggleButton } from '../../warehouse/controls/ToggleButton';
import {
  UI_EVENT_PRESET_DELETE,
  UI_EVENT_PRESET_EXPORT,
  UI_EVENT_PRESET_IMPORT,
  UI_EVENT_PRESET_LOAD_USER,
  UI_EVENT_PRESET_RENAME,
  UI_EVENT_PRESET_SAVE,
  UI_EVENT_PRESET_SAVE_AS,
  UI_EVENT_SELECT_USER_PRESET,
  UiEventQueue,
} from '../../warehouse/core/UiEvents';
import { HIT_SHAPE_CIRCLE, HitRegionRegistry, HitTestResult } from '../../warehouse/interaction/HitTest';
import {
  computeVerticalDragDeltaNorm,
  computeWheelDeltaNorm,
  hasPointerModifier,
  isValidPointerCoord,
  KEY_BACKSPACE,
  KEY_DELETE,
  KEY_ENTER,
  KEY_ESCAPE,
  KEY_MOD_CTRL,
  KEY_MOD_META,
  KEY_MOD_SHIFT,
  POINTER_MOD_DOUBLE_CLICK,
  POINTER_MOD_SHIFT,
} from '../../warehouse/interaction/PointerState';
import {
  drawChassisFrame,
  drawEngravedDivider,
  drawHeaderFascia,
} from '../../warehouse/primitives/Panel';
import { RenderCommandBuffer } from '../../warehouse/rendering/RenderCommandBuffer';
import {
  WH_AMBER,
  WH_CHASSIS_BG,
  WH_ORANGE,
} from '../../warehouse/theme/WarehouseTheme';
import { drawHydraHeaderBranding } from '../components/HydraBrandMark';
import { drawHydraCharacterPanel } from '../components/HydraCharacterPanel';
import { drawHydraHeadConsole } from '../components/HydraHeadSelector';
import { drawHydraPerformancePanel } from '../components/HydraPerformancePanel';
import { drawHydraTapeTransport } from '../components/HydraTapeTransport';
import { HydraTooltipRenderer } from '../components/HydraTooltipRenderer';
import {
  BROWSER_VISIBLE_ROWS,
  countFilteredPresets,
  drawHeaderWorkflowControls,
  drawNumericEntryOverlay,
  drawPresetBrowserOverlay,
  drawSettingsOverlay,
} from '../components/HydraWorkflowOverlays';
import { HYDRA_FACTORY_PRESETS } from '../model/HydraFactoryPresets';
import {
  BROWSER_TEXT_NONE,
  BROWSER_TEXT_RENAME,
  BROWSER_TEXT_SAVE_AS,
  HYDRA_MAX_USER_PRESETS,
  HydraEditorState,
  PREF_FIELD_ALL,
  PREF_FIELD_ANIMATION,
  PREF_FIELD_CONTEXTUAL_HELP,
  PREF_FIELD_MIX_LOCK,
  PREF_FIELD_TEMPO_LOCK,
  PREF_FIELD_UI_SCALE,
  sanitizeUiScalePercent,
} from '../model/HydraEditorState';
import { HydraHelpEntry, resolveHydraHelp } from '../model/HydraHelpCatalog';
import {
  formatEditableNumericValue,
  NumericParseResult,
  parseHydraNumericInput,
} from '../model/HydraNumericParser';
import {
  getHydraParamDescriptor,
  toggleHeadBitInMask,
} from '../model/HydraParamCatalog';
import {
  HYDRA_PARAM_ACTIVE_HEADS,
  HYDRA_PARAM_BPM,
  HYDRA_PARAM_COUNT,
  HYDRA_PARAM_DELAY_ACTIVE,
  HYDRA_TAB_COUNT,
} from '../model/HydraParamIds';
import {
  HIST_OP_AB_COPY,
  HIST_OP_AB_SWITCH,
  HIST_OP_NUMERIC,
  HIST_OP_PARAM,
  HIST_OP_PRESET,
  HIST_OP_RESET,
  HIST_OP_WHEEL,
  HydraHistorySnapshot,
} from '../model/HydraWorkflowHistory';
import {
  BROWSER_H,
  BROWSER_W,
  BROWSER_X,
  BROWSER_Y,
  BYPASS_BTN_H,
  BYPASS_BTN_W,
  BYPASS_BTN_X,
  BYPASS_BTN_Y,
  DELAY_ENGAGE_H,
  DELAY_ENGAGE_W,
  DELAY_ENGAGE_X,
  DELAY_ENGAGE_Y,
  HEADER_H,
  HEADER_W,
  HEADER_X,
  HEADER_Y,
  HIT_AB_COPY,
  HIT_AB_SLOT,
  HIT_ANIM_TOGGLE,
  HIT_BYPASS_TOGGLE,
  HIT_ENUM_OPTION,
  HIT_HEAD_BIT,
  HIT_KNOB,
  HIT_KNOB_VALUE,
  HIT_LOCK_MIX,
  HIT_LOCK_TEMPO,
  HIT_NONE,
  HIT_NUMERIC_FIELD,
  HIT_OVERLAY_BACKDROP,
  HIT_PRESET_ACTION,
  HIT_PRESET_DISPLAY,
  HIT_PRESET_NEXT,
  HIT_PRESET_PREV,
  HIT_PRESET_ROW,
  HIT_PRESET_SEARCH,
  HIT_REDO,
  HIT_SCALE_OPTION,
  HIT_SETTINGS_BTN,
  HIT_SETTINGS_TOGGLE,
  HIT_TAB_SELECT,
  HIT_TAP_BUTTON,
  HIT_TOGGLE,
  HIT_UNDO,
  HYDRA_LOGICAL_HEIGHT,
  HYDRA_LOGICAL_WIDTH,
  PRESET_ACT_CANCEL_DEL,
  PRESET_ACT_CANCEL_TEXT,
  PRESET_ACT_CLOSE,
  PRESET_ACT_COMMIT_TEXT,
  PRESET_ACT_CONFIRM_DEL,
  PRESET_ACT_DELETE,
  PRESET_ACT_EXPORT,
  PRESET_ACT_IMPORT,
  PRESET_ACT_RENAME,
  PRESET_ACT_SAVE,
  PRESET_ACT_SAVE_AS,
  PRESET_ACT_SCROLL_DOWN,
  PRESET_ACT_SCROLL_UP,
  PRESET_BAR_H,
  PRESET_BAR_W,
  PRESET_BAR_X,
  PRESET_BAR_Y,
  PRESET_STEP_W,
} from './HydraLayout';

const KNOB_DRAG_SENSITIVITY_PX = 160.0;
const DOUBLE_CLICK_WINDOW_MS = 340.0;

function trimAscii(s: string): string {
  let start = 0;
  let end = s.length;
  while (start < end && s.charCodeAt(start) <= 32) start++;
  while (end > start && s.charCodeAt(end - 1) <= 32) end--;
  return s.slice(start, end);
}

export class HydraEditor {
  public state: HydraEditorState = new HydraEditorState();
  public commands: RenderCommandBuffer = new RenderCommandBuffer();
  public events: UiEventQueue = new UiEventQueue();
  public hits: HitRegionRegistry = new HitRegionRegistry();

  private tmpHit: HitTestResult = new HitTestResult();
  private tmpBefore: HydraHistorySnapshot = new HydraHistorySnapshot();
  private tmpAfter: HydraHistorySnapshot = new HydraHistorySnapshot();
  private tmpParse: NumericParseResult = new NumericParseResult();
  private tmpHelp: HydraHelpEntry = new HydraHelpEntry();
  private tooltipRenderer: HydraTooltipRenderer = new HydraTooltipRenderer();
  private stagedUserParams: Float64Array = new Float64Array(HYDRA_PARAM_COUNT);
  private ffiTextBuilder: string = '';

  constructor() {
    this.state.width = HYDRA_LOGICAL_WIDTH;
    this.state.height = HYDRA_LOGICAL_HEIGHT;
    this.renderFrame();
  }

  // =========================================================================
  // Host-facing Parameter API (DAW automation & bridge compatible)
  // =========================================================================

  public getParameterValue(paramId: number): number {
    return this.state.getParam(paramId);
  }

  public beginParameterGesture(paramId: number): void {
    this.events.pushBeginParam(paramId);
  }

  public setParameterValue(paramId: number, plainValue: number): number {
    const desc = getHydraParamDescriptor(paramId);
    if (!desc) return 0;
    const changed = this.state.setParamInternal(paramId, plainValue, true);
    if (changed !== 0) {
      this.events.pushChangeParam(paramId, this.state.getParam(paramId));
    }
    return changed;
  }

  public endParameterGesture(paramId: number): void {
    this.events.pushEndParam(paramId);
  }

  public resetParameterToDefault(paramId: number): number {
    const desc = getHydraParamDescriptor(paramId);
    if (!desc) return 0;
    this.state.captureHistorySnapshot(this.tmpBefore);
    this.events.pushBeginParam(paramId);
    const changed = this.state.setParamInternal(paramId, desc.defaultValue, true);
    this.events.pushResetParam(paramId, desc.defaultValue);
    this.events.pushChangeParam(paramId, desc.defaultValue);
    this.events.pushEndParam(paramId);
    if (changed !== 0) {
      this.state.captureHistorySnapshot(this.tmpAfter);
      this.state.history.recordOperation(
        HIST_OP_RESET,
        paramId,
        this.tmpBefore,
        this.tmpAfter,
        this.state.hostTimeMs
      );
    }
    return changed;
  }

  /**
   * Synchronizes host/engine state INTO the editor without emitting outgoing
   * UI events or pushing Undo history (prevents DAW automation pollution).
   */
  public syncHostParameter(paramId: number, plainValue: number): number {
    return this.state.setParamInternal(paramId, plainValue, false);
  }

  public applyParameterSnapshot(values: Float64Array, presetLabel: string = ''): void {
    this.state.applySnapshotArray(values, presetLabel);
  }

  public syncHostBypass(bypassed: boolean): void {
    const next = bypassed ? 1 : 0;
    if (this.state.bypassed !== next) {
      this.state.bypassed = next;
      this.state.resetAnimationClock();
      this.state.dirty.markFull(this.state.width, this.state.height);
    }
  }

  public syncHostRoutingState(routingState: number): void {
    const next = routingState | 0;
    if (next < 0 || next > 2) return;
    if (this.state.hostRoutingState !== next) {
      this.state.hostRoutingState = next;
      this.state.resetAnimationClock();
      this.state.dirty.markFull(this.state.width, this.state.height);
    }
  }

  public syncTransportTelemetry(
    bpm: number,
    playing: boolean,
    beatPhase: number,
    tapStatus: number,
    reverseClamped: boolean,
    reverseRequestedMs: number,
    reverseEffectiveMs: number
  ): void {
    let changed = false;
    if (Number.isFinite(bpm) && bpm >= 30 && bpm <= 300 && Math.abs(this.state.transportBpm - bpm) > 0.05) {
      this.state.transportBpm = bpm;
      this.state.params[HYDRA_PARAM_BPM] = bpm;
      if (this.state.activeSlot === 0) {
        this.state.slotAParams[HYDRA_PARAM_BPM] = bpm;
      } else {
        this.state.slotBParams[HYDRA_PARAM_BPM] = bpm;
      }
      changed = true;
    }
    const playInt = playing ? 1 : 0;
    if (this.state.transportPlaying !== playInt) {
      this.state.transportPlaying = playInt;
      changed = true;
    }
    if (Number.isFinite(beatPhase)) {
      this.state.transportBeatPhase = beatPhase;
    }
    if (this.state.tapStatus !== (tapStatus | 0)) {
      this.state.tapStatus = tapStatus | 0;
      changed = true;
    }
    const clampInt = reverseClamped ? 1 : 0;
    if (this.state.reverseClamped !== clampInt) {
      this.state.reverseClamped = clampInt;
      this.state.reverseRequestedMs = Number.isFinite(reverseRequestedMs) ? reverseRequestedMs : 0;
      this.state.reverseEffectiveMs = Number.isFinite(reverseEffectiveMs) ? reverseEffectiveMs : 0;
      changed = true;
    }
    if (changed) {
      this.state.dirty.markFull(this.state.width, this.state.height);
    }
  }

  public setAnimationPaused(paused: boolean): void {
    const next = paused ? 1 : 0;
    if (this.state.animationPaused !== next) {
      this.state.animationPaused = next;
      this.state.resetAnimationClock();
      this.state.dirty.markFull(this.state.width, this.state.height);
    }
  }

  // =========================================================================
  // M3.1 Shared Workflow API (A/B, Undo/Redo, Locks, Presets, Numeric, Scale)
  // =========================================================================

  public switchAbSlot(targetSlot: number): number {
    const next = targetSlot === 1 ? 1 : 0;
    if (next === this.state.activeSlot) return 0;
    this.cancelNumericEntry();
    this.state.captureHistorySnapshot(this.tmpBefore);
    if (this.state.switchAbSlot(next) === 0) return 0;
    this.state.captureHistorySnapshot(this.tmpAfter);
    this.state.history.recordOperation(
      HIST_OP_AB_SWITCH,
      -1,
      this.tmpBefore,
      this.tmpAfter,
      this.state.hostTimeMs
    );
    this.events.pushApplyParamBatch(HIST_OP_AB_SWITCH);
    this.events.pushAbStateChanged(this.state.activeSlot, 0);
    return 1;
  }

  public copyAbSlot(): number {
    this.cancelNumericEntry();
    this.state.captureHistorySnapshot(this.tmpBefore);
    this.state.copyActiveSlotToInactive();
    this.state.captureHistorySnapshot(this.tmpAfter);
    this.state.history.recordOperation(
      HIST_OP_AB_COPY,
      -1,
      this.tmpBefore,
      this.tmpAfter,
      this.state.hostTimeMs
    );
    this.events.pushAbStateChanged(this.state.activeSlot, 1);
    return 1;
  }

  public performUndo(): number {
    if (this.state.history.canUndo() === 0) return 0;
    this.cancelNumericEntry();
    this.state.history.isApplying = 1;
    const popped = this.state.history.popUndo(this.tmpAfter);
    if (popped !== 0) {
      this.state.restoreHistorySnapshot(this.tmpAfter);
      this.events.pushApplyParamBatch(100);
      this.events.pushAbStateChanged(this.state.activeSlot, 0);
    }
    this.state.history.isApplying = 0;
    return popped;
  }

  public performRedo(): number {
    if (this.state.history.canRedo() === 0) return 0;
    this.cancelNumericEntry();
    this.state.history.isApplying = 1;
    const popped = this.state.history.popRedo(this.tmpAfter);
    if (popped !== 0) {
      this.state.restoreHistorySnapshot(this.tmpAfter);
      this.events.pushApplyParamBatch(101);
      this.events.pushAbStateChanged(this.state.activeSlot, 0);
    }
    this.state.history.isApplying = 0;
    return popped;
  }

  private emitPrefsChanged(changedMask: number): void {
    const cleanMask = (changedMask & PREF_FIELD_ALL) !== 0 ? changedMask & PREF_FIELD_ALL : PREF_FIELD_ALL;
    const flags =
      (this.state.mixLock !== 0 ? 1 : 0) |
      (this.state.tempoLock !== 0 ? 2 : 0) |
      (this.state.animationPaused !== 0 ? 4 : 0) |
      (this.state.contextualHelp === 0 ? 8 : 0) |
      (cleanMask << 8);
    this.events.pushPrefsChanged(flags, this.state.uiScalePercent);
  }

  public toggleMixLock(): number {
    this.state.mixLock = this.state.mixLock !== 0 ? 0 : 1;
    this.emitPrefsChanged(PREF_FIELD_MIX_LOCK);
    this.state.dirty.markFull(this.state.width, this.state.height);
    return 1;
  }

  public toggleTempoLock(): number {
    this.state.tempoLock = this.state.tempoLock !== 0 ? 0 : 1;
    this.emitPrefsChanged(PREF_FIELD_TEMPO_LOCK);
    this.state.dirty.markFull(this.state.width, this.state.height);
    return 1;
  }

  public toggleAnimationPaused(): number {
    this.state.animationPaused = this.state.animationPaused !== 0 ? 0 : 1;
    this.state.resetAnimationClock();
    this.emitPrefsChanged(PREF_FIELD_ANIMATION);
    this.state.dirty.markFull(this.state.width, this.state.height);
    return 1;
  }

  public toggleContextualHelp(): number {
    const next = this.state.contextualHelp !== 0 ? 0 : 1;
    this.state.contextualHelp = next;
    this.state.tooltip.setEnabled(next);
    this.emitPrefsChanged(PREF_FIELD_CONTEXTUAL_HELP);
    this.state.dirty.markFull(this.state.width, this.state.height);
    return 1;
  }

  public syncHostContextualHelp(enabled: number): void {
    const next = enabled !== 0 ? 1 : 0;
    this.state.contextualHelp = next;
    if (this.state.tooltip.setEnabled(next) !== 0) {
      this.state.dirty.markFull(this.state.width, this.state.height);
    }
  }

  public setPreferenceStatus(msg: string, failed: number): void {
    const nextFailed = failed !== 0 ? 1 : 0;
    const nextMsg =
      nextFailed !== 0
        ? msg.length > 0
          ? msg
          : 'Preference applied for this session only. Unable to save settings.'
        : '';
    if (this.state.prefSaveFailed === nextFailed && this.state.prefStatusMsg === nextMsg) {
      return;
    }
    this.state.prefSaveFailed = nextFailed;
    this.state.prefStatusMsg = nextMsg;
    this.state.dirty.markFull(this.state.width, this.state.height);
  }

  public dismissTooltip(): number {
    const wasVisible = this.state.tooltip.dismiss();
    if (wasVisible !== 0) {
      this.state.dirty.markFull(this.state.width, this.state.height);
    }
    return wasVisible;
  }

  public setUiScalePercent(scalePercent: number): number {
    const clean = sanitizeUiScalePercent(scalePercent);
    const prev = this.state.uiScalePercent;
    if (clean === prev && this.state.prefSaveFailed === 0) return 0;
    this.state.uiScalePercent = clean;
    this.state.tooltip.clearAll();
    if (clean !== prev) {
      this.events.pushSetUiScale(clean);
    }
    this.emitPrefsChanged(PREF_FIELD_UI_SCALE);
    this.state.dirty.markFull(this.state.width, this.state.height);
    return 1;
  }

  /** Syncs persisted preferences from host without emitting events or touching Undo history. */
  public syncHostPreferences(
    mixLock: number,
    tempoLock: number,
    uiScalePercent: number,
    animPaused: number,
    contextualHelp: number = 1
  ): void {
    this.state.mixLock = mixLock !== 0 ? 1 : 0;
    this.state.tempoLock = tempoLock !== 0 ? 1 : 0;
    this.state.uiScalePercent = sanitizeUiScalePercent(uiScalePercent);
    this.state.animationPaused = animPaused !== 0 ? 1 : 0;
    this.state.contextualHelp = contextualHelp !== 0 ? 1 : 0;
    this.state.tooltip.setEnabled(this.state.contextualHelp);
    this.state.resetAnimationClock();
    this.state.dirty.markFull(this.state.width, this.state.height);
  }

  /** Applies a factory preset with single Undo entry and active Mix/Tempo Locks. */
  public recallFactoryPreset(factoryIndex: number): number {
    this.cancelNumericEntry();
    this.state.captureHistorySnapshot(this.tmpBefore);
    this.state.applyPresetIndex(factoryIndex);
    this.state.captureHistorySnapshot(this.tmpAfter);
    this.state.history.recordOperation(
      HIST_OP_PRESET,
      -1,
      this.tmpBefore,
      this.tmpAfter,
      this.state.hostTimeMs
    );
    this.events.pushSelectPreset(this.state.presetIndex);
    if (this.state.mixLock !== 0 || this.state.tempoLock !== 0) {
      this.events.pushApplyParamBatch(HIST_OP_PRESET);
    }
    this.events.pushAbStateChanged(this.state.activeSlot, 0);
    return 1;
  }

  /**
   * Applies a host-loaded user preset (or imported preset) through the shared engine,
   * honoring Mix Lock & Tempo Lock and recording a single Undo entry.
   */
  public applyHostUserPreset(
    values: Float64Array,
    userIndex: number,
    presetLabel: string,
    respectLocks: boolean,
    recordHistory: boolean
  ): number {
    this.cancelNumericEntry();
    if (recordHistory) {
      this.state.captureHistorySnapshot(this.tmpBefore);
    }
    this.state.applyUserPresetSnapshot(values, userIndex, presetLabel, respectLocks);
    if (recordHistory) {
      this.state.captureHistorySnapshot(this.tmpAfter);
      this.state.history.recordOperation(
        HIST_OP_PRESET,
        -1,
        this.tmpBefore,
        this.tmpAfter,
        this.state.hostTimeMs
      );
      this.events.pushApplyParamBatch(HIST_OP_PRESET);
      this.events.pushAbStateChanged(this.state.activeSlot, 0);
    }
    return 1;
  }

  public openNumericEntry(paramId: number, centerX: number, centerY: number): number {
    const desc = getHydraParamDescriptor(paramId);
    if (!desc) return 0;
    this.state.tooltip.clearAll();
    this.state.browserOpen = 0;
    this.state.settingsOpen = 0;
    this.state.numericParamId = paramId;
    this.state.numericText = formatEditableNumericValue(paramId, this.state.getParam(paramId));
    this.state.numericBoxX = centerX;
    this.state.numericBoxY = centerY;
    this.state.numericBoxW = 86;
    this.state.numericErrorUntilMs = 0;
    this.state.dirty.markFull(this.state.width, this.state.height);
    return 1;
  }

  public cancelNumericEntry(): number {
    if (this.state.numericParamId < 0) return 0;
    this.state.numericParamId = -1;
    this.state.numericText = '';
    this.state.numericErrorUntilMs = 0;
    this.state.dirty.markFull(this.state.width, this.state.height);
    return 1;
  }

  public commitNumericEntry(): number {
    const pid = this.state.numericParamId;
    if (pid < 0) return 0;
    const ok = parseHydraNumericInput(pid, this.state.numericText, this.tmpParse);
    if (ok === 0 || this.tmpParse.valid === 0) {
      this.state.numericErrorUntilMs = this.state.hostTimeMs + 900.0;
      this.state.dirty.markFull(this.state.width, this.state.height);
      return 0;
    }
    this.state.captureHistorySnapshot(this.tmpBefore);
    this.beginParameterGesture(pid);
    const changed = this.setParameterValue(pid, this.tmpParse.value);
    this.endParameterGesture(pid);
    if (changed !== 0) {
      this.state.captureHistorySnapshot(this.tmpAfter);
      this.state.history.recordOperation(
        HIST_OP_NUMERIC,
        pid,
        this.tmpBefore,
        this.tmpAfter,
        this.state.hostTimeMs
      );
    }
    this.state.numericParamId = -1;
    this.state.numericText = '';
    this.state.numericErrorUntilMs = 0;
    this.state.dirty.markFull(this.state.width, this.state.height);
    return 1;
  }

  public closeAllOverlays(): void {
    let changed = false;
    if (this.state.tooltip.clearAll() !== 0) {
      changed = true;
    }
    if (this.state.browserOpen !== 0) {
      this.state.browserOpen = 0;
      this.state.browserSearchFocused = 0;
      this.state.browserTextMode = BROWSER_TEXT_NONE;
      this.state.browserConfirmDeleteIdx = -1;
      changed = true;
    }
    if (this.state.settingsOpen !== 0) {
      this.state.settingsOpen = 0;
      changed = true;
    }
    if (this.state.numericParamId >= 0) {
      this.cancelNumericEntry();
      changed = true;
    }
    if (changed) {
      this.state.dirty.markFull(this.state.width, this.state.height);
    }
  }

  /** Documented focus-loss policy: safely cancels open numeric/text entry and hides tooltips. */
  public onFocusLost(): number {
    let changed = 0;
    if (this.state.tooltip.clearAll() !== 0) {
      changed = 1;
    }
    if (this.state.hoverKind !== HIT_NONE) {
      this.state.hoverKind = HIT_NONE;
      this.state.hoverTargetId = -1;
      this.state.hoverAux = 0;
      changed = 1;
    }
    if (this.state.numericParamId >= 0) {
      this.cancelNumericEntry();
      changed = 1;
    }
    if (this.state.browserSearchFocused !== 0) {
      this.state.browserSearchFocused = 0;
      changed = 1;
    }
    if (this.state.browserTextMode !== BROWSER_TEXT_NONE) {
      this.state.browserTextMode = BROWSER_TEXT_NONE;
      changed = 1;
    }
    if (changed !== 0) {
      this.state.dirty.markFull(this.state.width, this.state.height);
    }
    return changed;
  }

  // =========================================================================
  // Native Flat-FFI Helper Builders (GeaStack C++20 Bridge)
  // =========================================================================

  public ffiTextClear(): void {
    this.ffiTextBuilder = '';
  }

  public ffiTextPushChar(charCode: number): void {
    const c = charCode | 0;
    if (c >= 32 && c <= 126 && this.ffiTextBuilder.length < 96) {
      this.ffiTextBuilder = this.ffiTextBuilder + String.fromCharCode(c);
    }
  }

  public ffiTextCommit(targetKind: number, index: number): void {
    const idx = index | 0;
    const text = this.ffiTextBuilder;
    this.ffiTextBuilder = '';
    if (targetKind === 0 && idx >= 0 && idx < HYDRA_MAX_USER_PRESETS) {
      this.state.userPresetNames[idx] = text;
    } else if (targetKind === 1 && idx >= 0 && idx < HYDRA_MAX_USER_PRESETS) {
      this.state.userPresetCategories[idx] = text.length > 0 ? text : 'User';
    } else if (targetKind === 2) {
      this.state.slotAPresetName = text;
      if (this.state.activeSlot === 0) this.state.presetName = text;
    } else if (targetKind === 3) {
      this.state.slotBPresetName = text;
      if (this.state.activeSlot === 1) this.state.presetName = text;
    } else if (targetKind === 4) {
      this.state.setBrowserStatus(text, 2400.0);
    } else if (targetKind === 5) {
      this.state.presetName = text;
      if (this.state.activeSlot === 0) this.state.slotAPresetName = text;
      else this.state.slotBPresetName = text;
    } else if (targetKind === 6) {
      this.setPreferenceStatus(text, idx);
    }
    this.state.dirty.markFull(this.state.width, this.state.height);
  }

  public ffiStageUserParam(paramId: number, value: number): void {
    const id = paramId | 0;
    if (id >= 0 && id < HYDRA_PARAM_COUNT) {
      this.stagedUserParams[id] = value;
    }
  }

  public ffiCommitStagedUserPreset(userIndex: number, respectLocks: number, recordHistory: number): number {
    const label =
      userIndex >= 0 && userIndex < this.state.userPresetCount
        ? this.state.userPresetNames[userIndex]
        : this.state.presetName;
    return this.applyHostUserPreset(
      this.stagedUserParams,
      userIndex,
      label,
      respectLocks !== 0,
      recordHistory !== 0
    );
  }

  public tick(nowMs: number): number {
    const animChanged = this.state.advanceAnimation(nowMs);
    let extra = 0;
    if (this.state.tooltip.tick(nowMs) !== 0) {
      extra = 1;
    }
    if (this.state.tapFlashUntilMs > 0 && nowMs >= this.state.tapFlashUntilMs) {
      this.state.tapFlashUntilMs = 0;
      extra = 1;
    }
    if (this.state.numericErrorUntilMs > 0 && nowMs >= this.state.numericErrorUntilMs) {
      this.state.numericErrorUntilMs = 0;
      extra = 1;
    }
    if (this.state.browserStatusUntilMs > 0 && nowMs >= this.state.browserStatusUntilMs) {
      this.state.browserStatusUntilMs = 0;
      this.state.browserStatusMsg = '';
      extra = 1;
    }
    if (extra !== 0) {
      this.state.dirty.markFull(this.state.width, this.state.height);
      return 1;
    }
    return animChanged;
  }

  // =========================================================================
  // Platform-Independent Keyboard Input (Numeric Entry, Search, Focused Undo)
  // =========================================================================

  public onKeyDown(keyCode: number, charCode: number, modifiers: number): number {
    if (this.state.tooltip.dismiss() !== 0) {
      this.state.dirty.markFull(this.state.width, this.state.height);
    }
    const code = keyCode | 0;
    const ch = charCode | 0;
    const mods = modifiers | 0;
    const hasCtrlOrMeta = (mods & (KEY_MOD_CTRL | KEY_MOD_META)) !== 0;
    const hasShift = (mods & KEY_MOD_SHIFT) !== 0;

    // 1. Active Inline Numeric Parameter Entry
    if (this.state.numericParamId >= 0) {
      if (code === KEY_ENTER) {
        this.commitNumericEntry();
        return 1;
      }
      if (code === KEY_ESCAPE) {
        this.cancelNumericEntry();
        return 1;
      }
      if (code === KEY_BACKSPACE || code === KEY_DELETE) {
        if (this.state.numericText.length > 0) {
          this.state.numericText = this.state.numericText.slice(0, this.state.numericText.length - 1);
          this.state.dirty.markFull(this.state.width, this.state.height);
        }
        return 1;
      }
      if (!hasCtrlOrMeta && ch >= 32 && ch <= 126 && this.state.numericText.length < 18) {
        this.state.numericText = this.state.numericText + String.fromCharCode(ch);
        this.state.numericErrorUntilMs = 0;
        this.state.dirty.markFull(this.state.width, this.state.height);
        return 1;
      }
      return 0;
    }

    // 2. Active Browser Save As / Rename Inline Text Input
    if (this.state.browserOpen !== 0 && this.state.browserTextMode !== BROWSER_TEXT_NONE) {
      if (code === KEY_ENTER) {
        this.commitBrowserTextPrompt();
        return 1;
      }
      if (code === KEY_ESCAPE) {
        this.state.browserTextMode = BROWSER_TEXT_NONE;
        this.state.browserTextBuffer = '';
        this.state.dirty.markFull(this.state.width, this.state.height);
        return 1;
      }
      if (code === KEY_BACKSPACE || code === KEY_DELETE) {
        if (this.state.browserTextBuffer.length > 0) {
          this.state.browserTextBuffer = this.state.browserTextBuffer.slice(
            0,
            this.state.browserTextBuffer.length - 1
          );
          this.state.dirty.markFull(this.state.width, this.state.height);
        }
        return 1;
      }
      if (!hasCtrlOrMeta && ch >= 32 && ch <= 126 && this.state.browserTextBuffer.length < 40) {
        this.state.browserTextBuffer = this.state.browserTextBuffer + String.fromCharCode(ch);
        this.state.dirty.markFull(this.state.width, this.state.height);
        return 1;
      }
      return 0;
    }

    // 3. Active Browser Search Filter Input
    if (this.state.browserOpen !== 0 && this.state.browserSearchFocused !== 0) {
      if (code === KEY_ESCAPE) {
        if (this.state.browserSearch.length > 0) {
          this.state.browserSearch = '';
          this.state.browserScroll = 0;
        } else {
          this.closeAllOverlays();
        }
        this.state.dirty.markFull(this.state.width, this.state.height);
        return 1;
      }
      if (code === KEY_BACKSPACE || code === KEY_DELETE) {
        if (this.state.browserSearch.length > 0) {
          this.state.browserSearch = this.state.browserSearch.slice(
            0,
            this.state.browserSearch.length - 1
          );
          this.state.browserScroll = 0;
          this.state.dirty.markFull(this.state.width, this.state.height);
        }
        return 1;
      }
      if (!hasCtrlOrMeta && ch >= 32 && ch <= 126 && this.state.browserSearch.length < 32) {
        this.state.browserSearch = this.state.browserSearch + String.fromCharCode(ch);
        this.state.browserScroll = 0;
        this.state.dirty.markFull(this.state.width, this.state.height);
        return 1;
      }
      return 0;
    }

    // 4. Escape dismisses open overlays
    if (code === KEY_ESCAPE && (this.state.browserOpen !== 0 || this.state.settingsOpen !== 0)) {
      this.closeAllOverlays();
      return 1;
    }

    // 5. Safe focused Undo / Redo shortcuts (never steal Spacebar or DAW transport!)
    if (hasCtrlOrMeta) {
      const lowerCh = ch >= 65 && ch <= 90 ? ch + 32 : ch;
      const lowerKey = code >= 65 && code <= 90 ? code + 32 : code;
      if (lowerCh === 122 || lowerKey === 122) {
        // Ctrl/Cmd+Z or Ctrl/Cmd+Shift+Z
        if (hasShift) {
          this.performRedo();
        } else {
          this.performUndo();
        }
        return 1;
      }
      if ((lowerCh === 121 || lowerKey === 121) && !hasShift) {
        // Ctrl/Cmd+Y
        this.performRedo();
        return 1;
      }
    }

    return 0;
  }

  private commitBrowserTextPrompt(): void {
    const cleaned = trimAscii(this.state.browserTextBuffer);
    if (cleaned.length === 0) {
      this.state.setBrowserStatus('NAME REQUIRED', 1800.0);
      return;
    }
    this.state.pendingHostText = cleaned;
    const mode = this.state.browserTextMode;
    const targetIdx = this.state.browserTextTargetUserIdx;
    this.state.browserTextMode = BROWSER_TEXT_NONE;
    this.state.browserTextBuffer = '';
    this.state.browserTextTargetUserIdx = -1;
    if (mode === BROWSER_TEXT_SAVE_AS) {
      this.events.pushPresetAction(UI_EVENT_PRESET_SAVE_AS, -1);
    } else if (mode === BROWSER_TEXT_RENAME && targetIdx >= 0) {
      this.events.pushPresetAction(UI_EVENT_PRESET_RENAME, targetIdx);
    }
    this.state.dirty.markFull(this.state.width, this.state.height);
  }

  private stepUnifiedPreset(delta: number): void {
    const fCount = HYDRA_FACTORY_PRESETS.length;
    const total = this.state.getTotalPresetCount();
    if (total <= 0) return;
    let nextUnified = (this.state.getUnifiedPresetSlotIndex() + delta) % total;
    if (nextUnified < 0) nextUnified += total;
    if (nextUnified < fCount) {
      this.recallFactoryPreset(nextUnified);
    } else {
      const userIdx = nextUnified - fCount;
      this.events.pushPresetAction(UI_EVENT_SELECT_USER_PRESET, userIdx);
    }
  }

  // =========================================================================
  // Platform-Independent Pointer & Wheel Interaction
  // =========================================================================

  public onPointerDown(x: number, y: number, modifiers: number, nowMs: number): number {
    if (!isValidPointerCoord(x, y)) return 0;
    this.state.hostTimeMs = nowMs;

    const tipDismissed = this.state.tooltip.dismiss();
    if (tipDismissed !== 0) {
      this.state.dirty.markFull(this.state.width, this.state.height);
    }

    if (this.hits.hitTest(x, y, this.tmpHit) === 0) {
      this.cancelNumericEntry();
      this.state.pressKind = HIT_NONE;
      return tipDismissed !== 0 ? 1 : 0;
    }

    const kind = this.tmpHit.kind;
    const targetId = this.tmpHit.targetId;
    const aux = this.tmpHit.aux;

    // Clicking outside an active numeric input safely cancels it
    if (this.state.numericParamId >= 0 && kind !== HIT_NUMERIC_FIELD) {
      this.cancelNumericEntry();
    }

    const isDblClick =
      hasPointerModifier(modifiers, POINTER_MOD_DOUBLE_CLICK) ||
      (kind === this.state.lastClickKind &&
        targetId === this.state.lastClickTargetId &&
        nowMs - this.state.lastClickTimeMs <= DOUBLE_CLICK_WINDOW_MS &&
        nowMs >= this.state.lastClickTimeMs);

    this.state.lastClickTimeMs = nowMs;
    this.state.lastClickKind = kind;
    this.state.lastClickTargetId = targetId;

    this.state.pressKind = kind;
    this.state.pressTargetId = targetId;
    this.state.pressAux = aux;

    if (kind === HIT_OVERLAY_BACKDROP) {
      this.closeAllOverlays();
      return 1;
    }

    if (kind === HIT_NUMERIC_FIELD) {
      return 1;
    }

    if (kind === HIT_KNOB_VALUE) {
      if (isDblClick) {
        const cx = (aux >> 12) & 0xfff;
        const cy = aux & 0xfff;
        this.openNumericEntry(targetId, cx, cy);
        this.state.lastClickKind = HIT_NONE;
        this.state.lastClickTargetId = -1;
        this.state.lastClickTimeMs = -10000;
      }
      return 1;
    }

    if (kind === HIT_AB_SLOT) {
      return this.switchAbSlot(targetId);
    }

    if (kind === HIT_AB_COPY) {
      return this.copyAbSlot();
    }

    if (kind === HIT_UNDO) {
      return this.performUndo();
    }

    if (kind === HIT_REDO) {
      return this.performRedo();
    }

    if (kind === HIT_LOCK_MIX) {
      return this.toggleMixLock();
    }

    if (kind === HIT_LOCK_TEMPO) {
      return this.toggleTempoLock();
    }

    if (kind === HIT_PRESET_DISPLAY) {
      const opening = this.state.browserOpen === 0;
      this.closeAllOverlays();
      if (opening) {
        this.state.browserOpen = 1;
        this.state.browserSearchFocused = 0;
        this.state.browserTextMode = BROWSER_TEXT_NONE;
        this.state.browserConfirmDeleteIdx = -1;
      }
      this.state.dirty.markFull(this.state.width, this.state.height);
      return 1;
    }

    if (kind === HIT_SETTINGS_BTN) {
      const opening = this.state.settingsOpen === 0;
      this.closeAllOverlays();
      if (opening) {
        this.state.settingsOpen = 1;
      }
      this.state.dirty.markFull(this.state.width, this.state.height);
      return 1;
    }

    if (kind === HIT_SCALE_OPTION) {
      this.setUiScalePercent(targetId);
      return 1;
    }

    if (kind === HIT_SETTINGS_TOGGLE) {
      if (targetId === 0) {
        this.toggleMixLock();
      } else if (targetId === 1) {
        this.toggleTempoLock();
      } else if (targetId === 2) {
        this.toggleAnimationPaused();
      } else if (targetId === 3) {
        this.toggleContextualHelp();
      }
      return 1;
    }

    if (kind === HIT_PRESET_SEARCH) {
      this.state.browserSearchFocused = 1;
      this.state.browserTextMode = BROWSER_TEXT_NONE;
      this.state.browserConfirmDeleteIdx = -1;
      this.state.dirty.markFull(this.state.width, this.state.height);
      return 1;
    }

    if (kind === HIT_PRESET_ROW) {
      this.state.browserSearchFocused = 0;
      this.state.browserConfirmDeleteIdx = -1;
      this.state.browserTextMode = BROWSER_TEXT_NONE;
      if (aux === 0) {
        this.recallFactoryPreset(targetId);
      } else {
        this.events.pushPresetAction(UI_EVENT_PRESET_LOAD_USER, targetId);
      }
      this.state.browserOpen = 0;
      this.state.dirty.markFull(this.state.width, this.state.height);
      return 1;
    }

    if (kind === HIT_PRESET_ACTION) {
      this.state.browserSearchFocused = 0;
      if (aux === PRESET_ACT_CLOSE) {
        this.closeAllOverlays();
      } else if (aux === PRESET_ACT_SAVE) {
        if (this.state.presetIsUser !== 0) {
          this.state.pendingHostText = this.state.presetName;
          this.events.pushPresetAction(UI_EVENT_PRESET_SAVE, this.state.presetIndex);
        } else {
          // Factory presets are read-only -> prompt Save As with safe default name
          this.state.browserTextMode = BROWSER_TEXT_SAVE_AS;
          this.state.browserTextBuffer = this.state.presetName + ' Copy';
          this.state.browserTextTargetUserIdx = -1;
          this.state.browserConfirmDeleteIdx = -1;
        }
      } else if (aux === PRESET_ACT_SAVE_AS) {
        this.state.browserTextMode = BROWSER_TEXT_SAVE_AS;
        this.state.browserTextBuffer =
          this.state.presetIsUser !== 0 ? this.state.presetName + ' 2' : this.state.presetName + ' User';
        this.state.browserTextTargetUserIdx = -1;
        this.state.browserConfirmDeleteIdx = -1;
      } else if (aux === PRESET_ACT_IMPORT) {
        this.events.pushPresetAction(UI_EVENT_PRESET_IMPORT, -1);
      } else if (aux === PRESET_ACT_EXPORT) {
        this.state.pendingHostText = this.state.presetName;
        this.events.pushPresetAction(UI_EVENT_PRESET_EXPORT, this.state.presetIsUser !== 0 ? this.state.presetIndex : -1);
      } else if (aux === PRESET_ACT_RENAME && targetId >= 0 && targetId < this.state.userPresetCount) {
        this.state.browserTextMode = BROWSER_TEXT_RENAME;
        this.state.browserTextBuffer = this.state.userPresetNames[targetId];
        this.state.browserTextTargetUserIdx = targetId;
        this.state.browserConfirmDeleteIdx = -1;
      } else if (aux === PRESET_ACT_DELETE && targetId >= 0 && targetId < this.state.userPresetCount) {
        this.state.browserConfirmDeleteIdx = targetId;
        this.state.browserTextMode = BROWSER_TEXT_NONE;
      } else if (aux === PRESET_ACT_CONFIRM_DEL && targetId >= 0 && targetId < this.state.userPresetCount) {
        this.state.browserConfirmDeleteIdx = -1;
        this.events.pushPresetAction(UI_EVENT_PRESET_DELETE, targetId);
      } else if (aux === PRESET_ACT_CANCEL_DEL) {
        this.state.browserConfirmDeleteIdx = -1;
      } else if (aux === PRESET_ACT_COMMIT_TEXT) {
        this.commitBrowserTextPrompt();
      } else if (aux === PRESET_ACT_CANCEL_TEXT) {
        this.state.browserTextMode = BROWSER_TEXT_NONE;
        this.state.browserTextBuffer = '';
      } else if (aux === PRESET_ACT_SCROLL_UP) {
        if (this.state.browserScroll > 0) this.state.browserScroll -= 1;
      } else if (aux === PRESET_ACT_SCROLL_DOWN) {
        const total = countFilteredPresets(this.state);
        if (this.state.browserScroll + BROWSER_VISIBLE_ROWS < total) {
          this.state.browserScroll += 1;
        }
      }
      this.state.dirty.markFull(this.state.width, this.state.height);
      return 1;
    }

    if (kind === HIT_KNOB) {
      if (isDblClick) {
        this.resetParameterToDefault(targetId);
        this.state.dragKind = HIT_NONE;
        this.state.dragParamId = -1;
        this.state.history.dragActive = 0;
        this.state.lastClickKind = HIT_NONE;
        this.state.lastClickTargetId = -1;
        this.state.lastClickTimeMs = -10000;
        return 1;
      }
      this.state.dragKind = HIT_KNOB;
      this.state.dragParamId = targetId;
      this.state.dragStartY = y;
      this.state.dragLastY = y;
      this.state.dragFine = hasPointerModifier(modifiers, POINTER_MOD_SHIFT) ? 1 : 0;
      this.state.captureHistorySnapshot(this.state.history.dragBefore);
      this.state.history.dragActive = 1;
      this.state.history.dragParamId = targetId;
      this.beginParameterGesture(targetId);
      this.state.dirty.markFull(this.state.width, this.state.height);
      return 1;
    }

    if (kind === HIT_TOGGLE) {
      this.state.captureHistorySnapshot(this.tmpBefore);
      const cur = this.state.getParam(targetId);
      const next = cur >= 0.5 ? 0.0 : 1.0;
      this.beginParameterGesture(targetId);
      const changed = this.state.setParamInternal(targetId, next, true);
      this.events.pushInstantParam(targetId, next);
      this.endParameterGesture(targetId);
      if (changed !== 0) {
        this.state.captureHistorySnapshot(this.tmpAfter);
        this.state.history.recordOperation(HIST_OP_PARAM, targetId, this.tmpBefore, this.tmpAfter, nowMs);
      }
      return 1;
    }

    if (kind === HIT_HEAD_BIT) {
      const curMask = this.state.getParam(HYDRA_PARAM_ACTIVE_HEADS);
      const nextMask = toggleHeadBitInMask(curMask, aux);
      if (nextMask !== curMask) {
        this.state.captureHistorySnapshot(this.tmpBefore);
        this.beginParameterGesture(HYDRA_PARAM_ACTIVE_HEADS);
        this.state.setParamInternal(HYDRA_PARAM_ACTIVE_HEADS, nextMask, true);
        this.events.pushInstantParam(HYDRA_PARAM_ACTIVE_HEADS, nextMask);
        this.endParameterGesture(HYDRA_PARAM_ACTIVE_HEADS);
        this.state.captureHistorySnapshot(this.tmpAfter);
        this.state.history.recordOperation(
          HIST_OP_PARAM,
          HYDRA_PARAM_ACTIVE_HEADS,
          this.tmpBefore,
          this.tmpAfter,
          nowMs
        );
      } else {
        this.state.dirty.markFull(this.state.width, this.state.height);
      }
      return 1;
    }

    if (kind === HIT_TAP_BUTTON) {
      this.state.tapFlashUntilMs = nowMs + 120.0;
      this.events.pushTapTempo();
      this.state.dirty.markFull(this.state.width, this.state.height);
      return 1;
    }

    if (kind === HIT_PRESET_PREV || kind === HIT_PRESET_NEXT) {
      const delta = kind === HIT_PRESET_NEXT ? 1 : -1;
      this.stepUnifiedPreset(delta);
      return 1;
    }

    if (kind === HIT_BYPASS_TOGGLE) {
      this.state.bypassed = this.state.bypassed !== 0 ? 0 : 1;
      this.state.resetAnimationClock();
      this.events.pushToggleBypass(this.state.bypassed);
      this.state.dirty.markFull(this.state.width, this.state.height);
      return 1;
    }

    if (kind === HIT_TAB_SELECT) {
      if (aux >= 0 && aux < HYDRA_TAB_COUNT && this.state.activeTab !== aux) {
        this.state.activeTab = aux;
      }
      this.state.dirty.markFull(this.state.width, this.state.height);
      return 1;
    }

    if (kind === HIT_ENUM_OPTION) {
      const prev = this.state.getParam(targetId);
      if (Math.round(prev) !== aux) {
        this.state.captureHistorySnapshot(this.tmpBefore);
        this.beginParameterGesture(targetId);
        this.state.setParamInternal(targetId, aux, true);
        this.events.pushInstantParam(targetId, aux);
        this.endParameterGesture(targetId);
        this.state.captureHistorySnapshot(this.tmpAfter);
        this.state.history.recordOperation(HIST_OP_PARAM, targetId, this.tmpBefore, this.tmpAfter, nowMs);
      } else {
        this.state.dirty.markFull(this.state.width, this.state.height);
      }
      return 1;
    }

    if (kind === HIT_ANIM_TOGGLE) {
      return this.toggleAnimationPaused();
    }

    return 0;
  }

  public onPointerMove(x: number, y: number, modifiers: number, nowMs: number = -1.0): number {
    if (!isValidPointerCoord(x, y)) return 0;
    if (Number.isFinite(nowMs) && nowMs >= 0.0) {
      this.state.hostTimeMs = nowMs;
    }

    if (this.state.dragKind === HIT_KNOB && this.state.dragParamId >= 0) {
      this.state.tooltip.dismiss();
      const dy = y - this.state.dragLastY;
      this.state.dragLastY = y;
      if (Math.abs(y - this.state.dragStartY) > 3.0) {
        this.state.lastClickKind = HIT_NONE;
        this.state.lastClickTargetId = -1;
        this.state.lastClickTimeMs = -10000;
      }
      const isFine = hasPointerModifier(modifiers, POINTER_MOD_SHIFT);
      this.state.dragFine = isFine ? 1 : 0;
      const desc = getHydraParamDescriptor(this.state.dragParamId);
      if (!desc) return 0;
      const deltaNorm = computeVerticalDragDeltaNorm(dy, KNOB_DRAG_SENSITIVITY_PX, isFine);
      if (Math.abs(deltaNorm) > 1e-9) {
        const curNorm = desc.normalize(this.state.getParam(this.state.dragParamId));
        const nextVal = desc.denormalize(curNorm + deltaNorm);
        this.setParameterValue(this.state.dragParamId, nextVal);
      }
      return 1;
    }

    const hit = this.hits.hitTest(x, y, this.tmpHit);
    const nextKind = hit !== 0 ? this.tmpHit.kind : HIT_NONE;
    const nextTarget = hit !== 0 ? this.tmpHit.targetId : -1;
    const nextAux = hit !== 0 ? this.tmpHit.aux : 0;
    const nextRegion = hit !== 0 ? this.tmpHit.regionIndex : -1;

    let ax = 0.0;
    let ay = 0.0;
    let aw = 0.0;
    let ah = 0.0;
    let hasHelp = 0;
    if (hit !== 0 && this.state.numericParamId < 0) {
      if (this.tmpHit.shape === HIT_SHAPE_CIRCLE) {
        const r = this.tmpHit.w;
        const topPad = nextKind === HIT_KNOB ? (r >= 38.0 ? 22.0 : r >= 30.0 ? 16.0 : 14.0) : 0.0;
        const botPad = nextKind === HIT_KNOB ? (r >= 38.0 ? 15.0 : 12.0) : 0.0;
        ax = this.tmpHit.x - r;
        ay = this.tmpHit.y - r - topPad;
        aw = r * 2.0;
        ah = r * 2.0 + topPad + botPad;
      } else {
        ax = this.tmpHit.x;
        ay = this.tmpHit.y;
        aw = this.tmpHit.w;
        ah = this.tmpHit.h;
      }
      hasHelp = resolveHydraHelp(this.state, nextKind, nextTarget, nextAux, this.tmpHelp);
    }

    const tipDirty = this.state.tooltip.updateHoverTarget(
      nextKind,
      nextTarget,
      nextAux,
      nextRegion,
      ax,
      ay,
      aw,
      ah,
      nowMs,
      hasHelp
    );

    const hoverChanged =
      nextKind !== this.state.hoverKind ||
      nextTarget !== this.state.hoverTargetId ||
      nextAux !== this.state.hoverAux;

    if (hoverChanged || tipDirty !== 0) {
      this.state.hoverKind = nextKind;
      this.state.hoverTargetId = nextTarget;
      this.state.hoverAux = nextAux;
      this.state.dirty.markFull(this.state.width, this.state.height);
      return 1;
    }
    return 0;
  }

  public onPointerUp(): number {
    let changed = 0;
    if (this.state.dragKind === HIT_KNOB && this.state.dragParamId >= 0) {
      this.endParameterGesture(this.state.dragParamId);
      if (this.state.history.dragActive !== 0) {
        this.state.captureHistorySnapshot(this.tmpAfter);
        this.state.history.recordOperation(
          HIST_OP_PARAM,
          this.state.history.dragParamId,
          this.state.history.dragBefore,
          this.tmpAfter,
          this.state.hostTimeMs
        );
        this.state.history.dragActive = 0;
        this.state.history.dragParamId = -1;
      }
      this.state.dragKind = HIT_NONE;
      this.state.dragParamId = -1;
      this.state.dragFine = 0;
      changed = 1;
    }
    if (this.state.pressKind !== HIT_NONE) {
      this.state.pressKind = HIT_NONE;
      this.state.pressTargetId = -1;
      this.state.pressAux = 0;
      changed = 1;
    }
    if (changed !== 0) {
      this.state.dirty.markFull(this.state.width, this.state.height);
    }
    return changed;
  }

  public onPointerLeave(): void {
    // Keep active knob drag alive when pointer capture leaves the canvas!
    if (this.state.dragKind !== HIT_NONE) return;
    const tipCleared = this.state.tooltip.clearAll();
    if (this.state.hoverKind !== HIT_NONE || tipCleared !== 0) {
      this.state.hoverKind = HIT_NONE;
      this.state.hoverTargetId = -1;
      this.state.hoverAux = 0;
      this.state.dirty.markFull(this.state.width, this.state.height);
    }
  }

  public onWheel(x: number, y: number, deltaY: number, modifiers: number): number {
    if (!isValidPointerCoord(x, y)) return 0;

    if (this.state.tooltip.dismiss() !== 0) {
      this.state.dirty.markFull(this.state.width, this.state.height);
    }

    // Scroll open Preset Browser list when wheel occurs over browser
    if (
      this.state.browserOpen !== 0 &&
      x >= BROWSER_X &&
      x <= BROWSER_X + BROWSER_W &&
      y >= BROWSER_Y &&
      y <= BROWSER_Y + BROWSER_H
    ) {
      const total = countFilteredPresets(this.state);
      const maxScroll = total > BROWSER_VISIBLE_ROWS ? total - BROWSER_VISIBLE_ROWS : 0;
      if (deltaY > 0 && this.state.browserScroll < maxScroll) {
        this.state.browserScroll += 1;
        this.state.dirty.markFull(this.state.width, this.state.height);
      } else if (deltaY < 0 && this.state.browserScroll > 0) {
        this.state.browserScroll -= 1;
        this.state.dirty.markFull(this.state.width, this.state.height);
      }
      return 1;
    }

    if (this.hits.hitTest(x, y, this.tmpHit) === 0) return 0;
    if (this.tmpHit.kind !== HIT_KNOB) return 0;

    const paramId = this.tmpHit.targetId;
    const desc = getHydraParamDescriptor(paramId);
    if (!desc) return 0;
    const isFine = hasPointerModifier(modifiers, POINTER_MOD_SHIFT);
    const deltaNorm = computeWheelDeltaNorm(deltaY, isFine);
    if (deltaNorm === 0.0) return 0;

    this.state.captureHistorySnapshot(this.tmpBefore);
    const curNorm = desc.normalize(this.state.getParam(paramId));
    const nextVal = desc.denormalize(curNorm + deltaNorm);
    this.beginParameterGesture(paramId);
    const changed = this.setParameterValue(paramId, nextVal);
    this.endParameterGesture(paramId);
    if (changed !== 0) {
      this.state.captureHistorySnapshot(this.tmpAfter);
      this.state.history.recordOperation(
        HIST_OP_WHEEL,
        paramId,
        this.tmpBefore,
        this.tmpAfter,
        this.state.hostTimeMs
      );
    }
    return 1;
  }

  // =========================================================================
  // Full Portable Vector Frame Rendering
  // =========================================================================

  public renderFrame(): number {
    const cmd = this.commands;
    const hits = this.hits;
    const st = this.state;

    cmd.reset();
    hits.reset();

    // 1. Bolted Warm Industrial Aluminum Chassis Frame (with outer dark steel lip)
    drawChassisFrame(cmd, st.width, st.height, WH_CHASSIS_BG);

    // 2. Integrated Full-Width Header Fascia
    drawHeaderFascia(cmd, 6, 6, st.width - 12, HEADER_Y + HEADER_H - 4);
    drawHydraHeaderBranding(cmd, HEADER_X + 18, HEADER_Y + 4);

    // M3.1 Header Utility Bay: A / B / Copy, Undo / Redo, Settings gear
    drawHeaderWorkflowControls(cmd, hits, st);

    // Preset Header with tactile Prev/Next Steppers + clickable Preset Browser window
    const hoverPrev = st.hoverKind === HIT_PRESET_PREV;
    const hoverNext = st.hoverKind === HIT_PRESET_NEXT;
    const hoverDisp = st.hoverKind === HIT_PRESET_DISPLAY;
    const pressPrev = st.pressKind === HIT_PRESET_PREV;
    const pressNext = st.pressKind === HIT_PRESET_NEXT;
    hits.addRect(HIT_PRESET_PREV, 0, 0, PRESET_BAR_X, PRESET_BAR_Y, PRESET_STEP_W, PRESET_BAR_H);
    hits.addRect(
      HIT_PRESET_DISPLAY,
      0,
      0,
      PRESET_BAR_X + PRESET_STEP_W + 4,
      PRESET_BAR_Y,
      PRESET_BAR_W - (PRESET_STEP_W + 4) * 2,
      PRESET_BAR_H
    );
    hits.addRect(
      HIT_PRESET_NEXT,
      0,
      0,
      PRESET_BAR_X + PRESET_BAR_W - PRESET_STEP_W,
      PRESET_BAR_Y,
      PRESET_STEP_W,
      PRESET_BAR_H
    );
    drawPresetHeader(
      cmd,
      PRESET_BAR_X,
      PRESET_BAR_Y,
      PRESET_BAR_W,
      PRESET_BAR_H,
      st.getUnifiedPresetSlotIndex(),
      st.getTotalPresetCount(),
      st.presetName,
      st.presetModified !== 0,
      hoverPrev,
      hoverNext,
      pressPrev,
      pressNext,
      hoverDisp,
      st.browserOpen !== 0
    );

    // Master Echo Relay (delayActive) & Global Clickless Bypass switches
    const echoOn = st.getParam(HYDRA_PARAM_DELAY_ACTIVE) >= 0.5;
    const echoHover = st.hoverKind === HIT_TOGGLE && st.hoverTargetId === HYDRA_PARAM_DELAY_ACTIVE;
    const echoPress = st.pressKind === HIT_TOGGLE && st.pressTargetId === HYDRA_PARAM_DELAY_ACTIVE;
    hits.addRect(HIT_TOGGLE, HYDRA_PARAM_DELAY_ACTIVE, 0, DELAY_ENGAGE_X, DELAY_ENGAGE_Y, DELAY_ENGAGE_W, DELAY_ENGAGE_H);
    drawToggleButton(
      cmd,
      DELAY_ENGAGE_X,
      DELAY_ENGAGE_Y,
      DELAY_ENGAGE_W,
      DELAY_ENGAGE_H,
      echoOn ? 'ECHO ON' : 'ECHO OFF',
      echoOn,
      echoHover,
      echoPress,
      WH_ORANGE,
      9.2,
      false,
      true
    );

    const bypassOn = st.bypassed !== 0;
    const bypassHover = st.hoverKind === HIT_BYPASS_TOGGLE;
    const bypassPress = st.pressKind === HIT_BYPASS_TOGGLE;
    hits.addRect(HIT_BYPASS_TOGGLE, 0, 0, BYPASS_BTN_X, BYPASS_BTN_Y, BYPASS_BTN_W, BYPASS_BTN_H);
    drawToggleButton(
      cmd,
      BYPASS_BTN_X,
      BYPASS_BTN_Y,
      BYPASS_BTN_W,
      BYPASS_BTN_H,
      bypassOn ? 'BYPASSED' : 'ACTIVE',
      bypassOn,
      bypassHover,
      bypassPress,
      WH_AMBER,
      9.2,
      false,
      true
    );

    // 3. Central Recessed Tape Transport Visualization
    drawHydraTapeTransport(cmd, hits, st);

    // 4. Right Head Matrix & Tempo Console
    drawHydraHeadConsole(cmd, hits, st);

    // Full-width machined chassis groove separating upper transport deck from lower controls
    drawEngravedDivider(cmd, 16, 362, st.width - 16, 362, false);

    // 5. Lower-Left Primary Performance Controls
    drawHydraPerformancePanel(cmd, hits, st);

    // 6. Lower-Right Character Bay
    drawHydraCharacterPanel(cmd, hits, st);

    // 7. M3.1 Topmost Overlays (drawn last so hit-testing resolves top-down first!)
    if (st.browserOpen !== 0) {
      drawPresetBrowserOverlay(cmd, hits, st);
    } else if (st.settingsOpen !== 0) {
      drawSettingsOverlay(cmd, hits, st);
    } else if (st.numericParamId >= 0) {
      drawNumericEntryOverlay(cmd, hits, st);
    }

    // 8. M3.3.2 Contextual Help Tooltip (pure visual overlay, zero hit regions)
    this.tooltipRenderer.draw(cmd, st, hits);

    st.dirty.clear();
    return cmd.count;
  }

  public getHeaderWidth(): number {
    return HEADER_W;
  }
}
