/**
 * Warehouse UI Kit — Mechanical Pushbutton & Latching Switch Family (M1.2.1)
 *
 * Original Warehouse Plugins layered electromechanical switch architecture
 * inspired by 1970s broadcast consoles, tape recorder transport switches,
 * and laboratory instrument selectors:
 *   1. Recessed mounting cavity with machined outer chamfer
 *   2. Dark inner contact shadow & thin mechanical bezel
 *   3. Lower molded button body with visible 3D lower side wall (skirt)
 *   4. Raised molded upper cap surface (Cream, Graphite Latching, or Orange)
 *   5. Upper-left edge highlight & lower-right edge shading
 *   6. Subtle physical travel (1.1 px latched, 1.8 px pressed) compressing the
 *      lower side wall and contact shadow while keeping the hit region stationary
 *   7. Screen-printed legend & integrated translucent amber indicator lens
 */

import { drawLEDIndicator } from '../primitives/Indicators';
import {
  RenderCommandBuffer,
  TEXT_ALIGN_CENTER,
} from '../rendering/RenderCommandBuffer';
import {
  WH_AMBER,
  WH_AMBER_DIM,
  WH_CAVITY_BEZEL,
  WH_CAVITY_CONTACT,
  WH_CAVITY_INNER,
  WH_CAVITY_LIP_HI,
  WH_CAVITY_LIP_SHADE,
  WH_CHARCOAL_DEEP,
  WH_CREAM_CAP,
  WH_CREAM_CAP_DISABLED,
  WH_CREAM_CAP_HI,
  WH_CREAM_CAP_HOVER,
  WH_CREAM_CAP_PRESSED,
  WH_CREAM_CAP_SHADE,
  WH_CREAM_SIDEWALL,
  WH_CREAM_SIDEWALL_DARK,
  WH_DARK_BORDER,
  WH_GRAPHITE_CAP,
  WH_GRAPHITE_CAP_HI,
  WH_GRAPHITE_CAP_HOVER,
  WH_GRAPHITE_CAP_PRESSED,
  WH_GRAPHITE_CAP_SHADE,
  WH_GRAPHITE_SIDEWALL,
  WH_INK_BLACK,
  WH_INK_DISABLED,
  WH_INK_LIGHT,
  WH_INK_LIGHT_MUTED,
  WH_INK_MUTED,
  WH_ORANGE,
  WH_ORANGE_CAP_HI,
  WH_ORANGE_CAP_SHADE,
  WH_ORANGE_HOVER,
  WH_ORANGE_MUTED,
  WH_ORANGE_SIDEWALL,
  WH_PANEL_HOVER,
  WH_PANEL_SUB,
  WH_RADIUS_CONTROL,
} from '../theme/WarehouseTheme';

function drawSwitchCavity(
  cmd: RenderCommandBuffer,
  x: number,
  y: number,
  w: number,
  h: number,
  darkChassis: boolean
): void {
  if (!darkChassis) {
    // Machined aluminum cutout bevel: upper-left shaded lip, lower-right bright catch
    cmd.drawLine(x - 0.5, y - 0.8, x + w + 0.5, y - 0.8, 1.0, WH_CAVITY_LIP_SHADE);
    cmd.drawLine(x - 0.8, y - 0.5, x - 0.8, y + h, 1.0, WH_CAVITY_LIP_SHADE);
    cmd.drawLine(x, y + h + 0.9, x + w + 0.9, y + h + 0.9, 1.0, WH_CAVITY_LIP_HI);
    cmd.drawLine(x + w + 0.9, y, x + w + 0.9, y + h + 0.9, 1.0, WH_CAVITY_LIP_HI);
  }
  // Recessed dark mounting cavity & thin mechanical bezel
  cmd.fillRoundedRect(x, y, w, h, WH_RADIUS_CONTROL, WH_CAVITY_INNER);
  cmd.strokeRoundedRect(
    x,
    y,
    w,
    h,
    WH_RADIUS_CONTROL,
    0.95,
    darkChassis ? WH_DARK_BORDER : WH_CAVITY_BEZEL
  );
}

/**
 * Latching electromechanical toggle switch:
 *  - Inactive -> Family A: Cream Industrial Button (or dark secondary cap if darkVariant)
 *  - Engaged  -> Family B: Graphite Latching Button (recessed travel, illuminated
 *                amber lens, cream legend, and restrained identification tally mark)
 */
export function drawToggleButton(
  cmd: RenderCommandBuffer,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  active: boolean,
  hovered: boolean,
  pressed: boolean,
  accentColor: number = WH_ORANGE,
  fontSize: number = 9.5,
  darkVariant: boolean = false,
  showLed: boolean = true,
  disabled: boolean = false
): void {
  drawSwitchCavity(cmd, x, y, w, h, darkVariant);

  // Subtle physical actuation travel (stationary hit box [x, y, w, h])
  const compact = h <= 32;
  const baseSideWall = compact ? 2.1 : 2.6;
  let travelY = 0.0;
  let sideWallH = baseSideWall;
  if (pressed && !disabled) {
    travelY = compact ? 1.4 : 1.8;
    sideWallH = 0.7;
  } else if (active) {
    travelY = compact ? 0.9 : 1.15;
    sideWallH = compact ? 1.1 : 1.35;
  }

  const insetX = 2.2;
  const capX = x + insetX;
  const capW = w - insetX * 2.0;
  const capY = y + 1.8 + travelY;
  const faceH = h - 3.6 - baseSideWall - 0.8;
  const capR = 1.8;

  // Inner contact shadow at bottom of cavity (compresses when pressed/latched)
  if (!pressed) {
    cmd.fillRect(capX + 0.5, capY + faceH + sideWallH, capW - 1.0, active ? 0.8 : 1.3, WH_CAVITY_CONTACT);
  }

  let capFill: number;
  let sideFill: number;
  let hiCol: number;
  let shadeCol: number;
  let textCol: number;

  if (disabled) {
    capFill = darkVariant ? WH_GRAPHITE_CAP : WH_CREAM_CAP_DISABLED;
    sideFill = darkVariant ? WH_GRAPHITE_SIDEWALL : WH_CREAM_SIDEWALL;
    hiCol = darkVariant ? WH_DARK_BORDER : WH_CREAM_CAP_SHADE;
    shadeCol = darkVariant ? WH_CHARCOAL_DEEP : WH_CREAM_SIDEWALL_DARK;
    textCol = WH_INK_DISABLED;
  } else if (active) {
    // Family B: Graphite Latching Switch
    capFill = pressed
      ? WH_GRAPHITE_CAP_PRESSED
      : hovered
      ? WH_GRAPHITE_CAP_HOVER
      : WH_GRAPHITE_CAP;
    sideFill = WH_GRAPHITE_SIDEWALL;
    hiCol = WH_GRAPHITE_CAP_HI;
    shadeCol = WH_GRAPHITE_CAP_SHADE;
    textCol = WH_INK_LIGHT;
  } else if (darkVariant) {
    capFill = pressed
      ? WH_GRAPHITE_CAP_PRESSED
      : hovered
      ? WH_GRAPHITE_CAP_HOVER
      : WH_GRAPHITE_CAP;
    sideFill = WH_GRAPHITE_SIDEWALL;
    hiCol = WH_GRAPHITE_CAP_HI;
    shadeCol = WH_GRAPHITE_CAP_SHADE;
    textCol = hovered ? WH_INK_LIGHT : WH_INK_LIGHT_MUTED;
  } else {
    // Family A: Cream Industrial Switch
    capFill = pressed
      ? WH_CREAM_CAP_PRESSED
      : hovered
      ? WH_CREAM_CAP_HOVER
      : WH_CREAM_CAP;
    sideFill = WH_CREAM_SIDEWALL;
    hiCol = WH_CREAM_CAP_HI;
    shadeCol = WH_CREAM_CAP_SHADE;
    textCol = WH_INK_BLACK;
  }

  // Lower button body + visible lower side wall
  cmd.fillRoundedRect(capX, capY, capW, faceH + sideWallH, capR, sideFill);

  // Raised molded upper cap surface
  cmd.fillRoundedRect(capX, capY, capW, faceH, capR, capFill);

  // Upper-left edge highlight & lower-right edge shading on the cap face
  cmd.drawLine(capX + 1.2, capY + 0.8, capX + capW - 1.2, capY + 0.8, 0.95, hiCol);
  cmd.drawLine(capX + 0.8, capY + 1.2, capX + 0.8, capY + faceH - 1.2, 0.85, hiCol);
  cmd.drawLine(capX + 1.2, capY + faceH - 0.6, capX + capW - 1.2, capY + faceH - 0.6, 0.95, shadeCol);

  // Subtle hover cue on cap rim without glowing web outline
  if (hovered && !disabled) {
    cmd.strokeRoundedRect(capX, capY, capW, faceH, capR, 0.9, accentColor);
  }

  // Restrained functional identification marking on latched switches (right-edge tally pip)
  if (active && !disabled) {
    const pipH = Math.max(8.0, faceH - 11.0);
    const pipY = capY + (faceH - pipH) * 0.5;
    cmd.fillRect(capX + capW - 5.2, pipY, 2.2, pipH, accentColor);
  }

  // Integrated translucent amber indicator lens (travels with cap surface)
  const faceCy = capY + faceH * 0.5;
  if (showLed) {
    const ledX = capX + (compact ? 10.5 : 11.5);
    const lensR = compact ? 2.35 : 2.65;
    drawLEDIndicator(
      cmd,
      ledX,
      faceCy,
      lensR,
      active && !disabled,
      WH_AMBER,
      WH_AMBER_DIM,
      active || darkVariant
    );
  }

  // Screen-printed legend aligned precisely to the moving cap face
  const textX = showLed ? x + w * 0.5 + 5.0 : x + w * 0.5;
  const textY = faceCy + fontSize * 0.35;
  cmd.drawText(label, textX, textY, fontSize, textCol, TEXT_ALIGN_CENTER, 1, 0);
}

/**
 * Momentary electromechanical pushbutton:
 *  - primary=true  -> Family C: Orange Performance Button (TAP TEMPO)
 *  - primary=false -> Family A: Cream Momentary Industrial Switch
 */
export function drawPushButton(
  cmd: RenderCommandBuffer,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  hovered: boolean,
  pressed: boolean,
  primary: boolean = false,
  fontSize: number = 10.0
): void {
  drawSwitchCavity(cmd, x, y, w, h, false);

  const baseSideWall = 3.0;
  const travelY = pressed ? 2.0 : 0.0;
  const sideWallH = pressed ? 0.8 : baseSideWall;

  const insetX = 2.2;
  const capX = x + insetX;
  const capW = w - insetX * 2.0;
  const capY = y + 1.8 + travelY;
  const faceH = h - 3.6 - baseSideWall - 0.8;
  const capR = 1.8;

  if (!pressed) {
    cmd.fillRect(capX + 0.5, capY + faceH + sideWallH, capW - 1.0, 1.4, WH_CAVITY_CONTACT);
  }

  const capFill = primary
    ? pressed
      ? WH_ORANGE_MUTED
      : hovered
      ? WH_ORANGE_HOVER
      : WH_ORANGE
    : pressed
    ? WH_CREAM_CAP_PRESSED
    : hovered
    ? WH_CREAM_CAP_HOVER
    : WH_CREAM_CAP;

  const sideFill = primary ? WH_ORANGE_SIDEWALL : WH_CREAM_SIDEWALL;
  const hiCol = primary ? WH_ORANGE_CAP_HI : WH_CREAM_CAP_HI;
  const shadeCol = primary ? WH_ORANGE_CAP_SHADE : WH_CREAM_CAP_SHADE;
  const textCol = primary ? WH_INK_LIGHT : WH_INK_BLACK;

  // Lower body + visible side wall
  cmd.fillRoundedRect(capX, capY, capW, faceH + sideWallH, capR, sideFill);
  // Upper molded cap face
  cmd.fillRoundedRect(capX, capY, capW, faceH, capR, capFill);

  // Upper-left edge highlight & lower-right edge shading
  cmd.drawLine(capX + 1.2, capY + 0.9, capX + capW - 1.2, capY + 0.9, 1.0, hiCol);
  cmd.drawLine(capX + 0.9, capY + 1.2, capX + 0.9, capY + faceH - 1.2, 0.9, hiCol);
  cmd.drawLine(capX + 1.2, capY + faceH - 0.7, capX + capW - 1.2, capY + faceH - 0.7, 1.0, shadeCol);

  // Tactile molded actuator end-ribs on primary performance paddle
  if (primary && capW >= 80) {
    const ribTop = capY + 6.5;
    const ribBot = capY + faceH - 6.5;
    cmd.drawLine(capX + 8.0, ribTop, capX + 8.0, ribBot, 1.0, shadeCol);
    cmd.drawLine(capX + 9.2, ribTop, capX + 9.2, ribBot, 0.8, hiCol);
    cmd.drawLine(capX + capW - 9.2, ribTop, capX + capW - 9.2, ribBot, 1.0, shadeCol);
    cmd.drawLine(capX + capW - 8.0, ribTop, capX + capW - 8.0, ribBot, 0.8, hiCol);
  }

  const faceCy = capY + faceH * 0.5;
  cmd.drawText(
    label,
    x + w * 0.5,
    faceCy + fontSize * 0.35,
    fontSize,
    textCol,
    TEXT_ALIGN_CENTER,
    1,
    0
  );
}

export function drawSubtleActionButton(
  cmd: RenderCommandBuffer,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  hovered: boolean,
  active: boolean = false,
  fontSize: number = 8.5
): void {
  const fill = active ? WH_GRAPHITE_CAP : hovered ? WH_PANEL_HOVER : WH_PANEL_SUB;
  const border = active || hovered ? WH_ORANGE : WH_CAVITY_BEZEL;
  const textCol = active ? WH_INK_LIGHT : hovered ? WH_INK_BLACK : WH_INK_MUTED;
  cmd.fillRoundedRect(x, y, w, h, WH_RADIUS_CONTROL, fill);
  cmd.strokeRoundedRect(x, y, w, h, WH_RADIUS_CONTROL, 0.95, border);
  cmd.drawText(
    label,
    x + w * 0.5,
    y + h * 0.5 + fontSize * 0.35,
    fontSize,
    textCol,
    TEXT_ALIGN_CENTER,
    1,
    1
  );
}
