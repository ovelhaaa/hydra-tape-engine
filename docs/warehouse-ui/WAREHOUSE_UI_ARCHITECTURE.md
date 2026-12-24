# Warehouse UI Kit — Cross-Platform Architecture

## 1. Strict Layered Separation

```
ui/
  warehouse/                  # Product-independent, DOM-free portable UI toolkit (GeaStack-ready)
    core/                     # Color (0xRRGGBBAA), Geometry & DirtyRect, UiEvents, ParameterModel
    rendering/                # Flat SoA RenderCommandBuffer (opcodes 1..13)
    theme/                    # WarehouseTheme color & metric tokens
    interaction/              # PointerState (drag/wheel/coord mapping), HitRegionRegistry
    primitives/               # Panel, Indicators (LED, section label, mode chip)
    controls/                 # RotaryKnob, ToggleButton, SegmentedSelector, PresetHeader
  hydra/                      # HYDRA-specific portable editor (DOM-free, GeaStack-ready)
    model/                    # HydraParamIds (0..37), HydraParamCatalog, HydraFactoryPresets, HydraEditorState
    components/               # HydraBrandMark, HydraTapeTransport, HydraHeadSelector,
                              # HydraPerformancePanel, HydraCharacterPanel
    editor/                   # HydraLayout (1200x760), HydraEditor, hydra_geastack_entry.ts
  backends/
    canvas/                   # Canvas2DRenderer (stateless HTML5 Canvas 2D opcode decoder)
  tests/                      # warehouse_ui.test.mjs (Node test runner suite)

host/web/
  index.html, main.js, ...    # Preserved default legacy interface + single AudioWorklet runtime
  warehouse/
    HydraWebBridge.ts         # Connects HydraEditor <-> single window.__HYDRA_WEB_RUNTIME__
    WebHostControls.ts        # Collapsible external browser-only host bar & drawer
    WarehousePreview.ts       # Viewport scaling, DPR, pointer capture, visibility pause, FPS cap
    warehouse.css             # Strictly scoped to body.hydra-warehouse-mode
    hydra-warehouse.bundle.js # Built ESM bundle (esbuild)
  assets/
    warehouse-logo.jpg        # Official Warehouse Plugins logo asset
```

## 2. Rendering Pipeline

1. **State & Invalidation:** `HydraEditorState` tracks all 38 parameter values, active character tab, hover/press/drag state, host transport telemetry, tape reel angles, and `DirtyRect`.
2. **Command Emission:** `HydraEditor.renderFrame()` resets its pre-allocated `RenderCommandBuffer` (3072 commands, 24 KB ASCII text arena, 4096 polygon vertices — zero per-frame allocations) and `HitRegionRegistry` (128 regions), emitting portable opcodes `1..13`.
3. **Backend Decoding:**
   - **Web (M1):** `Canvas2DRenderer.render(ctx, editor.commands, options)` executes opcodes `1..13` on HTML5 Canvas 2D with DPR scaling.
   - **Native VST3 (Future M4):** A C++ `HydraVstguiRenderer` (directly modeled on MORSE's `MorseVstguiRenderer.cpp`) decodes the exact same opcodes `1..13` onto `VSTGUI::CDrawContext`.

## 3. Interaction & Zero-Loop Automation Contract

- **Pointer/Wheel:** Browser pointer events map via `clientToLogicalCoord()` into logical `1200×760` coordinates and invoke `editor.onPointerDown/Move/Up/Leave/Wheel`.
- **DAW Gestures:** Every user edit pushes structured events onto `UiEventQueue`:
  - Knob drag: `UI_EVENT_BEGIN_PARAM_EDIT -> UI_EVENT_CHANGE_PARAM* -> UI_EVENT_END_PARAM_EDIT`
  - Double-click reset: `BEGIN -> RESET_PARAM_DEFAULT -> CHANGE -> END`
  - Discrete toggle/head/enum: `BEGIN -> SET_PARAM_INSTANT -> END`
- **Host-to-UI Sync:** `editor.syncHostParameter(id, value)` and `editor.syncTransportTelemetry(...)` mutate state and mark `DirtyRect` **without** pushing events to `UiEventQueue`, eliminating feedback loops between host automation, legacy DOM inputs, and the portable editor.

## 4. Visual Animation vs. Real DSP Telemetry

To maintain engineering honesty and avoid fake meters:
- **Real DSP Telemetry:** Transport BPM, beat/bar sync, tap tempo lock state, and reverse clamping warning (`REVERSE LIMITED`) come directly from the C++ engine via `hydra-processor.js` `transportTelemetry` messages.
- **Artistic Transport Representation:** Rotating NAB tape reels and tape dash motion in `HydraTapeTransport.ts` are deterministic visual representations driven by real parameter state (`tapeSpeed`, `reverse`, `freeze`, `delayActive`, `bypassed`) and can be paused at any time (`PAUSE` button on bay or `Reels: Paused` in host drawer, plus automatic pause when `document.hidden` or `prefers-reduced-motion`). No fake audio level meters are drawn until real RMS/peak telemetry is added to the C++ DSP in a later milestone.
