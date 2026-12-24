# HYDRA Warehouse UI & Cross-Platform Roadmap (M2–M7)

## Milestone M1 (Completed — Foundation & Parallel Web Editor)
- Reusable DOM-free **Warehouse UI Kit** (`ui/warehouse/`) + **HYDRA Portable Editor** (`ui/hydra/`).
- Flat SoA `RenderCommandBuffer` (opcodes `1..13`), HTML5 `Canvas2DRenderer`, single-engine `HydraWebBridge`, external collapsible `WebHostControls`, and `?view=warehouse` preview alongside preserved legacy UI.
- Verified strict-mode `@geastack/compiler@1.0.101` C++20 compilation + native `g++ -std=c++20` object build.

## Milestone M1.1 (Completed — Stabilization, DSP Binding Audit & CI Recovery)
- Restored CommonJS/ESM compatibility (removed `"type": "module"` from root `package.json`, added `build-wasm/wasm-tests/package.json` in `CMakeLists.txt`) and pinned `platformio.ini` `espressif32 @ 8.0.0`.
- Verified all 38 canonical DSP parameter IDs at native C++ audio level (`npm run test:audio-params`, 38/38 PASS) and across catalog/host/worklet layers (`hydra_param_inventory.json`).
- Fixed M1 GeaStack keep-alive tree-shaking defect (`1,843` -> `11,771` C++20 lines) and proved real linked native C++20 headless execution with 100% TS parity (`npm run geastack:proof`, `22.75 µs/frame`).
- Hardened web host lifecycle (removed `onmessage` monkey-patch, guarded concurrent `AudioContext`, synced bypass/BPM/tempoSource on `ready`), eliminated `'?'` text artifacts and invented `IPS`, removed per-frame DOM polling, and implemented idle RAF parking.
- Added reproducible Playwright browser suite (`host/web/tests/warehouseBrowser.mjs`), dedicated CI workflow (`.github/workflows/warehouse-ui.yml`), and `VST3_PARAMETER_MAPPING_PROPOSAL.md`.

## Milestone M1.2 — Green CI Sign-Off, Live Browser Visual Audit & Real AudioWorklet Proof
- **Entry Gate:** Push M1.1 PR and verify green runs on `Core Equivalence CI` (including `validate_warp`, `build_wasm_core`, `test_native_vs_wasm`, `listening_review`, `build_esp32_s3`), `Web Demo`, and `Warehouse UI Verification CI`.
- Inspect captured Playwright Chromium screenshots (`1440×900`, `1280×720`, HiDPI 2x) and verify live Web AudioWorklet + WASM playback, microphone routing, live recording, and offline BWF WAV render in desktop browsers.
- Close any browser-only visual or interaction polish findings before advancing to M2.

## Milestone M2 — Visual Polish, Custom Emblem & Opt-In Telemetry
- Replace the reserved `38×38` header emblem bay with the final custom three-headed HYDRA magnetic-tape emblem (portable vector polygon paths).
- Add opt-in read-only peak/RMS & tape-head activity telemetry from `hydra-processor.js` (zero audio-path overhead) to drive authentic VU/LED intensity without modifying DSP sound.
- Add keyboard accessibility & fine-control tooltips (arrow-key adjustment, double-click numeric entry overlay in web host).

## Milestone M3 — Native C++ Bridge & Headless Offscreen Rasterizer
- Implement `ui/native/hydra_ui_bridge.cpp` wrapping the GeaStack-generated `HydraUiNativeApi` C++20 symbols (building directly on M1.1's verified `hydra_geastack_native_proof.cpp`).
- Implement deterministic C++ offscreen PNG rasterizer for `RenderCommandBuffer` (`1..13`) and automated Web Canvas vs. Native C++ pixel parity checks.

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
