/**
 * Warehouse UI Kit — Structural Hardware Primitives (M1.2)
 *
 * Reusable bolted industrial metal chassis, flush-mounted control plates,
 * recessed mechanical bays, machined bezels, slotted mounting screws,
 * engraved double-line grooves, and screen-printed section headers.
 *
 * Lighting model: soft studio light arriving from upper-left -> thin upper-left
 * highlights paired with controlled lower-right shadows.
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
  WH_CHARCOAL,
  WH_CHARCOAL_DEEP,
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
  WH_SHADOW_SOFT,
  WH_STEEL,
  WH_STEEL_DARK,
  WH_STEEL_HI,
} from '../theme/WarehouseTheme';

/**
 * Draws a slotted industrial steel mounting screw with counterbore recess,
 * upper-left metallic highlight, and angled driver slot.
 */
export function drawMountingScrew(
  cmd: RenderCommandBuffer,
  cx: number,
  cy: number,
  radius: number = 4.0,
  slotAngleRad: number = 0.65,
  darkSurface: boolean = false
): void {
  // Recessed counterbore ring
  cmd.fillCircle(cx, cy, radius + 1.1, darkSurface ? WH_CHARCOAL_DEEP : WH_ALUMINUM_SHADOW);
  // Machined steel screw head
  cmd.fillCircle(cx, cy, radius, darkSurface ? WH_STEEL_DARK : WH_STEEL);
  // Upper-left studio highlight dot
  cmd.fillCircle(
    cx - radius * 0.3,
    cy - radius * 0.3,
    Math.max(1.0, radius * 0.32),
    darkSurface ? WH_STEEL : WH_STEEL_HI
  );
  // Driver slot
  const ca = Math.cos(slotAngleRad);
  const sa = Math.sin(slotAngleRad);
  const half = radius * 0.72;
  cmd.drawLine(
    cx - ca * half,
    cy - sa * half,
    cx + ca * half,
    cy + sa * half,
    Math.max(0.9, radius * 0.24),
    WH_CHARCOAL_DEEP
  );
}

/**
 * Draws a substantial bolted industrial aluminum chassis enclosed in a narrow
 * dark-anodized outer metal casing lip, with upper-left bevel highlights,
 * lower-right chamfer shadows, and 4 logical corner mounting screws.
 */
export function drawChassisFrame(
  cmd: RenderCommandBuffer,
  width: number,
  height: number,
  bgColor: number
): void {
  // Outer dark anodized steel enclosure shell
  cmd.clear(WH_CHASSIS_RIM, width, height);
  cmd.drawLine(0, 0.5, width, 0.5, 1.0, WH_BAKELITE_HI);
  cmd.drawLine(0.5, 0, 0.5, height, 1.0, WH_BAKELITE_HI);
  cmd.drawLine(0, height - 0.5, width, height - 0.5, 1.0, WH_CHARCOAL_DEEP);
  cmd.drawLine(width - 0.5, 0, width - 0.5, height, 1.0, WH_CHARCOAL_DEEP);

  // Main bolted warm industrial aluminum faceplate inset inside outer casing rim
  const rim = 5;
  const fw = width - rim * 2;
  const fh = height - rim * 2;
  cmd.fillRoundedRect(rim, rim, fw, fh, WH_RADIUS_PANEL, bgColor);

  // Upper-left brushed aluminum chamfer highlight & lower-right milled shadow
  cmd.drawLine(rim + 1, rim + 1, rim + fw - 1, rim + 1, 1.5, WH_BEVEL_LIGHT);
  cmd.drawLine(rim + 1, rim + 1, rim + 1, rim + fh - 1, 1.5, WH_BEVEL_LIGHT);
  cmd.drawLine(rim + 1, rim + fh - 1, rim + fw - 1, rim + fh - 1, 1.8, WH_ALUMINUM_SHADOW);
  cmd.drawLine(rim + fw - 1, rim + 1, rim + fw - 1, rim + fh - 1, 1.8, WH_ALUMINUM_SHADOW);

  // Four structural corner bolts securing the faceplate to the enclosure
  const bolt = 13;
  drawMountingScrew(cmd, bolt, bolt, 3.8, 0.52, false);
  drawMountingScrew(cmd, width - bolt, bolt, 3.8, 2.35, false);
  drawMountingScrew(cmd, bolt, height - bolt, 3.8, 1.12, false);
  drawMountingScrew(cmd, width - bolt, height - bolt, 3.8, -0.45, false);
}

/**
 * Draws the flush full-width anodized aluminum top header fascia strip,
 * integrated into the chassis by a full-width engraved channel groove.
 */
export function drawHeaderFascia(
  cmd: RenderCommandBuffer,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  cmd.fillRect(x, y, w, h, WH_PANEL_HEADER);
  cmd.drawLine(x, y + 0.5, x + w, y + 0.5, 1.0, WH_BEVEL_LIGHT);
  // Crisp engraved full-width channel separating header from mechanical deck
  drawEngravedDivider(cmd, x, y + h, x + w, y + h, false);
}

/**
 * Draws an integrated machined aluminum control plate (harmonized with chassis,
 * avoiding bright floating web-card styling).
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
    // Restrained grounded lip shadow
    cmd.drawLine(x + 1, y + h + 1, x + w + 1, y + h + 1, 1.2, WH_SHADOW_SOFT);
    cmd.drawLine(x + w + 1, y + 1, x + w + 1, y + h + 1, 1.2, WH_SHADOW_SOFT);
  }
  cmd.fillRoundedRect(x, y, w, h, WH_RADIUS_PANEL, bg);
  if (elevated) {
    // Upper-left crisp aluminum bevel
    cmd.drawLine(x + 1, y + 1, x + w - 1, y + 1, 1.0, WH_BEVEL_LIGHT);
    cmd.drawLine(x + 1, y + 1, x + 1, y + h - 2, 1.0, WH_BEVEL_LIGHT);
    cmd.drawLine(x + 1, y + h - 1, x + w - 1, y + h - 1, 1.0, WH_ALUMINUM_SHADOW);
    cmd.drawLine(x + w - 1, y + 2, x + w - 1, y + h - 1, 1.0, WH_ALUMINUM_SHADOW);
  } else {
    // Recessed sub-plate inner lip shadow
    cmd.drawLine(x + 1, y + 1, x + w - 1, y + 1, 1.0, WH_ALUMINUM_SHADOW);
    cmd.drawLine(x + 1, y + h - 1, x + w - 1, y + h - 1, 0.9, WH_BEVEL_LIGHT);
  }
  cmd.strokeRoundedRect(x, y, w, h, WH_RADIUS_PANEL, 1.0, WH_BORDER_HAIRLINE);
}

/**
 * Draws a deep recessed dark mechanical bay (e.g. tape transport chamber)
 * with machined outer chamfer lip and inner shadow depth.
 */
export function drawRecessedBay(
  cmd: RenderCommandBuffer,
  x: number,
  y: number,
  w: number,
  h: number,
  borderColor: number = WH_DARK_BORDER
): void {
  // Outer recessed chamfer on lower-right lit by upper-left studio light
  cmd.drawLine(x, y + h + 1, x + w + 1, y + h + 1, 1.4, WH_BEVEL_LIGHT);
  cmd.drawLine(x + w + 1, y, x + w + 1, y + h + 1, 1.4, WH_BEVEL_LIGHT);
  // Outer shaded lip on upper-left
  cmd.drawLine(x - 1, y - 1, x + w, y - 1, 1.2, WH_ALUMINUM_SHADOW);
  cmd.drawLine(x - 1, y - 1, x - 1, y + h, 1.2, WH_ALUMINUM_SHADOW);

  cmd.fillRoundedRect(x, y, w, h, WH_RADIUS_BAY, WH_CHARCOAL);
  // Inner deep shadow ledges (top + left)
  cmd.fillRect(x + 1, y + 1, w - 2, 4.5, WH_CHARCOAL_DEEP);
  cmd.fillRect(x + 1, y + 1, 3.5, h - 2, WH_CHARCOAL_DEEP);
  cmd.strokeRoundedRect(x, y, w, h, WH_RADIUS_BAY, 1.5, borderColor);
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
  const titleX = accentMark ? x + 10 : x;
  if (accentMark) {
    cmd.fillRect(x, y - 8.5, 4.5, 9.5, WH_ORANGE);
  }
  cmd.drawText(title, titleX, y, 10.5, WH_INK_BLACK, TEXT_ALIGN_LEFT, 1, 0);
  if (subText.length > 0) {
    cmd.drawText(subText, x + w, y, 8.2, WH_INK_MUTED, TEXT_ALIGN_RIGHT, 0, 1);
  }
  // Engraved double-line machined groove divider
  drawEngravedDivider(cmd, x, y + 6, x + w, y + 6, false);
}

/**
 * Draws a subtle engraved groove divider (shadow line + lower bright highlight).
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
    cmd.drawLine(x1, y1, x2, y2, 1.0, WH_ALUMINUM_SHADOW);
    cmd.drawLine(x1, y1 + 1, x2, y2 + 1, 0.8, WH_BEVEL_LIGHT);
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
  fontSize: number = 9.5,
  color: number = WH_INK_MUTED,
  align: number = TEXT_ALIGN_LEFT,
  bold: number = 1,
  mono: number = 0
): void {
  cmd.drawText(text, x, y, fontSize, color, align, bold, mono);
}
