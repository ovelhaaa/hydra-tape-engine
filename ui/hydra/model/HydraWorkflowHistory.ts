/**
 * HYDRA — Fixed-Capacity GeaStack-Compatible Undo / Redo History Engine (M3.1 P0)
 *
 * Features:
 *   - Bounded fixed capacity: 64 operations (ring buffer, zero per-edit heap allocs)
 *   - Per-instance isolation (owned by each HydraEditorState instance)
 *   - Drag transaction coalescing (begin -> commit only if value changed)
 *   - Mouse-wheel coalescing on same parameter within 650 ms window
 *   - No-op suppression (identical before/after states are never pushed)
 *   - Redo branch invalidation upon any new committed edit
 *   - Single-step Undo/Redo for A/B switch, A->B / B->A copy, preset recall,
 *     reset-to-default, numeric entry, and discrete toggles/enums
 *   - Non-recursive apply guard + full isolation from host automation/telemetry
 *
 * Strictly compatible with `@geastack/compiler@1.0.101` (flat TypedArrays,
 * no dynamic closures, no try/catch, no regex).
 */

import { HYDRA_PARAM_COUNT, HYDRA_PARAM_RESET } from './HydraParamIds';

export const HYDRA_HISTORY_CAPACITY = 64;
export const HYDRA_WHEEL_COALESCE_MS = 650.0;

export const HIST_OP_PARAM = 1;
export const HIST_OP_WHEEL = 2;
export const HIST_OP_PRESET = 3;
export const HIST_OP_AB_SWITCH = 4;
export const HIST_OP_AB_COPY = 5;
export const HIST_OP_NUMERIC = 6;
export const HIST_OP_RESET = 7;

export class HydraHistorySnapshot {
  public activeSlot: number = 0;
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
}

export class HydraWorkflowHistory {
  private head: number = 0;
  private count: number = 0;
  private cursor: number = 0;

  // Non-recursive guard while applying undo/redo
  public isApplying: number = 0;

  // Pending continuous drag transaction
  public dragActive: number = 0;
  public dragParamId: number = -1;
  public dragBefore: HydraHistorySnapshot = new HydraHistorySnapshot();

  // Ring-buffer entry storage (64 fixed slots)
  private opKinds: Int32Array = new Int32Array(HYDRA_HISTORY_CAPACITY);
  private opParamIds: Int32Array = new Int32Array(HYDRA_HISTORY_CAPACITY);
  private opTimestamps: Float64Array = new Float64Array(HYDRA_HISTORY_CAPACITY);

  private beforeSlot: Int32Array = new Int32Array(HYDRA_HISTORY_CAPACITY);
  private afterSlot: Int32Array = new Int32Array(HYDRA_HISTORY_CAPACITY);

  // Store affected slot parameters + saved snapshot (slot A & B for full lossless A/B + Copy undo!)
  private beforeA: Float64Array = new Float64Array(HYDRA_HISTORY_CAPACITY * HYDRA_PARAM_COUNT);
  private beforeB: Float64Array = new Float64Array(HYDRA_HISTORY_CAPACITY * HYDRA_PARAM_COUNT);
  private afterA: Float64Array = new Float64Array(HYDRA_HISTORY_CAPACITY * HYDRA_PARAM_COUNT);
  private afterB: Float64Array = new Float64Array(HYDRA_HISTORY_CAPACITY * HYDRA_PARAM_COUNT);

  private beforeSavedA: Float64Array = new Float64Array(HYDRA_HISTORY_CAPACITY * HYDRA_PARAM_COUNT);
  private beforeSavedB: Float64Array = new Float64Array(HYDRA_HISTORY_CAPACITY * HYDRA_PARAM_COUNT);
  private afterSavedA: Float64Array = new Float64Array(HYDRA_HISTORY_CAPACITY * HYDRA_PARAM_COUNT);
  private afterSavedB: Float64Array = new Float64Array(HYDRA_HISTORY_CAPACITY * HYDRA_PARAM_COUNT);

  private beforeMeta: Int32Array = new Int32Array(HYDRA_HISTORY_CAPACITY * 6);
  private afterMeta: Int32Array = new Int32Array(HYDRA_HISTORY_CAPACITY * 6);

  private beforeNameA: Array<string> = [];
  private beforeNameB: Array<string> = [];
  private afterNameA: Array<string> = [];
  private afterNameB: Array<string> = [];

  constructor() {
    for (let i = 0; i < HYDRA_HISTORY_CAPACITY; i++) {
      this.beforeNameA.push('');
      this.beforeNameB.push('');
      this.afterNameA.push('');
      this.afterNameB.push('');
    }
  }

  public clear(): void {
    this.head = 0;
    this.count = 0;
    this.cursor = 0;
    this.dragActive = 0;
    this.dragParamId = -1;
  }

  public canUndo(): number {
    return this.cursor > 0 ? 1 : 0;
  }

  public canRedo(): number {
    return this.cursor < this.count ? 1 : 0;
  }

  public getUndoCount(): number {
    return this.cursor;
  }

  public getRedoCount(): number {
    return this.count - this.cursor;
  }

  private slotAt(logicalIdx: number): number {
    let idx = (this.head + logicalIdx) % HYDRA_HISTORY_CAPACITY;
    if (idx < 0) idx += HYDRA_HISTORY_CAPACITY;
    return idx;
  }

  private snapshotsDiffer(a: HydraHistorySnapshot, b: HydraHistorySnapshot): number {
    if (a.activeSlot !== b.activeSlot) return 1;
    if (a.slotAPresetIndex !== b.slotAPresetIndex) return 1;
    if (a.slotBPresetIndex !== b.slotBPresetIndex) return 1;
    if (a.slotAIsUser !== b.slotAIsUser) return 1;
    if (a.slotBIsUser !== b.slotBIsUser) return 1;
    if (a.slotAModified !== b.slotAModified) return 1;
    if (a.slotBModified !== b.slotBModified) return 1;
    if (a.slotAPresetName !== b.slotAPresetName) return 1;
    if (a.slotBPresetName !== b.slotBPresetName) return 1;
    for (let i = 0; i < HYDRA_PARAM_COUNT; i++) {
      if (i === HYDRA_PARAM_RESET) continue;
      if (Math.abs(a.slotAParams[i] - b.slotAParams[i]) > 1e-6) return 1;
      if (Math.abs(a.slotBParams[i] - b.slotBParams[i]) > 1e-6) return 1;
    }
    return 0;
  }

  private writeBefore(ringIdx: number, snap: HydraHistorySnapshot): void {
    this.beforeSlot[ringIdx] = snap.activeSlot | 0;
    const base = ringIdx * HYDRA_PARAM_COUNT;
    for (let i = 0; i < HYDRA_PARAM_COUNT; i++) {
      this.beforeA[base + i] = snap.slotAParams[i];
      this.beforeB[base + i] = snap.slotBParams[i];
      this.beforeSavedA[base + i] = snap.slotASaved[i];
      this.beforeSavedB[base + i] = snap.slotBSaved[i];
    }
    const mb = ringIdx * 6;
    this.beforeMeta[mb + 0] = snap.slotAPresetIndex | 0;
    this.beforeMeta[mb + 1] = snap.slotBPresetIndex | 0;
    this.beforeMeta[mb + 2] = snap.slotAIsUser | 0;
    this.beforeMeta[mb + 3] = snap.slotBIsUser | 0;
    this.beforeMeta[mb + 4] = snap.slotAModified | 0;
    this.beforeMeta[mb + 5] = snap.slotBModified | 0;
    this.beforeNameA[ringIdx] = snap.slotAPresetName;
    this.beforeNameB[ringIdx] = snap.slotBPresetName;
  }

  private writeAfter(ringIdx: number, snap: HydraHistorySnapshot): void {
    this.afterSlot[ringIdx] = snap.activeSlot | 0;
    const base = ringIdx * HYDRA_PARAM_COUNT;
    for (let i = 0; i < HYDRA_PARAM_COUNT; i++) {
      this.afterA[base + i] = snap.slotAParams[i];
      this.afterB[base + i] = snap.slotBParams[i];
      this.afterSavedA[base + i] = snap.slotASaved[i];
      this.afterSavedB[base + i] = snap.slotBSaved[i];
    }
    const mb = ringIdx * 6;
    this.afterMeta[mb + 0] = snap.slotAPresetIndex | 0;
    this.afterMeta[mb + 1] = snap.slotBPresetIndex | 0;
    this.afterMeta[mb + 2] = snap.slotAIsUser | 0;
    this.afterMeta[mb + 3] = snap.slotBIsUser | 0;
    this.afterMeta[mb + 4] = snap.slotAModified | 0;
    this.afterMeta[mb + 5] = snap.slotBModified | 0;
    this.afterNameA[ringIdx] = snap.slotAPresetName;
    this.afterNameB[ringIdx] = snap.slotBPresetName;
  }

  private readBefore(ringIdx: number, out: HydraHistorySnapshot): void {
    out.activeSlot = this.beforeSlot[ringIdx];
    const base = ringIdx * HYDRA_PARAM_COUNT;
    for (let i = 0; i < HYDRA_PARAM_COUNT; i++) {
      out.slotAParams[i] = this.beforeA[base + i];
      out.slotBParams[i] = this.beforeB[base + i];
      out.slotASaved[i] = this.beforeSavedA[base + i];
      out.slotBSaved[i] = this.beforeSavedB[base + i];
    }
    const mb = ringIdx * 6;
    out.slotAPresetIndex = this.beforeMeta[mb + 0];
    out.slotBPresetIndex = this.beforeMeta[mb + 1];
    out.slotAIsUser = this.beforeMeta[mb + 2];
    out.slotBIsUser = this.beforeMeta[mb + 3];
    out.slotAModified = this.beforeMeta[mb + 4];
    out.slotBModified = this.beforeMeta[mb + 5];
    out.slotAPresetName = this.beforeNameA[ringIdx];
    out.slotBPresetName = this.beforeNameB[ringIdx];
  }

  private readAfter(ringIdx: number, out: HydraHistorySnapshot): void {
    out.activeSlot = this.afterSlot[ringIdx];
    const base = ringIdx * HYDRA_PARAM_COUNT;
    for (let i = 0; i < HYDRA_PARAM_COUNT; i++) {
      out.slotAParams[i] = this.afterA[base + i];
      out.slotBParams[i] = this.afterB[base + i];
      out.slotASaved[i] = this.afterSavedA[base + i];
      out.slotBSaved[i] = this.afterSavedB[base + i];
    }
    const mb = ringIdx * 6;
    out.slotAPresetIndex = this.afterMeta[mb + 0];
    out.slotBPresetIndex = this.afterMeta[mb + 1];
    out.slotAIsUser = this.afterMeta[mb + 2];
    out.slotBIsUser = this.afterMeta[mb + 3];
    out.slotAModified = this.afterMeta[mb + 4];
    out.slotBModified = this.afterMeta[mb + 5];
    out.slotAPresetName = this.afterNameA[ringIdx];
    out.slotBPresetName = this.afterNameB[ringIdx];
  }

  public recordOperation(
    opKind: number,
    paramId: number,
    before: HydraHistorySnapshot,
    after: HydraHistorySnapshot,
    nowMs: number
  ): number {
    if (this.isApplying !== 0) return 0;
    if (this.snapshotsDiffer(before, after) === 0) return 0;

    // Coalesce rapid mouse-wheel ticks on the same parameter within window
    if (opKind === HIST_OP_WHEEL && this.cursor > 0 && this.cursor === this.count) {
      const topIdx = this.slotAt(this.cursor - 1);
      if (
        this.opKinds[topIdx] === HIST_OP_WHEEL &&
        this.opParamIds[topIdx] === (paramId | 0) &&
        nowMs >= this.opTimestamps[topIdx] &&
        nowMs - this.opTimestamps[topIdx] <= HYDRA_WHEEL_COALESCE_MS
      ) {
        this.opTimestamps[topIdx] = nowMs;
        this.writeAfter(topIdx, after);
        return 1;
      }
    }

    // Drop redo branch on any new committed edit
    this.count = this.cursor;

    let writeIdx = 0;
    if (this.count < HYDRA_HISTORY_CAPACITY) {
      writeIdx = this.slotAt(this.count);
      this.count += 1;
      this.cursor = this.count;
    } else {
      // Ring full: overwrite oldest entry at head and advance head
      writeIdx = this.head;
      this.head = (this.head + 1) % HYDRA_HISTORY_CAPACITY;
      this.count = HYDRA_HISTORY_CAPACITY;
      this.cursor = HYDRA_HISTORY_CAPACITY;
    }

    this.opKinds[writeIdx] = opKind | 0;
    this.opParamIds[writeIdx] = paramId | 0;
    this.opTimestamps[writeIdx] = nowMs;
    this.writeBefore(writeIdx, before);
    this.writeAfter(writeIdx, after);
    return 1;
  }

  public popUndo(outTarget: HydraHistorySnapshot): number {
    if (this.cursor <= 0) return 0;
    this.cursor -= 1;
    const ringIdx = this.slotAt(this.cursor);
    this.readBefore(ringIdx, outTarget);
    return 1;
  }

  public popRedo(outTarget: HydraHistorySnapshot): number {
    if (this.cursor >= this.count) return 0;
    const ringIdx = this.slotAt(this.cursor);
    this.cursor += 1;
    this.readAfter(ringIdx, outTarget);
    return 1;
  }
}
