/**
 * Warehouse UI Kit — HTML5 Canvas 2D Rendering Backend
 *
 * Adapted from MORSE (`ovelhaaa/morse`, experiments/geastack-ui/src/rendering/Canvas2DRenderer.ts).
 * Decodes the portable flat SoA `RenderCommandBuffer` (opcodes 1..13) into
 * crisp DPI-aware Canvas 2D vector drawing operations.
 *
 * All UI logic, layout, theme tokens, and hit-testing live in `ui/warehouse/` and
 * `ui/hydra/`. This backend is strictly a dumb stateless command decoder.
 */

import {
  CMD_CLEAR,
  CMD_DRAW_ARC,
  CMD_DRAW_LINE,
  CMD_DRAW_PROGRESS_BAR,
  CMD_DRAW_TEXT,
  CMD_FILL_CIRCLE,
  CMD_FILL_POLYGON,
  CMD_FILL_RECT,
  CMD_FILL_ROUNDED_RECT,
  CMD_STROKE_CIRCLE,
  CMD_STROKE_POLYLINE,
  CMD_STROKE_RECT,
  CMD_STROKE_ROUNDED_RECT,
  RenderCommandBuffer,
  TEXT_ALIGN_CENTER,
  TEXT_ALIGN_RIGHT,
} from '../../warehouse/rendering/RenderCommandBuffer';

const SANS_FONT_STACK = '"Barlow", "Space Grotesk", "Helvetica Neue", Arial, sans-serif';
const MONO_FONT_STACK = '"IBM Plex Mono", "JetBrains Mono", Consolas, "SFMono-Regular", monospace';

function traceRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rad = Math.max(0, Math.min(r, w * 0.5, h * 0.5));
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function decodeAsciiText(arena: Uint8Array, offset: number, length: number): string {
  if (length <= 0) return '';
  let out = '';
  const end = Math.min(arena.length, offset + length);
  for (let i = offset; i < end; i++) {
    out += String.fromCharCode(arena[i]);
  }
  return out;
}

export interface CanvasRenderOptions {
  logicalWidth: number;
  logicalHeight: number;
  dpr?: number;
  /** Optional preloaded official Warehouse logo image to composite crisply over header brand area */
  warehouseLogoImage?: HTMLImageElement | null;
}

export class Canvas2DRenderer {
  private colorCache = new Map<number, string>();

  private resolveColor(rgba: number): string {
    const key = rgba >>> 0;
    let cached = this.colorCache.get(key);
    if (!cached) {
      const r = (key >>> 24) & 0xff;
      const g = (key >>> 16) & 0xff;
      const b = (key >>> 8) & 0xff;
      const a = (key & 0xff) / 255;
      cached = a >= 0.999 ? `rgb(${r},${g},${b})` : `rgba(${r},${g},${b},${a.toFixed(3)})`;
      if (this.colorCache.size > 512) {
        this.colorCache.clear();
      }
      this.colorCache.set(key, cached);
    }
    return cached;
  }

  public render(
    ctx: CanvasRenderingContext2D,
    buffer: RenderCommandBuffer,
    options: CanvasRenderOptions
  ): void {
    const dpr = options.dpr && options.dpr > 0 ? options.dpr : 1;
    const canvas = ctx.canvas;
    const scaleX = canvas.width / Math.max(1, options.logicalWidth);
    const scaleY = canvas.height / Math.max(1, options.logicalHeight);

    ctx.save();
    ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    const count = buffer.count;
    const opcodes = buffer.opcodes;
    const xs = buffer.x;
    const ys = buffer.y;
    const ws = buffer.w;
    const hs = buffer.h;
    const p0s = buffer.p0;
    const p1s = buffer.p1;
    const p2s = buffer.p2;
    const colors = buffer.color;
    const colors2 = buffer.color2;
    const tOffs = buffer.textOffset;
    const tLens = buffer.textLength;
    const textArena = buffer.textArena;
    const polyX = buffer.polyX;
    const polyY = buffer.polyY;

    let lastFont = '';

    for (let i = 0; i < count; i++) {
      const op = opcodes[i];
      const x = xs[i];
      const y = ys[i];
      const w = ws[i];
      const h = hs[i];
      const p0 = p0s[i];
      const p1 = p1s[i];
      const p2 = p2s[i];

      switch (op) {
        case CMD_CLEAR: {
          ctx.fillStyle = this.resolveColor(colors[i]);
          ctx.fillRect(0, 0, w, h);
          break;
        }
        case CMD_FILL_RECT: {
          ctx.fillStyle = this.resolveColor(colors[i]);
          ctx.fillRect(x, y, w, h);
          break;
        }
        case CMD_STROKE_RECT: {
          ctx.strokeStyle = this.resolveColor(colors[i]);
          ctx.lineWidth = p0;
          ctx.strokeRect(x, y, w, h);
          break;
        }
        case CMD_FILL_ROUNDED_RECT: {
          traceRoundedRect(ctx, x, y, w, h, p0);
          ctx.fillStyle = this.resolveColor(colors[i]);
          ctx.fill();
          break;
        }
        case CMD_STROKE_ROUNDED_RECT: {
          traceRoundedRect(ctx, x, y, w, h, p0);
          ctx.strokeStyle = this.resolveColor(colors[i]);
          ctx.lineWidth = p1;
          ctx.stroke();
          break;
        }
        case CMD_FILL_CIRCLE: {
          ctx.beginPath();
          ctx.arc(x, y, Math.max(0, p0), 0, Math.PI * 2);
          ctx.fillStyle = this.resolveColor(colors[i]);
          ctx.fill();
          break;
        }
        case CMD_STROKE_CIRCLE: {
          ctx.beginPath();
          ctx.arc(x, y, Math.max(0, p0), 0, Math.PI * 2);
          ctx.strokeStyle = this.resolveColor(colors[i]);
          ctx.lineWidth = p1;
          ctx.stroke();
          break;
        }
        case CMD_DRAW_ARC: {
          ctx.beginPath();
          ctx.arc(x, y, Math.max(0, w), p0, p1, false);
          ctx.strokeStyle = this.resolveColor(colors[i]);
          ctx.lineWidth = h;
          ctx.stroke();
          break;
        }
        case CMD_DRAW_LINE: {
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(w, h);
          ctx.strokeStyle = this.resolveColor(colors[i]);
          ctx.lineWidth = p0;
          ctx.stroke();
          break;
        }
        case CMD_DRAW_PROGRESS_BAR: {
          traceRoundedRect(ctx, x, y, w, h, p1);
          ctx.fillStyle = this.resolveColor(colors[i]);
          ctx.fill();
          const fillW = w * p0;
          if (fillW > 0.5) {
            traceRoundedRect(ctx, x, y, fillW, h, p1);
            ctx.fillStyle = this.resolveColor(colors2[i]);
            ctx.fill();
          }
          break;
        }
        case CMD_STROKE_POLYLINE: {
          const startIdx = x | 0;
          const ptCount = y | 0;
          if (ptCount >= 2 && startIdx >= 0 && startIdx + ptCount <= polyX.length) {
            ctx.beginPath();
            ctx.moveTo(polyX[startIdx], polyY[startIdx]);
            for (let k = 1; k < ptCount; k++) {
              ctx.lineTo(polyX[startIdx + k], polyY[startIdx + k]);
            }
            ctx.strokeStyle = this.resolveColor(colors[i]);
            ctx.lineWidth = w;
            ctx.stroke();
          }
          break;
        }
        case CMD_FILL_POLYGON: {
          const startIdx = x | 0;
          const ptCount = y | 0;
          if (ptCount >= 3 && startIdx >= 0 && startIdx + ptCount <= polyX.length) {
            ctx.beginPath();
            ctx.moveTo(polyX[startIdx], polyY[startIdx]);
            for (let k = 1; k < ptCount; k++) {
              ctx.lineTo(polyX[startIdx + k], polyY[startIdx + k]);
            }
            ctx.closePath();
            ctx.fillStyle = this.resolveColor(colors[i]);
            ctx.fill();
          }
          break;
        }
        case CMD_DRAW_TEXT: {
          const text = decodeAsciiText(textArena, tOffs[i], tLens[i]);
          if (text.length === 0) break;
          const weight = p1 >= 0.5 ? '700' : '500';
          const family = p2 >= 0.5 ? MONO_FONT_STACK : SANS_FONT_STACK;
          const fontSpec = `${weight} ${w}px ${family}`;
          if (fontSpec !== lastFont) {
            ctx.font = fontSpec;
            lastFont = fontSpec;
          }
          ctx.fillStyle = this.resolveColor(colors[i]);
          ctx.textBaseline = 'alphabetic';
          if (p0 === TEXT_ALIGN_CENTER) {
            ctx.textAlign = 'center';
          } else if (p0 === TEXT_ALIGN_RIGHT) {
            ctx.textAlign = 'right';
          } else {
            ctx.textAlign = 'left';
          }
          ctx.fillText(text, x, y);
          break;
        }
        default:
          break;
      }
    }

    // Subtle crispness hint for hi-DPI monitors
    void dpr;
    ctx.restore();
  }
}
