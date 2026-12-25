# HYDRA M2.1 — VST3 Plugin Integration Readiness Assessment

Milestone M2.1 intentionally does **not** implement the VST3 audio plugin yet. Instead, it finalizes and hardens the reusable native graphical layers so Milestone M3 (VST3 `AudioEffect` + `EditController`) can mount HYDRA's native UI with minimal glue code.

---

## 1. Ready Architecture Layers (Reusable Directly by VST3)

`ui/native/preview/CMakeLists.txt` cleanly separates 4 static C++20 libraries with zero standalone-host contamination:

| Library Target | Dependencies | Role in Future VST3 Plugin |
|---|---|---|
| `warehouse_render_common` | C++20 STL only | Portable `RenderCommandView` decoder & strict bounds validator (`opcodes 1..13`). Reusable across all Warehouse Plugins products (HYDRA, MORSE, future instruments). |
| `hydra_native_editor` | `warehouse_render_common`, GeaStack C++20 output | Owns GeaStack editor instance, parameter/bypass sync, pointer/wheel/double-click input, idle pause state, and zero-copy `RenderCommandView`. |
| `warehouse_vstgui_renderer` | `warehouse_render_common`, `vstgui` | Stateless `VSTGUI::CDrawContext` decoder + bundled OFL font cache (Fontconfig on Linux, DirectWrite `setResourceBasePath` + GDI on Windows). |
| `hydra_vstgui_view` | `hydra_native_editor`, `warehouse_vstgui_renderer` | Concrete `VSTGUI::CView` subclass (`HydraNativeView`) directly attachable to `VSTGUI::VST3Editor` or `Steinberg::Vst::VSTGUIEditor::open()`! |

Only `HydraNativePreview` (standalone desktop shell) depends on `vstgui_standalone`. The future VST3 target will link `hydra_vstgui_view` + `hydra_dsp_core` without touching `NativePreviewHost.cpp`.

---

## 2. Verified VST3-Critical Properties

- **Audio-Thread Safety:** `hydra_vstgui_view` and `hydra_native_editor` run exclusively on the UI message thread and never share locks or allocations with `dsp/core/` (`TapeCore`).
- **Multi-Instance Safety:** `NativeEditorLifecycleTest` verifies 1, 4, and 16 concurrent editor instances with mixed states and out-of-order destruction (`58/58` PASS under `-O2` and UBSan). `NativeViewInteractionTest` verifies concurrent `HydraNativeView` rendering.
- **HiDPI & Dynamic Resize:** `HydraNativeView` supports arbitrary plugin window resize (`75%..200%` + aspect-preserving letterboxing) and cleanly cancels drags on focus loss or host window hide.
- **Idle Power Efficiency:** Animation timers automatically suspend when the editor window is hidden, paused, or bypassed (`idleDirtyTicks == 0`).
- **Windows Toolchain Provenance:** `clang-cl` + Ninja + `/MT` static CRT + DirectWrite private fonts eliminate DAW DLL conflicts and VC++ Redistributable issues.

---

## 3. Remaining Work Deferred to Milestone M3 (VST3)

1. **Steinberg VST3 SDK Integration:** Wire `Steinberg::Vst::AudioEffect` (hosting canonical `hydra_dsp_core` C ABI v1.7) and `Steinberg::Vst::EditController` (hosting `HydraNativeView` inside `VSTGUIEditor`).
2. **DAW Automation Gesture Lifecycle:** Extend `HydraNativeEditor` callbacks to emit `beginEdit(paramId)` on knob/control press, `performEdit(paramId, normalizedValue)` during drag/wheel/click, and `endEdit(paramId)` on release/cancel/focus-loss (per `docs/warehouse-ui/VST3_PARAMETER_MAPPING_PROPOSAL.md`).
3. **Parameter Default Reconciliation:** Explicitly reconcile `delayActive` default between Web (`1` engaged) and C API (`0`) at the VST3 `EditController` boundary without changing canonical C ABI behavior.
4. **Preset & State Chunk Serialization:** Serialize canonical 38-parameter state into VST3 `IBStream` state chunks with forward-compatible version header (matching `presetSerialization.js` v2 semantics).
5. **macOS Universal2 (`arm64` + `x86_64`) & Code Signing:** Add CoreGraphics/CoreText bundled font registration (`CTFontManagerRegisterFontsForURL(..., kCTFontManagerScopeProcess)`), `.vst3` bundle packaging, and DAW validation (`vst3-validator`, REAPER, Ableton Live, Cubase, Logic/AU bridge if planned).
