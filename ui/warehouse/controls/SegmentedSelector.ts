/**
 * Warehouse UI Kit — Segmented Mechanical Selector Rail (M1.2.1)
 *
 * Family D: Shared recessed mounting rail housing individual low-profile
 * rectangular selector caps with subtle separators, restrained physical depth,
 * and independent processing-enabled indicator lenses where relevant.
 */

import { drawLEDIndicator } from '../primitives/Indicators';
import {
  RenderCommandBuffer,
  TEXT_ALIGN_CENTER,
} from '../rendering/RenderCommandBuffer';
import {
  WH_AMBER_DIM,
  WH_CAVITY_BEZEL,
  WH_CAVITY_INNER,
  WH_CAVITY_LIP_HI,
  WH_CAVITY_LIP_SHADE,
  WH_CREAM_CAP,
  WH_CREAM_CAP_HI,
  WH_CREAM_CAP_HOVER,
  WH_CREAM_SIDEWALL,
  WH_DARK_BORDER,
  WH_GRAPHITE_CAP,
  WH_GRAPHITE_CAP_HI,
  WH_GRAPHITE_CAP_HOVER,
  WH_GRAPHITE_SIDEWALL,
  WH_INK_BLACK,
  WH_INK_LIGHT,
  WH_INK_LIGHT_MUTED,
  WH_INK_MUTED,
  WH_ORANGE,
  WH_RADIUS_CONTROL,
} from '../theme/WarehouseTheme';

export function drawSegmentedTrack(
  cmd: RenderCommandBuffer,
  x: number,
  y: number,
  w: number,
  h: number,
  darkVariant: boolean = false
): void {
  if (!darkVariant) {
    cmd.drawLine(x - 0.5, y - 0.8, x + w + 0.5, y - 0.8, 0.9, WH_CAVITY_LIP_SHADE);
    cmd.drawLine(x, y + h + 0.9, x + w + 0.8, y + h + 0.9, 0.95, WH_CAVITY_LIP_HI);
  }
  cmd.fillRoundedRect(x, y, w, h, WH_RADIUS_CONTROL, WH_CAVITY_INNER);
  cmd.strokeRoundedRect(
    x,
    y,
    w,
    h,
    WH_RADIUS_CONTROL,
    0.95,
    darkVariant ? WH_DARK_BORDER : WH_CAVITY_BEZEL
  );
}

export function drawSegmentedOption(
  cmd: RenderCommandBuffer,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  selected: boolean,
  hovered: boolean,
  fontSize: number = 9.0,
  darkVariant: boolean = false,
  ledColor: number = 0,
  showInactiveLens: boolean = false
): void {
  // Subtle separator gap between individual rectangular caps inside shared rail
  const padX = 1.6;
  const rx = x + padX;
  const rw = w - padX * 2.0;
  const travelY = selected ? 0.8 : 0.0;
  const sideH = selected ? 0.7 : 1.5;
  const ry = y + 1.6 + travelY;
  const faceH = h - 3.2 - 1.5;
  const capR = 1.4;

  if (selected) {
    cmd.fillRoundedRect(rx, ry, rw, faceH + sideH, capR, WH_GRAPHITE_SIDEWALL);
    cmd.fillRoundedRect(
      rx,
      ry,
      rw,
      faceH,
      capR,
      hovered ? WH_GRAPHITE_CAP_HOVER : WH_GRAPHITE_CAP
    );
    cmd.drawLine(rx + 1, ry + 0.7, rx + rw - 1, ry + 0.7, 0.8, WH_GRAPHITE_CAP_HI);
    // Restrained bottom orange selection bar (distinct from round DSP-enabled lens)
    cmd.fillRect(rx + 4, ry + faceH - 2.1, rw - 8, 1.7, WH_ORANGE);
  } else {
    const sideCol = darkVariant ? WH_GRAPHITE_SIDEWALL : WH_CREAM_SIDEWALL;
    const faceCol = darkVariant
      ? hovered
        ? WH_GRAPHITE_CAP_HOVER
        : WH_GRAPHITE_CAP
      : hovered
      ? WH_CREAM_CAP_HOVER
      : WH_CREAM_CAP;
    const hiCol = darkVariant ? WH_GRAPHITE_CAP_HI : WH_CREAM_CAP_HI;
    cmd.fillRoundedRect(rx, ry, rw, faceH + sideH, capR, sideCol);
    cmd.fillRoundedRect(rx, ry, rw, faceH, capR, faceCol);
    cmd.drawLine(rx + 1, ry + 0.7, rx + rw - 1, ry + 0.7, 0.85, hiCol);
    if (hovered) {
      cmd.strokeRoundedRect(rx, ry, rw, faceH, capR, 0.85, WH_ORANGE);
    }
  }

  const faceCy = ry + faceH * 0.5 - (selected ? 0.3 : 0.0);
  const isLit = ledColor !== 0;
  const hasLens = isLit || showInactiveLens;
  if (hasLens) {
    const lx = rx + 8.5;
    drawLEDIndicator(
      cmd,
      lx,
      faceCy,
      1.95,
      isLit,
      ledColor,
      WH_AMBER_DIM,
      selected || darkVariant
    );
  }

  const txtCol = selected
    ? WH_INK_LIGHT
    : darkVariant
    ? hovered
      ? WH_INK_LIGHT
      : WH_INK_LIGHT_MUTED
    : hovered
    ? WH_INK_BLACK
    : WH_INK_MUTED;

  const tx = hasLens ? x + w * 0.5 + 4.5 : x + w * 0.5;
  cmd.drawText(label, tx, faceCy + fontSize * 0.35, fontSize, txtCol, TEXT_ALIGN_CENTER, 1, 0);
}
