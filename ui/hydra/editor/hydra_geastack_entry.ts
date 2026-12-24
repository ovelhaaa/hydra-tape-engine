/**
 * HYDRA — GeaStack Native UI Entry Point (C++20 / VSTGUI Bridge Surface)
 *
 * Adapted from MORSE's `experiments/geastack-ui/src/morse_ui_entry.ts` architecture.
 * Compiles with `@geastack/compiler@1.0.101` (STRICT mode — NO `--dynamic-fallback`)
 * into a self-contained C++20 translation unit bridged to native VSTGUI hosts.
 *
 * Exposes slot-based lifecycle, pointer/wheel dispatch, animation ticking,
 * host parameter synchronization, RenderCommandBuffer SoA inspection, and
 * UiEventQueue draining using flat numeric primitives.
 */

import { HydraEditor } from './HydraEditor';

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
  hydra_ui_sync_param: (slot: number, id: number, val: number): number =>
    gApi.hydra_ui_sync_param(slot, id, val),
  hydra_ui_get_param: (slot: number, id: number): number => gApi.hydra_ui_get_param(slot, id),
  hydra_ui_sync_bypass: (slot: number, bypassed: number): number =>
    gApi.hydra_ui_sync_bypass(slot, bypassed),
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
  hydra_ui_event_val_a: (slot: number, idx: number): number => gApi.hydra_ui_event_val_a(slot, idx),
  hydra_ui_event_clear: (slot: number): number => gApi.hydra_ui_event_clear(slot),
};

// Guarded non-executing reference using opaque Uint8Array(0) length (matching MORSE's
// `morse_ui_entry.ts`) so `@geastack/compiler` retains the complete `HYDRA_UI_EXPORTS`
// record struct and the entire `HydraEditor` render/interaction call graph.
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
    HYDRA_UI_EXPORTS.hydra_ui_sync_param(s, 12, 500.0) +
    HYDRA_UI_EXPORTS.hydra_ui_get_param(s, 12) +
    HYDRA_UI_EXPORTS.hydra_ui_sync_bypass(s, 0) +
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
    HYDRA_UI_EXPORTS.hydra_ui_event_val_a(s, 0) +
    HYDRA_UI_EXPORTS.hydra_ui_event_clear(s) +
    HYDRA_UI_EXPORTS.hydra_ui_destroy(s);
  console.log(sink);
}
