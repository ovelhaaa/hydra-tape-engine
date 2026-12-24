# HYDRA Milestone M1.1 — Rendering, Memory & Idle Performance Report

## 1. M1 Performance Regressions Fixed in M1.1

### 1.1 Eliminated Per-Frame DOM Polling (~2,220 `getElementById` Calls/sec)
- **M1 Defect (`host/web/warehouse/WarehousePreview.ts`):** Inside the `requestAnimationFrame` callback (`frame()`), `WarehousePreview` called `this.runtime.getSnapshot()` on every animation frame just to read `lowPowerMode`. Because `getSnapshot()` queries all 37 legacy `<input>`/`<select>` DOM nodes via `document.getElementById(...)`, running at 60 FPS caused **~2,220 synchronous DOM lookups per second**!
- **M1.1 Fix:** Cached `this.hostLowPowerMode` once on mount and update it exclusively via `runtime.subscribe({ onStateChange })`. Zero DOM lookups now occur inside the RAF render loop.

### 1.2 Automatic Idle `requestAnimationFrame` Parking (0 Idle Redraws)
- **M1 Defect:** Even when the tape transport was paused, bypassed, frozen, disconnected, or hidden in a background tab, `WarehousePreview` kept spinning `requestAnimationFrame` continuously.
- **M1.1 Fix:** Implemented `needsContinuousAnimation()` in `WarehousePreview.ts`. Whenever `animationPaused`, `tabHidden`, `bypassed`, `hostRoutingState === 2` (DSP disconnected), or `freeze` is active, `WarehousePreview` parks `requestAnimationFrame` completely (`rafId = 0`) after rendering the current frame, and wakes immediately on any pointer event, wheel event, resize, visibility change, or host state update.
- **Verified Metrics:** `editor.tick()` returns `0` (no dirty frame) when paused, bypassed, frozen, or disconnected (verified in `ui/tests/warehouse_ui.test.mjs` Tests 12 & 19); `WarehousePreview.getRenderMetrics()` exposes `framesRendered`, `rafRunning`, `animationParked`, and `lastCmdCount` for Playwright idle assertions (`host/web/tests/warehouseBrowser.mjs`).

## 2. Measured `RenderCommandBuffer` Utilization Across All 5 Tabs

Capacity ceilings (`ui/warehouse/rendering/RenderCommandBuffer.ts`):
- `MAX_RENDER_COMMANDS = 3072`
- `MAX_TEXT_ARENA_CHARS = 24576` bytes
- `MAX_POLY_POINTS = 4096` vertices

| View / Tab | Commands | % of `3072` | Text Bytes | % of `24576` | Poly Points | % of `4096` | Overflows |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Default (`ECHO`) | `568` | `18.5%` | `784` | `3.2%` | `52` | `1.3%` | `0` |
| Tab 0 (`ECHO`) | `573` | `18.7%` | `789` | `3.2%` | `52` | `1.3%` | `0` |
| Tab 1 (`TAPE`) | `630` | `20.5%` | `807` | `3.3%` | `52` | `1.3%` | `0` |
| Tab 2 (`REVERSE`) | `536` | `17.4%` | `843` | `3.4%` | `52` | `1.3%` | `0` |
| Tab 3 (`WARP`) | `584` | `19.0%` | `814` | `3.3%` | `52` | `1.3%` | `0` |
| Tab 4 (`SPRING`) | `557` | `18.1%` | `756` | `3.1%` | `52` | `1.3%` | `0` |

- **Peak utilization:** `20.5%` command budget, `3.4%` text arena budget, `1.3%` polygon vertex budget, **`0` overflows**.
- **Per-frame heap allocations inside `ui/warehouse/` & `ui/hydra/`:** Flat pre-allocated typed arrays (`Int32Array`, `Float64Array`, `Uint32Array`, `Uint8Array`); zero per-frame buffer allocations.

## 3. Native C++20 Headless Frame Generation Throughput
Measured directly from the GeaStack-compiled native C++20 binary (`build-geastack-proof/hydra_geastack_native_proof`, `-O2`):
- **500 consecutive `tick() + renderFrame()` iterations:** `11.373 ms` total = **`22.75 µs/frame`** (max `573` commands, `0` overflows).

## 4. Web Host Bundle Footprint
- `host/web/warehouse/hydra-warehouse.bundle.js`: **`126.7 KB`** minified ESM (zero external runtime dependencies).
- Live Chromium Canvas 2D frame-time profiling remains **UNVERIFIED** locally (requires desktop browser / CI runner).
