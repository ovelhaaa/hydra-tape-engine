# M3.2 — Native VST3 GUI Editor Validation

## 1. Real Native OS Editor Hosting (`PluginEditorHost`)

`NativeEditorSession` attaches the compiled plugin's real `Steinberg::IPlugView` (`createView(ViewType::kEditor)`) to a real OS window without substituting any preview host:

- **Windows x64 (`_WIN32`):** Initializes COM (`COINIT_APARTMENTTHREADED`), registers a Win32 window class, sizes the frame via `AdjustWindowRectEx` for exact client geometry (`1200x760` at 100%), attaches via `kPlatformTypeHWND`, pumps Win32 messages, sends targeted `WM_LBUTTONDOWN` / `WM_MOUSEMOVE` / `WM_LBUTTONUP` / `WM_LBUTTONDBLCLK` / `WM_MOUSEWHEEL` / `WM_KEYDOWN` / `WM_CHAR` messages directly to the embedded VSTGUI child `HWND` (never global `SendInput`), and captures client-area RGBA via `PrintWindow(..., PW_CLIENTONLY | PW_RENDERFULLCONTENT)` with `BitBlt` fallback.
- **Linux x64 (`__linux__` / `Xvfb`):** Opens a real X11 `Display*`, maps an X11 parent window, provides a complete `Steinberg::IPlugFrame` + **`Steinberg::Linux::IRunLoop`** implementation (`poll()` FD watcher + monotonic `steady_clock` timer wheel required by `HydraVst3Editor::open()`), attaches via `kPlatformTypeX11EmbedWindowID`, sends targeted X11 `ButtonPress`/`MotionNotify`/`ButtonRelease`/`KeyPress`/`KeyRelease` events directly to the embedded child window discovered via `XQueryTree`, and captures client-area RGBA via `XGetImage` with dynamic red/green/blue bitmask extraction.
- **Honest Headless Handling:** If `XOpenDisplay(nullptr)` fails, `GuiTestRunner` emits `TestStatus::Blocked` rather than faking a pass.

## 2. Deterministic Screenshot Suite (19 Scenarios)

| # | Filename | State / Scenario |
| :--- | :--- | :--- |
| 01 | `01_default_editor.png` | Default Editor (Echo Tab, 100% 1200x760) |
| 02 | `02_tape_tab.png` | Tape Character Tab |
| 03 | `03_reverse_tab.png` | Reverse Character Tab (Reverse enabled) |
| 04 | `04_warp_tab.png` | Warp Character Tab (Warp enabled) |
| 05 | `05_spring_tab.png` | Spring Reverb Tab (Spring enabled) |
| 06 | `06_bypass_enabled.png` | Global Bypass Enabled |
| 07 | `07_echo_disabled.png` | Echo Relay Disabled |
| 08 | `08_all_heads_enabled.png` | All Three Heads Enabled (H1+H2+H3) |
| 09 | `09_preset_browser.png` | Compact Preset Browser Overlay |
| 10 | `10_settings_menu.png` | Settings & UI Scaling Overlay |
| 11 | `11_ab_slot_b.png` | A/B Comparison Slot B Active |
| 12 | `12_mix_lock.png` | Mix Lock Engaged |
| 13 | `13_tempo_lock.png` | Tempo Lock Engaged |
| 14 | `14_numeric_entry.png` | Inline Numeric Entry Active (`375`) |
| 15 | `15_editor_reopened.png` | Editor Reopened State Restore |
| 16 | `16_scale_75.png` | UI Scale 75% (`900x570`) |
| 17 | `17_scale_100.png` | UI Scale 100% (`1200x760`) |
| 18 | `18_scale_125.png` | UI Scale 125% (`1500x950`) |
| 19 | `19_scale_150.png` | UI Scale 150% (`1800x1140`) |

Profile A (`quick`) captures a representative 8-scenario subset; Profiles B (`extended`) and C (`soak`) capture all 19 scenarios. Every screenshot is checked by `analyzeScreenshotImage()` for non-blankness (`>= 16` quantized colors, `< 95%` pure black/white), Warehouse brushed-aluminum/charcoal/orange palette presence, non-flat luminance contrast across all 4 faceplate regions (`header`, `transport`, `knobs`, `character`), and pixel delta relative to default.

## 3. Interactive Round-Trip & Lifecycle Stress

- **Simulated User Input (`gui.user_interaction_roundtrip`):** Exercises vertical knob drag (`knob_mix`), Shift fine drag (`knob_feedback`), mouse wheel (`knob_time`), double-click reset (`knob_mix`), toggle clicks (`freeze`, `ping_pong`, `head_2`, `echo_engage`), A/B slot toggle + copy, Undo/Redo, and inline numeric entry + `Escape` cancel. Audits `TestBenchComponentHandler` for balanced `beginEdit`/`performEdit`/`endEdit` (`openGestureCount == 0`) and delivers queued edits through `IAudioProcessor::process()`.
- **Lifecycle Stress (`gui.lifecycle_stress`):** Runs `10` (quick) / `100` (extended) / `500` (soak) repeated editor open/close cycles while audio continues, tests **host-rejected `IPlugFrame::resizeView()`** (regression check for the M3.2 `applyScalePercent()` fix), and opens `2` (quick) / `4` (extended/soak) simultaneous multi-instance editor windows closed in non-LIFO order.
- **Visual Regression Bridge:** `scripts/run_test_bench_visual_parity.py` reuses the exact PNG decoder, metrics (MAE, RMSE, `%>10`, `%>25`, `maxDelta`), diff renderers, and strict thresholds from `scripts/compare_web_native_visual_parity.py`.

## 4. Execution Status Boundary

- **Verified Locally:** `PngWriter` valid PNG emission, blank-frame rejection, Warehouse palette & 4-region visibility detection, diff percentage calculation (`TestBenchCoreSelfTest`), and `run_test_bench_visual_parity.py` syntax check.
- **Automated in CI (`.github/workflows/warehouse-plugin-test-bench.yml`):** Full real X11/Xvfb (Linux) and Win32 (Windows) GUI attachment, screenshot capture, simulated input, lifecycle stress, and cross-platform visual diffing. *(Pending CI run; Xvfb/X11 and Win32 are unavailable in the local container.)*
