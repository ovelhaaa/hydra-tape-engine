/**
 * Warehouse UI Kit — Segmented Selector Control
 *
 * Adapted from MORSE GeaPanel (`ovelhaaa/morse`, experiments/geastack-ui/src/geapanel/SegmentedControl.ts).
 * Recessed track housing mutually exclusive hardware selector segments, with
 * optional per-segment status LED (for non-exclusive DSP section tabs).
 */

import {
  RenderCommandBuffer,
  TEXT_ALIGN_CENTER,
} from '../rendering/RenderCommandBuffer';
import {
  WH_BORDER_STRONG,
  WH_CHARCOAL,
  WH_DARK_BORDER,
  WH_GRAPHITE,
  WH_GRAPHITE_LIGHT,
  WH_INK_BLACK,
  WH_INK_LIGHT,
  WH_INK_LIGHT_MUTED,
  WH_INK_MUTED,
  WH_ORANGE,
  WH_PANEL_HOVER,
  WH_PANEL_SUB,
  WH_RADIUS_CONTROL,
} from '../theme/WarehouseTheme';

export function drawSegmentedTrack(
  cmd: RenderCommandBuffer,
  x: number,
  y: number,
  w: number,
  h: number,
  darkVariant: boolean = false
): void {
  cmd.fillRoundedRect(
    x,
    y,
    w,
    h,
    WH_RADIUS_CONTROL,
    darkVariant ? WH_CHARCOAL : WH_PANEL_SUB
  );
  cmd.strokeRoundedRect(
    x,
    y,
    w,
    h,
    WH_RADIUS_CONTROL,
    1.0,
    darkVariant ? WH_DARK_BORDER : WH_BORDER_STRONG
  );
}

export function drawSegmentedOption(
  cmd: RenderCommandBuffer,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  selected: boolean,
  hovered: boolean,
  fontSize: number = 9.0,
  darkVariant: boolean = false,
  ledColor: number = 0
): void {
  const pad = 2;
  const rx = x + pad;
  const ry = y + pad;
  const rw = w - pad * 2;
  const rh = h - pad * 2;

  if (selected) {
    cmd.fillRoundedRect(rx, ry, rw, rh, 1.5, darkVariant ? WH_ORANGE : WH_GRAPHITE);
    if (!darkVariant) {
      cmd.fillRect(rx, ry, rw, 2.0, WH_ORANGE);
    }
  } else if (hovered) {
    cmd.fillRoundedRect(
      rx,
      ry,
      rw,
      rh,
      1.5,
      darkVariant ? WH_GRAPHITE_LIGHT : WH_PANEL_HOVER
    );
  }

  const hasLed = ledColor !== 0;
  if (hasLed) {
    cmd.fillCircle(rx + 8, y + h * 0.5, 2.5, ledColor);
  }

  const txtCol = selected
    ? WH_INK_LIGHT
    : darkVariant
    ? hovered
      ? WH_INK_LIGHT
      : WH_INK_LIGHT_MUTED
    : hovered
    ? WH_INK_BLACK
    : WH_INK_MUTED;

  const tx = hasLed ? x + w * 0.5 + 4 : x + w * 0.5;
  cmd.drawText(label, tx, y + h * 0.5 + fontSize * 0.35, fontSize, txtCol, TEXT_ALIGN_CENTER, 1, 0);
}
