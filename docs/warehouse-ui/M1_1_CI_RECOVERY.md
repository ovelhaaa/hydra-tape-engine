# HYDRA Milestone M1.1 — CI Recovery & Root Cause Analysis

## 1. Failing Run Under Investigation

- **Workflow:** `Core Equivalence CI` (`.github/workflows/core-equivalence.yml`)
- **Reference Run:** `https://github.com/ovelhaaa/hydra-tape-engine/actions/runs/51654637208`
- **Reference Commit:** `97a8a826acf3f61a92ea1bc2ff443a2bc99697e9` (Milestone M1)

## 2. Failure Classification by Job

| Job | Observed State in Run `51654637208` | Category | Root Cause | Local Verification Status | CI Verification Status |
| --- | --- | --- | --- | --- | --- |
| `validate_warp` | **FAIL** | **A — Introduced by M1** | Root `package.json` added `"type": "module"`, causing Node.js 22 to execute CommonJS `scripts/run_simulator_worklet.js` (`require('fs')`, `require('path')`) as ES module -> `ReferenceError: require is not defined in ES module scope`. | **PARTIALLY VERIFIED** (`node scripts/run_simulator_worklet.js` executes cleanly as CommonJS; Python `numpy` unavailable in local container) | **UNVERIFIED** (requires GitHub Actions run) |
| `build_wasm_core` | **FAIL** | **A — Introduced by M1** | Root `package.json` `"type": "module"` caused Node.js to treat Emscripten-generated Node test scripts in `build-wasm/wasm-tests/*.js` (`hydra_golden_regression.js`, `hydra_render_trace.js`, `hydra_listen.js`) as ES modules, failing on Emscripten's `require(...)` calls during `ctest -R '_wasm$'`. | **IMPLEMENTED** (`package.json` `"type": "module"` removed + `CMakeLists.txt` generates `build-wasm/wasm-tests/package.json` with `{"type":"commonjs"}`; `emcc`/`cmake` unavailable locally) | **UNVERIFIED** (requires GitHub Actions run) |
| `test_native_vs_wasm` | **SKIPPED** | **A — Downstream of `build_wasm_core`** | Blocked solely by `needs: [build_native_core, build_wasm_core]`. | **UNVERIFIED** (`emcc`/`cmake` unavailable locally; native core tests & goldens all **PASS**) | **UNVERIFIED** (requires GitHub Actions run) |
| `listening_review` | **SKIPPED** | **A — Downstream of `build_wasm_core`** | Blocked solely by `needs: [build_native_core, build_wasm_core]`. | **UNVERIFIED** (`emcc`/`cmake` unavailable locally) | **UNVERIFIED** (requires GitHub Actions run) |
| `build_esp32_s3` | **FAIL** | **B + C — Pre-existing unpinned toolchain regression (NOT introduced by M1)** | `platformio.ini` declared unpinned `platform = espressif32`. The last green run (`45694315488`, 2026-11-25) pulled `espressif32 @ 8.0.0` (Arduino 3.3.12 / ESP-IDF 5.5.5, which includes `<driver/i2s.h>`). On 2026-11-30 PlatformIO released `espressif32 @ 9.0.0` (Arduino 4.0.0 / ESP-IDF 6.1.1), removing legacy `<driver/i2s.h>`. Runs `47589136918` (2026-12-06) and `49340310315` (2026-12-14) failed identically *before* M1 existed. | **IMPLEMENTED** (`platformio.ini` pinned to `platform = espressif32 @ 8.0.0`; PlatformIO CLI unavailable locally) | **UNVERIFIED** (requires GitHub Actions run) |

## 3. Applied Fixes

### 3.1 CommonJS / ES Module Compatibility
1. **`package.json`**: Removed `"type": "module"`. All ESM tooling scripts already use the explicit `.mjs` extension (`scripts/*.mjs`, `ui/tests/*.test.mjs`, `host/web/tests/*.test.mjs`). Legacy `.js` Node scripts (`scripts/run_simulator_worklet.js`, Emscripten Node runners) now execute unambiguously as CommonJS.
2. **`CMakeLists.txt` (lines 263–266)**: Inside `if(BUILD_WEB)` / `if(BUILD_TESTING)`, explicitly creates `${CMAKE_BINARY_DIR}/wasm-tests/package.json` containing `{"type":"commonjs"}` so Emscripten Node-targeted outputs remain immune to any ancestor `package.json` configuration.
3. **Automated Regression Guard**: Added test 17 in `ui/tests/warehouse_ui.test.mjs` verifying that root `package.json` does not set `"type": "module"`, `CMakeLists.txt` writes `wasm-tests/package.json` as CommonJS, and `node scripts/run_simulator_worklet.js` executes cleanly without `ReferenceError: require is not defined` or `ERR_REQUIRE_ESM`.

### 3.2 ESP32-S3 Toolchain Pinning
1. **`platformio.ini`**: Changed `platform = espressif32` to `platform = espressif32 @ 8.0.0`, restoring exact parity with the last verified green ESP32-S3 firmware build (`45694315488`, Arduino 3.3.12 / ESP-IDF 5.5.5) without modifying any firmware audio task code or DSP hot path.
2. **Firmware Invariants Guard**: Verified locally via `python3 -m unittest discover -s tests/core -p 'test_audio_task_invariants.py'` (**3/3 PASS**).

### 3.3 New Warehouse UI CI Workflow
- Added `.github/workflows/warehouse-ui.yml` running:
  - `npm ci`, `npm run lint`, `tsc -p tsconfig.geastack-hydra.json --noEmit`
  - `npm run build:warehouse-ui` + `git diff --exit-code` freshness check on `host/web/warehouse/hydra-warehouse.bundle.js`
  - `python3 tests/core/web_param_ids_check.py`, `npm run test:web`, `npm run test:warehouse-ui`
  - `npm run test:audio-params` (38-parameter native C++ audio verification)
  - `npm run geastack:proof` (strict GeaStack C++20 compilation, native link, headless execution, and TS↔C++ parity)
  - Dedicated Emscripten WASM + Playwright Chromium browser integration job (`host/web/tests/warehouseBrowser.mjs`)
- Added Warehouse UI static asset existence checks (`hydra-warehouse.bundle.js`, `warehouse.css`, `warehouse-logo.jpg`) to `.github/workflows/web-pages.yml`.

## 4. Exact Re-Verification Plan on GitHub Actions
Upon pushing the M1.1 branch / PR:
1. Confirm `Core Equivalence CI`: `build_native_core`, `test_native_core`, `validate_warp`, `build_wasm_core`, `test_native_vs_wasm` (`ubuntu-24.04` & `ubuntu-26.04`), `listening_review`, `magnetic_bias_review`, and `build_esp32_s3` all reach **PASS**.
2. Confirm `Web Demo (Build + Deploy Pages)`: builds WASM, passes all 40 `host/web/tests/*.test.mjs` (0 skipped), verifies Warehouse UI assets, and passes `resetBrowser.mjs`.
3. Confirm `Warehouse UI Verification CI`: passes both `warehouse_ui_and_geastack` and `warehouse_browser_integration` jobs and uploads native + browser artifacts.
