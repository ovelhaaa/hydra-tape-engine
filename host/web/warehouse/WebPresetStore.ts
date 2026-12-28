/**
 * HYDRA — Web Host User Preset & Preferences Persistence Adapter
 *
 * Keeps platform-specific storage (`localStorage`, JSON Blob download, file import)
 * cleanly separated from the canonical shared `HydraEditor` workflow engine.
 * Interoperable 1:1 with the native VST3 JSON v2 preset format.
 */

import {
  HYDRA_PARAM_CATALOG,
} from '../../../ui/hydra/model/HydraParamCatalog';
import { HYDRA_PARAM_COUNT, HYDRA_PARAM_RESET } from '../../../ui/hydra/model/HydraParamIds';
import {
  HYDRA_MAX_USER_PRESETS,
  sanitizeUiScalePercent,
} from '../../../ui/hydra/model/HydraEditorState';

export interface WebUserPresetRecord {
  name: string;
  category: string;
  author: string;
  description: string;
  engineParams: Record<string, number>;
}

export interface WebUserPreferences {
  uiScalePercent: number;
  mixLock: boolean;
  tempoLock: boolean;
  animationPaused: boolean;
  contextualHelp: boolean;
}

const STORAGE_KEY_PRESETS = 'hydra.userPresets.v1';
const STORAGE_KEY_PREFS = 'hydra.preferences.v1';
const STORAGE_KEY_CONTEXTUAL_HELP = 'hydra.contextualHelp.pref';
const MAX_JSON_BYTES = 256 * 1024;

function getSafeStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Private browsing or sandboxed iframe without localStorage
  }
  return null;
}

function cleanText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().replace(/[\u0000-\u001F\u007F]/g, '').slice(0, maxLen);
}

export function sanitizeDownloadFilename(rawName: string): string {
  const cleaned = rawName
    .replace(/[/\\:*?"<>|.]+/g, '_')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim()
    .slice(0, 48);
  return cleaned.length > 0 ? cleaned : 'hydra_preset';
}

function sanitizeEngineParams(raw: Record<string, unknown>): {
  params: Record<string, number>;
  appliedCount: number;
} {
  const params: Record<string, number> = {};
  let appliedCount = 0;

  // Legacy head1/head2/head3 support matching C++ HydraStateCodec
  let hasLegacyHeads = false;
  let legacyMask = 0;
  if ('head1' in raw || 'head2' in raw || 'head3' in raw) {
    hasLegacyHeads = true;
    if (Number(raw.head1) >= 0.5 || raw.head1 === true) legacyMask |= 1;
    if (Number(raw.head2) >= 0.5 || raw.head2 === true) legacyMask |= 2;
    if (Number(raw.head3) >= 0.5 || raw.head3 === true) legacyMask |= 4;
  }

  for (let i = 0; i < HYDRA_PARAM_COUNT; i++) {
    if (i === HYDRA_PARAM_RESET) continue;
    const desc = HYDRA_PARAM_CATALOG[i];
    if (Object.prototype.hasOwnProperty.call(raw, desc.key)) {
      const val = Number(raw[desc.key]);
      if (Number.isFinite(val)) {
        params[desc.key] = desc.sanitize(val);
        appliedCount += 1;
        continue;
      }
    }
    params[desc.key] = desc.defaultValue;
  }

  if (hasLegacyHeads && !Object.prototype.hasOwnProperty.call(raw, 'activeHeads')) {
    params.activeHeads = legacyMask === 0 ? 4 : legacyMask;
    appliedCount += 1;
  }

  return { params, appliedCount };
}

export function controlStateToFloatArray(engineParams: Record<string, number>): Float64Array {
  const arr = new Float64Array(HYDRA_PARAM_COUNT);
  for (let i = 0; i < HYDRA_PARAM_COUNT; i++) {
    if (i === HYDRA_PARAM_RESET) {
      arr[i] = 0;
      continue;
    }
    const desc = HYDRA_PARAM_CATALOG[i];
    const v = engineParams[desc.key];
    arr[i] = typeof v === 'number' && Number.isFinite(v) ? v : desc.defaultValue;
  }
  return arr;
}

export function serializePortablePresetJson(record: WebUserPresetRecord): string {
  const { params } = sanitizeEngineParams(record.engineParams);
  const payload: Record<string, unknown> = {
    version: 2,
    name: cleanText(record.name, 64) || 'User Preset',
    category: cleanText(record.category, 32) || 'User',
  };
  const author = cleanText(record.author, 64);
  const description = cleanText(record.description, 256);
  if (author) payload.author = author;
  if (description) payload.description = description;

  // Strictly sound parameters only — never include `ab`, `vst3`, or `reset`
  payload.engineParams = params;
  payload.metadata = {
    manufacturer: 'Warehouse Plugins',
    product: 'HYDRA',
    pluginVersion: '0.3.0-beta.1',
    source: 'hydra-web',
  };
  return JSON.stringify(payload, null, 2);
}

export function parsePortablePresetJson(text: string): {
  ok: boolean;
  record?: WebUserPresetRecord;
  error?: string;
} {
  if (typeof text !== 'string' || !text.trim()) {
    return { ok: false, error: 'EMPTY PRESET JSON' };
  }
  if (text.length > MAX_JSON_BYTES) {
    return { ok: false, error: 'PRESET FILE TOO LARGE' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, error: 'INVALID JSON' };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'INVALID PRESET OBJECT' };
  }
  const root = parsed as Record<string, unknown>;

  if (root.version !== undefined) {
    const v = Number(root.version);
    if (!Number.isFinite(v) || Math.round(v) < 1 || Math.round(v) > 2) {
      return { ok: false, error: 'UNSUPPORTED VERSION' };
    }
  }

  const rawParamsSource =
    (root.engineParams && typeof root.engineParams === 'object' && !Array.isArray(root.engineParams)
      ? (root.engineParams as Record<string, unknown>)
      : null) ||
    (root.params && typeof root.params === 'object' && !Array.isArray(root.params)
      ? (root.params as Record<string, unknown>)
      : null) ||
    root;

  // Merge legacy fxChain[0].params when migrating v1 Web presets
  const mergedRaw: Record<string, unknown> = { ...rawParamsSource };
  if (Array.isArray(root.fxChain) && root.fxChain[0] && typeof root.fxChain[0] === 'object') {
    const fx0 = root.fxChain[0] as Record<string, unknown>;
    if (fx0.params && typeof fx0.params === 'object' && !Array.isArray(fx0.params)) {
      Object.assign(mergedRaw, fx0.params as Record<string, unknown>);
    }
    if (fx0.enabled !== undefined) {
      mergedRaw.delayActive = fx0.enabled ? 1 : 0;
    }
  }
  delete mergedRaw.reset;
  delete mergedRaw.ab;
  delete mergedRaw.vst3;

  const { params, appliedCount } = sanitizeEngineParams(mergedRaw);
  if (appliedCount === 0) {
    return { ok: false, error: 'NO VALID HYDRA PARAMS' };
  }

  return {
    ok: true,
    record: {
      name: cleanText(root.name, 64) || 'Imported Preset',
      category: cleanText(root.category, 32) || 'User',
      author: cleanText(root.author, 64),
      description: cleanText(root.description, 256),
      engineParams: params,
    },
  };
}

export class WebPresetStore {
  private presets: WebUserPresetRecord[] = [];
  private storage: Storage | null;

  constructor(storageOverride?: Storage | null) {
    this.storage = storageOverride !== undefined ? storageOverride : getSafeStorage();
    this.loadPresetsFromStorage();
  }

  public list(): readonly WebUserPresetRecord[] {
    return this.presets;
  }

  private readLegacyPreferencesRaw(): {
    uiScalePercent: number;
    mixLock: boolean;
    tempoLock: boolean;
    animationPaused: boolean;
    legacyContextualHelp?: boolean;
  } {
    const out: {
      uiScalePercent: number;
      mixLock: boolean;
      tempoLock: boolean;
      animationPaused: boolean;
      legacyContextualHelp?: boolean;
    } = {
      uiScalePercent: 100,
      mixLock: false,
      tempoLock: false,
      animationPaused: false,
    };
    if (!this.storage) return out;
    try {
      const raw = this.storage.getItem(STORAGE_KEY_PREFS);
      if (!raw) return out;
      const parsed = JSON.parse(raw) as unknown;
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return out;
      const obj = parsed as Record<string, unknown>;
      if (typeof obj.uiScalePercent === 'number' && Number.isFinite(obj.uiScalePercent)) {
        out.uiScalePercent = sanitizeUiScalePercent(obj.uiScalePercent);
      }
      if (typeof obj.mixLock === 'boolean') out.mixLock = obj.mixLock;
      if (typeof obj.tempoLock === 'boolean') out.tempoLock = obj.tempoLock;
      if (typeof obj.animationPaused === 'boolean') out.animationPaused = obj.animationPaused;
      if (typeof obj.contextualHelp === 'boolean') {
        out.legacyContextualHelp = obj.contextualHelp;
      }
    } catch {
      // Fall back safely to defaults on corrupt JSON or unavailable storage
    }
    return out;
  }

  private readContextualHelpOverride(): boolean | undefined {
    if (!this.storage) return undefined;
    try {
      const raw = this.storage.getItem(STORAGE_KEY_CONTEXTUAL_HELP);
      if (raw === null || raw === undefined) return undefined;
      const clean = raw.trim().toLowerCase();
      if (clean === '1' || clean === 'true') return true;
      if (clean === '0' || clean === 'false') return false;
      // Support JSON object format if ever written as JSON
      const parsed = JSON.parse(raw) as unknown;
      if (typeof parsed === 'boolean') return parsed;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const obj = parsed as Record<string, unknown>;
        if (typeof obj.contextualHelp === 'boolean') return obj.contextualHelp;
      }
    } catch {
      // Ignore corrupt override; caller falls back safely to default true
    }
    return undefined;
  }

  public loadPreferences(): WebUserPreferences {
    const legacy = this.readLegacyPreferencesRaw();
    const independentHelp = this.readContextualHelpOverride();
    const contextualHelp =
      independentHelp !== undefined
        ? independentHelp
        : legacy.legacyContextualHelp !== undefined
        ? legacy.legacyContextualHelp
        : true;
    return {
      uiScalePercent: legacy.uiScalePercent,
      mixLock: legacy.mixLock,
      tempoLock: legacy.tempoLock,
      animationPaused: legacy.animationPaused,
      contextualHelp,
    };
  }

  public updatePreferences(patch: Partial<WebUserPreferences>): boolean {
    if (!this.storage) return false;
    const touchesLegacy =
      patch.uiScalePercent !== undefined ||
      patch.mixLock !== undefined ||
      patch.tempoLock !== undefined ||
      patch.animationPaused !== undefined;
    const touchesHelp = patch.contextualHelp !== undefined;
    if (!touchesLegacy && !touchesHelp) return true;

    try {
      if (touchesLegacy) {
        const current = this.readLegacyPreferencesRaw();
        // Preserve any M3.3.2 contextualHelp value in its independent key before updating v1 record
        if (!touchesHelp && current.legacyContextualHelp !== undefined && this.readContextualHelpOverride() === undefined) {
          this.storage.setItem(STORAGE_KEY_CONTEXTUAL_HELP, current.legacyContextualHelp ? '1' : '0');
        }
        const merged = {
          uiScalePercent:
            patch.uiScalePercent !== undefined
              ? sanitizeUiScalePercent(patch.uiScalePercent)
              : current.uiScalePercent,
          mixLock: patch.mixLock !== undefined ? Boolean(patch.mixLock) : current.mixLock,
          tempoLock: patch.tempoLock !== undefined ? Boolean(patch.tempoLock) : current.tempoLock,
          animationPaused:
            patch.animationPaused !== undefined ? Boolean(patch.animationPaused) : current.animationPaused,
        };
        this.storage.setItem(STORAGE_KEY_PREFS, JSON.stringify(merged));
      }
      if (touchesHelp) {
        this.storage.setItem(STORAGE_KEY_CONTEXTUAL_HELP, patch.contextualHelp ? '1' : '0');
      }
      return true;
    } catch {
      return false;
    }
  }

  public savePreferences(prefs: WebUserPreferences): boolean {
    return this.updatePreferences({
      uiScalePercent: sanitizeUiScalePercent(prefs.uiScalePercent),
      mixLock: Boolean(prefs.mixLock),
      tempoLock: Boolean(prefs.tempoLock),
      animationPaused: Boolean(prefs.animationPaused),
      contextualHelp: prefs.contextualHelp !== false,
    });
  }

  private loadPresetsFromStorage(): void {
    this.presets = [];
    if (!this.storage) return;
    try {
      const raw = this.storage.getItem(STORAGE_KEY_PRESETS);
      if (!raw) return;
      const arr = JSON.parse(raw);
      if (!Array.isArray(arr)) return;
      for (const item of arr) {
        if (this.presets.length >= HYDRA_MAX_USER_PRESETS) break;
        if (!item || typeof item !== 'object') continue;
        const rec = item as Record<string, unknown>;
        const { params } = sanitizeEngineParams(
          (rec.engineParams && typeof rec.engineParams === 'object'
            ? (rec.engineParams as Record<string, unknown>)
            : {})
        );
        this.presets.push({
          name: cleanText(rec.name, 64) || 'User Preset',
          category: cleanText(rec.category, 32) || 'User',
          author: cleanText(rec.author, 64),
          description: cleanText(rec.description, 256),
          engineParams: params,
        });
      }
      this.sortPresets();
    } catch {
      this.presets = [];
    }
  }

  private persistPresets(): void {
    if (!this.storage) return;
    try {
      this.storage.setItem(STORAGE_KEY_PRESETS, JSON.stringify(this.presets));
    } catch {
      // Ignore storage quota errors safely
    }
  }

  private sortPresets(): void {
    this.presets.sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()));
  }

  private makeUniqueName(desired: string, ignoreIdx: number): string {
    const base = cleanText(desired, 48) || 'User Preset';
    const exists = (cand: string) =>
      this.presets.some((p, i) => i !== ignoreIdx && p.name.toLowerCase() === cand.toLowerCase());
    if (!exists(base)) return base;
    for (let n = 2; n < 999; n++) {
      const cand = `${base} (${n})`;
      if (!exists(cand)) return cand;
    }
    return `${base} (Copy)`;
  }

  public savePreset(
    name: string,
    engineParams: Record<string, number>,
    overwriteIndex: number
  ): { index: number; record?: WebUserPresetRecord; status: string } {
    const isOverwrite = overwriteIndex >= 0;
    if (isOverwrite) {
      const matches = this.presets.filter((entry) => entry.name === name);
      if (matches.length !== 1) {
        return { index: -1, status: "PRESET CHANGED - USE SAVE AS" };
      }
      overwriteIndex = this.presets.indexOf(matches[0]);
    }
    if (!isOverwrite && this.presets.length >= HYDRA_MAX_USER_PRESETS) {
      return { index: -1, status: 'USER BANK FULL (64)' };
    }
    const { params } = sanitizeEngineParams(engineParams);
    const uniqueName = this.makeUniqueName(name, isOverwrite ? overwriteIndex : -1);
    const record: WebUserPresetRecord = {
      name: uniqueName,
      category: 'User',
      author: '',
      description: '',
      engineParams: params,
    };

    if (isOverwrite) {
      this.presets[overwriteIndex] = record;
    } else {
      this.presets.push(record);
    }
    this.sortPresets();
    this.persistPresets();
    const finalIdx = this.presets.indexOf(record);
    return { index: finalIdx, record, status: `SAVED: ${uniqueName}` };
  }

  public getPreset(index: number): WebUserPresetRecord | null {
    if (index < 0 || index >= this.presets.length) return null;
    return this.presets[index];
  }

  public renamePreset(
    index: number,
    newName: string
  ): { index: number; name?: string; status: string } {
    if (index < 0 || index >= this.presets.length) {
      return { index: -1, status: 'PRESET NOT FOUND' };
    }
    const clean = cleanText(newName, 48);
    if (!clean) {
      return { index: -1, status: 'NAME REQUIRED' };
    }
    const record = this.presets[index];
    record.name = this.makeUniqueName(clean, index);
    this.sortPresets();
    this.persistPresets();
    const finalIdx = this.presets.indexOf(record);
    return { index: finalIdx, name: record.name, status: `RENAMED: ${record.name}` };
  }

  public deletePreset(index: number): { ok: boolean; status: string } {
    if (index < 0 || index >= this.presets.length) {
      return { ok: false, status: 'PRESET NOT FOUND' };
    }
    this.presets.splice(index, 1);
    this.persistPresets();
    return { ok: true, status: 'PRESET DELETED' };
  }

  public importJsonText(text: string): {
    index: number;
    record?: WebUserPresetRecord;
    status: string;
  } {
    const parsed = parsePortablePresetJson(text);
    if (!parsed.ok || !parsed.record) {
      return { index: -1, status: parsed.error || 'IMPORT FAILED' };
    }
    const saved = this.savePreset(parsed.record.name, parsed.record.engineParams, -1);
    if (saved.index < 0 || !saved.record) {
      return saved;
    }
    saved.record.category = parsed.record.category || 'User';
    saved.record.author = parsed.record.author;
    saved.record.description = parsed.record.description;
    this.persistPresets();
    return { index: saved.index, record: saved.record, status: `IMPORTED: ${saved.record.name}` };
  }
}
