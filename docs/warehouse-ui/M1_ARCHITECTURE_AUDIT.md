# HYDRA — Milestone M1 Architecture Audit

## 1. HYDRA Existing Architecture Summary

HYDRA Tape Engine is a deterministic stereo magnetic tape delay and time-manipulation DSP engine written in C++17 (`dsp/core/tape_core.hpp`, `dsp/core/tape_core.cpp`, `dsp/core/hydra_dsp_c_api.cpp`) with a frozen C ABI (`include/hydra_dsp.h`, API v1.7, 38 parameter IDs).

- **Native & Embedded Targets:** Compiles natively via CMake (`hydra_dsp_core`) and on ESP32-S3 via PlatformIO (`host/native/esp32/hydra_dsp_esp32_adapter.cpp`). Strict floating-point contraction (`-ffp-contract=off`) preserves bit-level numerical equivalence between Native and WebAssembly builds.
- **WebAssembly & AudioWorklet:** Built with Emscripten (`CMakeLists.txt`, `BUILD_WEB=ON`) into `hydra_dsp.js` + `hydra_dsp.wasm`, executed inside `host/web/hydra-processor.js` (`AudioWorkletProcessor`).
  - **24 continuous parameters** are driven via sample-accurate Web Audio `AudioParam` automation (`p_<id>`) with 15 ms linear ramps.
  - **13 discrete parameters** (toggles, bitmasks, enums) and transport/MIDI/tap commands route over `MessagePort` (`{ type: 'command', command, value }`).
  - **1 action trigger (`reset`, ID 29)** uses `host/web/resetController.js` to suspend `AudioContext`, clear DSP buffers, await a correlated `stateAck`, and resume cleanly.
- **Preset Compatibility:** `host/web/presetSerialization.js` manages v2 JSON (`engineParams`) and automatic migration from legacy v1 JSON (`engineParams` + `fxChain`).
- **Transport, Tap Tempo & MIDI Clock:** Handled directly inside the C++ DSP core and bridged through `hydra-processor.js` telemetry (`transportTelemetry` messages at ~25 Hz).

## 2. MORSE Reference Inspection (`https://github.com/ovelhaaa/morse`)

The MORSE repository was accessed directly and inspected before designing Warehouse UI Kit. Key components reviewed:

| MORSE Reference Component | Reusable in Warehouse UI Kit? | HYDRA Adaptation Notes |
| --- | --- | --- |
| `experiments/geastack-ui/src/geapanel/RenderCommandBuffer.ts` | **Direct architectural reuse** | Preserved exact opcodes `1..13`, flat SoA TypedArrays, ASCII `textArena`, and `polyX`/`polyY` vertex arena so future VSTGUI backends can decode identical streams. Capacity expanded to 3072 commands for HYDRA's tape transport + 37-parameter layout. |
| `experiments/geastack-ui/src/geapanel/Color.ts`, `Geometry.ts`, `PointerState.ts`, `UiEvents.ts` | **Direct architectural reuse** | Adapted packed `0xRRGGBBAA` color helpers, `DirtyRect` invalidation, pointer modifiers/validation, and DAW gesture queue (`BEGIN -> CHANGE* -> END`). |
| `experiments/geastack-ui/src/rendering/Canvas2DRenderer.ts` | **Direct architectural reuse** | Stateless HTML5 Canvas 2D decoder for opcodes `1..13` with DPR transform scaling and color caching. |
| `experiments/geastack-ui/src/morse_ui_entry.ts` & `native/generate-ui.mjs` | **Direct architectural pattern** | Replicated slot-based C++20 native API (`HydraUiNativeApi` + `HYDRA_UI_EXPORTS` + strict `@geastack/compiler@1.0.101` invocation with NO `--dynamic-fallback`). |
| `plugin/gui/vstgui/MorseVstguiRenderer.cpp` | **Future M4 reference** | Confirmed opcodes `1..13` map 1:1 to `VSTGUI::CDrawContext` calls (`drawRect`, `drawEllipse`, `drawArc`, `drawLine`, `drawString`, `drawGraphicsPath`). |
| `MorseMiniState`, `MorseLayout`, `MorseEnvelopePreview`, step sequencer widgets | **MORSE-specific (not reused)** | Replaced with HYDRA-specific `HydraEditorState`, `HydraLayout`, `HydraTapeTransport`, `HydraHeadSelector`, `HydraPerformancePanel`, and `HydraCharacterPanel`. |

Licensing notice: `ovelhaaa/morse` is owned by the same organization (Warehouse Plugins / `ovelhaaa`); adaptation attribution headers are preserved in every adapted Warehouse UI Kit module.

## 3. Single-Engine Preservation & Side-by-Side Coexistence

- The legacy web application (`host/web/index.html` + `host/web/main.js`) remains the default at `/` and is fully functional.
- The new Warehouse graphical editor activates strictly at `?view=warehouse`.
- `host/web/main.js` owns the **single** `AudioContext`, `AudioWorkletNode`, `HTMLMediaElement` source, Web MIDI access, offline renderer, and reset controller, exposing them via `window.__HYDRA_WEB_RUNTIME__`.
- `host/web/warehouse/HydraWebBridge.ts` binds `HydraEditor` to that single runtime without creating a second audio graph and without feedback loops.
- Zero files under `dsp/core/` or `include/` were modified.
