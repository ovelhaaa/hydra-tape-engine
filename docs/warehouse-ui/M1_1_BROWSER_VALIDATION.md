# HYDRA Milestone M1.1 — Reproducible Browser Integration Suite

## 1. Current Verification Status

| Check | Local Container Status | CI Status (`.github/workflows/warehouse-ui.yml`) |
| --- | --- | --- |
| Browser integration script syntax (`node --check host/web/tests/warehouseBrowser.mjs`) | **PASS** | Automated |
| Live Chromium / Playwright execution against Emscripten WASM build | **IMPLEMENTED / UNVERIFIED** (no Chromium/Chrome binary or `emcc` in container) | Automated in `warehouse_browser_integration` job |
| Legacy + Warehouse static JS/DOM/Bridge/Host unit tests (`npm run test:web`, `npm run test:warehouse-ui`) | **PASS** (`33/33` web + `19/19` warehouse; 7 WASM-only skipped locally) | Automated |

## 2. Implemented Browser Integration Suite (`host/web/tests/warehouseBrowser.mjs`)

The suite launches a real local static HTTP server serving the web build (`--web-dir build-web/web` or `host/web`) and executes Playwright Chromium checks across both views:

1. **Legacy Default View (`/`) Preservation:**
   - Loads `/` with zero uncaught `pageerror` or `console.error` events.
   - Verifies legacy controls remain visible and `?view=warehouse` navigation link is present.
2. **Warehouse Editor (`?view=warehouse`) Mount & Scaling:**
   - Loads `?view=warehouse` with zero console/page errors.
   - Verifies canvas rendering across viewports (`1440×900`, `1280×720`, `900×640`) and HiDPI `devicePixelRatio: 2`.
   - Asserts canvas pixel buffer matches expected DPR scaling and produces non-blank rendered pixels.
3. **Interactive Canvas Controls & Host Sync:**
   - Dispatches pointer clicks/drags on tabs (`ECHO`, `TAPE`, `REVERSE`, `WARP`, `SPRING`), head toggles, bypass, and knobs.
   - Verifies `window.__HYDRA_WEB_RUNTIME__.getSnapshot()` reflects user gestures without feedback loops.
   - Opens external `WebHostControls` drawer, verifies `warehouse-logo.jpg` loads cleanly (`naturalWidth > 0`, intact aspect ratio), and tests preset switching & export/import flow.
4. **Idle RAF Parking Verification:**
   - Pauses animation via `WarehousePreview` / `HYDRA_WAREHOUSE_INSTANCE` metrics (`getRenderMetrics()`), waits 600 ms idle, and asserts `rafRunning === false` and `framesRendered` delta is `0`.
5. **Screenshot Artifacts:**
   - Captures PNG screenshots (`legacy-default.png`, `warehouse-echo.png`, `warehouse-warp.png`, `warehouse-drawer.png`, `warehouse-1280x720.png`) into `--output-dir artifacts/warehouse-browser` for visual review in CI.

## 3. Local Developer & CI Execution Commands

```bash
# 1. Build Emscripten WASM web target (includes Warehouse UI assets)
emcmake cmake -S . -B build-web -DBUILD_WEB=ON -DBUILD_TESTING=OFF -DCMAKE_BUILD_TYPE=Release
cmake --build build-web --target hydra_dsp_web --config Release -j

# 2. Run reproducible Playwright browser suite
NODE_PATH=tools/phase6-listening-lab/node_modules \
  node host/web/tests/warehouseBrowser.mjs \
  --web-dir build-web/web \
  --output-dir artifacts/warehouse-browser
```

## 4. Honest Statement on Local Environment
Because this build container does not ship Chromium/Chrome, Playwright browser binaries, or Emscripten (`emcc`), live pixel inspection and real Web AudioWorklet execution in Chrome were **not** executed locally and are classified strictly as **IMPLEMENTED / UNVERIFIED** until the GitHub Actions `warehouse_browser_integration` job executes on `ubuntu-latest`.
