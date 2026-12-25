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

## Milestone M1.1.1 (Completed Locally — CI Recovery, Browser Validation & Native UI Verification)
- Standardized root Warehouse UI dependency management on `npm` with a real generated `package-lock.json` (removing conflicting `bun.lock`, preserving `tools/phase6-listening-lab/package-lock.json` and `@geastack/compiler@1.0.101`) and configured per-job `cache-dependency-path` in `.github/workflows/warehouse-ui.yml`.
- Fixed incorrect preset navigation coordinates (`(892, 41)` -> authoritative `(932, 45)` / `(650, 45)` derived from `HydraLayout.ts`) and fixed immediate post-double-click knob drag consumption in `HydraEditor.ts`.
- Verified real Emscripten 3.1.62 WASM + Chrome AudioWorklet integration (`13/13` checks passing under `--require-wasm`, including 5-tab controls, 7 presets, v2 JSON round-trip, pre-init WASM readback, suspend/resume, scaling `75%..200%` × DPR `1/2`, GitHub Pages `/hydra-tape-engine/` subpath, and 8 live screenshots).
- Extended GeaStack native C++20 verification to 17 deterministic representative states with 5-category field-level `RenderCommandBuffer` parity (`STATE`, `COMMAND_STRUCTURE`, `COMMAND_GEOMETRY`, `COMMAND_COLOR`, `TEXT`).
- GitHub Actions verification pending repository push.

## Milestone M1.2 (Completed Locally — Industrial Design & Electromechanical Tape Transport)
- Elevated HYDRA HT-300 into a cohesive 1978 boutique studio instrument by Warehouse Plugins while preserving canonical DSP (`38/38`), parameter schema, `RenderCommandBuffer` ABI (`opcodes 1..13`), and web host functionality.
- Implemented faithful portable vector polygon reconstruction of the official `WAREHOUSE` logo (monolithic letters + red open doorway `O`), custom geometric `HYDRA` wordmark, recessed continuous-tape emblem bay, and bolted aluminum chassis (`drawChassisFrame`, `drawHeaderFascia`, `drawMountingScrew`, `drawEngravedDivider`).
- Redesigned the electromechanical tape transport with metallic aluminum dual reels, rounded curved cutouts revealing wound ferric-oxide tape packs, mathematically tangent 3-layer magnetic tape path emerging between reel flanges, pivoted tension/pinch linkage arms, opposing capstan/rubber pinch roller, brushed-metal heads with domed amber LEDs, and live Warp/Reverse instrument readouts.
- Upgraded the reusable Warehouse UI Kit with light-aware fluted black Bakelite knobs (with brushed aluminum hero caps and local drag micro-windows), recessed switch wells, domed LEDs, and beat-telemetry BPM display.
- Added 4 M1.2 graphical regression tests (`26/26` Warehouse UI tests PASS), captured and visually verified all **14 required M1.2 screenshots** (`scripts/capture_m1_2_screenshots.mjs`), and verified GeaStack C++20 5-category command parity (`dynamicFallback: false`).

## Milestone M2 — Native Renderer Backend (VSTGUI) & Custom Emblem Finalization
- Implement `ui/native/hydra_ui_bridge.cpp` and a deterministic native renderer consuming the proven `RenderCommandBuffer` (`1..13`) stream, plus cross-platform pixel verification.
- Finalize the three-headed continuous magnetic-tape HYDRA emblem artwork and add opt-in read-only peak/RMS telemetry from `hydra-processor.js` without altering DSP audio.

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

## M1.2.1 — Final Industrial Polish (done, see M1_2_1_RESULTS.md)
Tactile pushbutton family, satin aluminum reels, roller continuity fix, Bakelite knob refinement, token consolidation. Command budget now 1354–1475 of 3072 (guard 1536).

## M2 — Native renderer (planned)
Follow `NATIVE_VSTGUI_RENDERER_REQUIREMENTS.md`. Before adding visual detail, recover command headroom.
