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
import { HydraEditorState } from '../model/HydraEditorState';
import { HydraHelpEntry, resolveHydraHelp } from '../model/HydraHelpCatalog';

const TOOLTIP_MARGIN = 8.0;
const TOOLTIP_GAP = 9.0;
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

  public draw(cmd: RenderCommandBuffer, state: HydraEditorState): number {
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

    // Smart anchor placement: prefer above control, then below, then right/left,
    // strictly clamped within [TOOLTIP_MARGIN, width/height - TOOLTIP_MARGIN].
    const ax = tip.anchorX;
    const ay = tip.anchorY;
    const aw = tip.anchorW;
    const ah = tip.anchorH;
    const anchorCx = ax + aw * 0.5;
    const anchorCy = ay + ah * 0.5;

    let bx = anchorCx - boxW * 0.5;
    let by = ay - boxH - TOOLTIP_GAP;

    if (by < TOOLTIP_MARGIN) {
      // Flip below control when near top border
      by = ay + ah + TOOLTIP_GAP;
    }
    if (by + boxH > state.height - TOOLTIP_MARGIN) {
      // If neither above nor below fits, place beside control
      if (ax + aw + TOOLTIP_GAP + boxW <= state.width - TOOLTIP_MARGIN) {
        bx = ax + aw + TOOLTIP_GAP;
        by = anchorCy - boxH * 0.5;
      } else if (ax - TOOLTIP_GAP - boxW >= TOOLTIP_MARGIN) {
        bx = ax - TOOLTIP_GAP - boxW;
        by = anchorCy - boxH * 0.5;
      }
    }

    // Final hard clamp inside editor frame (clipping mathematically impossible)
    if (bx < TOOLTIP_MARGIN) bx = TOOLTIP_MARGIN;
    if (bx + boxW > state.width - TOOLTIP_MARGIN) {
      bx = state.width - TOOLTIP_MARGIN - boxW;
    }
    if (by < TOOLTIP_MARGIN) by = TOOLTIP_MARGIN;
    if (by + boxH > state.height - TOOLTIP_MARGIN) {
      by = state.height - TOOLTIP_MARGIN - boxH;
    }

    bx = Math.round(bx);
    by = Math.round(by);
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
