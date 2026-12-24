/**
 * Warehouse UI Kit — Flat Structure-of-Arrays (SoA) RenderCommandBuffer
 *
 * Adapted from MORSE GeaPanel (`ovelhaaa/morse`, experiments/geastack-ui/src/geapanel/RenderCommandBuffer.ts).
 * Pre-allocated, zero-allocation-per-frame vector drawing command buffer shared
 * identically across Web Canvas 2D and future native VSTGUI CDrawContext backends.
 *
 * Opcodes 1..13 intentionally match MORSE's proven VSTGUI command ABI so
 * native renderers can reuse the exact command stream decoder.
 */

export const CMD_CLEAR = 1;
export const CMD_FILL_RECT = 2;
export const CMD_STROKE_RECT = 3;
export const CMD_FILL_ROUNDED_RECT = 4;
export const CMD_STROKE_ROUNDED_RECT = 5;
export const CMD_FILL_CIRCLE = 6;
export const CMD_STROKE_CIRCLE = 7;
export const CMD_DRAW_ARC = 8;
export const CMD_DRAW_LINE = 9;
export const CMD_DRAW_TEXT = 10;
export const CMD_DRAW_PROGRESS_BAR = 11;
export const CMD_STROKE_POLYLINE = 12;
export const CMD_FILL_POLYGON = 13;

export const TEXT_ALIGN_LEFT = 0;
export const TEXT_ALIGN_CENTER = 1;
export const TEXT_ALIGN_RIGHT = 2;

export const FONT_WEIGHT_REGULAR = 0;
export const FONT_WEIGHT_BOLD = 1;
export const FONT_STYLE_MONO = 2;

export const MAX_RENDER_COMMANDS = 3072;
export const MAX_TEXT_ARENA_CHARS = 24576;
export const MAX_POLY_POINTS = 4096;

export class RenderCommandBuffer {
  public capacity: number = MAX_RENDER_COMMANDS;
  public count: number = 0;
  public overflowCount: number = 0;
  public textOverflowCount: number = 0;
  public polyOverflowCount: number = 0;

  // Flat SoA command arrays (allocated ONCE at construction)
  public opcodes: Int32Array = new Int32Array(MAX_RENDER_COMMANDS);
  public x: Float64Array = new Float64Array(MAX_RENDER_COMMANDS);
  public y: Float64Array = new Float64Array(MAX_RENDER_COMMANDS);
  public w: Float64Array = new Float64Array(MAX_RENDER_COMMANDS);
  public h: Float64Array = new Float64Array(MAX_RENDER_COMMANDS);
  public p0: Float64Array = new Float64Array(MAX_RENDER_COMMANDS);
  public p1: Float64Array = new Float64Array(MAX_RENDER_COMMANDS);
  public p2: Float64Array = new Float64Array(MAX_RENDER_COMMANDS);
  public color: Uint32Array = new Uint32Array(MAX_RENDER_COMMANDS);
  public color2: Uint32Array = new Uint32Array(MAX_RENDER_COMMANDS);
  public textOffset: Int32Array = new Int32Array(MAX_RENDER_COMMANDS);
  public textLength: Int32Array = new Int32Array(MAX_RENDER_COMMANDS);

  // Flat ASCII char-code arena (avoids per-frame string heap allocations)
  public textArena: Uint8Array = new Uint8Array(MAX_TEXT_ARENA_CHARS);
  public textArenaUsed: number = 0;

  // Flat 2D vertex arena for continuous tape path, reels, and geometric emblems
  public polyX: Float64Array = new Float64Array(MAX_POLY_POINTS);
  public polyY: Float64Array = new Float64Array(MAX_POLY_POINTS);
  public polyUsed: number = 0;

  public reset(): void {
    this.count = 0;
    this.textArenaUsed = 0;
    this.polyUsed = 0;
    this.overflowCount = 0;
    this.textOverflowCount = 0;
    this.polyOverflowCount = 0;
  }

  private push(
    opcode: number,
    x: number,
    y: number,
    w: number,
    h: number,
    p0: number,
    p1: number,
    p2: number,
    color: number,
    color2: number,
    tOff: number,
    tLen: number
  ): void {
    const idx = this.count;
    if (idx >= this.capacity) {
      this.overflowCount += 1;
      return;
    }
    this.opcodes[idx] = opcode;
    this.x[idx] = x;
    this.y[idx] = y;
    this.w[idx] = w;
    this.h[idx] = h;
    this.p0[idx] = p0;
    this.p1[idx] = p1;
    this.p2[idx] = p2;
    this.color[idx] = color >>> 0;
    this.color2[idx] = color2 >>> 0;
    this.textOffset[idx] = tOff;
    this.textLength[idx] = tLen;
    this.count = idx + 1;
  }

  public clear(color: number, width: number, height: number): void {
    this.push(CMD_CLEAR, 0, 0, width, height, 0, 0, 0, color, 0, 0, 0);
  }

  public fillRect(x: number, y: number, w: number, h: number, color: number): void {
    this.push(CMD_FILL_RECT, x, y, w, h, 0, 0, 0, color, 0, 0, 0);
  }

  public strokeRect(
    x: number,
    y: number,
    w: number,
    h: number,
    strokeWidth: number,
    color: number
  ): void {
    this.push(CMD_STROKE_RECT, x, y, w, h, strokeWidth, 0, 0, color, 0, 0, 0);
  }

  public fillRoundedRect(
    x: number,
    y: number,
    w: number,
    h: number,
    radius: number,
    color: number
  ): void {
    this.push(CMD_FILL_ROUNDED_RECT, x, y, w, h, radius, 0, 0, color, 0, 0, 0);
  }

  public strokeRoundedRect(
    x: number,
    y: number,
    w: number,
    h: number,
    radius: number,
    strokeWidth: number,
    color: number
  ): void {
    this.push(CMD_STROKE_ROUNDED_RECT, x, y, w, h, radius, strokeWidth, 0, color, 0, 0, 0);
  }

  public fillCircle(cx: number, cy: number, radius: number, color: number): void {
    this.push(CMD_FILL_CIRCLE, cx, cy, 0, 0, radius, 0, 0, color, 0, 0, 0);
  }

  public strokeCircle(
    cx: number,
    cy: number,
    radius: number,
    strokeWidth: number,
    color: number
  ): void {
    this.push(CMD_STROKE_CIRCLE, cx, cy, 0, 0, radius, strokeWidth, 0, color, 0, 0, 0);
  }

  public drawArc(
    cx: number,
    cy: number,
    radius: number,
    startRad: number,
    endRad: number,
    strokeWidth: number,
    color: number
  ): void {
    this.push(CMD_DRAW_ARC, cx, cy, radius, strokeWidth, startRad, endRad, 0, color, 0, 0, 0);
  }

  public drawLine(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    strokeWidth: number,
    color: number
  ): void {
    this.push(CMD_DRAW_LINE, x1, y1, x2, y2, strokeWidth, 0, 0, color, 0, 0, 0);
  }

  public drawProgressBar(
    x: number,
    y: number,
    w: number,
    h: number,
    fraction: number,
    radius: number,
    bgColor: number,
    fgColor: number
  ): void {
    const clamped = fraction < 0 ? 0 : fraction > 1 ? 1 : fraction;
    this.push(CMD_DRAW_PROGRESS_BAR, x, y, w, h, clamped, radius, 0, bgColor, fgColor, 0, 0);
  }

  public beginPoly(): number {
    return this.polyUsed;
  }

  public pushPolyPoint(px: number, py: number): void {
    const idx = this.polyUsed;
    if (idx >= MAX_POLY_POINTS) {
      this.polyOverflowCount += 1;
      return;
    }
    this.polyX[idx] = px;
    this.polyY[idx] = py;
    this.polyUsed = idx + 1;
  }

  public strokePolylineRange(
    startIdx: number,
    pointCount: number,
    strokeWidth: number,
    color: number
  ): void {
    if (pointCount < 2) return;
    this.push(CMD_STROKE_POLYLINE, startIdx, pointCount, strokeWidth, 0, 0, 0, 0, color, 0, 0, 0);
  }

  public fillPolygonRange(startIdx: number, pointCount: number, color: number): void {
    if (pointCount < 3) return;
    this.push(CMD_FILL_POLYGON, startIdx, pointCount, 0, 0, 0, 0, 0, color, 0, 0, 0);
  }

  public drawText(
    text: string,
    x: number,
    y: number,
    fontSize: number,
    color: number,
    align: number = TEXT_ALIGN_LEFT,
    bold: number = 0,
    mono: number = 0
  ): void {
    const start = this.textArenaUsed;
    let written = 0;
    const n = text.length;
    for (let i = 0; i < n; i++) {
      if (this.textArenaUsed >= MAX_TEXT_ARENA_CHARS) {
        this.textOverflowCount += 1;
        break;
      }
      let code = text.charCodeAt(i);
      if (code < 32 || code > 126) code = 63; // '?'
      this.textArena[this.textArenaUsed] = code;
      this.textArenaUsed += 1;
      written += 1;
    }
    this.push(CMD_DRAW_TEXT, x, y, fontSize, 0, align, bold, mono, color, 0, start, written);
  }
}
