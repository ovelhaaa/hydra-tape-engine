/**
 * HYDRA — Shared Canonical Numeric Parameter Parser (M3.1 P1)
 *
 * Parses user-entered parameter text across Web and Native VST3 with identical
 * behavior. Zero regex, zero try/catch, zero dynamic allocations — strictly
 * compatible with `@geastack/compiler@1.0.101`.
 *
 * Supported formats:
 *   - Decimal point `.` and decimal comma `,` (e.g. "320.5", "320,5")
 *   - Leading +/- signs and whitespace trimming
 *   - Unit suffixes (case-insensitive):
 *       ms, s, sec (time params: s/sec scales by 1000 to ms)
 *       %          (percentage params)
 *       bpm        (tempo param)
 *       hz         (frequency params: wowRate, flutterRate)
 *       x          (ratio/speed param: warpSpeed)
 *       db         (tolerated if numeric prefix is valid on dB-like fields)
 *   - Rejects empty strings, NaN/Infinity, multiple decimal separators, and
 *     unknown alphabetic garbage.
 *   - Clamps cleanly to the canonical parameter descriptor range.
 */

import { getHydraParamDescriptor, sanitizeHeadBitmask } from './HydraParamCatalog';
import {
  HYDRA_PARAM_ACTIVE_HEADS,
  HYDRA_PARAM_BPM,
  HYDRA_PARAM_DELAY_MS,
  HYDRA_PARAM_FLUTTER_RATE,
  HYDRA_PARAM_WARP_GRAIN_MS,
  HYDRA_PARAM_WARP_SPEED,
  HYDRA_PARAM_WOW_RATE,
} from './HydraParamIds';

export class NumericParseResult {
  public valid: number = 0;
  public value: number = 0.0;
}

function isSpaceCode(c: number): boolean {
  return c === 32 || c === 9 || c === 10 || c === 13;
}

function toLowerAscii(c: number): number {
  if (c >= 65 && c <= 90) return c + 32;
  return c;
}

function suffixEquals(text: string, start: number, end: number, target: string): boolean {
  const len = end - start;
  if (len !== target.length) return false;
  for (let i = 0; i < len; i++) {
    if (toLowerAscii(text.charCodeAt(start + i)) !== target.charCodeAt(i)) {
      return false;
    }
  }
  return true;
}

export function parseHydraNumericInput(
  paramId: number,
  rawText: string,
  out: NumericParseResult
): number {
  out.valid = 0;
  out.value = 0.0;

  const desc = getHydraParamDescriptor(paramId);
  if (!desc) return 0;

  const len = rawText.length;
  let start = 0;
  while (start < len && isSpaceCode(rawText.charCodeAt(start))) {
    start++;
  }
  let end = len;
  while (end > start && isSpaceCode(rawText.charCodeAt(end - 1))) {
    end--;
  }
  if (start >= end) return 0;

  let pos = start;
  let sign = 1.0;
  const first = rawText.charCodeAt(pos);
  if (first === 45) {
    // '-'
    sign = -1.0;
    pos++;
  } else if (first === 43) {
    // '+'
    pos++;
  }

  let intPart = 0.0;
  let fracDigits = 0.0;
  let fracDiv = 1.0;
  let sawDigit = false;
  let sawDecimal = false;

  while (pos < end) {
    const c = rawText.charCodeAt(pos);
    if (c >= 48 && c <= 57) {
      const d = c - 48;
      sawDigit = true;
      if (!sawDecimal) {
        intPart = intPart * 10.0 + d;
      } else if (fracDiv < 1e12) {
        fracDigits = fracDigits * 10.0 + d;
        fracDiv *= 10.0;
      }
      pos++;
    } else if (c === 46 || c === 44) {
      // '.' or ','
      if (sawDecimal) return 0; // Reject multiple decimal separators
      sawDecimal = true;
      pos++;
    } else {
      break;
    }
  }

  if (!sawDigit) return 0;

  let val = sign * (intPart + fracDigits / fracDiv);
  if (!Number.isFinite(val)) return 0;

  // Skip whitespace between number and optional unit suffix
  while (pos < end && isSpaceCode(rawText.charCodeAt(pos))) {
    pos++;
  }

  if (pos < end) {
    const isTimeParam = paramId === HYDRA_PARAM_DELAY_MS || paramId === HYDRA_PARAM_WARP_GRAIN_MS;
    const isBpmParam = paramId === HYDRA_PARAM_BPM;
    const isFreqParam = paramId === HYDRA_PARAM_WOW_RATE || paramId === HYDRA_PARAM_FLUTTER_RATE;
    const isRatioParam = paramId === HYDRA_PARAM_WARP_SPEED;

    if (suffixEquals(rawText, pos, end, 'ms')) {
      if (!isTimeParam) return 0;
    } else if (suffixEquals(rawText, pos, end, 's') || suffixEquals(rawText, pos, end, 'sec')) {
      if (!isTimeParam) return 0;
      val = val * 1000.0;
    } else if (suffixEquals(rawText, pos, end, '%')) {
      // Allowed on percentage-based controls (and unitless 0..100 controls)
      if (isTimeParam || isBpmParam || isFreqParam || isRatioParam) return 0;
    } else if (suffixEquals(rawText, pos, end, 'bpm')) {
      if (!isBpmParam) return 0;
    } else if (suffixEquals(rawText, pos, end, 'hz')) {
      if (!isFreqParam) return 0;
    } else if (suffixEquals(rawText, pos, end, 'x')) {
      if (!isRatioParam) return 0;
    } else if (suffixEquals(rawText, pos, end, 'db')) {
      // Accept explicit dB suffix only if descriptor uses dB unit
      if (desc.unit !== 'dB') return 0;
    } else {
      // Reject unrecognized trailing text
      return 0;
    }
  }

  if (!Number.isFinite(val)) return 0;

  const sanitized =
    paramId === HYDRA_PARAM_ACTIVE_HEADS
      ? sanitizeHeadBitmask(val)
      : desc.sanitize(val);

  if (!Number.isFinite(sanitized)) return 0;

  out.valid = 1;
  out.value = sanitized;
  return 1;
}

export function formatEditableNumericValue(paramId: number, value: number): string {
  const desc = getHydraParamDescriptor(paramId);
  if (!desc || !Number.isFinite(value)) return '0';
  const dec = desc.decimals | 0;
  if (dec <= 0) {
    return String(Math.round(value));
  }
  const scale = dec === 1 ? 10 : dec === 2 ? 100 : 1000;
  const scaled = Math.round(value * scale);
  const absScaled = scaled < 0 ? -scaled : scaled;
  const whole = Math.floor(absScaled / scale);
  const frac = absScaled - whole * scale;
  const sign = scaled < 0 ? '-' : '';
  let fracStr = String(frac);
  while (fracStr.length < dec) {
    fracStr = '0' + fracStr;
  }
  return sign + String(whole) + '.' + fracStr;
}
