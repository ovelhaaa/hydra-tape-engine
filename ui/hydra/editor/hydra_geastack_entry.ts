/**
 * HYDRA — GeaStack Native UI Entry Point (C++20 / VSTGUI Bridge Surface, M3.1)
 *
 * Compiles with `@geastack/compiler@1.0.101` (STRICT mode — NO `--dynamic-fallback`)
 * into a self-contained C++20 translation unit bridged to native VSTGUI hosts.
 *
 * Preserves ALL 42 M2/M3.0 flat numeric exports and appends M3.1 keyboard,
 * A/B, Undo/Redo, Mix/Tempo Lock, User Preset, and UI Scale flat-primitive exports.
 */

import { HydraEditor } from './HydraEditor';
import { HYDRA_MAX_USER_PRESETS } from '../model/HydraEditorState';
import { HYDRA_PARAM_COUNT } from '../model/HydraParamIds';

export const HYDRA_MAX_UI_SLOTS = 16;

export class HydraUiNativeApi {
  private editors: Array<HydraEditor | null> = [];

  constructor() {
    for (let i = 0; i < HYDRA_MAX_UI_SLOTS; i++) {
      this.editors.push(null);
    }
  }

  private getSlot(slot: number): HydraEditor | null {
    const idx = slot | 0;
    if (idx < 0 || idx >= HYDRA_MAX_UI_SLOTS) return null;
    return this.editors[idx];
  }

  public hydra_ui_create(): number {
    for (let i = 0; i < HYDRA_MAX_UI_SLOTS; i++) {
      if (this.editors[i] === null) {
        this.editors[i] = new HydraEditor();
        return i;
      }
    }
    return -1;
  }

  public hydra_ui_destroy(slot: number): number {
    const idx = slot | 0;
    if (idx < 0 || idx >= HYDRA_MAX_UI_SLOTS) return 0;
    this.editors[idx] = null;
    return 1;
  }

  public hydra_ui_tick(slot: number, nowMs: number): number {
    const ed = this.getSlot(slot);
    if (ed === null) return 0;
    return ed.tick(nowMs);
  }

  public hydra_ui_pointer_down(slot: number, x: number, y: number, modifiers: number, nowMs: number): number {
    const ed = this.getSlot(slot);
    if (ed === null) return 0;
    return ed.onPointerDown(x, y, modifiers | 0, nowMs);
  }

  public hydra_ui_pointer_move(slot: number, x: number, y: number, modifiers: number): number {
    const ed = this.getSlot(slot);
    if (ed === null) return 0;
    return ed.onPointerMove(x, y, modifiers | 0);
  }

  public hydra_ui_pointer_up(slot: number): number {
    const ed = this.getSlot(slot);
    if (ed === null) return 0;
    return ed.onPointerUp();
  }

  public hydra_ui_pointer_leave(slot: number): number {
    const ed = this.getSlot(slot);
    if (ed === null) return 0;
    ed.onPointerLeave();
    return 1;
  }

  public hydra_ui_wheel(slot: number, x: number, y: number, deltaY: number, modifiers: number): number {
    const ed = this.getSlot(slot);
    if (ed === null) return 0;
    return ed.onWheel(x, y, deltaY, modifiers | 0);
  }

  public hydra_ui_key_down(slot: number, keyCode: number, charCode: number, modifiers: number): number {
    const ed = this.getSlot(slot);
    if (ed === null) return 0;
    return ed.onKeyDown(keyCode | 0, charCode | 0, modifiers | 0);
  }

  public hydra_ui_focus_lost(slot: number): number {
    const ed = this.getSlot(slot);
    if (ed === null) return 0;
    return ed.onFocusLost();
  }

  public hydra_ui_sync_param(slot: number, paramId: number, value: number): number {
    const ed = this.getSlot(slot);
    if (ed === null) return 0;
    return ed.syncHostParameter(paramId | 0, value);
  }

  public hydra_ui_get_param(slot: number, paramId: number): number {
    const ed = this.getSlot(slot);
    if (ed === null) return 0.0;
    return ed.getParameterValue(paramId | 0);
  }

  public hydra_ui_sync_bypass(slot: number, bypassed: number): number {
    const ed = this.getSlot(slot);
    if (ed === null) return 0;
    ed.syncHostBypass(bypassed !== 0);
    return 1;
  }

  public hydra_ui_sync_telemetry(
    slot: number,
    bpm: number,
    playing: number,
    beatPhase: number,
    tapStatus: number,
    revClamped: number,
    revReqMs: number,
    revEffMs: number
  ): number {
    const ed = this.getSlot(slot);
    if (ed === null) return 0;
    ed.syncTransportTelemetry(bpm, playing !== 0, beatPhase, tapStatus | 0, revClamped !== 0, revReqMs, revEffMs);
    return 1;
  }

  public hydra_ui_sync_prefs(
    slot: number,
    mixLock: number,
    tempoLock: number,
    uiScalePercent: number,
    animPaused: number
  ): number {
    const ed = this.getSlot(slot);
    if (ed === null) return 0;
    ed.syncHostPreferences(mixLock | 0, tempoLock | 0, uiScalePercent | 0, animPaused | 0, ed.state.contextualHelp);
    return 1;
  }

  public hydra_ui_set_contextual_help(slot: number, enabled: number): number {
    const ed = this.getSlot(slot);
    if (ed === null) return 0;
    ed.syncHostContextualHelp(enabled | 0);
    return 1;
  }

  public hydra_ui_dismiss_tooltip(slot: number): number {
    const ed = this.getSlot(slot);
    if (ed === null) return 0;
    return ed.dismissTooltip();
  }

  public hydra_ui_get_slot_param(slot: number, abSlot: number, paramId: number): number {
    const ed = this.getSlot(slot);
    if (ed === null) return 0.0;
    const pid = paramId | 0;
    if (pid < 0 || pid >= HYDRA_PARAM_COUNT) return 0.0;
    ed.state.flushActiveToSlot();
    return abSlot === 1 ? ed.state.slotBParams[pid] : ed.state.slotAParams[pid];
  }

  public hydra_ui_set_slot_param(slot: number, abSlot: number, paramId: number, value: number): number {
    const ed = this.getSlot(slot);
    if (ed === null) return 0;
    const pid = paramId | 0;
    if (pid < 0 || pid >= HYDRA_PARAM_COUNT) return 0;
    if (abSlot === 1) {
      ed.state.slotBParams[pid] = value;
      if (ed.state.activeSlot === 1) ed.state.params[pid] = value;
    } else {
      ed.state.slotAParams[pid] = value;
      if (ed.state.activeSlot === 0) ed.state.params[pid] = value;
    }
    ed.state.dirty.markFull(ed.state.width, ed.state.height);
    return 1;
  }

  public hydra_ui_sync_ab_meta(
    slot: number,
    activeSlot: number,
    aPresetIdx: number,
    aIsUser: number,
    aMod: number,
    bPresetIdx: number,
    bIsUser: number,
    bMod: number
  ): number {
    const ed = this.getSlot(slot);
    if (ed === null) return 0;
    ed.state.activeSlot = activeSlot === 1 ? 1 : 0;
    ed.state.slotAPresetIndex = aPresetIdx | 0;
    ed.state.slotAIsUser = aIsUser !== 0 ? 1 : 0;
    ed.state.slotAModified = aMod !== 0 ? 1 : 0;
    ed.state.slotBPresetIndex = bPresetIdx | 0;
    ed.state.slotBIsUser = bIsUser !== 0 ? 1 : 0;
    ed.state.slotBModified = bMod !== 0 ? 1 : 0;
    ed.state.loadActiveFromSlot();
    ed.state.dirty.markFull(ed.state.width, ed.state.height);
    return 1;
  }

  public hydra_ui_get_workflow_int(slot: number, fieldId: number): number {
    const ed = this.getSlot(slot);
    if (ed === null) return 0;
    const st = ed.state;
    const f = fieldId | 0;
    if (f === 0) return st.activeSlot;
    if (f === 1) return st.slotAPresetIndex;
    if (f === 2) return st.slotAIsUser;
    if (f === 3) return st.slotAModified;
    if (f === 4) return st.slotBPresetIndex;
    if (f === 5) return st.slotBIsUser;
    if (f === 6) return st.slotBModified;
    if (f === 7) return st.history.canUndo();
    if (f === 8) return st.history.canRedo();
    if (f === 9) return st.mixLock;
    if (f === 10) return st.tempoLock;
    if (f === 11) return st.uiScalePercent;
    if (f === 12) return st.animationPaused;
    if (f === 13) return st.browserOpen;
    if (f === 14) return st.settingsOpen;
    if (f === 15) return st.numericParamId;
    if (f === 16) return st.presetIsUser;
    if (f === 17) return st.contextualHelp;
    if (f === 18) return st.tooltip.visible;
    if (f === 19) return st.tooltip.pending;
    if (f === 20) return Math.round(st.tooltip.lastBoxX);
    if (f === 21) return Math.round(st.tooltip.lastBoxY);
    if (f === 22) return Math.round(st.tooltip.lastBoxW);
    if (f === 23) return Math.round(st.tooltip.lastBoxH);
    if (f === 24) return st.prefSaveFailed;
    return 0;
  }

  public hydra_ui_set_user_preset_count(slot: number, count: number): number {
    const ed = this.getSlot(slot);
    if (ed === null) return 0;
    let c = count | 0;
    if (c < 0) c = 0;
    if (c > HYDRA_MAX_USER_PRESETS) c = HYDRA_MAX_USER_PRESETS;
    ed.state.userPresetCount = c;
    ed.state.dirty.markFull(ed.state.width, ed.state.height);
    return 1;
  }

  public hydra_ui_text_buf_clear(slot: number): number {
    const ed = this.getSlot(slot);
    if (ed === null) return 0;
    ed.ffiTextClear();
    return 1;
  }

  public hydra_ui_text_buf_push(slot: number, charCode: number): number {
    const ed = this.getSlot(slot);
    if (ed === null) return 0;
    ed.ffiTextPushChar(charCode | 0);
    return 1;
  }

  public hydra_ui_text_buf_commit(slot: number, targetKind: number, index: number): number {
    const ed = this.getSlot(slot);
    if (ed === null) return 0;
    ed.ffiTextCommit(targetKind | 0, index | 0);
    return 1;
  }

  public hydra_ui_pending_text_len(slot: number): number {
    const ed = this.getSlot(slot);
    if (ed === null) return 0;
    return ed.state.pendingHostText.length;
  }

  public hydra_ui_pending_text_char(slot: number, idx: number): number {
    const ed = this.getSlot(slot);
    if (ed === null) return 0;
    const i = idx | 0;
    if (i < 0 || i >= ed.state.pendingHostText.length) return 0;
    return ed.state.pendingHostText.charCodeAt(i);
  }

  public hydra_ui_stage_user_param(slot: number, paramId: number, value: number): number {
    const ed = this.getSlot(slot);
    if (ed === null) return 0;
    ed.ffiStageUserParam(paramId | 0, value);
    return 1;
  }

  public hydra_ui_commit_user_preset(
    slot: number,
    userIndex: number,
    respectLocks: number,
    recordHistory: number
  ): number {
    const ed = this.getSlot(slot);
    if (ed === null) return 0;
    return ed.ffiCommitStagedUserPreset(userIndex | 0, respectLocks | 0, recordHistory | 0);
  }

  public hydra_ui_render(slot: number): number {
    const ed = this.getSlot(slot);
    if (ed === null) return 0;
    return ed.renderFrame();
  }

  public hydra_ui_cmd_count(slot: number): number {
    const ed = this.getSlot(slot);
    if (ed === null) return 0;
    return ed.commands.count;
  }

  public hydra_ui_cmd_opcode(slot: number, index: number): number {
    const ed = this.getSlot(slot);
    if (ed === null) return 0;
    const i = index | 0;
    if (i < 0 || i >= ed.commands.count) return 0;
    return ed.commands.opcodes[i];
  }

  public hydra_ui_cmd_x(slot: number, index: number): number {
    const ed = this.getSlot(slot);
    if (ed === null) return 0.0;
    const i = index | 0;
    if (i < 0 || i >= ed.commands.count) return 0.0;
    return ed.commands.x[i];
  }

  public hydra_ui_cmd_y(slot: number, index: number): number {
    const ed = this.getSlot(slot);
    if (ed === null) return 0.0;
    const i = index | 0;
    if (i < 0 || i >= ed.commands.count) return 0.0;
    return ed.commands.y[i];
  }

  public hydra_ui_cmd_w(slot: number, index: number): number {
    const ed = this.getSlot(slot);
    if (ed === null) return 0.0;
    const i = index | 0;
    if (i < 0 || i >= ed.commands.count) return 0.0;
    return ed.commands.w[i];
  }

  public hydra_ui_cmd_h(slot: number, index: number): number {
    const ed = this.getSlot(slot);
    if (ed === null) return 0.0;
    const i = index | 0;
    if (i < 0 || i >= ed.commands.count) return 0.0;
    return ed.commands.h[i];
  }

  public hydra_ui_cmd_p0(slot: number, index: number): number {
    const ed = this.getSlot(slot);
    if (ed === null) return 0.0;
    const i = index | 0;
    if (i < 0 || i >= ed.commands.count) return 0.0;
    return ed.commands.p0[i];
  }

  public hydra_ui_cmd_p1(slot: number, index: number): number {
    const ed = this.getSlot(slot);
    if (ed === null) return 0.0;
    const i = index | 0;
    if (i < 0 || i >= ed.commands.count) return 0.0;
    return ed.commands.p1[i];
  }

  public hydra_ui_cmd_p2(slot: number, index: number): number {
    const ed = this.getSlot(slot);
    if (ed === null) return 0.0;
    const i = index | 0;
    if (i < 0 || i >= ed.commands.count) return 0.0;
    return ed.commands.p2[i];
  }

  public hydra_ui_cmd_color(slot: number, index: number): number {
    const ed = this.getSlot(slot);
    if (ed === null) return 0;
    const i = index | 0;
    if (i < 0 || i >= ed.commands.count) return 0;
    return ed.commands.color[i];
  }

  public hydra_ui_cmd_color2(slot: number, index: number): number {
    const ed = this.getSlot(slot);
    if (ed === null) return 0;
    const i = index | 0;
    if (i < 0 || i >= ed.commands.count) return 0;
    return ed.commands.color2[i];
  }

  public hydra_ui_cmd_text_offset(slot: number, index: number): number {
    const ed = this.getSlot(slot);
    if (ed === null) return 0;
    const i = index | 0;
    if (i < 0 || i >= ed.commands.count) return 0;
    return ed.commands.textOffset[i];
  }

  public hydra_ui_cmd_text_length(slot: number, index: number): number {
    const ed = this.getSlot(slot);
    if (ed === null) return 0;
    const i = index | 0;
    if (i < 0 || i >= ed.commands.count) return 0;
    return ed.commands.textLength[i];
  }

  public hydra_ui_text_arena_char(slot: number, index: number): number {
    const ed = this.getSlot(slot);
    if (ed === null) return 0;
    const i = index | 0;
    if (i < 0 || i >= ed.commands.textArenaUsed) return 0;
    return ed.commands.textArena[i];
  }

  public hydra_ui_poly_x(slot: number, index: number): number {
    const ed = this.getSlot(slot);
    if (ed === null) return 0.0;
    const i = index | 0;
    if (i < 0 || i >= ed.commands.polyUsed) return 0.0;
    return ed.commands.polyX[i];
  }

  public hydra_ui_poly_y(slot: number, index: number): number {
    const ed = this.getSlot(slot);
    if (ed === null) return 0.0;
    const i = index | 0;
    if (i < 0 || i >= ed.commands.polyUsed) return 0.0;
    return ed.commands.polyY[i];
  }

  public hydra_ui_event_count(slot: number): number {
    const ed = this.getSlot(slot);
    if (ed === null) return 0;
    return ed.events.count;
  }

  public hydra_ui_event_type(slot: number, index: number): number {
    const ed = this.getSlot(slot);
    if (ed === null) return 0;
    const i = index | 0;
    if (i < 0 || i >= ed.events.count) return 0;
    return ed.events.types[i];
  }

  public hydra_ui_event_id_a(slot: number, index: number): number {
    const ed = this.getSlot(slot);
    if (ed === null) return 0;
    const i = index | 0;
    if (i < 0 || i >= ed.events.count) return 0;
    return ed.events.idA[i];
  }

  public hydra_ui_event_id_b(slot: number, index: number): number {
    const ed = this.getSlot(slot);
    if (ed === null) return 0;
    const i = index | 0;
    if (i < 0 || i >= ed.events.count) return 0;
    return ed.events.idB[i];
  }

  public hydra_ui_event_val_a(slot: number, index: number): number {
    const ed = this.getSlot(slot);
    if (ed === null) return 0.0;
    const i = index | 0;
    if (i < 0 || i >= ed.events.count) return 0.0;
    return ed.events.valA[i];
  }

  public hydra_ui_cmd_overflow(slot: number): number {
    const ed = this.getSlot(slot);
    if (ed === null) return 0;
    return ed.commands.overflowCount;
  }

  public hydra_ui_text_overflow(slot: number): number {
    const ed = this.getSlot(slot);
    if (ed === null) return 0;
    return ed.commands.textOverflowCount;
  }

  public hydra_ui_poly_overflow(slot: number): number {
    const ed = this.getSlot(slot);
    if (ed === null) return 0;
    return ed.commands.polyOverflowCount;
  }

  public hydra_ui_text_arena_used(slot: number): number {
    const ed = this.getSlot(slot);
    if (ed === null) return 0;
    return ed.commands.textArenaUsed;
  }

  public hydra_ui_poly_used(slot: number): number {
    const ed = this.getSlot(slot);
    if (ed === null) return 0;
    return ed.commands.polyUsed;
  }

  public hydra_ui_get_active_tab(slot: number): number {
    const ed = this.getSlot(slot);
    if (ed === null) return 0;
    return ed.state.activeTab;
  }

  public hydra_ui_get_bypass(slot: number): number {
    const ed = this.getSlot(slot);
    if (ed === null) return 0;
    return ed.state.bypassed;
  }

  public hydra_ui_get_preset_index(slot: number): number {
    const ed = this.getSlot(slot);
    if (ed === null) return 0;
    return ed.state.presetIndex;
  }

  public hydra_ui_get_preset_modified(slot: number): number {
    const ed = this.getSlot(slot);
    if (ed === null) return 0;
    return ed.state.presetModified;
  }

  public hydra_ui_event_clear(slot: number): number {
    const ed = this.getSlot(slot);
    if (ed === null) return 0;
    ed.events.clear();
    return 1;
  }
}

const gApi = new HydraUiNativeApi();

export const HYDRA_UI_EXPORTS = {
  hydra_ui_create: (): number => gApi.hydra_ui_create(),
  hydra_ui_destroy: (slot: number): number => gApi.hydra_ui_destroy(slot),
  hydra_ui_tick: (slot: number, nowMs: number): number => gApi.hydra_ui_tick(slot, nowMs),
  hydra_ui_pointer_down: (slot: number, x: number, y: number, mod: number, nowMs: number): number =>
    gApi.hydra_ui_pointer_down(slot, x, y, mod, nowMs),
  hydra_ui_pointer_move: (slot: number, x: number, y: number, mod: number): number =>
    gApi.hydra_ui_pointer_move(slot, x, y, mod),
  hydra_ui_pointer_up: (slot: number): number => gApi.hydra_ui_pointer_up(slot),
  hydra_ui_pointer_leave: (slot: number): number => gApi.hydra_ui_pointer_leave(slot),
  hydra_ui_wheel: (slot: number, x: number, y: number, dy: number, mod: number): number =>
    gApi.hydra_ui_wheel(slot, x, y, dy, mod),
  hydra_ui_key_down: (slot: number, keyCode: number, charCode: number, mod: number): number =>
    gApi.hydra_ui_key_down(slot, keyCode, charCode, mod),
  hydra_ui_focus_lost: (slot: number): number => gApi.hydra_ui_focus_lost(slot),
  hydra_ui_sync_param: (slot: number, id: number, val: number): number =>
    gApi.hydra_ui_sync_param(slot, id, val),
  hydra_ui_get_param: (slot: number, id: number): number => gApi.hydra_ui_get_param(slot, id),
  hydra_ui_sync_bypass: (slot: number, bypassed: number): number =>
    gApi.hydra_ui_sync_bypass(slot, bypassed),
  hydra_ui_sync_telemetry: (
    slot: number,
    bpm: number,
    playing: number,
    beatPhase: number,
    tapStatus: number,
    revClamped: number,
    revReqMs: number,
    revEffMs: number
  ): number =>
    gApi.hydra_ui_sync_telemetry(slot, bpm, playing, beatPhase, tapStatus, revClamped, revReqMs, revEffMs),
  hydra_ui_sync_prefs: (
    slot: number,
    mixLock: number,
    tempoLock: number,
    uiScalePercent: number,
    animPaused: number
  ): number => gApi.hydra_ui_sync_prefs(slot, mixLock, tempoLock, uiScalePercent, animPaused),
  hydra_ui_set_contextual_help: (slot: number, enabled: number): number =>
    gApi.hydra_ui_set_contextual_help(slot, enabled),
  hydra_ui_dismiss_tooltip: (slot: number): number =>
    gApi.hydra_ui_dismiss_tooltip(slot),
  hydra_ui_get_slot_param: (slot: number, abSlot: number, id: number): number =>
    gApi.hydra_ui_get_slot_param(slot, abSlot, id),
  hydra_ui_set_slot_param: (slot: number, abSlot: number, id: number, val: number): number =>
    gApi.hydra_ui_set_slot_param(slot, abSlot, id, val),
  hydra_ui_sync_ab_meta: (
    slot: number,
    activeSlot: number,
    aIdx: number,
    aUser: number,
    aMod: number,
    bIdx: number,
    bUser: number,
    bMod: number
  ): number => gApi.hydra_ui_sync_ab_meta(slot, activeSlot, aIdx, aUser, aMod, bIdx, bUser, bMod),
  hydra_ui_get_workflow_int: (slot: number, fieldId: number): number =>
    gApi.hydra_ui_get_workflow_int(slot, fieldId),
  hydra_ui_set_user_preset_count: (slot: number, count: number): number =>
    gApi.hydra_ui_set_user_preset_count(slot, count),
  hydra_ui_text_buf_clear: (slot: number): number => gApi.hydra_ui_text_buf_clear(slot),
  hydra_ui_text_buf_push: (slot: number, charCode: number): number =>
    gApi.hydra_ui_text_buf_push(slot, charCode),
  hydra_ui_text_buf_commit: (slot: number, targetKind: number, index: number): number =>
    gApi.hydra_ui_text_buf_commit(slot, targetKind, index),
  hydra_ui_pending_text_len: (slot: number): number => gApi.hydra_ui_pending_text_len(slot),
  hydra_ui_pending_text_char: (slot: number, idx: number): number =>
    gApi.hydra_ui_pending_text_char(slot, idx),
  hydra_ui_stage_user_param: (slot: number, id: number, val: number): number =>
    gApi.hydra_ui_stage_user_param(slot, id, val),
  hydra_ui_commit_user_preset: (
    slot: number,
    userIndex: number,
    respectLocks: number,
    recordHistory: number
  ): number => gApi.hydra_ui_commit_user_preset(slot, userIndex, respectLocks, recordHistory),
  hydra_ui_render: (slot: number): number => gApi.hydra_ui_render(slot),
  hydra_ui_cmd_count: (slot: number): number => gApi.hydra_ui_cmd_count(slot),
  hydra_ui_cmd_overflow: (slot: number): number => gApi.hydra_ui_cmd_overflow(slot),
  hydra_ui_text_overflow: (slot: number): number => gApi.hydra_ui_text_overflow(slot),
  hydra_ui_poly_overflow: (slot: number): number => gApi.hydra_ui_poly_overflow(slot),
  hydra_ui_cmd_opcode: (slot: number, idx: number): number => gApi.hydra_ui_cmd_opcode(slot, idx),
  hydra_ui_cmd_x: (slot: number, idx: number): number => gApi.hydra_ui_cmd_x(slot, idx),
  hydra_ui_cmd_y: (slot: number, idx: number): number => gApi.hydra_ui_cmd_y(slot, idx),
  hydra_ui_cmd_w: (slot: number, idx: number): number => gApi.hydra_ui_cmd_w(slot, idx),
  hydra_ui_cmd_h: (slot: number, idx: number): number => gApi.hydra_ui_cmd_h(slot, idx),
  hydra_ui_cmd_p0: (slot: number, idx: number): number => gApi.hydra_ui_cmd_p0(slot, idx),
  hydra_ui_cmd_p1: (slot: number, idx: number): number => gApi.hydra_ui_cmd_p1(slot, idx),
  hydra_ui_cmd_p2: (slot: number, idx: number): number => gApi.hydra_ui_cmd_p2(slot, idx),
  hydra_ui_cmd_color: (slot: number, idx: number): number => gApi.hydra_ui_cmd_color(slot, idx),
  hydra_ui_cmd_color2: (slot: number, idx: number): number => gApi.hydra_ui_cmd_color2(slot, idx),
  hydra_ui_cmd_text_offset: (slot: number, idx: number): number => gApi.hydra_ui_cmd_text_offset(slot, idx),
  hydra_ui_cmd_text_length: (slot: number, idx: number): number => gApi.hydra_ui_cmd_text_length(slot, idx),
  hydra_ui_text_arena_used: (slot: number): number => gApi.hydra_ui_text_arena_used(slot),
  hydra_ui_text_arena_char: (slot: number, idx: number): number => gApi.hydra_ui_text_arena_char(slot, idx),
  hydra_ui_poly_used: (slot: number): number => gApi.hydra_ui_poly_used(slot),
  hydra_ui_poly_x: (slot: number, idx: number): number => gApi.hydra_ui_poly_x(slot, idx),
  hydra_ui_poly_y: (slot: number, idx: number): number => gApi.hydra_ui_poly_y(slot, idx),
  hydra_ui_get_active_tab: (slot: number): number => gApi.hydra_ui_get_active_tab(slot),
  hydra_ui_get_bypass: (slot: number): number => gApi.hydra_ui_get_bypass(slot),
  hydra_ui_get_preset_index: (slot: number): number => gApi.hydra_ui_get_preset_index(slot),
  hydra_ui_get_preset_modified: (slot: number): number => gApi.hydra_ui_get_preset_modified(slot),
  hydra_ui_event_count: (slot: number): number => gApi.hydra_ui_event_count(slot),
  hydra_ui_event_type: (slot: number, idx: number): number => gApi.hydra_ui_event_type(slot, idx),
  hydra_ui_event_id_a: (slot: number, idx: number): number => gApi.hydra_ui_event_id_a(slot, idx),
  hydra_ui_event_id_b: (slot: number, idx: number): number => gApi.hydra_ui_event_id_b(slot, idx),
  hydra_ui_event_val_a: (slot: number, idx: number): number => gApi.hydra_ui_event_val_a(slot, idx),
  hydra_ui_event_clear: (slot: number): number => gApi.hydra_ui_event_clear(slot),
};

declare const console: { log(value: number): void };

const __hydraKeepAlive = new Uint8Array(0);
if (__hydraKeepAlive.length > 0) {
  const s = HYDRA_UI_EXPORTS.hydra_ui_create();
  const sink =
    HYDRA_UI_EXPORTS.hydra_ui_tick(s, 16.0) +
    HYDRA_UI_EXPORTS.hydra_ui_pointer_down(s, 100.0, 100.0, 0, 16.0) +
    HYDRA_UI_EXPORTS.hydra_ui_pointer_move(s, 100.0, 90.0, 0) +
    HYDRA_UI_EXPORTS.hydra_ui_pointer_up(s) +
    HYDRA_UI_EXPORTS.hydra_ui_pointer_leave(s) +
    HYDRA_UI_EXPORTS.hydra_ui_wheel(s, 100.0, 100.0, -10.0, 0) +
    HYDRA_UI_EXPORTS.hydra_ui_key_down(s, 13, 0, 0) +
    HYDRA_UI_EXPORTS.hydra_ui_focus_lost(s) +
    HYDRA_UI_EXPORTS.hydra_ui_sync_param(s, 12, 500.0) +
    HYDRA_UI_EXPORTS.hydra_ui_get_param(s, 12) +
    HYDRA_UI_EXPORTS.hydra_ui_sync_bypass(s, 0) +
    HYDRA_UI_EXPORTS.hydra_ui_sync_telemetry(s, 120.0, 1, 0.0, 0, 0, 0.0, 0.0) +
    HYDRA_UI_EXPORTS.hydra_ui_sync_prefs(s, 0, 0, 100, 0) +
    HYDRA_UI_EXPORTS.hydra_ui_set_contextual_help(s, 1) +
    HYDRA_UI_EXPORTS.hydra_ui_dismiss_tooltip(s) +
    HYDRA_UI_EXPORTS.hydra_ui_get_slot_param(s, 0, 12) +
    HYDRA_UI_EXPORTS.hydra_ui_set_slot_param(s, 1, 12, 420.0) +
    HYDRA_UI_EXPORTS.hydra_ui_sync_ab_meta(s, 0, 0, 0, 0, 0, 0, 0) +
    HYDRA_UI_EXPORTS.hydra_ui_get_workflow_int(s, 0) +
    HYDRA_UI_EXPORTS.hydra_ui_set_user_preset_count(s, 0) +
    HYDRA_UI_EXPORTS.hydra_ui_text_buf_clear(s) +
    HYDRA_UI_EXPORTS.hydra_ui_text_buf_push(s, 65) +
    HYDRA_UI_EXPORTS.hydra_ui_text_buf_commit(s, 0, 0) +
    HYDRA_UI_EXPORTS.hydra_ui_pending_text_len(s) +
    HYDRA_UI_EXPORTS.hydra_ui_pending_text_char(s, 0) +
    HYDRA_UI_EXPORTS.hydra_ui_stage_user_param(s, 12, 350.0) +
    HYDRA_UI_EXPORTS.hydra_ui_commit_user_preset(s, 0, 1, 1) +
    HYDRA_UI_EXPORTS.hydra_ui_render(s) +
    HYDRA_UI_EXPORTS.hydra_ui_cmd_count(s) +
    HYDRA_UI_EXPORTS.hydra_ui_cmd_overflow(s) +
    HYDRA_UI_EXPORTS.hydra_ui_text_overflow(s) +
    HYDRA_UI_EXPORTS.hydra_ui_poly_overflow(s) +
    HYDRA_UI_EXPORTS.hydra_ui_cmd_opcode(s, 0) +
    HYDRA_UI_EXPORTS.hydra_ui_cmd_x(s, 0) +
    HYDRA_UI_EXPORTS.hydra_ui_cmd_y(s, 0) +
    HYDRA_UI_EXPORTS.hydra_ui_cmd_w(s, 0) +
    HYDRA_UI_EXPORTS.hydra_ui_cmd_h(s, 0) +
    HYDRA_UI_EXPORTS.hydra_ui_cmd_p0(s, 0) +
    HYDRA_UI_EXPORTS.hydra_ui_cmd_p1(s, 0) +
    HYDRA_UI_EXPORTS.hydra_ui_cmd_p2(s, 0) +
    HYDRA_UI_EXPORTS.hydra_ui_cmd_color(s, 0) +
    HYDRA_UI_EXPORTS.hydra_ui_cmd_color2(s, 0) +
    HYDRA_UI_EXPORTS.hydra_ui_cmd_text_offset(s, 0) +
    HYDRA_UI_EXPORTS.hydra_ui_cmd_text_length(s, 0) +
    HYDRA_UI_EXPORTS.hydra_ui_text_arena_used(s) +
    HYDRA_UI_EXPORTS.hydra_ui_text_arena_char(s, 0) +
    HYDRA_UI_EXPORTS.hydra_ui_poly_used(s) +
    HYDRA_UI_EXPORTS.hydra_ui_poly_x(s, 0) +
    HYDRA_UI_EXPORTS.hydra_ui_poly_y(s, 0) +
    HYDRA_UI_EXPORTS.hydra_ui_get_active_tab(s) +
    HYDRA_UI_EXPORTS.hydra_ui_get_bypass(s) +
    HYDRA_UI_EXPORTS.hydra_ui_get_preset_index(s) +
    HYDRA_UI_EXPORTS.hydra_ui_get_preset_modified(s) +
    HYDRA_UI_EXPORTS.hydra_ui_event_count(s) +
    HYDRA_UI_EXPORTS.hydra_ui_event_type(s, 0) +
    HYDRA_UI_EXPORTS.hydra_ui_event_id_a(s, 0) +
    HYDRA_UI_EXPORTS.hydra_ui_event_id_b(s, 0) +
    HYDRA_UI_EXPORTS.hydra_ui_event_val_a(s, 0) +
    HYDRA_UI_EXPORTS.hydra_ui_event_clear(s) +
    HYDRA_UI_EXPORTS.hydra_ui_destroy(s);
  console.log(sink);
}
