/**
 * Warehouse UI Kit — Portable Parameter Model
 *
 * Numeric-ID parameter descriptor & normalization math designed for both
 * browser AudioWorklet hosts and future native VST3 parameter automation.
 * Zero DOM dependencies, GeaStack-friendly classes and typed arrays.
 */

import { clamp01, clampValue } from './Geometry';

export const PARAM_KIND_CONTINUOUS = 0;
export const PARAM_KIND_BOOLEAN = 1;
export const PARAM_KIND_INTEGER = 2;
export const PARAM_KIND_BITMASK = 3;

export class ParameterDescriptor {
  public id: number;
  public key: string;
  public label: string;
  public unit: string;
  public minValue: number;
  public maxValue: number;
  public defaultValue: number;
  public step: number;
  public kind: number;
  public decimals: number;

  constructor(
    id: number,
    key: string,
    label: string,
    unit: string,
    minValue: number,
    maxValue: number,
    defaultValue: number,
    step: number,
    kind: number,
    decimals: number
  ) {
    this.id = id | 0;
    this.key = key;
    this.label = label;
    this.unit = unit;
    this.minValue = minValue;
    this.maxValue = maxValue;
    this.defaultValue = defaultValue;
    this.step = step;
    this.kind = kind | 0;
    this.decimals = decimals | 0;
  }

  public sanitize(rawValue: number): number {
    if (!Number.isFinite(rawValue)) return this.defaultValue;
    const clamped = clampValue(rawValue, this.minValue, this.maxValue);
    if (this.kind === PARAM_KIND_BOOLEAN) {
      return clamped >= 0.5 ? 1.0 : 0.0;
    }
    if (this.kind === PARAM_KIND_INTEGER || this.kind === PARAM_KIND_BITMASK) {
      return Math.round(clamped);
    }
    return clamped;
  }

  public normalize(plainValue: number): number {
    const span = this.maxValue - this.minValue;
    if (span <= 0.0) return 0.0;
    const v = this.sanitize(plainValue);
    return clamp01((v - this.minValue) / span);
  }

  public denormalize(normValue: number): number {
    const n = clamp01(normValue);
    const raw = this.minValue + n * (this.maxValue - this.minValue);
    if (this.kind === PARAM_KIND_BOOLEAN) {
      return raw >= 0.5 ? 1.0 : 0.0;
    }
    if (this.kind === PARAM_KIND_INTEGER || this.kind === PARAM_KIND_BITMASK) {
      return Math.round(clampValue(raw, this.minValue, this.maxValue));
    }
    if (this.step > 0.0) {
      const snapped = this.minValue + Math.round((raw - this.minValue) / this.step) * this.step;
      return clampValue(snapped, this.minValue, this.maxValue);
    }
    return clampValue(raw, this.minValue, this.maxValue);
  }
}

export function formatFixedNumber(value: number, decimals: number): string {
  if (!Number.isFinite(value)) return '0';
  if (decimals <= 0) {
    return String(Math.round(value));
  }
  const scale = decimals === 1 ? 10 : decimals === 2 ? 100 : 1000;
  const neg = value < 0;
  const absVal = neg ? -value : value;
  const totalScaled = Math.round(absVal * scale);
  if (totalScaled === 0) {
    let z = '0.';
    for (let i = 0; i < decimals; i++) z += '0';
    return z;
  }
  const intPart = Math.floor(totalScaled / scale);
  const fracInt = totalScaled - intPart * scale;
  let fracStr = String(fracInt);
  while (fracStr.length < decimals) {
    fracStr = '0' + fracStr;
  }
  return (neg ? '-' : '') + String(intPart) + '.' + fracStr;
}
