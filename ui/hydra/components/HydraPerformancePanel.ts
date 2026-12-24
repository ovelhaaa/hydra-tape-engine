/**
 * HYDRA — Primary Performance Controls Panel
 *
 * Bottom-left deck (`664x376`) featuring:
 *  - 5 Large Primary Machined Rotary Knobs: TIME, FEEDBACK, MIX, TONE, DRIVE.
 *  - 5 Secondary Tape & Output Rotary Knobs: ECHO LVL (delayWet), SPEED, AGE, HISS, BPM.
 *
 * Clear visual hierarchy between primary performance controls (`r = 29`)
 * and secondary calibration/tape controls (`r = 19`), with zero duplicate
 * or unmapped parameters.
 */

import { drawRotaryKnob } from '../../warehouse/controls/RotaryKnob';
import { HitRegionRegistry } from '../../warehouse/interaction/HitTest';
import { drawDivider, drawPanel, drawSectionHeader } from '../../warehouse/primitives/Panel';
import {
  RenderCommandBuffer,
  TEXT_ALIGN_LEFT,
  TEXT_ALIGN_RIGHT,
} from '../../warehouse/rendering/RenderCommandBuffer';
import {
  WH_INK_MUTED,
  WH_KNOB_HERO_R,
  WH_KNOB_PRIMARY_R,
  WH_KNOB_SECONDARY_R,
  WH_WARM_GRAY,
} from '../../warehouse/theme/WarehouseTheme';
import {
  HIT_KNOB,
  PERF_PANEL_H,
  PERF_PANEL_W,
  PERF_PANEL_X,
  PERF_PANEL_Y,
} from '../editor/HydraLayout';
import { HydraEditorState } from '../model/HydraEditorState';
import {
  formatHydraParamValue,
  getHydraParamDescriptor,
} from '../model/HydraParamCatalog';
import {
  HYDRA_PARAM_BPM,
  HYDRA_PARAM_DELAY_MS,
  HYDRA_PARAM_DELAY_WET,
  HYDRA_PARAM_DRIVE,
  HYDRA_PARAM_DRY_WET,
  HYDRA_PARAM_FEEDBACK,
  HYDRA_PARAM_NOISE,
  HYDRA_PARAM_TAPE_AGE,
  HYDRA_PARAM_TAPE_SPEED,
  HYDRA_PARAM_TONE,
} from '../model/HydraParamIds';

function drawBoundKnob(
  cmd: RenderCommandBuffer,
  hits: HitRegionRegistry,
  state: HydraEditorState,
  paramId: number,
  cx: number,
  cy: number,
  radius: number,
  isPrimary: boolean,
  bipolar: boolean = false,
  nominalNorm: number = -1.0
): void {
  const desc = getHydraParamDescriptor(paramId);
  if (!desc) return;
  const val = state.getParam(paramId);
  const norm = desc.normalize(val);
  const hovered = state.hoverKind === HIT_KNOB && state.hoverTargetId === paramId;
  const dragging = state.dragKind === HIT_KNOB && state.dragParamId === paramId;
  const fine = dragging && state.dragFine !== 0;

  hits.addCircle(HIT_KNOB, paramId, 0, cx, cy, radius + 12);
  drawRotaryKnob(
    cmd,
    cx,
    cy,
    radius,
    norm,
    desc.label,
    formatHydraParamValue(paramId, val),
    isPrimary,
    hovered,
    dragging,
    false,
    bipolar,
    nominalNorm,
    fine
  );
}

export function drawHydraPerformancePanel(
  cmd: RenderCommandBuffer,
  hits: HitRegionRegistry,
  state: HydraEditorState
): void {
  const x = PERF_PANEL_X;
  const y = PERF_PANEL_Y;
  const w = PERF_PANEL_W;
  const h = PERF_PANEL_H;

  drawPanel(cmd, x, y, w, h, true);

  const pad = 20;
  const innerX = x + pad;
  const innerW = w - pad * 2;

  drawSectionHeader(
    cmd,
    innerX,
    y + 24,
    innerW,
    'PERFORMANCE',
    'ECHO CORE',
    true
  );

  // Row 1: 5 Primary Bakelite Rotary Controls (TIME, FEEDBACK, MIX elevated as hero controls)
  const primaryIds = [
    HYDRA_PARAM_DELAY_MS,
    HYDRA_PARAM_FEEDBACK,
    HYDRA_PARAM_DRY_WET,
    HYDRA_PARAM_TONE,
    HYDRA_PARAM_DRIVE,
  ];
  const colCount = 5;
  const colStep = innerW / colCount;
  const row1Cy = y + 114;

  for (let i = 0; i < colCount; i++) {
    const pid = primaryIds[i];
    const cx = innerX + colStep * (i + 0.5);
    const isTone = pid === HYDRA_PARAM_TONE;
    const isHero =
      pid === HYDRA_PARAM_DELAY_MS ||
      pid === HYDRA_PARAM_FEEDBACK ||
      pid === HYDRA_PARAM_DRY_WET;
    drawBoundKnob(
      cmd,
      hits,
      state,
      pid,
      cx,
      row1Cy,
      isHero ? WH_KNOB_HERO_R : WH_KNOB_PRIMARY_R,
      true,
      isTone,
      isTone ? 0.5 : -1.0
    );
  }

  // Engraved hairline dividing primary performance row from tape/output calibration sub-plate
  const divY = y + 204;
  drawDivider(cmd, innerX, divY, innerX + innerW, divY, false);

  // Subtle recessed aluminum sub-plate framing secondary calibration dials
  drawPanel(cmd, innerX, divY + 10, innerW, h - (divY - y) - 24, false);
  cmd.drawText('TAPE MECHANICS & OUTPUT', innerX + 10, divY + 25, 8.8, WH_INK_MUTED, TEXT_ALIGN_LEFT, 1, 0);
  cmd.drawText('CALIBRATION', innerX + innerW - 10, divY + 25, 7.8, WH_WARM_GRAY, TEXT_ALIGN_RIGHT, 0, 1);

  // Row 2: 5 Secondary Machined Knobs
  const secondaryIds = [
    HYDRA_PARAM_DELAY_WET,
    HYDRA_PARAM_TAPE_SPEED,
    HYDRA_PARAM_TAPE_AGE,
    HYDRA_PARAM_NOISE,
    HYDRA_PARAM_BPM,
  ];
  const row2Cy = y + 292;
  for (let i = 0; i < colCount; i++) {
    const pid = secondaryIds[i];
    const cx = innerX + colStep * (i + 0.5);
    drawBoundKnob(
      cmd,
      hits,
      state,
      pid,
      cx,
      row2Cy,
      WH_KNOB_SECONDARY_R,
      false,
      false,
      -1.0
    );
  }
}
