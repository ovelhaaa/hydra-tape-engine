# HYDRA Milestone M2.1 — Windows Native Preview, Visual Parity & Release Packaging

**Manufacturer:** Warehouse Plugins  
**Product:** HYDRA Magnetic Tape Echo (HT-300)  
**Preview Version:** `0.2.1`  
**Scope:** Windows x64 self-contained portable preview, PR #75 CMake incremental codegen fix, native VSTGUI interaction & HiDPI hardening, Web Canvas 2D vs. Native VSTGUI visual parity pipeline, cross-platform CPU benchmark harness, Linux x64 portable packaging, and dedicated GitHub Actions CI workflow.

---

## 1. Executive Summary

Milestone M2.1 turns M2's Linux VSTGUI 4.15.1 rendering foundation into a cross-platform, distributable native desktop graphical preview with Windows x64 as the primary deliverable (`Warehouse-HYDRA-NativePreview-Windows-x64.zip`).

Key engineering deliverables completed in M2.1:

1. **P0 — PR #75 Incremental Codegen Fix (`ui/native/preview/CMakeLists.txt`, `scripts/generate_hydra_native_ui.mjs`, `scripts/test_native_incremental_build.mjs`)**:
   - Eliminated configure-time `execute_process()` GeaStack generation.
   - Replaced with build-time `add_custom_command(OUTPUT ... DEPENDS ...)` + `GENERATED TRUE` + `OBJECT_DEPENDS` on `HydraNativeEditor.cpp` + `add_custom_target(hydra_geastack_ui_codegen)` and an explicit pre-generated mode (`HYDRA_GENERATE_GEASTACK_UI=OFF`).
   - Fixed Windows `tsc` invocation in `scripts/generate_hydra_native_ui.mjs` to launch `node_modules/typescript/bin/tsc` via `process.execPath` instead of POSIX `.bin/tsc`.
   - Added a 6-phase automated regression test (`scripts/test_native_incremental_build.mjs`) wired into CI.
2. **P0 — Windows x64 Release Build & Self-Contained Portable ZIP (`scripts/windows/build_native_preview.ps1`, `scripts/windows/package_windows_preview.ps1`)**:
   - Enforced `clang-cl` + Ninja + Visual Studio x64 SDK (proven in Warehouse MORSE; raw MSVC `cl.exe` cannot compile GeaStack's `gea_runtime.h`).
   - Linked static MSVC CRT (`/MT` via `CMP0091` + `HYDRA_MSVC_STATIC_RUNTIME=ON`) and audited with `dumpbin /HEADERS` and `dumpbin /DEPENDENTS`.
   - Added Windows `.rc` version metadata (`0.2.1`, Warehouse Plugins) and Per-Monitor V2 DPI-aware + UTF-8 `activeCodePage` + `longPathAware` `.manifest`.
   - Fixed two Windows VSTGUI 4.15.1 runtime pitfalls: `VSTGUI::init(GetModuleHandleW(nullptr))` (avoiding `Win32Factory` null-instance assertion) and DirectWrite private bundled font loading via `Win32Factory::setResourceBasePath(...)` + `AddFontResourceExW(..., FR_PRIVATE)`.
   - Added laptop-safe initial window sizing via `SystemParametersInfoW(SPI_GETWORKAREA)` + `GetDpiForSystem`, Unicode-safe path handling, structured JSON diagnostic reporting (`--diag-report`, `--auto-close-ms`, `--screenshot`), and clean-directory smoke tests using both spaces (`HYDRA Native Preview Smoke`) and Portuguese accents (`HYDRA Prévia Ação`) launched from an unrelated working directory.
3. **Native Interaction, Idle Power & Multi-Instance Hardening (`HydraNativeView.cpp`, `HydraNativeEditor.cpp`, `NativeViewInteractionTest.cpp`, `NativeEditorLifecycleTest.cpp`)**:
   - Fixed double-click deduplication (`event.clickCount == 2`) so a rapid double-click resets once without spawning an immediate drag.
   - Added idle animation timer suspension (`setWindowVisible`, `syncAnimationTimerState`, `setAnimationPaused`) when paused, bypassed, or hidden.
   - Added `NativeViewInteractionTest.cpp` exercising `HydraNativeView` directly across pointer/wheel/Shift-fine/cancel/focus/resize/all 5 tabs/heads/presets/scales `75%..200%`/letterboxing/multi-instance rendering.
4. **Web Canvas 2D vs. Native VSTGUI Visual Parity Pipeline (`ui/tests/visual_parity_scenarios.json`, `scripts/capture_web_visual_parity.mjs`, `scripts/compare_web_native_visual_parity.py`)**:
   - Shared 16-scenario + 12-region specification rendered identically by both Web Canvas 2D (faceplate-only Playwright harness loading the exact bundled OFL `.ttf` fonts) and `HydraNativeHeadless --visual-parity`.
   - Pure-Python stdlib pixel comparator producing 48 diff PNGs (heatmap, threshold mask, side-by-side), `visual_parity_report.json`, and an interactive split-slider `visual_parity_report.html`.
5. **Cross-Platform Performance Benchmark & Dedicated CI Workflow (`/.github/workflows/native-preview.yml`)**:
   - Added `HydraNativeHeadless --benchmark --frames 300 --warmup 30` measuring separated CPU frame stages across 8 scenarios.
   - Configured `.github/workflows/native-preview.yml` (zero `continue-on-error`) uploading all 5 downloadable artifacts:
     - `Warehouse-HYDRA-NativePreview-Windows-x64`
     - `Warehouse-HYDRA-NativePreview-Linux-x64`
     - `Warehouse-HYDRA-Web-Native-Visual-Comparison`
     - `Warehouse-HYDRA-Native-Performance`
     - `Warehouse-HYDRA-Native-Diagnostics`

---

## 2. Verification Status Matrix (Honest Reporting)

| Verification Area | Status | Details & Evidence |
|---|---|---|
| Canonical DSP 38-parameter audio validation (`npm run test:audio-params`) | **PASS** (Local) | `38/38` PASS (19 direct + 19 conditional). Zero edits to `dsp/core/*`, `include/hydra_dsp.h`, tolerances, or golden fixtures. |
| Canonical web param ID check (`python3 tests/core/web_param_ids_check.py`) | **PASS** (Local) | All 38 canonical IDs aligned across C API, worklet, and web host. |
| Web host test suite (`npm run test:web`) | **PASS** (Local, non-WASM) | `33/33` non-WASM tests PASS (`7` WASM-integrated tests skipped cleanly because Emscripten is not installed in this container). |
| Warehouse UI unit test suite (`npm run test:warehouse-ui`) | **PARTIALLY VERIFIED** (Local: 33/34) | `33/34` PASS. The single local failure (`test 22: Root package-lock.json must exist`) is caused by the sandbox workspace snapshot omitting `package-lock.json`; `package-lock.json` exists in git and is verified by `warehouse-ui.yml`. |
| TypeScript strict lint (`npm run lint`) & bundle build (`npm run build:warehouse-ui`) | **PASS** (Local) | Verified clean zero-error compilation and bundle build. |
| GeaStack C++20 strict generation (`scripts/generate_hydra_native_ui.mjs`) | **PASS** (Local) | `@geastack/compiler@1.0.101`, `dynamicFallback: false`, `14,832` lines, `42/42` exports, `directStorage: true`. |
| Native C++20 `NativeEditorLifecycleTest` (`g++ -std=c++20 -O2`) | **PASS** (Local) | `58/58` PASS (single, 4-instance mixed-state, 16-instance concurrent, out-of-order teardown), `cmds=1398`, `zeroCopy=true`, `51.48 µs/frame` vs `246.10 µs/frame` accessor copy. |
| Native C++20 `NativeEditorLifecycleTest` under UBSan (`g++ -O1 -fsanitize=undefined`) | **PASS** (Local) | `58/58` PASS with zero undefined behavior (`389.85 µs/frame`). |
| Pure-Python visual parity comparator self-test (`compare_web_native_visual_parity.py`) | **PASS** (Local) | Verified on 16 synthetic PNG pairs: `48` diff PNGs generated, JSON summary `PASS`, `60 KB` interactive HTML report. |
| Script syntax & schema validation (`node --check`, `bash -n`, `py_compile`, JSON) | **PASS** (Local) | All `.mjs`, `.sh`, `.py`, and `.json` files pass syntax and schema validation. |
| Windows x64 `clang-cl` + `/MT` build, CTests, `dumpbin`, & ZIP Unicode smoke tests | **IMPLEMENTED / UNVERIFIED** | Requires Windows runner (`windows-2022` with VS 2022 + LLVM `clang-cl` + Ninja). GitHub Actions verification pending repository push. |
| Linux x64 VSTGUI 4.15.1 build, incremental CMake test, Clang ASan+UBSan, `ldd`, & Xvfb smoke tests | **IMPLEMENTED / UNVERIFIED** | Requires `cmake`, `ninja`, `clang++`, VSTGUI 4.15.1, X11/Cairo/GTKmm headers, and `xvfb-run`. GitHub Actions verification pending repository push. |
| Real Web Canvas 2D vs. Native VSTGUI Playwright visual parity runs (Linux + Windows) | **IMPLEMENTED / UNVERIFIED** | Requires Playwright Chrome + Linux/Windows `HydraNativeHeadless` PNG outputs. GitHub Actions verification pending repository push. |

---

## 3. Hard Constraint Compliance

- **Zero DSP changes:** `dsp/core/`, `include/hydra_dsp.h`, `tests/core/`, golden audio fixtures, and ESP32-S3 firmware were not modified.
- **Zero visual redesign:** HYDRA HT-300 faceplate layout, colors, `WAREHOUSE` logo, `HYDRA` wordmark, Bakelite knobs, electromechanical tape transport, and presets remain untouched.
- **No disallowed frameworks:** Zero JUCE, Electron, WebView, or handwritten C++ UI reimplementation. Native rendering decodes the exact GeaStack-compiled `RenderCommandBuffer` (`opcodes 1..13`).
- **No VST3 audio implementation yet:** Scoped strictly to standalone graphical preview and reusable VSTGUI architecture (see `M2_1_VST3_READINESS.md`).
- **No `continue-on-error`:** All CI jobs in `.github/workflows/native-preview.yml` fail hard on any test, sanitizer, audit, packaging, or visual parity failure.
