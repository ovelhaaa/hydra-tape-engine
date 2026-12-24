/**
 * HYDRA — Platform-Independent Editor State Model
 *
 * Holds the complete canonical parameter values, active UI tab, preset metadata,
 * host telemetry (transport BPM/playing/reverseClamped/tap status), pointer
 * drag state, and mechanically coherent tape transport animation angles.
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
  HYDRA_PARAM_FREEZE,
  HYDRA_PARAM_REVERSE,
  HYDRA_PARAM_TAPE_SPEED,
  HYDRA_TAB_ECHO,
} from './HydraParamIds';

const TWO_PI = Math.PI * 2.0;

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

  // Coherent electromechanical tape transport animation state.
  // Every rotating component integrates its own angle from the shared virtual linear
  // tape velocity divided by its displayed working radius and wraps independently in [0, 2π).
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
    if (paramId === HYDRA_PARAM_FREEZE) {
      this.lastAnimTimeMs = -1;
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

  /**
   * Computes current virtual linear tape velocity in logical px/s along the lower head path.
   * Positive = forward (left-to-right), Negative = reverse (right-to-left), 0 = parked.
   * Cosmetic model only; never alters DSP timing or introduces fictional physical IPS.
   */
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

  /**
   * Advances tape reel and roller rotation using host-supplied timestamp (ms).
   * Each component integrates angularVelocity = (+/- linearTapeVel / workingRadius)
   * and wraps its own angle independently in [0, 2π), eliminating all non-integer
   * wrap discontinuities and catch-up jumps across pause/resume.
   */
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

    // Screen space (+x right, +y down):
    // Upper rotating assemblies contact the tape along their bottom edge (y = cy + r),
    // so rightward tape travel (+linearTapeVel) drives counter-clockwise rotation (-v/r).
    // The opposing rubber pinch roller contacts the tape along its top edge (y = cy - r),
    // rotating clockwise (+v/r) in rolling opposition to the steel capstan.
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

    // Dirty only the transport well (with small margin) for efficient repaint
    this.dirty.markRect(14, 88, 766, 272);
    return 1;
  }
}
