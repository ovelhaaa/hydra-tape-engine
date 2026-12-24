/**
 * Warehouse UI Kit — Instrument Preset Header Control (M1.2)
 *
 * Recessed dark instrument preset window with warm cream/amber readout,
 * mechanical bevel frame, and machined Prev (<) / Next (>) stepper keys.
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
  WH_BAKELITE,
  WH_BAKELITE_HI,
  WH_BEVEL_LIGHT,
  WH_CHARCOAL,
  WH_CHARCOAL_DEEP,
  WH_DARK_BORDER,
  WH_GRAPHITE_LIGHT,
  WH_INK_LIGHT,
  WH_INK_LIGHT_MUTED,
  WH_ORANGE,
  WH_RADIUS_CONTROL,
} from '../theme/WarehouseTheme';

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
  hoverNext: boolean
): void {
  const stepW = 28;
  const displayX = x + stepW + 3;
  const displayW = w - (stepW + 3) * 2;
  const nextX = x + w - stepW;

  // Outer recessed chamfer beneath instrument module
  cmd.drawLine(displayX, y + h + 1, displayX + displayW, y + h + 1, 1.0, WH_BEVEL_LIGHT);
  cmd.drawLine(displayX, y - 1, displayX + displayW, y - 1, 0.8, WH_ALUMINUM_SHADOW);

  // Prev stepper
  cmd.fillRoundedRect(x, y, stepW, h, WH_RADIUS_CONTROL, hoverPrev ? WH_GRAPHITE_LIGHT : WH_BAKELITE);
  cmd.drawLine(x + 1, y + 1, x + stepW - 1, y + 1, 0.8, WH_BAKELITE_HI);
  cmd.strokeRoundedRect(x, y, stepW, h, WH_RADIUS_CONTROL, 1.0, hoverPrev ? WH_ORANGE : WH_DARK_BORDER);
  cmd.drawText('<', x + stepW * 0.5, y + h * 0.5 + 4, 11, WH_INK_LIGHT, TEXT_ALIGN_CENTER, 1, 1);

  // Center recessed dark instrument preset window
  cmd.fillRoundedRect(displayX, y, displayW, h, WH_RADIUS_CONTROL, WH_CHARCOAL);
  cmd.fillRect(displayX + 1, y + 1, displayW - 2, 3, WH_CHARCOAL_DEEP);
  cmd.strokeRoundedRect(
    displayX,
    y,
    displayW,
    h,
    WH_RADIUS_CONTROL,
    modified ? 1.3 : 1.0,
    modified ? WH_AMBER : WH_DARK_BORDER
  );

  const slotNum = presetIndex + 1;
  const slotTag =
    (slotNum < 10 ? '0' : '') + String(slotNum) + '/' + (presetCount < 10 ? '0' : '') + String(presetCount);
  cmd.drawText(slotTag, displayX + 9, y + h * 0.5 + 3.5, 9.0, WH_ORANGE, TEXT_ALIGN_LEFT, 1, 1);

  const displayName = modified ? presetName + ' *' : presetName;
  cmd.drawText(
    displayName,
    displayX + 50,
    y + h * 0.5 + 4.0,
    10.5,
    modified ? WH_AMBER : WH_INK_LIGHT,
    TEXT_ALIGN_LEFT,
    1,
    0
  );

  cmd.drawText('MEM', displayX + displayW - 9, y + h * 0.5 + 3.2, 7.5, WH_INK_LIGHT_MUTED, TEXT_ALIGN_RIGHT, 1, 1);

  // Next stepper
  cmd.fillRoundedRect(nextX, y, stepW, h, WH_RADIUS_CONTROL, hoverNext ? WH_GRAPHITE_LIGHT : WH_BAKELITE);
  cmd.drawLine(nextX + 1, y + 1, nextX + stepW - 1, y + 1, 0.8, WH_BAKELITE_HI);
  cmd.strokeRoundedRect(nextX, y, stepW, h, WH_RADIUS_CONTROL, 1.0, hoverNext ? WH_ORANGE : WH_DARK_BORDER);
  cmd.drawText('>', nextX + stepW * 0.5, y + h * 0.5 + 4, 11, WH_INK_LIGHT, TEXT_ALIGN_CENTER, 1, 1);
}
