/**
 * Warehouse UI Kit — Consumable Host / Plugin UI Event Queue
 *
 * Adapted from MORSE GeaPanel (`ovelhaaa/morse`, experiments/geastack-ui/src/geapanel/UiEvents.ts).
 * Strict one-shot, zero-allocation SoA queue of user-initiated gestures.
 * Host -> GUI state synchronization NEVER pushes events into this queue,
 * guaranteeing zero feedback loops for future DAW automation.
 *
 * Continuous parameter gestures ALWAYS emit:
 *   UI_EVENT_BEGIN_PARAM_EDIT -> UI_EVENT_CHANGE_PARAM* -> UI_EVENT_END_PARAM_EDIT
 */

export const UI_EVENT_NONE = 0;
export const UI_EVENT_BEGIN_PARAM_EDIT = 1;
export const UI_EVENT_CHANGE_PARAM = 2;
export const UI_EVENT_END_PARAM_EDIT = 3;
export const UI_EVENT_SET_PARAM_INSTANT = 4;
export const UI_EVENT_RESET_PARAM_DEFAULT = 5;
export const UI_EVENT_TRIGGER_TAP_TEMPO = 6;
export const UI_EVENT_SELECT_PRESET = 7;
export const UI_EVENT_TOGGLE_BYPASS = 8;

// M3.1 Professional Workflow & Preset Management Events (9..20)
export const UI_EVENT_APPLY_PARAM_BATCH = 9;
export const UI_EVENT_AB_STATE_CHANGED = 10;
export const UI_EVENT_PRESET_SAVE = 11;
export const UI_EVENT_PRESET_SAVE_AS = 12;
export const UI_EVENT_PRESET_LOAD_USER = 13;
export const UI_EVENT_PRESET_RENAME = 14;
export const UI_EVENT_PRESET_DELETE = 15;
export const UI_EVENT_PRESET_IMPORT = 16;
export const UI_EVENT_PRESET_EXPORT = 17;
export const UI_EVENT_SET_UI_SCALE = 18;
export const UI_EVENT_PREFS_CHANGED = 19;
export const UI_EVENT_SELECT_USER_PRESET = 20;

export const MAX_UI_EVENTS = 256;

export class UiEventQueue {
  public count: number = 0;
  public overflowCount: number = 0;

  public types: Int32Array = new Int32Array(MAX_UI_EVENTS);
  public idA: Int32Array = new Int32Array(MAX_UI_EVENTS);
  public idB: Int32Array = new Int32Array(MAX_UI_EVENTS);
  public valA: Float64Array = new Float64Array(MAX_UI_EVENTS);

  public push(type: number, idA: number, idB: number, valA: number): void {
    const idx = this.count;
    if (idx >= MAX_UI_EVENTS) {
      this.overflowCount += 1;
      return;
    }
    this.types[idx] = type | 0;
    this.idA[idx] = idA | 0;
    this.idB[idx] = idB | 0;
    this.valA[idx] = valA;
    this.count = idx + 1;
  }

  public clear(): void {
    this.count = 0;
    this.overflowCount = 0;
  }

  public pushBeginParam(paramId: number): void {
    this.push(UI_EVENT_BEGIN_PARAM_EDIT, paramId, 0, 0.0);
  }

  public pushChangeParam(paramId: number, plainValue: number): void {
    this.push(UI_EVENT_CHANGE_PARAM, paramId, 0, plainValue);
  }

  public pushEndParam(paramId: number): void {
    this.push(UI_EVENT_END_PARAM_EDIT, paramId, 0, 0.0);
  }

  public pushInstantParam(paramId: number, plainValue: number): void {
    this.push(UI_EVENT_SET_PARAM_INSTANT, paramId, 0, plainValue);
  }

  public pushResetParam(paramId: number, defaultValue: number): void {
    this.push(UI_EVENT_RESET_PARAM_DEFAULT, paramId, 0, defaultValue);
  }

  public pushTapTempo(): void {
    this.push(UI_EVENT_TRIGGER_TAP_TEMPO, 0, 0, 1.0);
  }

  public pushSelectPreset(presetIndex: number): void {
    this.push(UI_EVENT_SELECT_PRESET, presetIndex, 0, 0.0);
  }

  public pushToggleBypass(bypassEnabled: number): void {
    this.push(UI_EVENT_TOGGLE_BYPASS, 0, 0, bypassEnabled !== 0 ? 1.0 : 0.0);
  }

  public pushApplyParamBatch(reasonCode: number): void {
    this.push(UI_EVENT_APPLY_PARAM_BATCH, reasonCode, 0, 0.0);
  }

  public pushAbStateChanged(activeSlot: number, actionKind: number): void {
    this.push(UI_EVENT_AB_STATE_CHANGED, activeSlot, actionKind, 0.0);
  }

  public pushPresetAction(eventType: number, userIndex: number): void {
    this.push(eventType, userIndex, 0, 0.0);
  }

  public pushSetUiScale(scalePercent: number): void {
    this.push(UI_EVENT_SET_UI_SCALE, scalePercent, 0, scalePercent);
  }

  public pushPrefsChanged(flagsMask: number, scalePercent: number): void {
    this.push(UI_EVENT_PREFS_CHANGED, flagsMask, scalePercent, scalePercent);
  }
}
