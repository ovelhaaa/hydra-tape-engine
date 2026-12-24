/**
 * Warehouse UI Kit — Portable Geometry & Dirty-Rect Tracking
 *
 * Adapted from MORSE GeaPanel (`ovelhaaa/morse`, experiments/geastack-ui/src/geapanel/Geometry.ts).
 * Zero DOM dependencies, zero per-frame allocations, GeaStack-friendly types.
 */

export function clampValue(v: number, minVal: number, maxVal: number): number {
  if (!Number.isFinite(v)) return minVal;
  if (v < minVal) return minVal;
  if (v > maxVal) return maxVal;
  return v;
}

export function clamp01(v: number): number {
  return clampValue(v, 0.0, 1.0);
}

export function pointInRect(
  px: number,
  py: number,
  x: number,
  y: number,
  w: number,
  h: number
): boolean {
  return px >= x && px <= x + w && py >= y && py <= y + h;
}

export function pointInCircle(
  px: number,
  py: number,
  cx: number,
  cy: number,
  radius: number
): boolean {
  const dx = px - cx;
  const dy = py - cy;
  return dx * dx + dy * dy <= radius * radius;
}

export class Rect {
  public x: number;
  public y: number;
  public w: number;
  public h: number;

  constructor(x: number = 0, y: number = 0, w: number = 0, h: number = 0) {
    this.x = x;
    this.y = y;
    this.w = w;
    this.h = h;
  }

  public contains(px: number, py: number): boolean {
    return pointInRect(px, py, this.x, this.y, this.w, this.h);
  }
}

export class DirtyRect {
  public hasDirty: number = 0;
  public isFull: number = 0;
  public x0: number = 0;
  public y0: number = 0;
  public x1: number = 0;
  public y1: number = 0;

  public markFull(width: number, height: number): void {
    this.hasDirty = 1;
    this.isFull = 1;
    this.x0 = 0;
    this.y0 = 0;
    this.x1 = width;
    this.y1 = height;
  }

  public markRect(x: number, y: number, w: number, h: number): void {
    if (w <= 0 || h <= 0) return;
    const rx0 = x;
    const ry0 = y;
    const rx1 = x + w;
    const ry1 = y + h;
    if (this.hasDirty === 0) {
      this.hasDirty = 1;
      this.isFull = 0;
      this.x0 = rx0;
      this.y0 = ry0;
      this.x1 = rx1;
      this.y1 = ry1;
      return;
    }
    if (this.isFull !== 0) return;
    if (rx0 < this.x0) this.x0 = rx0;
    if (ry0 < this.y0) this.y0 = ry0;
    if (rx1 > this.x1) this.x1 = rx1;
    if (ry1 > this.y1) this.y1 = ry1;
  }

  public clear(): void {
    this.hasDirty = 0;
    this.isFull = 0;
    this.x0 = 0;
    this.y0 = 0;
    this.x1 = 0;
    this.y1 = 0;
  }

  public getWidth(): number {
    return this.hasDirty !== 0 ? this.x1 - this.x0 : 0;
  }

  public getHeight(): number {
    return this.hasDirty !== 0 ? this.y1 - this.y0 : 0;
  }
}
