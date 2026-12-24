/**
 * Warehouse UI Kit — Structural Hardware & Chassis Primitives (M1.2.1)
 *
 * Bolted industrial aluminum chassis with stepped dark-anodized enclosure lip,
 * flush machined header fascia, deeply recessed mechanical transport bay,
 * grounded control plates, slotted steel fasteners, and fine screen-printed /
 * engraved dividers under consistent upper-left studio illumination.
 */

import {
  RenderCommandBuffer,
  TEXT_ALIGN_LEFT,
  TEXT_ALIGN_RIGHT,
} from '../rendering/RenderCommandBuffer';
import {
  WH_ALUMINUM_SHADOW,
  WH_BAKELITE_HI,
  WH_BEVEL_LIGHT,
  WH_BORDER_HAIRLINE,
  WH_BORDER_STRONG,
  WH_CAVITY_INNER,
  WH_CHARCOAL,
  WH_CHARCOAL_DEEP,
  WH_CHASSIS_INNER_LIP,
  WH_CHASSIS_RIM,
  WH_DARK_BORDER,
  WH_GRAPHITE,
  WH_INK_BLACK,
  WH_INK_MUTED,
  WH_ORANGE,
  WH_PANEL_HEADER,
  WH_PANEL_LIGHT,
  WH_PANEL_SUB,
  WH_RADIUS_BAY,
  WH_RADIUS_PANEL,
  WH_SHADOW_MED,
  WH_SHADOW_SOFT,
  WH_STEEL,
  WH_STEEL_DARK,
  WH_STEEL_HI,
  WH_STEEL_MID,
} from '../theme/WarehouseTheme';

/**
 * Draws a precision slotted steel mounting screw with counterbore recess,
 * upper-left metallic sheen, and machined driver slot.
 */
export function drawMountingScrew(
  cmd: RenderCommandBuffer,
  cx: number,
  cy: number,
  radius: number = 4.0,
  slotAngleRad: number = 0.65,
  darkSurface: boolean = false
): void {
  // Recessed counterbore shadow ring
  cmd.fillCircle(cx, cy, radius + 1.15, darkSurface ? WH_CHARCOAL_DEEP : WH_ALUMINUM_SHADOW);
  if (!darkSurface && radius >= 2.5) {
    cmd.drawArc(cx, cy, radius + 1.15, 0.05 * Math.PI, 0.78 * Math.PI, 0.8, WH_BEVEL_LIGHT);
  }
  // Machined steel screw head
  cmd.fillCircle(cx, cy, radius, darkSurface ? WH_STEEL_DARK : WH_STEEL);
  cmd.strokeCircle(cx, cy, radius, 0.7, darkSurface ? WH_CHARCOAL_DEEP : WH_STEEL_MID);
  // Upper-left studio highlight crescent
  cmd.fillCircle(
    cx - radius * 0.30,
    cy - radius * 0.30,
    Math.max(0.85, radius * 0.30),
    darkSurface ? WH_STEEL : WH_STEEL_HI
  );
  // Machined driver slot
  const ca = Math.cos(slotAngleRad);
  const sa = Math.sin(slotAngleRad);
  const half = radius * 0.72;
  cmd.drawLine(
    cx - ca * half,
    cy - sa * half,
    cx + ca * half,
    cy + sa * half,
    Math.max(0.85, radius * 0.24),
    WH_CHARCOAL_DEEP
  );
}

/**
 * Draws the outer dark-anodized enclosure casing lip, stepped inner metal edge,
 * bolted warm painted-aluminum faceplate, directional edge chamfers, and four
 * corner enclosure bolts.
 */
export function drawChassisFrame(
  cmd: RenderCommandBuffer,
  width: number,
  height: number,
  bgColor: number
): void {
  // Outer dark-anodized steel enclosure shell
  cmd.clear(WH_CHASSIS_RIM, width, height);
  cmd.drawLine(0, 0.5, width, 0.5, 1.0, WH_BAKELITE_HI);
  cmd.drawLine(0.5, 0, 0.5, height, 1.0, WH_BAKELITE_HI);
  cmd.drawLine(0, height - 0.5, width, height - 0.5, 1.0, WH_CHARCOAL_DEEP);
  cmd.drawLine(width - 0.5, 0, width - 0.5, height, 1.0, WH_CHARCOAL_DEEP);

  // Deliberate stepped inner metal casing edge (consistent 5px metal wall)
  cmd.strokeRect(4.2, 4.2, width - 8.4, height - 8.4, 1.0, WH_CHASSIS_INNER_LIP);

  // Main bolted warm industrial aluminum faceplate
  const rim = 5.5;
  const fw = width - rim * 2.0;
  const fh = height - rim * 2.0;
  cmd.fillRoundedRect(rim, rim, fw, fh, WH_RADIUS_PANEL, bgColor);

  // Upper-left brushed aluminum chamfer highlight & lower-right milled edge shade
  cmd.drawLine(rim + 1, rim + 1, rim + fw - 1, rim + 1, 1.4, WH_BEVEL_LIGHT);
  cmd.drawLine(rim + 1, rim + 1, rim + 1, rim + fh - 1, 1.4, WH_BEVEL_LIGHT);
  cmd.drawLine(rim + 1, rim + fh - 0.8, rim + fw - 1, rim + fh - 0.8, 1.6, WH_ALUMINUM_SHADOW);
  cmd.drawLine(rim + fw - 0.8, rim + 1, rim + fw - 0.8, rim + fh - 1, 1.6, WH_ALUMINUM_SHADOW);

  // Four structural corner bolts securing the faceplate to the enclosure frame
  const bolt = 13.5;
  drawMountingScrew(cmd, bolt, bolt, 3.8, 0.52, false);
  drawMountingScrew(cmd, width - bolt, bolt, 3.8, 2.35, false);
  drawMountingScrew(cmd, bolt, height - bolt, 3.8, 1.12, false);
  drawMountingScrew(cmd, width - bolt, height - bolt, 3.8, -0.45, false);
}

/**
 * Draws the flush full-width machined top header fascia strip, integrated
 * into the main chassis by a crisp full-width double-line milled seam.
 */
export function drawHeaderFascia(
  cmd: RenderCommandBuffer,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  cmd.fillRect(x, y, w, h, WH_PANEL_HEADER);
  cmd.drawLine(x, y + 0.6, x + w, y + 0.6, 1.1, WH_BEVEL_LIGHT);
  cmd.drawLine(x, y + h - 1.0, x + w, y + h - 1.0, 0.9, WH_SHADOW_SOFT);
  drawEngravedDivider(cmd, x, y + h, x + w, y + h, false);
}

/**
 * Draws a precision-milled aluminum control panel (`elevated = true`) or
 * recessed aluminum sub-plate (`elevated = false`) with natural contact shadows.
 */
export function drawPanel(
  cmd: RenderCommandBuffer,
  x: number,
  y: number,
  w: number,
  h: number,
  elevated: boolean = false
): void {
  const bg = elevated ? WH_PANEL_LIGHT : WH_PANEL_SUB;
  if (elevated) {
    // Grounded lower-right panel contact shadow
    cmd.fillRoundedRect(x + 1.2, y + 1.6, w + 0.6, h + 0.8, WH_RADIUS_PANEL, WH_SHADOW_SOFT);
    cmd.drawLine(x + 1.5, y + h + 1.2, x + w + 1.2, y + h + 1.2, 1.1, WH_SHADOW_MED);
    cmd.drawLine(x + w + 1.2, y + 1.5, x + w + 1.2, y + h + 1.2, 1.1, WH_SHADOW_MED);
  }
  cmd.fillRoundedRect(x, y, w, h, WH_RADIUS_PANEL, bg);
  if (elevated) {
    // Upper-left crisp aluminum bevel & lower-right edge shade
    cmd.drawLine(x + 1, y + 1, x + w - 1, y + 1, 1.05, WH_BEVEL_LIGHT);
    cmd.drawLine(x + 1, y + 1, x + 1, y + h - 1.5, 1.05, WH_BEVEL_LIGHT);
    cmd.drawLine(x + 1.5, y + h - 0.9, x + w - 1, y + h - 0.9, 1.0, WH_ALUMINUM_SHADOW);
    cmd.drawLine(x + w - 0.9, y + 1.5, x + w - 0.9, y + h - 1, 1.0, WH_ALUMINUM_SHADOW);
    cmd.strokeRoundedRect(x, y, w, h, WH_RADIUS_PANEL, 0.95, WH_BORDER_STRONG);
  } else {
    // Recessed aluminum sub-plate inner top/left shadow & bottom/right light catch
    cmd.drawLine(x + 1, y + 0.9, x + w - 1, y + 0.9, 1.1, WH_ALUMINUM_SHADOW);
    cmd.drawLine(x + 0.9, y + 1, x + 0.9, y + h - 1, 1.0, WH_ALUMINUM_SHADOW);
    cmd.drawLine(x + 1, y + h + 0.8, x + w, y + h + 0.8, 1.0, WH_BEVEL_LIGHT);
    cmd.drawLine(x + w + 0.8, y + 1, x + w + 0.8, y + h + 0.8, 0.9, WH_BEVEL_LIGHT);
    cmd.strokeRoundedRect(x, y, w, h, WH_RADIUS_PANEL, 0.9, WH_BORDER_HAIRLINE);
  }
}

/**
 * Draws a deeply recessed dark mechanical chamber (tape transport bay) with
 * stepped aluminum cutout bevels, inner dark bezel frame, and deep shadow ledges.
 */
export function drawRecessedBay(
  cmd: RenderCommandBuffer,
  x: number,
  y: number,
  w: number,
  h: number,
  borderColor: number = WH_DARK_BORDER
): void {
  // Stepped aluminum cutout: shaded upper-left cut wall, bright lower-right chamfer
  cmd.drawLine(x - 1.2, y - 1.4, x + w + 0.8, y - 1.4, 1.5, WH_BORDER_STRONG);
  cmd.drawLine(x - 1.4, y - 1.2, x - 1.4, y + h + 0.8, 1.5, WH_BORDER_STRONG);
  cmd.drawLine(x - 0.8, y + h + 1.5, x + w + 1.6, y + h + 1.5, 1.5, WH_BEVEL_LIGHT);
  cmd.drawLine(x + w + 1.5, y - 0.8, x + w + 1.5, y + h + 1.6, 1.5, WH_BEVEL_LIGHT);

  // Outer recessed retaining bezel & dark graphite chamber floor
  cmd.fillRoundedRect(x - 0.5, y - 0.5, w + 1.0, h + 1.0, WH_RADIUS_BAY, WH_CAVITY_INNER);
  cmd.fillRoundedRect(x, y, w, h, WH_RADIUS_BAY, WH_CHARCOAL);

  // Deeper recessed inner shadow ledges (top & left walls casting shadow from upper-left light)
  cmd.fillRect(x + 1, y + 1, w - 2, 5.8, WH_CHARCOAL_DEEP);
  cmd.fillRect(x + 1, y + 1, 4.6, h - 2, WH_CHARCOAL_DEEP);
  // Subtle lower-right inner metallic bezel catch
  cmd.drawLine(x + 2, y + h - 1.2, x + w - 1.2, y + h - 1.2, 0.9, WH_GRAPHITE);
  cmd.drawLine(x + w - 1.2, y + 2, x + w - 1.2, y + h - 1.2, 0.9, WH_GRAPHITE);

  cmd.strokeRoundedRect(x, y, w, h, WH_RADIUS_BAY, 1.35, borderColor);
}

/**
 * Draws a crisp mechanical bezel frame around dark instrument windows.
 */
export function drawMetalBezel(
  cmd: RenderCommandBuffer,
  x: number,
  y: number,
  w: number,
  h: number,
  accentColor: number = 0
): void {
  cmd.fillRoundedRect(x - 1, y - 1, w + 2, h + 2, WH_RADIUS_BAY, WH_GRAPHITE);
  cmd.strokeRoundedRect(x, y, w, h, WH_RADIUS_BAY, 1.0, accentColor !== 0 ? accentColor : WH_DARK_BORDER);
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
  const titleX = accentMark ? x + 9.5 : x;
  if (accentMark) {
    cmd.fillRect(x, y - 8.2, 3.8, 9.0, WH_ORANGE);
  }
  cmd.drawText(title, titleX, y, 10.2, WH_INK_BLACK, TEXT_ALIGN_LEFT, 1, 0);
  if (subText.length > 0) {
    cmd.drawText(subText, x + w, y, 8.2, WH_INK_MUTED, TEXT_ALIGN_RIGHT, 1, 1);
  }
  // Fine screen-printed & engraved separator groove
  drawEngravedDivider(cmd, x, y + 6, x + w, y + 6, false);
}

/**
 * Draws a crisp engraved / screen-printed double-line groove divider.
 */
export function drawEngravedDivider(
  cmd: RenderCommandBuffer,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  dark: boolean = false
): void {
  if (dark) {
    cmd.drawLine(x1, y1, x2, y2, 1.0, WH_CHARCOAL_DEEP);
    cmd.drawLine(x1, y1 + 1, x2, y2 + 1, 0.8, WH_DARK_BORDER);
  } else {
    cmd.drawLine(x1, y1, x2, y2, 0.95, WH_ALUMINUM_SHADOW);
    cmd.drawLine(x1, y1 + 1, x2, y2 + 1, 0.85, WH_BEVEL_LIGHT);
  }
}

export function drawDivider(
  cmd: RenderCommandBuffer,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  dark: boolean = false
): void {
  drawEngravedDivider(cmd, x1, y1, x2, y2, dark);
}

export function drawLabel(
  cmd: RenderCommandBuffer,
  text: string,
  x: number,
  y: number,
  fontSize: number = 9.0,
  color: number = WH_INK_MUTED,
  align: number = TEXT_ALIGN_LEFT,
  bold: number = 1,
  mono: number = 0
): void {
  cmd.drawText(text, x, y, fontSize, color, align, bold, mono);
}
