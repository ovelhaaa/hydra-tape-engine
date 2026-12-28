/**
 * HYDRA — Warehouse Web Editor Preview Shell
 *
 * Mounts the portable `HydraEditor` onto an HTML5 Canvas 2D surface via
 * `Canvas2DRenderer`, handles proportional viewport scaling + M3.1 UI Scale
 * (75%..150%) + DPR crispness, pointer capture, keyboard input for inline
 * numeric entry / preset search / focused Undo-Redo, wheel/shift/double-click
 * interactions, tab-visibility pause, prefers-reduced-motion awareness, and
 * FPS performance throttling.
 */

import { Canvas2DRenderer } from '../../../ui/backends/canvas/Canvas2DRenderer';
import { HydraEditor } from '../../../ui/hydra/editor/HydraEditor';
import {
  HYDRA_LOGICAL_HEIGHT,
  HYDRA_LOGICAL_WIDTH,
} from '../../../ui/hydra/editor/HydraLayout';
import {
  clientToLogicalCoord,
  KEY_BACKSPACE,
  KEY_DELETE,
  KEY_ENTER,
  KEY_ESCAPE,
  KEY_MOD_ALT,
  KEY_MOD_CTRL,
  KEY_MOD_META,
  KEY_MOD_NONE,
  KEY_MOD_SHIFT,
  KEY_TAB,
  POINTER_MOD_ALT,
  POINTER_MOD_DOUBLE_CLICK,
  POINTER_MOD_NONE,
  POINTER_MOD_SHIFT,
} from '../../../ui/warehouse/interaction/PointerState';
import { HydraWebBridge, HydraWebRuntime } from './HydraWebBridge';
import { WebHostControls } from './WebHostControls';

export interface WarehouseRenderMetrics {
  paintCount: number;
  lastCommandCount: number;
  rafActive: boolean;
}

export interface MountedWarehouseEditor {
  editor: HydraEditor;
  bridge: HydraWebBridge;
  getRenderMetrics: () => WarehouseRenderMetrics;
  dispose: () => void;
}

function readModifiers(e: { shiftKey?: boolean; altKey?: boolean }, extra = 0): number {
  let mod = POINTER_MOD_NONE | extra;
  if (e.shiftKey) mod |= POINTER_MOD_SHIFT;
  if (e.altKey) mod |= POINTER_MOD_ALT;
  return mod;
}

function readKeyModifiers(e: KeyboardEvent): number {
  let mod = KEY_MOD_NONE;
  if (e.shiftKey) mod |= KEY_MOD_SHIFT;
  if (e.ctrlKey) mod |= KEY_MOD_CTRL;
  if (e.altKey) mod |= KEY_MOD_ALT;
  if (e.metaKey) mod |= KEY_MOD_META;
  return mod;
}

function translateKeyEvent(e: KeyboardEvent): { keyCode: number; charCode: number } {
  if (e.key === 'Enter') return { keyCode: KEY_ENTER, charCode: 0 };
  if (e.key === 'Escape') return { keyCode: KEY_ESCAPE, charCode: 0 };
  if (e.key === 'Backspace') return { keyCode: KEY_BACKSPACE, charCode: 0 };
  if (e.key === 'Delete') return { keyCode: KEY_DELETE, charCode: 0 };
  if (e.key === 'Tab') return { keyCode: KEY_TAB, charCode: 0 };
  if (e.key.length === 1) {
    const code = e.key.charCodeAt(0);
    if (code >= 32 && code <= 126) {
      return { keyCode: code, charCode: code };
    }
  }
  return { keyCode: 0, charCode: 0 };
}

export function mountWarehouseEditor(
  runtime: HydraWebRuntime,
  container: HTMLElement
): MountedWarehouseEditor {
  document.body.classList.add('hydra-warehouse-mode');
  container.hidden = false;
  container.innerHTML = '';

  const shell = document.createElement('div');
  shell.className = 'wh-shell';

  const stage = document.createElement('div');
  stage.className = 'wh-stage';

  const canvas = document.createElement('canvas');
  canvas.className = 'wh-faceplate-canvas';
  canvas.width = HYDRA_LOGICAL_WIDTH;
  canvas.height = HYDRA_LOGICAL_HEIGHT;
  canvas.tabIndex = 0;
  canvas.setAttribute('role', 'application');
  canvas.setAttribute('aria-label', 'Warehouse Plugins HYDRA Magnetic Tape Echo');

  // Hidden file input for portable JSON preset import (zero browser popups)
  const importInput = document.createElement('input');
  importInput.type = 'file';
  importInput.accept = '.json,application/json';
  importInput.hidden = true;
  let pendingImportCallback: ((jsonText: string) => void) | null = null;
  const onImportInputChange = () => {
    const file = importInput.files?.[0];
    importInput.value = '';
    if (!file || !pendingImportCallback) return;
    const cb = pendingImportCallback;
    pendingImportCallback = null;
    file.text().then((text) => cb(text)).catch(() => {
      editor.state.setBrowserStatus('IMPORT READ ERROR', 2400);
      paintNow();
    });
  };
  importInput.addEventListener('change', onImportInputChange);

  stage.appendChild(canvas);
  stage.appendChild(importInput);

  const editor = new HydraEditor();
  const renderer = new Canvas2DRenderer();

  const ctx = canvas.getContext('2d', { alpha: false });

  let fpsCapMs = 16.0; // ~60 FPS default
  let hostLowPowerMode = runtime.getSnapshot().lowPowerMode;
  let lastRenderAt = 0;
  let rafId = 0;
  let tooltipTimerId: ReturnType<typeof setTimeout> | null = null;
  let disposed = false;
  let activePointerId: number | null = null;
  let tabHidden = document.hidden;
  let paintCount = 0;
  let hostControlsRef: WebHostControls | null = null;

  const clearTooltipTimer = () => {
    if (tooltipTimerId !== null) {
      clearTimeout(tooltipTimerId);
      tooltipTimerId = null;
    }
  };

  const paintNow = () => {
    if (!ctx || disposed) return;
    editor.renderFrame();
    renderer.render(ctx, editor.commands, {
      logicalWidth: HYDRA_LOGICAL_WIDTH,
      logicalHeight: HYDRA_LOGICAL_HEIGHT,
      dpr: window.devicePixelRatio || 1,
    });
    paintCount += 1;
  };

  const resizeCanvas = () => {
    const rect = stage.getBoundingClientRect();
    const availW = Math.max(320, rect.width - 24);
    const availH = Math.max(220, rect.height - 20);
    const aspect = HYDRA_LOGICAL_WIDTH / HYDRA_LOGICAL_HEIGHT;

    // Respect user UI scale preference (75%..150%) while clamping safely to available stage bounds
    const scaleFactor = Math.max(0.75, Math.min(1.5, editor.state.uiScalePercent / 100));
    const preferredW = HYDRA_LOGICAL_WIDTH * scaleFactor;

    let cssW = Math.min(availW, preferredW);
    let cssH = cssW / aspect;
    if (cssH > availH) {
      cssH = availH;
      cssW = cssH * aspect;
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    canvas.style.width = `${Math.floor(cssW)}px`;
    canvas.style.height = `${Math.floor(cssH)}px`;

    const targetW = Math.max(1, Math.round(cssW * dpr));
    const targetH = Math.max(1, Math.round(cssH * dpr));
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
      editor.state.dirty.markFull(HYDRA_LOGICAL_WIDTH, HYDRA_LOGICAL_HEIGHT);
      paintNow();
    }
  };

  const bridge = new HydraWebBridge(editor, runtime, {
    onScaleChanged: () => {
      resizeCanvas();
      paintNow();
    },
    onAnimationPausedChanged: (paused) => {
      hostControlsRef?.setAnimationPausedState(paused);
      paintNow();
      scheduleLoop();
    },
    onRequestImportFile: (onTextLoaded) => {
      pendingImportCallback = onTextLoaded;
      importInput.click();
    },
    onRequestRepaint: () => {
      paintNow();
      scheduleLoop();
    },
  });

  const reducedMotion =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reducedMotion) {
    editor.setAnimationPaused(true);
  }

  const shouldAnimateContinuous = (): boolean => {
    if (disposed || tabHidden) return false;
    const st = editor.state;
    if (st.tapFlashUntilMs > 0 || st.numericErrorUntilMs > 0 || st.browserStatusUntilMs > 0) {
      return true;
    }
    if (st.animationPaused !== 0) return false;
    if (st.bypassed !== 0) return false;
    if (st.hostRoutingState === 2) return false;
    if (st.params[22] >= 0.5) return false; // freeze
    return true;
  };

  const syncTooltipTimer = () => {
    if (disposed || tabHidden || editor.state.tooltip.pending === 0 || shouldAnimateContinuous()) {
      clearTooltipTimer();
      return;
    }
    if (tooltipTimerId !== null) return;
    const now = performance.now();
    const start = editor.state.tooltip.hoverStartMs >= 0 ? editor.state.tooltip.hoverStartMs : now;
    const remainingMs = Math.max(16, Math.ceil(600 - (now - start)) + 8);
    tooltipTimerId = setTimeout(() => {
      tooltipTimerId = null;
      if (disposed || tabHidden) return;
      if (editor.tick(performance.now()) !== 0 || editor.state.dirty.hasDirty !== 0) {
        paintNow();
      }
      if (editor.state.tooltip.pending !== 0) {
        syncTooltipTimer();
      }
    }, remainingMs);
  };

  const scheduleLoop = () => {
    if (disposed) return;
    if (rafId === 0 && (shouldAnimateContinuous() || editor.state.dirty.hasDirty !== 0)) {
      clearTooltipTimer();
      rafId = requestAnimationFrame(loop);
      return;
    }
    syncTooltipTimer();
  };

  const unsubscribePreview = runtime.subscribe({
    onStateChange: (snap) => {
      hostLowPowerMode = snap.lowPowerMode;
      if (editor.state.dirty.hasDirty !== 0) {
        paintNow();
      }
      scheduleLoop();
    },
    onParamChange: () => {
      if (editor.state.dirty.hasDirty !== 0) {
        paintNow();
      }
      scheduleLoop();
    },
    onControlStateApplied: () => {
      if (editor.state.dirty.hasDirty !== 0) {
        paintNow();
      }
      scheduleLoop();
    },
    onBypassChange: () => {
      if (editor.state.dirty.hasDirty !== 0) {
        paintNow();
      }
      scheduleLoop();
    },
    onTelemetry: () => {
      if (editor.state.dirty.hasDirty !== 0) {
        paintNow();
      }
    },
  });

  const hostControls = new WebHostControls(shell, runtime, {
    onTogglePerformanceCap: (fps30) => {
      fpsCapMs = fps30 ? 33.3 : 16.0;
    },
    onToggleAnimationPaused: (paused) => {
      editor.setAnimationPaused(paused);
      paintNow();
      scheduleLoop();
    },
    onChromeVisibilityChange: () => {
      requestAnimationFrame(resizeCanvas);
    },
  });
  hostControlsRef = hostControls;

  if (reducedMotion || editor.state.animationPaused !== 0) {
    hostControls.setAnimationPausedState(true);
  }

  shell.appendChild(stage);
  container.appendChild(shell);

  const toLogical = (clientX: number, clientY: number): [number, number] => {
    const rect = canvas.getBoundingClientRect();
    return [
      clientToLogicalCoord(clientX, rect.left, rect.width, HYDRA_LOGICAL_WIDTH),
      clientToLogicalCoord(clientY, rect.top, rect.height, HYDRA_LOGICAL_HEIGHT),
    ];
  };

  const onPointerDown = (e: PointerEvent) => {
    clearTooltipTimer();
    if (e.button !== 0 && e.pointerType === 'mouse') {
      if (editor.dismissTooltip() !== 0) {
        paintNow();
      }
      return;
    }
    e.preventDefault();
    try {
      canvas.focus({ preventScroll: true });
    } catch {
      // Ignore if synthetic environment doesn't support focus options
    }
    const [lx, ly] = toLogical(e.clientX, e.clientY);
    const mod = readModifiers(e);
    editor.onPointerDown(lx, ly, mod, performance.now());
    bridge.flushEditorEvents();

    if (editor.state.dragKind !== 0) {
      activePointerId = e.pointerId;
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if capture unsupported in synthetic environments
      }
    }
    paintNow();
    scheduleLoop();
  };

  const onPointerMove = (e: PointerEvent) => {
    const [lx, ly] = toLogical(e.clientX, e.clientY);
    const prevPendingKind = editor.state.tooltip.targetKind;
    const prevPendingId = editor.state.tooltip.targetId;
    const prevPendingAux = editor.state.tooltip.targetAux;
    const prevPendingRegion = editor.state.tooltip.targetRegionIndex;
    const changed = editor.onPointerMove(lx, ly, readModifiers(e), performance.now());
    const targetSwitched =
      editor.state.tooltip.targetKind !== prevPendingKind ||
      editor.state.tooltip.targetId !== prevPendingId ||
      editor.state.tooltip.targetAux !== prevPendingAux ||
      editor.state.tooltip.targetRegionIndex !== prevPendingRegion;
    if (targetSwitched || editor.state.tooltip.pending === 0) {
      clearTooltipTimer();
    }
    if (changed !== 0) {
      bridge.flushEditorEvents();
      if (editor.state.dirty.hasDirty !== 0) {
        paintNow();
      }
    }
    scheduleLoop();
  };

  const onPointerUpOrCancel = (e: PointerEvent) => {
    if (activePointerId !== null && e.pointerId === activePointerId) {
      try {
        if (canvas.hasPointerCapture(e.pointerId)) {
          canvas.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore
      }
      activePointerId = null;
    }
    const changed = editor.onPointerUp();
    if (changed !== 0) {
      bridge.flushEditorEvents();
      paintNow();
      scheduleLoop();
    }
  };

  const onPointerLeave = () => {
    clearTooltipTimer();
    editor.onPointerLeave();
    if (editor.state.dirty.hasDirty !== 0) {
      paintNow();
    }
  };

  const onDoubleClick = (e: MouseEvent) => {
    e.preventDefault();
    clearTooltipTimer();
    try {
      canvas.focus({ preventScroll: true });
    } catch {
      // Ignore
    }
    const [lx, ly] = toLogical(e.clientX, e.clientY);
    editor.onPointerDown(lx, ly, readModifiers(e, POINTER_MOD_DOUBLE_CLICK), performance.now());
    editor.onPointerUp();
    bridge.flushEditorEvents();
    paintNow();
    scheduleLoop();
  };

  const onWheel = (e: WheelEvent) => {
    clearTooltipTimer();
    const [lx, ly] = toLogical(e.clientX, e.clientY);
    const changed = editor.onWheel(lx, ly, e.deltaY, readModifiers(e));
    if (changed !== 0) {
      e.preventDefault();
      bridge.flushEditorEvents();
      paintNow();
      scheduleLoop();
    } else if (editor.state.dirty.hasDirty !== 0) {
      paintNow();
    }
  };

  const onKeyDown = (e: KeyboardEvent) => {
    clearTooltipTimer();
    const { keyCode, charCode } = translateKeyEvent(e);
    if (keyCode === 0 && charCode === 0) {
      if (editor.dismissTooltip() !== 0) {
        paintNow();
      }
      return;
    }
    const consumed = editor.onKeyDown(keyCode, charCode, readKeyModifiers(e));
    if (consumed !== 0) {
      e.preventDefault();
      bridge.flushEditorEvents();
      paintNow();
      scheduleLoop();
    } else if (editor.state.dirty.hasDirty !== 0) {
      paintNow();
    }
  };

  const onCanvasBlur = () => {
    clearTooltipTimer();
    if (editor.onFocusLost() !== 0) {
      paintNow();
    }
  };

  const onVisibilityChange = () => {
    tabHidden = document.hidden;
    if (tabHidden) {
      clearTooltipTimer();
      if (editor.onFocusLost() !== 0) {
        paintNow();
      }
    } else {
      editor.state.lastAnimTimeMs = performance.now();
      scheduleLoop();
    }
  };

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUpOrCancel);
  canvas.addEventListener('pointercancel', onPointerUpOrCancel);
  canvas.addEventListener('pointerleave', onPointerLeave);
  canvas.addEventListener('dblclick', onDoubleClick);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  canvas.addEventListener('keydown', onKeyDown);
  canvas.addEventListener('blur', onCanvasBlur);
  window.addEventListener('resize', resizeCanvas);
  document.addEventListener('visibilitychange', onVisibilityChange);

  const loop = (nowMs: number) => {
    rafId = 0;
    if (disposed || tabHidden) return;

    const effectiveCap = hostLowPowerMode ? Math.max(fpsCapMs, 50.0) : fpsCapMs;
    if (nowMs - lastRenderAt >= effectiveCap || editor.state.dirty.hasDirty !== 0) {
      const animChanged = editor.tick(nowMs);
      if (animChanged !== 0 || editor.state.dirty.hasDirty !== 0) {
        lastRenderAt = nowMs;
        paintNow();
      }
    }

    if (shouldAnimateContinuous() || editor.state.dirty.hasDirty !== 0) {
      rafId = requestAnimationFrame(loop);
    } else {
      syncTooltipTimer();
    }
  };

  resizeCanvas();
  paintNow();
  scheduleLoop();

  const mounted: MountedWarehouseEditor = {
    editor,
    bridge,
    getRenderMetrics: () => ({
      paintCount,
      lastCommandCount: editor.commands.count,
      rafActive: rafId !== 0,
    }),
    dispose: () => {
      disposed = true;
      clearTooltipTimer();
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      unsubscribePreview();
      importInput.removeEventListener('change', onImportInputChange);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUpOrCancel);
      canvas.removeEventListener('pointercancel', onPointerUpOrCancel);
      canvas.removeEventListener('pointerleave', onPointerLeave);
      canvas.removeEventListener('dblclick', onDoubleClick);
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('keydown', onKeyDown);
      canvas.removeEventListener('blur', onCanvasBlur);
      window.removeEventListener('resize', resizeCanvas);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      bridge.dispose();
      hostControls.dispose();
      container.innerHTML = '';
      container.hidden = true;
      document.body.classList.remove('hydra-warehouse-mode');
      if (window.__HYDRA_WAREHOUSE_INSTANCE__ === mounted) {
        delete window.__HYDRA_WAREHOUSE_INSTANCE__;
      }
    },
  };

  if (typeof window !== 'undefined') {
    window.__HYDRA_WAREHOUSE_INSTANCE__ = mounted;
  }

  return mounted;
}

// Expose stable global hooks for `host/web/main.js` dynamic boot & automated tests
declare global {
  interface Window {
    __HYDRA_WAREHOUSE_MOUNT__?: typeof mountWarehouseEditor;
    __HYDRA_WAREHOUSE_INSTANCE__?: MountedWarehouseEditor;
  }
}

if (typeof window !== 'undefined') {
  window.__HYDRA_WAREHOUSE_MOUNT__ = mountWarehouseEditor;
}
