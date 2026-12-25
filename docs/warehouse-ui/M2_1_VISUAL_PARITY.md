# HYDRA M2.1 — Web Canvas 2D vs. Native VSTGUI Visual Parity Pipeline

## 1. Shared Deterministic Specification

Both Web Canvas 2D and Native VSTGUI render the exact same 16 scenarios defined in `ui/tests/visual_parity_scenarios.json` and mirrored in `ui/native/preview/NativeHeadlessRendererMain.cpp`:

| # | Scenario ID | Resolution | State |
|---|---|---|---|
| 1 | `01_default` | 1200×760 (100%) | Default preset, MOD tab, animation paused |
| 2 | `02_all_heads` | 1200×760 (100%) | All 3 heads (`param 16 = 7`) + Ping-Pong (`param 18 = 1`) |
| 3 | `03_tape` | 1200×760 (100%) | TAPE tab (`tab 1`), Drive = 24, Age = 18 |
| 4 | `04_reverse` | 1200×760 (100%) | REVERSE tab (`tab 2`), Reverse active |
| 5 | `05_warp` | 1200×760 (100%) | WARP tab (`tab 3`), Warp active, rate = 1.35 |
| 6 | `06_spring` | 1200×760 (100%) | SPRING tab (`tab 4`), Spring active |
| 7 | `07_freeze` | 1200×760 (100%) | Freeze + Tempo Sync engaged |
| 8 | `08_bypass` | 1200×760 (100%) | Global Bypass engaged |
| 9 | `09_preset_dub` | 1200×760 (100%) | Factory Preset #2 (Dub) stepped via preset next button |
| 10 | `10_knob_minimum` | 1200×760 (100%) | Primary performance knobs at minimum values |
| 11 | `11_knob_maximum` | 1200×760 (100%) | Primary performance knobs at maximum values |
| 12 | `12_reels_fixed_position` | 1200×760 (100%) | Reels stepped deterministically by 600 ms (30 × 20 ms ticks) at 80% speed |
| 13 | `13_scale_75` | 900×570 (75%) | Default state at 0.75× scale |
| 14 | `14_scale_125` | 1500×950 (125%) | Default state at 1.25× scale |
| 15 | `15_scale_150` | 1800×1140 (150%) | Default state at 1.50× scale |
| 16 | `16_scale_200` | 2400×1520 (200%) | Default state at 2.00× scale |

## 2. Faceplate-Only Web Capture with Identical Bundled Fonts

`scripts/capture_web_visual_parity.mjs` bundles the canonical `HydraEditor` + `Canvas2DRenderer` into a minimal faceplate-only HTML harness served on `127.0.0.1` alongside the exact same bundled OFL `.ttf` files (`Barlow-Medium.ttf`, `Barlow-Bold.ttf`, `IBMPlexMono-Medium.ttf`, `IBMPlexMono-Bold.ttf`) from `ui/native/resources/fonts/`.

- Awaits `document.fonts.load(...)` and `document.fonts.ready`, and fails if any of the 4 bundled faces fail to load.
- Exports PNGs directly from `canvas.toDataURL('image/png')` at exact target pixel dimensions (`900×570` through `2400×1520`) with zero browser host chrome or viewport clipping.

## 3. Pure-Python Comparator & 12 Faceplate Regions

`scripts/compare_web_native_visual_parity.py` uses Python 3 standard library only (`zlib`, `struct`, `json`, `math`, `html`) — zero Pillow or NumPy dependencies.

For every scenario, it validates exact image dimensions and computes `MAE`, `RMSE`, `% pixels > 10`, `% pixels > 25`, `maxDelta`, and per-channel mean deltas across both the **whole image** and **12 logical regions** (scaled proportionally to each resolution):
- `header_branding`, `header_controls`
- `transport_left_reel`, `transport_right_reel`, `transport_center_heads`, `transport_deck_full`
- `head_console`
- `perf_panel_knobs`
- `char_tab_bar`, `char_panel_body`
- `chassis_border_top`, `chassis_border_bottom`

### Outputs per Comparison Run (Web vs. Linux and Web vs. Windows)
- `visual_parity_report.json` — structured metrics, thresholds, and per-region breakdowns.
- `visual_parity_report.html` — self-contained interactive viewer with Web ↔ Native split slider, 4× heatmap mode, `>10`/`>25` threshold mask mode, side-by-side PNG view, and per-region table.
- `diff/` — **48 diff PNGs** (heatmap, mask, and side-by-side for all 16 scenarios) plus copied `web/` and `native/` PNGs.

## 4. Methodology & Expected Cross-Engine Differences

Command-stream parity between TypeScript and GeaStack C++20 is already mathematically verified (`EXACT_MATCH`, `maxGeomAbsErr = 4.97e-9`). Residual pixel deltas between Web Canvas 2D (Chromium Skia), Linux Native VSTGUI (Cairo/Pango), and Windows Native VSTGUI (Direct2D/DirectWrite) stem from legitimate rasterizer differences:
- Font hinting, subpixel glyph positioning, and ClearType vs. FreeType vs. Skia stem weights.
- Arc/stroke anti-aliasing coverage along diagonal lines and circular knob bevels.

Thresholds (`wholeImageMaxMae = 12.0`, `regionMaxMae = 20.0`, `maxPctDeltaGt25 = 15.0%`) catch real structural defects (fallback fonts, missing opcodes, inverted colors, clipped text, broken transforms) without falsely claiming 0.0 bit-identity across distinct graphics engines.

## 5. Verification Status
- **Pure-Python PNG decoder/encoder, 12-region metrics, 48 diff PNGs, JSON & HTML generator:** **PASS (Local self-test)** on 16 synthetic PNG pairs (`60 KB` HTML report, `48` diff PNGs).
- **Playwright Web capture vs. real Linux Cairo & Windows Direct2D renders:** **IMPLEMENTED / UNVERIFIED** — executes automatically in `.github/workflows/native-preview.yml` (`web-native-visual-parity`), uploading `Warehouse-HYDRA-Web-Native-Visual-Comparison`.
