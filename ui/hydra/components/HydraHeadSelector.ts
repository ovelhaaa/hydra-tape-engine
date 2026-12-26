/**
 * HYDRA — Playback Head Selector & Tempo Console (M1.2.1)
 *
 * Right upper bay (`394x266`) housing:
 *  - Three tactile latching playback head switches (HEAD 1, HEAD 2, HEAD 3)
 *    synchronized with `activeHeads` (1..7) and clickable transport heads.
 *  - MUSICAL GRID SYNC latching switch.
 *  - Recessed dark BPM instrument display with host-synced beat jewel lens
 *    + momentary orange TAP TEMPO performance trigger.
 *  - Tactile PING-PONG and FREEZE performance switches.
 */

import { drawPushButton, drawToggleButton } from '../../warehouse/controls/ToggleButton';
import { formatFixedNumber } from '../../warehouse/core/ParameterModel';
import { HitRegionRegistry } from '../../warehouse/interaction/HitTest';
import { drawLEDIndicator, drawNumericDisplay } from '../../warehouse/primitives/Indicators';
import { drawDivider, drawPanel, drawSectionHeader } from '../../warehouse/primitives/Panel';
import {
  RenderCommandBuffer,
  TEXT_ALIGN_LEFT,
  TEXT_ALIGN_RIGHT,
} from '../../warehouse/rendering/RenderCommandBuffer';
import {
  WH_AMBER,
  WH_AMBER_DIM,
  WH_INK_MUTED,
  WH_OLIVE,
  WH_ORANGE,
  WH_ORANGE_LIT,
} from '../../warehouse/theme/WarehouseTheme';
import {
  HEAD_CONSOLE_H,
  HEAD_CONSOLE_W,
  HEAD_CONSOLE_X,
  HEAD_CONSOLE_Y,
  HIT_HEAD_BIT,
  HIT_KNOB_VALUE,
  HIT_LOCK_TEMPO,
  HIT_TAP_BUTTON,
  HIT_TOGGLE,
} from '../editor/HydraLayout';
import { HydraEditorState } from '../model/HydraEditorState';
import { drawCompactLockBadge } from './HydraWorkflowOverlays';
import { formatHeadMaskLabel, isHeadActive } from '../model/HydraParamCatalog';
import {
  HYDRA_HEAD_BIT_1,
  HYDRA_HEAD_BIT_2,
  HYDRA_HEAD_BIT_3,
  HYDRA_PARAM_ACTIVE_HEADS,
  HYDRA_PARAM_BPM,
  HYDRA_PARAM_FREEZE,
  HYDRA_PARAM_HEADS_MUSICAL,
  HYDRA_PARAM_PING_PONG,
} from '../model/HydraParamIds';

export function drawHydraHeadConsole(
  cmd: RenderCommandBuffer,
  hits: HitRegionRegistry,
  state: HydraEditorState
): void {
  const x = HEAD_CONSOLE_X;
  const y = HEAD_CONSOLE_Y;
  const w = HEAD_CONSOLE_W;
  const h = HEAD_CONSOLE_H;

  drawPanel(cmd, x, y, w, h, true);

  const pad = 16;
  const innerX = x + pad;
  const innerW = w - pad * 2;
  const mask = state.getParam(HYDRA_PARAM_ACTIVE_HEADS);

  // Section 1: PLAYBACK HEADS
  drawSectionHeader(
    cmd,
    innerX,
    y + 24,
    innerW,
    'PLAYBACK HEADS',
    formatHeadMaskLabel(mask),
    true
  );

  // 3 Playback Head Switches (Cream when inactive, Graphite Latching when engaged)
  const headY = y + 40;
  const headH = 38;
  const gap = 8;
  const headW = (innerW - gap * 2) / 3;

  const headBits = [HYDRA_HEAD_BIT_1, HYDRA_HEAD_BIT_2, HYDRA_HEAD_BIT_3];
  const headNames = ['HEAD 1', 'HEAD 2', 'HEAD 3'];
  for (let i = 0; i < 3; i++) {
    const bx = innerX + i * (headW + gap);
    const bit = headBits[i];
    const active = isHeadActive(mask, bit);
    const hovered = state.hoverKind === HIT_HEAD_BIT && state.hoverAux === bit;
    const pressed = state.pressKind === HIT_HEAD_BIT && state.pressAux === bit;
    hits.addRect(HIT_HEAD_BIT, HYDRA_PARAM_ACTIVE_HEADS, bit, bx, headY, headW, headH);
    drawToggleButton(
      cmd,
      bx,
      headY,
      headW,
      headH,
      headNames[i],
      active,
      hovered,
      pressed,
      WH_ORANGE,
      9.2,
      false,
      true
    );
  }

  // Musical Grid Sync latching switch (concise fixed hardware legend)
  const syncY = headY + headH + 8;
  const syncH = 30;
  const syncActive = state.getParam(HYDRA_PARAM_HEADS_MUSICAL) >= 0.5;
  const syncHover = state.hoverKind === HIT_TOGGLE && state.hoverTargetId === HYDRA_PARAM_HEADS_MUSICAL;
  const syncPress = state.pressKind === HIT_TOGGLE && state.pressTargetId === HYDRA_PARAM_HEADS_MUSICAL;
  hits.addRect(HIT_TOGGLE, HYDRA_PARAM_HEADS_MUSICAL, 0, innerX, syncY, innerW, syncH);
  drawToggleButton(
    cmd,
    innerX,
    syncY,
    innerW,
    syncH,
    'MUSICAL GRID SYNC',
    syncActive,
    syncHover,
    syncPress,
    WH_AMBER,
    8.8,
    false,
    true
  );

  drawDivider(cmd, innerX, y + 132, innerX + innerW, y + 132, false);

  // Section 2: TEMPO & LIVE PERFORMANCE
  const bpmVal = state.transportBpm > 0 ? state.transportBpm : state.getParam(HYDRA_PARAM_BPM);
  const tapFlashing = state.hostTimeMs < state.tapFlashUntilMs;

  cmd.drawText('TEMPO', innerX, y + 150, 9.2, WH_INK_MUTED, TEXT_ALIGN_LEFT, 1, 0);
  drawCompactLockBadge(
    cmd,
    hits,
    state,
    HIT_LOCK_TEMPO,
    innerX + 48,
    y + 139,
    44,
    15,
    state.tempoLock !== 0,
    'LOCK'
  );
  if (state.tapStatus === 2) {
    cmd.drawText('TAP LOCKED', innerX + innerW, y + 150, 8.2, WH_OLIVE, TEXT_ALIGN_RIGHT, 1, 1);
  } else if (state.tapStatus === 1) {
    cmd.drawText('ACQUIRING', innerX + innerW, y + 150, 8.2, WH_INK_MUTED, TEXT_ALIGN_RIGHT, 1, 1);
  }

  const tempoRowY = y + 158;
  const tempoRowH = 44;
  const dispW = 216;
  const tapBtnX = innerX + dispW + 10;
  const tapBtnW = innerW - dispW - 10;

  const bpmCenterPacked =
    ((Math.round(innerX + dispW * 0.5) & 0xfff) << 12) | (Math.round(tempoRowY + tempoRowH * 0.5) & 0xfff);
  hits.addRect(HIT_KNOB_VALUE, HYDRA_PARAM_BPM, bpmCenterPacked, innerX, tempoRowY, dispW, tempoRowH);

  drawNumericDisplay(
    cmd,
    innerX,
    tempoRowY,
    dispW,
    tempoRowH,
    formatFixedNumber(bpmVal, 1),
    state.tapStatus === 2 ? 'BPM  |  TAP LOCK' : state.tapStatus === 1 ? 'BPM  |  ACQUIRING' : 'BPM  |  INTERNAL',
    tapFlashing ? WH_ORANGE_LIT : WH_AMBER,
    tapFlashing || state.tapStatus === 2,
    20
  );
  // Beat jewel indicator strictly synced to real host transport telemetry
  const beatLit =
    tapFlashing ||
    (state.transportPlaying !== 0 && state.transportBeatPhase >= 0 && state.transportBeatPhase < 0.22);
  drawLEDIndicator(cmd, innerX + 14, tempoRowY + 14, 2.3, beatLit, WH_AMBER, WH_AMBER_DIM, true);

  // Orange Performance Button: TAP TEMPO
  const tapHover = state.hoverKind === HIT_TAP_BUTTON;
  const tapPress = state.pressKind === HIT_TAP_BUTTON || tapFlashing;
  hits.addRect(HIT_TAP_BUTTON, 0, 0, tapBtnX, tempoRowY, tapBtnW, tempoRowH);
  drawPushButton(
    cmd,
    tapBtnX,
    tempoRowY,
    tapBtnW,
    tempoRowH,
    'TAP TEMPO',
    tapHover,
    tapPress,
    true,
    9.8
  );

  // Bottom Row: PING-PONG & FREEZE latching switches
  const perfSwitchY = tempoRowY + tempoRowH + 10;
  const perfSwitchH = 38;
  const halfW = (innerW - 10) * 0.5;

  const ppActive = state.getParam(HYDRA_PARAM_PING_PONG) >= 0.5;
  const ppHover = state.hoverKind === HIT_TOGGLE && state.hoverTargetId === HYDRA_PARAM_PING_PONG;
  const ppPress = state.pressKind === HIT_TOGGLE && state.pressTargetId === HYDRA_PARAM_PING_PONG;
  hits.addRect(HIT_TOGGLE, HYDRA_PARAM_PING_PONG, 0, innerX, perfSwitchY, halfW, perfSwitchH);
  drawToggleButton(
    cmd,
    innerX,
    perfSwitchY,
    halfW,
    perfSwitchH,
    'PING-PONG',
    ppActive,
    ppHover,
    ppPress,
    WH_ORANGE,
    9.2,
    false,
    true
  );

  const frzX = innerX + halfW + 10;
  const frzActive = state.getParam(HYDRA_PARAM_FREEZE) >= 0.5;
  const frzHover = state.hoverKind === HIT_TOGGLE && state.hoverTargetId === HYDRA_PARAM_FREEZE;
  const frzPress = state.pressKind === HIT_TOGGLE && state.pressTargetId === HYDRA_PARAM_FREEZE;
  hits.addRect(HIT_TOGGLE, HYDRA_PARAM_FREEZE, 0, frzX, perfSwitchY, halfW, perfSwitchH);
  drawToggleButton(
    cmd,
    frzX,
    perfSwitchY,
    halfW,
    perfSwitchH,
    'FREEZE',
    frzActive,
    frzHover,
    frzPress,
    WH_AMBER,
    9.2,
    false,
    true
  );
}
