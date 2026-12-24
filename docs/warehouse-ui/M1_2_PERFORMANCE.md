# HYDRA M1.2 — Graphical Performance & Capacity Budget

## 1. RenderCommandBuffer Utilization (Unchanged ABI Opcodes 1..13)

| Metric | Capacity | M1.1.1 Baseline | M1.2 Final | Utilization |
| --- | ---: | ---: | ---: | ---: |
| Default Frame Commands | `3,072` | `571` | `1,066` | `34.7%` |
| Tab 0 (`ECHO`) Commands | `3,072` | — | `1,072` | `34.9%` |
| Tab 1 (`TAPE`, worst tab) Commands | `3,072` | — | `1,161` | `37.8%` |
| Tab 2 (`REVERSE`) Commands | `3,072` | — | `1,016` | `33.1%` |
| Tab 3 (`WARP`) Commands | `3,072` | — | `1,092` | `35.5%` |
| Tab 4 (`SPRING`) Commands | `3,072` | — | `1,049` | `34.1%` |
| 500-Frame Stress Min / Max | `3,072` | `571 / 573` | `1,068 / 1,070` | `34.8%` |
| Text Arena Used | `24,576` chars | — | `652..742` chars | `<= 3.0%` |
| Polygon Vertices Used | `4,096` pts | — | `316` pts | `7.7%` |
| Overflows (cmd / text / poly) | `0` | `0` | `0` | `0%` |

- Every state remains well under the **1,500 commands/frame** engineering target and the **50% (`1,536`)** automated headroom guard in `ui/tests/warehouse_ui.test.mjs`.

## 2. Measured Execution Timings (Strictly Separated)
- **Native C++20 Command Generation (`g++ 13.3.0 -std=c++20 -O2`, 500 frames):** `37.858 ms` total (**`75.72 µs/frame`**). This measures command-buffer generation only, not native graphics rasterization.
- **Browser TypeScript Command Generation (headless Chrome, 100 animated frames via `scripts/capture_m1_2_screenshots.mjs`):** `0.232–0.707 ms/frame` (`maxCmds = 1,066`).
- **Idle Redraw Behavior:** `0` paints over `420 ms` and `rafActive === false` when reels are paused (`REELS: OFF`), frozen, bypassed, or hidden (verified in `warehouseBrowser.mjs` check `09`).
