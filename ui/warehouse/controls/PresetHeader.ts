/**
 * Warehouse UI Kit — Instrument Preset Header Control (M1.2.1)
 *
 * Recessed dark instrument preset window with machined outer bevel, glass
 * reflection hairline, warm cream/amber readout, and tactile mechanical
 * Prev (<) / Next (>) stepper switches seated in recessed cavities.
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
  WH_BEVEL_LIGHT,
  WH_CAVITY_BEZEL,
  WH_CAVITY_INNER,
  WH_CHARCOAL,
  WH_CHARCOAL_DEEP,
  WH_DARK_BORDER,
  WH_GRAPHITE_CAP,
  WH_GRAPHITE_CAP_HI,
  WH_GRAPHITE_CAP_HOVER,
  WH_GRAPHITE_SIDEWALL,
  WH_INK_LIGHT,
  WH_INK_LIGHT_MUTED,
  WH_ORANGE,
  WH_RADIUS_CONTROL,
} from '../theme/WarehouseTheme';

function drawStepperKey(
  cmd: RenderCommandBuffer,
  x: number,
  y: number,
  w: number,
  h: number,
  glyph: string,
  hovered: boolean,
  pressed: boolean
): void {
  cmd.drawLine(x, y - 0.8, x + w, y - 0.8, 0.9, WH_ALUMINUM_SHADOW);
  cmd.drawLine(x, y + h + 0.9, x + w, y + h + 0.9, 0.95, WH_BEVEL_LIGHT);
  cmd.fillRoundedRect(x, y, w, h, WH_RADIUS_CONTROL, WH_CAVITY_INNER);
  cmd.strokeRoundedRect(x, y, w, h, WH_RADIUS_CONTROL, 0.95, WH_CAVITY_BEZEL);

  const travelY = pressed ? 1.5 : 0.0;
  const sideH = pressed ? 0.7 : 2.2;
  const cx = x + 1.8;
  const cy = y + 1.8 + travelY;
  const cw = w - 3.6;
  const faceH = h - 3.6 - 2.2 - 0.6;

  cmd.fillRoundedRect(cx, cy, cw, faceH + sideH, 1.5, WH_GRAPHITE_SIDEWALL);
  cmd.fillRoundedRect(cx, cy, cw, faceH, 1.5, hovered ? WH_GRAPHITE_CAP_HOVER : WH_GRAPHITE_CAP);
  cmd.drawLine(cx + 1, cy + 0.8, cx + cw - 1, cy + 0.8, 0.85, WH_GRAPHITE_CAP_HI);
  if (hovered) {
    cmd.strokeRoundedRect(cx, cy, cw, faceH, 1.5, 0.85, WH_ORANGE);
  }
  cmd.drawText(glyph, x + w * 0.5, cy + faceH * 0.5 + 3.8, 10.5, WH_INK_LIGHT, TEXT_ALIGN_CENTER, 1, 1);
}

export function drawPresetHeader(
  cmd: RenderCommandBuffer,
  x: number,
  y: number,
  w: number,
  h: number,
  presetIndex: number,
  presetCount: number,
  presetName: string,
  modified: boolean,
  hoverPrev: boolean,
  hoverNext: boolean,
  pressPrev: boolean = false,
  pressNext: boolean = false
): void {
  const stepW = 28;
  const displayX = x + stepW + 4;
  const displayW = w - (stepW + 4) * 2;
  const nextX = x + w - stepW;

  drawStepperKey(cmd, x, y, stepW, h, '<', hoverPrev, pressPrev);

  // Center recessed dark instrument preset window
  cmd.drawLine(displayX, y - 0.8, displayX + displayW, y - 0.8, 0.9, WH_ALUMINUM_SHADOW);
  cmd.drawLine(displayX, y + h + 0.9, displayX + displayW, y + h + 0.9, 1.0, WH_BEVEL_LIGHT);
  cmd.fillRoundedRect(displayX, y, displayW, h, WH_RADIUS_CONTROL, WH_CHARCOAL);
  cmd.fillRect(displayX + 1, y + 1, displayW - 2, 3.2, WH_CHARCOAL_DEEP);
  cmd.fillRect(displayX + 1, y + 1, 2.2, h - 2, WH_CHARCOAL_DEEP);
  cmd.drawLine(displayX + 3, y + 4.8, displayX + displayW - 4, y + 4.8, 0.7, WH_DARK_BORDER);
  cmd.strokeRoundedRect(
    displayX,
    y,
    displayW,
    h,
    WH_RADIUS_CONTROL,
    modified ? 1.3 : 1.0,
    modified ? WH_AMBER : WH_CAVITY_BEZEL
  );

  const slotNum = presetIndex + 1;
  const slotTag =
    (slotNum < 10 ? '0' : '') + String(slotNum) + '/' + (presetCount < 10 ? '0' : '') + String(presetCount);
  cmd.drawText(slotTag, displayX + 10, y + h * 0.5 + 3.5, 9.0, WH_ORANGE, TEXT_ALIGN_LEFT, 1, 1);

  const displayName = modified ? presetName + ' *' : presetName;
  cmd.drawText(
    displayName,
    displayX + 52,
    y + h * 0.5 + 3.8,
    10.5,
    modified ? WH_AMBER : WH_INK_LIGHT,
    TEXT_ALIGN_LEFT,
    1,
    0
  );

  cmd.drawText('PRESET', displayX + displayW - 9, y + h * 0.5 + 3.0, 7.2, WH_INK_LIGHT_MUTED, TEXT_ALIGN_RIGHT, 1, 1);

  drawStepperKey(cmd, nextX, y, stepW, h, '>', hoverNext, pressNext);
}
