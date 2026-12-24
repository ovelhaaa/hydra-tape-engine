# HYDRA Milestone M1.1 / M1.1.1 — Reproducible Browser Integration Suite

> **Correction Notice (M1.1.1):** The original M1.1 version of this document overstated what `host/web/tests/warehouseBrowser.mjs` actually asserted (e.g., it referenced `--output-dir`, preset JSON export/import, `warehouse-logo.jpg`, and viewport sizes that were not yet implemented in the M1.1 script, and the M1.1 script had an incorrect hardcoded next-preset click coordinate `(892, 41)` instead of the actual hit box center `(932, 45)`). All of those defects have been fixed and implemented in **M1.1.1**.

## 1. Current Verification Status

| Check | Local Execution (Ubuntu 24.04 + Emscripten 3.1.62 + Chrome 158) | GitHub Actions CI (`.github/workflows/warehouse-ui.yml`) |
| --- | --- | --- |
| Browser integration suite (`warehouseBrowser.mjs --web-dir build-web/web --require-wasm`) | **PASS** (`13/13` checks, real WASM + AudioWorklet + 8 screenshots) | **UNVERIFIED** (GitHub Actions verification pending repository push) |
| Legacy AudioWorklet reset suite (`tools/phase6-listening-lab/tests/resetBrowser.mjs`) | **PASS** (`5/5` scenarios in headless Chrome) | **UNVERIFIED** (GitHub Actions verification pending repository push) |
| Web host unit + WASM tests (`HYDRA_WEB_BUILD=build-web/web npm run test:web`) | **PASS** (`40/40` PASS, `0` skipped) | **UNVERIFIED** (GitHub Actions verification pending repository push) |
| Warehouse UI portable unit tests (`npm run test:warehouse-ui`) | **PASS** (`22/22` PASS) | **UNVERIFIED** (GitHub Actions verification pending repository push) |

## 2. Implemented & Executed Browser Integration Suite (`host/web/tests/warehouseBrowser.mjs`)

All canvas interaction coordinates are derived directly from `ui/hydra/editor/HydraLayout.ts` (including previous preset `(650, 45)` and next preset `(932, 45)`, replacing M1.1's buggy `(892, 41)`).

The suite launches a local static HTTP server serving both `/` and the GitHub Pages base path `/hydra-tape-engine/` from `--web-dir` and executes **13 real Chromium Playwright checks**:

1. **Legacy Default Route (`/`) Preservation:** Zero console/page errors, `hydra-warehouse-mode` inactive, `#warehouseHostRoot` hidden, legacy `#startBtn` and `?view=warehouse` link present.
2. **Warehouse Mount & Hit-Coordinate Audit (`/?view=warehouse`):** Verifies Canvas 2D mount, non-zero command count, `0` command/text/poly overflows, confirms old `(892, 41)` misses while authoritative coordinates hit every control, and captures `01_warehouse_default.png`.
3. **Rotary Knobs Full Contract:** Normal vertical drag, Shift fine drag (verified strictly smaller than equivalent normal drag), mouse wheel up/down, double-click default reset, min/max clamping (`10 ms` / `2000 ms`), pointer release outside control, `pointercancel` termination, and zero post-release drift.
4. **Head Selection & Musical Grid:** Exercises all 3 Head Console buttons, all 3 mechanical Tape Transport visualization heads, synchronization across all 7 bitmask combinations (`1..7`, never `0`), and Musical Grid toggle (`headsMusical`).
5. **Performance Controls:** Freeze on/off, Ping-Pong on/off, Echo relay (`delayActive`) on/off, and Global Bypass on/off (verifying independence between global bypass and echo relay); captures `06_warehouse_bypass.png`.
6. **All 5 Character Tabs:** Switches across `ECHO`, `TAPE`, `REVERSE`, `WARP`, `SPRING`, verifies unrelated parameters are never reset, exercises real controls inside every tab, and captures `02_warehouse_tape.png`, `03_warehouse_reverse.png`, `04_warehouse_warp.png`, and `05_warehouse_spring.png`.
7. **Factory Presets (All 7):** Exercises both Previous (`<`) and Next (`>`) steppers, forward/backward wrap-around boundaries, host parameter sync on every preset, modified (`*`) indicator on edit and removal on restore/switch, and rapid switching stability with zero feedback loops.
8. **Preset JSON Export / Import Round-Trip:** Loads a factory preset, edits multiple parameters via canvas pointer events, clicks real `Export JSON`, captures the real browser download, parses v2 JSON (37 fields), mutates state, imports the JSON through the real file input, and verifies restoration of all 37 persisted fields in both editor and host.
9. **Reel Animation Toggle & Idle Redraws:** Clicks `REELS` toggle, waits 420 ms, and verifies `0` idle paints and `rafActive === false`.
10. **Host Drawer Brand Logo & Mount/Dispose Cleanup:** Verifies official `warehouse-logo.jpg` loads cleanly (`naturalWidth > 0`) and verifies repeated `dispose()`/`mount()` cycles without errors.
11. **Scaling & High-DPI Validation:** Tests `75%`, `100%`, `125%`, `150%`, and `200%` viewports across both `deviceScaleFactor: 1` and `2`, verifying CSS dimensions, Canvas backing dimensions, aspect ratio, unclipped bounds, 4-quadrant rendering, and real post-resize pointer interactions; captures `07_warehouse_scaled_75.png` and `08_warehouse_scaled_150.png`.
12. **Real WASM Audio Lifecycle & Pre-Init State Sync (Mandatory under `--require-wasm`):** Mutates preset, delay time, feedback, active heads, discrete controls, BPM, and bypass *before* `startAudio()`; invokes concurrent and repeated `startAudio()`; verifies HTTP `200` + `application/wasm` MIME type, exactly `1` `AudioContext` and `1` `AudioWorkletNode`, worklet `ready`, real audio frame processing, direct C++/WASM `hydra_dsp_get_parameter` readback matching pre-init state, disconnect/reconnect, `resetDsp()`, and suspend/resume recovery with zero unhandled rejections.
13. **GitHub Pages Base Path (`/hydra-tape-engine/?view=warehouse`):** Verifies zero 404/network/console errors, clean canvas render, and real WASM load + AudioWorklet startup under `/hydra-tape-engine/`.

## 3. Exact Local & CI Reproduction Commands

```bash
# 1. Build Emscripten 3.1.62 WASM web target (synchronizes Warehouse UI bundle & host assets)
emcmake cmake -S . -B build-web -DBUILD_WEB=ON -DBUILD_TESTING=OFF -DCMAKE_BUILD_TYPE=Release
cmake --build build-web --target hydra_dsp_web --config Release -j

# 2. Install Playwright from independent listening-lab lockfile
npm ci --prefix tools/phase6-listening-lab

# 3. Run reproducible Playwright browser suite with mandatory real WASM verification
NODE_PATH=$PWD/tools/phase6-listening-lab/node_modules \
  node host/web/tests/warehouseBrowser.mjs \
  --web-dir build-web/web \
  --require-wasm \
  --output-dir artifacts/warehouse-browser
```

For lightweight UI-only local development without Emscripten (`host/web`), omit `--require-wasm`. In GitHub Actions CI (`browser_wasm_integration`), `--require-wasm` is strictly mandatory.
