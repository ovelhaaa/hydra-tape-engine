# HYDRA Warehouse UI & Cross-Platform Roadmap (M2–M7)

## Milestone M1 (Completed — Foundation & Parallel Web Editor)
- Reusable DOM-free **Warehouse UI Kit** (`ui/warehouse/`) + **HYDRA Portable Editor** (`ui/hydra/`).
- Flat SoA `RenderCommandBuffer` (opcodes `1..13`), HTML5 `Canvas2DRenderer`, single-engine `HydraWebBridge`, external collapsible `WebHostControls`, and `?view=warehouse` preview alongside preserved legacy UI.
- Verified strict-mode `@geastack/compiler@1.0.101` C++20 compilation + native `g++ -std=c++20` object build.

## Milestone M2 — Live Browser Validation, Visual Polish & Real Telemetry
- Run Playwright + Emscripten WASM end-to-end visual and audio verification in CI (`web-pages.yml`) with golden screenshots at `1440×900`, `1280×720`, and HiDPI 2x.
- Replace the reserved `38×38` header emblem bay with the final custom three-headed HYDRA magnetic-tape emblem (portable vector polygon paths).
- Add opt-in read-only peak/RMS & tape-head activity telemetry from `hydra-processor.js` (zero audio-path overhead) to drive authentic VU/LED intensity without modifying DSP sound.
- Add keyboard accessibility & fine-control tooltips (arrow-key adjustment, double-click numeric entry overlay in web host).

## Milestone M3 — Native C++ Bridge & Headless Offscreen Rasterizer
- Implement `ui/native/hydra_ui_bridge.cpp` wrapping the GeaStack-generated `HydraUiNativeApi` C++20 symbols (mirroring MORSE's `morse_ui_bridge.cpp`).
- Implement deterministic C++ offscreen PNG rasterizer for `RenderCommandBuffer` (`1..13`) and automated Web Canvas vs. Native C++ pixel parity checks.
- Wire CI workflow running `npm run geastack:check` and native C++ bridge tests on every PR.

## Milestone M4 — VSTGUI Backend & VST3 Plugin Editor
- Implement `HydraVstguiRenderer.cpp` decoding opcodes `1..13` onto `VSTGUI::CDrawContext` (modeled on `MorseVstguiRenderer.cpp`).
- Build VST3 `AudioEffect` + `EditController` linking `hydra_dsp_core` (frozen C ABI v1.7) and the GeaStack-compiled HYDRA editor.
- Reconcile `delayActive` default between Web (`1`) and C API (`0`), and verify DAW automation (`beginEdit` / `performEdit` / `endEdit`) in REAPER, Ableton Live, and Cubase.

## Milestone M5 — Preset Manager, A/B Compare & Scaling Modes
- Full cross-platform user preset bank browser, A/B slot compare, and undo/redo history stack inside `ui/warehouse/` (ported from MORSE's undo/preset patterns).
- Selectable UI zoom presets (75%, 100%, 125%, 150%) for native VST3 plugin windows.

## Milestone M6 — Promote Warehouse Editor to Default Web UI
- Once browser audio, MIDI, recording, offline WAV render, and visual regression gates are signed off on desktop & tablet browsers, promote the Warehouse editor to default `/` while preserving legacy UI via `?view=legacy`.

## Milestone M7 — Shared Warehouse UI Kit Extraction
- Extract `ui/warehouse/` into a shared versioned package consumed by HYDRA, MORSE, and upcoming Warehouse Plugins instruments/effects, ensuring unified ergonomics, theming, and GeaStack C++20 compiler certification across the entire product line.
