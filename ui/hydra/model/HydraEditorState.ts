/**
 * HYDRA — Platform-Independent Editor State Model
 *
 * Holds the complete canonical parameter values, active UI tab, preset metadata,
 * host telemetry (transport BPM/playing/reverseClamped/tap status), pointer
 * drag state, and tape transport animation phase.
 *
 * Zero DOM dependencies, zero browser APIs, GeaStack-compilable.
 */

import { DirtyRect } from '../../warehouse/core/Geometry';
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
  HYDRA_PARAM_FREEZE,
  HYDRA_PARAM_REVERSE,
  HYDRA_PARAM_TAPE_SPEED,
  HYDRA_TAB_ECHO,
} from './HydraParamIds';

export class HydraEditorState {
  public width: number = 1200;
  public height: number = 760;

  // Canonical parameter array indexed by hydra_dsp_param_id (0..37)
  public params: Float64Array = new Float64Array(HYDRA_PARAM_COUNT);
  // Snapshot of the last loaded/imported preset for accurate modified-state tracking
  public savedParams: Float64Array = new Float64Array(HYDRA_PARAM_COUNT);

  // Plugin-level bypass (AudioWorklet smooth clickless bypass, distinct from delayActive)
  public bypassed: number = 0;

  // Read-only host routing state (NOT a DSP param, NOT serialized in presets):
  // 0 = Active/Native DSP connected, 1 = Web Audio Standby, 2 = Web DSP Chain Disconnected
  public hostRoutingState: number = 0;

  // UI view state
  public activeTab: number = HYDRA_TAB_ECHO;
  public presetIndex: number = 0;
  public presetName: string = 'Init Studio Tape';
  public presetModified: number = 0;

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

  // Tape transport visual animation state (artistic representation driven by tapeSpeed/freeze/reverse)
  public animationPaused: number = 0;
  public leftReelAngleRad: number = 0.2;
  public rightReelAngleRad: number = 0.85;
  public tapeDashOffset: number = 0.0;
  public lastAnimTimeMs: number = -1;

  // Invalidation tracking
  public dirty: DirtyRect = new DirtyRect();

  constructor() {
    this.loadDefaults();
  }

  public loadDefaults(): void {
    for (let i = 0; i < HYDRA_PARAM_COUNT; i++) {
      const v = HYDRA_PARAM_CATALOG[i].defaultValue;
      this.params[i] = v;
      this.savedParams[i] = v;
    }
    this.presetIndex = 0;
    this.presetName = HYDRA_FACTORY_PRESETS[0].name;
    this.presetModified = 0;
    this.dirty.markFull(this.width, this.height);
  }

  public getParam(paramId: number): number {
    const id = paramId | 0;
    if (id < 0 || id >= HYDRA_PARAM_COUNT) return 0.0;
    return this.params[id];
  }

  public recomputePresetModified(): void {
    let diff = 0;
    for (let i = 0; i < HYDRA_PARAM_COUNT; i++) {
      // Skip momentary reset trigger (ID 29)
      if (i === 29) continue;
      if (Math.abs(this.params[i] - this.savedParams[i]) > 1e-4) {
        diff = 1;
        break;
      }
    }
    this.presetModified = diff;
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
    if (paramId === HYDRA_PARAM_BPM) {
      this.transportBpm = sanitized;
    }
    if (markModified) {
      this.recomputePresetModified();
    }
    this.dirty.markFull(this.width, this.height);
    return 1;
  }

  public applyPresetIndex(index: number): number {
    const count = HYDRA_FACTORY_PRESETS.length;
    if (count === 0) return 0;
    let wrapped = index % count;
    if (wrapped < 0) wrapped += count;
    const preset = HYDRA_FACTORY_PRESETS[wrapped];
    for (let i = 0; i < HYDRA_PARAM_COUNT; i++) {
      const v = preset.values[i];
      this.params[i] = v;
      this.savedParams[i] = v;
    }
    this.transportBpm = this.params[HYDRA_PARAM_BPM];
    this.presetIndex = wrapped;
    this.presetName = preset.name;
    this.presetModified = 0;
    this.dirty.markFull(this.width, this.height);
    return 1;
  }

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
    this.dirty.markFull(this.width, this.height);
  }

  /**
   * Advances tape reel visual rotation using host-supplied timestamp (ms).
   * Artistic speed mapping derived from `tapeSpeed`, `freeze`, `reverse`, `delayActive`,
   * `bypassed`, and `hostRoutingState`. Returns 1 if animation changed visual state.
   */
  public advanceAnimation(nowMs: number): number {
    if (!Number.isFinite(nowMs)) return 0;
    this.hostTimeMs = nowMs;
    if (this.lastAnimTimeMs < 0) {
      this.lastAnimTimeMs = nowMs;
      return 0;
    }
    const dtMs = nowMs - this.lastAnimTimeMs;
    this.lastAnimTimeMs = nowMs;
    if (dtMs <= 0 || dtMs > 500) return 0;
    if (this.animationPaused !== 0) return 0;

    const isFrozen = this.params[HYDRA_PARAM_FREEZE] >= 0.5;
    const isBypassed = this.bypassed !== 0;
    const isDisconnected = this.hostRoutingState === 2;
    const isDelayOn = this.params[HYDRA_PARAM_DELAY_ACTIVE] >= 0.5;
    if (isFrozen || isBypassed || isDisconnected) return 0;

    const dtSec = dtMs * 0.001;
    const speedNorm = this.params[HYDRA_PARAM_TAPE_SPEED] * 0.01;
    const dir = this.params[HYDRA_PARAM_REVERSE] >= 0.5 ? -1.0 : 1.0;
    // Subtle idle drift if delay relay off, full motor transport when engaged
    const motorScale = isDelayOn ? 1.0 : 0.25;

    const twoPi = Math.PI * 2.0;
    // Shared virtual linear tape velocity (px/s) divided by displayed pack radii
    // (fixed continuous virtual transport radii; no invented physical IPS).
    const supplyPackR = 56.0;
    const takeupPackR = 50.0;
    const linearTapeVel = (30.0 + speedNorm * 116.0) * motorScale * dir;
    this.leftReelAngleRad = (this.leftReelAngleRad + (linearTapeVel / supplyPackR) * dtSec) % twoPi;
    this.rightReelAngleRad = (this.rightReelAngleRad + (linearTapeVel / takeupPackR) * dtSec) % twoPi;
    this.tapeDashOffset = (this.tapeDashOffset + linearTapeVel * 0.42 * dtSec) % 24.0;
    if (this.tapeDashOffset < 0) this.tapeDashOffset += 24.0;

    // Dirty only the transport well (with small margin) for efficient repaint
    this.dirty.markRect(14, 88, 766, 272);
    return 1;
  }
}
