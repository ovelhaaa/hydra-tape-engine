/**
 * HYDRA — Platform-Independent Graphical Editor Controller & Renderer
 *
 * Generates the complete 1200x760 RenderCommandBuffer, processes platform-
 * independent pointer/wheel/timing events, and emits DAW-compatible parameter
 * gesture events via `UiEventQueue`.
 *
 * ZERO DOM, browser, React, CSS, Web Audio, or LocalStorage dependencies.
 * Designed for Canvas 2D on the web and future C++ / VSTGUI compilation via GeaStack.
 */

import { drawPresetHeader } from '../../warehouse/controls/PresetHeader';
import { drawToggleButton } from '../../warehouse/controls/ToggleButton';
import { UiEventQueue } from '../../warehouse/core/UiEvents';
import { HitRegionRegistry, HitTestResult } from '../../warehouse/interaction/HitTest';
import {
  computeVerticalDragDeltaNorm,
  computeWheelDeltaNorm,
  hasPointerModifier,
  isValidPointerCoord,
  POINTER_MOD_DOUBLE_CLICK,
  POINTER_MOD_SHIFT,
} from '../../warehouse/interaction/PointerState';
import {
  drawChassisFrame,
  drawEngravedDivider,
  drawHeaderFascia,
} from '../../warehouse/primitives/Panel';
import { RenderCommandBuffer } from '../../warehouse/rendering/RenderCommandBuffer';
import {
  WH_AMBER,
  WH_CHASSIS_BG,
  WH_ORANGE,
} from '../../warehouse/theme/WarehouseTheme';
import { drawHydraHeaderBranding } from '../components/HydraBrandMark';
import { drawHydraCharacterPanel } from '../components/HydraCharacterPanel';
import { drawHydraHeadConsole } from '../components/HydraHeadSelector';
import { drawHydraPerformancePanel } from '../components/HydraPerformancePanel';
import { drawHydraTapeTransport } from '../components/HydraTapeTransport';
import { HYDRA_FACTORY_PRESETS } from '../model/HydraFactoryPresets';
import { HydraEditorState } from '../model/HydraEditorState';
import {
  getHydraParamDescriptor,
  toggleHeadBitInMask,
} from '../model/HydraParamCatalog';
import {
  HYDRA_PARAM_ACTIVE_HEADS,
  HYDRA_PARAM_BPM,
  HYDRA_PARAM_DELAY_ACTIVE,
  HYDRA_TAB_COUNT,
} from '../model/HydraParamIds';
import {
  BYPASS_BTN_H,
  BYPASS_BTN_W,
  BYPASS_BTN_X,
  BYPASS_BTN_Y,
  DELAY_ENGAGE_H,
  DELAY_ENGAGE_W,
  DELAY_ENGAGE_X,
  DELAY_ENGAGE_Y,
  HEADER_H,
  HEADER_W,
  HEADER_X,
  HEADER_Y,
  HIT_ANIM_TOGGLE,
  HIT_BYPASS_TOGGLE,
  HIT_ENUM_OPTION,
  HIT_HEAD_BIT,
  HIT_KNOB,
  HIT_NONE,
  HIT_PRESET_NEXT,
  HIT_PRESET_PREV,
  HIT_TAB_SELECT,
  HIT_TAP_BUTTON,
  HIT_TOGGLE,
  HYDRA_LOGICAL_HEIGHT,
  HYDRA_LOGICAL_WIDTH,
  PRESET_BAR_H,
  PRESET_BAR_W,
  PRESET_BAR_X,
  PRESET_BAR_Y,
  PRESET_STEP_W,
} from './HydraLayout';

const KNOB_DRAG_SENSITIVITY_PX = 160.0;
const DOUBLE_CLICK_WINDOW_MS = 340.0;

export class HydraEditor {
  public state: HydraEditorState = new HydraEditorState();
  public commands: RenderCommandBuffer = new RenderCommandBuffer();
  public events: UiEventQueue = new UiEventQueue();
  public hits: HitRegionRegistry = new HitRegionRegistry();

  private tmpHit: HitTestResult = new HitTestResult();

  constructor() {
    this.state.width = HYDRA_LOGICAL_WIDTH;
    this.state.height = HYDRA_LOGICAL_HEIGHT;
    this.renderFrame();
  }

  // =========================================================================
  // Host-facing Parameter API (DAW automation & bridge compatible)
  // =========================================================================

  public getParameterValue(paramId: number): number {
    return this.state.getParam(paramId);
  }

  public beginParameterGesture(paramId: number): void {
    this.events.pushBeginParam(paramId);
  }

  public setParameterValue(paramId: number, plainValue: number): number {
    const desc = getHydraParamDescriptor(paramId);
    if (!desc) return 0;
    const changed = this.state.setParamInternal(paramId, plainValue, true);
    if (changed !== 0) {
      this.events.pushChangeParam(paramId, this.state.getParam(paramId));
    }
    return changed;
  }

  public endParameterGesture(paramId: number): void {
    this.events.pushEndParam(paramId);
  }

  public resetParameterToDefault(paramId: number): number {
    const desc = getHydraParamDescriptor(paramId);
    if (!desc) return 0;
    this.events.pushBeginParam(paramId);
    const changed = this.state.setParamInternal(paramId, desc.defaultValue, true);
    this.events.pushResetParam(paramId, desc.defaultValue);
    this.events.pushChangeParam(paramId, desc.defaultValue);
    this.events.pushEndParam(paramId);
    return changed;
  }

  /**
   * Synchronizes host/engine state INTO the editor without emitting outgoing
   * UI events (prevents host <-> UI feedback loops).
   */
  public syncHostParameter(paramId: number, plainValue: number): number {
    return this.state.setParamInternal(paramId, plainValue, false);
  }

  public applyParameterSnapshot(values: Float64Array, presetLabel: string = ''): void {
    this.state.applySnapshotArray(values, presetLabel);
  }

  public syncHostBypass(bypassed: boolean): void {
    const next = bypassed ? 1 : 0;
    if (this.state.bypassed !== next) {
      this.state.bypassed = next;
      this.state.resetAnimationClock();
      this.state.dirty.markFull(this.state.width, this.state.height);
    }
  }

  public syncHostRoutingState(routingState: number): void {
    const next = routingState | 0;
    if (next < 0 || next > 2) return;
    if (this.state.hostRoutingState !== next) {
      this.state.hostRoutingState = next;
      this.state.resetAnimationClock();
      this.state.dirty.markFull(this.state.width, this.state.height);
    }
  }

  public syncTransportTelemetry(
    bpm: number,
    playing: boolean,
    beatPhase: number,
    tapStatus: number,
    reverseClamped: boolean,
    reverseRequestedMs: number,
    reverseEffectiveMs: number
  ): void {
    let changed = false;
    if (Number.isFinite(bpm) && bpm >= 30 && bpm <= 300 && Math.abs(this.state.transportBpm - bpm) > 0.05) {
      this.state.transportBpm = bpm;
      this.state.params[HYDRA_PARAM_BPM] = bpm;
      changed = true;
    }
    const playInt = playing ? 1 : 0;
    if (this.state.transportPlaying !== playInt) {
      this.state.transportPlaying = playInt;
      changed = true;
    }
    if (Number.isFinite(beatPhase)) {
      this.state.transportBeatPhase = beatPhase;
    }
    if (this.state.tapStatus !== (tapStatus | 0)) {
      this.state.tapStatus = tapStatus | 0;
      changed = true;
    }
    const clampInt = reverseClamped ? 1 : 0;
    if (this.state.reverseClamped !== clampInt) {
      this.state.reverseClamped = clampInt;
      this.state.reverseRequestedMs = Number.isFinite(reverseRequestedMs) ? reverseRequestedMs : 0;
      this.state.reverseEffectiveMs = Number.isFinite(reverseEffectiveMs) ? reverseEffectiveMs : 0;
      changed = true;
    }
    if (changed) {
      this.state.dirty.markFull(this.state.width, this.state.height);
    }
  }

  public setAnimationPaused(paused: boolean): void {
    const next = paused ? 1 : 0;
    if (this.state.animationPaused !== next) {
      this.state.animationPaused = next;
      this.state.resetAnimationClock();
      this.state.dirty.markFull(this.state.width, this.state.height);
    }
  }

  public tick(nowMs: number): number {
    const animChanged = this.state.advanceAnimation(nowMs);
    if (this.state.tapFlashUntilMs > 0 && nowMs >= this.state.tapFlashUntilMs) {
      this.state.tapFlashUntilMs = 0;
      this.state.dirty.markFull(this.state.width, this.state.height);
      return 1;
    }
    return animChanged;
  }

  // =========================================================================
  // Platform-Independent Pointer & Wheel Interaction
  // =========================================================================

  public onPointerDown(x: number, y: number, modifiers: number, nowMs: number): number {
    if (!isValidPointerCoord(x, y)) return 0;
    this.state.hostTimeMs = nowMs;

    if (this.hits.hitTest(x, y, this.tmpHit) === 0) {
      this.state.pressKind = HIT_NONE;
      return 0;
    }

    const kind = this.tmpHit.kind;
    const targetId = this.tmpHit.targetId;
    const aux = this.tmpHit.aux;

    const isDblClick =
      hasPointerModifier(modifiers, POINTER_MOD_DOUBLE_CLICK) ||
      (kind === this.state.lastClickKind &&
        targetId === this.state.lastClickTargetId &&
        nowMs - this.state.lastClickTimeMs <= DOUBLE_CLICK_WINDOW_MS &&
        nowMs >= this.state.lastClickTimeMs);

    this.state.lastClickTimeMs = nowMs;
    this.state.lastClickKind = kind;
    this.state.lastClickTargetId = targetId;

    this.state.pressKind = kind;
    this.state.pressTargetId = targetId;
    this.state.pressAux = aux;

    if (kind === HIT_KNOB) {
      if (isDblClick) {
        this.resetParameterToDefault(targetId);
        this.state.dragKind = HIT_NONE;
        this.state.dragParamId = -1;
        this.state.lastClickKind = HIT_NONE;
        this.state.lastClickTargetId = -1;
        this.state.lastClickTimeMs = -10000;
        return 1;
      }
      this.state.dragKind = HIT_KNOB;
      this.state.dragParamId = targetId;
      this.state.dragStartY = y;
      this.state.dragLastY = y;
      this.state.dragFine = hasPointerModifier(modifiers, POINTER_MOD_SHIFT) ? 1 : 0;
      this.beginParameterGesture(targetId);
      this.state.dirty.markFull(this.state.width, this.state.height);
      return 1;
    }

    if (kind === HIT_TOGGLE) {
      const cur = this.state.getParam(targetId);
      const next = cur >= 0.5 ? 0.0 : 1.0;
      this.beginParameterGesture(targetId);
      this.state.setParamInternal(targetId, next, true);
      this.events.pushInstantParam(targetId, next);
      this.endParameterGesture(targetId);
      return 1;
    }

    if (kind === HIT_HEAD_BIT) {
      const curMask = this.state.getParam(HYDRA_PARAM_ACTIVE_HEADS);
      const nextMask = toggleHeadBitInMask(curMask, aux);
      if (nextMask !== curMask) {
        this.beginParameterGesture(HYDRA_PARAM_ACTIVE_HEADS);
        this.state.setParamInternal(HYDRA_PARAM_ACTIVE_HEADS, nextMask, true);
        this.events.pushInstantParam(HYDRA_PARAM_ACTIVE_HEADS, nextMask);
        this.endParameterGesture(HYDRA_PARAM_ACTIVE_HEADS);
      } else {
        this.state.dirty.markFull(this.state.width, this.state.height);
      }
      return 1;
    }

    if (kind === HIT_TAP_BUTTON) {
      this.state.tapFlashUntilMs = nowMs + 120.0;
      this.events.pushTapTempo();
      this.state.dirty.markFull(this.state.width, this.state.height);
      return 1;
    }

    if (kind === HIT_PRESET_PREV || kind === HIT_PRESET_NEXT) {
      const delta = kind === HIT_PRESET_NEXT ? 1 : -1;
      const nextIdx = this.state.presetIndex + delta;
      this.state.applyPresetIndex(nextIdx);
      this.events.pushSelectPreset(this.state.presetIndex);
      return 1;
    }

    if (kind === HIT_BYPASS_TOGGLE) {
      this.state.bypassed = this.state.bypassed !== 0 ? 0 : 1;
      this.state.resetAnimationClock();
      this.events.pushToggleBypass(this.state.bypassed);
      this.state.dirty.markFull(this.state.width, this.state.height);
      return 1;
    }

    if (kind === HIT_TAB_SELECT) {
      if (aux >= 0 && aux < HYDRA_TAB_COUNT && this.state.activeTab !== aux) {
        this.state.activeTab = aux;
      }
      this.state.dirty.markFull(this.state.width, this.state.height);
      return 1;
    }

    if (kind === HIT_ENUM_OPTION) {
      const prev = this.state.getParam(targetId);
      if (Math.round(prev) !== aux) {
        this.beginParameterGesture(targetId);
        this.state.setParamInternal(targetId, aux, true);
        this.events.pushInstantParam(targetId, aux);
        this.endParameterGesture(targetId);
      } else {
        this.state.dirty.markFull(this.state.width, this.state.height);
      }
      return 1;
    }

    if (kind === HIT_ANIM_TOGGLE) {
      this.state.animationPaused = this.state.animationPaused !== 0 ? 0 : 1;
      this.state.resetAnimationClock();
      this.state.dirty.markFull(this.state.width, this.state.height);
      return 1;
    }

    return 0;
  }

  public onPointerMove(x: number, y: number, modifiers: number): number {
    if (!isValidPointerCoord(x, y)) return 0;

    if (this.state.dragKind === HIT_KNOB && this.state.dragParamId >= 0) {
      const dy = y - this.state.dragLastY;
      this.state.dragLastY = y;
      if (Math.abs(y - this.state.dragStartY) > 3.0) {
        this.state.lastClickKind = HIT_NONE;
        this.state.lastClickTargetId = -1;
        this.state.lastClickTimeMs = -10000;
      }
      const isFine = hasPointerModifier(modifiers, POINTER_MOD_SHIFT);
      this.state.dragFine = isFine ? 1 : 0;
      const desc = getHydraParamDescriptor(this.state.dragParamId);
      if (!desc) return 0;
      const deltaNorm = computeVerticalDragDeltaNorm(dy, KNOB_DRAG_SENSITIVITY_PX, isFine);
      if (Math.abs(deltaNorm) > 1e-9) {
        const curNorm = desc.normalize(this.state.getParam(this.state.dragParamId));
        const nextVal = desc.denormalize(curNorm + deltaNorm);
        this.setParameterValue(this.state.dragParamId, nextVal);
      }
      return 1;
    }

    const hit = this.hits.hitTest(x, y, this.tmpHit);
    const nextKind = hit !== 0 ? this.tmpHit.kind : HIT_NONE;
    const nextTarget = hit !== 0 ? this.tmpHit.targetId : -1;
    const nextAux = hit !== 0 ? this.tmpHit.aux : 0;

    if (
      nextKind !== this.state.hoverKind ||
      nextTarget !== this.state.hoverTargetId ||
      nextAux !== this.state.hoverAux
    ) {
      this.state.hoverKind = nextKind;
      this.state.hoverTargetId = nextTarget;
      this.state.hoverAux = nextAux;
      this.state.dirty.markFull(this.state.width, this.state.height);
      return 1;
    }
    return 0;
  }

  public onPointerUp(): number {
    let changed = 0;
    if (this.state.dragKind === HIT_KNOB && this.state.dragParamId >= 0) {
      this.endParameterGesture(this.state.dragParamId);
      this.state.dragKind = HIT_NONE;
      this.state.dragParamId = -1;
      this.state.dragFine = 0;
      changed = 1;
    }
    if (this.state.pressKind !== HIT_NONE) {
      this.state.pressKind = HIT_NONE;
      this.state.pressTargetId = -1;
      this.state.pressAux = 0;
      changed = 1;
    }
    if (changed !== 0) {
      this.state.dirty.markFull(this.state.width, this.state.height);
    }
    return changed;
  }

  public onPointerLeave(): void {
    // Keep active knob drag alive when pointer capture leaves the canvas!
    if (this.state.dragKind !== HIT_NONE) return;
    if (this.state.hoverKind !== HIT_NONE) {
      this.state.hoverKind = HIT_NONE;
      this.state.hoverTargetId = -1;
      this.state.hoverAux = 0;
      this.state.dirty.markFull(this.state.width, this.state.height);
    }
  }

  public onWheel(x: number, y: number, deltaY: number, modifiers: number): number {
    if (!isValidPointerCoord(x, y)) return 0;
    if (this.hits.hitTest(x, y, this.tmpHit) === 0) return 0;
    if (this.tmpHit.kind !== HIT_KNOB) return 0;

    const paramId = this.tmpHit.targetId;
    const desc = getHydraParamDescriptor(paramId);
    if (!desc) return 0;
    const isFine = hasPointerModifier(modifiers, POINTER_MOD_SHIFT);
    const deltaNorm = computeWheelDeltaNorm(deltaY, isFine);
    if (deltaNorm === 0.0) return 0;

    const curNorm = desc.normalize(this.state.getParam(paramId));
    const nextVal = desc.denormalize(curNorm + deltaNorm);
    this.beginParameterGesture(paramId);
    this.setParameterValue(paramId, nextVal);
    this.endParameterGesture(paramId);
    return 1;
  }

  // =========================================================================
  // Full Portable Vector Frame Rendering
  // =========================================================================

  public renderFrame(): number {
    const cmd = this.commands;
    const hits = this.hits;
    const st = this.state;

    cmd.reset();
    hits.reset();

    // 1. Bolted Warm Industrial Aluminum Chassis Frame (with outer dark steel lip)
    drawChassisFrame(cmd, st.width, st.height, WH_CHASSIS_BG);

    // 2. Integrated Full-Width Header Fascia
    drawHeaderFascia(cmd, 6, 6, st.width - 12, HEADER_Y + HEADER_H - 4);
    drawHydraHeaderBranding(cmd, HEADER_X + 18, HEADER_Y + 4);

    // Preset Header with tactile Prev/Next Steppers
    const hoverPrev = st.hoverKind === HIT_PRESET_PREV;
    const hoverNext = st.hoverKind === HIT_PRESET_NEXT;
    const pressPrev = st.pressKind === HIT_PRESET_PREV;
    const pressNext = st.pressKind === HIT_PRESET_NEXT;
    hits.addRect(HIT_PRESET_PREV, 0, 0, PRESET_BAR_X, PRESET_BAR_Y, PRESET_STEP_W, PRESET_BAR_H);
    hits.addRect(
      HIT_PRESET_NEXT,
      0,
      0,
      PRESET_BAR_X + PRESET_BAR_W - PRESET_STEP_W,
      PRESET_BAR_Y,
      PRESET_STEP_W,
      PRESET_BAR_H
    );
    drawPresetHeader(
      cmd,
      PRESET_BAR_X,
      PRESET_BAR_Y,
      PRESET_BAR_W,
      PRESET_BAR_H,
      st.presetIndex,
      HYDRA_FACTORY_PRESETS.length,
      st.presetName,
      st.presetModified !== 0,
      hoverPrev,
      hoverNext,
      pressPrev,
      pressNext
    );

    // Master Echo Relay (delayActive) & Global Clickless Bypass switches
    const echoOn = st.getParam(HYDRA_PARAM_DELAY_ACTIVE) >= 0.5;
    const echoHover = st.hoverKind === HIT_TOGGLE && st.hoverTargetId === HYDRA_PARAM_DELAY_ACTIVE;
    const echoPress = st.pressKind === HIT_TOGGLE && st.pressTargetId === HYDRA_PARAM_DELAY_ACTIVE;
    hits.addRect(HIT_TOGGLE, HYDRA_PARAM_DELAY_ACTIVE, 0, DELAY_ENGAGE_X, DELAY_ENGAGE_Y, DELAY_ENGAGE_W, DELAY_ENGAGE_H);
    drawToggleButton(
      cmd,
      DELAY_ENGAGE_X,
      DELAY_ENGAGE_Y,
      DELAY_ENGAGE_W,
      DELAY_ENGAGE_H,
      echoOn ? 'ECHO ON' : 'ECHO OFF',
      echoOn,
      echoHover,
      echoPress,
      WH_ORANGE,
      9.2,
      false,
      true
    );

    const bypassOn = st.bypassed !== 0;
    const bypassHover = st.hoverKind === HIT_BYPASS_TOGGLE;
    const bypassPress = st.pressKind === HIT_BYPASS_TOGGLE;
    hits.addRect(HIT_BYPASS_TOGGLE, 0, 0, BYPASS_BTN_X, BYPASS_BTN_Y, BYPASS_BTN_W, BYPASS_BTN_H);
    drawToggleButton(
      cmd,
      BYPASS_BTN_X,
      BYPASS_BTN_Y,
      BYPASS_BTN_W,
      BYPASS_BTN_H,
      bypassOn ? 'BYPASSED' : 'ACTIVE',
      bypassOn,
      bypassHover,
      bypassPress,
      WH_AMBER,
      9.2,
      false,
      true
    );

    // 3. Central Recessed Tape Transport Visualization
    drawHydraTapeTransport(cmd, hits, st);

    // 4. Right Head Matrix & Tempo Console
    drawHydraHeadConsole(cmd, hits, st);

    // Full-width machined chassis groove separating upper transport deck from lower controls
    drawEngravedDivider(cmd, 16, 362, st.width - 16, 362, false);

    // 5. Lower-Left Primary Performance Controls
    drawHydraPerformancePanel(cmd, hits, st);

    // 6. Lower-Right Character Bay
    drawHydraCharacterPanel(cmd, hits, st);

    st.dirty.clear();
    return cmd.count;
  }

  // Keep layout reference intact
  public getHeaderWidth(): number {
    return HEADER_W;
  }
}
