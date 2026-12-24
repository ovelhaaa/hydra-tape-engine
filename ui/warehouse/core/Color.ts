/**
 * Warehouse UI Kit — Packed 0xRRGGBBAA Color Helpers
 *
 * Adapted from MORSE GeaPanel (`ovelhaaa/morse`, experiments/geastack-ui/src/geapanel/Color.ts).
 * All colors are 32-bit unsigned integers (0xRRGGBBAA) stored directly in
 * TypedArrays for zero-allocation cross-backend transport (Canvas 2D, future
 * native VSTGUI CDrawContext, and offscreen rasterizers).
 */

export function rgbaHex(r: number, g: number, b: number, a: number = 255): number {
  const cr = r < 0 ? 0 : r > 255 ? 255 : r | 0;
  const cg = g < 0 ? 0 : g > 255 ? 255 : g | 0;
  const cb = b < 0 ? 0 : b > 255 ? 255 : b | 0;
  const ca = a < 0 ? 0 : a > 255 ? 255 : a | 0;
  return (((cr << 24) | (cg << 16) | (cb << 8) | ca) >>> 0);
}

export function withAlpha(color: number, alpha: number): number {
  const ca = alpha < 0 ? 0 : alpha > 255 ? 255 : alpha | 0;
  return (((color & 0xffffff00) | ca) >>> 0);
}

export function lerpColor(c0: number, c1: number, t: number): number {
  const k = t < 0 ? 0 : t > 1 ? 1 : t;
  const r0 = (c0 >>> 24) & 0xff;
  const g0 = (c0 >>> 16) & 0xff;
  const b0 = (c0 >>> 8) & 0xff;
  const a0 = c0 & 0xff;
  const r1 = (c1 >>> 24) & 0xff;
  const g1 = (c1 >>> 16) & 0xff;
  const b1 = (c1 >>> 8) & 0xff;
  const a1 = c1 & 0xff;
  return rgbaHex(
    Math.round(r0 + (r1 - r0) * k),
    Math.round(g0 + (g1 - g0) * k),
    Math.round(b0 + (b1 - b0) * k),
    Math.round(a0 + (a1 - a0) * k)
  );
}
