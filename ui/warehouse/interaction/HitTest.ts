/**
 * Warehouse UI Kit — Bounded SoA Hit-Testing Registry
 *
 * Pre-allocated flat hit-region registry supporting rectangular and circular
 * controls without per-frame allocations. Reverse-order traversal ensures
 * top-most visual controls receive priority.
 */

import { pointInCircle, pointInRect } from '../core/Geometry';

export const HIT_SHAPE_RECT = 1;
export const HIT_SHAPE_CIRCLE = 2;

export const MAX_HIT_REGIONS = 128;

export class HitTestResult {
  public found: number = 0;
  public regionIndex: number = -1;
  public shape: number = 0;
  public kind: number = 0;
  public targetId: number = 0;
  public aux: number = 0;
  public x: number = 0;
  public y: number = 0;
  public w: number = 0;
  public h: number = 0;
}

export class HitRegionRegistry {
  public count: number = 0;
  public overflowCount: number = 0;

  public shape: Int32Array = new Int32Array(MAX_HIT_REGIONS);
  public kind: Int32Array = new Int32Array(MAX_HIT_REGIONS);
  public targetId: Int32Array = new Int32Array(MAX_HIT_REGIONS);
  public aux: Int32Array = new Int32Array(MAX_HIT_REGIONS);
  public x: Float64Array = new Float64Array(MAX_HIT_REGIONS);
  public y: Float64Array = new Float64Array(MAX_HIT_REGIONS);
  public w: Float64Array = new Float64Array(MAX_HIT_REGIONS);
  public h: Float64Array = new Float64Array(MAX_HIT_REGIONS);

  public reset(): void {
    this.count = 0;
    this.overflowCount = 0;
  }

  public addRect(
    kind: number,
    targetId: number,
    aux: number,
    x: number,
    y: number,
    w: number,
    h: number
  ): void {
    const idx = this.count;
    if (idx >= MAX_HIT_REGIONS) {
      this.overflowCount += 1;
      return;
    }
    this.shape[idx] = HIT_SHAPE_RECT;
    this.kind[idx] = kind | 0;
    this.targetId[idx] = targetId | 0;
    this.aux[idx] = aux | 0;
    this.x[idx] = x;
    this.y[idx] = y;
    this.w[idx] = w;
    this.h[idx] = h;
    this.count = idx + 1;
  }

  public addCircle(
    kind: number,
    targetId: number,
    aux: number,
    cx: number,
    cy: number,
    radius: number
  ): void {
    const idx = this.count;
    if (idx >= MAX_HIT_REGIONS) {
      this.overflowCount += 1;
      return;
    }
    this.shape[idx] = HIT_SHAPE_CIRCLE;
    this.kind[idx] = kind | 0;
    this.targetId[idx] = targetId | 0;
    this.aux[idx] = aux | 0;
    this.x[idx] = cx;
    this.y[idx] = cy;
    this.w[idx] = radius;
    this.h[idx] = radius;
    this.count = idx + 1;
  }

  public hitTest(px: number, py: number, out: HitTestResult): number {
    out.found = 0;
    out.regionIndex = -1;
    out.shape = 0;
    out.kind = 0;
    out.targetId = 0;
    out.aux = 0;
    for (let i = this.count - 1; i >= 0; i--) {
      const s = this.shape[i];
      let hit = false;
      if (s === HIT_SHAPE_RECT) {
        hit = pointInRect(px, py, this.x[i], this.y[i], this.w[i], this.h[i]);
      } else if (s === HIT_SHAPE_CIRCLE) {
        hit = pointInCircle(px, py, this.x[i], this.y[i], this.w[i]);
      }
      if (hit) {
        out.found = 1;
        out.regionIndex = i;
        out.shape = s;
        out.kind = this.kind[i];
        out.targetId = this.targetId[i];
        out.aux = this.aux[i];
        out.x = this.x[i];
        out.y = this.y[i];
        out.w = this.w[i];
        out.h = this.h[i];
        return 1;
      }
    }
    return 0;
  }
}
