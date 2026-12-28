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

## Milestone M2 (Implemented — Native VSTGUI 4.15.1 Rendering Foundation, PR #75)
- Implemented strict four-layer native C++20 UI architecture (`warehouse_render_common`, `hydra_native_editor`, `warehouse_vstgui_renderer`, `hydra_vstgui_view`) consuming the GeaStack-generated HYDRA editor (`opcodes 1..13`, zero-copy `RenderCommandView`).
- Added standalone `HydraNativePreview`, headless offscreen `HydraNativeHeadless`, bundled OFL fonts (`Barlow` + `IBM Plex Mono`), and initial Linux VSTGUI 4.15.1 CI tests.

## Milestone M2.1 (Implemented Locally — Windows Native Preview, Visual Parity & Release Packaging)
- **P0 Incremental Codegen Fix:** Replaced configure-time `execute_process()` in `ui/native/preview/CMakeLists.txt` with build-time `add_custom_command(OUTPUT ... DEPENDS ...)` + `OBJECT_DEPENDS`, fixed Windows `tsc` invocation in `scripts/generate_hydra_native_ui.mjs`, and added `scripts/test_native_incremental_build.mjs`.
- **P0 Windows x64 Portable Preview:** Added `clang-cl` + Ninja + static `/MT` CRT build (`scripts/windows/build_native_preview.ps1`), DirectWrite private font registration (`Win32Factory::setResourceBasePath`), `VSTGUI::init(GetModuleHandleW(nullptr))`, `.rc` + Per-Monitor V2 DPI/UTF-8 `.manifest`, laptop-safe sizing, and portable ZIP packaging (`Warehouse-HYDRA-NativePreview-Windows-x64.zip`) with Unicode/spaces clean-directory smoke tests.
- **Interaction, Visual Parity & Benchmarks:** Fixed double-click dedup and idle timer suspension, added `NativeViewInteractionTest.cpp`, 16-scenario / 12-region Web Canvas 2D vs. Native VSTGUI comparator (`capture_web_visual_parity.mjs` + `compare_web_native_visual_parity.py`), 300-frame CPU benchmark (`HydraNativeHeadless --benchmark`), Linux portable tarball (`package_linux_preview.sh`), and dedicated `.github/workflows/native-preview.yml` (5 downloadable artifacts, zero `continue-on-error`).
- **Verification:** Local DSP (`38/38`), web tests (`33/33` non-WASM), GeaStack C++20 lifecycle + UBSan (`58/58`, `51.48 µs/frame` zero-copy), and visual parity comparator self-test (`48` diff PNGs) passed; Windows/Linux VSTGUI builds, package smoke tests, and Playwright visual parity runs await GitHub Actions execution after push. See `M2_1_RESULTS.md` and `HYDRA_NATIVE_PREVIEW_TESTE_PT_BR.md`.

## Milestone M3.0 (Implemented Locally — First Functional Native VST3 Plugin, `0.3.0-alpha`)
- Built an isolated, optional Steinberg VST3 plugin under `plugins/vst3/` (`HYDRA.vst3`, `Fx|Delay`, stereo-in/stereo-out, `kSample32`, `kDistributable`, pinned official `vst3sdk v3.8.1_build_84` with bundled VSTGUI `4.15.1`).
- Linked canonical unmodified `dsp/core` (`C ABI v1.7`) via RT-safe `HydraDspAdapter` with stack-sorted sub-block automation, clickless 10 ms bypass crossfade, host transport/Tap Tempo sync, and lock-free telemetry (`maxAbsErr = 0`, `rmsErr = 0` across `44.1 / 48 / 96 kHz`, `0` RT heap allocations).
- Mounted the existing GeaStack + VSTGUI `HydraNativeView` directly inside `HydraVst3Editor` with bundle font discovery (`HYDRA.vst3/Contents/Resources/Fonts`), Windows multi-instance ref-counted private fonts, Linux X11 `IRunLoop` bridge, aspect-preserving resize, and complete DAW gesture cleanup.
- Implemented single-source-of-truth 40-entry `HydraParameterMapping` (39 exposed host params, reconciled `delayActive = 1.0`, momentary `reset` via `IMessage`, 7 factory presets) and CRC-32-verified `HYD3` binary state compatible with Web Preset Schema v2/v1 (`HydraStateCodec`).
- Added 4 CTest suites, Windows x64 (`clang-cl` + static `/MT`) & Linux x64 packaging scripts, strict CI workflow (`.github/workflows/hydra-vst3.yml`), and PT-BR REAPER testing guide (`HYDRA_VST3_TESTE_REAPER_PT_BR.md`).
- **Verification:** Local C++20 `-O2` & UBSan domain/state/DSP equivalence & RT-alloc tests, `NativeEditorLifecycleTest` (`58/58`), canonical DSP `test:audio-params` (`38/38`), and Web/UI regressions all PASS; Steinberg `vst3sdk` build, `HydraVst3HostLifecycleTest`, Steinberg `validator`, Windows/Linux artifacts, and real REAPER DAW testing await CI execution and manual sign-off. See `M3_0_RESULTS.md` and `M3_0_VALIDATION.md`.

## Milestone M3.1 (Implemented Locally — Professional Workflow & Preset Management)
- **P0 Tempo Sync & Core Workflow:** Fixed `HydraDspAdapter::syncHostTransport()` with an explicit deterministic state machine (initial `120.0 BPM` host sync, `Host -> Tap -> Host` recovery, `kTempoValid` fallback, `0` RT allocs); added shared canonical A/B comparison (`A`/`B`/`A>B`/`B>A` + `HYD3` project persistence via host-thread `kMsgAbState`), bounded 64-op Undo/Redo (`HydraWorkflowHistory.ts` with drag/wheel coalescing & DAW-safe shortcuts), and Mix Lock / Tempo Lock.
- **P1 User Presets, Browser & Numeric Entry:** Added embedded Compact Preset Browser overlay (7 read-only factory + user presets, ASCII search, inline Save/Save As/Rename/Delete confirmation, Import/Export JSON v2/v1), hardened cross-platform storage (`HydraUserPresetStore` on Windows `%APPDATA%` & Linux XDG, `WebPresetStore` in `localStorage`), sound-only JSON isolation (excluding `"ab"`/`"vst3"`/`"reset"`), and shared `HydraNumericParser.ts` (`.`/`,` decimals, `ms`/`s`/`%`/`bpm`/`hz`/`x` units, clamping, `Esc`/focus-loss cancel).
- **P2 UI Scaling & Preferences:** Added discrete `75%..150%` UI scaling (`900x570..1800x1140` native clamp) and separate `preferences.json` / `localStorage` persistence via machined Settings overlay.
- **Verification:** Local `npm run test:all` (`39/39`), `npm run test:audio-params` (`38/38`), `npm run geastack:proof` (`17` states / `24,280` cmds, `dynamicFallback=false`), `NativeEditorLifecycleTest` (`73/73`, `48.67 µs/frame` zero-copy), 5 pure C++20 UBSan VST3 tests (`ParamContract`, `StateCodec`, `DspEquivalence`, `TempoSync`, `UserPresetStore`), and `audit_m3_1_visual.mjs` (`6/6` states, `0` overlaps) all PASS; full `HYDRA.vst3` Linux/Windows builds, `HydraVst3HostLifecycleTest`, Steinberg `validator`, and manual REAPER testing await CI and DAW sign-off. See `M3_1_RESULTS.md`.

## Milestone M3.2 (Implemented Locally — Warehouse Plugin Test Bench)
- **Reusable Native VST3 Binary Host (`tools/warehouse-plugin-test-bench/`):** Standalone C++20 Steinberg VST3 SDK (`v3.8.1_build_84`) test host separating generic binary hosting (`src/`) from product expectations (`profiles/hydra/`), dynamically loading the actual compiled `.vst3` bundle inside clean unrelated directories with isolated `APPDATA`/`XDG_DATA_HOME`.
- **Real OS GUI & Screenshot Validation:** Native Win32 `HWND` and Linux X11 + `Steinberg::Linux::IRunLoop` (`Xvfb`) editor hosting, client-area RGBA PNG capture (`19` deterministic scenarios), blank/palette/4-region luminance audit, targeted native mouse/wheel/keyboard interaction -> `IComponentHandler` -> `IAudioProcessor` round-trip, lifecycle open/close & multi-instance editor stress, plus strict visual parity bridge (`scripts/run_test_bench_visual_parity.py`).
- **Audio, Automation, State, Offline WAV & Performance Suites:** `44.1–192 kHz` × `16` block sizes (`1..4096`) + variable/flush/in-place matrix, 9 synthetic signals, all 7 factory presets + extremes, `>1024`-pt dense automation K-way merge torture, ProcessContext transport & impulse delay timing, `kRealtime`/`kPrefetch`/`kOffline` + unnormalized float32 WAV export, repeated state recall + malformed payload resilience, percentile CPU & multi-instance (`1..32`) benchmarks, and self-contained offline Warehouse `report.html` + `report.json` + `report.md`.
- **Defect Fix & CI Workflow:** Fixed `HydraVst3Editor::applyScalePercent()` mutating geometry when a DAW rejects `IPlugFrame::resizeView()` (with regression tests in `HydraVst3HostLifecycleTest.cpp` & `PluginEditorHost.cpp`); added `.github/workflows/warehouse-plugin-test-bench.yml` (Profiles A/B/C, Linux `ASAN_UBSAN` option, all 6 downloadable artifacts).
- **Verification:** Local pure-C++20 `TestBenchCoreSelfTest` (UBSan), `HydraDspAdapter` `44.1–192 kHz` × `16` block sizes + `0` RT-alloc UBSan probe, `npm run test:audio-params` (`38/38`), and `run_test_bench_visual_parity.py` compile check all PASS; full compiled `HYDRA.vst3` binary & GUI Test Bench runs await GitHub Actions execution and final manual DAW sign-off. See `M3_2_RESULTS.md` and `WAREHOUSE_TEST_BENCH_PT_BR.md`.

## Milestone M3.3.2 (Implemented — Parameter Clarity & Contextual Help)
- **Visual Clarity Without Breaking Compatibility:** Renamed the visual `MIX` control to **`TAPE MIX`** (preserving internal `dryWet` ID `14`, VST3 automation name `Texture Mix`, independent `ECHO LVL` / `Echo Level` ID `15`, FUIDs, state codec, and all 7 factory presets verbatim) and updated Settings / Browser lock wording to **Tape Mix Lock**.
- **Shared Cross-Platform Contextual Help:** Implemented `HydraHelpCatalog.ts`, `HydraTooltipState.ts`, and `HydraTooltipRenderer.ts` in the canonical DOM-free GeaStack pipeline so identical Warehouse studio-tag tooltips (`600 ms` hover delay, edge clamping across `75%–150%`, live mode-aware descriptions for Warp/Echo Relay/Grid Sync/Reverse/Freeze/Locks, zero event interception, zero idle polling) render on both Web Canvas and Native VST3 VSTGUI.
- **UI-Only Preference:** Added persistent `CONTEXTUAL HELP` (`ON`/`OFF`, default `ON`) in Settings (`preferences.json` / Web `localStorage`), isolated from DSP ABI, automation, and sound presets.
- **Documentation & Semantic Audit:** Added `"Understanding Tape Mix and Echo Level"` with musical exploration examples, updated aux/send-return guidance, and aligned manual descriptions with canonical `tape_core.cpp` behavior (Tempo Lock, Spring Damping, Azimuth). See `docs/release/HYDRA_M332_RESULTS.md`.

## Future DSP & Routing Candidates (Out of Scope for M3.3.x)
- **Echo Only / Kill Dry Mode:** A dedicated opt-in aux/send routing switch that suppresses both direct dry input and the short ~200-sample modulated tape texture read while retaining pure echo repeats (distinct from `TAPE MIX = 100%` with Warp off). Deferred intentionally to a future DSP milestone so M3.3.x preserves 100% DSP, state, and parameter-ABI stability.

## Milestone M4 — macOS Universal2 Native Support & Signing
- Add macOS CoreGraphics/CoreText private bundled font loading, `.vst3` Universal2 (`arm64` + `x86_64`) build, and notarized distribution.

## Milestone M5 — Promote Warehouse Editor to Default Web UI
- Once browser audio, MIDI, recording, offline WAV render, and visual regression gates are signed off on desktop & tablet browsers, promote the Warehouse editor to default `/` while preserving legacy UI via `?view=legacy`.

## Milestone M6 — Shared Warehouse UI Kit Extraction
- Extract `ui/warehouse/` and `ui/native/common` + `ui/native/vstgui` into a shared versioned package consumed by HYDRA, MORSE, and upcoming Warehouse Plugins instruments/effects.

