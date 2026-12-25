# M2 — Native VSTGUI Rendering Foundation: Architecture, Dependencies & Parity

## 1. Architectural Boundaries

HYDRA keeps the TypeScript graphical editor as the single canonical source of UI layout, geometry, branding, mechanical tape animation, hit-testing, and interaction semantics. No faceplate drawing or control geometry is duplicated in C++.

| Layer | Location | Dependencies | Responsibilities |
|---|---|---|---|
| **A. Canonical Portable UI** | `ui/warehouse/`, `ui/hydra/` | Zero DOM / Zero VSTGUI | Layout (`1200×760`), theme tokens (`0xRRGGBBAA`), controls, vector branding, tape transport mechanics, hit testing, `RenderCommandBuffer` (opcodes `1..13`), `UiEventQueue`. |
| **B. GeaStack C++20 Output** | Build dir (`build-native-ui/generated-geastack-ui/`) | GeaStack `gea_runtime.h` | Generated strictly by `@geastack/compiler@1.0.101` without `--dynamic-fallback` via `scripts/generate_hydra_native_ui.mjs`. Never edited manually. |
| **C. Stable Native Editor Adapter** | `ui/native/common/HydraNativeEditor.{h,cpp}` | `warehouse_render_common`, generated C++20 (isolated in `.cpp` only) | RAII lifecycle (`initialize`/`shutdown`), multi-instance slot ownership (up to `16` concurrent instances), pointer/wheel/parameter/tick forwarding, event draining, zero-copy `WarehouseRenderCommandView` with automatic accessor-copy fallback. |
| **D. Generic Render Command Reader** | `ui/native/common/WarehouseRenderCommands.h`, `WarehouseRenderCommandReader.{h,cpp}` | C++20 standard library only | Product-agnostic SoA command view (`opcodes 1..13`), strict bounds & finite-number validation before dereferencing, safe malformed-stream rejection. |
| **E. Generic Warehouse VSTGUI Backend** | `ui/native/vstgui/WarehouseVstguiRenderer.{h,cpp}`, `WarehouseFontCache.{h,cpp}` | `warehouse_render_common`, `vstgui` | Product-agnostic pure-vector `CDrawContext` renderer implementing all 13 opcodes with Canvas 2D parity, offline bundled font registration, and `CFontDesc` caching. |
| **F. HYDRA VSTGUI View Binding** | `ui/native/vstgui/HydraNativeView.{h,cpp}` | `hydra_native_editor`, `warehouse_vstgui_renderer` | Maps VSTGUI mouse/wheel/hover/drag/double-click/Shift-fine/leave/cancel/focus-loss events to logical `1200×760` coordinates and drives `CVSTGUITimer` mechanical animation. |
| **G. Native Preview & Headless Hosts** | `ui/native/preview/` (`HydraNativePreview`, `HydraNativeHeadless`) | `hydra_vstgui_view`, `vstgui_standalone` (desktop preview only) | Standalone DAW-independent desktop window (`VSTGUI::Standalone`) and headless offscreen PNG renderer (`VSTGUI::COffscreenContext`). Future VST3 editor host will reuse layers C–F directly. |

---

## 2. Reuse from MORSE (`ovelhaaa/morse`) and Key Refinements

The MORSE repository (`plugin/gui/vstgui/MorseVstguiRenderer.*`, `MorseVstguiView.*`, `MorseVstguiEditor.*`, `experiments/geastack-ui/native/morse_ui_bridge.*`, `docs/M2_7_VSTGUI_INTEGRATION.md`, `docs/M3_GEAPANEL.md`) was audited and used as an architectural reference. MORSE-specific assumptions were removed and replaced with reusable Warehouse Plugins infrastructure:

- **Reused patterns**: GeaStack top-level symbol isolation macros (`__gea_top_level`, `drainMicrotasks`, Windows weak-symbol guards), UI-only runtime mutex serialization with `GEA_RUNTIME_COMPACT_ALLOCATION=1`, VSTGUI4 modern mouse event API (`onMouseDownEvent`..`onMouseWheelEvent`), `CVSTGUITimer` lifecycle, and the Linux Cairo/XCB `cairo_device_finish` teardown guard for upstream VSTGUI4 `x11platform.cpp`.
- **Refinements over MORSE for HYDRA / Canvas 2D parity**:
  1. **Exact alphabetic text baseline**: Uses `CDrawContext::drawString(str, CPoint(x, baselineY), true)` + `getStringWidth()` instead of MORSE's `CRect` + `boxH * 0.78` heuristic, matching HTML5 Canvas `textBaseline = 'alphabetic'` across Cairo/Pango, DirectWrite, and CoreText.
  2. **Sans + Mono font roles & bundled OFL fonts**: Supports both `Barlow` (UI sans, weights 500/700) and `IBM Plex Mono` (tabular readouts, weights 500/700) with `0.5 px` quantized scale caching.
  3. **Exact Canvas 2D quadratic rounded corners**: Converts `quadraticCurveTo` corners exactly to cubic Béziers (`C1 = P0 + 2/3*(Q - P0)`, `C2 = P2 + 2/3*(Q - P2)`) via `CGraphicsPath::addBezierCurve` with radius clamped to `min(w, h)/2`.
  4. **Exact sub-pixel rect geometry**: Routes `Clear`, `FillRect`, and `StrokeRect` through `CGraphicsPath::addRect` under `kAntiAliasing | kNonIntegralMode` to avoid VSTGUI Cairo `drawRect`'s legacy `+0.5 px` fill shift and `-1.0 px` stroke inset.
  5. **Fine hairline strokes**: Clamps scaled stroke widths to `>= 0.25 px` instead of MORSE's `1.0 px` floor so HYDRA's `0.7–0.9 px` bevels and lathe rings render faithfully.
  6. **Full-circle arc safety**: Emits `addEllipse` when `endRad - startRad >= 2π - 1e-6` to prevent `360° -> 0°` collapse across backends.
  7. **Zero-copy bounded command view**: Resolves GeaStack's pre-allocated `gea::TypedArray<T>` backing pointers directly into `WarehouseRenderCommandView` (avoiding per-frame buffer copies), while retaining a verified accessor-copy fallback.

---

## 3. Reproducible VSTGUI Dependency

- **Upstream repository**: `https://github.com/steinbergmedia/vstgui`
- **Pinned tag**: `vstgui4_15_1`
- **Verified commit SHA**: `5db272256172557818b6158cf0bb2c4410bddb25` (exact same VSTGUI 4.15.1 commit shipped as the `vstgui4` submodule of Steinberg `vst3sdk` `v3.8.1_build_84` used by MORSE)
- **License**: BSD 3-Clause License (`LICENSE` in upstream VSTGUI)
- **CMake integration (`ui/native/preview/CMakeLists.txt`)**:
  - Defaults to `FetchContent` pinned to `HYDRA_VSTGUI_TAG=vstgui4_15_1` (`GIT_SHALLOW TRUE`).
  - Supports pre-checked-out local trees (including a future `vst3sdk/vstgui4` checkout) via `-DHYDRA_VSTGUI_DIR=/path/to/vstgui`.
  - Completely isolated from root `CMakeLists.txt`: DSP tests, WASM builds, ESP32-S3 PlatformIO firmware, Web host builds, and the existing headless `geastack:proof` never require VSTGUI.
- **Required Linux system packages (Ubuntu 24.04)**:
  `cmake ninja-build pkg-config libx11-dev libxext-dev libxcb1-dev libxcb-util-dev libxcb-cursor-dev libxcb-keysyms1-dev libxcb-xkb-dev libxkbcommon-dev libxkbcommon-x11-dev libcairo2-dev libpango1.0-dev libfontconfig1-dev libfreetype6-dev libglib2.0-dev libexpat1-dev libwayland-dev wayland-protocols libgtkmm-3.0-dev libatkmm-1.6-dev libsqlite3-dev` (+ `xvfb` for headless CI window verification).
- **Windows / macOS**: Uses VSTGUI's built-in Win32/Direct2D/DirectWrite and Cocoa/CoreGraphics/CoreText backends (`vstgui_standalone` + `vstgui`), requiring no external GUI toolkit.

---

## 4. Typography & Offline Bundled Fonts

In `ui/backends/canvas/Canvas2DRenderer.ts`, the canonical font stacks are `"Barlow"` (UI sans, weights 500/700) and `"IBM Plex Mono"` (tabular readouts, weights 500/700). Note that `host/web/index.html` only `@import`s Google Fonts `Inter`/`JetBrains Mono` online, so offline browsers fall back to system sans/mono fonts.

For deterministic, zero-network cross-platform native rendering, HYDRA bundles the 4 static TrueType fonts under `ui/native/resources/fonts/` (staged to `<exeDir>/Resources/Fonts/` at build time):

| File | Source Repo & Pinned Commit | License | SHA-256 |
|---|---|---|---|
| `Barlow-Medium.ttf` | `jpt/barlow` (`dc2940e2e04ef4ec96c07e23e0f02aefbddd343b`) | SIL OFL 1.1 (`OFL-Barlow.txt`) | `2f51d2a9de6641d33bc2a7c3e7081c37388587377430cc99c89d0d514c52f687` |
| `Barlow-Bold.ttf` | `jpt/barlow` (`dc2940e2e04ef4ec96c07e23e0f02aefbddd343b`) | SIL OFL 1.1 (`OFL-Barlow.txt`) | `aeb8c7772bacd65d1a89021f8874762e7747286c85ce23b396ff0c11a89525d3` |
| `IBMPlexMono-Medium.ttf` | `IBM/plex` (`73100777cf169aeaf7a71a2648dbc936d1defbaf`) | SIL OFL 1.1 (`OFL-IBMPlex.txt`) | `98fbd727aae340b236955879dabed4d991aac9e8e90b3b2a67ce4a59221cc97c` |
| `IBMPlexMono-Bold.ttf` | `IBM/plex` (`73100777cf169aeaf7a71a2648dbc936d1defbaf`) | SIL OFL 1.1 (`OFL-IBMPlex.txt`) | `74e5eedcfa4596497d34e19023cabdabd3a8c852b903007a5654a59591a72ffb` |

- **Fallback chain**: Sans (`Barlow -> Space Grotesk -> Helvetica Neue -> Liberation Sans -> DejaVu Sans -> Segoe UI -> Arial -> Sans`), Mono (`IBM Plex Mono -> JetBrains Mono -> Liberation Mono -> DejaVu Sans Mono -> Consolas -> Menlo -> Monospace`).
- **Expected cross-backend differences vs Canvas 2D**: Pango/FreeType/Cairo hinting and sub-pixel glyph AA differ slightly from Chromium Skia/DirectWrite/CoreGraphics; metric parity is close when both resolve Barlow/IBM Plex Mono, and alphabetic baselines align within `<= 1 px`.

---

## 5. Fixed-Slot Limits & Zero-Copy Cost

- `ui/hydra/editor/hydra_geastack_entry.ts` defines `HYDRA_MAX_UI_SLOTS = 16`. `HydraNativeEditor` allocates one independent slot per instance; attempting a 17th concurrent instance fails cleanly (`initialize()` returns `false`) without crashing, and shutting down any instance immediately frees its slot for reuse.
- **Measured command extraction cost (Release build, Linux x86_64)**:
  - `HydraNativeEditor::renderFrame()` + zero-copy `WarehouseRenderCommandView`: **~39 µs** (`1398` commands, `0` bytes copied).
  - Accessor-copy fallback (`copyCommandsViaAccessors`) alone: **~204 µs** (~5.2× slower than the entire `renderFrame()` + zero-copy view).

---

## 6. Build & Execution Commands

```bash
# 1. Install JS build-time tooling (GeaStack compiler)
npm ci

# 2. Configure & build native VSTGUI renderer, preview app, headless renderer & tests
#    (omit -DHYDRA_VSTGUI_DIR to fetch pinned vstgui4_15_1 automatically via FetchContent)
cmake -S ui/native/preview -B build-native-ui -G Ninja \
  -DCMAKE_BUILD_TYPE=Release \
  -DHYDRA_VSTGUI_DIR=/path/to/vstgui-4.15.1
cmake --build build-native-ui -j

# 3. Run all 4 native CTest suites
ctest --test-dir build-native-ui --output-on-failure --verbose

# 4. Run headless/offscreen PNG renderer (no X11 display required)
./build-native-ui/bin/HydraNativeHeadless --out-dir artifacts/m2-native-vstgui

# 5. Launch standalone desktop preview window
./build-native-ui/bin/HydraNativePreview/HydraNativePreview

# 6. Automated Xvfb desktop preview smoke check
HYDRA_PREVIEW_AUTO_CLOSE_MS=1200 xvfb-run -a -s "-screen 0 1920x1080x24" \
  ./build-native-ui/bin/HydraNativePreview/HydraNativePreview
```
