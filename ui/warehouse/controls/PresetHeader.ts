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
  const travelY = pressed ? 1.2 : 0.0;
  const ky = y + travelY;
  const kh = h - travelY;
  cmd.fillRoundedRect(x, ky, w, kh, WH_RADIUS_CONTROL, hovered ? WH_GRAPHITE_CAP_HOVER : WH_GRAPHITE_CAP);
  cmd.strokeRoundedRect(
    x,
    ky,
    w,
    kh,
    WH_RADIUS_CONTROL,
    hovered ? 1.05 : 0.95,
    hovered ? WH_ORANGE : WH_CAVITY_BEZEL
  );
  cmd.drawText(glyph, x + w * 0.5, ky + kh * 0.5 + 3.8, 10.5, WH_INK_LIGHT, TEXT_ALIGN_CENTER, 1, 1);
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
  pressNext: boolean = false,
  hoverDisplay: boolean = false,
  browserOpen: boolean = false
): void {
  const stepW = 28;
  const displayX = x + stepW + 4;
  const displayW = w - (stepW + 4) * 2;
  const nextX = x + w - stepW;

  drawStepperKey(cmd, x, y, stepW, h, '<', hoverPrev, pressPrev);

  // Center recessed dark instrument preset window (click opens compact Preset Browser)
  cmd.fillRoundedRect(displayX, y, displayW, h, WH_RADIUS_CONTROL, WH_CHARCOAL);
  cmd.drawLine(displayX + 3, y + 4.8, displayX + displayW - 4, y + 4.8, 0.7, WH_DARK_BORDER);
  cmd.strokeRoundedRect(
    displayX,
    y,
    displayW,
    h,
    WH_RADIUS_CONTROL,
    browserOpen || modified || hoverDisplay ? 1.25 : 1.0,
    browserOpen || hoverDisplay ? WH_ORANGE : modified ? WH_AMBER : WH_CAVITY_BEZEL
  );

  const slotNum = presetIndex + 1;
  const slotTag =
    (slotNum < 10 ? '0' : '') + String(slotNum) + '/' + (presetCount < 10 ? '0' : '') + String(presetCount);
  cmd.drawText(slotTag, displayX + 10, y + h * 0.5 + 3.5, 9.0, WH_ORANGE, TEXT_ALIGN_LEFT, 1, 1);

  const maxChars = 19;
  const trimmedName = presetName.length > maxChars ? presetName.slice(0, maxChars - 2) + '..' : presetName;
  const displayName = modified ? trimmedName + ' *' : trimmedName;
  cmd.drawText(
    displayName,
    displayX + 52,
    y + h * 0.5 + 3.8,
    10.2,
    modified ? WH_AMBER : WH_INK_LIGHT,
    TEXT_ALIGN_LEFT,
    1,
    0
  );

  cmd.drawText(
    browserOpen ? '^' : 'v',
    displayX + displayW - 10,
    y + h * 0.5 + 3.2,
    8.2,
    browserOpen || hoverDisplay ? WH_ORANGE : WH_INK_LIGHT_MUTED,
    TEXT_ALIGN_RIGHT,
    1,
    1
  );

  drawStepperKey(cmd, nextX, y, stepW, h, '>', hoverNext, pressNext);
}
