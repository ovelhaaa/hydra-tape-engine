/**
 * Warehouse UI Kit — Preset Header Control
 *
 * Recessed dark preset display bay with Prev (<) and Next (>) hardware steppers
 * and a clear modified (*) state indicator.
 */

import {
  RenderCommandBuffer,
  TEXT_ALIGN_CENTER,
  TEXT_ALIGN_LEFT,
  TEXT_ALIGN_RIGHT,
} from '../rendering/RenderCommandBuffer';
import {
  WH_AMBER,
  WH_CHARCOAL,
  WH_CHARCOAL_DEEP,
  WH_DARK_BORDER,
  WH_GRAPHITE,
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

  // Prev stepper
  cmd.fillRoundedRect(x, y, stepW, h, WH_RADIUS_CONTROL, hoverPrev ? WH_GRAPHITE_LIGHT : WH_GRAPHITE);
  cmd.strokeRoundedRect(x, y, stepW, h, WH_RADIUS_CONTROL, 1.0, hoverPrev ? WH_ORANGE : WH_DARK_BORDER);
  cmd.drawText('<', x + stepW * 0.5, y + h * 0.5 + 4, 11, WH_INK_LIGHT, TEXT_ALIGN_CENTER, 1, 1);

  // Center OLED preset readout
  cmd.fillRoundedRect(displayX, y, displayW, h, WH_RADIUS_CONTROL, WH_CHARCOAL);
  cmd.fillRect(displayX + 1, y + 1, displayW - 2, 2, WH_CHARCOAL_DEEP);
  cmd.strokeRoundedRect(
    displayX,
    y,
    displayW,
    h,
    WH_RADIUS_CONTROL,
    1.0,
    modified ? WH_AMBER : WH_DARK_BORDER
  );

  const slotNum = presetIndex + 1;
  const slotTag = (slotNum < 10 ? '0' : '') + String(slotNum) + '/' + (presetCount < 10 ? '0' : '') + String(presetCount);
  cmd.drawText(slotTag, displayX + 8, y + h * 0.5 + 3.5, 9.0, WH_ORANGE, TEXT_ALIGN_LEFT, 1, 1);

  const displayName = modified ? presetName + ' *' : presetName;
  cmd.drawText(
    displayName,
    displayX + 48,
    y + h * 0.5 + 4.0,
    10.5,
    modified ? WH_AMBER : WH_INK_LIGHT,
    TEXT_ALIGN_LEFT,
    1,
    0
  );

  cmd.drawText('PRESET', displayX + displayW - 8, y + h * 0.5 + 3.5, 8.0, WH_INK_LIGHT_MUTED, TEXT_ALIGN_RIGHT, 1, 1);

  // Next stepper
  cmd.fillRoundedRect(nextX, y, stepW, h, WH_RADIUS_CONTROL, hoverNext ? WH_GRAPHITE_LIGHT : WH_GRAPHITE);
  cmd.strokeRoundedRect(nextX, y, stepW, h, WH_RADIUS_CONTROL, 1.0, hoverNext ? WH_ORANGE : WH_DARK_BORDER);
  cmd.drawText('>', nextX + stepW * 0.5, y + h * 0.5 + 4, 11, WH_INK_LIGHT, TEXT_ALIGN_CENTER, 1, 1);
}
