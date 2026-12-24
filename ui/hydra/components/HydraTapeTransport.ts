/**
 * HYDRA — Electromechanical Tape Transport Assembly (M1.2.1)
 *
 * Signature visual centerpiece of HYDRA HT-300: an exposed studio magnetic
 * tape echo transport mounted inside a deep recessed graphite chamber.
 *
 * M1.2.1 refinements (100% portable RenderCommandBuffer vectors, opcodes 1..13):
 *  - Precision satin-finished aluminum reels with thin outer polished rim,
 *    narrow recessed step rim, radial tonal bands, fine concentric lathe rings,
 *    stationary upper-left studio illumination / lower-right shading, rotating
 *    cutouts with visible flange wall thickness, and flange-cast shadows onto
 *    the layered iron-oxide tape packs.
 *  - Precision NAB central hub differentiating rotating 3-lug adapter collar
 *    and 3 socket fasteners from the stationary recessed central bearing and
 *    fixed steel spindle axle.
 *  - Layered iron-oxide magnetic tape (#39251C, #57392A, #72503A, #916A4C)
 *    along an exact tangent path across tension rollers, guide roller, polished
 *    head crowns, and opposing capstan / vulcanized rubber pinch-roller nip.
 *  - Coherent per-component angular integration driven by shared linear tape
 *    velocity and actual working radii (zero wrapped-angle multiplication jumps).
 *  - Refined electromagnetic REC / H1 / H2 / H3 head assemblies with dark
 *    mounting blocks, brushed mu-metal shields, polished tape contact crowns,
 *    fine dark magnetic gaps, azimuth screws, and integrated amber jewel lenses.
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
  WH_GRAPHITE_CAP,
  WH_GRAPHITE_CAP_HI,
  WH_GRAPHITE_LIGHT,
  WH_INK_LIGHT,
  WH_INK_LIGHT_MUTED,
  WH_OLIVE,
  WH_ORANGE,
  WH_ORANGE_LIT,
  WH_RADIUS_CONTROL,
  WH_REEL_LOWER,
  WH_REEL_METAL,
  WH_REEL_RIM,
  WH_REEL_SHADOW,
  WH_RUBBER,
  WH_RUBBER_CORE,
  WH_RUBBER_HI,
  WH_SATIN_ALUM_CUT_HI,
  WH_SATIN_ALUM_INNER,
  WH_SATIN_ALUM_MID,
  WH_SATIN_ALUM_POLISHED,
  WH_SATIN_ALUM_RING_HI,
  WH_SATIN_ALUM_RING_LO,
  WH_SATIN_ALUM_SHADE,
  WH_SATIN_ALUM_SHEEN,
  WH_SATIN_ALUM_STEP,
  WH_STEEL,
  WH_STEEL_BORE,
  WH_STEEL_DARK,
  WH_STEEL_HI,
  WH_STEEL_MID,
  WH_TAPE_CONTROLLED_HI,
  WH_TAPE_DEEP_OXIDE,
  WH_TAPE_FLANGE_SHADOW,
  WH_TAPE_MID_OXIDE,
  WH_TAPE_WARM_SURFACE,
  WH_WARM_GRAY,
} from '../../warehouse/theme/WarehouseTheme';
import {
  CAPSTAN_R,
  GUIDE_ROLLER_R,
  HIT_ANIM_TOGGLE,
  HIT_HEAD_BIT,
  LEFT_REEL_CX,
  LEFT_REEL_CY,
  LEFT_TENSION_ROLLER_R,
  PINCH_ROLLER_R,
  PLAYHEAD_1_X,
  PLAYHEAD_2_X,
  PLAYHEAD_3_X,
  PLAYHEAD_HIT_H,
  PLAYHEAD_HIT_W,
  PLAYHEAD_Y,
  REEL_OUTER_R,
  RIGHT_REEL_CX,
  RIGHT_REEL_CY,
  RIGHT_TENSION_ROLLER_R,
  SUPPLY_PACK_R,
  TAKEUP_PACK_R,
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

const TAPE_RUN_Y = 257.5;

/**
 * Draws a precision satin-finished aluminum magnetic tape reel.
 * Virtual studio light arrives consistently from the upper-left (-0.707, -0.707):
 * highlights, shadows, and central spindle axle remain stationary while the
 * physical flange cutouts, lathe marks, orange timing index, and 3-lug NAB
 * hub collar rotate smoothly with `angleRad`.
 */
function drawTapeReel(
  cmd: RenderCommandBuffer,
  cx: number,
  cy: number,
  outerR: number,
  tapePackR: number,
  angleRad: number
): void {
  const hubR = 24.0;

  // 1. Stationary grounded contact shadow + slightly visible lower flange thickness
  cmd.fillCircle(cx + 2.6, cy + 4.4, outerR + 3.0, WH_CHARCOAL_DEEP);
  cmd.fillCircle(cx + 0.7, cy + 0.9, outerR + 0.4, WH_REEL_LOWER);
  cmd.strokeCircle(cx, cy, outerR + 0.4, 0.9, WH_CHARCOAL_DEEP);

  // 2. Satin-finished upper aluminum flange with outer polished rim & recessed inner step
  cmd.fillCircle(cx, cy, outerR - 0.5, WH_REEL_METAL);
  cmd.strokeCircle(cx, cy, outerR - 0.6, 1.1, WH_SATIN_ALUM_MID);
  cmd.strokeCircle(cx, cy, outerR - 2.4, 0.95, WH_SATIN_ALUM_STEP);

  // Controlled radial tonal variation across satin web
  const midWebR = (outerR - 4.0 + hubR + 5.0) * 0.5;
  cmd.strokeCircle(cx, cy, midWebR, 14.0, WH_SATIN_ALUM_MID);
  cmd.fillCircle(cx, cy, hubR + 5.2, WH_SATIN_ALUM_INNER);

  // Stationary studio illumination across satin flange (upper-left sheen, lower-right shade)
  cmd.drawArc(cx, cy, midWebR, 1.02 * Math.PI, 1.78 * Math.PI, 28.0, WH_SATIN_ALUM_SHEEN);
  cmd.drawArc(cx, cy, midWebR, 0.02 * Math.PI, 0.78 * Math.PI, 28.0, WH_SATIN_ALUM_SHADE);

  // Fine concentric lathe machining rings
  cmd.strokeCircle(cx, cy, outerR - 6.0, 0.65, WH_SATIN_ALUM_RING_LO);
  cmd.strokeCircle(cx, cy, midWebR + 3.5, 0.6, WH_SATIN_ALUM_RING_HI);
  cmd.strokeCircle(cx, cy, midWebR - 4.5, 0.6, WH_SATIN_ALUM_RING_LO);
  cmd.strokeCircle(cx, cy, hubR + 5.2, 0.75, WH_SATIN_ALUM_STEP);

  // Rotating subtle radial machining grain lines on solid web sectors (angle-modulated tone!)
  for (let w = 0; w < 3; w++) {
    const wa = angleRad + Math.PI / 3.0 + (w * Math.PI * 2.0) / 3.0;
    const wca = Math.cos(wa);
    const wsa = Math.sin(wa);
    const catchesLight = -wca - wsa > 0.0;
    cmd.drawLine(
      cx + wca * (hubR + 6.5),
      cy + wsa * (hubR + 6.5),
      cx + wca * (outerR - 6.5),
      cy + wsa * (outerR - 6.5),
      0.75,
      catchesLight ? WH_SATIN_ALUM_RING_HI : WH_SATIN_ALUM_RING_LO
    );
  }

  // 3. Three rotating curved cutouts revealing recessed iron-oxide tape pack & flange wall thickness
  const innerCutR = hubR + 6.5;
  const outerCutR = outerR - 8.5;
  const arcSegs = 5;
  for (let i = 0; i < 3; i++) {
    const aCenter = angleRad + (i * Math.PI * 2.0) / 3.0;
    const outerHalfSpan = 0.56;
    const innerHalfSpan = 0.41;

    // Dark recessed chamber behind reel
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
    const polyPts = (arcSegs + 1) * 2;
    cmd.fillPolygonRange(bayStart, polyPts, WH_CHARCOAL_DEEP);

    // Layered iron-oxide magnetic tape pack inside cutout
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
      cmd.fillPolygonRange(packStart, polyPts, WH_TAPE_MID_OXIDE);

      // Angle-aware stationary studio light response on wound iron-oxide surface
      const sectorCos = Math.cos(aCenter);
      const sectorSin = Math.sin(aCenter);
      const lightDot = (-sectorCos - sectorSin) * 0.7071;

      const spanMid = 0.44;
      const bandWarmR = innerCutR + (packCutR - innerCutR) * 0.54;
      cmd.drawArc(
        cx,
        cy,
        bandWarmR,
        aCenter - spanMid,
        aCenter + spanMid,
        (packCutR - innerCutR) * 0.34,
        lightDot > -0.15 ? WH_TAPE_WARM_SURFACE : WH_TAPE_MID_OXIDE
      );

      // Subtle concentric winding layer variations (tightly wound oxide, not vinyl grooves)
      const g1 = innerCutR + (packCutR - innerCutR) * 0.28;
      const g2 = innerCutR + (packCutR - innerCutR) * 0.72;
      cmd.drawArc(cx, cy, g1, aCenter - 0.40, aCenter + 0.40, 0.75, WH_TAPE_DEEP_OXIDE);
      cmd.drawArc(
        cx,
        cy,
        g2,
        aCenter - 0.47,
        aCenter + 0.47,
        0.7,
        lightDot > 0.2 ? WH_TAPE_CONTROLLED_HI : WH_TAPE_DEEP_OXIDE
      );
      // Outer wound tape pack rim
      cmd.drawArc(cx, cy, packCutR - 0.6, aCenter - 0.52, aCenter + 0.52, 1.15, WH_TAPE_DEEP_OXIDE);

      // Fine shadow cast onto the magnetic tape pack by the upper aluminum flange thickness
      cmd.drawArc(
        cx + 0.9,
        cy + 1.2,
        innerCutR + 1.2,
        aCenter - 0.40,
        aCenter + 0.40,
        1.8,
        WH_TAPE_FLANGE_SHADOW
      );
    }

    // Darker machined inner cutout bevel wall + stationary upper-left light catch on outer arc
    cmd.strokePolylineRange(bayStart, polyPts, 1.25, WH_REEL_LOWER);
    const sectorLit = -Math.cos(aCenter) - Math.sin(aCenter) < 0.0;
    cmd.drawArc(
      cx,
      cy,
      outerCutR + 0.4,
      aCenter - outerHalfSpan * 0.86,
      aCenter + outerHalfSpan * 0.86,
      0.85,
      sectorLit ? WH_SATIN_ALUM_CUT_HI : WH_REEL_SHADOW
    );
  }

  // 4. Restrained rotating industrial orange machined index mark (recessed slot + orange inlay)
  const idxA = angleRad + Math.PI / 3.0;
  const idxCos = Math.cos(idxA);
  const idxSin = Math.sin(idxA);
  cmd.drawLine(
    cx + idxCos * (outerR - 18.0),
    cy + idxSin * (outerR - 18.0),
    cx + idxCos * (outerR - 5.5),
    cy + idxSin * (outerR - 5.5),
    3.2,
    WH_REEL_SHADOW
  );
  cmd.drawLine(
    cx + idxCos * (outerR - 17.2),
    cy + idxSin * (outerR - 17.2),
    cx + idxCos * (outerR - 6.3),
    cy + idxSin * (outerR - 6.3),
    1.9,
    WH_ORANGE
  );

  // 5. Stationary outer polished rim highlights & lower-right rim shading
  cmd.drawArc(cx, cy, outerR - 0.9, 1.02 * Math.PI, 1.78 * Math.PI, 1.45, WH_SATIN_ALUM_POLISHED);
  cmd.drawArc(cx, cy, outerR - 0.9, 0.02 * Math.PI, 0.78 * Math.PI, 1.45, WH_REEL_SHADOW);

  // 6. Central Precision Hub Assembly — Rotating Components
  // Outer dark-anodized hub housing
  cmd.fillCircle(cx, cy, hubR, WH_BAKELITE);
  cmd.strokeCircle(cx, cy, hubR, 1.15, WH_REEL_SHADOW);
  cmd.drawArc(cx, cy, hubR - 0.9, 1.06 * Math.PI, 1.74 * Math.PI, 0.95, WH_STEEL_MID);

  // Concentric brushed-steel retaining collar
  const collarR = 18.8;
  cmd.fillCircle(cx, cy, collarR, WH_GRAPHITE);
  cmd.strokeCircle(cx, cy, collarR, 1.2, WH_STEEL_MID);
  cmd.drawArc(cx, cy, collarR - 0.8, 1.08 * Math.PI, 1.72 * Math.PI, 0.95, WH_STEEL_HI);

  // Three rotating NAB retaining lugs + three precision socket fasteners (with stationary glint!)
  for (let b = 0; b < 3; b++) {
    const ba = angleRad + 0.52 + (b * Math.PI * 2.0) / 3.0;
    const bx = cx + Math.cos(ba) * 14.4;
    const by = cy + Math.sin(ba) * 14.4;
    cmd.fillCircle(bx, by, 2.3, WH_CHARCOAL_DEEP);
    cmd.fillCircle(bx, by, 1.7, WH_STEEL_DARK);
    // Specular catch always stays on upper-left of each fastener head
    cmd.fillCircle(bx - 0.45, by - 0.45, 0.75, WH_STEEL_HI);

    // 3-point NAB locking keyways
    const ka = angleRad + (b * Math.PI * 2.0) / 3.0;
    const kca = Math.cos(ka);
    const ksa = Math.sin(ka);
    cmd.drawLine(
      cx + kca * 9.8,
      cy + ksa * 9.8,
      cx + kca * 13.4,
      cy + ksa * 13.4,
      2.4,
      WH_CHARCOAL_DEEP
    );
  }

  // 7. Central Hub — Mechanically Fixed Spindle, Bearing & Locking Collar (Stationary!)
  cmd.fillCircle(cx, cy, 10.0, WH_STEEL_BORE);
  cmd.strokeCircle(cx, cy, 10.0, 0.9, WH_STEEL_DARK);
  // Fixed steel retaining nut collar
  cmd.fillCircle(cx, cy, 7.2, WH_STEEL_DARK);
  cmd.strokeCircle(cx, cy, 7.2, 0.95, WH_STEEL);
  cmd.drawArc(cx, cy, 6.3, 1.08 * Math.PI, 1.72 * Math.PI, 1.0, WH_STEEL_HI);
  // Fixed central axle pin
  cmd.fillCircle(cx, cy, 3.1, WH_STEEL_BORE);
  cmd.fillCircle(cx - 0.8, cy - 0.8, 0.95, WH_STEEL_HI);
}

/**
 * Draws a pivoted brushed-steel tension/pinch linkage arm behind a roller.
 */
function drawLinkageArm(
  cmd: RenderCommandBuffer,
  pivotX: number,
  pivotY: number,
  rollerX: number,
  rollerY: number
): void {
  cmd.drawLine(pivotX, pivotY, rollerX, rollerY, 5.0, WH_CHARCOAL_DEEP);
  cmd.drawLine(pivotX, pivotY, rollerX, rollerY, 3.0, WH_STEEL_DARK);
  cmd.fillCircle(pivotX, pivotY, 4.0, WH_GRAPHITE);
  cmd.strokeCircle(pivotX, pivotY, 4.0, 0.9, WH_STEEL_MID);
  cmd.fillCircle(pivotX - 0.4, pivotY - 0.4, 1.3, WH_STEEL_HI);
}

/**
 * Draws a machined steel tension/guide/capstan roller or vulcanized rubber pinch roller
 * with independent continuous angle and stationary upper-left studio highlight.
 */
function drawGuideRoller(
  cmd: RenderCommandBuffer,
  cx: number,
  cy: number,
  r: number,
  angleRad: number,
  pinchRubber: boolean = false
): void {
  cmd.fillCircle(cx + 1.1, cy + 2.0, r + 1.3, WH_CHARCOAL_DEEP);

  if (pinchRubber) {
    // Matte vulcanized rubber tire
    cmd.fillCircle(cx, cy, r, WH_RUBBER);
    cmd.fillCircle(cx, cy, r * 0.72, WH_RUBBER_CORE);
    cmd.drawArc(cx, cy, r - 0.9, 1.05 * Math.PI, 1.74 * Math.PI, 1.15, WH_RUBBER_HI);
    cmd.strokeCircle(cx, cy, r, 0.95, WH_CHARCOAL_DEEP);
    // Rotating subtle radial vulcanized mold mark on rubber sidewall
    const rca = Math.cos(angleRad);
    const rsa = Math.sin(angleRad);
    cmd.drawLine(
      cx + rca * (r * 0.50),
      cy + rsa * (r * 0.50),
      cx + rca * (r - 1.5),
      cy + rsa * (r - 1.5),
      1.15,
      WH_RUBBER_HI
    );
    // Inner steel hub bushing
    cmd.fillCircle(cx, cy, r * 0.44, WH_STEEL_DARK);
    cmd.strokeCircle(cx, cy, r * 0.44, 0.85, WH_STEEL);
  } else {
    // Precision machined steel roller / capstan
    cmd.fillCircle(cx, cy, r, WH_STEEL);
    cmd.strokeCircle(cx, cy, r * 0.72, 0.65, WH_STEEL_MID);
    cmd.drawArc(cx, cy, r - 0.8, 1.05 * Math.PI, 1.74 * Math.PI, 1.15, WH_STEEL_HI);
    cmd.strokeCircle(cx, cy, r, 0.95, WH_STEEL_DARK);
    // Rotating machined balance/index pinhole
    cmd.fillCircle(
      cx + Math.cos(angleRad) * (r * 0.60),
      cy + Math.sin(angleRad) * (r * 0.60),
      Math.max(0.95, r * 0.14),
      WH_CHARCOAL_DEEP
    );
    cmd.fillCircle(cx, cy, r * 0.34, WH_STEEL_DARK);
  }

  // Stationary central axle pin
  cmd.fillCircle(cx, cy, Math.max(1.3, r * 0.17), WH_STEEL_BORE);
  cmd.fillCircle(cx - 0.35, cy - 0.35, 0.55, WH_STEEL_HI);
}

/**
 * Draws the fixed electromagnetic Record / Erase head assembly on the head bridge.
 */
function drawRecordHead(
  cmd: RenderCommandBuffer,
  cx: number,
  tapeY: number
): void {
  const bw = 26;
  const topY = tapeY + 1.1;
  // Dark mounting block
  cmd.fillRoundedRect(cx - bw * 0.5 - 3, topY + 5, bw + 6, 25, 1.8, WH_CHARCOAL_DEEP);
  cmd.strokeRoundedRect(cx - bw * 0.5 - 3, topY + 5, bw + 6, 25, 1.8, 0.85, WH_DARK_BORDER);
  // Brushed-metal mu-metal shield
  cmd.fillRoundedRect(cx - bw * 0.5, topY + 2.2, bw, 15.5, 1.8, WH_STEEL_DARK);
  cmd.drawLine(cx - bw * 0.5 + 1.2, topY + 2.8, cx + bw * 0.5 - 1.2, topY + 2.8, 0.85, WH_STEEL);
  // Narrow polished tape-contact pole crown
  cmd.fillRect(cx - 8.5, topY, 17, 3.0, WH_STEEL_HI);
  // Fine dark magnetic gap + record index tick
  cmd.drawLine(cx, topY, cx, topY + 13, 1.0, WH_CHARCOAL_DEEP);
  cmd.fillRect(cx - 1.0, topY + 14.5, 2.0, 2.5, WH_ORANGE);
  // Azimuth adjustment micro-screws
  drawMountingScrew(cmd, cx - 9.0, topY + 11.5, 1.5, 0.5, true);
  drawMountingScrew(cmd, cx + 9.0, topY + 11.5, 1.5, 2.1, true);
  cmd.drawText('REC', cx, topY + 41, 7.5, WH_INK_LIGHT_MUTED, TEXT_ALIGN_CENTER, 1, 1);
}

/**
 * Draws an interactive precision electromagnetic playback head assembly (H1, H2, H3).
 * Synchronized directly with HEAD 1..3 selector switches; avoids large glowing borders.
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

  // Stationary generous interaction hit region
  hits.addRect(HIT_HEAD_BIT, HYDRA_PARAM_ACTIVE_HEADS, headBit, bx, by, bw, bh);

  const noseTopY = TAPE_RUN_Y + 1.1;
  const blockW = 42;
  const blockX = cx - blockW * 0.5;
  const blockY = noseTopY + 5.0;
  const blockH = 47.0;

  // Dark recessed mounting block (subtle hover cue only — zero glowing selection border)
  cmd.fillRoundedRect(blockX, blockY, blockW, blockH, 1.8, WH_CHARCOAL_DEEP);
  cmd.drawLine(blockX + 1, blockY + 0.8, blockX + blockW - 1, blockY + 0.8, 0.8, WH_GRAPHITE_LIGHT);
  cmd.strokeRoundedRect(
    blockX,
    blockY,
    blockW,
    blockH,
    1.8,
    hovered ? 1.15 : 0.85,
    hovered ? WH_ORANGE : active ? WH_GRAPHITE_LIGHT : WH_DARK_BORDER
  );

  // Brushed-metal outer case
  const shieldW = 28;
  const shieldH = 15.5;
  const shieldX = cx - shieldW * 0.5;
  const shieldY = noseTopY + 2.2;
  cmd.fillRoundedRect(
    shieldX,
    shieldY,
    shieldW,
    shieldH,
    1.8,
    active ? WH_STEEL : WH_STEEL_DARK
  );
  // Slight upper-edge metallic highlight & lower case bevel
  cmd.drawLine(
    shieldX + 1.2,
    shieldY + 0.8,
    shieldX + shieldW - 1.2,
    shieldY + 0.8,
    0.9,
    active ? WH_STEEL_HI : WH_STEEL_MID
  );
  cmd.drawLine(
    shieldX + 1.2,
    shieldY + shieldH - 0.6,
    shieldX + shieldW - 1.2,
    shieldY + shieldH - 0.6,
    0.85,
    WH_CHARCOAL_DEEP
  );

  // Narrow polished contact surface meeting the moving tape
  cmd.fillRect(cx - 9.0, noseTopY, 18.0, 2.9, active ? WH_STEEL_HI : WH_STEEL);
  // Fine dark magnetic gap hairline
  cmd.drawLine(cx, noseTopY, cx, shieldY + shieldH - 2.0, 1.1, WH_CHARCOAL_DEEP);
  // Restrained active orange alignment pip below gap
  if (active) {
    cmd.fillRect(cx - 4.5, shieldY + shieldH + 1.8, 9.0, 1.7, WH_ORANGE);
  }

  // Small azimuth / mounting screws on left and right ears of the shield
  drawMountingScrew(cmd, cx - 9.5, shieldY + 9.2, 1.55, 0.7, !active);
  drawMountingScrew(cmd, cx + 9.5, shieldY + 9.2, 1.55, 2.2, !active);

  // Small integrated amber jewel indicator lens
  drawLEDIndicator(cmd, cx + 13.5, blockY + 23.5, 2.15, active, WH_AMBER, WH_AMBER_DIM, true);

  // Clearly screen-printed H1, H2, H3 legend & delay tap ratio
  cmd.drawText(
    'H' + String(headNumber),
    cx - 3.5,
    blockY + 27.0,
    9.5,
    active ? WH_INK_LIGHT : WH_INK_LIGHT_MUTED,
    TEXT_ALIGN_CENTER,
    1,
    1
  );
  cmd.drawText(
    ratioText,
    cx,
    blockY + 40.5,
    7.4,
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

  // Deep recessed mechanical transport chamber
  drawRecessedBay(cmd, x, y, w, h, WH_DARK_BORDER);

  // Inner recessed sub-deck milled border
  cmd.strokeRect(x + 16, y + 36, w - 32, h - 56, 0.85, WH_GRAPHITE);

  // Four slotted corner mounting screws securing the transport sub-chassis
  const scOff = 12;
  drawMountingScrew(cmd, x + scOff, y + scOff, 3.1, 0.4, true);
  drawMountingScrew(cmd, x + w - scOff, y + scOff, 3.1, 2.1, true);
  drawMountingScrew(cmd, x + scOff, y + h - scOff, 3.1, 1.3, true);
  drawMountingScrew(cmd, x + w - scOff, y + h - scOff, 3.1, -0.5, true);

  // Concise studio top strip
  cmd.drawText('TAPE TRANSPORT', x + 26, y + 23, 9.5, WH_INK_LIGHT_MUTED, TEXT_ALIGN_LEFT, 1, 1);
  cmd.drawText('HT-300', x + 142, y + 23, 8.0, WH_WARM_GRAY, TEXT_ALIGN_LEFT, 0, 1);

  // Tactile miniature transport motor toggle switch (top-right inside bezel)
  const animBtnW = 74;
  const animBtnH = 19;
  const animBtnX = x + w - animBtnW - 22;
  const animBtnY = y + 9;
  hits.addRect(HIT_ANIM_TOGGLE, 0, 0, animBtnX, animBtnY, animBtnW, animBtnH);
  const hoverAnim = state.hoverKind === HIT_ANIM_TOGGLE;
  const animPaused = state.animationPaused !== 0;
  cmd.fillRoundedRect(animBtnX, animBtnY, animBtnW, animBtnH, 1.8, WH_CHARCOAL_DEEP);
  cmd.fillRoundedRect(
    animBtnX + 1.4,
    animBtnY + (animPaused ? 2.0 : 1.3),
    animBtnW - 2.8,
    animBtnH - 3.2,
    1.4,
    animPaused ? WH_CHARCOAL : WH_GRAPHITE_CAP
  );
  cmd.drawLine(
    animBtnX + 2.2,
    animBtnY + (animPaused ? 2.6 : 1.9),
    animBtnX + animBtnW - 2.2,
    animBtnY + (animPaused ? 2.6 : 1.9),
    0.75,
    WH_GRAPHITE_CAP_HI
  );
  cmd.strokeRoundedRect(
    animBtnX,
    animBtnY,
    animBtnW,
    animBtnH,
    1.8,
    0.95,
    hoverAnim ? WH_ORANGE : WH_DARK_BORDER
  );
  cmd.drawText(
    animPaused ? 'REELS: OFF' : 'REELS: ON',
    animBtnX + animBtnW * 0.5,
    animBtnY + 12.8,
    7.4,
    animPaused ? WH_WARM_GRAY : WH_AMBER,
    TEXT_ALIGN_CENTER,
    1,
    1
  );

  drawEngravedDivider(cmd, x + 22, y + 34, x + w - 22, y + 34, true);

  // Center Transport Telemetry Window (between the two reels)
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
  cmd.drawLine(statusX + 2, statusY + 2.5, statusX + statusW - 2, statusY + 2.5, 0.75, WH_GRAPHITE);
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
  let subTelemetry = 'SPEED ' + String(speedVal) + '%';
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
    subTelemetry = 'WARP ' + formatFixedNumber(warpSpeed, 2) + 'x';
  } else if (isReverse) {
    modeText = 'REVERSE';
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

  // Direction chevron / hold symbol
  const arrowY = statusY + 40;
  const arrowCx = statusX + statusW * 0.5;
  if (!isDisconnected && !isBypassed && !isFreeze) {
    const dir = isReverse && !isWarp ? -1 : 1;
    cmd.drawLine(arrowCx - 28, arrowY, arrowCx + 28, arrowY, 1.35, isWarp ? WH_AMBER : WH_ORANGE);
    const tipX = arrowCx + dir * 28;
    const pTri = cmd.beginPoly();
    cmd.pushPolyPoint(tipX, arrowY);
    cmd.pushPolyPoint(tipX - dir * 7.5, arrowY - 3.6);
    cmd.pushPolyPoint(tipX - dir * 7.5, arrowY + 3.6);
    cmd.fillPolygonRange(pTri, 3, isWarp ? WH_AMBER : WH_ORANGE);
  } else {
    cmd.fillRect(arrowCx - 6.5, arrowY - 4, 3.8, 8, isFreeze || isDisconnected ? WH_AMBER : WH_WARM_GRAY);
    cmd.fillRect(arrowCx + 2.7, arrowY - 4, 3.8, 8, isFreeze || isDisconnected ? WH_AMBER : WH_WARM_GRAY);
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

  // Fine tape-gauge calibration ticks above headblock run
  for (let tx = 296; tx <= 500; tx += 17) {
    const major = (tx - 296) % 68 === 0;
    cmd.drawLine(tx, TAPE_RUN_Y - 10.5, tx, TAPE_RUN_Y - (major ? 5.8 : 7.8), 0.8, WH_DARK_BORDER);
  }

  // Pivoted linkage arms behind tension rollers & opposing rubber pinch roller
  drawLinkageArm(cmd, 222, 266, 238, 248.0);
  drawLinkageArm(cmd, 570, 266, 554, 248.0);
  drawLinkageArm(cmd, 538, 286, 516, 268.8);

  // Bolted machined head-bridge mounting rail beneath the tape path
  cmd.fillRoundedRect(268, 262.0, 256, 7.2, 1.5, WH_GRAPHITE);
  cmd.drawLine(269, 262.6, 523, 262.6, 0.8, WH_STEEL_DARK);
  cmd.strokeRoundedRect(268, 262.0, 256, 7.2, 1.5, 0.9, WH_DARK_BORDER);
  drawMountingScrew(cmd, 275, 265.6, 2.0, 0.6, true);
  drawMountingScrew(cmd, 517, 265.6, 2.0, 2.2, true);

  // Precision Satin-Aluminum Supply & Take-Up Reels
  drawTapeReel(cmd, LEFT_REEL_CX, LEFT_REEL_CY, REEL_OUTER_R, SUPPLY_PACK_R, state.leftReelAngleRad);
  drawTapeReel(cmd, RIGHT_REEL_CX, RIGHT_REEL_CY, REEL_OUTER_R, TAKEUP_PACK_R, state.rightReelAngleRad);

  // Continuous Layered Iron-Oxide Magnetic Tape Path
  // Emerges tangentially at the outer flange perimeter from the r=56 supply pack,
  // wraps beneath left tension & guide rollers (y=257.5), contacts REC and H1..H3
  // polished crowns, threads cleanly through the capstan / pinch-roller nip, and
  // enters the right take-up reel tangentially toward the r=50 take-up pack.
  const pathStart = cmd.beginPoly();
  cmd.pushPolyPoint(209.6, 255.6);       // Supply flange rim tangent exit
  cmd.pushPolyPoint(238.0, TAPE_RUN_Y);  // Left tension roller bottom tangent
  cmd.pushPolyPoint(272.0, TAPE_RUN_Y);  // Left guide roller bottom tangent
  cmd.pushPolyPoint(516.0, TAPE_RUN_Y);  // Steel capstan / rubber pinch-roller nip
  cmd.pushPolyPoint(554.0, TAPE_RUN_Y);  // Right tension roller bottom tangent
  cmd.pushPolyPoint(580.8, 254.0);       // Take-up flange rim tangent entry

  // Layer 1: deep oxide brown backing & lower thickness edge (#39251C)
  cmd.strokePolylineRange(pathStart, 6, 4.4, WH_TAPE_DEEP_OXIDE);
  // Layer 2: mid iron-oxide ribbon body (#57392A)
  cmd.strokePolylineRange(pathStart, 6, 2.9, WH_TAPE_MID_OXIDE);
  // Layer 3: warm oxide surface sheen (#72503A)
  cmd.strokePolylineRange(pathStart, 6, 1.35, WH_TAPE_WARM_SURFACE);
  // Layer 4: controlled upper tape edge specular highlight (#916A4C)
  const hiStart = cmd.beginPoly();
  cmd.pushPolyPoint(209.6, 254.5);
  cmd.pushPolyPoint(238.0, TAPE_RUN_Y - 1.15);
  cmd.pushPolyPoint(554.0, TAPE_RUN_Y - 1.15);
  cmd.pushPolyPoint(580.8, 252.9);
  cmd.strokePolylineRange(hiStart, 4, 0.85, WH_TAPE_CONTROLLED_HI);

  // Subtle oxide motion cues traveling at exact linear tape velocity along straight run
  if (!isDisconnected && !isBypassed && !isFreeze) {
    const dashStep = 24;
    const spanStart = 280;
    const spanEnd = 508;
    const off = state.tapeDashOffset % dashStep;
    for (let dx = spanStart + off; dx < spanEnd - 6; dx += dashStep) {
      cmd.drawLine(dx, TAPE_RUN_Y - 0.2, dx + 5.5, TAPE_RUN_Y - 0.2, 1.0, WH_TAPE_CONTROLLED_HI);
    }
  }

  // Coherent Independently Integrated Rollers, Steel Capstan & Opposing Rubber Pinch Roller
  drawGuideRoller(cmd, 238, 248.0, LEFT_TENSION_ROLLER_R, state.leftTensionRollerAngleRad, false);
  drawGuideRoller(cmd, 272, 252.0, GUIDE_ROLLER_R, state.guideRollerAngleRad, false);
  drawGuideRoller(cmd, 516, 252.0, CAPSTAN_R, state.capstanAngleRad, false);
  drawGuideRoller(cmd, 516, 268.8, PINCH_ROLLER_R, state.pinchRollerAngleRad, true);
  drawGuideRoller(cmd, 554, 248.0, RIGHT_TENSION_ROLLER_R, state.rightTensionRollerAngleRad, false);

  // Fixed Electromagnetic Record Head
  drawRecordHead(cmd, 306, TAPE_RUN_Y);

  // Three Interactive Electromagnetic Playback Heads (H1, H2, H3)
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

  // Concise transport deck footer legends
  cmd.drawText(
    musical ? 'MUSICAL GRID' : 'FREE RATIO',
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
      ? 'REV BUFFER LIMIT'
      : isDisconnected
      ? 'DRY PASSTHROUGH'
      : isStandby
      ? 'STANDBY'
      : '3-HEAD TAPE PATH';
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

  // Preserve unused-variable-free clarity for WH_REEL_RIM import compatibility
  void WH_REEL_RIM;
}
