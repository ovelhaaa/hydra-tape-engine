/**
 * HYDRA Native Editor Lifecycle, Multi-Instance, Interaction & Zero-Copy Parity Test
 */

#include "../common/HydraNativeEditor.h"
#include "../common/WarehouseRenderCommandReader.h"

#include <chrono>
#include <cmath>
#include <cstdio>
#include <memory>
#include <string>
#include <vector>

using namespace hydra::native_ui;
using namespace warehouse::ui;

namespace {

int gPass = 0;
int gFail = 0;

void check(bool cond, const char* label) {
  if (cond) {
    ++gPass;
  } else {
    ++gFail;
    std::fprintf(stderr, "[FAIL] %s\n", label);
  }
}

// Authoritative logical coordinates from ui/hydra/editor/HydraLayout.ts
constexpr double kTimeKnobX = 36.0 + (624.0 / 5.0) * 0.5;
constexpr double kTimeKnobY = 368.0 + 114.0;
constexpr double kPresetNextX = 636.0 + 310.0 - 28.0 * 0.5;
constexpr double kPresetNextY = 26.0 + 38.0 * 0.5;
constexpr double kBypassBtnX = 1072.0 + 100.0 * 0.5;
constexpr double kBypassBtnY = 26.0 + 38.0 * 0.5;
constexpr double kTabBarY = 368.0 + 40.0 + 16.0;

bool viewsBitEqual(
    const WarehouseRenderCommandView& a,
    const WarehouseRenderCommandView& b) {
  if (a.commandCount != b.commandCount || a.textArenaUsed != b.textArenaUsed ||
      a.polyUsed != b.polyUsed || a.overflowCount != b.overflowCount ||
      a.textOverflowCount != b.textOverflowCount || a.polyOverflowCount != b.polyOverflowCount) {
    return false;
  }
  for (int32_t i = 0; i < a.commandCount; ++i) {
    if (a.opcodes[i] != b.opcodes[i] || a.x[i] != b.x[i] || a.y[i] != b.y[i] ||
        a.w[i] != b.w[i] || a.h[i] != b.h[i] || a.p0[i] != b.p0[i] || a.p1[i] != b.p1[i] ||
        a.p2[i] != b.p2[i] || a.color[i] != b.color[i] || a.color2[i] != b.color2[i] ||
        a.textOffset[i] != b.textOffset[i] || a.textLength[i] != b.textLength[i]) {
      return false;
    }
  }
  for (int32_t i = 0; i < a.textArenaUsed; ++i) {
    if (a.textArena[i] != b.textArena[i]) return false;
  }
  for (int32_t i = 0; i < a.polyUsed; ++i) {
    if (a.polyX[i] != b.polyX[i] || a.polyY[i] != b.polyY[i]) return false;
  }
  return true;
}

} // namespace

int main() {
  // 1. Explicit initialize / idempotent initialize / shutdown / re-initialize
  {
    HydraNativeEditor ed;
    check(!ed.isInitialized(), "uninitialized editor reports false");
    check(ed.commands().isEmpty(), "uninitialized editor has empty command view");
    check(ed.initialize(), "editor initialize succeeds");
    check(ed.isInitialized(), "editor reports initialized");
    const int32_t firstSlot = ed.slotIndex();
    check(firstSlot >= 0 && firstSlot < HydraNativeEditor::kMaxSlots, "slot index in valid range");
    check(ed.initialize(), "idempotent initialize succeeds");
    check(ed.slotIndex() == firstSlot, "idempotent initialize preserves slot");
    check(ed.commands().commandCount > 200, "initial command view populated");
    check(ed.usesZeroCopyCommandView(), "zero-copy direct GeaStack command view active");

    ed.setViewport(1800.0, 1140.0);
    check(ed.viewportWidth() == 1800.0 && ed.viewportHeight() == 1140.0, "viewport setter stores size");

    ed.shutdown();
    check(!ed.isInitialized(), "shutdown clears initialized state");
    check(ed.commands().isEmpty(), "shutdown clears command view");
    ed.shutdown(); // idempotent shutdown must not crash
    check(ed.initialize(), "re-initialize after shutdown succeeds");
    ed.shutdown();
  }

  // 2. Move semantics transfer ownership cleanly without double-destroy
  {
    HydraNativeEditor a;
    check(a.initialize(), "move source initializes");
    const int32_t slotA = a.slotIndex();
    a.setParameter(12, 777.0);
    HydraNativeEditor b(std::move(a));
    check(!a.isInitialized(), "moved-from editor is empty");
    check(b.isInitialized() && b.slotIndex() == slotA, "moved-to editor retains slot");
    check(std::fabs(b.getParameter(12) - 777.0) < 1e-4, "moved-to editor retains parameter state");
  }

  // 3. Independent multi-instance state (no accidental global singleton)
  {
    HydraNativeEditor ed1;
    HydraNativeEditor ed2;
    check(ed1.initialize() && ed2.initialize(), "two concurrent editors initialize");
    check(ed1.slotIndex() != ed2.slotIndex(), "concurrent editors occupy distinct slots");

    ed1.setParameter(12, 910.0);
    ed2.setParameter(12, 240.0);
    ed1.setBypass(true);
    ed2.setBypass(false);
    // Switch ed2 to tab 2 (REVERSE)
    const double tab2X = 712.0 + (2.0 + 0.5) * (454.0 / 5.0);
    ed2.pointerDown(tab2X, kTabBarY, kPointerModNone, 100.0);
    ed2.pointerUp();

    check(std::fabs(ed1.getParameter(12) - 910.0) < 1e-4, "instance 1 delayTime isolated");
    check(std::fabs(ed2.getParameter(12) - 240.0) < 1e-4, "instance 2 delayTime isolated");
    check(ed1.isBypassed() && !ed2.isBypassed(), "bypass state isolated across instances");
    check(ed1.activeTab() == 0 && ed2.activeTab() == 2, "active tab isolated across instances");
  }

  // 4. Slot exhaustion safety (all 16 slots + 17th fails gracefully + reuse after free)
  {
    std::vector<std::unique_ptr<HydraNativeEditor>> pool;
    bool all16Ok = true;
    for (int i = 0; i < HydraNativeEditor::kMaxSlots; ++i) {
      auto ed = std::make_unique<HydraNativeEditor>();
      if (!ed->initialize()) all16Ok = false;
      pool.push_back(std::move(ed));
    }
    check(all16Ok, "all 16 concurrent editor slots allocate cleanly");

    HydraNativeEditor overflow;
    check(!overflow.initialize(), "17th concurrent editor fails cleanly without crashing");
    check(!overflow.isInitialized(), "failed 17th editor remains uninitialized");

    pool[5]->shutdown();
    check(overflow.initialize(), "slot freed by shutdown can be reused immediately");
    check(overflow.slotIndex() == 5, "reused slot matches freed slot index");
    overflow.shutdown();

    for (int i = 0; i < 4; ++i) {
      if (pool[i] && pool[i]->isInitialized()) {
        pool[i]->setParameter(12, 200.0 + i * 250.0);
        pool[i]->setViewport(900.0 + i * 300.0, 570.0 + i * 190.0);
        pool[i]->setBypass(i % 2 == 1);
        pool[i]->setAnimationPaused(i >= 2);
        pool[i]->renderFrame();
      }
    }
    for (int i = 1; i < HydraNativeEditor::kMaxSlots; i += 2) {
      pool[i].reset();
    }
    check(std::fabs(pool[0]->getParameter(12) - 200.0) < 1e-3 && !pool[0]->isBypassed() &&
              !pool[0]->isAnimationPaused(),
          "instance 0 state intact after out-of-order destruction of neighbors");
    check(std::fabs(pool[2]->getParameter(12) - 700.0) < 1e-3 && !pool[2]->isBypassed() &&
              pool[2]->isAnimationPaused(),
          "instance 2 state intact after out-of-order destruction of neighbors");
    pool[0]->renderFrame();
    pool[2]->renderFrame();
    check(WarehouseRenderCommandReader::validateStream(pool[0]->commands()).isCompletelyValid() &&
              WarehouseRenderCommandReader::validateStream(pool[2]->commands()).isCompletelyValid(),
          "surviving instances produce 100% valid command streams after out-of-order teardown");
    pool.clear();
  }

  // 5. Interaction semantics: normal drag, Shift fine drag, double-click reset, wheel, cancel, bypass, preset
  {
    HydraNativeEditor ed;
    check(ed.initialize(), "interaction test editor initializes");
    ed.clearEvents();

    const double defaultTime = ed.getParameter(12);

    // Coarse drag upward by 40 px
    ed.pointerDown(kTimeKnobX, kTimeKnobY, kPointerModNone, 100.0);
    ed.pointerMove(kTimeKnobX, kTimeKnobY - 40.0, kPointerModNone);
    ed.pointerUp();
    const double afterCoarse = ed.getParameter(12);
    const double coarseDelta = afterCoarse - defaultTime;
    check(coarseDelta > 50.0, "upward knob drag increases delay time");

    // Bounded drainEvents preserves queue on null, zero, or undersized buffers
    const int32_t queuedCount = ed.pendingEventCount();
    check(queuedCount >= 3, "knob drag queues >= 3 events before drain");
    check(ed.drainEvents(nullptr, 16) == 0 && ed.pendingEventCount() == queuedCount,
          "bounded drainEvents(nullptr, N) returns 0 without clearing queue");
    WarehouseUiEvent smallBuf[2]{};
    check(ed.drainEvents(smallBuf, 0) == 0 && ed.pendingEventCount() == queuedCount,
          "bounded drainEvents(buf, 0) returns 0 without clearing queue");
    check(ed.drainEvents(smallBuf, 2) == 0 && ed.pendingEventCount() == queuedCount,
          "bounded drainEvents with undersized buffer returns 0 without clearing queue");
    WarehouseUiEvent fullBuf[16]{};
    const size_t drainedFixed = ed.drainEvents(fullBuf, 16);
    check(drainedFixed == static_cast<size_t>(queuedCount) && ed.pendingEventCount() == 0,
          "bounded drainEvents with sufficient buffer copies all events and clears queue");
    check(fullBuf[0].type == kUiEventBeginParamEdit && fullBuf[0].idA == 12,
          "bounded drag begins with BEGIN_PARAM_EDIT");
    check(fullBuf[drainedFixed - 1].type == kUiEventEndParamEdit && fullBuf[drainedFixed - 1].idA == 12,
          "bounded drag ends with END_PARAM_EDIT");

    // Vector drainEvents overload remains unaffected
    ed.pointerDown(kTimeKnobX, kTimeKnobY, kPointerModNone, 150.0);
    ed.pointerMove(kTimeKnobX, kTimeKnobY - 8.0, kPointerModNone);
    ed.pointerUp();
    std::vector<WarehouseUiEvent> events;
    ed.drainEvents(events);
    check(events.size() >= 3, "vector drainEvents copies begin + change + end events");
    check(events.front().type == kUiEventBeginParamEdit && events.front().idA == 12,
          "drag begins with BEGIN_PARAM_EDIT");
    check(events.back().type == kUiEventEndParamEdit && events.back().idA == 12,
          "drag ends with END_PARAM_EDIT");
    check(ed.pendingEventCount() == 0, "drainEvents clears event queue");

    // Double-click reset restores default
    ed.pointerDown(kTimeKnobX, kTimeKnobY, kPointerModDoubleClick, 200.0);
    ed.pointerUp();
    const double afterReset = ed.getParameter(12);
    check(std::fabs(afterReset - defaultTime) < 1e-3, "double-click resets knob to default");
    ed.clearEvents();

    // Shift-modified fine drag moves ~4x slower than coarse drag
    ed.pointerDown(kTimeKnobX, kTimeKnobY, kPointerModShift, 700.0);
    ed.pointerMove(kTimeKnobX, kTimeKnobY - 40.0, kPointerModShift);
    ed.pointerUp();
    const double fineDelta = ed.getParameter(12) - defaultTime;
    check(fineDelta > 0.0 && fineDelta < coarseDelta * 0.4,
          "Shift-modified fine drag produces substantially finer adjustment");
    ed.clearEvents();

    // Pointer cancel during active drag ends gesture cleanly
    ed.pointerDown(kTimeKnobX, kTimeKnobY, kPointerModNone, 1200.0);
    ed.pointerMove(kTimeKnobX, kTimeKnobY - 12.0, kPointerModNone);
    check(ed.pointerCancel(), "pointerCancel terminates active drag");
    ed.drainEvents(events);
    check(!events.empty() && events.back().type == kUiEventEndParamEdit,
          "pointerCancel emits balanced END_PARAM_EDIT");

    // Mouse wheel adjusts knob (negative deltaY = scroll up = increase)
    const double beforeWheel = ed.getParameter(12);
    check(ed.wheel(kTimeKnobX, kTimeKnobY, -1.0, kPointerModNone), "wheel over knob handled");
    check(ed.getParameter(12) > beforeWheel, "scroll-up wheel increases knob value");

    // Preset stepping & bypass toggle
    ed.pointerDown(kPresetNextX, kPresetNextY, kPointerModNone, 1500.0);
    ed.pointerUp();
    check(ed.presetIndex() == 1, "preset next button advances preset");
    ed.pointerDown(kBypassBtnX, kBypassBtnY, kPointerModNone, 1600.0);
    ed.pointerUp();
    check(ed.isBypassed(), "bypass button toggles bypass ON");
    ed.setBypass(false);
    check(!ed.isBypassed(), "setBypass(false) clears bypass");

    // Mechanical reel animation tick
    ed.tick(2000.0);
    check(ed.tick(2050.0), "animation tick advances reels when active");
  }

  // 6. Zero-copy direct view vs accessor-copy bit-exact parity + extraction benchmark
  {
    HydraNativeEditor ed;
    check(ed.initialize(), "parity/benchmark editor initializes");
    ed.renderFrame();

    const WarehouseRenderCommandView& directView = ed.commands();
    const auto validation = WarehouseRenderCommandReader::validateStream(directView);
    check(validation.isCompletelyValid(), "direct GeaStack command view passes full validation");

    auto copyBuf = std::make_unique<WarehouseOwnedCommandBuffer>();
    check(ed.copyCommandsViaAccessors(*copyBuf), "accessor copy succeeds");
    check(viewsBitEqual(directView, copyBuf->view()),
          "zero-copy direct command view matches accessor copy bit-for-bit");

    constexpr int kBenchIters = 200;
    const auto t0 = std::chrono::steady_clock::now();
    for (int i = 0; i < kBenchIters; ++i) {
      ed.renderFrame();
    }
    const auto t1 = std::chrono::steady_clock::now();
    for (int i = 0; i < kBenchIters; ++i) {
      ed.copyCommandsViaAccessors(*copyBuf);
    }
    const auto t2 = std::chrono::steady_clock::now();

    const double renderDirectUs =
        std::chrono::duration<double, std::micro>(t1 - t0).count() / kBenchIters;
    const double accessorCopyUs =
        std::chrono::duration<double, std::micro>(t2 - t1).count() / kBenchIters;

    std::printf(
        "[NativeEditorLifecycleTest] %d passed, %d failed | cmds=%d | zeroCopy=%s | "
        "renderFrame+DirectView=%.2f us | accessorCopyOnly=%.2f us\n",
        gPass,
        gFail,
        directView.commandCount,
        ed.usesZeroCopyCommandView() ? "true" : "false",
        renderDirectUs,
        accessorCopyUs);
  }

  // 7. M3.1 Compiled C++20 Native Workflow Proof (A/B, Undo/Redo, Locks, Numeric Entry, Browser, Scale)
  {
    HydraNativeEditor ed;
    check(ed.initialize(), "M3.1 native workflow editor initializes");
    ed.clearEvents();

    // Preferences sync
    ed.syncPreferences(true, true, 125, false);
    check(ed.isMixLocked() && ed.isTempoLocked(), "M3.1 syncPreferences activates Mix & Tempo Locks");
    check(ed.uiScalePercent() == 125, "M3.1 syncPreferences updates UI scale to 125%");

    // Set Mix & BPM, then recall Factory Preset 1 -> locked params must stay intact
    ed.setParameter(14, 84.0); // dryWet
    ed.setParameter(17, 138.0); // bpm
    ed.pointerDown(kPresetNextX, kPresetNextY, kPointerModNone, 100.0);
    ed.pointerUp();
    check(std::fabs(ed.getParameter(14) - 84.0) < 1e-4, "M3.1 native Mix Lock preserves dryWet on recall");
    check(std::fabs(ed.getParameter(17) - 138.0) < 1e-4, "M3.1 native Tempo Lock preserves bpm on recall");
    check(std::fabs(ed.getParameter(12) - 460.0) < 1e-4, "M3.1 unlocked delayTime recalls factory value");
    check(ed.canUndo(), "M3.1 preset recall pushes Undo entry");

    // Ctrl+Z triggers Undo in compiled C++20
    check(ed.keyDown('z', 'z', kKeyModCtrl), "M3.1 Ctrl+Z handled by native editor");
    check(std::fabs(ed.getParameter(12) - 500.0) < 1e-4, "M3.1 Ctrl+Z restores pre-recall delayTime");
    check(ed.canRedo(), "M3.1 Undo enables Redo");

    // Spacebar NOT consumed when not typing (never steals DAW transport)
    check(!ed.keyDown(' ', ' ', kKeyModNone), "M3.1 Spacebar passes through to DAW when not typing");

    // A/B slot switch via machined header button (AB_B rect: x=500..530, y=26..44)
    ed.pointerDown(515.0, 35.0, kPointerModNone, 300.0);
    ed.pointerUp();
    const auto abSnap = ed.captureAbState();
    check(abSnap.activeSlot == 1, "M3.1 clicking B switches native editor to Slot B");

    // Open Preset Browser (display at x=668..914, y=26..64) & validate zero overflow
    ed.setUserPresets({{"My Custom Tape", "User"}});
    ed.pointerDown(790.0, 45.0, kPointerModNone, 500.0);
    ed.pointerUp();
    ed.renderFrame();
    const auto browserValidation = WarehouseRenderCommandReader::validateStream(ed.commands());
    check(browserValidation.isCompletelyValid() && ed.commands().overflowCount == 0,
          "M3.1 Preset Browser renders valid zero-overflow command stream in compiled C++20");

    // Escape closes overlay cleanly
    check(ed.keyDown(kKeyEscape, 0, kKeyModNone), "M3.1 Escape closes Preset Browser");
    ed.renderFrame();
    check(WarehouseRenderCommandReader::validateStream(ed.commands()).isCompletelyValid(),
          "M3.1 post-Escape frame validates cleanly");
  }

  // 8. M3.3.2 Compiled C++20 Tape Mix Clarity & Contextual Help Proof
  {
    HydraNativeEditor ed;
    check(ed.initialize(), "M3.3.2 native tooltip editor initializes");
    ed.clearEvents();
    check(ed.isContextualHelpEnabled(), "M3.3.2 contextual help defaults to ON");

    // Verify "TAPE MIX" is rendered in the canonical C++20 command stream
    ed.renderFrame();
    {
      const auto& view = ed.commands();
      bool foundTapeMix = false;
      for (int32_t i = 0; i < view.commandCount; ++i) {
        if (view.textLength[i] == 8) {
          const int32_t off = view.textOffset[i];
          if (std::string(view.textArena + off, view.textArena + off + 8) == "TAPE MIX") {
            foundTapeMix = true;
            break;
          }
        }
      }
      check(foundTapeMix, "M3.3.2 native C++20 command stream renders TAPE MIX label");
    }

    // Pause reel animation and confirm tooltip hover STILL arms and reveals on monotonic tick
    ed.setAnimationPaused(true);
    const double tapeMixX = 36.0 + (624.0 / 5.0) * 2.5;
    const double tapeMixY = 368.0 + 114.0;
    ed.pointerMove(tapeMixX, tapeMixY, kPointerModNone);
    check(ed.isTooltipPending() && !ed.isTooltipVisible(),
          "M3.3.2 pointerMove over TAPE MIX arms pending tooltip");
    ed.tick(1000.0);
    ed.tick(1599.0);
    check(!ed.isTooltipVisible(), "M3.3.2 tooltip stays hidden before 600 ms");
    check(ed.tick(1600.0), "M3.3.2 tick returns true on exact 600 ms reveal even when animationPaused");
    check(ed.isTooltipVisible() && !ed.isTooltipPending(),
          "M3.3.2 tooltip becomes visible at 600 ms");
    check(ed.pendingEventCount() == 0,
          "M3.3.2 tooltip hover and reveal emit zero host/automation events");

    ed.renderFrame();
    check(WarehouseRenderCommandReader::validateStream(ed.commands()).isCompletelyValid(),
          "M3.3.2 frame with visible tooltip validates cleanly with zero overflows");

    // Starting drag / wheel / focusLost hides tooltip immediately
    ed.pointerDown(tapeMixX, tapeMixY, kPointerModNone, 1650.0);
    check(!ed.isTooltipVisible() && !ed.isTooltipPending(),
          "M3.3.2 pointerDown dismisses visible tooltip immediately");
    ed.pointerUp();
    ed.clearEvents();

    // Disabling contextual help via preference suppresses future tooltips
    ed.setContextualHelpEnabled(false);
    check(!ed.isContextualHelpEnabled(), "M3.3.2 setContextualHelpEnabled(false) updates state");
    ed.pointerMove(kTimeKnobX, kTimeKnobY, kPointerModNone);
    ed.tick(3000.0);
    ed.tick(4000.0);
    check(!ed.isTooltipVisible() && !ed.isTooltipPending(),
          "M3.3.2 disabled contextual help suppresses tooltips completely");

    // Re-enabling via syncPreferences restores tooltips
    ed.syncPreferences(false, false, 100, true, true);
    check(ed.isContextualHelpEnabled(), "M3.3.2 syncPreferences re-enables contextual help");

    // M3.3.3: TAPE MIX tooltip clears primary knob label band (y <= 416)
    ed.renderFrame();
    ed.pointerMove(tapeMixX, tapeMixY, kPointerModNone);
    ed.tick(5000.0);
    ed.tick(5600.0);
    check(ed.isTooltipVisible(), "M3.3.3 TAPE MIX tooltip reveals at 600 ms");
    ed.renderFrame();
    const int32_t tipY = ed.getWorkflowInt(21);
    const int32_t tipH = ed.getWorkflowInt(23);
    check(tipY >= 8 && tipY + tipH <= 416,
          "M3.3.3 TAPE MIX tooltip bottom clears adjacent primary knob labels (<= 416)");

    // M3.3.3: dismissTooltip hides visible tooltip with zero events and zero param mutation
    ed.clearEvents();
    check(ed.dismissTooltip(), "M3.3.3 dismissTooltip returns true when hiding visible tooltip");
    check(!ed.isTooltipVisible() && !ed.isTooltipPending(),
          "M3.3.3 dismissTooltip clears both visible and pending states");
    check(ed.pendingEventCount() == 0, "M3.3.3 dismissTooltip emits zero host events");

    // M3.3.3: Graphic HEAD 1 <-> Console HEAD 1 physical region identity switch
    const double graphicH1X = 362.0;
    const double graphicH1Y = 278.0;
    const double consoleH1X = 861.0;
    const double consoleH1Y = 148.0;
    ed.pointerMove(graphicH1X, graphicH1Y, kPointerModNone);
    ed.tick(7000.0);
    ed.tick(7600.0);
    check(ed.isTooltipVisible(), "M3.3.3 graphic HEAD 1 tooltip reveals");
    ed.pointerMove(consoleH1X, consoleH1Y, kPointerModNone);
    check(!ed.isTooltipVisible() && ed.isTooltipPending(),
          "M3.3.3 switching from graphic HEAD 1 to console HEAD 1 resets hover timer cleanly");
    ed.tick(8000.0);
    ed.tick(8600.0);
    check(ed.isTooltipVisible(), "M3.3.3 console HEAD 1 tooltip reveals after fresh 600 ms hover");

    // M3.3.3: Session-only preference persistence failure notice renders in Settings overlay and clears
    auto streamContainsText = [](const warehouse::ui::WarehouseRenderCommandView& view,
                                 std::string_view needle) -> bool {
      const int32_t count = WarehouseRenderCommandReader::safeCommandCount(view);
      warehouse::ui::DecodedRenderCommand cmd{};
      for (int32_t i = 0; i < count; ++i) {
        if (WarehouseRenderCommandReader::decode(view, i, cmd) == warehouse::ui::CommandValidationError::None &&
            cmd.opcode == warehouse::ui::kCmdDrawText &&
            cmd.text == needle) {
          return true;
        }
      }
      return false;
    };
    const double settingsBtnX = 586.0 + 21.0;
    const double settingsBtnY = 26.0 + 19.0;
    ed.pointerDown(settingsBtnX, settingsBtnY, kPointerModNone, 9000.0);
    ed.pointerUp();
    check(ed.getWorkflowInt(14) == 1, "M3.3.3 Settings overlay opens for preference failure notice verification");
    check(!ed.isPrefSaveFailed(), "M3.3.3 prefSaveFailed defaults to false");
    ed.setPreferenceStatus("Preference applied for this session only. Unable to save settings.", true);
    check(ed.isPrefSaveFailed(), "M3.3.3 setPreferenceStatus(..., true) sets prefSaveFailed");
    ed.renderFrame();
    check(WarehouseRenderCommandReader::validateStream(ed.commands()).isCompletelyValid(),
          "M3.3.3 frame with preference failure notice validates cleanly");
    check(streamContainsText(ed.commands(), "Preference applied for this session only."),
          "M3.3.3 Settings overlay renders notice line 1 when prefSaveFailed is true");
    check(streamContainsText(ed.commands(), "Unable to save settings."),
          "M3.3.3 Settings overlay renders notice line 2 when prefSaveFailed is true");
    ed.setPreferenceStatus("", false);
    check(!ed.isPrefSaveFailed(), "M3.3.3 setPreferenceStatus('', false) clears prefSaveFailed");
    ed.renderFrame();
    check(!streamContainsText(ed.commands(), "Preference applied for this session only.") &&
              !streamContainsText(ed.commands(), "Unable to save settings."),
          "M3.3.3 clearing preference failure status removes notice lines from Settings overlay");
  }

  std::printf("[NativeEditorLifecycleTest] FINAL TOTAL: %d passed, %d failed\n", gPass, gFail);
  return gFail == 0 ? 0 : 1;
}
