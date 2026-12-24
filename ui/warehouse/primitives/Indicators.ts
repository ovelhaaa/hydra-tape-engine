/**
 * Warehouse UI Kit — Indicators & Instrument Readouts (M1.2)
 *
 * Physical translucent domed LED lenses, recessed dark instrument windows with
 * mechanical bezels, engraved status tags, and segmented hardware bar meters.
 */

import {
  RenderCommandBuffer,
  TEXT_ALIGN_CENTER,
  TEXT_ALIGN_LEFT,
  TEXT_ALIGN_RIGHT,
} from '../rendering/RenderCommandBuffer';
import {
  WH_ALUMINUM_SHADOW,
  WH_AMBER,
  WH_AMBER_DIM,
  WH_AMBER_TINT,
  WH_BEVEL_LIGHT,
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
  WH_PANEL_SUB,
  WH_RADIUS_CONTROL,
  WH_STEEL_DARK,
} from '../theme/WarehouseTheme';

/**
 * Physical translucent domed LED lens with dark machined bezel, subtle
 * halo when illuminated, bright core, and upper-left glass specular pinpoint.
 */
export function drawLEDIndicator(
  cmd: RenderCommandBuffer,
  cx: number,
  cy: number,
  radius: number,
  active: boolean,
  litColor: number = WH_ORANGE,
  dimColor: number = WH_AMBER_DIM
): void {
  // Machined recessed bezel collar
  cmd.fillCircle(cx, cy, radius + 1.6, WH_CHARCOAL_DEEP);
  cmd.strokeCircle(cx, cy, radius + 1.3, 0.8, WH_STEEL_DARK);

  if (active) {
    // Restrained surrounding lens glow (no excessive bloom)
    const halo = litColor === WH_AMBER ? WH_AMBER_TINT : WH_ORANGE_TINT;
    cmd.fillCircle(cx, cy, radius + 3.0, halo);
    // Saturated translucent dome
    cmd.fillCircle(cx, cy, radius, litColor);
    // Bright internal core filament
    cmd.fillCircle(cx, cy, radius * 0.56, WH_AMBER);
    // Upper-left glass lens specular pinpoint
    cmd.fillCircle(cx - radius * 0.3, cy - radius * 0.3, Math.max(0.8, radius * 0.3), WH_INK_LIGHT);
  } else {
    cmd.fillCircle(cx, cy, radius, dimColor);
    // Subtle unlit dome glass glint
    cmd.fillCircle(cx - radius * 0.28, cy - radius * 0.28, Math.max(0.6, radius * 0.24), WH_GRAPHITE);
  }
}

/**
 * Recessed dark instrument readout window with mechanical bezel,
 * inner top/left shadow lips, and warm amber/cream tabular readout.
 */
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
  // Outer bevel lip
  cmd.drawLine(x, y + h + 1, x + w, y + h + 1, 1.0, WH_BEVEL_LIGHT);
  cmd.drawLine(x, y - 1, x + w, y - 1, 0.8, WH_ALUMINUM_SHADOW);

  cmd.fillRoundedRect(x, y, w, h, WH_RADIUS_CONTROL, WH_CHARCOAL);
  // Inner recessed shadow
  cmd.fillRect(x + 1, y + 1, w - 2, 3, WH_CHARCOAL_DEEP);
  cmd.fillRect(x + 1, y + 1, 2, h - 2, WH_CHARCOAL_DEEP);
  cmd.strokeRoundedRect(
    x,
    y,
    w,
    h,
    WH_RADIUS_CONTROL,
    highlighted ? 1.4 : 1.1,
    highlighted ? WH_ORANGE : WH_DARK_BORDER
  );

  const hasSub = unitOrSub.length > 0;
  const valY = hasSub ? y + h * 0.54 + fontSize * 0.14 : y + h * 0.5 + fontSize * 0.34;
  cmd.drawText(valueText, x + w * 0.5, valY, fontSize, valueColor, TEXT_ALIGN_CENTER, 1, 1);
  if (hasSub) {
    cmd.drawText(unitOrSub, x + w * 0.5, y + h - 5, 7.5, WH_INK_LIGHT_MUTED, TEXT_ALIGN_CENTER, 1, 1);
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
  const bg = darkVariant ? WH_CHARCOAL : WH_PANEL_SUB;
  const border = darkVariant ? WH_DARK_BORDER : WH_BORDER_HAIRLINE;
  const labelCol = darkVariant ? WH_INK_LIGHT_MUTED : WH_INK_MUTED;
  const valCol = darkVariant ? WH_AMBER : WH_INK_BLACK;
  cmd.fillRoundedRect(x, y, w, h, WH_RADIUS_CONTROL, bg);
  if (darkVariant) {
    cmd.fillRect(x + 1, y + 1, w - 2, 2, WH_CHARCOAL_DEEP);
  }
  cmd.strokeRoundedRect(x, y, w, h, WH_RADIUS_CONTROL, 1.0, border);
  const textY = y + h * 0.5 + 3.2;
  cmd.drawText(label, x + 7, textY, 8.2, labelCol, TEXT_ALIGN_LEFT, 1, 0);
  cmd.drawText(valueText, x + w - 7, textY, 9.0, valCol, TEXT_ALIGN_RIGHT, 1, 1);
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
