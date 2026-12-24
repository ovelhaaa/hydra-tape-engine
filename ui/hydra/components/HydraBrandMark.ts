/**
 * HYDRA — Portable Vector Branding & Reserved Emblem Bay
 *
 * Vector reproduction of the official WAREHOUSE wordmark (referencing
 * `host/web/assets/warehouse-logo.jpg`: condensed black geometric letters with
 * the signature red-orange open doorway 'O') + dominant HYDRA title +
 * reserved square bay for the future three-headed magnetic-tape hydra emblem.
 *
 * Pure vector primitives only — compiles cleanly via GeaStack for native VSTGUI.
 */

import {
  RenderCommandBuffer,
  TEXT_ALIGN_CENTER,
  TEXT_ALIGN_LEFT,
} from '../../warehouse/rendering/RenderCommandBuffer';
import {
  WH_BORDER_HAIRLINE,
  WH_BORDER_STRONG,
  WH_CHARCOAL,
  WH_INK_BLACK,
  WH_INK_MUTED,
  WH_LOGO_RED,
  WH_ORANGE,
  WH_PANEL_SUB,
  WH_RADIUS_CONTROL,
  WH_WARM_GRAY,
} from '../../warehouse/theme/WarehouseTheme';

/**
 * Draws the geometric WAREHOUSE doorway-O mark as a compact portable vector
 * signature derived from the official Warehouse Plugins logo reference.
 */
function drawWarehouseDoorwayGlyph(
  cmd: RenderCommandBuffer,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  // Left dark interior doorway trapezoid (reproducing the open perspective door)
  const doorW = w * 0.44;
  const p0 = cmd.beginPoly();
  cmd.pushPolyPoint(x, y + h * 0.06);
  cmd.pushPolyPoint(x + doorW, y + h * 0.18);
  cmd.pushPolyPoint(x + doorW, y + h * 0.86);
  cmd.pushPolyPoint(x, y + h * 0.96);
  cmd.fillPolygonRange(p0, 4, WH_CHARCOAL);

  // Iconic red-orange right doorway frame & angled lintel/threshold
  const p1 = cmd.beginPoly();
  cmd.pushPolyPoint(x, y);
  cmd.pushPolyPoint(x + w, y);
  cmd.pushPolyPoint(x + w, y + h);
  cmd.pushPolyPoint(x, y + h);
  cmd.pushPolyPoint(x, y + h * 0.94);
  cmd.pushPolyPoint(x + doorW + 1, y + h * 0.85);
  cmd.pushPolyPoint(x + doorW + 1, y + h * 0.16);
  cmd.pushPolyPoint(x, y + h * 0.04);
  cmd.fillPolygonRange(p1, 8, WH_LOGO_RED);
}

/**
 * Draws the reserved emblem bay for the future HYDRA three-headed magnetic-tape
 * mark (clearly marked as a subtle geometric placeholder ribbon motif).
 */
function drawReservedHydraEmblemBay(
  cmd: RenderCommandBuffer,
  x: number,
  y: number,
  size: number
): void {
  cmd.fillRoundedRect(x, y, size, size, WH_RADIUS_CONTROL, WH_PANEL_SUB);
  cmd.strokeRoundedRect(x, y, size, size, WH_RADIUS_CONTROL, 1.0, WH_BORDER_HAIRLINE);

  // Subtle 3-head continuous magnetic tape ribbon motif (placeholder for final emblem)
  const cx = x + size * 0.5;
  const baseY = y + size - 8;
  const ribbonStart = cmd.beginPoly();
  cmd.pushPolyPoint(x + 7, baseY);
  cmd.pushPolyPoint(cx - 8, y + 11);
  cmd.pushPolyPoint(cx, y + 19);
  cmd.pushPolyPoint(cx, y + 8);
  cmd.pushPolyPoint(cx + 8, y + 19);
  cmd.pushPolyPoint(cx + 10, y + 11);
  cmd.pushPolyPoint(x + size - 7, baseY);
  cmd.strokePolylineRange(ribbonStart, 7, 1.6, WH_WARM_GRAY);

  // Three tiny orange head-crest ticks symbolizing the 3 playback heads
  cmd.fillCircle(cx - 8, y + 10, 1.8, WH_ORANGE);
  cmd.fillCircle(cx, y + 7.5, 1.8, WH_ORANGE);
  cmd.fillCircle(cx + 10, y + 10, 1.8, WH_ORANGE);
}

export function drawHydraHeaderBranding(
  cmd: RenderCommandBuffer,
  x: number,
  y: number
): void {
  // Manufacturer Block: WAREHOUSE (with official doorway-O glyph) + PLUGINS
  const logoY = y + 11;
  cmd.drawText('WAREH', x, logoY + 17, 17, WH_INK_BLACK, TEXT_ALIGN_LEFT, 1, 0);
  drawWarehouseDoorwayGlyph(cmd, x + 70, logoY + 2, 14, 17);
  cmd.drawText('USE', x + 86, logoY + 17, 17, WH_INK_BLACK, TEXT_ALIGN_LEFT, 1, 0);
  cmd.drawText('PLUGINS', x + 1, logoY + 31, 8.5, WH_INK_MUTED, TEXT_ALIGN_LEFT, 1, 1);

  // Structural hairline separator
  const divX = x + 142;
  cmd.drawLine(divX, y + 10, divX, y + 48, 1.2, WH_BORDER_STRONG);

  // Reserved HYDRA 3-headed tape emblem bay
  drawReservedHydraEmblemBay(cmd, divX + 14, y + 9, 38);

  // Dominant Product Identity: HYDRA + MAGNETIC TAPE ECHO
  const prodX = divX + 66;
  cmd.drawText('HYDRA', prodX, y + 31, 25, WH_INK_BLACK, TEXT_ALIGN_LEFT, 1, 0);
  cmd.drawText('MAGNETIC TAPE ECHO', prodX + 1, y + 45, 8.5, WH_ORANGE, TEXT_ALIGN_LEFT, 1, 1);

  // Subtle model serial marking (restrained studio faceplate typography)
  cmd.drawText('MULTI-HEAD DELAY & TIME MANIPULATION', prodX + 132, y + 31, 8.5, WH_INK_MUTED, TEXT_ALIGN_LEFT, 1, 1);
  cmd.drawText('MODEL HT-300', prodX + 132, y + 45, 8.0, WH_WARM_GRAY, TEXT_ALIGN_LEFT, 0, 1);
}
