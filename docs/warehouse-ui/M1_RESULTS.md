# HYDRA — Milestone M1 Validation & Results Report

## 1. Verification Status Matrix

| Area | Status | Evidence |
| --- | --- | --- |
| Architecture Audit & MORSE Reference Study | **TESTED** | Direct clone & inspection of `ovelhaaa/morse` (`geapanel`, `Canvas2DRenderer.ts`, `morse_ui_entry.ts`, `generate-ui.mjs`, `MorseVstguiRenderer.cpp`); documented in `M1_ARCHITECTURE_AUDIT.md`. |
| Warehouse UI Kit (`ui/warehouse/`) | **TESTED** | TypeScript strict check (`npm run lint`), DOM-free check (`tsconfig.geastack-hydra.json`), 14/14 unit tests (`npm run test:warehouse-ui`). |
| HYDRA Portable Editor (`ui/hydra/`) & 37 Live DSP Controls | **TESTED** | Full 1200×760 layout, 5 combinable tabs, tape transport visualization, preset stepper, hit-testing, and 0 buffer overflows verified across all 5 tabs. |
| Canvas 2D Rendering Backend (`ui/backends/canvas/Canvas2DRenderer.ts`) | **IMPLEMENTED** | TypeScript compiles cleanly and bundles into `host/web/warehouse/hydra-warehouse.bundle.js` (56+ KB ESM). Live pixel visual verification in a real browser is **UNVERIFIED** in this container (no Chromium/Playwright binary installed). |
| Single-Engine Web Host Integration (`?view=warehouse`) | **IMPLEMENTED / PARTIALLY TESTED** | Bridge unit-tested with mock runtime (zero feedback loops, preset v1/v2 round-trip, single `AudioContext` check); live Web Audio + WASM execution is **UNVERIFIED** here (no browser/Emscripten binary in container). |
| Legacy Web App Preservation (`host/web/index.html`, `main.js`) | **TESTED** | All existing `host/web/tests/*.test.mjs` pass (33 pass, 0 fail, 7 WASM-only skipped) and `python3 tests/core/web_param_ids_check.py` passes (`ok`). |
| Native C++ DSP Core Preservation (`dsp/core/*`, `include/*`) | **TESTED** | Zero files modified in `dsp/core/` or `include/`. Verified directly via `g++ -std=c++17 -ffp-contract=off`: `smoke_core`, `regression_core`, `audible_controls`, and `fast_tanh_integrity.py` all PASS. |
| GeaStack Strict-Mode C++20 Compilation | **PARTIALLY VERIFIED (Erratum fixed in M1.1)** | `@geastack/compiler@1.0.101` (NO `--dynamic-fallback`) compiled `hydra_geastack_entry.ts` (1,832 C++20 lines, 10 classes) and `g++ -std=c++20 -O1 -c` built a 1,851.3 KB `.o` file. **M1.1 Erratum:** M1's `const __hydraKeepAlive: number[] = []` was statically folded to dead code, tree-shaking `HYDRA_UI_EXPORTS` (`exportsStruct: null`). Fixed in M1.1 using `new Uint8Array(0)` -> full `11,771` lines + real linked native C++20 headless proof (`M1_1_GEASTACK_NATIVE_PROOF.md`). |
| Emscripten WASM Rebuild & Live Browser Screenshots | **UNVERIFIED** | Container lacks `emcc`, `cmake`, and headless Chromium/Chrome/Playwright binaries. Reproducible local build & verification commands are listed below. |
| Native C++ VSTGUI Renderer & VST3 Plugin Wrapper | **INCOMPLETE (Planned M3/M4)** | Out of scope for M1; portable command ABI (`1..13`) and GeaStack entry point are ready. |

## 2. Actual Test & Build Output Summary

- `npm run lint` (`tsc -p tsconfig.warehouse-ui.json --noEmit`): **PASS (0 errors)**
- `npm run build:warehouse-ui` (`esbuild`): **PASS** -> generated `host/web/warehouse/hydra-warehouse.bundle.js`
- `npm run test:web` (`node --test host/web/tests/*.test.mjs`): **40 total | 33 pass | 0 fail | 7 skipped** (the 7 skipped tests require `HYDRA_WEB_BUILD` Emscripten output)
- `npm run test:warehouse-ui` (`node --test ui/tests/warehouse_ui.test.mjs`): **14 total | 14 pass | 0 fail**
- `python3 tests/core/web_param_ids_check.py`: **PASS (`web_param_ids_check: ok`)**
- `python3 tests/core/fast_tanh_integrity.py`: **PASS**
- Native C++ DSP checks (`g++ -std=c++17 -ffp-contract=off`): `smoke_core` **PASS**, `regression_core` **PASS**, `audible_controls` **PASS**
- `npm run geastack:check`: **PARTIALLY VERIFIED in M1** (1,832 tree-shaken lines; superseded by full `11,771`-line native proof in M1.1)

## 3. Build & Run Instructions (Local Developer & CI)

### Web UI Bundle & Tests (Node.js 22+)
```bash
npm install
npm run lint
npm run build:warehouse-ui
npm run test:web
npm run test:warehouse-ui
npm run geastack:check
```

### Local Preview Server (Port 3000)
```bash
npm run dev
# Default legacy app: http://localhost:3000/
# Warehouse editor:   http://localhost:3000/?view=warehouse
```
*(Note: real audio playback in the browser requires `hydra_dsp.js` and `hydra_dsp.wasm` in `host/web/` or in the `build-web/web/` Emscripten output directory.)*

### Full Emscripten Web Build (including GitHub Pages assets)
```bash
npm run build:warehouse-ui
emcmake cmake -S . -B build-web -DBUILD_WEB=ON -DBUILD_TESTING=ON
cmake --build build-web --target hydra_dsp_web
```
`CMakeLists.txt` copies `host/web/warehouse/hydra-warehouse.bundle.js`, `host/web/warehouse/warehouse.css`, and `host/web/assets/warehouse-logo.jpg` into `build-web/web/` alongside all legacy files using relative `./` paths for GitHub Pages compatibility.

## 4. Known Limitations & Unverified Items in Container Environment

1. **No Browser / Headless Chromium in Container:** Live interactive Canvas 2D rendering, visual screenshot inspection at 1440×900 / 1280×720, Web Audio AudioWorklet audio output, `getUserMedia` microphone routing, and `MediaRecorder` live recording could not be executed inside this headless container. They must be verified in a desktop browser (`Chrome` / `Edge` / `Firefox`) with the Emscripten WASM build present.
2. **Offline Render Link Return Timing:** `HydraWebRuntime.runOfflineRender()` delegates to the existing legacy `#offlineBtn` handler (`host/web/main.js`) to guarantee identical BWF WAV encoding; on long audio files, the download anchor updates when rendering completes.
3. **Final Three-Headed HYDRA Emblem:** A clean geometric three-headed magnetic-tape placeholder occupies the reserved `38×38` header emblem bay until final artwork is delivered.
4. **No Real Audio Level Metering Yet:** Intentionally omitted rather than faked; requires a future non-invasive DSP telemetry extension in M2/M3.
