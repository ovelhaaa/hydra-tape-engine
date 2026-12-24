/**
 * Warehouse UI Kit — Structural Primitives (Panel, RecessedBay, SectionHeader, Divider, Label)
 *
 * Crisp, restrained industrial metal panels with subtle 1px bevel highlights
 * and screen-printed typography. Zero soft SaaS card tropes.
 */

import {
  RenderCommandBuffer,
  TEXT_ALIGN_LEFT,
  TEXT_ALIGN_RIGHT,
} from '../rendering/RenderCommandBuffer';
import {
  WH_BEVEL_LIGHT,
  WH_BORDER_HAIRLINE,
  WH_BORDER_STRONG,
  WH_CHARCOAL,
  WH_CHARCOAL_DEEP,
  WH_DARK_BORDER,
  WH_INK_BLACK,
  WH_INK_MUTED,
  WH_ORANGE,
  WH_PANEL_LIGHT,
  WH_PANEL_SUB,
  WH_RADIUS_BAY,
  WH_RADIUS_PANEL,
} from '../theme/WarehouseTheme';

export function drawPanel(
  cmd: RenderCommandBuffer,
  x: number,
  y: number,
  w: number,
  h: number,
  elevated: boolean = false
): void {
  const bg = elevated ? WH_PANEL_LIGHT : WH_PANEL_SUB;
  cmd.fillRoundedRect(x, y, w, h, WH_RADIUS_PANEL, bg);
  // Subtle machined top highlight line
  cmd.drawLine(x + 1, y + 1, x + w - 1, y + 1, 1.0, WH_BEVEL_LIGHT);
  cmd.strokeRoundedRect(x, y, w, h, WH_RADIUS_PANEL, 1.0, WH_BORDER_HAIRLINE);
}

export function drawRecessedBay(
  cmd: RenderCommandBuffer,
  x: number,
  y: number,
  w: number,
  h: number,
  borderColor: number = WH_DARK_BORDER
): void {
  // Subtle outer bright chamfer lip on bottom edge for physical depth
  cmd.drawLine(x + 1, y + h + 1, x + w - 1, y + h + 1, 1.0, WH_BEVEL_LIGHT);
  cmd.fillRoundedRect(x, y, w, h, WH_RADIUS_BAY, WH_CHARCOAL);
  // Inner top recessed shadow edge
  cmd.fillRect(x + 1, y + 1, w - 2, 3, WH_CHARCOAL_DEEP);
  cmd.strokeRoundedRect(x, y, w, h, WH_RADIUS_BAY, 1.25, borderColor);
}

export function drawSectionHeader(
  cmd: RenderCommandBuffer,
  x: number,
  y: number,
  w: number,
  title: string,
  subText: string = '',
  accentMark: boolean = false
): void {
  const titleX = accentMark ? x + 10 : x;
  if (accentMark) {
    cmd.fillRect(x, y - 8, 4, 9, WH_ORANGE);
  }
  cmd.drawText(title, titleX, y, 10.5, WH_INK_BLACK, TEXT_ALIGN_LEFT, 1, 0);
  if (subText.length > 0) {
    cmd.drawText(subText, x + w, y, 9.0, WH_INK_MUTED, TEXT_ALIGN_RIGHT, 0, 1);
  }
  cmd.drawLine(x, y + 6, x + w, y + 6, 1.0, WH_BORDER_STRONG);
}

export function drawDivider(
  cmd: RenderCommandBuffer,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  dark: boolean = false
): void {
  cmd.drawLine(x1, y1, x2, y2, 1.0, dark ? WH_DARK_BORDER : WH_BORDER_HAIRLINE);
}

export function drawLabel(
  cmd: RenderCommandBuffer,
  text: string,
  x: number,
  y: number,
  fontSize: number = 9.5,
  color: number = WH_INK_MUTED,
  align: number = TEXT_ALIGN_LEFT,
  bold: number = 1,
  mono: number = 0
): void {
  cmd.drawText(text, x, y, fontSize, color, align, bold, mono);
}
