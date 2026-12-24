/**
 * Warehouse UI Kit — Electromechanical Pushbutton & Toggle Switch Controls (M1.2)
 *
 * Tactile rectangular hardware switches with recessed button wells, raised
 * inactive caps with upper-left highlight, depressed active Bakelite surfaces,
 * and integrated physical domed LED lenses.
 */

import { drawLEDIndicator } from '../primitives/Indicators';
import {
  RenderCommandBuffer,
  TEXT_ALIGN_CENTER,
} from '../rendering/RenderCommandBuffer';
import {
  WH_ALUMINUM_SHADOW,
  WH_AMBER_DIM,
  WH_BAKELITE,
  WH_BAKELITE_HI,
  WH_BEVEL_LIGHT,
  WH_BORDER_HAIRLINE,
  WH_BORDER_STRONG,
  WH_CHARCOAL,
  WH_CHARCOAL_DEEP,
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
  WH_SHADOW_SOFT,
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
  // Subtle recessed switch well outline
  if (!darkVariant) {
    cmd.fillRoundedRect(x - 1, y - 1, w + 2, h + 2, WH_RADIUS_CONTROL, WH_ALUMINUM_SHADOW);
  }

  let fill = darkVariant ? WH_GRAPHITE : WH_PANEL_LIGHT;
  let border = darkVariant ? WH_DARK_BORDER : WH_BORDER_STRONG;
  let textCol = darkVariant ? WH_INK_LIGHT_MUTED : WH_INK_BLACK;

  if (active) {
    fill = pressed ? WH_ORANGE_MUTED : (darkVariant ? WH_CHARCOAL : WH_BAKELITE);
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

  // Grounded contact shadow when raised (inactive)
  if (!active && !pressed && !darkVariant) {
    cmd.fillRoundedRect(x, y + 1.2, w, h, WH_RADIUS_CONTROL, WH_SHADOW_SOFT);
  }

  cmd.fillRoundedRect(x, y, w, h, WH_RADIUS_CONTROL, fill);

  if (active) {
    // Depressed top inner shadow + crisp accent stripe
    cmd.fillRect(x + 1, y + 1, w - 2, 2.5, accentColor);
    cmd.fillRect(x + 1, y + 3.5, w - 2, 1.5, WH_CHARCOAL_DEEP);
  } else if (!pressed && !darkVariant) {
    // Raised cap upper-left studio highlight & lower-right edge shade
    cmd.drawLine(x + 1, y + 1, x + w - 1, y + 1, 1.0, WH_BEVEL_LIGHT);
    cmd.drawLine(x + 1, y + 1, x + 1, y + h - 2, 0.9, WH_BEVEL_LIGHT);
    cmd.drawLine(x + 1, y + h - 1, x + w - 1, y + h - 1, 1.0, WH_ALUMINUM_SHADOW);
  } else if (active || darkVariant) {
    cmd.drawLine(x + 1, y + 1, x + w - 1, y + 1, 0.8, WH_BAKELITE_HI);
  }

  cmd.strokeRoundedRect(x, y, w, h, WH_RADIUS_CONTROL, active ? 1.3 : 1.0, border);

  if (showLed) {
    const ledX = x + 12;
    const ledY = y + h * 0.5 + (active ? 0.5 : 0);
    drawLEDIndicator(
      cmd,
      ledX,
      ledY,
      2.8,
      active,
      accentColor,
      darkVariant ? WH_DARK_BORDER : WH_AMBER_DIM
    );
  }

  const textX = showLed ? x + w * 0.5 + 6 : x + w * 0.5;
  const textY = y + h * 0.5 + fontSize * 0.35 + (active || pressed ? 0.5 : 0);
  cmd.drawText(label, textX, textY, fontSize, textCol, TEXT_ALIGN_CENTER, 1, 0);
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
  // Subtle recessed bezel well
  cmd.fillRoundedRect(x - 1, y - 1, w + 2, h + 2, WH_RADIUS_CONTROL, WH_ALUMINUM_SHADOW);

  let fill = WH_PANEL_LIGHT;
  let border = WH_BORDER_STRONG;
  let textCol = WH_INK_BLACK;

  if (primary) {
    fill = pressed ? WH_ORANGE_MUTED : hovered ? WH_ORANGE_LIT : WH_ORANGE;
    border = WH_ORANGE_MUTED;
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

  if (!pressed) {
    cmd.fillRoundedRect(x, y + 1.5, w, h, WH_RADIUS_CONTROL, WH_SHADOW_SOFT);
  }

  cmd.fillRoundedRect(x, y, w, h, WH_RADIUS_CONTROL, fill);

  if (primary) {
    if (!pressed) {
      cmd.drawLine(x + 1, y + 1, x + w - 1, y + 1, 1.2, WH_ORANGE_LIT);
      cmd.drawLine(x + 1, y + h - 1, x + w - 1, y + h - 1, 1.4, WH_ORANGE_MUTED);
    } else {
      cmd.fillRect(x + 1, y + 1, w - 2, 2.5, WH_ORANGE_MUTED);
    }
  } else if (!pressed) {
    cmd.drawLine(x + 1, y + 1, x + w - 1, y + 1, 1.0, WH_BEVEL_LIGHT);
    cmd.drawLine(x + 1, y + h - 1, x + w - 1, y + h - 1, 1.0, WH_ALUMINUM_SHADOW);
  }

  cmd.strokeRoundedRect(x, y, w, h, WH_RADIUS_CONTROL, 1.1, border);
  cmd.drawText(
    label,
    x + w * 0.5,
    y + h * 0.5 + fontSize * 0.35 + (pressed ? 0.8 : 0),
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
