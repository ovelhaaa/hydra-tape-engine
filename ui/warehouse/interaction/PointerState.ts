/**
 * Warehouse UI Kit — Pointer Modifiers, Validation & Drag Scaling
 *
 * Adapted from MORSE GeaPanel (`ovelhaaa/morse`, experiments/geastack-ui/src/geapanel/PointerState.ts).
 * Decoupled from browser/DOM/VSTGUI events for full GeaStack portability.
 */

export const POINTER_MOD_NONE = 0;
export const POINTER_MOD_SHIFT = 1;
export const POINTER_MOD_ALT = 2;
export const POINTER_MOD_DOUBLE_CLICK = 4;
export const POINTER_MOD_RIGHT_OR_CTRL = 8;

// Portable keyboard codes & modifiers (shared Web + Native VSTGUI)
export const KEY_MOD_NONE = 0;
export const KEY_MOD_SHIFT = 1;
export const KEY_MOD_CTRL = 2;
export const KEY_MOD_ALT = 4;
export const KEY_MOD_META = 8;

export const KEY_BACKSPACE = 8;
export const KEY_TAB = 9;
export const KEY_ENTER = 13;
export const KEY_ESCAPE = 27;
export const KEY_DELETE = 127;

export const MAX_VALID_POINTER_ABS = 8192.0;

export function hasPointerModifier(modifiers: number, flag: number): boolean {
  return (modifiers & flag) !== 0;
}

export function isValidPointerCoord(x: number, y: number): boolean {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
  if (Math.abs(x) > MAX_VALID_POINTER_ABS || Math.abs(y) > MAX_VALID_POINTER_ABS) return false;
  if (x <= -999.0 && y <= -999.0) return false;
  return true;
}

export function computeVerticalDragDeltaNorm(
  dyPixels: number,
  baseSensitivityPx: number,
  isFine: boolean
): number {
  if (!Number.isFinite(dyPixels) || baseSensitivityPx <= 0.0) return 0.0;
  const clampedDy = dyPixels < -400.0 ? -400.0 : dyPixels > 400.0 ? 400.0 : dyPixels;
  const sens = isFine ? baseSensitivityPx * 4.0 : baseSensitivityPx;
  // Dragging UP (negative dy) increases normalized value
  return -clampedDy / sens;
}

export function computeWheelDeltaNorm(
  wheelDeltaY: number,
  isFine: boolean
): number {
  if (!Number.isFinite(wheelDeltaY) || wheelDeltaY === 0.0) return 0.0;
  const dir = wheelDeltaY < 0 ? 1.0 : -1.0;
  return dir * (isFine ? 0.005 : 0.025);
}

/**
 * Maps physical/client coordinates in a scaled viewport back to logical
 * editor coordinates (e.g. 1200x760). Returns -10000 on invalid inputs.
 */
export function clientToLogicalCoord(
  clientPos: number,
  rectOrigin: number,
  rectExtent: number,
  logicalExtent: number
): number {
  if (
    !Number.isFinite(clientPos) ||
    !Number.isFinite(rectOrigin) ||
    !Number.isFinite(rectExtent) ||
    !Number.isFinite(logicalExtent) ||
    rectExtent <= 0.0
  ) {
    return -10000.0;
  }
  return ((clientPos - rectOrigin) / rectExtent) * logicalExtent;
}
