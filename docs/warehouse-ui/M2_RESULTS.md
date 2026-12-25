# M2 — Native VSTGUI Rendering Foundation: Verification Results

Base commit: `753a3212bf97a8dc26185849a5472ea3950ee232` (M1.2.1 — Final Industrial Polish & Mechanical Refinement).

## 1. Deliverables Summary

- **GeaStack Native UI Generator** (`scripts/generate_hydra_native_ui.mjs`): Compiles canonical `ui/hydra/editor/hydra_geastack_entry.ts` with `@geastack/compiler@1.0.101` (STRICT mode, no `--dynamic-fallback`), verifies all 42 exports, and emits `hydra_ui_generated_binding.hpp` isolating all generated symbol names (including zero-copy direct `TypedArray` storage discovery).
- **Generic Warehouse Render Command Layer** (`ui/native/common/WarehouseRenderCommands.h`, `WarehouseRenderCommandReader.{h,cpp}`): Product-agnostic 13-opcode SoA view and strict bounds/finite-value validator/decoder.
- **Stable Native HYDRA Editor Adapter** (`ui/native/common/HydraNativeEditor.{h,cpp}`): Handwritten RAII C++20 wrapper isolating generated GeaStack code inside one translation unit, supporting up to 16 independent concurrent instances, safe slot-exhaustion rejection, pointer/wheel/animation/parameter forwarding, event draining, and zero-copy `WarehouseRenderCommandView` with accessor-copy fallback.
- **Generic Warehouse VSTGUI Renderer & Font Cache** (`ui/native/vstgui/WarehouseVstguiRenderer.{h,cpp}`, `WarehouseFontCache.{h,cpp}`): Pure-vector VSTGUI 4.15.1 `CDrawContext` implementation of all 13 opcodes with Canvas 2D parity (quadratic-corner rounded rects via exact cubic Béziers, clockwise radian arcs including 0-crossing & full-circle, exact alphabetic text baseline via `drawString(CPoint)`, straight-alpha `0xRRGGBBAA` compositing, round caps/joins, offline OFL Barlow + IBM Plex Mono font bundling & fallback chain).
- **HYDRA Native View & Standalone Hosts** (`ui/native/vstgui/HydraNativeView.{h,cpp}`, `ui/native/preview/`):
  - `HydraNativePreview`: Standalone DAW-independent desktop preview window (`VSTGUI::Standalone`) with proportional `1200×760` resize constraints, pointer/hover/drag/Shift-fine/double-click/wheel/leave/cancel/focus-loss handling, and live `CVSTGUITimer` mechanical tape animation.
  - `HydraNativeHeadless`: Offscreen native VSTGUI renderer (`VSTGUI::COffscreenContext`) requiring no X11 display, exporting real PNG renders and JSON timing reports.
- **Native Test Suite** (`ui/native/tests/`): `NativeEditorLifecycleTest`, `NativeRendererCommandTest`, `NativeRenderingSmokeTest`, and `NativeVisualParityTest`.
- **CI Integration** (`.github/workflows/warehouse-ui.yml`): Added `native_vstgui_foundation` Linux job building VSTGUI 4.15.1, running all 4 CTest suites, exporting headless PNG renders, and smoke-testing live `HydraNativePreview` under `xvfb-run`.

---

## 2. Measured Native VSTGUI Verification (Executed Locally on Linux x86_64)

Pinned dependency: `steinbergmedia/vstgui` tag `vstgui4_15_1` (`5db272256172557818b6158cf0bb2c4410bddb25`, BSD 3-Clause).

| Check | Result | Key Measured Metrics |
|---|---|---|
| `NativeEditorLifecycleTest` | **PASS (48/48)** | `1398` cmds, `zeroCopy=true`, `renderFrame+DirectView = 39.03 µs`, `accessorCopyOnly = 203.64 µs`; 16-slot pool + 17th safe fail + slot reuse; isolated multi-instance state; coarse/Shift-fine/double-click/wheel/cancel gesture events verified |
| `NativeRendererCommandTest` | **PASS (21/21)** | All 13 opcodes validated; 12 hostile/malformed commands safely rejected (`0` crashes); bundled offline `Barlow` & `IBM Plex Mono` resolved; fallback past nonexistent font to `DejaVu Sans` verified |
| `NativeRenderingSmokeTest` | **PASS (32/32)** | All-13-opcodes fixture verified (alpha blend, 0-crossing & full-circle arcs, knob sweep, progress bar, polyline, polygon, text); real HYDRA 5 tabs `0` invalid cmds; material colors verified; animation diff `13,803` px inside transport bay / `0` px outside; `avgFullFrame = 17.18 ms` (~58.2 FPS software Cairo offscreen) |
| `NativeVisualParityTest` | **PASS (22/22)** | Real TIME knob arc grows monotonically 0%→100% with clear bottom dead zone; alphabetic baseline & L/C/R alignment within `≤ 1 px`; offline WAREHOUSE vector logo (`171` red doorway-O px, `1918` black glyph px); 1× vs downsampled 2× HiDPI MAE = `1.511 / 255` |
| `HydraNativeHeadless` | **PASS (11 PNGs)** | Rendered `01_default_1x`..`11_preset1_reels_t1750` (including `2400×1520` 2× HiDPI), `0` invalid commands, `36` cached fonts (`853` hits / `36` misses), visually inspected |
| `HydraNativePreview` (under `xvfb-run`) | **PASS (exit 0)** | Real standalone GTK/X11 VSTGUI desktop window opened, ran live mechanical animation timer, closed cleanly via `HYDRA_PREVIEW_AUTO_CLOSE_MS=1200` |

---

## 3. Existing Baseline Preservation Verification

All existing HYDRA DSP, Web, Warehouse UI, and GeaStack proof workflows remain independent of VSTGUI and pass without modification:

| Check | Result |
|---|---|
| Root CMake Native DSP (`cmake -S . -B build-native && ctest`) | **PASS (20/20 tests)** — zero VSTGUI dependency |
| `npm run lint` & `tsc -p tsconfig.geastack-hydra.json --noEmit` | **PASS** |
| `npm run test:warehouse-ui` | **PASS (34/34)** |
| `npm run test:web` | **PASS (33 pass, 0 fail, 7 skipped — Emscripten not installed locally)** |
| `npm run test:audio-params` | **PASS (38/38)** |
| `npm run geastack:proof` | **PASS (17 states, 23,957 commands, all 5 parity categories PASS)** |

---

## 4. Scope & Caveats

- **Not in M2 (by design)**: Full VST3 audio processor/controller bundle (scheduled for subsequent milestone).
- **Local OS coverage**: Compiled, executed, and visually verified on Linux x86_64 (GCC 13.3, Cairo/Pango/X11/GTK3 via Xvfb & headless offscreen). Windows (Win32/Direct2D) and macOS (Cocoa/CoreGraphics) code paths follow VSTGUI 4.15.1 cross-platform APIs (`AddFontResourceExW` / `CTFontManagerRegisterFontsForURL`, `CDrawContext::drawString(CPoint)`, `VSTGUI::Standalone`) and remain to be verified on native Windows/macOS runners.
- **GtkApplication accelerator warnings on Linux**: VSTGUI 4.15.1 `gdkapplication.cpp` emits harmless `Gtk-CRITICAL`/`Gtk-WARNING` messages on stderr for default menu accelerators under headless `xvfb-run`; window creation, rendering, animation, and clean teardown are unaffected.
