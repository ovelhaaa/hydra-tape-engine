/**
 * Warehouse UI Kit — Equipment Selector Strip (M1.2)
 *
 * Recessed metal selector track housing tactile segmented tabs or enum options,
 * with crisp upper-left bevels and optional physical LED pilot indicators for
 * non-exclusive combinable DSP bays.
 */

import {
  RenderCommandBuffer,
  TEXT_ALIGN_CENTER,
} from '../rendering/RenderCommandBuffer';
import {
  WH_ALUMINUM_SHADOW,
  WH_BAKELITE,
  WH_BEVEL_LIGHT,
  WH_BORDER_STRONG,
  WH_CHARCOAL,
  WH_CHARCOAL_DEEP,
  WH_DARK_BORDER,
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
  // Subtle recessed inner top groove
  cmd.drawLine(
    x + 1,
    y + 1,
    x + w - 1,
    y + 1,
    1.0,
    darkVariant ? WH_CHARCOAL_DEEP : WH_ALUMINUM_SHADOW
  );
  // Subtle outer bottom chamfer
  if (!darkVariant) {
    cmd.drawLine(x + 1, y + h + 0.5, x + w - 1, y + h + 0.5, 0.8, WH_BEVEL_LIGHT);
  }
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
    cmd.fillRoundedRect(rx, ry, rw, rh, 1.5, darkVariant ? WH_ORANGE : WH_BAKELITE);
    if (!darkVariant) {
      cmd.fillRect(rx, ry, rw, 2.2, WH_ORANGE);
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
    const lx = rx + 8;
    const ly = y + h * 0.5;
    cmd.fillCircle(lx, ly, 3.2, WH_CHARCOAL_DEEP);
    cmd.fillCircle(lx, ly, 2.3, ledColor);
    cmd.fillCircle(lx - 0.6, ly - 0.6, 0.7, WH_INK_LIGHT);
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
