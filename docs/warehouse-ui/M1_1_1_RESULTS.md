# HYDRA Milestone M1.1.1 — CI Recovery, Browser Validation & Native UI Verification Results

## 1. Executive Summary

Milestone **M1.1.1** is a focused corrective stabilization milestone following M1.1 (`67e09d35fab3eee3967c5be0c07a57a05781f904`). Zero changes were made to the canonical C++ DSP (`dsp/core/*`, `include/hydra_dsp.h`), golden audio fixtures (`tests/fixtures/*`), numerical tolerances, or approved Warehouse Plugins visual identity.

Key corrective outcomes:
1. **Warehouse UI CI Dependency Failure Fixed:** Root cause confirmed (`actions/setup-node@v4` configured `cache: 'npm'` and `npm ci` without a root `package-lock.json`, while only `bun.lock` was committed). Standardized root Warehouse UI dependency management on `npm` under Node.js 22 with a real generated `package-lock.json` (`lockfileVersion: 3`), removed conflicting `bun.lock`, preserved `tools/phase6-listening-lab/package-lock.json` and `@geastack/compiler@1.0.101`, and configured per-job `cache-dependency-path` values in `.github/workflows/warehouse-ui.yml`.
2. **Browser Test Coordinates Fixed & Suite Completed:** Fixed the confirmed incorrect next-preset click coordinate `(892, 41)` -> authoritative `(932, 45)` and previous-preset `(650, 45)` derived directly from `ui/hydra/editor/HydraLayout.ts`. Also discovered and fixed a real interaction bug in `HydraEditor.ts` where immediately dragging a knob after a double-click reset within `340 ms` was misclassified as a second double-click. Expanded `host/web/tests/warehouseBrowser.mjs` to **13 real Playwright Chromium checks** including `--require-wasm`, HTTP `200` + `application/wasm` MIME verification, v2 preset JSON export/import round-trip, pre-init WASM parameter readback, suspend/resume recovery, `75%..200%` × DPR `1/2` scaling, GitHub Pages `/hydra-tape-engine/` subpath loading, and all 8 required live screenshots.
3. **Real WASM Build & Browser Integration Verified Locally:** Built the real Emscripten `3.1.62` web target (`build-web/web`), hardened `CMakeLists.txt` (`hydra_web_assets` dependency) so incremental builds always synchronize fresh web assets, and passed **13/13** Playwright browser checks under `--require-wasm` plus **40/40** web host tests (`0` skipped) and **5/5** Chrome AudioWorklet `resetBrowser.mjs` scenarios.
4. **GeaStack Native Execution & 5-Category Field-Level Command Parity Extended:** Verified reachability of all **42/42** exported C++20 methods (`dynamicFallback: false`, `11,857` emitted lines, `1,661.7 KB` native Linux binary), passed **17 deterministic representative states / 9,765 render commands** across all 5 parity categories (`STATE_PARITY`, `COMMAND_STRUCTURE_PARITY`, `COMMAND_GEOMETRY_PARITY`, `COMMAND_COLOR_PARITY`, `TEXT_PARITY`) with `maxAbsError = 4.13e-9` (tolerance `1e-5`), and passed the 500-frame native stress test (`0` overflows, `43.75 µs/frame`).
5. **Native DSP Parameter & Core Equivalence Intact:** `npm run test:audio-params` passed **38/38** (`19` direct `AUDIO_VERIFIED`, `19` `CONDITIONAL`, `37` persistent fields + `1` momentary reset command, `0` report schema/finiteness/uniqueness violations); native core `ctest` passed **20/20**; Emscripten `native_vs_wasm_equivalence` and WASM goldens passed **4/4**.

---

## 2. Verification Status Matrix (Strict Honest Classification)

| Area / Check | Environment Scope | Status | Evidence & Exact Metrics |
| --- | --- | --- | --- |
| Root `npm ci` clean install & lockfile consistency | Local (Node.js `v22.23.5`, npm `12.2.2`) | **PASS** | `rm -rf node_modules && npm ci` succeeded cleanly; `@geastack/compiler@1.0.101`, `esbuild@0.28.2`, `typescript@7.1.2`, `@types/node@26.6.12`; `bun.lock` removed; `tools/phase6-listening-lab/package-lock.json` preserved. |
| TypeScript lint (`npm run lint`) & DOM-free check (`tsconfig.geastack-hydra.json`) | Local | **PASS** | `0` errors across portable UI and web host. |
| Warehouse UI bundle determinism & freshness (`npm run build:warehouse-ui`) | Local | **PASS** | Bit-identical SHA-256 across repeated builds (`825342f708ad588ea98f87b45f65b9b709b42d4ed5b2d0f7a7cf45afca49e87f`, `127.0 KB`); `cmp -s` matched `build-web/web/warehouse/hydra-warehouse.bundle.js`. |
| Warehouse UI portable unit tests (`npm run test:warehouse-ui`) | Local | **PASS** | **22/22 PASS**, `0` fail, `0` skipped (includes M1.1.1 preset stepper coordinate, post-double-click drag, and npm lockfile guards). |
| Web host tests with real WASM (`HYDRA_WEB_BUILD=build-web/web npm run test:web`) | Local (Node.js + Emscripten 3.1.62 WASM) | **PASS** | **40/40 PASS**, `0` fail, `0` skipped. |
| Browser integration suite (`warehouseBrowser.mjs --web-dir build-web/web --require-wasm`) | Local Browser Runtime (Google Chrome `158.0.8127.36` + Playwright `1.56.1`) | **PASS** | **13/13 PASS**; `hydra_dsp.wasm` HTTP `200` `application/wasm` on `/` and `/hydra-tape-engine/`; `1` `AudioContext`, `1` `AudioWorkletNode`; direct WASM `hydra_dsp_get_parameter` readback matched pre-init state; 8/8 screenshots captured; negative `--require-wasm` test without WASM failed loudly (`exit 1`). |
| AudioWorklet reset browser verification (`resetBrowser.mjs`) | Local Browser Runtime (Chrome `158.0.8127.36`) | **PASS** | **5/5 PASS** (`running`, `stopped`, `error`, `repeated`, `timeout`). |
| Native DSP 38-parameter audio validation (`npm run test:audio-params`) | Local Native Headless (`g++ 13.3.0`) | **PASS** | **38/38 PASS** (`19` direct, `19` conditional; `37` persistent + `1` momentary reset ID 29; `0` report violations; all finite). Note: native parameter-level validation is distinct from browser-to-DSP audio verification. |
| GeaStack strict compile & export reachability (`npm run geastack:check`) | Local Native Headless (`@geastack/compiler@1.0.101`, `dynamicFallback: false`) | **PASS** | `11,857` C++20 lines, `10` emitted classes, **42/42** required exported methods reachable (`missingExportMethods: []`), `g++ -std=c++20 -O1` `.o` build passed (`2,727.8 KB`). |
| GeaStack native C++20 execution & 5-category command parity (`npm run geastack:proof`) | Local Native Headless (`g++ 13.3.0 -std=c++20 -O2`) | **PASS** | Linked `1,661.7 KB` executable; **17 states / 9,765 commands**; `STATE_PARITY=PASS` (`289`), `COMMAND_STRUCTURE_PARITY=PASS` (`17,675`), `COMMAND_GEOMETRY_PARITY=PASS` (`41,703` floats + `980` poly vertices, `maxAbsError=4.13e-9` <= `1e-5`), `COMMAND_COLOR_PARITY=PASS` (`9,765`), `TEXT_PARITY=PASS` (`1,491`, `0` `'?'`, `0` non-ASCII); 500-frame stress test `0` overflows (`43.75 µs/frame`). |
| Core Native CTest suite (`build-native`) | Local Native Headless (`Ubuntu 24.04`, `g++ 13.3.0`) | **PASS** | **20/20 PASS** including `core_smoke`, `core_regression`, `core_abi_symbols`, `core_abi_legacy_consumer`, `core_transition_characterization`, and all 3 golden tests. |
| Native vs WASM equivalence & WASM goldens (`build-wasm`) | Local (`Ubuntu 24.04` + Emscripten `3.1.62`) | **PASS** | **4/4 PASS** (`native_vs_wasm_equivalence`, `test_golden_delay_modes_wasm`, `test_golden_reset_state_wasm`, `test_golden_param_automation_wasm`). |
| ESP32-S3 audio task invariants (`test_audio_task_invariants.py`) | Local | **PASS** | **3/3 PASS**. |
| ESP32-S3 PlatformIO firmware compilation | Local / CI | **UNVERIFIED** | PlatformIO CLI not installed in this VM; `platformio.ini` and firmware sources were not modified (previously confirmed green on CI at `67e09d35`). |
| Physical ESP32-S3 hardware verification | Physical Hardware | **UNVERIFIED** | No physical ESP32-S3 board attached to this environment. |
| Actual native graphical rasterized rendering (VSTGUI / offscreen PNG) | Native Graphics | **UNVERIFIED** | Out of scope for M1.1.1; command-buffer parity is verified, not native pixel rasterization. |
| GitHub Actions workflow execution (`warehouse-ui.yml`, `core-equivalence.yml`, `web-pages.yml`) | GitHub Actions CI | **UNVERIFIED** | **GitHub Actions verification pending repository push.** |

---

## 3. Root Cause & Dependency Management Resolution

- **Failing Run:** `https://github.com/ovelhaaa/hydra-tape-engine/actions/runs/51660251650`
- **Root Cause:** Both jobs in `.github/workflows/warehouse-ui.yml` configured `actions/setup-node@v4` with `cache: 'npm'` (without `cache-dependency-path`), and `warehouse_ui_and_geastack` ran `npm ci`. Because the repository only committed a root `bun.lock` and had no root `package-lock.json`, `actions/setup-node@v4` failed immediately with `"Dependencies lock file is not found"`.
- **Selected Strategy:**
  - Standardized the root Warehouse UI project on **npm** (`package-lock.json`, `lockfileVersion: 3`) generated cleanly via `npm install` under Node.js 22.
  - Verified exact version preservation with zero unrelated upgrades: `@geastack/compiler@1.0.101`, `esbuild@0.28.2`, `typescript@7.1.2`, `@types/node@26.6.12`.
  - Removed conflicting root `bun.lock` (verified zero repository references to Bun).
  - Preserved the independent `tools/phase6-listening-lab/package-lock.json` (`playwright@1.56.1`).
  - Configured explicit `cache-dependency-path` per job in `.github/workflows/warehouse-ui.yml`:
    - `ui_unit_and_lint` and `geastack_native_proof`: `cache-dependency-path: package-lock.json`
    - `browser_wasm_integration`: `cache-dependency-path: tools/phase6-listening-lab/package-lock.json`
    - `native_audio_params`: no npm dependency installation required (`node` + `g++` only).

---

## 4. Browser Test Coordinate Correction & Bug Found

- **Confirmed Defect:** `host/web/tests/warehouseBrowser.mjs` previously clicked `logicalToClient(892, 41)` for next preset. The authoritative hit rectangle in `ui/hydra/editor/HydraLayout.ts` and `ui/hydra/editor/HydraEditor.ts` is `X = PRESET_BAR_X + PRESET_BAR_W - PRESET_STEP_W = 636 + 310 - 28 = 918`, `Y = 26`, `W = 28`, `H = 38`, whose center is `(932, 45)`.
- **Correction Strategy:** `warehouseBrowser.mjs` now parses the authoritative layout constants directly from `ui/hydra/editor/HydraLayout.ts` and derives every interactive target center programmatically (`presetPrev=(650, 45)`, `presetNext=(932, 45)`, `delayEngage=(1012, 45)`, `bypassBtn=(1122, 45)`, `animToggle=(717, 108.5)`, `timeKnob=(98.4, 482)`, all 3 head buttons, all 3 transport heads, musical grid, ping-pong, freeze, all 5 character tabs, and per-tab controls). Check `02` additionally probes `editor.hits.hitTest` directly to confirm old `(892, 41)` does not hit while every derived coordinate hits its exact expected control.
- **Additional Real Defect Caught in Live Chrome:** Executing the rotary knob test in headless Chrome revealed that immediately dragging a knob within `DOUBLE_CLICK_WINDOW_MS` (`340 ms`) after a double-click reset caused `HydraEditor.onPointerDown` to re-trigger double-click reset and abort the drag (`dragKind = HIT_NONE`). Fixed surgically in `ui/hydra/editor/HydraEditor.ts` by consuming `lastClick*` state on double-click reset and once vertical knob drag movement exceeds `3 px`.

---

## 5. Browser Tests Implemented & Executed (`13/13 PASS`)

1. `01_legacy_default_route_preserved` — `/` keeps legacy UI visible, `#warehouseHostRoot` hidden, `0` errors.
2. `02_warehouse_mount_and_hit_coordinates_audit` — Canvas mount, `0` overflows, full hit-region audit, `01_warehouse_default.png`.
3. `03_rotary_knobs_full_interaction_contract` — Normal drag, Shift fine drag (`normalDelta > 200 ms`, `fineDelta < 0.4 * normalDelta`), wheel up/down, double-click reset, min/max clamp (`10 ms` / `2000 ms`), release outside canvas, `pointercancel`, zero post-release drift.
4. `04_head_selection_buttons_transport_and_musical_grid` — All 3 Head Console buttons, all 3 mechanical transport heads, all 7 bitmask combinations (`1..7`, never `0`), Musical Grid toggle.
5. `05_performance_controls_freeze_pingpong_bypass_echo` — Freeze, Ping-Pong, Echo relay (`delayActive`), Global Bypass, independence between Bypass and Echo relay, `06_warehouse_bypass.png`.
6. `06_character_tabs_all_five_and_controls_preserve_unrelated_params` — All 5 tabs (`ECHO`, `TAPE`, `REVERSE`, `WARP`, `SPRING`), real controls exercised in every tab, unrelated feedback sentinel unchanged, `02_warehouse_tape.png`..`05_warehouse_spring.png`.
7. `07_factory_presets_all_seven_navigation_boundary_and_modified_indicator` — All 7 factory presets via `<` and `>`, wrap-around boundaries, host parameter sync, `*` modified indicator set/clear, rapid switching with `0` feedback loops.
8. `08_preset_json_real_export_import_roundtrip` — Real Playwright download capture of `Export JSON`, v2 JSON validation (37 persisted fields), state mutation, real file-input import, restoration of all 37 fields in both editor and host.
9. `09_reel_animation_toggle_and_zero_idle_redraws` — `REELS` toggle -> `0` paints over `420 ms` and `rafActive === false`.
10. `10_host_drawer_brand_logo_and_repeated_mount_dispose` — Official `warehouse-logo.jpg` load check (`naturalWidth > 0`) and repeated `dispose()`/`mount()`.
11. `11_scaling_and_high_dpi_with_post_resize_interaction` — `75%`, `100%`, `125%`, `150%`, `200%` across DPR `1` and `2` (10 combinations): CSS size, backing dimensions, aspect ratio, unclipped bounds, 4-quadrant non-blank render, real post-resize pointer clicks, `07_warehouse_scaled_75.png` & `08_warehouse_scaled_150.png`.
12. `12_real_wasm_audio_lifecycle_and_pre_init_state_transfer` — Pre-init mutations (preset, delay, feedback, heads, freeze, ping-pong, BPM, bypass) -> concurrent + repeated `startAudio()` -> HTTP `200` + `application/wasm` -> `1` `AudioContext`, `1` `AudioWorkletNode`, `workletReady === true`, real audio frames processed, direct WASM `hydra_dsp_get_parameter` readback verified, disconnect/reconnect, `resetDsp()`, explicit suspend/resume recovery, `0` unhandled rejections.
13. `13_github_pages_subpath_runtime_and_wasm_load` — `/hydra-tape-engine/?view=warehouse` loads cleanly with `0` 404s and initializes WASM from `/hydra-tape-engine/hydra_dsp.wasm` (`200`, `application/wasm`).

---

## 6. GeaStack Native Execution & Rendering-Command Parity Results

- **Compiler:** `@geastack/compiler@1.0.101` (`dynamicFallback: false`)
- **Emitted C++20:** `11,857` lines, `10` classes, `struct gea_record_type_667`, `global gea_global_decl_f193_1998`, **42/42** required exported methods verified reachable
- **Linked Native Binary:** `build-geastack-proof/hydra_geastack_native_proof` (`1,661.7 KB`, `g++ 13.3.0 -std=c++20 -O2`)
- **500-Frame Native Stress Test:** `minCmds=571`, `maxCmds=573`, `maxOverflow=0`, `maxTextOverflow=0`, `maxPolyOverflow=0`, `questionMarks=0`, `21.875 ms` total (`43.75 µs/frame`)
- **Field-Level Command Parity (`17` deterministic states, `9,765` commands):**

| Parity Category | Status | Scope / Checks | Mismatches | Max Float Abs Error |
| --- | --- | --- | ---: | --- |
| `STATE_PARITY` | **PASS** | `289` state/parameter/overflow checks across 17 states | `0` | N/A (<= `1e-4`) |
| `COMMAND_STRUCTURE_PARITY` | **PASS** | `17,675` command count, opcode order, text offset/length, align/bold/mono, poly range checks | `0` | Exact integers |
| `COMMAND_GEOMETRY_PARITY` | **PASS** | `41,703` float geometry fields (`x, y, w, h, radius, strokeWidth, startRad, endRad, fraction, fontSize`) + `980` polygon/polyline vertices | `0` | `4.13e-9` at `tab_1_tape[cmd 631].x2` (tol `1e-5`) |
| `COMMAND_COLOR_PARITY` | **PASS** | `9,765` packed uint32 `color` / `color2` checks | `0` | Exact uint32 |
| `TEXT_PARITY` | **PASS** | `1,491` `CMD_DRAW_TEXT` strings, `0` `'?'`, `0` non-ASCII | `0` | Exact ASCII |

*Honesty note:* This proves deterministic `RenderCommandBuffer` command-stream equivalence between TypeScript and GeaStack-compiled native C++20. It does **not** claim rasterized pixel-level native rendering equivalence (a native VSTGUI / offscreen graphics backend is deferred to M3/M4).

---

## 7. Remaining Limitations

1. **GitHub Actions CI Execution:** Workflows have been corrected locally, but live GitHub Actions runner execution on `ubuntu-latest` / `ubuntu-24.04` / `ubuntu-26.04` is **UNVERIFIED** until the branch is pushed.
2. **ESP32-S3 Firmware Build & Hardware:** PlatformIO compilation and physical ESP32-S3 hardware audition were not executed in this VM (only `test_audio_task_invariants.py` ran locally; CI `build_esp32_s3` will re-verify on push).
3. **Browser Live Mic / Recording / Offline WAV Audition:** Browser audio lifecycle, WASM DSP parameter transfer, reset, and suspend/resume are verified automatically; real hardware microphone routing and subjective listening audition remain for human verification / M1.2.
4. **Native Graphical Rasterizer:** Native C++20 headless command generation and parity are verified; native pixel rasterization awaits M3/M4.

---

## 8. Exact Reproduction Commands

```bash
# 1. Clean dependency installation (Node.js 22)
rm -rf node_modules && npm ci
npm ci --prefix tools/phase6-listening-lab

# 2. TypeScript checks, bundle build & freshness, unit tests
npm run lint
npx tsc -p tsconfig.geastack-hydra.json --noEmit
npm run build:warehouse-ui
git diff --exit-code -- host/web/warehouse/hydra-warehouse.bundle.js
python3 tests/core/web_param_ids_check.py
npm run test:warehouse-ui

# 3. Native 38-parameter DSP audio validation
npm run test:audio-params

# 4. GeaStack strict compile, native C++20 execution & 17-state 5-category command parity
npm run geastack:check
npm run geastack:proof

# 5. Emscripten 3.1.62 real WASM web build + web host tests + mandatory WASM browser suite
emcmake cmake -S . -B build-web -DBUILD_WEB=ON -DBUILD_TESTING=OFF -DCMAKE_BUILD_TYPE=Release
cmake --build build-web --target hydra_dsp_web --config Release -j
HYDRA_WEB_BUILD=build-web/web npm run test:web
NODE_PATH=$PWD/tools/phase6-listening-lab/node_modules \
  node host/web/tests/warehouseBrowser.mjs \
  --web-dir build-web/web \
  --require-wasm \
  --output-dir artifacts/warehouse-browser
HYDRA_WEB_BUILD=build-web/web HYDRA_BROWSER_CHANNEL=chrome \
  node tools/phase6-listening-lab/tests/resetBrowser.mjs

# 6. Native Core CTest & Native/WASM Equivalence
cmake -S . -B build-native -DCMAKE_BUILD_TYPE=Release -DBUILD_TESTING=ON
cmake --build build-native --config Release -j
ctest --test-dir build-native --output-on-failure
emcmake cmake -S . -B build-wasm -DBUILD_WEB=ON -DBUILD_TESTING=ON -DCMAKE_BUILD_TYPE=Release \
  -DHYDRA_NATIVE_TRACE_RUNNER=$PWD/build-native/hydra_render_trace_native
cmake --build build-wasm --config Release -j
ctest --test-dir build-wasm --output-on-failure -R "native_vs_wasm_equivalence|_wasm$"
```
