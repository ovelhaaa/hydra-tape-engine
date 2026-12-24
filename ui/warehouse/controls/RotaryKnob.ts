/**
 * Warehouse UI Kit — Industrial Machined Rotary Knob
 *
 * Adapted from MORSE GeaPanel (`ovelhaaa/morse`, experiments/geastack-ui/src/geapanel/RotaryKnob.ts)
 * and tailored to Warehouse Plugins' warm-aluminum & dark-graphite hardware language.
 *
 * Features:
 *  - Calibrated 270-degree silkscreen radial tick scale
 *  - Optional bipolar/nominal detent marker (e.g. 50% Tone center)
 *  - Recessed arc track + industrial orange active position arc
 *  - Multi-layer contact shadow, machined graphite body, chamfer ring, center cap
 *  - High-contrast radial pointer needle with orange tip index
 *  - Crisp silkscreen uppercase parameter label + tabular numeric value readout
 */

import {
  RenderCommandBuffer,
  TEXT_ALIGN_CENTER,
} from '../rendering/RenderCommandBuffer';
import {
  WH_AMBER,
  WH_BORDER_HAIRLINE,
  WH_BORDER_STRONG,
  WH_CHARCOAL,
  WH_DARK_BORDER,
  WH_DARK_RING,
  WH_GRAPHITE,
  WH_GRAPHITE_LIGHT,
  WH_INK_BLACK,
  WH_INK_LIGHT,
  WH_INK_MUTED,
  WH_ORANGE,
  WH_ORANGE_LIT,
  WH_ORANGE_MUTED,
  WH_PANEL_SUB,
  WH_SHADOW_MED,
  WH_SHADOW_SOFT,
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

  const arcR = radius + (isPrimary ? 7.0 : 5.0);
  const arcWidth = isPrimary ? 3.2 : 2.4;

  const hasNominal = nominalNorm >= 0.0 && nominalNorm <= 1.0;
  const anchorNorm = hasNominal ? nominalNorm : 0.5;
  const accent = isDisabled
    ? WH_BORDER_STRONG
    : isDragging
    ? (isFineDrag ? WH_AMBER : WH_ORANGE_LIT)
    : WH_ORANGE;

  // Calibrated silkscreen scale ticks
  const tickCount = isPrimary ? 11 : 7;
  const tickInner = arcR + 2.6;
  const tickOuter = arcR + (isPrimary ? 6.0 : 4.2);
  for (let i = 0; i < tickCount; i++) {
    const t = i / (tickCount - 1);
    const a = startA + t * KNOB_SWEEP_ANGLE;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const isMajor = i === 0 || i === tickCount - 1 || i * 2 === tickCount - 1;
    const outer = isMajor ? tickOuter + 1.4 : tickOuter;
    cmd.drawLine(
      cx + ca * tickInner,
      cy + sa * tickInner,
      cx + ca * outer,
      cy + sa * outer,
      isMajor ? 1.3 : 0.9,
      isMajor ? WH_INK_BLACK : WH_WARM_GRAY
    );
  }

  // Nominal detent hairline when requested
  if (hasNominal) {
    const nomA = startA + nominalNorm * KNOB_SWEEP_ANGLE;
    const cn = Math.cos(nomA);
    const sn = Math.sin(nomA);
    const atDetent = Math.abs(v - nominalNorm) < 0.01;
    cmd.drawLine(
      cx + cn * (arcR - 1.5),
      cy + sn * (arcR - 1.5),
      cx + cn * (tickOuter + 2.8),
      cy + sn * (tickOuter + 2.8),
      atDetent ? 2.0 : 1.3,
      atDetent ? WH_ORANGE : WH_INK_BLACK
    );
  }

  // Recessed outer scale track
  cmd.drawArc(cx, cy, arcR, startA, endFull, arcWidth, WH_BORDER_HAIRLINE);

  // Active orange modulation/position arc
  if (!isDisabled) {
    if (bipolar) {
      const centerA = startA + anchorNorm * KNOB_SWEEP_ANGLE;
      if (v > anchorNorm + 0.004) {
        cmd.drawArc(cx, cy, arcR, centerA, endVal, arcWidth + 0.3, accent);
      } else if (v < anchorNorm - 0.004) {
        cmd.drawArc(cx, cy, arcR, endVal, centerA, arcWidth + 0.3, accent);
      }
    } else if (v > 0.004) {
      cmd.drawArc(cx, cy, arcR, startA, endVal, arcWidth + 0.3, accent);
    }
  }

  // Subtle physical contact shadow
  cmd.fillCircle(cx + 0.5, cy + 2.8, radius + 1.0, WH_SHADOW_SOFT);
  cmd.fillCircle(cx, cy + 1.4, radius + 0.4, WH_SHADOW_MED);

  // Drag halo ring for crisp tactile confirmation
  if (isDragging && !isDisabled) {
    cmd.strokeCircle(cx, cy, radius + 2.6, 1.5, isFineDrag ? WH_AMBER : WH_ORANGE_LIT);
  }

  // Machined graphite skirt & cap body
  const skirtFill = isDisabled ? WH_PANEL_SUB : WH_CHARCOAL;
  const capFill = isDisabled
    ? WH_PANEL_SUB
    : isDragging || isHovered
    ? WH_GRAPHITE_LIGHT
    : WH_GRAPHITE;
  const rimCol = isDragging
    ? (isFineDrag ? WH_AMBER : WH_ORANGE_LIT)
    : isHovered
    ? WH_ORANGE
    : WH_DARK_BORDER;

  cmd.fillCircle(cx, cy, radius, skirtFill);
  cmd.fillCircle(cx, cy, radius - (isPrimary ? 3.0 : 2.2), capFill);
  cmd.strokeCircle(cx, cy, radius, isDragging ? 1.8 : isHovered ? 1.4 : 1.1, rimCol);

  // Subtle machined inner bevel ring
  if (!isDisabled) {
    cmd.strokeCircle(cx, cy, radius - (isPrimary ? 3.2 : 2.4), 0.9, WH_DARK_RING);
    cmd.strokeCircle(cx, cy, radius - (isPrimary ? 6.4 : 4.6), 0.9, WH_CHARCOAL);
  }

  // Central brushed spindle cap
  cmd.fillCircle(cx, cy, isPrimary ? 3.0 : 2.0, WH_CHARCOAL);

  // High-contrast pointer indicator line + orange tip dot
  const pInner = radius * 0.24;
  const pOuter = radius - 3.2;
  const cosA = Math.cos(endVal);
  const sinA = Math.sin(endVal);
  cmd.drawLine(
    cx + cosA * pInner,
    cy + sinA * pInner,
    cx + cosA * pOuter,
    cy + sinA * pOuter,
    isPrimary ? 2.8 : 2.1,
    isDisabled
      ? WH_WARM_GRAY
      : isDragging
      ? (isFineDrag ? WH_AMBER : WH_ORANGE_LIT)
      : WH_INK_LIGHT
  );
  if (isPrimary && !isDisabled) {
    cmd.fillCircle(cx + cosA * (radius - 4.8), cy + sinA * (radius - 4.8), 2.0, accent);
  }

  // Silkscreen label above & tabular readout below
  const labelY = cy - radius - (isPrimary ? 16 : 12);
  const valueY = cy + radius + (isPrimary ? 22 : 17);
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
  cmd.drawText(
    valueText,
    cx,
    valueY,
    isPrimary ? 11.0 : 9.5,
    isDisabled ? WH_WARM_GRAY : isDragging ? WH_ORANGE_MUTED : WH_INK_MUTED,
    TEXT_ALIGN_CENTER,
    1,
    1
  );
}
