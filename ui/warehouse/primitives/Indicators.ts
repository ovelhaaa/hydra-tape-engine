/**
 * Warehouse UI Kit — Physical Indicator Lenses & Instrument Readouts (M1.2.1)
 *
 * Miniature cylindrical jewel indicator assemblies (dark socket, retaining collar,
 * translucent amber lens with lower shade crescent, inner illuminated filament
 * core when active, and stationary upper-left glass specular pinpoint), plus
 * recessed dark instrument readout windows and hardware status modules.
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
  WH_AMBER_DIM,
  WH_AMBER_TINT,
  WH_BEVEL_LIGHT,
  WH_BORDER_HAIRLINE,
  WH_BORDER_STRONG,
  WH_CAVITY_BEZEL,
  WH_CHARCOAL,
  WH_CHARCOAL_DEEP,
  WH_DARK_BORDER,
  WH_INK_BLACK,
  WH_INK_LIGHT,
  WH_INK_LIGHT_MUTED,
  WH_INK_MUTED,
  WH_LENS_OFF_SHADE,
  WH_LENS_OFF_SPEC,
  WH_LENS_ON_BODY,
  WH_LENS_ON_CORE,
  WH_LENS_ON_SHADE,
  WH_LENS_ON_SPEC,
  WH_LENS_RING,
  WH_LENS_RING_DARK,
  WH_LENS_SOCKET,
  WH_OLIVE,
  WH_OLIVE_DARK,
  WH_ORANGE,
  WH_ORANGE_LIT,
  WH_ORANGE_MUTED,
  WH_ORANGE_TINT,
  WH_PANEL_SUB,
  WH_RADIUS_CONTROL,
} from '../theme/WarehouseTheme';

/**
 * Draws a physical cylindrical indicator lens assembly.
 * Retains glass/amber material identity when inactive and illuminates from
 * within when active without oversized bloom.
 */
export function drawLEDIndicator(
  cmd: RenderCommandBuffer,
  cx: number,
  cy: number,
  radius: number,
  active: boolean,
  litColor: number = WH_AMBER,
  dimColor: number = WH_AMBER_DIM,
  onDarkSurface: boolean = false
): void {
  if (active) {
    // Tight restrained socket emission
    const isOrange = litColor === WH_ORANGE || litColor === WH_ORANGE_LIT;
    cmd.fillCircle(cx, cy, radius + 2.0, isOrange ? WH_ORANGE_TINT : WH_AMBER_TINT);
    // Dark cylindrical mounting socket & thin metallic retaining ring
    cmd.fillCircle(cx, cy, radius + 1.35, WH_LENS_SOCKET);
    cmd.strokeCircle(cx, cy, radius + 0.95, 0.85, WH_LENS_RING);
    // Translucent illuminated amber/orange lens body
    const bodyCol = isOrange ? WH_ORANGE : litColor === WH_OLIVE ? WH_OLIVE : WH_LENS_ON_BODY;
    const shadeCol = isOrange ? WH_ORANGE_MUTED : WH_LENS_ON_SHADE;
    cmd.fillCircle(cx, cy, radius, bodyCol);
    // Darker lower lens refraction crescent
    if (radius >= 2.0) {
      cmd.drawArc(cx, cy, radius - 0.5, 0.14 * Math.PI, 0.86 * Math.PI, 0.85, shadeCol);
    }
    // Brighter internal filament core
    cmd.fillCircle(cx - radius * 0.06, cy - radius * 0.06, radius * 0.54, WH_LENS_ON_CORE);
    // Upper-left specular glass pinpoint
    cmd.fillCircle(
      cx - radius * 0.34,
      cy - radius * 0.34,
      Math.max(0.7, radius * 0.26),
      WH_LENS_ON_SPEC
    );
  } else {
    // Dark cylindrical socket & retaining ring
    cmd.fillCircle(cx, cy, radius + 1.35, WH_LENS_SOCKET);
    cmd.strokeCircle(
      cx,
      cy,
      radius + 0.95,
      0.8,
      onDarkSurface ? WH_LENS_RING : WH_LENS_RING_DARK
    );
    // Unlit translucent amber glass lens
    cmd.fillCircle(cx, cy, radius, dimColor);
    if (radius >= 2.0) {
      cmd.drawArc(cx, cy, radius - 0.5, 0.14 * Math.PI, 0.86 * Math.PI, 0.8, WH_LENS_OFF_SHADE);
    }
    // Subtle stationary upper-left glass reflection (preserves lens materiality when off)
    cmd.fillCircle(
      cx - radius * 0.32,
      cy - radius * 0.32,
      Math.max(0.65, radius * 0.24),
      WH_LENS_OFF_SPEC
    );
  }
}

/**
 * Recessed dark instrument readout window with machined outer chamfer,
 * deep inner top/left shadow ledges, and crisp tabular amber typography.
 */
export function drawNumericDisplay(
  cmd: RenderCommandBuffer,
  x: number,
  y: number,
  w: number,
  h: number,
  valueText: string,
  unitOrSub: string,
  valueColor: number = WH_INK_LIGHT,
  highlighted: boolean = false,
  fontSize: number = 20
): void {
  // Machined cutout chamfers (shaded top-left, lit bottom-right)
  cmd.drawLine(x - 0.5, y - 1, x + w + 0.5, y - 1, 1.0, WH_ALUMINUM_SHADOW);
  cmd.drawLine(x - 1, y - 0.5, x - 1, y + h, 1.0, WH_ALUMINUM_SHADOW);
  cmd.drawLine(x, y + h + 1, x + w + 1, y + h + 1, 1.1, WH_BEVEL_LIGHT);
  cmd.drawLine(x + w + 1, y, x + w + 1, y + h + 1, 1.0, WH_BEVEL_LIGHT);

  cmd.fillRoundedRect(x, y, w, h, WH_RADIUS_CONTROL, WH_CHARCOAL);
  // Deep recessed glass-window shadow ledges
  cmd.fillRect(x + 1, y + 1, w - 2, 3.5, WH_CHARCOAL_DEEP);
  cmd.fillRect(x + 1, y + 1, 2.5, h - 2, WH_CHARCOAL_DEEP);
  // Subtle upper glass reflection hairline inside bezel
  cmd.drawLine(x + 3, y + 5, x + w - 4, y + 5, 0.7, WH_DARK_BORDER);

  cmd.strokeRoundedRect(
    x,
    y,
    w,
    h,
    WH_RADIUS_CONTROL,
    highlighted ? 1.35 : 1.1,
    highlighted ? WH_ORANGE : WH_CAVITY_BEZEL
  );

  const hasSub = unitOrSub.length > 0;
  const valY = hasSub ? y + h * 0.54 + fontSize * 0.14 : y + h * 0.5 + fontSize * 0.34;
  cmd.drawText(valueText, x + w * 0.5, valY, fontSize, valueColor, TEXT_ALIGN_CENTER, 1, 1);
  if (hasSub) {
    cmd.drawText(unitOrSub, x + w * 0.5, y + h - 5.2, 7.4, WH_INK_LIGHT_MUTED, TEXT_ALIGN_CENTER, 1, 1);
  }
}

/**
 * Compact recessed hardware telemetry badge / status readout.
 */
export function drawValueReadout(
  cmd: RenderCommandBuffer,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  valueText: string,
  darkVariant: boolean = false
): void {
  const bg = darkVariant ? WH_CHARCOAL : WH_PANEL_SUB;
  const border = darkVariant ? WH_DARK_BORDER : WH_BORDER_STRONG;
  const labelCol = darkVariant ? WH_INK_LIGHT_MUTED : WH_INK_MUTED;
  const valCol = darkVariant ? WH_AMBER : WH_INK_BLACK;

  cmd.drawLine(x, y + h + 0.8, x + w, y + h + 0.8, 0.9, WH_BEVEL_LIGHT);
  cmd.fillRoundedRect(x, y, w, h, WH_RADIUS_CONTROL, bg);
  if (darkVariant) {
    cmd.fillRect(x + 1, y + 1, w - 2, 2.2, WH_CHARCOAL_DEEP);
  } else {
    cmd.drawLine(x + 1, y + 1, x + w - 1, y + 1, 0.9, WH_ALUMINUM_SHADOW);
  }
  cmd.strokeRoundedRect(x, y, w, h, WH_RADIUS_CONTROL, 0.95, border);

  const textY = y + h * 0.5 + 3.2;
  cmd.drawText(label, x + 8, textY, 8.0, labelCol, TEXT_ALIGN_LEFT, 1, 0);
  cmd.drawText(valueText, x + w - 8, textY, 8.6, valCol, TEXT_ALIGN_RIGHT, 1, 1);
}

export function drawMeter(
  cmd: RenderCommandBuffer,
  x: number,
  y: number,
  w: number,
  h: number,
  level: number,
  segments: number = 12
): void {
  const v = level < 0 ? 0 : level > 1 ? 1 : level;
  cmd.fillRoundedRect(x, y, w, h, WH_RADIUS_CONTROL, WH_CHARCOAL);
  cmd.strokeRoundedRect(x, y, w, h, WH_RADIUS_CONTROL, 1.0, WH_DARK_BORDER);
  const pad = 2.0;
  const gap = 1.5;
  const availW = w - pad * 2.0;
  const segW = (availW - gap * (segments - 1)) / segments;
  const lit = Math.round(v * segments);
  for (let i = 0; i < segments; i++) {
    const sx = x + pad + i * (segW + gap);
    let col = WH_OLIVE_DARK;
    if (i < lit) {
      const ratio = i / segments;
      if (ratio >= 0.82) col = WH_ORANGE_LIT;
      else if (ratio >= 0.62) col = WH_AMBER;
      else col = WH_OLIVE;
    }
    cmd.fillRect(sx, y + 2.0, segW, h - 4.0, col);
  }
}
