/**
 * Warehouse UI Kit — Tactile ToggleButton & Momentary PushButton Controls
 *
 * Crisp rectangular electromechanical hardware switches with recessed LED
 * pilot indicators and unambiguous active/inactive contrast.
 */

import {
  RenderCommandBuffer,
  TEXT_ALIGN_CENTER,
} from '../rendering/RenderCommandBuffer';
import {
  WH_AMBER_DIM,
  WH_BEVEL_LIGHT,
  WH_BORDER_HAIRLINE,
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
  WH_ORANGE_LIT,
  WH_ORANGE_MUTED,
  WH_PANEL_HOVER,
  WH_PANEL_LIGHT,
  WH_PANEL_SUB,
  WH_RADIUS_CONTROL,
} from '../theme/WarehouseTheme';

export function drawToggleButton(
  cmd: RenderCommandBuffer,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  active: boolean,
  hovered: boolean,
  pressed: boolean,
  accentColor: number = WH_ORANGE,
  fontSize: number = 9.5,
  darkVariant: boolean = false,
  showLed: boolean = true
): void {
  let fill = darkVariant ? WH_GRAPHITE : WH_PANEL_LIGHT;
  let border = darkVariant ? WH_DARK_BORDER : WH_BORDER_STRONG;
  let textCol = darkVariant ? WH_INK_LIGHT_MUTED : WH_INK_BLACK;

  if (active) {
    fill = pressed ? WH_ORANGE_MUTED : (darkVariant ? WH_CHARCOAL : WH_GRAPHITE);
    border = accentColor;
    textCol = WH_INK_LIGHT;
  } else if (pressed) {
    fill = darkVariant ? WH_CHARCOAL : WH_PANEL_SUB;
    border = accentColor;
  } else if (hovered) {
    fill = darkVariant ? WH_GRAPHITE_LIGHT : WH_PANEL_HOVER;
    border = accentColor;
    textCol = darkVariant ? WH_INK_LIGHT : WH_INK_BLACK;
  }

  cmd.fillRoundedRect(x, y, w, h, WH_RADIUS_CONTROL, fill);
  if (!active && !darkVariant) {
    cmd.drawLine(x + 1, y + 1, x + w - 1, y + 1, 1.0, WH_BEVEL_LIGHT);
  }
  cmd.strokeRoundedRect(x, y, w, h, WH_RADIUS_CONTROL, active ? 1.4 : 1.0, border);

  // Subtle top orange accent bar when active (industrial hardware cap style)
  if (active) {
    cmd.fillRect(x + 1, y + 1, w - 2, 2.5, accentColor);
  }

  if (showLed) {
    const ledX = x + 10;
    const ledY = y + h * 0.5;
    cmd.fillCircle(ledX, ledY, 3.0, active ? accentColor : (darkVariant ? WH_DARK_BORDER : WH_AMBER_DIM));
    if (active) {
      cmd.fillCircle(ledX - 0.8, ledY - 0.8, 0.9, WH_INK_LIGHT);
    }
  }

  const textX = showLed ? x + w * 0.5 + 5 : x + w * 0.5;
  cmd.drawText(
    label,
    textX,
    y + h * 0.5 + fontSize * 0.35,
    fontSize,
    textCol,
    TEXT_ALIGN_CENTER,
    1,
    0
  );
}

export function drawPushButton(
  cmd: RenderCommandBuffer,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  hovered: boolean,
  pressed: boolean,
  primary: boolean = false,
  fontSize: number = 10.0
): void {
  let fill = WH_PANEL_LIGHT;
  let border = WH_BORDER_STRONG;
  let textCol = WH_INK_BLACK;

  if (primary) {
    fill = pressed ? WH_ORANGE_MUTED : hovered ? WH_ORANGE_LIT : WH_ORANGE;
    border = pressed ? WH_ORANGE_MUTED : WH_ORANGE_MUTED;
    textCol = WH_INK_LIGHT;
  } else if (pressed) {
    fill = WH_PANEL_SUB;
    border = WH_ORANGE;
    textCol = WH_INK_BLACK;
  } else if (hovered) {
    fill = WH_PANEL_HOVER;
    border = WH_ORANGE;
    textCol = WH_INK_BLACK;
  }

  cmd.fillRoundedRect(x, y, w, h, WH_RADIUS_CONTROL, fill);
  if (!pressed && !primary) {
    cmd.drawLine(x + 1, y + 1, x + w - 1, y + 1, 1.0, WH_BEVEL_LIGHT);
  }
  cmd.strokeRoundedRect(x, y, w, h, WH_RADIUS_CONTROL, 1.0, border);
  cmd.drawText(
    label,
    x + w * 0.5,
    y + h * 0.5 + fontSize * 0.35,
    fontSize,
    textCol,
    TEXT_ALIGN_CENTER,
    1,
    0
  );
}

export function drawSubtleActionButton(
  cmd: RenderCommandBuffer,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  hovered: boolean,
  active: boolean = false,
  fontSize: number = 8.5
): void {
  const fill = active ? WH_GRAPHITE : hovered ? WH_PANEL_HOVER : WH_PANEL_SUB;
  const border = active ? WH_ORANGE : hovered ? WH_ORANGE : WH_BORDER_HAIRLINE;
  const textCol = active ? WH_INK_LIGHT : hovered ? WH_INK_BLACK : WH_INK_MUTED;
  cmd.fillRoundedRect(x, y, w, h, WH_RADIUS_CONTROL, fill);
  cmd.strokeRoundedRect(x, y, w, h, WH_RADIUS_CONTROL, 1.0, border);
  cmd.drawText(
    label,
    x + w * 0.5,
    y + h * 0.5 + fontSize * 0.35,
    fontSize,
    textCol,
    TEXT_ALIGN_CENTER,
    1,
    1
  );
}
