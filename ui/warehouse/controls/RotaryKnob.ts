/**
 * Warehouse UI Kit — Vintage Black Bakelite Rotary Knob Family (M1.2.1)
 *
 * Tactile multi-layer hardware rotary control under consistent upper-left
 * studio illumination:
 *   1. Calibrated silkscreen scale (stronger major divisions, shorter minor
 *      divisions, accurate center calibration mark)
 *   2. Recessed position track + refined precision industrial orange arc
 *   3. Grounded directional lower-right contact shadow
 *   4. Dark mounting washer / escutcheon ring seated into the aluminum panel
 *   5. Slightly offset cylindrical lower Bakelite side wall with 3-tone
 *      light-aware ribbed outer grip
 *   6. Raised matte Bakelite upper surface with stationary top-left rim
 *      highlight & lower-right edge shading
 *   7. Recessed central cap (brushed satin steel on Hero TIME/FEEDBACK/MIX
 *      controls; concave molded Bakelite dish on secondary/mini controls)
 *   8. Physically inlaid cream position pointer + flush orange tip on primary knobs
 *   9. Screen-printed uppercase label + tabular readout (elevated into a
 *      discreet local dark micro-window strictly during active adjustment)
 */

import {
  RenderCommandBuffer,
  TEXT_ALIGN_CENTER,
} from '../rendering/RenderCommandBuffer';
import {
  WH_ALUMINUM_SHADOW,
  WH_AMBER,
  WH_BAKELITE,
  WH_BAKELITE_DISH,
  WH_BAKELITE_FLUTE,
  WH_BAKELITE_HI,
  WH_BAKELITE_HOVER,
  WH_BAKELITE_SHADE,
  WH_BAKELITE_SKIRT,
  WH_BAKELITE_WASHER,
  WH_BEVEL_LIGHT,
  WH_BORDER_HAIRLINE,
  WH_BORDER_STRONG,
  WH_CAVITY_BEZEL,
  WH_CHARCOAL,
  WH_CHARCOAL_DEEP,
  WH_DARK_BORDER,
  WH_DARK_RING,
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
  WH_STEEL_MID,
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
  const arcR = radius + (isLarge ? 7.2 : isMedium ? 5.3 : 4.5);
  const trackWidth = isLarge ? 1.6 : isMedium ? 1.35 : 1.2;
  const arcWidth = isLarge ? 2.25 : isMedium ? 1.85 : 1.6;

  const hasNominal = nominalNorm >= 0.0 && nominalNorm <= 1.0;
  const anchorNorm = hasNominal ? nominalNorm : 0.5;
  const accent = isDisabled
    ? WH_BORDER_STRONG
    : isDragging
    ? isFineDrag
      ? WH_AMBER
      : WH_ORANGE_LIT
    : WH_ORANGE;

  // 1. Calibrated silkscreen scale ticks (stronger major divisions, shorter minor divisions)
  const tickCount = isLarge ? 11 : isMedium ? 9 : 7;
  const tickInner = arcR + (isLarge ? 2.6 : 2.2);
  const minorOuter = tickInner + (isLarge ? 2.5 : isMedium ? 2.0 : 1.7);
  const majorOuter = tickInner + (isLarge ? 5.2 : isMedium ? 4.0 : 3.3);
  for (let i = 0; i < tickCount; i++) {
    const t = i / (tickCount - 1);
    const a = startA + t * KNOB_SWEEP_ANGLE;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const isEndOrMid = i === 0 || i === tickCount - 1 || i * 2 === tickCount - 1;
    const outer = isEndOrMid ? majorOuter : minorOuter;
    cmd.drawLine(
      cx + ca * tickInner,
      cy + sa * tickInner,
      cx + ca * outer,
      cy + sa * outer,
      isEndOrMid ? 1.55 : 0.85,
      isEndOrMid ? WH_INK_BLACK : WH_WARM_GRAY
    );
  }

  // Accurate center / nominal calibration marking
  if (hasNominal) {
    const nomA = startA + nominalNorm * KNOB_SWEEP_ANGLE;
    const cn = Math.cos(nomA);
    const sn = Math.sin(nomA);
    const atDetent = Math.abs(v - nominalNorm) < 0.01;
    cmd.drawLine(
      cx + cn * (arcR - 1.2),
      cy + sn * (arcR - 1.2),
      cx + cn * (majorOuter + 1.4),
      cy + sn * (majorOuter + 1.4),
      atDetent ? 2.0 : 1.45,
      atDetent ? WH_ORANGE : WH_INK_BLACK
    );
  }

  // 2. Recessed scale track + refined industrial orange position arc
  cmd.drawArc(cx, cy, arcR, startA, endFull, trackWidth, WH_BORDER_HAIRLINE);
  if (!isDisabled) {
    if (bipolar) {
      const centerA = startA + anchorNorm * KNOB_SWEEP_ANGLE;
      if (v > anchorNorm + 0.004) {
        cmd.drawArc(cx, cy, arcR, centerA, endVal, arcWidth, accent);
      } else if (v < anchorNorm - 0.004) {
        cmd.drawArc(cx, cy, arcR, endVal, centerA, arcWidth, accent);
      }
    } else if (v > 0.004) {
      cmd.drawArc(cx, cy, arcR, startA, endVal, arcWidth, accent);
    }
  }

  // 3. Grounded directional lower-right contact shadow
  cmd.fillCircle(cx + 2.2, cy + 4.1, radius + 1.7, WH_SHADOW_SOFT);
  cmd.fillCircle(cx + 1.1, cy + 2.3, radius + 0.9, WH_SHADOW_MED);

  // 4. Dark mounting washer seated into machined aluminum recess
  const washerR = radius + (isLarge ? 1.8 : 1.3);
  cmd.drawArc(cx, cy, washerR + 0.5, 0.05 * Math.PI, 0.75 * Math.PI, 0.9, WH_BEVEL_LIGHT);
  cmd.drawArc(cx, cy, washerR + 0.5, 1.05 * Math.PI, 1.75 * Math.PI, 0.9, WH_ALUMINUM_SHADOW);
  cmd.fillCircle(cx, cy, washerR, isDisabled ? WH_PANEL_SUB : WH_BAKELITE_WASHER);

  // Active adjustment ring
  if (isDragging && !isDisabled) {
    cmd.strokeCircle(cx, cy, washerR + 1.2, 1.25, isFineDrag ? WH_AMBER : WH_ORANGE_LIT);
  }

  // 5. Subtle cylindrical lower Bakelite skirt (slightly offset lower-right for 3D side wall)
  const skirtCx = cx + (isLarge ? 0.3 : 0.2);
  const skirtCy = cy + (isLarge ? 0.75 : 0.5);
  const skirtFill = isDisabled ? WH_PANEL_SUB : WH_BAKELITE_SKIRT;
  cmd.fillCircle(skirtCx, skirtCy, radius, skirtFill);

  const capR = radius - (isLarge ? 4.2 : isMedium ? 3.0 : 2.3);
  const capFill = isDisabled
    ? WH_PANEL_SUB
    : isDragging || isHovered
    ? WH_BAKELITE_HOVER
    : WH_BAKELITE;
  const rimCol = isDragging
    ? isFineDrag
      ? WH_AMBER
      : WH_ORANGE_LIT
    : isHovered
    ? WH_ORANGE
    : WH_DARK_BORDER;

  // 3-tone light-aware ribbed outer Bakelite grip (cleanly scaled for small controls)
  if (!isDisabled) {
    const fluteCount = isLarge ? 14 : isMedium ? 10 : 6;
    const fluteIn = capR - 0.3;
    const fluteOut = radius - 0.55;
    for (let f = 0; f < fluteCount; f++) {
      const fa = endVal + (f * Math.PI * 2.0) / fluteCount;
      const fca = Math.cos(fa);
      const fsa = Math.sin(fa);
      const dot = (-fca - fsa) * 0.7071;
      const ribCol =
        dot > 0.24 ? WH_BAKELITE_HI : dot > -0.24 ? WH_BAKELITE_FLUTE : WH_BAKELITE_SHADE;
      cmd.drawLine(
        skirtCx + fca * fluteIn,
        skirtCy + fsa * fluteIn,
        skirtCx + fca * fluteOut,
        skirtCy + fsa * fluteOut,
        isLarge ? 1.85 : 1.3,
        ribCol
      );
    }
  }

  cmd.strokeCircle(skirtCx, skirtCy, radius, isDragging ? 1.45 : isHovered ? 1.2 : 0.95, rimCol);

  // 6. Slightly raised upper Bakelite surface + stationary top rim highlight & bottom-right shade
  cmd.fillCircle(cx, cy, capR, capFill);
  if (!isDisabled) {
    cmd.drawArc(cx, cy, capR - 0.75, 1.04 * Math.PI, 1.76 * Math.PI, isLarge ? 1.35 : 0.95, WH_BAKELITE_HI);
    cmd.drawArc(cx, cy, capR - 0.75, 0.04 * Math.PI, 0.76 * Math.PI, isLarge ? 1.35 : 0.95, WH_CHARCOAL_DEEP);
    if (isLarge || isMedium) {
      cmd.strokeCircle(cx, cy, capR * 0.72, 0.75, WH_DARK_RING);
    }
  }

  // 7. Slightly recessed central cap (satin steel insert on Hero knobs; concave Bakelite dish on others)
  const insertR = isHero ? 10.6 : isLarge ? 9.0 : isMedium ? 5.6 : 3.4;
  if (!isDisabled) {
    if (isHero) {
      // Recessed mounting groove around metallic hero cap
      cmd.fillCircle(cx, cy, insertR + 0.9, WH_CHARCOAL_DEEP);
      cmd.fillCircle(cx, cy, insertR, WH_STEEL);
      cmd.strokeCircle(cx, cy, insertR * 0.62, 0.7, WH_STEEL_MID);
      // Stationary satin metallic lighting on hero cap
      cmd.drawArc(cx, cy, insertR - 1.1, 1.05 * Math.PI, 1.74 * Math.PI, 1.25, WH_STEEL_HI);
      cmd.drawArc(cx, cy, insertR - 1.1, 0.05 * Math.PI, 0.74 * Math.PI, 1.1, WH_STEEL_DARK);
    } else {
      // Recessed concave molded Bakelite central dish
      cmd.fillCircle(cx, cy, insertR, WH_BAKELITE_DISH);
      cmd.drawArc(cx, cy, insertR - 0.4, 1.05 * Math.PI, 1.75 * Math.PI, 0.85, WH_CHARCOAL_DEEP);
      cmd.drawArc(cx, cy, insertR - 0.4, 0.05 * Math.PI, 0.75 * Math.PI, 0.8, WH_BAKELITE_HI);
    }
  }

  // 8. Physically inlaid position pointer channel + flush orange index tip on large controls
  const pInner = isLarge ? insertR + 1.4 : insertR + 0.9;
  const pOuter = capR - 1.0;
  const cosA = Math.cos(endVal);
  const sinA = Math.sin(endVal);
  // Milled pointer groove shadow
  cmd.drawLine(
    cx + cosA * pInner,
    cy + sinA * pInner,
    cx + cosA * pOuter,
    cy + sinA * pOuter,
    isLarge ? 3.5 : 2.5,
    WH_CHARCOAL_DEEP
  );
  // High-contrast inlaid warm cream pointer bar
  cmd.drawLine(
    cx + cosA * (pInner + 0.3),
    cy + sinA * (pInner + 0.3),
    cx + cosA * (pOuter - 0.2),
    cy + sinA * (pOuter - 0.2),
    isLarge ? 2.2 : 1.75,
    isDisabled
      ? WH_WARM_GRAY
      : isDragging
      ? isFineDrag
        ? WH_AMBER
        : WH_ORANGE_LIT
      : WH_INK_LIGHT
  );
  if (isLarge && !isDisabled) {
    cmd.drawLine(
      cx + cosA * (capR - 4.2),
      cy + sinA * (capR - 4.2),
      cx + cosA * (capR - 1.3),
      cy + sinA * (capR - 1.3),
      2.2,
      accent
    );
  }

  // 9. Screen-printed uppercase label & tabular numeric readout
  const labelY = cy - radius - (isLarge ? 20.5 : isMedium ? 16.0 : 14.0);
  const valueY = cy + radius + (isLarge ? 23.0 : isMedium ? 19.0 : 17.5);
  cmd.drawText(
    label,
    cx,
    labelY,
    isPrimary ? 10.2 : 8.8,
    isDragging ? WH_ORANGE_MUTED : WH_INK_BLACK,
    TEXT_ALIGN_CENTER,
    1,
    0
  );

  // Discreet local high-contrast readout frame strictly during active adjustment
  if (isDragging && !isDisabled) {
    const pillW = isLarge ? 60 : 50;
    const pillH = 16;
    const px = cx - pillW * 0.5;
    const py = valueY - 12;
    cmd.fillRoundedRect(px, py, pillW, pillH, WH_RADIUS_CONTROL, WH_CHARCOAL);
    cmd.strokeRoundedRect(
      px,
      py,
      pillW,
      pillH,
      WH_RADIUS_CONTROL,
      1.05,
      isFineDrag ? WH_AMBER : WH_ORANGE
    );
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
      isPrimary ? 10.5 : 9.0,
      isDisabled ? WH_WARM_GRAY : isHovered ? WH_INK_BLACK : WH_INK_MUTED,
      TEXT_ALIGN_CENTER,
      1,
      1
    );
  }

  void WH_CAVITY_BEZEL;
}
