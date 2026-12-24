/**
 * HYDRA — Canonical Parameter Catalog, Normalization & Value Formatting
 *
 * Preserves the exact web host & presetSerialization.js parameter ranges and
 * defaults without altering any DSP behavior. Pure portable TypeScript (zero DOM).
 */

import {
  formatFixedNumber,
  PARAM_KIND_BITMASK,
  PARAM_KIND_BOOLEAN,
  PARAM_KIND_CONTINUOUS,
  PARAM_KIND_INTEGER,
  ParameterDescriptor,
} from '../../warehouse/core/ParameterModel';
import {
  HYDRA_HEAD_BIT_1,
  HYDRA_HEAD_BIT_2,
  HYDRA_HEAD_BIT_3,
  HYDRA_PARAM_ACTIVE_HEADS,
  HYDRA_PARAM_AZIMUTH,
  HYDRA_PARAM_BPM,
  HYDRA_PARAM_COUNT,
  HYDRA_PARAM_DELAY_ACTIVE,
  HYDRA_PARAM_DELAY_MS,
  HYDRA_PARAM_DELAY_WET,
  HYDRA_PARAM_DRIVE,
  HYDRA_PARAM_DROPOUT,
  HYDRA_PARAM_DRY_WET,
  HYDRA_PARAM_FEEDBACK,
  HYDRA_PARAM_FLUTTER_DEPTH,
  HYDRA_PARAM_FLUTTER_RATE,
  HYDRA_PARAM_FREEZE,
  HYDRA_PARAM_GUITAR_FOCUS,
  HYDRA_PARAM_HEAD_BUMP,
  HYDRA_PARAM_HEADS_MUSICAL,
  HYDRA_PARAM_NOISE,
  HYDRA_PARAM_PING_PONG,
  HYDRA_PARAM_RESET,
  HYDRA_PARAM_REVERSE,
  HYDRA_PARAM_REVERSE_DIVISION,
  HYDRA_PARAM_REVERSE_MODE,
  HYDRA_PARAM_REVERSE_SMEAR,
  HYDRA_PARAM_SPRING,
  HYDRA_PARAM_SPRING_DAMPING,
  HYDRA_PARAM_SPRING_DECAY,
  HYDRA_PARAM_SPRING_MIX,
  HYDRA_PARAM_TAPE_AGE,
  HYDRA_PARAM_TAPE_SPEED,
  HYDRA_PARAM_TONE,
  HYDRA_PARAM_WARP_ACTIVE,
  HYDRA_PARAM_WARP_FEEDBACK,
  HYDRA_PARAM_WARP_GRAIN_MS,
  HYDRA_PARAM_WARP_MODE,
  HYDRA_PARAM_WARP_SPEED,
  HYDRA_PARAM_WARP_STEREO,
  HYDRA_PARAM_WOW_DEPTH,
  HYDRA_PARAM_WOW_RATE,
} from './HydraParamIds';

export function buildHydraParamCatalog(): ParameterDescriptor[] {
  const list: ParameterDescriptor[] = [
    new ParameterDescriptor(HYDRA_PARAM_FLUTTER_DEPTH, 'flutterDepth', 'FLUTTER', '%', 0, 45, 14, 0.5, PARAM_KIND_CONTINUOUS, 1),
    new ParameterDescriptor(HYDRA_PARAM_WOW_DEPTH, 'wowDepth', 'WOW', '%', 0, 35, 10, 0.5, PARAM_KIND_CONTINUOUS, 1),
    new ParameterDescriptor(HYDRA_PARAM_DROPOUT, 'dropoutSeverity', 'DROPOUT', '%', 0, 40, 5, 0.5, PARAM_KIND_CONTINUOUS, 1),
    new ParameterDescriptor(HYDRA_PARAM_DRIVE, 'drive', 'DRIVE', '%', 0, 100, 40, 0.5, PARAM_KIND_CONTINUOUS, 0),
    new ParameterDescriptor(HYDRA_PARAM_NOISE, 'noise', 'HISS', '%', 0, 100, 30, 0.5, PARAM_KIND_CONTINUOUS, 0),
    new ParameterDescriptor(HYDRA_PARAM_TAPE_SPEED, 'tapeSpeed', 'SPEED', '%', 0, 100, 50, 0.5, PARAM_KIND_CONTINUOUS, 0),
    new ParameterDescriptor(HYDRA_PARAM_TAPE_AGE, 'tapeAge', 'AGE', '%', 0, 100, 40, 0.5, PARAM_KIND_CONTINUOUS, 0),
    new ParameterDescriptor(HYDRA_PARAM_HEAD_BUMP, 'headBumpAmount', 'HEAD BUMP', '%', 0, 100, 30, 0.5, PARAM_KIND_CONTINUOUS, 0),
    new ParameterDescriptor(HYDRA_PARAM_AZIMUTH, 'azimuthError', 'AZIMUTH', '%', 0, 100, 10, 0.5, PARAM_KIND_CONTINUOUS, 0),
    new ParameterDescriptor(HYDRA_PARAM_FLUTTER_RATE, 'flutterRate', 'FLUT RATE', 'Hz', 0.1, 20.0, 6.0, 0.1, PARAM_KIND_CONTINUOUS, 1),
    new ParameterDescriptor(HYDRA_PARAM_WOW_RATE, 'wowRate', 'WOW RATE', 'Hz', 0.1, 5.0, 0.8, 0.05, PARAM_KIND_CONTINUOUS, 2),
    new ParameterDescriptor(HYDRA_PARAM_DELAY_ACTIVE, 'delayActive', 'ECHO', '', 0, 1, 1, 1, PARAM_KIND_BOOLEAN, 0),
    new ParameterDescriptor(HYDRA_PARAM_DELAY_MS, 'delayTimeMs', 'TIME', 'ms', 10, 2000, 500, 1, PARAM_KIND_CONTINUOUS, 0),
    new ParameterDescriptor(HYDRA_PARAM_FEEDBACK, 'feedback', 'FEEDBACK', '%', 0, 100, 40, 0.5, PARAM_KIND_CONTINUOUS, 0),
    new ParameterDescriptor(HYDRA_PARAM_DRY_WET, 'dryWet', 'MIX', '%', 0, 100, 50, 0.5, PARAM_KIND_CONTINUOUS, 0),
    new ParameterDescriptor(HYDRA_PARAM_DELAY_WET, 'delayWet', 'ECHO LVL', '%', 0, 100, 50, 0.5, PARAM_KIND_CONTINUOUS, 0),
    new ParameterDescriptor(HYDRA_PARAM_ACTIVE_HEADS, 'activeHeads', 'HEADS', '', 1, 7, 4, 1, PARAM_KIND_BITMASK, 0),
    new ParameterDescriptor(HYDRA_PARAM_BPM, 'bpm', 'BPM', 'BPM', 30, 300, 120, 1, PARAM_KIND_CONTINUOUS, 0),
    new ParameterDescriptor(HYDRA_PARAM_HEADS_MUSICAL, 'headsMusical', 'GRID SYNC', '', 0, 1, 0, 1, PARAM_KIND_BOOLEAN, 0),
    new ParameterDescriptor(HYDRA_PARAM_GUITAR_FOCUS, 'guitarFocus', 'GTR FOCUS', '', 0, 1, 0, 1, PARAM_KIND_BOOLEAN, 0),
    new ParameterDescriptor(HYDRA_PARAM_TONE, 'tone', 'TONE', '%', 0, 100, 50, 0.5, PARAM_KIND_CONTINUOUS, 0),
    new ParameterDescriptor(HYDRA_PARAM_PING_PONG, 'pingPong', 'PING-PONG', '', 0, 1, 0, 1, PARAM_KIND_BOOLEAN, 0),
    new ParameterDescriptor(HYDRA_PARAM_FREEZE, 'freeze', 'FREEZE', '', 0, 1, 0, 1, PARAM_KIND_BOOLEAN, 0),
    new ParameterDescriptor(HYDRA_PARAM_REVERSE, 'reverse', 'REVERSE', '', 0, 1, 0, 1, PARAM_KIND_BOOLEAN, 0),
    new ParameterDescriptor(HYDRA_PARAM_REVERSE_SMEAR, 'reverseSmear', 'SMEAR', '', 0, 1, 0, 1, PARAM_KIND_BOOLEAN, 0),
    new ParameterDescriptor(HYDRA_PARAM_SPRING, 'spring', 'SPRING', '', 0, 1, 0, 1, PARAM_KIND_BOOLEAN, 0),
    new ParameterDescriptor(HYDRA_PARAM_SPRING_DECAY, 'springDecay', 'DECAY', '%', 0, 100, 60, 0.5, PARAM_KIND_CONTINUOUS, 0),
    new ParameterDescriptor(HYDRA_PARAM_SPRING_DAMPING, 'springDamping', 'DAMPING', '%', 0, 100, 45, 0.5, PARAM_KIND_CONTINUOUS, 0),
    new ParameterDescriptor(HYDRA_PARAM_SPRING_MIX, 'springMix', 'SPG MIX', '%', 0, 100, 50, 0.5, PARAM_KIND_CONTINUOUS, 0),
    new ParameterDescriptor(HYDRA_PARAM_RESET, 'reset', 'RESET', '', 0, 1, 0, 1, PARAM_KIND_BOOLEAN, 0),
    new ParameterDescriptor(HYDRA_PARAM_WARP_ACTIVE, 'warpActive', 'WARP', '', 0, 1, 0, 1, PARAM_KIND_BOOLEAN, 0),
    new ParameterDescriptor(HYDRA_PARAM_WARP_SPEED, 'warpSpeed', 'WRP SPD', 'x', 0.0, 2.0, 1.0, 0.01, PARAM_KIND_CONTINUOUS, 2),
    new ParameterDescriptor(HYDRA_PARAM_WARP_GRAIN_MS, 'warpGrainMs', 'GRAIN', 'ms', 20, 400, 80, 1, PARAM_KIND_CONTINUOUS, 0),
    new ParameterDescriptor(HYDRA_PARAM_WARP_STEREO, 'warpStereo', 'STEREO', '%', 0.0, 1.0, 0.5, 0.01, PARAM_KIND_CONTINUOUS, 0),
    new ParameterDescriptor(HYDRA_PARAM_WARP_FEEDBACK, 'warpFeedback', 'WRP FB', '%', 0, 100, 0, 0.5, PARAM_KIND_CONTINUOUS, 0),
    new ParameterDescriptor(HYDRA_PARAM_WARP_MODE, 'warpMode', 'WRP MODE', '', 0, 3, 0, 1, PARAM_KIND_INTEGER, 0),
    new ParameterDescriptor(HYDRA_PARAM_REVERSE_MODE, 'reverseMode', 'REV MODE', '', 0, 2, 0, 1, PARAM_KIND_INTEGER, 0),
    new ParameterDescriptor(HYDRA_PARAM_REVERSE_DIVISION, 'reverseDivision', 'REV DIV', '', 0, 8, 0, 1, PARAM_KIND_INTEGER, 0),
  ];
  return list;
}

export const HYDRA_PARAM_CATALOG: ParameterDescriptor[] = buildHydraParamCatalog();

export function getHydraParamDescriptor(paramId: number): ParameterDescriptor | null {
  const id = paramId | 0;
  if (id < 0 || id >= HYDRA_PARAM_COUNT) return null;
  return HYDRA_PARAM_CATALOG[id];
}

export function findHydraParamIdByKey(key: string): number {
  for (let i = 0; i < HYDRA_PARAM_CATALOG.length; i++) {
    if (HYDRA_PARAM_CATALOG[i].key === key) return i;
  }
  return -1;
}

export function sanitizeHeadBitmask(mask: number): number {
  if (!Number.isFinite(mask)) return HYDRA_HEAD_BIT_3;
  const masked = (Math.round(mask) & 0x07);
  return masked < 1 ? HYDRA_HEAD_BIT_1 : masked;
}

export function toggleHeadBitInMask(currentMask: number, headBit: number): number {
  const safeCurrent = sanitizeHeadBitmask(currentMask);
  const bit = headBit & 0x07;
  if (bit === 0) return safeCurrent;
  const next = safeCurrent ^ bit;
  // Preserve DSP contract: activeHeads range is 1..7 (at least one head active)
  if (next === 0) return safeCurrent;
  return next;
}

export function isHeadActive(mask: number, headBit: number): boolean {
  return (sanitizeHeadBitmask(mask) & headBit) !== 0;
}

export function formatHeadMaskLabel(mask: number): string {
  const m = sanitizeHeadBitmask(mask);
  let out = '';
  if ((m & HYDRA_HEAD_BIT_1) !== 0) out += 'H1';
  if ((m & HYDRA_HEAD_BIT_2) !== 0) out += (out.length > 0 ? '+' : '') + 'H2';
  if ((m & HYDRA_HEAD_BIT_3) !== 0) out += (out.length > 0 ? '+' : '') + 'H3';
  return out;
}

export function formatReverseModeLabel(mode: number): string {
  const m = Math.round(mode);
  if (m === 0) return 'RHYTHM';
  if (m === 1) return 'FREE';
  return 'LEGACY';
}

export function formatReverseDivisionLabel(div: number): string {
  const d = Math.round(div);
  if (d === 0) return '1/4';
  if (d === 1) return '1/1';
  if (d === 2) return '1/2';
  if (d === 3) return '1/8';
  if (d === 4) return '1/16';
  if (d === 5) return '1/4.';
  if (d === 6) return '1/8.';
  if (d === 7) return '1/4T';
  if (d === 8) return '1/8T';
  return '1/4';
}

export function formatWarpModeLabel(mode: number): string {
  const m = Math.round(mode);
  if (m === 0) return '2-TAP SMOOTH';
  if (m === 1) return '1-TAP SMOOTH';
  if (m === 2) return '1-TAP RAW';
  return '2-TAP RAW';
}

export function formatWarpModeDetail(mode: number): string {
  const m = Math.round(mode);
  if (m === 0) return '2-TAP MUSICAL (HERMITE)';
  if (m === 1) return '1-TAP CRU (HERMITE)';
  if (m === 2) return '1-TAP CRU (RAW INT)';
  return '2-TAP MUSICAL (RAW INT)';
}

export function formatHydraParamValue(paramId: number, value: number): string {
  const desc = getHydraParamDescriptor(paramId);
  if (!desc) return '--';
  const v = desc.sanitize(value);

  if (desc.kind === PARAM_KIND_BOOLEAN) {
    return v >= 0.5 ? 'ON' : 'OFF';
  }
  if (paramId === HYDRA_PARAM_ACTIVE_HEADS) {
    return formatHeadMaskLabel(v);
  }
  if (paramId === HYDRA_PARAM_REVERSE_MODE) {
    return formatReverseModeLabel(v);
  }
  if (paramId === HYDRA_PARAM_REVERSE_DIVISION) {
    return formatReverseDivisionLabel(v);
  }
  if (paramId === HYDRA_PARAM_WARP_MODE) {
    return formatWarpModeLabel(v);
  }
  if (paramId === HYDRA_PARAM_WARP_STEREO) {
    return formatFixedNumber(v * 100.0, 0) + '%';
  }
  if (paramId === HYDRA_PARAM_WARP_SPEED) {
    return formatFixedNumber(v, 2) + 'x';
  }
  if (paramId === HYDRA_PARAM_DELAY_MS || paramId === HYDRA_PARAM_WARP_GRAIN_MS) {
    return formatFixedNumber(v, 0) + ' ms';
  }
  if (paramId === HYDRA_PARAM_BPM) {
    return formatFixedNumber(v, 0) + ' BPM';
  }
  if (paramId === HYDRA_PARAM_WOW_RATE || paramId === HYDRA_PARAM_FLUTTER_RATE) {
    return formatFixedNumber(v, desc.decimals) + ' Hz';
  }
  if (desc.unit.length > 0) {
    return formatFixedNumber(v, desc.decimals) + desc.unit;
  }
  return formatFixedNumber(v, desc.decimals);
}
