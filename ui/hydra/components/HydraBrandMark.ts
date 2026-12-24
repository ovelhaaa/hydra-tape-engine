/**
 * HYDRA — Authentic Portable Vector Manufacturer Identity & Custom Wordmark (M1.2)
 *
 * Faithfully constructs the official WAREHOUSE brutalist condensed geometric
 * block logo (matching `host/web/assets/warehouse-logo.jpg` and reference marks:
 * monolithic sharp-notched letters + signature red-orange open perspective
 * doorway 'O') purely from portable RenderCommandBuffer vector polygons.
 *
 * Paired with:
 *  - A machined recessed badge bay reserved for the three-headed continuous
 *    magnetic-tape HYDRA emblem.
 *  - A custom geometric industrial vector wordmark for HYDRA with deliberate
 *    letter spacing and architectural weight.
 *  - Concise studio model identification (MODEL HT-300 / MAGNETIC TAPE ECHO).
 *
 * 100% DOM-free, zero external image/font dependency, GeaStack C++20 native safe.
 */

import {
  RenderCommandBuffer,
  TEXT_ALIGN_LEFT,
} from '../../warehouse/rendering/RenderCommandBuffer';
import {
  WH_ALUMINUM_SHADOW,
  WH_BEVEL_LIGHT,
  WH_BORDER_STRONG,
  WH_CHARCOAL,
  WH_CHARCOAL_DEEP,
  WH_DARK_BORDER,
  WH_INK_BLACK,
  WH_INK_LIGHT,
  WH_INK_MUTED,
  WH_LOGO_RED,
  WH_ORANGE,
  WH_RADIUS_CONTROL,
  WH_STEEL_DARK,
  WH_TAPE_HI,
  WH_TAPE_OXIDE,
  WH_WARM_GRAY,
} from '../../warehouse/theme/WarehouseTheme';

function pushPoly(
  cmd: RenderCommandBuffer,
  ox: number,
  oy: number,
  sx: number,
  sy: number,
  pts: number[],
  color: number
): void {
  const start = cmd.beginPoly();
  const count = pts.length >> 1;
  for (let i = 0; i < count; i++) {
    cmd.pushPolyPoint(ox + pts[i * 2] * sx, oy + pts[i * 2 + 1] * sy);
  }
  cmd.fillPolygonRange(start, count, color);
}

/**
 * Clean zero-overdraw true-counter polygon renderer for the official WAREHOUSE logo.
 * Every counter (A, R) is genuinely open so it integrates naturally over ANY
 * surface (warm aluminum, dark anodized fascia, etc.) without a rectangular box.
 */
export function drawOfficialWarehouseLogoVectors(
  cmd: RenderCommandBuffer,
  x: number,
  y: number,
  w: number,
  h: number,
  ink: number
): void {
  const sx = w / 9.20;
  const sy = h;

  // W (0.00 .. 1.16)
  pushPoly(cmd, x, y, sx, sy, [
    0.00, 0.00,
    0.32, 0.00,
    0.42, 0.68,
    0.49, 0.00,
    0.70, 0.00,
    0.78, 0.68,
    0.88, 0.00,
    1.16, 0.00,
    1.16, 1.00,
    0.73, 1.00,
    0.63, 0.44,
    0.55, 1.00,
    0.00, 1.00,
  ], ink);

  // A (1.24 .. 2.18) — tight sharp triangular counter matching official WAREHOUSE logo
  pushPoly(cmd, x, y, sx, sy, [
    1.46, 0.00,
    1.86, 0.00,
    1.86, 0.22,
    1.64, 0.50,
    1.64, 1.00,
    1.24, 1.00,
    1.24, 0.22,
  ], ink);
  pushPoly(cmd, x, y, sx, sy, [
    1.82, 0.00,
    2.18, 0.00,
    2.18, 1.00,
    1.80, 1.00,
  ], ink);
  pushPoly(cmd, x, y, sx, sy, [
    1.58, 0.48,
    1.86, 0.48,
    1.86, 0.76,
    1.58, 0.76,
  ], ink);

  // R (2.26 .. 3.22) — left stem + top bar + right bowl + kicked leg (true open counter)
  pushPoly(cmd, x, y, sx, sy, [
    2.26, 0.00,
    2.64, 0.00,
    2.64, 1.00,
    2.26, 1.00,
  ], ink);
  pushPoly(cmd, x, y, sx, sy, [
    2.62, 0.00,
    3.22, 0.00,
    3.22, 0.44,
    3.00, 0.58,
    3.22, 0.74,
    3.22, 1.00,
    2.84, 1.00,
    2.62, 0.64,
    2.62, 0.40,
    2.86, 0.40,
    2.86, 0.19,
    2.62, 0.19,
  ], ink);

  // E (3.30 .. 4.18) — monolithic spine + 3 sharp notched bars
  pushPoly(cmd, x, y, sx, sy, [
    3.30, 0.00,
    4.18, 0.00,
    4.18, 0.20,
    3.78, 0.34,
    4.18, 0.34,
    4.18, 0.56,
    3.78, 0.70,
    4.18, 0.70,
    4.18, 1.00,
    3.30, 1.00,
  ], ink);

  // H (4.26 .. 5.20) — twin heavy pillars + thick center bridge
  pushPoly(cmd, x, y, sx, sy, [
    4.26, 0.00,
    4.62, 0.00,
    4.62, 0.37,
    4.84, 0.37,
    4.84, 0.00,
    5.20, 0.00,
    5.20, 1.00,
    4.84, 1.00,
    4.84, 0.63,
    4.62, 0.63,
    4.62, 1.00,
    4.26, 1.00,
  ], ink);

  // O — SIGNATURE OFFICIAL WAREHOUSE RED OPEN DOORWAY (5.28 .. 6.22)
  // Left angled interior doorway leaf (charcoal)
  pushPoly(cmd, x, y, sx, sy, [
    5.28, 0.06,
    5.66, 0.16,
    5.66, 0.86,
    5.28, 0.96,
  ], WH_CHARCOAL);
  // Iconic red-orange right doorway frame & perspective threshold/lintel
  pushPoly(cmd, x, y, sx, sy, [
    5.28, 0.00,
    6.22, 0.00,
    6.22, 1.00,
    5.28, 1.00,
    5.28, 0.94,
    5.68, 0.84,
    5.68, 0.15,
    5.28, 0.04,
  ], WH_LOGO_RED);

  // U (6.30 .. 7.20) — heavy U with deep narrow central channel
  pushPoly(cmd, x, y, sx, sy, [
    6.30, 0.00,
    6.66, 0.00,
    6.66, 0.75,
    6.84, 0.75,
    6.84, 0.00,
    7.20, 0.00,
    7.20, 1.00,
    6.30, 1.00,
  ], ink);

  // S (7.28 .. 8.20) — brutalist geometric S with sharp triangular bite cuts
  pushPoly(cmd, x, y, sx, sy, [
    7.28, 0.00,
    8.20, 0.00,
    8.20, 0.22,
    7.70, 0.34,
    8.20, 0.48,
    8.20, 1.00,
    7.28, 1.00,
    7.28, 0.78,
    7.78, 0.66,
    7.28, 0.52,
  ], ink);

  // E (8.28 .. 9.20) — matching brutalist E
  pushPoly(cmd, x, y, sx, sy, [
    8.28, 0.00,
    9.20, 0.00,
    9.20, 0.20,
    8.78, 0.34,
    9.20, 0.34,
    9.20, 0.56,
    8.78, 0.70,
    9.20, 0.70,
    9.20, 1.00,
    8.28, 1.00,
  ], ink);
}

/**
 * Custom compact geometric industrial vector wordmark for HYDRA.
 * Designed specifically for the HT-300 studio faceplate with substantial weight,
 * deliberate architectural proportions, and crisp chamfered terminals.
 */
function drawHydraGeometricWordmark(
  cmd: RenderCommandBuffer,
  x: number,
  y: number,
  h: number,
  ink: number
): void {
  const sw = 4.2; // architectural stroke thickness
  const gw = 17.0; // glyph width
  const sp = 23.0; // deliberate letter pitch
  const midY = y + h * 0.5;

  // H
  const hx = x;
  cmd.fillRect(hx, y, sw, h, ink);
  cmd.fillRect(hx + gw - sw, y, sw, h, ink);
  cmd.fillRect(hx + sw - 0.5, midY - sw * 0.48, gw - sw * 2 + 1.0, sw * 0.96, ink);

  // Y
  const yx = x + sp;
  const yMidX = yx + gw * 0.5;
  const pY = cmd.beginPoly();
  cmd.pushPolyPoint(yx, y);
  cmd.pushPolyPoint(yx + sw + 0.6, y);
  cmd.pushPolyPoint(yMidX, midY - 0.5);
  cmd.pushPolyPoint(yx + gw - sw - 0.6, y);
  cmd.pushPolyPoint(yx + gw, y);
  cmd.pushPolyPoint(yMidX + sw * 0.52, midY + 2.2);
  cmd.pushPolyPoint(yMidX + sw * 0.52, y + h);
  cmd.pushPolyPoint(yMidX - sw * 0.52, y + h);
  cmd.pushPolyPoint(yMidX - sw * 0.52, midY + 2.2);
  cmd.fillPolygonRange(pY, 9, ink);

  // D (industrial chamfered right corners, true open counter via perimeter segments)
  const dx = x + sp * 2;
  cmd.fillRect(dx, y, sw, h, ink);
  const pDTop = cmd.beginPoly();
  cmd.pushPolyPoint(dx + sw - 0.5, y);
  cmd.pushPolyPoint(dx + gw - 4.5, y);
  cmd.pushPolyPoint(dx + gw, y + 4.5);
  cmd.pushPolyPoint(dx + gw, y + h - 4.5);
  cmd.pushPolyPoint(dx + gw - 4.5, y + h);
  cmd.pushPolyPoint(dx + sw - 0.5, y + h);
  cmd.pushPolyPoint(dx + sw - 0.5, y + h - sw);
  cmd.pushPolyPoint(dx + gw - 5.2, y + h - sw);
  cmd.pushPolyPoint(dx + gw - sw, y + h - 5.2);
  cmd.pushPolyPoint(dx + gw - sw, y + 5.2);
  cmd.pushPolyPoint(dx + gw - 5.2, y + sw);
  cmd.pushPolyPoint(dx + sw - 0.5, y + sw);
  cmd.fillPolygonRange(pDTop, 12, ink);

  // R (chamfered upper bowl + angled lower leg)
  const rx = x + sp * 3;
  cmd.fillRect(rx, y, sw, h, ink);
  const pRBowl = cmd.beginPoly();
  cmd.pushPolyPoint(rx + sw - 0.5, y);
  cmd.pushPolyPoint(rx + gw - 3.5, y);
  cmd.pushPolyPoint(rx + gw, y + 3.5);
  cmd.pushPolyPoint(rx + gw, midY - 1.0);
  cmd.pushPolyPoint(rx + gw - 3.5, midY + 2.2);
  cmd.pushPolyPoint(rx + sw - 0.5, midY + 2.2);
  cmd.pushPolyPoint(rx + sw - 0.5, midY + 2.2 - sw);
  cmd.pushPolyPoint(rx + gw - sw - 0.6, midY + 2.2 - sw);
  cmd.pushPolyPoint(rx + gw - sw, midY - 1.6);
  cmd.pushPolyPoint(rx + gw - sw, y + 4.2);
  cmd.pushPolyPoint(rx + gw - 4.2, y + sw);
  cmd.pushPolyPoint(rx + sw - 0.5, y + sw);
  cmd.fillPolygonRange(pRBowl, 12, ink);
  const pRLeg = cmd.beginPoly();
  cmd.pushPolyPoint(rx + gw - 6.8, midY + 1.0);
  cmd.pushPolyPoint(rx + gw - 2.0, midY + 1.0);
  cmd.pushPolyPoint(rx + gw + 0.8, y + h);
  cmd.pushPolyPoint(rx + gw - 4.0, y + h);
  cmd.fillPolygonRange(pRLeg, 4, ink);

  // A (architectural flat-peak trapezoid + crisp crossbar)
  const ax = x + sp * 4;
  const pALeft = cmd.beginPoly();
  cmd.pushPolyPoint(ax + gw * 0.5 - 2.6, y);
  cmd.pushPolyPoint(ax + gw * 0.5 + 2.6, y);
  cmd.pushPolyPoint(ax + gw + 0.5, y + h);
  cmd.pushPolyPoint(ax + gw - sw + 0.5, y + h);
  cmd.pushPolyPoint(ax + gw * 0.5, y + sw + 1.0);
  cmd.pushPolyPoint(ax + sw - 0.5, y + h);
  cmd.pushPolyPoint(ax - 0.5, y + h);
  cmd.fillPolygonRange(pALeft, 7, ink);
  cmd.fillRect(ax + 3.8, midY + 2.2, gw - 7.6, sw * 0.88, ink);
}

/**
 * Draws the reserved recessed machined emblem bay depicting a conceptual
 * three-headed HYDRA formed from one continuous strip of magnetic tape.
 */
function drawReservedHydraEmblemBay(
  cmd: RenderCommandBuffer,
  x: number,
  y: number,
  size: number
): void {
  // Subtle recessed dark anodized badge frame
  cmd.drawLine(x, y + size + 1, x + size, y + size + 1, 1.0, WH_BEVEL_LIGHT);
  cmd.drawLine(x, y - 1, x + size, y - 1, 0.8, WH_ALUMINUM_SHADOW);
  cmd.fillRoundedRect(x, y, size, size, WH_RADIUS_CONTROL, WH_CHARCOAL);
  cmd.fillRect(x + 1, y + 1, size - 2, 2.5, WH_CHARCOAL_DEEP);
  cmd.strokeRoundedRect(x, y, size, size, WH_RADIUS_CONTROL, 1.0, WH_DARK_BORDER);

  // Continuous magnetic tape ribbon curving upward into three aligned hydra heads
  const cx = x + size * 0.5;
  const baseY = y + size - 7.5;

  // Tape oxide body ribbon
  const ribStart = cmd.beginPoly();
  cmd.pushPolyPoint(x + 5.5, baseY);
  cmd.pushPolyPoint(x + 9.0, baseY);
  cmd.pushPolyPoint(cx - 9.5, y + 13.0);
  cmd.pushPolyPoint(cx - 4.0, y + 23.0);
  cmd.pushPolyPoint(cx, y + 9.0);
  cmd.pushPolyPoint(cx + 4.0, y + 23.0);
  cmd.pushPolyPoint(cx + 9.5, y + 13.0);
  cmd.pushPolyPoint(x + size - 9.0, baseY);
  cmd.pushPolyPoint(x + size - 5.5, baseY);
  cmd.strokePolylineRange(ribStart, 9, 3.2, WH_TAPE_OXIDE);
  cmd.strokePolylineRange(ribStart, 9, 1.1, WH_TAPE_HI);

  // Three crisp orange playback-head crests
  cmd.fillCircle(cx - 9.5, y + 12.0, 2.0, WH_ORANGE);
  cmd.fillCircle(cx, y + 8.5, 2.2, WH_ORANGE);
  cmd.fillCircle(cx + 9.5, y + 12.0, 2.0, WH_ORANGE);
  // Subtle metallic tape guide pin dots at bottom corners
  cmd.fillCircle(x + 7.5, baseY + 1.5, 1.2, WH_STEEL_DARK);
  cmd.fillCircle(x + size - 7.5, baseY + 1.5, 1.2, WH_STEEL_DARK);
}

export function drawHydraHeaderBranding(
  cmd: RenderCommandBuffer,
  x: number,
  y: number
): void {
  // 1. Official WAREHOUSE geometric block wordmark + PLUGINS sub-print
  drawOfficialWarehouseLogoVectors(cmd, x, y + 11, 134, 21, WH_INK_BLACK);
  cmd.drawText('P L U G I N S', x + 1, y + 44, 7.8, WH_INK_MUTED, TEXT_ALIGN_LEFT, 1, 1);

  // Engraved vertical machined divider
  const divX = x + 150;
  cmd.drawLine(divX, y + 9, divX, y + 48, 1.0, WH_ALUMINUM_SHADOW);
  cmd.drawLine(divX + 1, y + 9, divX + 1, y + 48, 0.8, WH_BEVEL_LIGHT);

  // 2. Reserved machined HYDRA continuous-tape emblem bay
  drawReservedHydraEmblemBay(cmd, divX + 13, y + 10, 38);

  // 3. Custom Geometric Industrial HYDRA Wordmark + MAGNETIC TAPE ECHO
  const prodX = divX + 64;
  drawHydraGeometricWordmark(cmd, prodX, y + 11, 21, WH_INK_BLACK);
  cmd.drawText('MAGNETIC TAPE ECHO', prodX + 1, y + 45, 8.2, WH_ORANGE, TEXT_ALIGN_LEFT, 1, 1);

  // 4. Engraved hardware specification plate (Model HT-300)
  const specX = prodX + 130;
  cmd.fillRoundedRect(specX, y + 11, 118, 36, WH_RADIUS_CONTROL, WH_CHARCOAL);
  cmd.strokeRoundedRect(specX, y + 11, 118, 36, WH_RADIUS_CONTROL, 0.9, WH_BORDER_STRONG);
  cmd.drawText('MODEL HT-300', specX + 9, y + 25, 9.0, WH_INK_LIGHT, TEXT_ALIGN_LEFT, 1, 1);
  cmd.drawText('3-HEAD TAPE UNIT', specX + 9, y + 39, 7.2, WH_WARM_GRAY, TEXT_ALIGN_LEFT, 0, 1);
}
