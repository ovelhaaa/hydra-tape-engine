# M3.2 — Defects Found & Fixed

## Defect #1 (Confirmed & Fixed): `HydraVst3Editor::applyScalePercent()` Ignored Rejected `IPlugFrame::resizeView()`

- **Severity:** Medium (Host-Integration / GUI Geometry Defect)
- **Location:** `plugins/vst3/source/HydraVst3Editor.cpp` (`applyScalePercent`, lines 348–374)
- **Root Cause:** When a user selected a new UI scale (`75%..150%`) from the Settings overlay, `applyScalePercent()` called `plugFrame->resizeView(this, &targetRect)` and then **unconditionally** executed `setRect(targetRect)` and `frame->setSize(targetW, targetH)` even if the DAW host returned `!= Steinberg::kResultOk` (e.g., locked window geometry or constrained host container). This caused the `VSTGUI::CFrame` and reported `IPlugView` rect to diverge from the actual host parent window, producing clipped or overflowing controls.
- **Fix Applied:** Checked the `Steinberg::tresult` returned by `plugFrame->resizeView(this, &targetRect)`. When the host rejects the resize (`!= Steinberg::kResultOk`), `applyScalePercent()` now returns immediately without mutating `rect` or `CFrame` size.
- **Regression Verification Added:**
  1. Added `RejectingPlugFrame` test in `plugins/vst3/tests/HydraVst3HostLifecycleTest.cpp` verifying `IPlugView::getSize()` remains unchanged (`1200x760`) when `handleEditorPreferencesChanged()` requests `150%` under a rejecting host frame.
  2. Added real native host-rejected resize stress test (`session.setRejectHostResize(true)`) inside `tools/warehouse-plugin-test-bench/src/PluginEditorHost.cpp` (`gui.lifecycle_stress`).

## Non-Defect Verification Findings

- **176.4 kHz & 192 kHz Sample Rates:** Audited and verified locally against `HydraDspAdapter` + canonical `dsp/core` — both rates prepare cleanly, process all 16 block sizes (`1..4096`) with `0` NaN/Inf and `0` RT heap allocations.
- **PR #77 K-Way Automation Merge & PR #78 Atomic File/Mailbox Fixes:** Verified present and intact in the working tree; no regressions found.
- **Canonical DSP & ABI Guard:** Zero files modified in `dsp/core/*`, `include/hydra_dsp.h`, FUIDs, parameter IDs (`0..37`, `1000`, `1001`), defaults, or factory preset sounds.
