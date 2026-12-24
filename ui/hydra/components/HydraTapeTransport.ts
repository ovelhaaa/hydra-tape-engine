/**
 * HYDRA — Recessed Mechanical Tape Transport Visualization (M1)
 *
 * Visual centerpiece of HYDRA: exposed dual-reel magnetic tape echo assembly
 * constructed exclusively from portable RenderCommandBuffer vector primitives.
 *
 * Features:
 *  - Two rotating NAB-hub magnetic tape reels with flange depth, oxide pack,
 *    3-spoke hubs, spindle caps, and industrial orange timing index markings.
 *  - Continuous magnetic ferric-oxide tape path around tension rollers, guide
 *    posts, record head, 3 interactive playback heads, and capstan/pinch roller.
 *  - Three directly clickable playback heads (H1, H2, H3) reflecting real
 *    `activeHeads` bitmask (1..7) and `headsMusical` spacing ratios.
 *  - Direction & transport mode indicators derived from real `reverse`,
 *    `freeze`, `warpActive`, `delayActive`, and `bypassed` states.
 *  - Inline `ANIM` pause/run toggle to halt reel animation without touching DSP.
 *
 * Note on visual animation: Reel rotation speed and tape motion dashes are an
 * artistic mechanical representation driven by `tapeSpeed`, `freeze`, `reverse`,
 * and `delayActive` parameters — not real-time DSP audio metering.
 */

import { HitRegionRegistry } from '../../warehouse/interaction/HitTest';
import { drawLEDIndicator } from '../../warehouse/primitives/Indicators';
import { drawRecessedBay } from '../../warehouse/primitives/Panel';
import {
  RenderCommandBuffer,
  TEXT_ALIGN_CENTER,
  TEXT_ALIGN_LEFT,
  TEXT_ALIGN_RIGHT,
} from '../../warehouse/rendering/RenderCommandBuffer';
import {
  WH_AMBER,
  WH_AMBER_DIM,
  WH_CHARCOAL,
  WH_CHARCOAL_DEEP,
  WH_DARK_BORDER,
  WH_GRAPHITE,
  WH_GRAPHITE_LIGHT,
  WH_INK_LIGHT,
  WH_INK_LIGHT_MUTED,
  WH_OLIVE,
  WH_OLIVE_DARK,
  WH_ORANGE,
  WH_ORANGE_LIT,
  WH_ORANGE_TINT,
  WH_RADIUS_CONTROL,
  WH_REEL_METAL,
  WH_REEL_RIM,
  WH_STEEL,
  WH_STEEL_DARK,
  WH_TAPE_EDGE,
  WH_TAPE_OXIDE,
  WH_WARM_GRAY,
} from '../../warehouse/theme/WarehouseTheme';
import {
  HIT_ANIM_TOGGLE,
  HIT_HEAD_BIT,
  LEFT_REEL_CX,
  LEFT_REEL_CY,
  PLAYHEAD_1_X,
  PLAYHEAD_2_X,
  PLAYHEAD_3_X,
  PLAYHEAD_HIT_H,
  PLAYHEAD_HIT_W,
  PLAYHEAD_Y,
  REEL_OUTER_R,
  RIGHT_REEL_CX,
  RIGHT_REEL_CY,
  TRANSPORT_H,
  TRANSPORT_W,
  TRANSPORT_X,
  TRANSPORT_Y,
} from '../editor/HydraLayout';
import { HydraEditorState } from '../model/HydraEditorState';
import { isHeadActive } from '../model/HydraParamCatalog';
import {
  HYDRA_HEAD_BIT_1,
  HYDRA_HEAD_BIT_2,
  HYDRA_HEAD_BIT_3,
  HYDRA_PARAM_ACTIVE_HEADS,
  HYDRA_PARAM_DELAY_ACTIVE,
  HYDRA_PARAM_FREEZE,
  HYDRA_PARAM_HEADS_MUSICAL,
  HYDRA_PARAM_REVERSE,
  HYDRA_PARAM_TAPE_SPEED,
  HYDRA_PARAM_WARP_ACTIVE,
} from '../model/HydraParamIds';

function drawTapeReel(
  cmd: RenderCommandBuffer,
  cx: number,
  cy: number,
  outerR: number,
  tapePackR: number,
  angleRad: number
): void {
  // Subtle recessed reel well shadow
  cmd.fillCircle(cx, cy + 3, outerR + 3, WH_CHARCOAL_DEEP);

  // Anodized dark aluminum outer flange
  cmd.fillCircle(cx, cy, outerR, WH_REEL_METAL);
  cmd.strokeCircle(cx, cy, outerR, 1.4, WH_REEL_RIM);

  // Wound ferric oxide magnetic tape pack beneath flange
  cmd.fillCircle(cx, cy, tapePackR, WH_TAPE_OXIDE);
  cmd.strokeCircle(cx, cy, tapePackR, 1.0, WH_TAPE_EDGE);
  cmd.strokeCircle(cx, cy, tapePackR - 7, 0.8, WH_CHARCOAL_DEEP);

  // Outer flange rim ring
  cmd.strokeCircle(cx, cy, outerR - 4, 1.0, WH_DARK_BORDER);

  // 3 rotating NAB radial flange cutouts (drawn as trapezoidal dark spokes)
  const hubR = 23;
  const innerCutR = hubR + 5;
  const outerCutR = outerR - 10;
  for (let i = 0; i < 3; i++) {
    const aCenter = angleRad + (i * Math.PI * 2.0) / 3.0;
    const halfSpan = 0.28;
    const a0 = aCenter - halfSpan;
    const a1 = aCenter + halfSpan;
    const pStart = cmd.beginPoly();
    cmd.pushPolyPoint(cx + Math.cos(a0) * innerCutR, cy + Math.sin(a0) * innerCutR);
    cmd.pushPolyPoint(cx + Math.cos(a0) * outerCutR, cy + Math.sin(a0) * outerCutR);
    cmd.pushPolyPoint(cx + Math.cos(a1) * outerCutR, cy + Math.sin(a1) * outerCutR);
    cmd.pushPolyPoint(cx + Math.cos(a1) * innerCutR, cy + Math.sin(a1) * innerCutR);
    cmd.fillPolygonRange(pStart, 4, WH_CHARCOAL);

    // Spoke structural rib line
    const ribA = aCenter + Math.PI / 3.0;
    cmd.drawLine(
      cx + Math.cos(ribA) * hubR,
      cy + Math.sin(ribA) * hubR,
      cx + Math.cos(ribA) * (outerR - 6),
      cy + Math.sin(ribA) * (outerR - 6),
      1.2,
      WH_DARK_BORDER
    );
  }

  // Industrial orange radial timing index stripe (unmistakable motion indicator)
  const idxCos = Math.cos(angleRad);
  const idxSin = Math.sin(angleRad);
  cmd.drawLine(
    cx + idxCos * (hubR + 3),
    cy + idxSin * (hubR + 3),
    cx + idxCos * (outerR - 5),
    cy + idxSin * (outerR - 5),
    2.6,
    WH_ORANGE
  );

  // Central machined NAB hub & lock trident
  cmd.fillCircle(cx, cy, hubR, WH_GRAPHITE);
  cmd.strokeCircle(cx, cy, hubR, 1.3, WH_STEEL_DARK);
  cmd.fillCircle(cx, cy, 10, WH_STEEL_DARK);
  cmd.strokeCircle(cx, cy, 10, 1.0, WH_STEEL);
  cmd.fillCircle(cx, cy, 4.0, WH_CHARCOAL_DEEP);

  // 3 hub fastener bolts rotating with the hub
  for (let b = 0; b < 3; b++) {
    const ba = angleRad + 0.52 + (b * Math.PI * 2.0) / 3.0;
    cmd.fillCircle(cx + Math.cos(ba) * 15.5, cy + Math.sin(ba) * 15.5, 2.0, WH_STEEL);
  }
}

function drawGuideRoller(
  cmd: RenderCommandBuffer,
  cx: number,
  cy: number,
  r: number,
  pinchRubber: boolean = false
): void {
  cmd.fillCircle(cx, cy + 1.5, r + 1.5, WH_CHARCOAL_DEEP);
  cmd.fillCircle(cx, cy, r, pinchRubber ? WH_GRAPHITE : WH_STEEL);
  cmd.strokeCircle(cx, cy, r, 1.2, pinchRubber ? WH_DARK_BORDER : WH_INK_LIGHT_MUTED);
  cmd.fillCircle(cx, cy, r * 0.42, pinchRubber ? WH_STEEL : WH_STEEL_DARK);
  cmd.fillCircle(cx, cy, 1.8, WH_CHARCOAL);
}

function drawPlaybackHead(
  cmd: RenderCommandBuffer,
  hits: HitRegionRegistry,
  cx: number,
  cy: number,
  headNumber: number,
  headBit: number,
  active: boolean,
  hovered: boolean,
  ratioText: string
): void {
  const bx = cx - PLAYHEAD_HIT_W * 0.5;
  const by = cy - 22;
  const bw = PLAYHEAD_HIT_W;
  const bh = PLAYHEAD_HIT_H;

  hits.addRect(HIT_HEAD_BIT, HYDRA_PARAM_ACTIVE_HEADS, headBit, bx, by, bw, bh);

  // Recessed interactive head mount housing
  cmd.fillRoundedRect(
    bx,
    by,
    bw,
    bh,
    WH_RADIUS_CONTROL,
    active ? WH_GRAPHITE : WH_CHARCOAL
  );
  cmd.strokeRoundedRect(
    bx,
    by,
    bw,
    bh,
    WH_RADIUS_CONTROL,
    hovered ? 1.5 : active ? 1.3 : 1.0,
    hovered ? WH_ORANGE_LIT : active ? WH_ORANGE : WH_DARK_BORDER
  );

  // Active top glow trim strip
  if (active) {
    cmd.fillRect(bx + 2, by + 1, bw - 4, 2.5, WH_ORANGE);
  }

  // Machined mu-metal head shield body touching the tape path
  const shieldW = 24;
  const shieldH = 16;
  cmd.fillRoundedRect(
    cx - shieldW * 0.5,
    by + 6,
    shieldW,
    shieldH,
    2,
    active ? WH_STEEL : WH_STEEL_DARK
  );
  // Magnetic head gap vertical hairline
  cmd.drawLine(cx, by + 6, cx, by + 22, 1.2, WH_CHARCOAL_DEEP);

  // Pilot activity LED
  drawLEDIndicator(
    cmd,
    cx + 16,
    by + 12,
    2.6,
    active,
    WH_ORANGE_LIT,
    WH_AMBER_DIM
  );

  // Head number + timing ratio silkscreen
  cmd.drawText(
    'H' + String(headNumber),
    cx - 5,
    by + 36,
    9.5,
    active ? WH_INK_LIGHT : WH_INK_LIGHT_MUTED,
    TEXT_ALIGN_CENTER,
    1,
    1
  );
  cmd.drawText(
    ratioText,
    cx,
    by + 48,
    7.5,
    active ? WH_AMBER : WH_WARM_GRAY,
    TEXT_ALIGN_CENTER,
    0,
    1
  );
}

export function drawHydraTapeTransport(
  cmd: RenderCommandBuffer,
  hits: HitRegionRegistry,
  state: HydraEditorState
): void {
  const x = TRANSPORT_X;
  const y = TRANSPORT_Y;
  const w = TRANSPORT_W;
  const h = TRANSPORT_H;

  // Deep charcoal recessed mechanical chamber
  drawRecessedBay(cmd, x, y, w, h, WH_DARK_BORDER);

  // Subtle internal machined aluminum mounting pins (4 corners, restrained)
  const pinOff = 11;
  cmd.fillCircle(x + pinOff, y + pinOff, 2.4, WH_DARK_BORDER);
  cmd.fillCircle(x + w - pinOff, y + pinOff, 2.4, WH_DARK_BORDER);
  cmd.fillCircle(x + pinOff, y + h - pinOff, 2.4, WH_DARK_BORDER);
  cmd.fillCircle(x + w - pinOff, y + h - pinOff, 2.4, WH_DARK_BORDER);

  // Top mechanical telemetry strip inside well
  cmd.drawText(
    'TAPE TRANSPORT',
    x + 24,
    y + 22,
    9.5,
    WH_INK_LIGHT_MUTED,
    TEXT_ALIGN_LEFT,
    1,
    1
  );
  cmd.drawText(
    'CLICK HEADS H1-H3 TO ENGAGE',
    x + 136,
    y + 22,
    8.0,
    WH_WARM_GRAY,
    TEXT_ALIGN_LEFT,
    0,
    1
  );

  // Inline Animation Pause/Run toggle button (top-right inside transport bezel)
  const animBtnW = 74;
  const animBtnH = 19;
  const animBtnX = x + w - animBtnW - 22;
  const animBtnY = y + 9;
  hits.addRect(HIT_ANIM_TOGGLE, 0, 0, animBtnX, animBtnY, animBtnW, animBtnH);
  const hoverAnim = state.hoverKind === HIT_ANIM_TOGGLE;
  const animPaused = state.animationPaused !== 0;
  cmd.fillRoundedRect(
    animBtnX,
    animBtnY,
    animBtnW,
    animBtnH,
    WH_RADIUS_CONTROL,
    animPaused ? WH_CHARCOAL_DEEP : WH_GRAPHITE
  );
  cmd.strokeRoundedRect(
    animBtnX,
    animBtnY,
    animBtnW,
    animBtnH,
    WH_RADIUS_CONTROL,
    1.0,
    hoverAnim ? WH_ORANGE : WH_DARK_BORDER
  );
  cmd.drawText(
    animPaused ? 'REELS: OFF' : 'REELS: ON',
    animBtnX + animBtnW * 0.5,
    animBtnY + 13,
    7.5,
    animPaused ? WH_WARM_GRAY : WH_AMBER,
    TEXT_ALIGN_CENTER,
    1,
    1
  );

  // Subtle horizontal structural deck rail behind reels
  cmd.drawLine(x + 24, y + 34, x + w - 24, y + 34, 1.0, WH_DARK_BORDER);

  // Center Transport Direction & Mode Indicator Bay (between the two reels)
  const isDelayOn = state.getParam(HYDRA_PARAM_DELAY_ACTIVE) >= 0.5;
  const isReverse = state.getParam(HYDRA_PARAM_REVERSE) >= 0.5;
  const isFreeze = state.getParam(HYDRA_PARAM_FREEZE) >= 0.5;
  const isWarp = state.getParam(HYDRA_PARAM_WARP_ACTIVE) >= 0.5;
  const isBypassed = state.bypassed !== 0;
  const isDisconnected = state.hostRoutingState === 2;
  const isStandby = state.hostRoutingState === 1;
  const speedVal = Math.round(state.getParam(HYDRA_PARAM_TAPE_SPEED));

  const statusX = 312;
  const statusY = 128;
  const statusW = 168;
  const statusH = 68;
  cmd.fillRoundedRect(statusX, statusY, statusW, statusH, WH_RADIUS_CONTROL, WH_CHARCOAL_DEEP);
  cmd.strokeRoundedRect(
    statusX,
    statusY,
    statusW,
    statusH,
    WH_RADIUS_CONTROL,
    1.0,
    isDisconnected || isFreeze ? WH_AMBER : isWarp || isReverse ? WH_ORANGE : WH_DARK_BORDER
  );

  let modeText = 'FWD ECHO';
  let modeCol = isDelayOn ? WH_INK_LIGHT : WH_WARM_GRAY;
  if (isDisconnected) {
    modeText = 'DSP DISCONNECTED';
    modeCol = WH_AMBER;
  } else if (isBypassed) {
    modeText = 'BYPASSED';
    modeCol = WH_WARM_GRAY;
  } else if (isFreeze) {
    modeText = 'TAPE FREEZE';
    modeCol = WH_AMBER;
  } else if (isWarp) {
    modeText = 'WARP ENGINE';
    modeCol = WH_ORANGE_LIT;
  } else if (isReverse) {
    modeText = 'REVERSE RUN';
    modeCol = WH_ORANGE;
  } else if (!isDelayOn) {
    modeText = 'TAPE ONLY';
    modeCol = WH_OLIVE;
  }

  cmd.drawText(
    modeText,
    statusX + statusW * 0.5,
    statusY + 24,
    isDisconnected ? 9.5 : 11.0,
    modeCol,
    TEXT_ALIGN_CENTER,
    1,
    1
  );

  // Direction chevron graphic
  const arrowY = statusY + 41;
  const arrowCx = statusX + statusW * 0.5;
  if (!isDisconnected && !isBypassed && !isFreeze) {
    const dir = isReverse ? -1 : 1;
    cmd.drawLine(arrowCx - 28, arrowY, arrowCx + 28, arrowY, 1.5, WH_ORANGE);
    const tipX = arrowCx + dir * 28;
    const pTri = cmd.beginPoly();
    cmd.pushPolyPoint(tipX, arrowY);
    cmd.pushPolyPoint(tipX - dir * 8, arrowY - 4);
    cmd.pushPolyPoint(tipX - dir * 8, arrowY + 4);
    cmd.fillPolygonRange(pTri, 3, WH_ORANGE);
  } else {
    // Pause / Hold bars
    cmd.fillRect(arrowCx - 7, arrowY - 4, 4, 8, isFreeze || isDisconnected ? WH_AMBER : WH_WARM_GRAY);
    cmd.fillRect(arrowCx + 3, arrowY - 4, 4, 8, isFreeze || isDisconnected ? WH_AMBER : WH_WARM_GRAY);
  }

  // Honest virtual tape speed readout (DSP models tapeSpeed 0..100%, not physical IPS)
  cmd.drawText(
    'TAPE SPEED ' + String(speedVal) + '%',
    statusX + statusW * 0.5,
    statusY + 59,
    7.5,
    WH_INK_LIGHT_MUTED,
    TEXT_ALIGN_CENTER,
    0,
    1
  );

  // Draw Left & Right Tape Reels
  drawTapeReel(cmd, LEFT_REEL_CX, LEFT_REEL_CY, REEL_OUTER_R, 58, state.leftReelAngleRad);
  drawTapeReel(cmd, RIGHT_REEL_CX, RIGHT_REEL_CY, REEL_OUTER_R, 52, state.rightReelAngleRad);

  // Continuous Magnetic Tape Path (vector polyline connecting reels -> rollers -> heads -> capstan -> reel)
  const tapeY = 266;
  const pathStart = cmd.beginPoly();
  cmd.pushPolyPoint(LEFT_REEL_CX + 56, LEFT_REEL_CY + 14);
  cmd.pushPolyPoint(246, 250);
  cmd.pushPolyPoint(278, tapeY);
  cmd.pushPolyPoint(516, tapeY);
  cmd.pushPolyPoint(548, 248);
  cmd.pushPolyPoint(RIGHT_REEL_CX - 50, RIGHT_REEL_CY + 14);
  // Wide ferric oxide tape body
  cmd.strokePolylineRange(pathStart, 6, 4.4, WH_TAPE_OXIDE);
  // Crisp warm specular tape edge
  cmd.strokePolylineRange(pathStart, 6, 1.2, WH_TAPE_EDGE);

  // Subtle animated tape-travel markers along straight headblock run (artistic motion cue)
  if (!isDisconnected && !isBypassed && !isFreeze) {
    const dashStep = 24;
    const spanStart = 284;
    const spanEnd = 510;
    const off = state.tapeDashOffset % dashStep;
    for (let dx = spanStart + off; dx < spanEnd - 6; dx += dashStep) {
      cmd.drawLine(dx, tapeY, dx + 7, tapeY, 1.3, WH_ORANGE_TINT);
    }
  }

  // Headblock machined mounting bar beneath the tape path
  cmd.fillRoundedRect(268, 270, 260, 6, 1.5, WH_GRAPHITE);
  cmd.strokeRoundedRect(268, 270, 260, 6, 1.5, 0.8, WH_DARK_BORDER);

  // Guide Rollers, Record Head, Capstan & Pinch Roller
  drawGuideRoller(cmd, 246, 248, 9, false);
  drawGuideRoller(cmd, 278, 258, 6, false);

  // Fixed Record / Erase Head on left of headblock
  cmd.fillRoundedRect(298, 272, 26, 20, 2, WH_GRAPHITE);
  cmd.strokeRoundedRect(298, 272, 26, 20, 2, 1.0, WH_DARK_BORDER);
  cmd.drawLine(311, 272, 311, 286, 1.2, WH_ORANGE);
  cmd.drawText('REC', 311, 304, 7.5, WH_INK_LIGHT_MUTED, TEXT_ALIGN_CENTER, 1, 1);

  // Capstan + Rubber Pinch Roller on right of headblock
  drawGuideRoller(cmd, 518, 256, 5, false); // Steel capstan shaft
  drawGuideRoller(cmd, 526, 278, 10, true); // Rubber pinch roller
  drawGuideRoller(cmd, 548, 246, 9, false); // Right tension roller

  // Three Interactive Playback Heads (H1, H2, H3)
  const mask = state.getParam(HYDRA_PARAM_ACTIVE_HEADS);
  const musical = state.getParam(HYDRA_PARAM_HEADS_MUSICAL) >= 0.5;
  const r1 = musical ? '1/3 BT' : '0.33x';
  const r2 = musical ? '3/4 BT' : '0.66x';
  const r3 = musical ? '1/1 BT' : '1.00x';

  const h1Hover = state.hoverKind === HIT_HEAD_BIT && state.hoverAux === HYDRA_HEAD_BIT_1;
  const h2Hover = state.hoverKind === HIT_HEAD_BIT && state.hoverAux === HYDRA_HEAD_BIT_2;
  const h3Hover = state.hoverKind === HIT_HEAD_BIT && state.hoverAux === HYDRA_HEAD_BIT_3;

  drawPlaybackHead(cmd, hits, PLAYHEAD_1_X, PLAYHEAD_Y, 1, HYDRA_HEAD_BIT_1, isHeadActive(mask, HYDRA_HEAD_BIT_1), h1Hover, r1);
  drawPlaybackHead(cmd, hits, PLAYHEAD_2_X, PLAYHEAD_Y, 2, HYDRA_HEAD_BIT_2, isHeadActive(mask, HYDRA_HEAD_BIT_2), h2Hover, r2);
  drawPlaybackHead(cmd, hits, PLAYHEAD_3_X, PLAYHEAD_Y, 3, HYDRA_HEAD_BIT_3, isHeadActive(mask, HYDRA_HEAD_BIT_3), h3Hover, r3);

  // Subtle transport footer legend
  cmd.drawText(
    musical ? 'HEAD SPACING: MUSICAL GRID' : 'HEAD SPACING: FREE RATIO',
    x + 24,
    y + h - 12,
    7.5,
    WH_OLIVE,
    TEXT_ALIGN_LEFT,
    1,
    1
  );
  const rightLegend =
    state.reverseClamped !== 0
      ? 'REV BUFFER LIMITED'
      : isDisconnected
      ? 'HOST DRY PASSTHROUGH'
      : isStandby
      ? 'WEB AUDIO STANDBY'
      : 'STEREO MAGNETIC PATH';
  const rightLegendCol =
    state.reverseClamped !== 0 || isDisconnected ? WH_AMBER : WH_WARM_GRAY;
  cmd.drawText(
    rightLegend,
    x + w - 24,
    y + h - 12,
    7.5,
    rightLegendCol,
    TEXT_ALIGN_RIGHT,
    1,
    1
  );
}
