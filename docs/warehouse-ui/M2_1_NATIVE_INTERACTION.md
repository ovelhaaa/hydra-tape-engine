# HYDRA M2.1 — Native VSTGUI Interaction, HiDPI & Multi-Instance Verification

## 1. Interaction Defects Fixed in M2.1

1. **Double-Click Deduplication (`ui/native/vstgui/HydraNativeView.cpp`)**:
   - In VSTGUI 4.15.1, a double-click arrives as `MouseDownEvent` with `event.clickCount == 2`. Previously, forwarding that directly as a normal `pointerDown` could cause a follow-up drag to be misclassified or duplicated.
   - `HydraNativeView::onMouseDownEvent` now explicitly checks `event.clickCount == 2`, invokes `editor_.doubleClick(lx, ly)`, marks `isDragging_ = false`, and returns immediately without starting a drag gesture.
2. **Idle Animation Timer Suspension (`HydraNativeView.cpp`, `HydraNativeEditor.cpp`)**:
   - Added `HydraNativeEditor::setAnimationPaused(bool)` / `isAnimationPaused()` syncing with GeaStack `HydraEditor::state->animationPaused` and short-circuiting `tick()` when paused.
   - Added `HydraNativeView::setWindowVisible(bool)` and `syncAnimationTimerState()`, automatically stopping the `CVSTGUITimer` when the window is hidden, paused, or bypassed, and restarting it on show/unpause/unbypass.
3. **Focus-Loss & Cancel Safety (`NativePreviewHost.cpp`, `HydraNativeView.cpp`)**:
   - `onDeactivated`, `onHide`, `onClosed`, and `onMouseCancelEvent` cleanly invoke `handleWindowFocusLost()`, releasing any active knob drag (`pointerUp()` + `pointerLeave()`) so stuck drags cannot persist across window switches.
4. **Mouse Wheel Polarity**:
   - VSTGUI's positive `deltaY` (wheel up) is inverted (`-event.deltaY`) before calling `editor_.wheel(...)` so upward scrolling increases parameter values identically to the browser host.

## 2. Automated Native Interaction Test Suite (`NativeViewInteractionTest.cpp`)

`ui/native/tests/NativeViewInteractionTest.cpp` instantiates `HydraNativeView` directly (exercising the real VSTGUI event bridge, coordinate mapper, renderer, and GeaStack editor) and verifies:

- **Knob Pointer Drag & Shift Fine Control:** Vertical drag changes parameter value; `Shift` modifier scales sensitivity smoothly; release ends drag cleanly.
- **Double-Click Reset Deduplication:** Sending `clickCount == 2` resets a modified knob to its catalog default without leaving `isDragging_` latched, and an immediately subsequent drag modifies the knob cleanly.
- **Mouse Wheel Adjustment:** Upward wheel (`deltaY > 0`) increases parameter value; downward wheel (`deltaY < 0`) decreases it; `Shift` applies fine stepping.
- **Mouse Cancel & Window Focus Loss:** Mid-drag `onMouseCancelEvent` and `handleWindowFocusLost()` release drag capture cleanly.
- **Mid-Drag Resize:** Resizing the view mid-drag updates transform mapping cleanly without NaN coordinates or invalid render commands.
- **All 5 Character Tabs (`MOD`, `TAPE`, `REV`, `WARP`, `SPRING`):** Click coordinates switch tabs cleanly and emit valid zero-overflow command streams.
- **Playback Heads, Echo Engage, Global Bypass & Factory Presets:** Direct click hit-testing toggles heads (`H1`/`H2`/`H3`), steps presets (`<` / `>`), toggles `ECHO` and `BYPASS`, and fires parameter/bypass host callbacks.
- **Idle Timer Suspension:** Verifies `tick()` produces zero dirty frames when paused/hidden and resumes cleanly on unpause/show.
- **HiDPI Scaling (`75%`, `100%`, `125%`, `150%`, `200%`) & Non-16:10 Letterboxing:** Verifies proportional aspect-preserving coordinate mapping (`viewToLogical`) and valid offscreen rendering across wide and tall window aspect ratios.
- **Multi-Instance `HydraNativeView` Rendering:** Creates two independent `HydraNativeView` instances with different active tabs and parameters and verifies zero cross-instance state leakage.

## 3. Multi-Instance Editor Stress (`NativeEditorLifecycleTest.cpp`)

Expanded `NativeEditorLifecycleTest.cpp` tests:
- Single instance initialization, parameter round-trip, zero-copy `RenderCommandView` equivalence against legacy accessor copy.
- **4 concurrent instances** in distinct states (different tabs, bypass, presets, animation paused/running) with **out-of-order destruction** (`#1`, `#3`, `#0`, `#2`) verifying surviving instances remain valid and deterministic.
- **16 concurrent instances** stress-tested for memory safety and clean teardown.

## 4. Verification Status
- `NativeEditorLifecycleTest` (`g++ -std=c++20 -O2` and `g++ -O1 -fsanitize=undefined`): **PASS (Local, 58/58 checks on both builds)**.
- `NativeViewInteractionTest` (Linux Release, Linux Clang ASan+UBSan, Windows `clang-cl` Release): **IMPLEMENTED / UNVERIFIED** (requires VSTGUI 4.15.1 build in CI).
