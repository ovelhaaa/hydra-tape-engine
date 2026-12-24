/**
 * HYDRA — Electromechanical Tape Transport Assembly (M1.2)
 *
 * Signature visual centerpiece of HYDRA HT-300: an exposed 1978 studio
 * magnetic tape echo mechanism mounted inside a deep recessed metal bay.
 *
 * Mechanical & optical craftsmanship (100% portable RenderCommandBuffer vectors):
 *  - Dual machined-aluminum reels with 3 curved Nagra/Revox cutouts revealing
 *    layered ferric-oxide tape packs, rotating NAB 3-keyway hubs, orange index
 *    stripes, and stationary upper-left studio lighting + fixed center spindles.
 *  - Mathematically tangent 3-layer magnetic tape path emerging seamlessly from
 *    between the reel flanges, wrapping under pivoted tension-arm rollers,
 *    gliding across the polished pole crowns of REC, H1, H2, and H3, threading
 *    through the steel capstan / opposing rubber pinch-roller nip, and returning
 *    tangentially into the take-up reel.
 *  - Bolted brushed-metal head bridge with slotted mounting screws, azimuth
 *    adjustment screws, magnetic gap hairlines, and domed amber LED lenses.
 *  - Honest telemetry: fixed virtual tape radii (no invented physical IPS);
 *    Warp displays actual mode/speed; Reverse displays directional read markings.
 */

import { formatFixedNumber } from '../../warehouse/core/ParameterModel';
import { HitRegionRegistry } from '../../warehouse/interaction/HitTest';
import { drawLEDIndicator } from '../../warehouse/primitives/Indicators';
import {
  drawEngravedDivider,
  drawMountingScrew,
  drawRecessedBay,
} from '../../warehouse/primitives/Panel';
import {
  RenderCommandBuffer,
  TEXT_ALIGN_CENTER,
  TEXT_ALIGN_LEFT,
  TEXT_ALIGN_RIGHT,
} from '../../warehouse/rendering/RenderCommandBuffer';
import {
  WH_AMBER,
  WH_AMBER_DIM,
  WH_BAKELITE,
  WH_CHARCOAL,
  WH_CHARCOAL_DEEP,
  WH_DARK_BORDER,
  WH_GRAPHITE,
  WH_INK_LIGHT,
  WH_INK_LIGHT_MUTED,
  WH_OLIVE,
  WH_ORANGE,
  WH_ORANGE_LIT,
  WH_ORANGE_TINT,
  WH_RADIUS_CONTROL,
  WH_REEL_LOWER,
  WH_REEL_METAL,
  WH_REEL_RIM,
  WH_REEL_SHADOW,
  WH_RUBBER,
  WH_RUBBER_HI,
  WH_STEEL,
  WH_STEEL_DARK,
  WH_STEEL_HI,
  WH_TAPE_EDGE,
  WH_TAPE_HI,
  WH_TAPE_OXIDE,
  WH_TAPE_PACK_GROOVE,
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
import {
  formatWarpModeLabel,
  isHeadActive,
} from '../model/HydraParamCatalog';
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
  HYDRA_PARAM_WARP_MODE,
  HYDRA_PARAM_WARP_SPEED,
} from '../model/HydraParamIds';

const SUPPLY_PACK_R = 56;
const TAKEUP_PACK_R = 50;
const TAPE_RUN_Y = 257.5;

/**
 * Draws a richly layered machined-aluminum magnetic tape reel.
 * Stationary studio illumination (contact shadow, flange specular rim, spindle
 * glint) stays fixed while cutouts, NAB keyways, fasteners, and index rotate.
 */
function drawTapeReel(
  cmd: RenderCommandBuffer,
  cx: number,
  cy: number,
  outerR: number,
  tapePackR: number,
  angleRad: number
): void {
  const hubR = 23.5;

  // 1. Stationary grounded contact shadow (offset lower-right)
  cmd.fillCircle(cx + 2.5, cy + 4.5, outerR + 3.5, WH_CHARCOAL_DEEP);

  // 2. Stationary lower metal flange rim
  cmd.fillCircle(cx, cy, outerR, WH_REEL_LOWER);
  cmd.strokeCircle(cx, cy, outerR + 0.5, 1.0, WH_CHARCOAL_DEEP);

  // 3. Upper machined aluminum flange
  cmd.fillCircle(cx, cy, outerR - 1.5, WH_REEL_METAL);

  // Concentric lathe machining rings
  cmd.strokeCircle(cx, cy, outerR - 4.5, 0.8, WH_STEEL_DARK);
  cmd.strokeCircle(cx, cy, hubR + 4.5, 0.8, WH_STEEL_DARK);

  // 4. Three rotating elongated rounded curved cutouts revealing the tape pack
  const innerCutR = hubR + 6.5;
  const outerCutR = outerR - 8.5;
  const arcSegs = 5;
  for (let i = 0; i < 3; i++) {
    const aCenter = angleRad + (i * Math.PI * 2.0) / 3.0;
    const outerHalfSpan = 0.57;
    const innerHalfSpan = 0.42;

    // Dark recessed mechanical bay behind reel
    const bayStart = cmd.beginPoly();
    for (let s = 0; s <= arcSegs; s++) {
      const t = s / arcSegs;
      const a = aCenter - outerHalfSpan + t * outerHalfSpan * 2.0;
      cmd.pushPolyPoint(cx + Math.cos(a) * outerCutR, cy + Math.sin(a) * outerCutR);
    }
    for (let s = arcSegs; s >= 0; s--) {
      const t = s / arcSegs;
      const a = aCenter - innerHalfSpan + t * innerHalfSpan * 2.0;
      cmd.pushPolyPoint(cx + Math.cos(a) * innerCutR, cy + Math.sin(a) * innerCutR);
    }
    cmd.fillPolygonRange(bayStart, (arcSegs + 1) * 2, WH_CHARCOAL);

    // Wound ferric-oxide magnetic tape pack revealed inside cutout
    if (tapePackR > innerCutR + 2) {
      const packCutR = tapePackR < outerCutR ? tapePackR : outerCutR;
      const packStart = cmd.beginPoly();
      for (let s = 0; s <= arcSegs; s++) {
        const t = s / arcSegs;
        const a = aCenter - outerHalfSpan + t * outerHalfSpan * 2.0;
        cmd.pushPolyPoint(cx + Math.cos(a) * packCutR, cy + Math.sin(a) * packCutR);
      }
      for (let s = arcSegs; s >= 0; s--) {
        const t = s / arcSegs;
        const a = aCenter - innerHalfSpan + t * innerHalfSpan * 2.0;
        cmd.pushPolyPoint(cx + Math.cos(a) * innerCutR, cy + Math.sin(a) * innerCutR);
      }
      cmd.fillPolygonRange(packStart, (arcSegs + 1) * 2, WH_TAPE_OXIDE);

      // Subtle concentric tape winding groove arcs
      const g1 = innerCutR + (packCutR - innerCutR) * 0.36;
      const g2 = innerCutR + (packCutR - innerCutR) * 0.68;
      cmd.drawArc(cx, cy, g1, aCenter - 0.42, aCenter + 0.42, 0.9, WH_TAPE_PACK_GROOVE);
      cmd.drawArc(cx, cy, g2, aCenter - 0.46, aCenter + 0.46, 0.9, WH_TAPE_PACK_GROOVE);
      cmd.drawArc(cx, cy, packCutR - 0.6, aCenter - 0.52, aCenter + 0.52, 1.1, WH_TAPE_EDGE);
    }

    // Cutout machined inner rim
    cmd.strokePolylineRange(bayStart, (arcSegs + 1) * 2, 0.9, WH_REEL_SHADOW);
  }

  // 5. Restrained industrial orange timing index stripe + cream counterweight dot
  const idxA = angleRad + Math.PI / 3.0;
  const idxCos = Math.cos(idxA);
  const idxSin = Math.sin(idxA);
  cmd.drawLine(
    cx + idxCos * (hubR + 5),
    cy + idxSin * (hubR + 5),
    cx + idxCos * (outerR - 6),
    cy + idxSin * (outerR - 6),
    3.0,
    WH_ORANGE
  );
  const oppA = angleRad + Math.PI;
  cmd.fillCircle(
    cx + Math.cos(oppA) * (outerR - 18),
    cy + Math.sin(oppA) * (outerR - 18),
    2.2,
    WH_INK_LIGHT
  );

  // 6. Stationary studio lighting arcs on outer flange rim (never rotate!)
  cmd.drawArc(cx, cy, outerR - 1.5, 1.05 * Math.PI, 1.75 * Math.PI, 1.6, WH_REEL_RIM);
  cmd.drawArc(cx, cy, outerR - 1.5, 0.05 * Math.PI, 0.75 * Math.PI, 1.6, WH_REEL_SHADOW);

  // 7. Central rotating machined NAB hub
  cmd.fillCircle(cx, cy, hubR, WH_BAKELITE);
  cmd.strokeCircle(cx, cy, hubR, 1.2, WH_STEEL_DARK);
  cmd.drawArc(cx, cy, hubR - 1.0, 1.08 * Math.PI, 1.72 * Math.PI, 1.0, WH_STEEL);

  // 3 rotating NAB keyway notches + 3 hub fastener bolts
  for (let b = 0; b < 3; b++) {
    const ba = angleRad + 0.52 + (b * Math.PI * 2.0) / 3.0;
    const bx = cx + Math.cos(ba) * 16.0;
    const by = cy + Math.sin(ba) * 16.0;
    cmd.fillCircle(bx, by, 2.5, WH_STEEL_DARK);
    cmd.fillCircle(bx - 0.5, by - 0.5, 1.2, WH_STEEL_HI);

    const ka = angleRad + (b * Math.PI * 2.0) / 3.0;
    cmd.drawLine(
      cx + Math.cos(ka) * 8.0,
      cy + Math.sin(ka) * 8.0,
      cx + Math.cos(ka) * 12.2,
      cy + Math.sin(ka) * 12.2,
      2.2,
      WH_CHARCOAL_DEEP
    );
  }

  // 8. Stationary central spindle & retaining nut (fixed upper-left studio highlight)
  cmd.fillCircle(cx, cy, 9.2, WH_STEEL_DARK);
  cmd.strokeCircle(cx, cy, 9.2, 1.0, WH_STEEL);
  cmd.drawArc(cx, cy, 8.0, 1.1 * Math.PI, 1.7 * Math.PI, 1.0, WH_STEEL_HI);
  cmd.fillCircle(cx, cy, 3.8, WH_CHARCOAL_DEEP);
  cmd.fillCircle(cx - 1.0, cy - 1.0, 1.0, WH_STEEL);
}

/**
 * Draws a pivoted brushed-aluminum tension/pinch linkage arm behind a roller.
 */
function drawLinkageArm(
  cmd: RenderCommandBuffer,
  pivotX: number,
  pivotY: number,
  rollerX: number,
  rollerY: number
): void {
  cmd.drawLine(pivotX, pivotY, rollerX, rollerY, 5.2, WH_CHARCOAL_DEEP);
  cmd.drawLine(pivotX, pivotY, rollerX, rollerY, 3.2, WH_STEEL_DARK);
  cmd.fillCircle(pivotX, pivotY, 4.2, WH_GRAPHITE);
  cmd.strokeCircle(pivotX, pivotY, 4.2, 0.9, WH_STEEL_DARK);
  cmd.fillCircle(pivotX, pivotY, 1.6, WH_STEEL);
}

/**
 * Draws a machined steel tension roller or rubber pinch roller with
 * rotating directional index mark and stationary upper-left highlight.
 */
function drawGuideRoller(
  cmd: RenderCommandBuffer,
  cx: number,
  cy: number,
  r: number,
  angleRad: number,
  pinchRubber: boolean = false
): void {
  cmd.fillCircle(cx + 1.0, cy + 2.0, r + 1.4, WH_CHARCOAL_DEEP);

  if (pinchRubber) {
    cmd.fillCircle(cx, cy, r, WH_RUBBER);
    cmd.drawArc(cx, cy, r - 0.8, 1.05 * Math.PI, 1.72 * Math.PI, 1.1, WH_RUBBER_HI);
    cmd.strokeCircle(cx, cy, r, 1.0, WH_DARK_BORDER);
    cmd.drawLine(
      cx + Math.cos(angleRad) * (r * 0.54),
      cy + Math.sin(angleRad) * (r * 0.54),
      cx + Math.cos(angleRad) * (r - 1.5),
      cy + Math.sin(angleRad) * (r - 1.5),
      1.1,
      WH_STEEL_DARK
    );
    cmd.fillCircle(cx, cy, r * 0.48, WH_STEEL_DARK);
    cmd.strokeCircle(cx, cy, r * 0.48, 0.8, WH_STEEL);
  } else {
    cmd.fillCircle(cx, cy, r, WH_STEEL);
    cmd.drawArc(cx, cy, r - 0.8, 1.05 * Math.PI, 1.72 * Math.PI, 1.1, WH_STEEL_HI);
    cmd.strokeCircle(cx, cy, r, 1.0, WH_STEEL_DARK);
    cmd.fillCircle(
      cx + Math.cos(angleRad) * (r * 0.62),
      cy + Math.sin(angleRad) * (r * 0.62),
      Math.max(1.0, r * 0.14),
      WH_CHARCOAL_DEEP
    );
    cmd.fillCircle(cx, cy, r * 0.36, WH_STEEL_DARK);
  }

  cmd.fillCircle(cx, cy, Math.max(1.4, r * 0.18), WH_CHARCOAL_DEEP);
}

/**
 * Draws the fixed brushed-metal Record / Erase head block bolted onto the head bridge.
 */
function drawRecordHead(
  cmd: RenderCommandBuffer,
  cx: number,
  tapeY: number
): void {
  const bw = 26;
  const topY = tapeY + 1.2;
  cmd.fillRoundedRect(cx - bw * 0.5 - 2, topY + 6, bw + 4, 24, 2, WH_CHARCOAL_DEEP);
  cmd.strokeRoundedRect(cx - bw * 0.5 - 2, topY + 6, bw + 4, 24, 2, 0.9, WH_DARK_BORDER);
  cmd.fillRoundedRect(cx - bw * 0.5, topY + 2, bw, 16, 2, WH_STEEL_DARK);
  // Upper-left metallic chamfer highlight
  cmd.drawLine(cx - bw * 0.5 + 1, topY + 2.5, cx + bw * 0.5 - 1, topY + 2.5, 0.9, WH_STEEL);
  // Polished tape-contact pole face touching tape
  cmd.fillRect(cx - 8, topY, 16, 3.6, WH_STEEL_HI);
  // Magnetic record gap hairline
  cmd.drawLine(cx, topY, cx, topY + 15, 1.2, WH_ORANGE);
  // Azimuth mounting screws
  cmd.fillCircle(cx - 8.5, topY + 12, 1.4, WH_STEEL);
  cmd.fillCircle(cx + 8.5, topY + 12, 1.4, WH_STEEL);
  cmd.drawText('REC', cx, topY + 42, 7.5, WH_INK_LIGHT_MUTED, TEXT_ALIGN_CENTER, 1, 1);
}

/**
 * Draws an interactive brushed-metal playback head block (H1, H2, H3).
 */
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
  const by = cy - 26;
  const bw = PLAYHEAD_HIT_W;
  const bh = PLAYHEAD_HIT_H;

  hits.addRect(HIT_HEAD_BIT, HYDRA_PARAM_ACTIVE_HEADS, headBit, bx, by, bw, bh);

  // Recessed mounting cradle (hover highlight only — zero boxy glow around active heads)
  cmd.fillRoundedRect(bx, by + 2, bw, bh - 2, WH_RADIUS_CONTROL, WH_CHARCOAL_DEEP);
  cmd.strokeRoundedRect(
    bx,
    by + 2,
    bw,
    bh - 2,
    WH_RADIUS_CONTROL,
    hovered ? 1.3 : 0.9,
    hovered ? WH_ORANGE_LIT : WH_DARK_BORDER
  );

  // Brushed-metal mu-metal shield touching tape path cleanly at TAPE_RUN_Y + 1.2
  const noseTopY = TAPE_RUN_Y + 1.2;
  const shieldW = 26;
  const shieldH = 16;
  cmd.fillRoundedRect(
    cx - shieldW * 0.5,
    noseTopY + 2,
    shieldW,
    shieldH,
    2,
    active ? WH_STEEL : WH_STEEL_DARK
  );
  // Narrow polished tape-contact pole face
  cmd.fillRect(cx - 8, noseTopY, 16, 3.6, active ? WH_STEEL_HI : WH_STEEL);
  // Fine vertical magnetic head gap
  cmd.drawLine(cx, noseTopY, cx, noseTopY + 15, 1.3, active ? WH_ORANGE : WH_CHARCOAL_DEEP);
  // Azimuth screws
  cmd.fillCircle(cx - 9, noseTopY + 12, 1.3, WH_CHARCOAL_DEEP);
  cmd.fillCircle(cx + 9, noseTopY + 12, 1.3, WH_CHARCOAL_DEEP);

  // Restrained active orange indicator strip cleanly beneath the shield
  if (active) {
    cmd.fillRect(cx - 12, noseTopY + shieldH + 4.5, 24, 2.0, WH_ORANGE);
  }

  // Integrated domed amber LED lens
  drawLEDIndicator(cmd, cx + 18, by + 13, 2.4, active, WH_AMBER, WH_AMBER_DIM);

  // Head identifier & timing ratio silkscreen
  cmd.drawText(
    'H' + String(headNumber),
    cx - 2,
    by + 34,
    9.5,
    active ? WH_INK_LIGHT : WH_INK_LIGHT_MUTED,
    TEXT_ALIGN_CENTER,
    1,
    1
  );
  cmd.drawText(
    ratioText,
    cx,
    by + 46,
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

  // Deep recessed mechanical chamber
  drawRecessedBay(cmd, x, y, w, h, WH_DARK_BORDER);

  // Subtle inner brushed dark deck plate reveal
  cmd.strokeRect(x + 16, y + 36, w - 32, h - 56, 0.8, WH_GRAPHITE);

  // Four slotted corner mounting screws securing the transport sub-chassis
  const scOff = 12;
  drawMountingScrew(cmd, x + scOff, y + scOff, 3.0, 0.4, true);
  drawMountingScrew(cmd, x + w - scOff, y + scOff, 3.0, 2.1, true);
  drawMountingScrew(cmd, x + scOff, y + h - scOff, 3.0, 1.3, true);
  drawMountingScrew(cmd, x + w - scOff, y + h - scOff, 3.0, -0.5, true);

  // Minimal authentic studio top strip
  cmd.drawText('TAPE TRANSPORT', x + 26, y + 23, 9.5, WH_INK_LIGHT_MUTED, TEXT_ALIGN_LEFT, 1, 1);
  cmd.drawText('HT-300', x + 144, y + 23, 8.0, WH_WARM_GRAY, TEXT_ALIGN_LEFT, 0, 1);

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
    animPaused ? WH_CHARCOAL_DEEP : WH_BAKELITE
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

  drawEngravedDivider(cmd, x + 22, y + 34, x + w - 22, y + 34, true);

  // Center Transport Instrument Window (between the two reels)
  const isDelayOn = state.getParam(HYDRA_PARAM_DELAY_ACTIVE) >= 0.5;
  const isReverse = state.getParam(HYDRA_PARAM_REVERSE) >= 0.5;
  const isFreeze = state.getParam(HYDRA_PARAM_FREEZE) >= 0.5;
  const isWarp = state.getParam(HYDRA_PARAM_WARP_ACTIVE) >= 0.5;
  const isBypassed = state.bypassed !== 0;
  const isDisconnected = state.hostRoutingState === 2;
  const isStandby = state.hostRoutingState === 1;
  const speedVal = Math.round(state.getParam(HYDRA_PARAM_TAPE_SPEED));
  const warpMode = Math.round(state.getParam(HYDRA_PARAM_WARP_MODE));
  const warpSpeed = state.getParam(HYDRA_PARAM_WARP_SPEED);

  const statusX = 312;
  const statusY = 136;
  const statusW = 168;
  const statusH = 66;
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
  let subTelemetry = 'TAPE SPEED ' + String(speedVal) + '%';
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
    modeText = 'WARP: ' + formatWarpModeLabel(warpMode);
    modeCol = WH_ORANGE_LIT;
    subTelemetry = 'WARP SPD ' + formatFixedNumber(warpSpeed, 2) + 'x';
  } else if (isReverse) {
    modeText = 'REVERSE READ';
    modeCol = WH_ORANGE;
  } else if (!isDelayOn) {
    modeText = 'TAPE ONLY';
    modeCol = WH_OLIVE;
  }

  cmd.drawText(
    modeText,
    statusX + statusW * 0.5,
    statusY + 23,
    isDisconnected || isWarp ? 9.2 : 10.5,
    modeCol,
    TEXT_ALIGN_CENTER,
    1,
    1
  );

  // Direction chevron / hold indicator
  const arrowY = statusY + 40;
  const arrowCx = statusX + statusW * 0.5;
  if (!isDisconnected && !isBypassed && !isFreeze) {
    const dir = isReverse && !isWarp ? -1 : 1;
    cmd.drawLine(arrowCx - 30, arrowY, arrowCx + 30, arrowY, 1.4, isWarp ? WH_AMBER : WH_ORANGE);
    const tipX = arrowCx + dir * 30;
    const pTri = cmd.beginPoly();
    cmd.pushPolyPoint(tipX, arrowY);
    cmd.pushPolyPoint(tipX - dir * 8, arrowY - 4);
    cmd.pushPolyPoint(tipX - dir * 8, arrowY + 4);
    cmd.fillPolygonRange(pTri, 3, isWarp ? WH_AMBER : WH_ORANGE);
  } else {
    cmd.fillRect(arrowCx - 7, arrowY - 4, 4, 8, isFreeze || isDisconnected ? WH_AMBER : WH_WARM_GRAY);
    cmd.fillRect(arrowCx + 3, arrowY - 4, 4, 8, isFreeze || isDisconnected ? WH_AMBER : WH_WARM_GRAY);
  }

  cmd.drawText(
    subTelemetry,
    statusX + statusW * 0.5,
    statusY + 57,
    7.5,
    WH_INK_LIGHT_MUTED,
    TEXT_ALIGN_CENTER,
    0,
    1
  );

  // Subtle calibration grid ticks above headblock run
  for (let tx = 296; tx <= 500; tx += 17) {
    const major = (tx - 296) % 68 === 0;
    cmd.drawLine(tx, TAPE_RUN_Y - 11, tx, TAPE_RUN_Y - (major ? 6 : 8), 0.8, WH_DARK_BORDER);
  }

  // Pivoted linkage arms behind tension rollers & rubber pinch roller
  drawLinkageArm(cmd, 222, 266, 238, 248);
  drawLinkageArm(cmd, 570, 266, 554, 248);
  drawLinkageArm(cmd, 538, 286, 516, 269.5);

  // Bolted machined head-bridge mounting rail beneath the tape path
  cmd.fillRoundedRect(268, 262.5, 256, 7.5, 1.5, WH_GRAPHITE);
  cmd.drawLine(269, 263, 523, 263, 0.8, WH_STEEL_DARK);
  cmd.strokeRoundedRect(268, 262.5, 256, 7.5, 1.5, 0.9, WH_DARK_BORDER);
  drawMountingScrew(cmd, 275, 266.2, 2.0, 0.6, true);
  drawMountingScrew(cmd, 517, 266.2, 2.0, 2.2, true);

  // Draw Left & Right Metallic Tape Reels
  drawTapeReel(cmd, LEFT_REEL_CX, LEFT_REEL_CY, REEL_OUTER_R, SUPPLY_PACK_R, state.leftReelAngleRad);
  drawTapeReel(cmd, RIGHT_REEL_CX, RIGHT_REEL_CY, REEL_OUTER_R, TAKEUP_PACK_R, state.rightReelAngleRad);

  // Continuous 3-layer Mathematically Tangent Magnetic Tape Path
  // Emerges seamlessly from outer flange rims along true tangent lines from the
  // wound tape packs, wraps cleanly beneath tension rollers (r=9.5 at y=248 -> y=257.5),
  // glides horizontally across REC + H1..H3, threads through capstan/pinch nip, and returns.
  const pathStart = cmd.beginPoly();
  cmd.pushPolyPoint(208.0, 256.1);       // Left flange rim exit (tangent from supply pack)
  cmd.pushPolyPoint(238.0, TAPE_RUN_Y);  // Left tension roller bottom tangent
  cmd.pushPolyPoint(272.0, TAPE_RUN_Y);  // Left guide post contact
  cmd.pushPolyPoint(516.0, TAPE_RUN_Y);  // Steel capstan / rubber pinch roller nip
  cmd.pushPolyPoint(554.0, TAPE_RUN_Y);  // Right tension roller bottom tangent
  cmd.pushPolyPoint(586.0, 253.5);       // Right flange rim entry (tangent into take-up pack)

  // Layer 1: dark lower edge
  cmd.strokePolylineRange(pathStart, 6, 4.6, WH_TAPE_EDGE);
  // Layer 2: magnetic ferric-oxide surface
  cmd.strokePolylineRange(pathStart, 6, 2.8, WH_TAPE_OXIDE);
  // Layer 3: fine upper specular highlight
  const hiStart = cmd.beginPoly();
  cmd.pushPolyPoint(208.0, 254.9);
  cmd.pushPolyPoint(238.0, TAPE_RUN_Y - 1.2);
  cmd.pushPolyPoint(554.0, TAPE_RUN_Y - 1.2);
  cmd.pushPolyPoint(586.0, 252.3);
  cmd.strokePolylineRange(hiStart, 4, 0.9, WH_TAPE_HI);

  // Subtle animated tape-travel dashes along straight headblock run
  if (!isDisconnected && !isBypassed && !isFreeze) {
    const dashStep = 24;
    const spanStart = 280;
    const spanEnd = 508;
    const off = state.tapeDashOffset % dashStep;
    for (let dx = spanStart + off; dx < spanEnd - 6; dx += dashStep) {
      cmd.drawLine(dx, TAPE_RUN_Y, dx + 6, TAPE_RUN_Y, 1.2, WH_ORANGE_TINT);
    }
  }

  // Guide Rollers, Steel Capstan & Opposing Rubber Pinch Roller (all exact tangent contact!)
  const rollerAngle = state.leftReelAngleRad * 4.5;
  drawGuideRoller(cmd, 238, 248.0, 9.5, rollerAngle, false);         // Left tension roller (bottom=257.5)
  drawGuideRoller(cmd, 272, 251.5, 5.5, rollerAngle * 1.5, false);   // Left guide post (bottom=257.0)
  drawGuideRoller(cmd, 516, 251.5, 5.5, rollerAngle * 1.5, false);   // Steel capstan shaft (bottom=257.0)
  drawGuideRoller(cmd, 516, 269.5, 10.5, -rollerAngle * 0.78, true); // Opposing rubber pinch roller (top=259.0)
  drawGuideRoller(cmd, 554, 248.0, 9.5, rollerAngle, false);         // Right tension roller (bottom=257.5)

  // Fixed Record / Erase Head on left of headblock
  drawRecordHead(cmd, 306, TAPE_RUN_Y);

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

  // Restrained transport footer legend
  cmd.drawText(
    musical ? 'SPACING: MUSICAL GRID' : 'SPACING: FREE RATIO',
    x + 26,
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
    x + w - 26,
    y + h - 12,
    7.5,
    rightLegendCol,
    TEXT_ALIGN_RIGHT,
    1,
    1
  );
}
