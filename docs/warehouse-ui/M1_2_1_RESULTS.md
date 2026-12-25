# M1.2.1 — Final Industrial Polish & Mechanical Refinement: Results

Base: M1.2 (`40a5a0a`). Refinement pass only; layout, branding, palette, 5 knobs, 5 tabs, 7 presets, parameter mappings and opcodes 1..13 are unchanged. No DSP, firmware, WASM or CI changes.

## What changed
- **Pushbutton family** (`ToggleButton.ts`, `SegmentedSelector.ts`, `PresetHeader.ts`): layered cavity / bezel / side wall / cap / edge lights; cream (released), graphite (latched, lens + accent tally), orange (TAP TEMPO), shared-rail segmented selector. Pressed cap travels ~0.9–1.8 logical px; hit rectangles never move.
- **Indicator lenses** (`Indicators.ts`): socket, ring, body, shade, core, specular. Active state also shown by graphite depth and tally mark, not colour alone.
- **Satin aluminum reels** (`HydraTapeTransport.ts`): polished rim, step rim, tonal bands, lathe rings, three cutouts, flange shadow on the tape pack, hub assembly. Geometry/radii unchanged. Stationary light upper-left; only index/hub details rotate.
- **Roller continuity fix**: the old code multiplied wrapped reel angles by non-integer factors, so rollers jumped at each reel wrap. Each component now integrates ω = v/r from the actual radii and wraps independently (supply 56, take-up 50, tension 9.5, guide 5.5, capstan 5.5, pinch 10.5). Capstan and pinch roller counter-rotate. Cosmetic only.
- **Knobs / chassis / type** (`RotaryKnob.ts`, `Panel.ts`): washer, skirt, three-tone ribs, recessed cap, inlaid pointer, major/minor ticks. Developer jargon removed ("ECHO CORE", "CALIBRATION", "MEM", `: ON (BPM)` etc.).
- **Tokens** (`WarehouseTheme.ts`): organised by material; tape palette `#39251C/#57392A/#72503A/#916A4C`; old names kept as aliases.

## Measured verification (executed locally)
| Check | Result |
|---|---|
| `npm run lint`, `tsc -p tsconfig.geastack-hydra.json` | pass |
| `npm run build:warehouse-ui` | pass (161.7 KB bundle, committed) |
| `npm run test:warehouse-ui` | 33/33 (26 prior + 7 new) |
| `npm run test:web` | 33 pass, 0 fail, 7 skipped (need WASM; `emcc` not installed locally) |
| `npm run test:audio-params` | 38/38 |
| `npm run geastack:check` | pass, g++ object compile passed |
| `npm run geastack:proof` | PASS: 17 states, 23,957 commands, all 5 parity categories PASS, max geometry abs error 4.97e-9, 500-frame stress 0 overflow |
| Playwright `warehouseBrowser.mjs` | 12/12 (hasWasm=false) |

`test:web` WASM cases and the GitHub Actions workflows were **not** run locally; they are unverified here.

## Not delivered / caveats
- Silent transport video: Playwright's ffmpeg is not installed here; no video was produced. Screenshots 01–18 are real renders.
- Command counts grew (see PERFORMANCE): worst tab 1475 vs the 1536 guard — headroom is thin. Poly (316) and text unchanged/low.
- Not claimed: pixel equivalence between backends, production readiness, physical/native (VSTGUI) validation, listening validation.
- Two existing unit tests were updated for the intentional change of reel direction (now −v/r) using shortest-angle comparison; no tolerances were relaxed.
