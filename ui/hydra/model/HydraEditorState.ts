/**
 * HYDRA — Platform-Independent Editor State Model (M3.1)
 *
 * Holds the complete canonical parameter values, dual A/B comparison slots,
 * 64-op Undo/Redo history, Mix Lock & Tempo Lock state, User Preset browser
 * metadata, inline Numeric Entry state, Settings/UI Scale state, host
 * telemetry, pointer drag state, and mechanically coherent tape transport
 * animation angles.
 *
 * Zero DOM dependencies, zero browser APIs, GeaStack-compilable.
 */

import { DirtyRect } from '../../warehouse/core/Geometry';
import {
  CAPSTAN_R,
  GUIDE_ROLLER_R,
  LEFT_TENSION_ROLLER_R,
  PINCH_ROLLER_R,
  RIGHT_TENSION_ROLLER_R,
  SUPPLY_PACK_R,
  TAKEUP_PACK_R,
} from '../editor/HydraLayout';
import { HYDRA_FACTORY_PRESETS } from './HydraFactoryPresets';
import {
  getHydraParamDescriptor,
  HYDRA_PARAM_CATALOG,
  sanitizeHeadBitmask,
} from './HydraParamCatalog';
import {
  HYDRA_PARAM_ACTIVE_HEADS,
  HYDRA_PARAM_BPM,
  HYDRA_PARAM_COUNT,
  HYDRA_PARAM_DELAY_ACTIVE,
  HYDRA_PARAM_DRY_WET,
  HYDRA_PARAM_FREEZE,
  HYDRA_PARAM_HEADS_MUSICAL,
  HYDRA_PARAM_RESET,
  HYDRA_PARAM_REVERSE,
  HYDRA_PARAM_REVERSE_DIVISION,
  HYDRA_PARAM_TAPE_SPEED,
  HYDRA_TAB_ECHO,
} from './HydraParamIds';
import { HydraHistorySnapshot, HydraWorkflowHistory } from './HydraWorkflowHistory';
import { HydraTooltipState } from './HydraTooltipState';

const TWO_PI = Math.PI * 2.0;

export const HYDRA_MAX_USER_PRESETS = 64;
export const BROWSER_TEXT_NONE = 0;
export const BROWSER_TEXT_SAVE_AS = 1;
export const BROWSER_TEXT_RENAME = 2;

// Selective preference change bitmask (packed into bits 8..12 of UI_EVENT_PREFS_CHANGED idA)
export const PREF_FIELD_MIX_LOCK = 1;
export const PREF_FIELD_TEMPO_LOCK = 2;
export const PREF_FIELD_ANIMATION = 4;
export const PREF_FIELD_CONTEXTUAL_HELP = 8;
export const PREF_FIELD_UI_SCALE = 16;
export const PREF_FIELD_ALL = 31;

export function sanitizeUiScalePercent(scale: number): number {
  const s = Math.round(scale);
  if (s === 75 || s === 90 || s === 100 || s === 110 || s === 125 || s === 150) {
    return s;
  }
  return 100;
}

/**
 * Numerically stable angle wrap into [0, 2π).
 */
export function wrapAngleTwoPi(rad: number): number {
  if (!Number.isFinite(rad)) return 0.0;
  let w = rad % TWO_PI;
  if (w < 0.0) w += TWO_PI;
  if (w >= TWO_PI || w === 0.0) return 0.0;
  return w;
}

export class HydraEditorState {
  public width: number = 1200;
  public height: number = 760;

  // Canonical parameter array indexed by hydra_dsp_param_id (0..37) — mirrors active A/B slot
  public params: Float64Array = new Float64Array(HYDRA_PARAM_COUNT);
  // Snapshot of the last loaded/imported preset for accurate modified-state tracking
  public savedParams: Float64Array = new Float64Array(HYDRA_PARAM_COUNT);

  // M3.1 P0: Dual independent A/B comparison slots
  public activeSlot: number = 0; // 0 = A, 1 = B
  public slotAParams: Float64Array = new Float64Array(HYDRA_PARAM_COUNT);
  public slotBParams: Float64Array = new Float64Array(HYDRA_PARAM_COUNT);
  public slotASaved: Float64Array = new Float64Array(HYDRA_PARAM_COUNT);
  public slotBSaved: Float64Array = new Float64Array(HYDRA_PARAM_COUNT);
  public slotAPresetIndex: number = 0;
  public slotBPresetIndex: number = 0;
  public slotAIsUser: number = 0;
  public slotBIsUser: number = 0;
  public slotAModified: number = 0;
  public slotBModified: number = 0;
  public slotAPresetName: string = 'Init Studio Tape';
  public slotBPresetName: string = 'Init Studio Tape';

  // M3.1 P0: Bounded 64-op Undo/Redo history (per-instance)
  public history: HydraWorkflowHistory = new HydraWorkflowHistory();

  // M3.1 P0: Preset-recall Parameter Locks (outside canonical DSP ABI)
  public mixLock: number = 0; // Locks HYDRA_PARAM_DRY_WET (ID 14) on preset recall only
  public tempoLock: number = 0; // Locks BPM (17), Musical Grid (18), Reverse Division (37) on preset recall only

  // Plugin-level bypass (AudioWorklet / VST3 smooth clickless bypass, distinct from delayActive)
  public bypassed: number = 0;

  // Read-only host routing state (NOT a DSP param, NOT serialized in presets):
  // 0 = Active/Native DSP connected, 1 = Web Audio Standby, 2 = Web DSP Chain Disconnected
  public hostRoutingState: number = 0;

  // UI view state (mirrors active A/B slot preset metadata)
  public activeTab: number = HYDRA_TAB_ECHO;
  public presetIndex: number = 0;
  public presetIsUser: number = 0;
  public presetName: string = 'Init Studio Tape';
  public presetModified: number = 0;

  // M3.1 P1: Host-synced User Preset Library metadata (up to 64 entries)
  public userPresetCount: number = 0;
  public userPresetNames: Array<string> = [];
  public userPresetCategories: Array<string> = [];

  // M3.1 P1: Compact Preset Browser Overlay state
  public browserOpen: number = 0;
  public browserSearch: string = '';
  public browserSearchFocused: number = 0;
  public browserScroll: number = 0;
  public browserTextMode: number = BROWSER_TEXT_NONE;
  public browserTextBuffer: string = '';
  public browserTextTargetUserIdx: number = -1;
  public browserConfirmDeleteIdx: number = -1;
  public browserStatusMsg: string = '';
  public browserStatusUntilMs: number = 0;
  public pendingHostText: string = '';

  // M3.1 P1: Inline Numeric Parameter Entry state
  public numericParamId: number = -1;
  public numericText: string = '';
  public numericBoxX: number = 0;
  public numericBoxY: number = 0;
  public numericBoxW: number = 78;
  public numericErrorUntilMs: number = 0;

  // M3.1 P2: Compact Settings & UI Scaling state
  public settingsOpen: number = 0;
  public uiScalePercent: number = 100;

  // M3.3.2: Contextual Help user preference (default ON, outside DSP ABI & presets)
  public contextualHelp: number = 1;
  public tooltip: HydraTooltipState = new HydraTooltipState();

  // M3.3.3: Non-invasive session-only fallback notice when preference persistence fails
  public prefSaveFailed: number = 0;
  public prefStatusMsg: string = '';

  // Pointer interaction state
  public hoverKind: number = 0;
  public hoverTargetId: number = -1;
  public hoverAux: number = 0;
  public dragKind: number = 0;
  public dragParamId: number = -1;
  public dragStartY: number = 0;
  public dragLastY: number = 0;
  public dragFine: number = 0;
  public pressKind: number = 0;
  public pressTargetId: number = -1;
  public pressAux: number = 0;

  // Last click timestamp for portable double-click detection (host-supplied ms)
  public lastClickTimeMs: number = -10000;
  public lastClickKind: number = 0;
  public lastClickTargetId: number = -1;

  // Host-driven transport & DSP telemetry (read-only visual state; never emitted back)
  public hostTimeMs: number = 0;
  public transportBpm: number = 120.0;
  public transportPlaying: number = 0;
  public transportBeatPhase: number = 0.0;
  public tapStatus: number = 0; // 0=idle, 1=acquiring, 2=locked, 3=rejected
  public tapFlashUntilMs: number = 0;
  public reverseClamped: number = 0;
  public reverseRequestedMs: number = 0;
  public reverseEffectiveMs: number = 0;

  // Coherent electromechanical tape transport animation state.
  public animationPaused: number = 0;
  public leftReelAngleRad: number = 0.2;
  public rightReelAngleRad: number = 0.85;
  public leftTensionRollerAngleRad: number = 0.4;
  public rightTensionRollerAngleRad: number = 1.65;
  public guideRollerAngleRad: number = 0.95;
  public capstanAngleRad: number = 2.15;
  public pinchRollerAngleRad: number = 1.25;
  public tapeDashOffset: number = 0.0;
  public lastLinearTapeVelPxPerSec: number = 0.0;
  public lastAnimTimeMs: number = -1;

  // Invalidation tracking
  public dirty: DirtyRect = new DirtyRect();

  constructor() {
    for (let i = 0; i < HYDRA_MAX_USER_PRESETS; i++) {
      this.userPresetNames.push('');
      this.userPresetCategories.push('User');
    }
    this.loadDefaults();
  }

  public loadDefaults(): void {
    const defName = HYDRA_FACTORY_PRESETS[0].name;
    for (let i = 0; i < HYDRA_PARAM_COUNT; i++) {
      const v = HYDRA_PARAM_CATALOG[i].defaultValue;
      this.params[i] = v;
      this.savedParams[i] = v;
      this.slotAParams[i] = v;
      this.slotBParams[i] = v;
      this.slotASaved[i] = v;
      this.slotBSaved[i] = v;
    }
    this.activeSlot = 0;
    this.presetIndex = 0;
    this.presetIsUser = 0;
    this.presetName = defName;
    this.presetModified = 0;
    this.slotAPresetIndex = 0;
    this.slotBPresetIndex = 0;
    this.slotAIsUser = 0;
    this.slotBIsUser = 0;
    this.slotAModified = 0;
    this.slotBModified = 0;
    this.slotAPresetName = defName;
    this.slotBPresetName = defName;
    this.history.clear();
    this.dirty.markFull(this.width, this.height);
  }

  /** Syncs current active working fields (`params`, `savedParams`, preset meta) back into active A/B backing slot. */
  public flushActiveToSlot(): void {
    if (this.activeSlot === 0) {
      for (let i = 0; i < HYDRA_PARAM_COUNT; i++) {
        this.slotAParams[i] = this.params[i];
        this.slotASaved[i] = this.savedParams[i];
      }
      this.slotAPresetIndex = this.presetIndex;
      this.slotAIsUser = this.presetIsUser;
      this.slotAModified = this.presetModified;
      this.slotAPresetName = this.presetName;
    } else {
      for (let i = 0; i < HYDRA_PARAM_COUNT; i++) {
        this.slotBParams[i] = this.params[i];
        this.slotBSaved[i] = this.savedParams[i];
      }
      this.slotBPresetIndex = this.presetIndex;
      this.slotBIsUser = this.presetIsUser;
      this.slotBModified = this.presetModified;
      this.slotBPresetName = this.presetName;
    }
  }

  /** Loads backing A/B slot into active working fields (`params`, `savedParams`, preset meta). */
  public loadActiveFromSlot(): void {
    if (this.activeSlot === 0) {
      for (let i = 0; i < HYDRA_PARAM_COUNT; i++) {
        this.params[i] = this.slotAParams[i];
        this.savedParams[i] = this.slotASaved[i];
      }
      this.presetIndex = this.slotAPresetIndex;
      this.presetIsUser = this.slotAIsUser;
      this.presetModified = this.slotAModified;
      this.presetName = this.slotAPresetName;
    } else {
      for (let i = 0; i < HYDRA_PARAM_COUNT; i++) {
        this.params[i] = this.slotBParams[i];
        this.savedParams[i] = this.slotBSaved[i];
      }
      this.presetIndex = this.slotBPresetIndex;
      this.presetIsUser = this.slotBIsUser;
      this.presetModified = this.slotBModified;
      this.presetName = this.slotBPresetName;
    }
    this.transportBpm = this.params[HYDRA_PARAM_BPM];
  }

  public captureHistorySnapshot(out: HydraHistorySnapshot): void {
    this.flushActiveToSlot();
    out.activeSlot = this.activeSlot;
    for (let i = 0; i < HYDRA_PARAM_COUNT; i++) {
      out.slotAParams[i] = this.slotAParams[i];
      out.slotBParams[i] = this.slotBParams[i];
      out.slotASaved[i] = this.slotASaved[i];
      out.slotBSaved[i] = this.slotBSaved[i];
    }
    out.slotAPresetIndex = this.slotAPresetIndex;
    out.slotBPresetIndex = this.slotBPresetIndex;
    out.slotAIsUser = this.slotAIsUser;
    out.slotBIsUser = this.slotBIsUser;
    out.slotAModified = this.slotAModified;
    out.slotBModified = this.slotBModified;
    out.slotAPresetName = this.slotAPresetName;
    out.slotBPresetName = this.slotBPresetName;
  }

  public restoreHistorySnapshot(snap: HydraHistorySnapshot): void {
    this.activeSlot = snap.activeSlot === 1 ? 1 : 0;
    for (let i = 0; i < HYDRA_PARAM_COUNT; i++) {
      this.slotAParams[i] = snap.slotAParams[i];
      this.slotBParams[i] = snap.slotBParams[i];
      this.slotASaved[i] = snap.slotASaved[i];
      this.slotBSaved[i] = snap.slotBSaved[i];
    }
    this.slotAPresetIndex = snap.slotAPresetIndex;
    this.slotBPresetIndex = snap.slotBPresetIndex;
    this.slotAIsUser = snap.slotAIsUser;
    this.slotBIsUser = snap.slotBIsUser;
    this.slotAModified = snap.slotAModified;
    this.slotBModified = snap.slotBModified;
    this.slotAPresetName = snap.slotAPresetName;
    this.slotBPresetName = snap.slotBPresetName;
    this.loadActiveFromSlot();
    this.dirty.markFull(this.width, this.height);
  }

  public switchAbSlot(targetSlot: number): number {
    const next = targetSlot === 1 ? 1 : 0;
    if (next === this.activeSlot) return 0;
    this.flushActiveToSlot();
    this.activeSlot = next;
    this.loadActiveFromSlot();
    this.dirty.markFull(this.width, this.height);
    return 1;
  }

  public copyActiveSlotToInactive(): number {
    this.flushActiveToSlot();
    if (this.activeSlot === 0) {
      for (let i = 0; i < HYDRA_PARAM_COUNT; i++) {
        this.slotBParams[i] = this.slotAParams[i];
        this.slotBSaved[i] = this.slotASaved[i];
      }
      this.slotBPresetIndex = this.slotAPresetIndex;
      this.slotBIsUser = this.slotAIsUser;
      this.slotBModified = this.slotAModified;
      this.slotBPresetName = this.slotAPresetName;
    } else {
      for (let i = 0; i < HYDRA_PARAM_COUNT; i++) {
        this.slotAParams[i] = this.slotBParams[i];
        this.slotASaved[i] = this.slotBSaved[i];
      }
      this.slotAPresetIndex = this.slotBPresetIndex;
      this.slotAIsUser = this.slotBIsUser;
      this.slotAModified = this.slotBModified;
      this.slotAPresetName = this.slotBPresetName;
    }
    this.dirty.markFull(this.width, this.height);
    return 1;
  }

  public isParamLockedOnPresetRecall(paramId: number): boolean {
    if (this.mixLock !== 0 && paramId === HYDRA_PARAM_DRY_WET) {
      return true;
    }
    if (
      this.tempoLock !== 0 &&
      (paramId === HYDRA_PARAM_BPM ||
        paramId === HYDRA_PARAM_HEADS_MUSICAL ||
        paramId === HYDRA_PARAM_REVERSE_DIVISION)
    ) {
      return true;
    }
    return false;
  }

  public getParam(paramId: number): number {
    const id = paramId | 0;
    if (id < 0 || id >= HYDRA_PARAM_COUNT) return 0.0;
    return this.params[id];
  }

  public recomputePresetModified(): void {
    let diff = 0;
    for (let i = 0; i < HYDRA_PARAM_COUNT; i++) {
      if (i === HYDRA_PARAM_RESET) continue;
      if (Math.abs(this.params[i] - this.savedParams[i]) > 1e-4) {
        diff = 1;
        break;
      }
    }
    this.presetModified = diff;
    if (this.activeSlot === 0) {
      this.slotAModified = diff;
    } else {
      this.slotBModified = diff;
    }
  }

  public setParamInternal(paramId: number, rawValue: number, markModified: boolean): number {
    const desc = getHydraParamDescriptor(paramId);
    if (!desc) return 0;
    const sanitized =
      paramId === HYDRA_PARAM_ACTIVE_HEADS
        ? sanitizeHeadBitmask(rawValue)
        : desc.sanitize(rawValue);
    const prev = this.params[paramId];
    if (Math.abs(prev - sanitized) < 1e-7) return 0;
    this.params[paramId] = sanitized;
    if (this.activeSlot === 0) {
      this.slotAParams[paramId] = sanitized;
    } else {
      this.slotBParams[paramId] = sanitized;
    }
    if (paramId === HYDRA_PARAM_BPM) {
      this.transportBpm = sanitized;
    }
    if (paramId === HYDRA_PARAM_FREEZE) {
      this.lastAnimTimeMs = -1;
    }
    if (markModified) {
      this.recomputePresetModified();
    }
    this.dirty.markFull(this.width, this.height);
    return 1;
  }

  /** Applies a factory preset index to the active slot, respecting Mix Lock & Tempo Lock. */
  public applyPresetIndex(index: number): number {
    const count = HYDRA_FACTORY_PRESETS.length;
    if (count === 0) return 0;
    let wrapped = index % count;
    if (wrapped < 0) wrapped += count;
    const preset = HYDRA_FACTORY_PRESETS[wrapped];
    for (let i = 0; i < HYDRA_PARAM_COUNT; i++) {
      const v = this.isParamLockedOnPresetRecall(i) ? this.params[i] : preset.values[i];
      this.params[i] = v;
      this.savedParams[i] = v;
    }
    this.transportBpm = this.params[HYDRA_PARAM_BPM];
    this.presetIndex = wrapped;
    this.presetIsUser = 0;
    this.presetName = preset.name;
    this.presetModified = 0;
    this.flushActiveToSlot();
    this.dirty.markFull(this.width, this.height);
    return 1;
  }

  /** Applies a user preset (values + metadata) to the active slot, respecting Mix Lock & Tempo Lock. */
  public applyUserPresetSnapshot(
    values: Float64Array,
    userIndex: number,
    presetLabel: string,
    respectLocks: boolean
  ): void {
    const n = values.length < HYDRA_PARAM_COUNT ? values.length : HYDRA_PARAM_COUNT;
    for (let i = 0; i < n; i++) {
      if (i === HYDRA_PARAM_RESET) {
        this.params[i] = 0.0;
        this.savedParams[i] = 0.0;
        continue;
      }
      let v = this.params[i];
      if (!respectLocks || !this.isParamLockedOnPresetRecall(i)) {
        const desc = HYDRA_PARAM_CATALOG[i];
        v =
          i === HYDRA_PARAM_ACTIVE_HEADS
            ? sanitizeHeadBitmask(values[i])
            : desc.sanitize(values[i]);
      }
      this.params[i] = v;
      this.savedParams[i] = v;
    }
    this.transportBpm = this.params[HYDRA_PARAM_BPM];
    if (userIndex >= 0) {
      this.presetIndex = userIndex;
      this.presetIsUser = 1;
    } else {
      this.presetIsUser = 0;
    }
    if (presetLabel.length > 0) {
      this.presetName = presetLabel;
    }
    this.presetModified = 0;
    this.flushActiveToSlot();
    this.dirty.markFull(this.width, this.height);
  }

  /** Non-locked full project snapshot restore (DAW setState / JSON import). */
  public applySnapshotArray(values: Float64Array, presetLabel: string): void {
    const n = values.length < HYDRA_PARAM_COUNT ? values.length : HYDRA_PARAM_COUNT;
    for (let i = 0; i < n; i++) {
      const desc = HYDRA_PARAM_CATALOG[i];
      const v =
        i === HYDRA_PARAM_ACTIVE_HEADS
          ? sanitizeHeadBitmask(values[i])
          : desc.sanitize(values[i]);
      this.params[i] = v;
      this.savedParams[i] = v;
    }
    this.transportBpm = this.params[HYDRA_PARAM_BPM];
    if (presetLabel.length > 0) {
      this.presetName = presetLabel;
    }
    this.presetModified = 0;
    this.flushActiveToSlot();
    this.dirty.markFull(this.width, this.height);
  }

  public getTotalPresetCount(): number {
    return HYDRA_FACTORY_PRESETS.length + this.userPresetCount;
  }

  public getUnifiedPresetSlotIndex(): number {
    if (this.presetIsUser !== 0) {
      return HYDRA_FACTORY_PRESETS.length + this.presetIndex;
    }
    return this.presetIndex;
  }

  public setBrowserStatus(msg: string, durationMs: number): void {
    this.browserStatusMsg = msg;
    this.browserStatusUntilMs = this.hostTimeMs + durationMs;
    this.dirty.markFull(this.width, this.height);
  }

  /**
   * Sets deterministic static poses for visual screenshot comparison harnesses.
   * Never invoked during live animation.
   */
  public syncRollersToPose(leftReelRad: number, rightReelRad: number): void {
    this.leftReelAngleRad = wrapAngleTwoPi(leftReelRad);
    this.rightReelAngleRad = wrapAngleTwoPi(rightReelRad);
    this.leftTensionRollerAngleRad = wrapAngleTwoPi(leftReelRad * 2.0);
    this.rightTensionRollerAngleRad = wrapAngleTwoPi(rightReelRad * 2.0);
    this.guideRollerAngleRad = wrapAngleTwoPi(leftReelRad * 3.0);
    this.capstanAngleRad = wrapAngleTwoPi(rightReelRad * 3.0);
    this.pinchRollerAngleRad = wrapAngleTwoPi(-rightReelRad * 2.0);
  }

  public resetAnimationClock(): void {
    this.lastAnimTimeMs = -1;
  }

  public computeLinearTapeVelocity(): number {
    if (this.animationPaused !== 0) return 0.0;
    if (this.bypassed !== 0) return 0.0;
    if (this.hostRoutingState === 2) return 0.0;
    if (this.params[HYDRA_PARAM_FREEZE] >= 0.5) return 0.0;

    const isDelayOn = this.params[HYDRA_PARAM_DELAY_ACTIVE] >= 0.5;
    const speedNorm = this.params[HYDRA_PARAM_TAPE_SPEED] * 0.01;
    const dir = this.params[HYDRA_PARAM_REVERSE] >= 0.5 ? -1.0 : 1.0;
    const motorScale = isDelayOn ? 1.0 : 0.25;
    return (30.0 + speedNorm * 116.0) * motorScale * dir;
  }

  public advanceAnimation(nowMs: number): number {
    if (!Number.isFinite(nowMs)) return 0;
    this.hostTimeMs = nowMs;

    const linearTapeVel = this.computeLinearTapeVelocity();
    this.lastLinearTapeVelPxPerSec = linearTapeVel;
    if (linearTapeVel === 0.0) {
      this.lastAnimTimeMs = nowMs;
      return 0;
    }

    if (this.lastAnimTimeMs < 0) {
      this.lastAnimTimeMs = nowMs;
      return 0;
    }
    const dtMs = nowMs - this.lastAnimTimeMs;
    this.lastAnimTimeMs = nowMs;
    if (dtMs <= 0 || dtMs > 500) return 0;

    const dtSec = dtMs * 0.001;

    this.leftReelAngleRad = wrapAngleTwoPi(
      this.leftReelAngleRad - (linearTapeVel / SUPPLY_PACK_R) * dtSec
    );
    this.rightReelAngleRad = wrapAngleTwoPi(
      this.rightReelAngleRad - (linearTapeVel / TAKEUP_PACK_R) * dtSec
    );
    this.leftTensionRollerAngleRad = wrapAngleTwoPi(
      this.leftTensionRollerAngleRad - (linearTapeVel / LEFT_TENSION_ROLLER_R) * dtSec
    );
    this.rightTensionRollerAngleRad = wrapAngleTwoPi(
      this.rightTensionRollerAngleRad - (linearTapeVel / RIGHT_TENSION_ROLLER_R) * dtSec
    );
    this.guideRollerAngleRad = wrapAngleTwoPi(
      this.guideRollerAngleRad - (linearTapeVel / GUIDE_ROLLER_R) * dtSec
    );
    this.capstanAngleRad = wrapAngleTwoPi(
      this.capstanAngleRad - (linearTapeVel / CAPSTAN_R) * dtSec
    );
    this.pinchRollerAngleRad = wrapAngleTwoPi(
      this.pinchRollerAngleRad + (linearTapeVel / PINCH_ROLLER_R) * dtSec
    );

    const dashPeriod = 24.0;
    let nextDash = (this.tapeDashOffset + linearTapeVel * dtSec) % dashPeriod;
    if (nextDash < 0.0) nextDash += dashPeriod;
    if (nextDash >= dashPeriod || nextDash === 0.0) nextDash = 0.0;
    this.tapeDashOffset = nextDash;

    this.dirty.markRect(14, 88, 766, 272);
    return 1;
  }
}
