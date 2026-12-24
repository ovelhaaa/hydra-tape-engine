/**
 * Warehouse UI Kit — Indicators & Readouts (LEDIndicator, NumericDisplay, ValueReadout, Meter)
 *
 * Industrial pilot lamps, dark recessed tabular OLED readouts, and segmented
 * bar meters built strictly from portable vector primitives.
 */

import {
  RenderCommandBuffer,
  TEXT_ALIGN_CENTER,
  TEXT_ALIGN_LEFT,
  TEXT_ALIGN_RIGHT,
} from '../rendering/RenderCommandBuffer';
import {
  WH_AMBER,
  WH_AMBER_DIM,
  WH_BORDER_HAIRLINE,
  WH_CHARCOAL,
  WH_CHARCOAL_DEEP,
  WH_DARK_BORDER,
  WH_GRAPHITE,
  WH_INK_BLACK,
  WH_INK_LIGHT,
  WH_INK_LIGHT_MUTED,
  WH_INK_MUTED,
  WH_OLIVE,
  WH_OLIVE_DARK,
  WH_ORANGE,
  WH_ORANGE_LIT,
  WH_ORANGE_TINT,
  WH_PANEL_LIGHT,
  WH_RADIUS_CONTROL,
} from '../theme/WarehouseTheme';

export function drawLEDIndicator(
  cmd: RenderCommandBuffer,
  cx: number,
  cy: number,
  radius: number,
  active: boolean,
  litColor: number = WH_ORANGE,
  dimColor: number = WH_AMBER_DIM
): void {
  // Machined bezel ring
  cmd.fillCircle(cx, cy, radius + 1.5, WH_GRAPHITE);
  if (active) {
    cmd.fillCircle(cx, cy, radius + 3.0, WH_ORANGE_TINT);
    cmd.fillCircle(cx, cy, radius, litColor);
    // Crisp specular pinpoint on upper-left lens
    cmd.fillCircle(cx - radius * 0.28, cy - radius * 0.28, radius * 0.28, WH_INK_LIGHT);
  } else {
    cmd.fillCircle(cx, cy, radius, dimColor);
  }
}

export function drawNumericDisplay(
  cmd: RenderCommandBuffer,
  x: number,
  y: number,
  w: number,
  h: number,
  valueText: string,
  unitOrSub: string,
  valueColor: number = WH_INK_LIGHT,
  highlighted: boolean = false,
  fontSize: number = 20
): void {
  cmd.fillRoundedRect(x, y, w, h, WH_RADIUS_CONTROL, WH_CHARCOAL);
  cmd.fillRect(x + 1, y + 1, w - 2, 2, WH_CHARCOAL_DEEP);
  cmd.strokeRoundedRect(
    x,
    y,
    w,
    h,
    WH_RADIUS_CONTROL,
    highlighted ? 1.4 : 1.0,
    highlighted ? WH_ORANGE : WH_DARK_BORDER
  );
  const hasSub = unitOrSub.length > 0;
  const valY = hasSub ? y + h * 0.54 + fontSize * 0.14 : y + h * 0.5 + fontSize * 0.34;
  cmd.drawText(valueText, x + w * 0.5, valY, fontSize, valueColor, TEXT_ALIGN_CENTER, 1, 1);
  if (hasSub) {
    cmd.drawText(unitOrSub, x + w * 0.5, y + h - 5, 8.0, WH_INK_LIGHT_MUTED, TEXT_ALIGN_CENTER, 1, 1);
  }
}

export function drawValueReadout(
  cmd: RenderCommandBuffer,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  valueText: string,
  darkVariant: boolean = false
): void {
  const bg = darkVariant ? WH_CHARCOAL : WH_PANEL_LIGHT;
  const border = darkVariant ? WH_DARK_BORDER : WH_BORDER_HAIRLINE;
  const labelCol = darkVariant ? WH_INK_LIGHT_MUTED : WH_INK_MUTED;
  const valCol = darkVariant ? WH_INK_LIGHT : WH_INK_BLACK;
  cmd.fillRoundedRect(x, y, w, h, WH_RADIUS_CONTROL, bg);
  cmd.strokeRoundedRect(x, y, w, h, WH_RADIUS_CONTROL, 1.0, border);
  const textY = y + h * 0.5 + 3.5;
  cmd.drawText(label, x + 7, textY, 8.5, labelCol, TEXT_ALIGN_LEFT, 1, 0);
  cmd.drawText(valueText, x + w - 7, textY, 9.5, valCol, TEXT_ALIGN_RIGHT, 1, 1);
}

export function drawMeter(
  cmd: RenderCommandBuffer,
  x: number,
  y: number,
  w: number,
  h: number,
  level: number,
  segments: number = 12
): void {
  const v = level < 0 ? 0 : level > 1 ? 1 : level;
  cmd.fillRoundedRect(x, y, w, h, WH_RADIUS_CONTROL, WH_CHARCOAL);
  cmd.strokeRoundedRect(x, y, w, h, WH_RADIUS_CONTROL, 1.0, WH_DARK_BORDER);
  const pad = 2.0;
  const gap = 1.5;
  const availW = w - pad * 2.0;
  const segW = (availW - gap * (segments - 1)) / segments;
  const lit = Math.round(v * segments);
  for (let i = 0; i < segments; i++) {
    const sx = x + pad + i * (segW + gap);
    let col = WH_OLIVE_DARK;
    if (i < lit) {
      const ratio = i / segments;
      if (ratio >= 0.82) col = WH_ORANGE_LIT;
      else if (ratio >= 0.62) col = WH_AMBER;
      else col = WH_OLIVE;
    }
    cmd.fillRect(sx, y + 2.0, segW, h - 4.0, col);
  }
}
