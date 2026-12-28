/**
 * HYDRA — Shared Contextual Tooltip Renderer (M3.3.2)
 *
 * Renders compact vintage studio equipment tags directly through the portable
 * `RenderCommandBuffer` (opcodes 1..13), ensuring 100% visual and functional
 * parity across Web Canvas 2D and Native VST3 VSTGUI at all supported scales
 * (75%..150%+).
 *
 * Never registers hit regions, never intercepts events, never allocates
 * unbounded buffers, and strictly clamps inside the 1200x760 editor bounds.
 */

import {
  HIT_SHAPE_CIRCLE,
  HitRegionRegistry,
} from '../../warehouse/interaction/HitTest';
import {
  RenderCommandBuffer,
  TEXT_ALIGN_LEFT,
} from '../../warehouse/rendering/RenderCommandBuffer';
import {
  WH_CHARCOAL,
  WH_DARK_BORDER,
  WH_GRAPHITE_LIGHT,
  WH_INK_LIGHT,
  WH_ORANGE,
  WH_RADIUS_CONTROL,
  WH_SHADOW_DEEP,
  WH_SHADOW_MED,
} from '../../warehouse/theme/WarehouseTheme';
import {
  HIT_KNOB,
  HIT_OVERLAY_BACKDROP,
  HIT_PRESET_ACTION,
  HIT_SETTINGS_TOGGLE,
} from '../editor/HydraLayout';
import { HydraEditorState } from '../model/HydraEditorState';
import { HydraHelpEntry, resolveHydraHelp } from '../model/HydraHelpCatalog';

const TOOLTIP_MARGIN = 8.0;
const TOOLTIP_GAP = 8.0;
const TOOLTIP_PAD_X = 11.0;
const TOOLTIP_PAD_Y = 8.0;
const TOOLTIP_ACCENT_W = 2.5;
const TOOLTIP_TITLE_FONT = 8.4;
const TOOLTIP_BODY_FONT = 9.2;
const TOOLTIP_LINE_HEIGHT = 13.0;
const TOOLTIP_TITLE_GAP = 4.5;
const TOOLTIP_MAX_TEXT_W = 228.0;
const TOOLTIP_MIN_BOX_W = 148.0;
const TOOLTIP_MAX_LINES = 4;

function rectOverlapArea(
  ax: number,
  ay: number,
  aw: number,
  ah: number,
  bx: number,
  by: number,
  bw: number,
  bh: number
): number {
  const x0 = ax > bx ? ax : bx;
  const y0 = ay > by ? ay : by;
  const ax1 = ax + aw;
  const bx1 = bx + bw;
  const ay1 = ay + ah;
  const by1 = by + bh;
  const x1 = ax1 < bx1 ? ax1 : bx1;
  const y1 = ay1 < by1 ? ay1 : by1;
  if (x1 <= x0 || y1 <= y0) return 0.0;
  return (x1 - x0) * (y1 - y0);
}

/**
 * Deterministic conservative ASCII glyph width estimator for Barlow Medium
 * (and mono titles), keeping wrapped lines safely inside the tooltip frame
 * across Chromium Skia, Cairo/Pango, and DirectWrite without DOM measurement.
 */
function estimateCharWidth(code: number, fontSize: number, mono: boolean): number {
  if (mono) {
    return fontSize * 0.63;
  }
  if (code === 32) return fontSize * 0.30; // space
  if (
    code === 105 || // i
    code === 108 || // l
    code === 73 || // I
    code === 46 || // .
    code === 44 || // ,
    code === 58 || // :
    code === 39 || // '
    code === 33 || // !
    code === 40 || // (
    code === 41 // )
  ) {
    return fontSize * 0.31;
  }
  if (code === 102 || code === 106 || code === 114 || code === 116 || code === 45 || code === 47) {
    return fontSize * 0.39;
  }
  if (code === 109 || code === 119 || code === 77 || code === 87 || code === 37) {
    return fontSize * 0.78;
  }
  if (code >= 65 && code <= 90) {
    return fontSize * 0.62;
  }
  return fontSize * 0.53;
}

function estimateTextWidth(text: string, fontSize: number, mono: boolean): number {
  let w = 0.0;
  for (let i = 0; i < text.length; i++) {
    w += estimateCharWidth(text.charCodeAt(i), fontSize, mono);
  }
  return w;
}

/**
 * Wraps plain ASCII body copy into at most `TOOLTIP_MAX_LINES` lines with
 * zero regex or dynamic object allocations (GeaStack strict-mode compatible).
 */
function wrapTooltipLines(
  text: string,
  maxLineWidth: number,
  outLines: Array<string>
): number {
  let lineCount = 0;
  let lineStart = 0;
  let lastSpace = -1;
  let lineWidth = 0.0;
  const n = text.length;

  for (let i = 0; i < n; i++) {
    const code = text.charCodeAt(i);
    if (code === 32) {
      lastSpace = i;
    }
    lineWidth += estimateCharWidth(code, TOOLTIP_BODY_FONT, false);

    if (lineWidth > maxLineWidth && i > lineStart) {
      let breakAt = lastSpace > lineStart ? lastSpace : i;
      if (lineCount === TOOLTIP_MAX_LINES - 1) {
        outLines[lineCount] = text.slice(lineStart, n);
        return lineCount + 1;
      }
      outLines[lineCount] = text.slice(lineStart, breakAt);
      lineCount += 1;
      lineStart = breakAt;
      while (lineStart < n && text.charCodeAt(lineStart) === 32) {
        lineStart += 1;
      }
      lastSpace = -1;
      lineWidth = 0.0;
      i = lineStart - 1;
    }
  }

  if (lineStart < n && lineCount < TOOLTIP_MAX_LINES) {
    outLines[lineCount] = text.slice(lineStart, n);
    lineCount += 1;
  }
  return lineCount;
}

export class HydraTooltipRenderer {
  private entry: HydraHelpEntry = new HydraHelpEntry();
  private wrappedLines: Array<string> = ['', '', '', ''];

  private scoreCandidate(
    cx: number,
    cy: number,
    boxW: number,
    boxH: number,
    ax: number,
    ay: number,
    aw: number,
    ah: number,
    originRegionIndex: number,
    hits: HitRegionRegistry | null,
    preferencePenalty: number,
    shiftPenalty: number
  ): number {
    // 1. Strongly penalize covering the originating control (including knob label/readout)
    let score = preferencePenalty + shiftPenalty;
    const selfOverlap = rectOverlapArea(cx, cy, boxW, boxH, ax, ay, aw, ah);
    if (selfOverlap > 0.0) {
      score += 1000000.0 + selfOverlap * 50.0;
    }

    // 2. Penalize overlapping neighboring interactive controls and their visual labels/badges
    if (hits !== null) {
      const n = hits.count;
      for (let i = 0; i < n; i++) {
        if (i === originRegionIndex) continue;
        const rk = hits.kind[i];
        if (rk === HIT_OVERLAY_BACKDROP) continue;
        if (rk === HIT_SETTINGS_TOGGLE && hits.targetId[i] < 0) continue;
        if (rk === HIT_PRESET_ACTION && hits.aux[i] === 0) continue;

        let ox = 0.0;
        let oy = 0.0;
        let ow = 0.0;
        let oh = 0.0;
        if (hits.shape[i] === HIT_SHAPE_CIRCLE) {
          const r = hits.w[i];
          const topPad = rk === HIT_KNOB ? (r >= 38.0 ? 22.0 : r >= 30.0 ? 16.0 : 14.0) : 0.0;
          const botPad = rk === HIT_KNOB ? (r >= 38.0 ? 15.0 : 12.0) : 0.0;
          ox = hits.x[i] - r;
          oy = hits.y[i] - r - topPad;
          ow = r * 2.0;
          oh = r * 2.0 + topPad + botPad;
        } else {
          ox = hits.x[i];
          oy = hits.y[i];
          ow = hits.w[i];
          oh = hits.h[i];
        }
        const ov = rectOverlapArea(cx, cy, boxW, boxH, ox, oy, ow, oh);
        if (ov > 0.0) {
          score += 500.0 + ov * 2.0;
        }
      }
    }
    return score;
  }

  public draw(
    cmd: RenderCommandBuffer,
    state: HydraEditorState,
    hits: HitRegionRegistry | null = null
  ): number {
    const tip = state.tooltip;
    if (tip.enabled === 0 || tip.visible === 0 || state.contextualHelp === 0) {
      tip.lastBoxW = 0.0;
      tip.lastBoxH = 0.0;
      return 0;
    }
    if (state.dragKind !== 0 || state.numericParamId >= 0) {
      tip.lastBoxW = 0.0;
      tip.lastBoxH = 0.0;
      return 0;
    }

    const found = resolveHydraHelp(
      state,
      tip.targetKind,
      tip.targetId,
      tip.targetAux,
      this.entry
    );
    if (found === 0 || this.entry.hasHelp === 0) {
      tip.lastBoxW = 0.0;
      tip.lastBoxH = 0.0;
      return 0;
    }

    const lineCount = wrapTooltipLines(this.entry.body, TOOLTIP_MAX_TEXT_W, this.wrappedLines);
    if (lineCount <= 0) {
      tip.lastBoxW = 0.0;
      tip.lastBoxH = 0.0;
      return 0;
    }

    // Measure compact box dimensions tightly around title + wrapped lines
    const titleW = estimateTextWidth(this.entry.title, TOOLTIP_TITLE_FONT, true) * 1.06;
    let maxBodyW = 0.0;
    for (let i = 0; i < lineCount; i++) {
      const lw = estimateTextWidth(this.wrappedLines[i], TOOLTIP_BODY_FONT, false) * 1.06;
      if (lw > maxBodyW) maxBodyW = lw;
    }
    let contentW = titleW > maxBodyW ? titleW : maxBodyW;
    if (contentW > TOOLTIP_MAX_TEXT_W + 14.0) {
      contentW = TOOLTIP_MAX_TEXT_W + 14.0;
    }

    let boxW = contentW + TOOLTIP_PAD_X * 2.0 + TOOLTIP_ACCENT_W + 4.0;
    if (boxW < TOOLTIP_MIN_BOX_W) boxW = TOOLTIP_MIN_BOX_W;
    const maxAllowedW = state.width - TOOLTIP_MARGIN * 2.0;
    if (boxW > maxAllowedW) boxW = maxAllowedW;

    const titleBlockH = TOOLTIP_TITLE_FONT + 2.0;
    const bodyBlockH = lineCount * TOOLTIP_LINE_HEIGHT;
    let boxH = TOOLTIP_PAD_Y * 2.0 + titleBlockH + TOOLTIP_TITLE_GAP + bodyBlockH;

    // Geometry-aware placement: evaluate Above, Below, Right, Left around the full
    // control visual rect, strictly clamped within editor bounds, picking minimum collision.
    const ax = tip.anchorX;
    const ay = tip.anchorY;
    const aw = tip.anchorW;
    const ah = tip.anchorH;
    const anchorCx = ax + aw * 0.5;
    const anchorCy = ay + ah * 0.5;
    const minX = TOOLTIP_MARGIN;
    const maxX = state.width - TOOLTIP_MARGIN - boxW;
    const minY = TOOLTIP_MARGIN;
    const maxY = state.height - TOOLTIP_MARGIN - boxH;

    let bestBx = minX;
    let bestBy = minY;
    let bestScore = 1e18;

    for (let dir = 0; dir < 4; dir++) {
      let rawX = anchorCx - boxW * 0.5;
      let rawY = ay - boxH - TOOLTIP_GAP;
      let pref = 0.0;

      if (dir === 0) {
        // Above control
        rawX = anchorCx - boxW * 0.5;
        rawY = ay - boxH - TOOLTIP_GAP;
        pref = 0.0;
      } else if (dir === 1) {
        // Below control
        rawX = anchorCx - boxW * 0.5;
        rawY = ay + ah + TOOLTIP_GAP;
        pref = 15.0;
      } else if (dir === 2) {
        // Right of control
        rawX = ax + aw + TOOLTIP_GAP;
        rawY = anchorCy - boxH * 0.5;
        pref = 30.0;
      } else {
        // Left of control
        rawX = ax - TOOLTIP_GAP - boxW;
        rawY = anchorCy - boxH * 0.5;
        pref = 35.0;
      }

      let clampedX = rawX;
      if (clampedX < minX) clampedX = minX;
      if (clampedX > maxX) clampedX = maxX;
      let clampedY = rawY;
      if (clampedY < minY) clampedY = minY;
      if (clampedY > maxY) clampedY = maxY;

      const shiftX = Math.abs(clampedX - rawX);
      const shiftY = Math.abs(clampedY - rawY);
      const shiftPenalty = shiftX * 0.5 + shiftY * 2.0;

      const score = this.scoreCandidate(
        clampedX,
        clampedY,
        boxW,
        boxH,
        ax,
        ay,
        aw,
        ah,
        tip.targetRegionIndex,
        hits,
        pref,
        shiftPenalty
      );
      if (score < bestScore) {
        bestScore = score;
        bestBx = clampedX;
        bestBy = clampedY;
      }
    }

    const bx = Math.round(bestBx);
    const by = Math.round(bestBy);
    boxW = Math.round(boxW);
    boxH = Math.round(boxH);

    tip.lastBoxX = bx;
    tip.lastBoxY = by;
    tip.lastBoxW = boxW;
    tip.lastBoxH = boxH;

    // 1. Grounded studio contact shadow (subtle, non-SaaS)
    cmd.fillRoundedRect(bx + 2.0, by + 3.5, boxW, boxH, WH_RADIUS_CONTROL, WH_SHADOW_DEEP);
    cmd.fillRoundedRect(bx + 1.0, by + 1.8, boxW, boxH, WH_RADIUS_CONTROL, WH_SHADOW_MED);

    // 2. Dark charcoal anodized equipment plate + subtle machined rim
    cmd.fillRoundedRect(bx, by, boxW, boxH, WH_RADIUS_CONTROL, WH_CHARCOAL);
    cmd.drawLine(bx + 2.0, by + 1.0, bx + boxW - 2.0, by + 1.0, 0.75, WH_GRAPHITE_LIGHT);
    cmd.strokeRoundedRect(bx, by, boxW, boxH, WH_RADIUS_CONTROL, 1.0, WH_DARK_BORDER);

    // 3. Compact Warehouse orange left index bar (technical equipment label cue)
    cmd.fillRect(bx + 1.0, by + 2.0, TOOLTIP_ACCENT_W, boxH - 4.0, WH_ORANGE);

    // 4. Compact uppercase Warehouse orange title
    const textX = bx + TOOLTIP_PAD_X + TOOLTIP_ACCENT_W;
    const titleBaselineY = by + TOOLTIP_PAD_Y + TOOLTIP_TITLE_FONT - 0.5;
    cmd.drawText(
      this.entry.title,
      textX,
      titleBaselineY,
      TOOLTIP_TITLE_FONT,
      WH_ORANGE,
      TEXT_ALIGN_LEFT,
      1,
      1
    );

    // 5. Off-white readable body copy (1-4 wrapped lines)
    const firstBodyY = titleBaselineY + TOOLTIP_TITLE_GAP + TOOLTIP_BODY_FONT;
    for (let i = 0; i < lineCount; i++) {
      cmd.drawText(
        this.wrappedLines[i],
        textX,
        firstBodyY + i * TOOLTIP_LINE_HEIGHT,
        TOOLTIP_BODY_FONT,
        WH_INK_LIGHT,
        TEXT_ALIGN_LEFT,
        0,
        0
      );
    }

    return 1;
  }
}
