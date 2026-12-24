/**
 * Warehouse UI Kit — Machined Bakelite Rotary Knob Family (M1.2)
 *
 * Reusable multi-layer vintage industrial knob responding to consistent
 * soft upper-left studio illumination:
 *   1. Calibrated silkscreen radial scale ticks + optional nominal detent
 *   2. Recessed position track + restrained industrial orange active arc
 *   3. Grounded directional lower-right contact shadow
 *   4. Recessed aluminum mounting collar
 *   5. Lower Bakelite cylindrical skirt with light-aware fluted grip ribs
 *   6. Stationary upper-left specular rim highlight arc & lower-right shadow arc
 *   7. Slightly raised Bakelite top cap with concentric machining ring
 *   8. Brushed machined-aluminum center cap insert on hero knobs (TIME/FB/MIX)
 *   9. High-contrast warm cream physical pointer + orange calibration tip
 *  10. Screen-printed uppercase label + tabular readout (elevated into a crisp
 *      local dark micro-window during active drag without obscuring neighbors)
 *
 * Pure portable vector primitives — zero DOM/CSS dependencies.
 */

import {
  RenderCommandBuffer,
  TEXT_ALIGN_CENTER,
} from '../rendering/RenderCommandBuffer';
import {
  WH_ALUMINUM_SHADOW,
  WH_AMBER,
  WH_BAKELITE,
  WH_BAKELITE_FLUTE,
  WH_BAKELITE_HI,
  WH_BAKELITE_SKIRT,
  WH_BORDER_HAIRLINE,
  WH_BORDER_STRONG,
  WH_CHARCOAL,
  WH_CHARCOAL_DEEP,
  WH_DARK_BORDER,
  WH_DARK_RING,
  WH_GRAPHITE_LIGHT,
  WH_INK_BLACK,
  WH_INK_LIGHT,
  WH_INK_MUTED,
  WH_ORANGE,
  WH_ORANGE_LIT,
  WH_ORANGE_MUTED,
  WH_PANEL_SUB,
  WH_RADIUS_CONTROL,
  WH_SHADOW_MED,
  WH_SHADOW_SOFT,
  WH_STEEL,
  WH_STEEL_DARK,
  WH_STEEL_HI,
  WH_WARM_GRAY,
} from '../theme/WarehouseTheme';

export const KNOB_START_ANGLE = 0.75 * Math.PI; // 135 deg
export const KNOB_SWEEP_ANGLE = 1.5 * Math.PI;  // 270 deg

export function drawRotaryKnob(
  cmd: RenderCommandBuffer,
  cx: number,
  cy: number,
  radius: number,
  normValue: number,
  label: string,
  valueText: string,
  isPrimary: boolean,
  isHovered: boolean,
  isDragging: boolean,
  isDisabled: boolean = false,
  bipolar: boolean = false,
  nominalNorm: number = -1.0,
  isFineDrag: boolean = false
): void {
  const v = normValue < 0 ? 0 : normValue > 1 ? 1 : normValue;
  const startA = KNOB_START_ANGLE;
  const endFull = KNOB_START_ANGLE + KNOB_SWEEP_ANGLE;
  const endVal = KNOB_START_ANGLE + v * KNOB_SWEEP_ANGLE;

  const isHero = radius >= 30;
  const isLarge = radius >= 26;
  const isMedium = !isLarge && radius >= 18;
  const arcR = radius + (isLarge ? 7.5 : isMedium ? 5.5 : 4.6);
  const arcWidth = isLarge ? 3.0 : isMedium ? 2.4 : 2.0;

  const hasNominal = nominalNorm >= 0.0 && nominalNorm <= 1.0;
  const anchorNorm = hasNominal ? nominalNorm : 0.5;
  const accent = isDisabled
    ? WH_BORDER_STRONG
    : isDragging
    ? (isFineDrag ? WH_AMBER : WH_ORANGE_LIT)
    : WH_ORANGE;

  // 1. Calibrated silkscreen scale ticks (major/minor divisions, clear endpoints)
  const tickCount = isLarge ? 11 : isMedium ? 9 : 7;
  const tickInner = arcR + 2.8;
  const tickOuter = arcR + (isLarge ? 6.2 : isMedium ? 4.4 : 3.6);
  for (let i = 0; i < tickCount; i++) {
    const t = i / (tickCount - 1);
    const a = startA + t * KNOB_SWEEP_ANGLE;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const isMajor = i === 0 || i === tickCount - 1 || i * 2 === tickCount - 1;
    const outer = isMajor ? tickOuter + 1.8 : tickOuter;
    cmd.drawLine(
      cx + ca * tickInner,
      cy + sa * tickInner,
      cx + ca * outer,
      cy + sa * outer,
      isMajor ? 1.4 : 0.9,
      isMajor ? WH_INK_BLACK : WH_WARM_GRAY
    );
  }

  // Optional nominal/unity detent reference mark
  if (hasNominal) {
    const nomA = startA + nominalNorm * KNOB_SWEEP_ANGLE;
    const cn = Math.cos(nomA);
    const sn = Math.sin(nomA);
    const atDetent = Math.abs(v - nominalNorm) < 0.01;
    cmd.drawLine(
      cx + cn * (arcR - 1.5),
      cy + sn * (arcR - 1.5),
      cx + cn * (tickOuter + 3.2),
      cy + sn * (tickOuter + 3.2),
      atDetent ? 2.1 : 1.4,
      atDetent ? WH_ORANGE : WH_INK_BLACK
    );
  }

  // 2. Recessed outer scale track + active orange arc
  cmd.drawArc(cx, cy, arcR, startA, endFull, arcWidth, WH_BORDER_HAIRLINE);
  if (!isDisabled) {
    if (bipolar) {
      const centerA = startA + anchorNorm * KNOB_SWEEP_ANGLE;
      if (v > anchorNorm + 0.004) {
        cmd.drawArc(cx, cy, arcR, centerA, endVal, arcWidth + 0.2, accent);
      } else if (v < anchorNorm - 0.004) {
        cmd.drawArc(cx, cy, arcR, endVal, centerA, arcWidth + 0.2, accent);
      }
    } else if (v > 0.004) {
      cmd.drawArc(cx, cy, arcR, startA, endVal, arcWidth + 0.2, accent);
    }
  }

  // 3. Directional soft contact shadow (upper-left studio light -> lower-right shadow)
  cmd.fillCircle(cx + 1.9, cy + 3.8, radius + 1.3, WH_SHADOW_SOFT);
  cmd.fillCircle(cx + 0.9, cy + 2.0, radius + 0.6, WH_SHADOW_MED);

  // Active drag tactile ring
  if (isDragging && !isDisabled) {
    cmd.strokeCircle(cx, cy, radius + 2.8, 1.5, isFineDrag ? WH_AMBER : WH_ORANGE_LIT);
  }

  // 4. Recessed aluminum mounting collar / escutcheon
  cmd.strokeCircle(cx, cy, radius + 1.0, 0.9, WH_ALUMINUM_SHADOW);

  // 5. Lower Bakelite cylindrical skirt
  const skirtFill = isDisabled ? WH_PANEL_SUB : WH_BAKELITE_SKIRT;
  const capR = radius - (isLarge ? 4.0 : isMedium ? 2.9 : 2.3);
  const capFill = isDisabled
    ? WH_PANEL_SUB
    : isDragging || isHovered
    ? WH_GRAPHITE_LIGHT
    : WH_BAKELITE;
  const rimCol = isDragging
    ? (isFineDrag ? WH_AMBER : WH_ORANGE_LIT)
    : isHovered
    ? WH_ORANGE
    : WH_DARK_BORDER;

  cmd.fillCircle(cx, cy, radius, skirtFill);

  // Light-aware fluted outer grip ribs (rotate with knob, shaded by fixed upper-left studio light)
  if (!isDisabled) {
    const fluteCount = isLarge ? 12 : isMedium ? 8 : 6;
    const fluteIn = capR - 0.4;
    const fluteOut = radius - 0.5;
    for (let f = 0; f < fluteCount; f++) {
      const fa = endVal + (f * Math.PI * 2.0) / fluteCount;
      const fca = Math.cos(fa);
      const fsa = Math.sin(fa);
      // Light vector from upper-left (-0.707, -0.707): dot > 0.1 catches subtle highlight
      const lit = -fca - fsa > 0.15;
      cmd.drawLine(
        cx + fca * fluteIn,
        cy + fsa * fluteIn,
        cx + fca * fluteOut,
        cy + fsa * fluteOut,
        isLarge ? 1.9 : 1.35,
        lit ? WH_BAKELITE_HI : WH_BAKELITE_FLUTE
      );
    }
  }

  // Outer skirt rim
  cmd.strokeCircle(cx, cy, radius, isDragging ? 1.7 : isHovered ? 1.35 : 1.0, rimCol);

  // 6. Raised Bakelite top cap
  cmd.fillCircle(cx, cy, capR, capFill);

  // Stationary studio lighting arcs on top cap (never rotate with knob!)
  if (!isDisabled) {
    cmd.drawArc(cx, cy, capR - 0.9, 1.08 * Math.PI, 1.72 * Math.PI, isLarge ? 1.5 : 1.0, WH_BAKELITE_HI);
    cmd.drawArc(cx, cy, capR - 0.9, 0.08 * Math.PI, 0.72 * Math.PI, isLarge ? 1.5 : 1.0, WH_CHARCOAL_DEEP);
    cmd.strokeCircle(cx, cy, capR * 0.68, 0.9, WH_DARK_RING);
  }

  // 7. Center cap insert (brushed machined aluminum on Hero knobs TIME/FEEDBACK/MIX)
  const insertR = isHero ? 10.5 : isLarge ? 9.0 : isMedium ? 5.6 : 3.2;
  if (!isDisabled) {
    cmd.fillCircle(cx, cy, insertR, isHero ? WH_STEEL : WH_BAKELITE_SKIRT);
    cmd.strokeCircle(cx, cy, insertR, 0.9, isHero ? WH_CHARCOAL_DEEP : WH_STEEL_DARK);
    if (isLarge) {
      cmd.drawArc(
        cx,
        cy,
        insertR - 1.3,
        1.08 * Math.PI,
        1.72 * Math.PI,
        isHero ? 1.2 : 0.9,
        isHero ? WH_STEEL_HI : WH_BAKELITE_HI
      );
    }
  }

  // 8. High-contrast warm cream physical position pointer + orange calibration tip
  const pInner = isLarge ? insertR + 1.6 : radius * 0.26;
  const pOuter = capR - 1.1;
  const cosA = Math.cos(endVal);
  const sinA = Math.sin(endVal);
  cmd.drawLine(
    cx + cosA * pInner + 0.6,
    cy + sinA * pInner + 0.6,
    cx + cosA * pOuter + 0.6,
    cy + sinA * pOuter + 0.6,
    isLarge ? 3.2 : 2.3,
    WH_CHARCOAL_DEEP
  );
  cmd.drawLine(
    cx + cosA * pInner,
    cy + sinA * pInner,
    cx + cosA * pOuter,
    cy + sinA * pOuter,
    isLarge ? 2.6 : 2.0,
    isDisabled
      ? WH_WARM_GRAY
      : isDragging
      ? (isFineDrag ? WH_AMBER : WH_ORANGE_LIT)
      : WH_INK_LIGHT
  );
  if (isLarge && !isDisabled) {
    cmd.fillCircle(cx + cosA * (capR - 2.6), cy + sinA * (capR - 2.6), 1.9, accent);
  }

  // 9. Screen-printed label above & tabular value readout below
  const labelY = cy - radius - (isLarge ? 20 : isMedium ? 16 : 14);
  const valueY = cy + radius + (isLarge ? 23 : isMedium ? 19 : 18);
  cmd.drawText(
    label,
    cx,
    labelY,
    isPrimary ? 10.5 : 9.0,
    isDragging ? WH_ORANGE_MUTED : WH_INK_BLACK,
    TEXT_ALIGN_CENTER,
    1,
    0
  );

  // Local high-contrast value micro-window strictly while actively dragging (no obscuring tooltips)
  if (isDragging && !isDisabled) {
    const pillW = isLarge ? 58 : 48;
    const pillH = 16;
    const px = cx - pillW * 0.5;
    const py = valueY - 12;
    cmd.fillRoundedRect(px, py, pillW, pillH, WH_RADIUS_CONTROL, WH_CHARCOAL);
    cmd.strokeRoundedRect(px, py, pillW, pillH, WH_RADIUS_CONTROL, 1.0, isFineDrag ? WH_AMBER : WH_ORANGE);
    cmd.drawText(
      valueText,
      cx,
      valueY,
      isPrimary ? 10.5 : 9.0,
      isFineDrag ? WH_AMBER : WH_INK_LIGHT,
      TEXT_ALIGN_CENTER,
      1,
      1
    );
  } else {
    cmd.drawText(
      valueText,
      cx,
      valueY,
      isPrimary ? 11.0 : 9.2,
      isDisabled ? WH_WARM_GRAY : WH_INK_MUTED,
      TEXT_ALIGN_CENTER,
      1,
      1
    );
  }
}
