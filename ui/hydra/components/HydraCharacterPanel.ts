/**
 * HYDRA — Mode & Character Context-Sensitive Bay
 *
 * Bottom-right deck (`490x376`) organizing advanced sound-design parameters
 * into five real DSP bays: ECHO, TAPE, REVERSE, WARP, SPRING.
 *
 * Important DSP contract:
 *  - Tabs switch ONLY which sound-design parameter page is displayed.
 *  - Tabs NEVER force mutually exclusive DSP modes: Reverse, Spring, Tape wear,
 *    and Echo parameters can be combined freely according to the real DSP.
 *  - Each tab displays an orange/amber pilot indicator whenever its underlying
 *    DSP engine module is currently engaged.
 */

import { drawRotaryKnob } from '../../warehouse/controls/RotaryKnob';
import {
  drawSegmentedOption,
  drawSegmentedTrack,
} from '../../warehouse/controls/SegmentedSelector';
import { drawToggleButton } from '../../warehouse/controls/ToggleButton';
import { HitRegionRegistry } from '../../warehouse/interaction/HitTest';
import { drawValueReadout } from '../../warehouse/primitives/Indicators';
import { drawDivider, drawPanel, drawSectionHeader } from '../../warehouse/primitives/Panel';
import {
  RenderCommandBuffer,
  TEXT_ALIGN_LEFT,
} from '../../warehouse/rendering/RenderCommandBuffer';
import {
  WH_AMBER,
  WH_INK_MUTED,
  WH_KNOB_MINI_R,
  WH_KNOB_SECONDARY_R,
  WH_OLIVE,
  WH_ORANGE,
  WH_WARM_GRAY,
} from '../../warehouse/theme/WarehouseTheme';
import {
  CHAR_PANEL_H,
  CHAR_PANEL_W,
  CHAR_PANEL_X,
  CHAR_PANEL_Y,
  HIT_ENUM_OPTION,
  HIT_KNOB,
  HIT_TAB_SELECT,
  HIT_TOGGLE,
} from '../editor/HydraLayout';
import { HydraEditorState } from '../model/HydraEditorState';
import {
  formatHydraParamValue,
  formatReverseDivisionLabel,
  formatWarpModeDetail,
  formatWarpModeLabel,
  getHydraParamDescriptor,
} from '../model/HydraParamCatalog';
import {
  HYDRA_PARAM_AZIMUTH,
  HYDRA_PARAM_DELAY_ACTIVE,
  HYDRA_PARAM_DROPOUT,
  HYDRA_PARAM_FLUTTER_DEPTH,
  HYDRA_PARAM_FLUTTER_RATE,
  HYDRA_PARAM_GUITAR_FOCUS,
  HYDRA_PARAM_HEAD_BUMP,
  HYDRA_PARAM_REVERSE,
  HYDRA_PARAM_REVERSE_DIVISION,
  HYDRA_PARAM_REVERSE_MODE,
  HYDRA_PARAM_REVERSE_SMEAR,
  HYDRA_PARAM_SPRING,
  HYDRA_PARAM_SPRING_DAMPING,
  HYDRA_PARAM_SPRING_DECAY,
  HYDRA_PARAM_SPRING_MIX,
  HYDRA_PARAM_WARP_ACTIVE,
  HYDRA_PARAM_WARP_FEEDBACK,
  HYDRA_PARAM_WARP_GRAIN_MS,
  HYDRA_PARAM_WARP_MODE,
  HYDRA_PARAM_WARP_SPEED,
  HYDRA_PARAM_WARP_STEREO,
  HYDRA_PARAM_WOW_DEPTH,
  HYDRA_PARAM_WOW_RATE,
  HYDRA_TAB_ECHO,
  HYDRA_TAB_REVERSE,
  HYDRA_TAB_SPRING,
  HYDRA_TAB_TAPE,
  HYDRA_TAB_WARP,
} from '../model/HydraParamIds';

function drawMiniKnob(
  cmd: RenderCommandBuffer,
  hits: HitRegionRegistry,
  state: HydraEditorState,
  paramId: number,
  cx: number,
  cy: number,
  radius: number
): void {
  const desc = getHydraParamDescriptor(paramId);
  if (!desc) return;
  const val = state.getParam(paramId);
  const norm = desc.normalize(val);
  const hovered = state.hoverKind === HIT_KNOB && state.hoverTargetId === paramId;
  const dragging = state.dragKind === HIT_KNOB && state.dragParamId === paramId;
  const fine = dragging && state.dragFine !== 0;

  hits.addCircle(HIT_KNOB, paramId, 0, cx, cy, radius + 11);
  drawRotaryKnob(
    cmd,
    cx,
    cy,
    radius,
    norm,
    desc.label,
    formatHydraParamValue(paramId, val),
    false,
    hovered,
    dragging,
    false,
    false,
    -1.0,
    fine
  );
}

function drawParamToggle(
  cmd: RenderCommandBuffer,
  hits: HitRegionRegistry,
  state: HydraEditorState,
  paramId: number,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  accent: number = WH_ORANGE
): void {
  const active = state.getParam(paramId) >= 0.5;
  const hovered = state.hoverKind === HIT_TOGGLE && state.hoverTargetId === paramId;
  const pressed = state.pressKind === HIT_TOGGLE && state.pressTargetId === paramId;
  hits.addRect(HIT_TOGGLE, paramId, 0, x, y, w, h);
  drawToggleButton(cmd, x, y, w, h, label, active, hovered, pressed, accent, 9.5, false, true);
}

function drawEchoTab(
  cmd: RenderCommandBuffer,
  hits: HitRegionRegistry,
  state: HydraEditorState,
  x: number,
  y: number,
  w: number
): void {
  cmd.drawText('ROUTING & INPUT CONDITIONING', x, y + 14, 9.0, WH_INK_MUTED, TEXT_ALIGN_LEFT, 1, 0);

  const halfW = (w - 10) * 0.5;
  drawParamToggle(cmd, hits, state, HYDRA_PARAM_DELAY_ACTIVE, x, y + 26, halfW, 38, 'ECHO RELAY', WH_ORANGE);
  drawParamToggle(cmd, hits, state, HYDRA_PARAM_GUITAR_FOCUS, x + halfW + 10, y + 26, halfW, 38, 'GUITAR FOCUS', WH_AMBER);

  drawDivider(cmd, x, y + 80, x + w, y + 80, false);
  cmd.drawText('HEAD COLORATION & STEREO FIELD', x, y + 100, 9.0, WH_INK_MUTED, TEXT_ALIGN_LEFT, 1, 0);

  const knobY = y + 162;
  drawMiniKnob(cmd, hits, state, HYDRA_PARAM_HEAD_BUMP, x + w * 0.2, knobY, WH_KNOB_SECONDARY_R);
  drawMiniKnob(cmd, hits, state, HYDRA_PARAM_AZIMUTH, x + w * 0.5, knobY, WH_KNOB_SECONDARY_R);
  drawMiniKnob(cmd, hits, state, HYDRA_PARAM_DROPOUT, x + w * 0.8, knobY, WH_KNOB_SECONDARY_R);

  // Clear summary readouts of combined active FX modules
  const revOn = state.getParam(HYDRA_PARAM_REVERSE) >= 0.5;
  const wrpOn = state.getParam(HYDRA_PARAM_WARP_ACTIVE) >= 0.5;
  const spgOn = state.getParam(HYDRA_PARAM_SPRING) >= 0.5;
  drawValueReadout(cmd, x, y + 224, (w - 12) / 3, 28, 'REV', revOn ? 'ON' : 'OFF', revOn);
  drawValueReadout(cmd, x + (w - 12) / 3 + 6, y + 224, (w - 12) / 3, 28, 'WARP', wrpOn ? 'ON' : 'OFF', wrpOn);
  drawValueReadout(cmd, x + ((w - 12) / 3 + 6) * 2, y + 224, (w - 12) / 3, 28, 'SPRING', spgOn ? 'ON' : 'OFF', spgOn);
}

function drawTapeTab(
  cmd: RenderCommandBuffer,
  hits: HitRegionRegistry,
  state: HydraEditorState,
  x: number,
  y: number,
  w: number
): void {
  cmd.drawText('MECHANICAL MODULATION (WOW & FLUTTER)', x, y + 14, 9.0, WH_INK_MUTED, TEXT_ALIGN_LEFT, 1, 0);

  const row1Y = y + 66;
  const step4 = w * 0.25;
  drawMiniKnob(cmd, hits, state, HYDRA_PARAM_WOW_DEPTH, x + step4 * 0.5, row1Y, WH_KNOB_MINI_R);
  drawMiniKnob(cmd, hits, state, HYDRA_PARAM_WOW_RATE, x + step4 * 1.5, row1Y, WH_KNOB_MINI_R);
  drawMiniKnob(cmd, hits, state, HYDRA_PARAM_FLUTTER_DEPTH, x + step4 * 2.5, row1Y, WH_KNOB_MINI_R);
  drawMiniKnob(cmd, hits, state, HYDRA_PARAM_FLUTTER_RATE, x + step4 * 3.5, row1Y, WH_KNOB_MINI_R);

  drawDivider(cmd, x, y + 116, x + w, y + 116, false);
  cmd.drawText('OXIDE DEGRADATION & HEAD GEOMETRY', x, y + 131, 9.0, WH_INK_MUTED, TEXT_ALIGN_LEFT, 1, 0);

  const row2Y = y + 186;
  const step3 = w / 3;
  drawMiniKnob(cmd, hits, state, HYDRA_PARAM_DROPOUT, x + step3 * 0.5, row2Y, WH_KNOB_MINI_R + 2);
  drawMiniKnob(cmd, hits, state, HYDRA_PARAM_HEAD_BUMP, x + step3 * 1.5, row2Y, WH_KNOB_MINI_R + 2);
  drawMiniKnob(cmd, hits, state, HYDRA_PARAM_AZIMUTH, x + step3 * 2.5, row2Y, WH_KNOB_MINI_R + 2);

  const modOn =
    state.getParam(HYDRA_PARAM_WOW_DEPTH) > 0.5 ||
    state.getParam(HYDRA_PARAM_FLUTTER_DEPTH) > 0.5 ||
    state.getParam(HYDRA_PARAM_DROPOUT) > 0.5;
  drawValueReadout(
    cmd,
    x,
    y + 234,
    w,
    24,
    'MECHANICAL CHARACTER',
    modOn ? 'ACTIVE IN TAPE PATH' : 'CLEAN TRANSPORT',
    modOn
  );
}

function drawReverseTab(
  cmd: RenderCommandBuffer,
  hits: HitRegionRegistry,
  state: HydraEditorState,
  x: number,
  y: number,
  w: number
): void {
  const halfW = (w - 10) * 0.5;
  drawParamToggle(cmd, hits, state, HYDRA_PARAM_REVERSE, x, y + 8, halfW, 38, 'REVERSE ENGAGE', WH_ORANGE);
  drawParamToggle(cmd, hits, state, HYDRA_PARAM_REVERSE_SMEAR, x + halfW + 10, y + 8, halfW, 38, 'PITCH SMEAR', WH_AMBER);

  // Reverse Timing Mode selector (0=Rhythmic, 1=Free, 2=Legacy)
  cmd.drawText('TIMING MODE', x, y + 66, 9.0, WH_INK_MUTED, TEXT_ALIGN_LEFT, 1, 0);
  const modeY = y + 74;
  const modeH = 30;
  drawSegmentedTrack(cmd, x, modeY, w, modeH, false);
  const currentMode = Math.round(state.getParam(HYDRA_PARAM_REVERSE_MODE));
  const modeLabels = ['RHYTHMIC (BPM)', 'FREE (DELAY MS)', 'LEGACY (V1)'];
  const modeW = w / 3;
  for (let m = 0; m < 3; m++) {
    const mx = x + m * modeW;
    const hover =
      state.hoverKind === HIT_ENUM_OPTION &&
      state.hoverTargetId === HYDRA_PARAM_REVERSE_MODE &&
      state.hoverAux === m;
    hits.addRect(HIT_ENUM_OPTION, HYDRA_PARAM_REVERSE_MODE, m, mx, modeY, modeW, modeH);
    drawSegmentedOption(cmd, mx, modeY, modeW, modeH, modeLabels[m], currentMode === m, hover, 8.5, false, 0);
  }

  // Reverse Rhythmic Division selector (9 valid DSP enum values 0..8)
  cmd.drawText('RHYTHMIC DIVISION', x, y + 124, 9.0, WH_INK_MUTED, TEXT_ALIGN_LEFT, 1, 0);
  const currentDiv = Math.round(state.getParam(HYDRA_PARAM_REVERSE_DIVISION));
  // Ordered musically for fast studio selection while preserving exact DSP enum values
  const divEnumOrder = [1, 2, 0, 3, 4, 5, 6, 7, 8];
  const cols = 3;
  const cellGap = 6;
  const cellW = (w - cellGap * (cols - 1)) / cols;
  const cellH = 28;
  for (let idx = 0; idx < 9; idx++) {
    const enumVal = divEnumOrder[idx];
    const row = Math.floor(idx / cols);
    const col = idx % cols;
    const cx = x + col * (cellW + cellGap);
    const cy = y + 132 + row * (cellH + cellGap);
    const hover =
      state.hoverKind === HIT_ENUM_OPTION &&
      state.hoverTargetId === HYDRA_PARAM_REVERSE_DIVISION &&
      state.hoverAux === enumVal;
    hits.addRect(HIT_ENUM_OPTION, HYDRA_PARAM_REVERSE_DIVISION, enumVal, cx, cy, cellW, cellH);
    drawSegmentedTrack(cmd, cx, cy, cellW, cellH, false);
    drawSegmentedOption(
      cmd,
      cx,
      cy,
      cellW,
      cellH,
      formatReverseDivisionLabel(enumVal),
      currentDiv === enumVal,
      hover,
      9.0,
      false,
      0
    );
  }

  // Compact hardware status readout (replaces verbose instructional sentence)
  const revOn = state.getParam(HYDRA_PARAM_REVERSE) >= 0.5;
  const warpOn = state.getParam(HYDRA_PARAM_WARP_ACTIVE) >= 0.5;
  if (state.reverseClamped !== 0) {
    drawValueReadout(
      cmd,
      x,
      y + 232,
      w,
      24,
      'BUFFER CLAMPED',
      String(Math.round(state.reverseEffectiveMs)) + ' / ' + String(Math.round(state.reverseRequestedMs)) + ' ms',
      true
    );
  } else {
    drawValueReadout(
      cmd,
      x,
      y + 232,
      w,
      24,
      'REVERSE ENGINE',
      warpOn ? 'WARP OVERRIDE ACTIVE' : revOn ? 'ACTIVE' : 'STANDBY',
      revOn || warpOn
    );
  }
}

function drawWarpTab(
  cmd: RenderCommandBuffer,
  hits: HitRegionRegistry,
  state: HydraEditorState,
  x: number,
  y: number,
  w: number
): void {
  drawParamToggle(cmd, hits, state, HYDRA_PARAM_WARP_ACTIVE, x, y + 8, w, 36, 'ENGAGE ACCIDENTAL WARP', WH_ORANGE);

  // Warp Mode selector (0..3)
  cmd.drawText('INTERPOLATION & TAP TOPOLOGY', x, y + 60, 9.0, WH_INK_MUTED, TEXT_ALIGN_LEFT, 1, 0);
  const modeY = y + 68;
  const modeH = 30;
  drawSegmentedTrack(cmd, x, modeY, w, modeH, false);
  const currentMode = Math.round(state.getParam(HYDRA_PARAM_WARP_MODE));
  const segW = w * 0.25;
  for (let m = 0; m < 4; m++) {
    const mx = x + m * segW;
    const hover =
      state.hoverKind === HIT_ENUM_OPTION &&
      state.hoverTargetId === HYDRA_PARAM_WARP_MODE &&
      state.hoverAux === m;
    hits.addRect(HIT_ENUM_OPTION, HYDRA_PARAM_WARP_MODE, m, mx, modeY, segW, modeH);
    drawSegmentedOption(cmd, mx, modeY, segW, modeH, formatWarpModeLabel(m), currentMode === m, hover, 8.0, false, 0);
  }

  // 4 Warp continuous rotary knobs
  const knobY = y + 162;
  const step4 = w * 0.25;
  drawMiniKnob(cmd, hits, state, HYDRA_PARAM_WARP_SPEED, x + step4 * 0.5, knobY, WH_KNOB_SECONDARY_R);
  drawMiniKnob(cmd, hits, state, HYDRA_PARAM_WARP_GRAIN_MS, x + step4 * 1.5, knobY, WH_KNOB_SECONDARY_R);
  drawMiniKnob(cmd, hits, state, HYDRA_PARAM_WARP_STEREO, x + step4 * 2.5, knobY, WH_KNOB_SECONDARY_R);
  drawMiniKnob(cmd, hits, state, HYDRA_PARAM_WARP_FEEDBACK, x + step4 * 3.5, knobY, WH_KNOB_SECONDARY_R);

  // Explicit DSP topology & interpolation readout
  const warpOn = state.getParam(HYDRA_PARAM_WARP_ACTIVE) >= 0.5;
  drawValueReadout(
    cmd,
    x,
    y + 224,
    w,
    26,
    'MODE ' + String(currentMode),
    formatWarpModeDetail(currentMode),
    warpOn
  );
}

function drawSpringTab(
  cmd: RenderCommandBuffer,
  hits: HitRegionRegistry,
  state: HydraEditorState,
  x: number,
  y: number,
  w: number
): void {
  drawParamToggle(cmd, hits, state, HYDRA_PARAM_SPRING, x, y + 8, w, 38, 'SPRING REVERB TANK', WH_ORANGE);

  cmd.drawText('TANK CONVOLUTION PARAMETERS', x, y + 70, 9.0, WH_INK_MUTED, TEXT_ALIGN_LEFT, 1, 0);

  const knobY = y + 148;
  const step3 = w / 3;
  drawMiniKnob(cmd, hits, state, HYDRA_PARAM_SPRING_DECAY, x + step3 * 0.5, knobY, WH_KNOB_SECONDARY_R + 3);
  drawMiniKnob(cmd, hits, state, HYDRA_PARAM_SPRING_DAMPING, x + step3 * 1.5, knobY, WH_KNOB_SECONDARY_R + 3);
  drawMiniKnob(cmd, hits, state, HYDRA_PARAM_SPRING_MIX, x + step3 * 2.5, knobY, WH_KNOB_SECONDARY_R + 3);

  const spgOn = state.getParam(HYDRA_PARAM_SPRING) >= 0.5;
  drawValueReadout(
    cmd,
    x,
    y + 220,
    w,
    28,
    'POST-TAPE SPRING TANK',
    spgOn ? 'ACTIVE IN SIGNAL PATH' : 'BYPASSED',
    spgOn
  );
}

export function drawHydraCharacterPanel(
  cmd: RenderCommandBuffer,
  hits: HitRegionRegistry,
  state: HydraEditorState
): void {
  const x = CHAR_PANEL_X;
  const y = CHAR_PANEL_Y;
  const w = CHAR_PANEL_W;
  const h = CHAR_PANEL_H;

  drawPanel(cmd, x, y, w, h, true);

  const pad = 18;
  const innerX = x + pad;
  const innerW = w - pad * 2;

  drawSectionHeader(cmd, innerX, y + 24, innerW, 'MODE & CHARACTER', 'COMBINABLE DSP BAYS', true);

  // 5-tab Segmented Selector with live per-module active indicator LEDs
  const tabY = y + 40;
  const tabH = 32;
  drawSegmentedTrack(cmd, innerX, tabY, innerW, tabH, false);

  const tabNames = ['ECHO', 'TAPE', 'REVERSE', 'WARP', 'SPRING'];
  const tabLeds = [
    state.getParam(HYDRA_PARAM_DELAY_ACTIVE) >= 0.5 ? WH_ORANGE : 0,
    state.getParam(HYDRA_PARAM_WOW_DEPTH) > 0.5 || state.getParam(HYDRA_PARAM_FLUTTER_DEPTH) > 0.5 ? WH_OLIVE : 0,
    state.getParam(HYDRA_PARAM_REVERSE) >= 0.5 ? WH_ORANGE : 0,
    state.getParam(HYDRA_PARAM_WARP_ACTIVE) >= 0.5 ? WH_ORANGE : 0,
    state.getParam(HYDRA_PARAM_SPRING) >= 0.5 ? WH_AMBER : 0,
  ];
  const tabW = innerW / 5;
  for (let t = 0; t < 5; t++) {
    const tx = innerX + t * tabW;
    const hover = state.hoverKind === HIT_TAB_SELECT && state.hoverAux === t;
    hits.addRect(HIT_TAB_SELECT, 0, t, tx, tabY, tabW, tabH);
    drawSegmentedOption(
      cmd,
      tx,
      tabY,
      tabW,
      tabH,
      tabNames[t],
      state.activeTab === t,
      hover,
      8.5,
      false,
      tabLeds[t]
    );
  }

  const bodyY = tabY + tabH + 14;
  if (state.activeTab === HYDRA_TAB_ECHO) {
    drawEchoTab(cmd, hits, state, innerX, bodyY, innerW);
  } else if (state.activeTab === HYDRA_TAB_TAPE) {
    drawTapeTab(cmd, hits, state, innerX, bodyY, innerW);
  } else if (state.activeTab === HYDRA_TAB_REVERSE) {
    drawReverseTab(cmd, hits, state, innerX, bodyY, innerW);
  } else if (state.activeTab === HYDRA_TAB_WARP) {
    drawWarpTab(cmd, hits, state, innerX, bodyY, innerW);
  } else if (state.activeTab === HYDRA_TAB_SPRING) {
    drawSpringTab(cmd, hits, state, innerX, bodyY, innerW);
  }
}
