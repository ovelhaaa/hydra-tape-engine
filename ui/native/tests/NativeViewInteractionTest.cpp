/**
 * HYDRA Native View Interaction, HiDPI Coordinate Mapping & Multi-Instance Test
 */

#include "../vstgui/HydraNativeView.h"
#include "../vstgui/WarehouseVstguiPlatform.h"

#include "vstgui/lib/coffscreencontext.h"
#include "vstgui/lib/events.h"

#include <chrono>
#include <thread>
#include <cmath>
#include <cstdio>
#include <vector>

using namespace hydra::native_ui;
using namespace warehouse::ui;
using namespace warehouse::vstgui_backend;

namespace {

int gPass = 0;
int gFail = 0;

// Independent drags must start outside HydraEditor's 340 ms double-click window.
void separateGestures() {
  std::this_thread::sleep_for(std::chrono::milliseconds(360));
}

void check(bool cond, const char* label) {
  if (cond) {
    ++gPass;
  } else {
    ++gFail;
    std::fprintf(stderr, "[FAIL] %s\n", label);
  }
}

constexpr double kTimeKnobX = 36.0 + (624.0 / 5.0) * 0.5;
constexpr double kTimeKnobY = 368.0 + 114.0;
constexpr double kPresetPrevX = 636.0 + 14.0;
constexpr double kPresetNextX = 636.0 + 310.0 - 14.0;
constexpr double kPresetY = 26.0 + 19.0;
constexpr double kEchoBtnX = 958.0 + 51.0;
constexpr double kEchoBtnY = 26.0 + 19.0;
constexpr double kBypassBtnX = 1072.0 + 50.0;
constexpr double kBypassBtnY = 26.0 + 19.0;
constexpr double kTabBarY = 368.0 + 40.0 + 16.0;

constexpr double tabCenterX(int idx) {
  return 712.0 + (static_cast<double>(idx) + 0.5) * (454.0 / 5.0);
}

constexpr double headBtnX(int headIdx) {
  return 806.0 + static_cast<double>(headIdx) * (110.0 + 14.0) + 55.0;
}
constexpr double kHeadBtnY = 148.0;

VSTGUI::CPoint logicalToView(const HydraNativeView& view, double lx, double ly) {
  const VSTGUI::CRect dest = view.computeDestinationRect();
  const double vx = dest.left + (lx / HydraNativeEditor::kLogicalWidth) * dest.getWidth();
  const double vy = dest.top + (ly / HydraNativeEditor::kLogicalHeight) * dest.getHeight();
  return VSTGUI::CPoint(vx, vy);
}

VSTGUI::MouseDownEvent makeLeftDown(
    const VSTGUI::CPoint& pos,
    uint32_t clickCount = 1,
    bool shift = false) {
  VSTGUI::MouseDownEvent ev;
  ev.mousePosition = pos;
  ev.buttonState = VSTGUI::MouseButton::Left;
  ev.clickCount = clickCount;
  if (shift) ev.modifiers.add(VSTGUI::ModifierKey::Shift);
  return ev;
}

VSTGUI::MouseMoveEvent makeMove(const VSTGUI::CPoint& pos, bool shift = false) {
  VSTGUI::MouseMoveEvent ev;
  ev.mousePosition = pos;
  ev.buttonState = VSTGUI::MouseButton::Left;
  if (shift) ev.modifiers.add(VSTGUI::ModifierKey::Shift);
  return ev;
}

VSTGUI::MouseUpEvent makeLeftUp(const VSTGUI::CPoint& pos) {
  VSTGUI::MouseUpEvent ev;
  ev.mousePosition = pos;
  ev.buttonState = VSTGUI::MouseButton::Left;
  return ev;
}

} // namespace

int main(int /*argc*/, char** argv) {
  initVstguiRuntime();

  {
    const std::string fontDir = findBundledFontDirectory(argv[0]);

    {
      auto view = VSTGUI::makeOwned<HydraNativeView>(VSTGUI::CRect(0, 0, 1200, 760), fontDir);
      check(view->isEditorReady(), "HydraNativeView initializes editor");

      std::vector<WarehouseUiEvent> emitted;
      view->setEventCallback([&](const WarehouseUiEvent& ev) { emitted.push_back(ev); });

      const double defaultTime = view->editor().getParameter(12);
      const auto knobPt = logicalToView(*view, kTimeKnobX, kTimeKnobY);

      {
        VSTGUI::MouseEnterEvent enterEv;
        enterEv.mousePosition = knobPt;
        view->onMouseEnterEvent(enterEv);
        check(enterEv.consumed, "onMouseEnterEvent consumed");

        VSTGUI::MouseExitEvent exitEv;
        exitEv.mousePosition = VSTGUI::CPoint(2, 2);
        view->onMouseExitEvent(exitEv);
        check(exitEv.consumed, "onMouseExitEvent consumed");
      }

      {
        emitted.clear();
        auto down = makeLeftDown(knobPt, 1, false);
        view->onMouseDownEvent(down);
        check(down.consumed, "knob mouse down consumed");

        auto move = makeMove(VSTGUI::CPoint(knobPt.x, knobPt.y - 45.0), false);
        view->onMouseMoveEvent(move);
        check(move.consumed, "knob drag mouse move consumed");

        auto up = makeLeftUp(VSTGUI::CPoint(knobPt.x, knobPt.y - 45.0));
        view->onMouseUpEvent(up);
        check(up.consumed, "knob mouse up consumed");

        const double coarseDelta = view->editor().getParameter(12) - defaultTime;
        check(coarseDelta > 50.0, "upward drag through HydraNativeView increases TIME");
        check(!emitted.empty() && emitted.front().type == kUiEventBeginParamEdit &&
                  emitted.back().type == kUiEventEndParamEdit,
              "knob drag emits balanced BEGIN..END param gesture events");

        emitted.clear();
        auto dblDown = makeLeftDown(knobPt, 2, false);
        view->onMouseDownEvent(dblDown);
        auto dblUp = makeLeftUp(knobPt);
        view->onMouseUpEvent(dblUp);

        int resetCount = 0;
        for (const auto& ev : emitted) {
          if (ev.type == kUiEventResetParamDefault && ev.idA == 12) ++resetCount;
        }
        check(std::fabs(view->editor().getParameter(12) - defaultTime) < 1e-3,
              "double-click via HydraNativeView resets TIME to default");
        check(resetCount == 1, "double-click emits exactly one RESET_PARAM event");

        emitted.clear();
        view->editor().setParameter(12, 950.0);
        auto triDown = makeLeftDown(knobPt, 3, false);
        view->onMouseDownEvent(triDown);
        auto triUp = makeLeftUp(knobPt);
        view->onMouseUpEvent(triUp);
        int triResetCount = 0;
        for (const auto& ev : emitted) {
          if (ev.type == kUiEventResetParamDefault && ev.idA == 12) ++triResetCount;
        }
        check(triResetCount == 0 && std::fabs(view->editor().getParameter(12) - 950.0) < 1e-3,
              "triple-click (clickCount=3) does not duplicate double-click reset");

        view->editor().setParameter(12, defaultTime);
        separateGestures();
        auto fineDown = makeLeftDown(knobPt, 1, true);
        view->onMouseDownEvent(fineDown);
        auto fineMove = makeMove(VSTGUI::CPoint(knobPt.x, knobPt.y - 45.0), true);
        view->onMouseMoveEvent(fineMove);
        auto fineUp = makeLeftUp(VSTGUI::CPoint(knobPt.x, knobPt.y - 45.0));
        view->onMouseUpEvent(fineUp);
        const double fineDelta = view->editor().getParameter(12) - defaultTime;
        check(fineDelta > 0.0 && fineDelta < coarseDelta * 0.4,
              "Shift-fine drag through HydraNativeView moves substantially finer");
      }

      {
        view->editor().setParameter(12, defaultTime);
        VSTGUI::MouseWheelEvent wheelUp;
        wheelUp.mousePosition = knobPt;
        wheelUp.deltaY = +1.0;
        view->onMouseWheelEvent(wheelUp);
        check(wheelUp.consumed, "wheel up over knob consumed");
        const double afterWheelUp = view->editor().getParameter(12);
        check(afterWheelUp > defaultTime, "VSTGUI positive wheel deltaY increases knob value");

        VSTGUI::MouseWheelEvent wheelDown;
        wheelDown.mousePosition = knobPt;
        wheelDown.deltaY = -1.0;
        view->onMouseWheelEvent(wheelDown);
        check(view->editor().getParameter(12) < afterWheelUp,
              "VSTGUI negative wheel deltaY decreases knob value");

        view->editor().setParameter(12, defaultTime);
        VSTGUI::MouseWheelEvent wheelFine;
        wheelFine.mousePosition = knobPt;
        wheelFine.deltaY = +1.0;
        wheelFine.modifiers.add(VSTGUI::ModifierKey::Shift);
        view->onMouseWheelEvent(wheelFine);
        const double fineStep = view->editor().getParameter(12) - defaultTime;
        const double coarseStep = afterWheelUp - defaultTime;
        check(fineStep > 0.0 && fineStep < coarseStep * 0.5,
              "Shift+wheel produces finer step than normal wheel");
      }

      {
        emitted.clear();
        separateGestures();
        auto down = makeLeftDown(knobPt, 1, false);
        view->onMouseDownEvent(down);
        auto move = makeMove(VSTGUI::CPoint(knobPt.x, knobPt.y - 12.0), false);
        view->onMouseMoveEvent(move);
        VSTGUI::MouseCancelEvent cancelEv;
        view->onMouseCancelEvent(cancelEv);
        check(cancelEv.consumed, "onMouseCancelEvent consumed");
        check(!emitted.empty() && emitted.back().type == kUiEventEndParamEdit,
              "onMouseCancelEvent terminates active drag with END_PARAM_EDIT");
      }

      {
        emitted.clear();
        separateGestures();
        auto down = makeLeftDown(knobPt, 1, false);
        view->onMouseDownEvent(down);
        auto move = makeMove(VSTGUI::CPoint(knobPt.x, knobPt.y - 10.0), false);
        view->onMouseMoveEvent(move);
        view->looseFocus();
        check(!emitted.empty() && emitted.back().type == kUiEventEndParamEdit,
              "looseFocus terminates active drag with END_PARAM_EDIT");
      }

      {
        emitted.clear();
        separateGestures();
        auto down = makeLeftDown(knobPt, 1, false);
        view->onMouseDownEvent(down);
        view->setViewSize(VSTGUI::CRect(0, 0, 1500, 950), false);
        const auto movedPt = logicalToView(*view, kTimeKnobX, kTimeKnobY - 30.0);
        auto move = makeMove(movedPt, false);
        view->onMouseMoveEvent(move);
        auto up = makeLeftUp(movedPt);
        view->onMouseUpEvent(up);
        check(!emitted.empty() && emitted.back().type == kUiEventEndParamEdit,
              "resize during active drag completes cleanly with END_PARAM_EDIT");
        view->setViewSize(VSTGUI::CRect(0, 0, 1200, 760), false);
      }

      for (int tab = 0; tab < 5; ++tab) {
        const auto pt = logicalToView(*view, tabCenterX(tab), kTabBarY);
        auto down = makeLeftDown(pt);
        auto up = makeLeftUp(pt);
        view->onMouseDownEvent(down);
        view->onMouseUpEvent(up);
        check(view->editor().activeTab() == tab, "clicking character bay tab activates expected tab");
      }

      {
        const int prevIdx = view->editor().presetIndex();
        const auto nextPt = logicalToView(*view, kPresetNextX, kPresetY);
        auto d1 = makeLeftDown(nextPt);
        auto u1 = makeLeftUp(nextPt);
        view->onMouseDownEvent(d1);
        view->onMouseUpEvent(u1);
        check(view->editor().presetIndex() != prevIdx, "preset next button advances preset");

        const auto prevPt = logicalToView(*view, kPresetPrevX, kPresetY);
        auto d2 = makeLeftDown(prevPt);
        auto u2 = makeLeftUp(prevPt);
        view->onMouseDownEvent(d2);
        view->onMouseUpEvent(u2);
        check(view->editor().presetIndex() == prevIdx, "preset prev button returns to prior preset");
      }

      {
        const double beforeEcho = view->editor().getParameter(11);
        const auto echoPt = logicalToView(*view, kEchoBtnX, kEchoBtnY);
        auto d = makeLeftDown(echoPt);
        auto u = makeLeftUp(echoPt);
        view->onMouseDownEvent(d);
        view->onMouseUpEvent(u);
        check(std::fabs(view->editor().getParameter(11) - beforeEcho) > 0.5,
              "ECHO toggle button flips delayActive parameter");
        auto d2 = makeLeftDown(echoPt);
        auto u2 = makeLeftUp(echoPt);
        view->onMouseDownEvent(d2);
        view->onMouseUpEvent(u2);
      }

      {
        const bool beforeBypass = view->editor().isBypassed();
        const auto bypassPt = logicalToView(*view, kBypassBtnX, kBypassBtnY);
        auto d = makeLeftDown(bypassPt);
        auto u = makeLeftUp(bypassPt);
        view->onMouseDownEvent(d);
        view->onMouseUpEvent(u);
        check(view->editor().isBypassed() != beforeBypass, "BYPASS button toggles bypass state");
        auto d2 = makeLeftDown(bypassPt);
        auto u2 = makeLeftUp(bypassPt);
        view->onMouseDownEvent(d2);
        view->onMouseUpEvent(u2);
      }

      {
        const double beforeHeads = view->editor().getParameter(16);
        const auto h2Pt = logicalToView(*view, headBtnX(1), kHeadBtnY);
        auto d = makeLeftDown(h2Pt);
        auto u = makeLeftUp(h2Pt);
        view->onMouseDownEvent(d);
        view->onMouseUpEvent(u);
        check(std::fabs(view->editor().getParameter(16) - beforeHeads) > 0.5,
              "Head 2 switch toggles activeHeads bitmask");
      }

      {
        view->setAnimationEnabled(false);
        check(view->editor().isAnimationPaused(), "setAnimationEnabled(false) pauses animation");
        check(!view->isAnimationTimerRunning(), "animation timer stopped when paused");
        view->setWindowVisible(false);
        check(!view->isAnimationTimerRunning(), "animation timer stopped when window hidden");
        view->setWindowVisible(true);
        view->setAnimationEnabled(true);
        check(!view->editor().isAnimationPaused(), "setAnimationEnabled(true) resumes animation");
      }
    }

    {
      const double scales[] = {0.75, 1.0, 1.25, 1.5, 2.0};
      for (double s : scales) {
        const double vw = std::round(1200.0 * s);
        const double vh = std::round(760.0 * s);
        auto view = VSTGUI::makeOwned<HydraNativeView>(VSTGUI::CRect(0, 0, vw, vh), fontDir);
        const auto dest = view->computeDestinationRect();
        check(std::fabs(dest.getWidth() - vw) < 1.0 && std::fabs(dest.getHeight() - vh) < 1.0,
              "exact aspect-ratio scale fills view without letterbox distortion");

        const auto tab3Pt = logicalToView(*view, tabCenterX(3), kTabBarY);
        auto d = makeLeftDown(tab3Pt);
        auto u = makeLeftUp(tab3Pt);
        view->onMouseDownEvent(d);
        view->onMouseUpEvent(u);
        check(view->editor().activeTab() == 3,
              "tab 3 (WARP) click hits accurately at non-100% UI scale");
      }

      {
        auto wideView = VSTGUI::makeOwned<HydraNativeView>(VSTGUI::CRect(0, 0, 1600, 760), fontDir);
        const auto dest = wideView->computeDestinationRect();
        check(std::fabs(dest.left - 200.0) < 0.5 && std::fabs(dest.getWidth() - 1200.0) < 0.5,
              "letterboxed 1600x760 window centers 1200x760 faceplate");
        double lx = 0.0, ly = 0.0;
        wideView->viewToLogical(VSTGUI::CPoint(200.0 + kBypassBtnX, kBypassBtnY), lx, ly);
        check(std::fabs(lx - kBypassBtnX) < 0.5 && std::fabs(ly - kBypassBtnY) < 0.5,
              "viewToLogical accounts for horizontal letterbox offset");
      }
    }

    {
      auto v1 = VSTGUI::makeOwned<HydraNativeView>(VSTGUI::CRect(0, 0, 1200, 760), fontDir);
      auto v2 = VSTGUI::makeOwned<HydraNativeView>(VSTGUI::CRect(0, 0, 1500, 950), fontDir);
      check(v1->isEditorReady() && v2->isEditorReady(), "two concurrent HydraNativeViews ready");

      const auto t1Pt = logicalToView(*v1, tabCenterX(1), kTabBarY);
      auto d1 = makeLeftDown(t1Pt);
      auto u1 = makeLeftUp(t1Pt);
      v1->onMouseDownEvent(d1);
      v1->onMouseUpEvent(u1);

      const auto t4Pt = logicalToView(*v2, tabCenterX(4), kTabBarY);
      auto d2 = makeLeftDown(t4Pt);
      auto u2 = makeLeftUp(t4Pt);
      v2->onMouseDownEvent(d2);
      v2->onMouseUpEvent(u2);

      check(v1->editor().activeTab() == 1 && v2->editor().activeTab() == 4,
            "concurrent HydraNativeViews maintain independent tab state");

      auto off1 = VSTGUI::COffscreenContext::create(VSTGUI::CPoint(1200, 760), 1.0);
      auto off2 = VSTGUI::COffscreenContext::create(VSTGUI::CPoint(1500, 950), 1.0);
      if (off1 && off2) {
        off1->beginDraw();
        v1->drawRect(off1.get(), VSTGUI::CRect(0, 0, 1200, 760));
        off1->endDraw();

        off2->beginDraw();
        v2->drawRect(off2.get(), VSTGUI::CRect(0, 0, 1500, 950));
        off2->endDraw();

        check(v1->framesRendered() == 1 && v2->framesRendered() == 1,
              "both concurrent views rendered independently");
        check(v1->totalInvalidCommands() == 0 && v2->totalInvalidCommands() == 0,
              "zero invalid commands across concurrent views");
      }
    }

    // M3.3.3: Secondary mouse clicks (Right/Middle) and unmapped keys dismiss pending & visible tooltips
    // without consuming the event or mutating any parameter.
    {
      auto view = VSTGUI::makeOwned<HydraNativeView>(VSTGUI::CRect(0, 0, 1200, 760), fontDir);
      check(view->isEditorReady(), "M3.3.3 tooltip dismissal view initializes");
      std::vector<WarehouseUiEvent> emitted;
      view->setEventCallback([&](const WarehouseUiEvent& ev) { emitted.push_back(ev); });

      const double initTime = view->editor().getParameter(12);
      const auto knobPt = logicalToView(*view, kTimeKnobX, kTimeKnobY);

      auto revealTooltip = [&](double baseMs) {
        view->editor().pointerLeave();
        VSTGUI::MouseMoveEvent mv;
        mv.mousePosition = knobPt;
        view->onMouseMoveEvent(mv);
        view->editor().tick(baseMs);
        view->editor().tick(baseMs + 600.0);
        check(view->editor().isTooltipVisible(), "M3.3.3 helper reveals tooltip on TIME knob");
      };

      // Right-click dismisses visible tooltip, does NOT consume event, emits 0 host events
      revealTooltip(10000.0);
      emitted.clear();
      {
        VSTGUI::MouseDownEvent rDown;
        rDown.mousePosition = knobPt;
        rDown.buttonState = VSTGUI::MouseButton::Right;
        view->onMouseDownEvent(rDown);
        check(!rDown.consumed, "M3.3.3 right-click leaves event unconsumed for host context menu");
        check(!view->editor().isTooltipVisible() && !view->editor().isTooltipPending(),
              "M3.3.3 right-click dismisses visible tooltip");
        check(emitted.empty() && std::fabs(view->editor().getParameter(12) - initTime) < 1e-6,
              "M3.3.3 right-click emits zero host events and never mutates parameter");
      }

      // Middle-click dismisses pending tooltip before 600 ms without consuming event
      view->editor().pointerLeave();
      {
        VSTGUI::MouseMoveEvent mv;
        mv.mousePosition = knobPt;
        view->onMouseMoveEvent(mv);
        check(view->editor().isTooltipPending(), "M3.3.3 hover arms pending tooltip before middle-click");

        VSTGUI::MouseDownEvent mDown;
        mDown.mousePosition = knobPt;
        mDown.buttonState = VSTGUI::MouseButton::Middle;
        view->onMouseDownEvent(mDown);
        check(!mDown.consumed, "M3.3.3 middle-click leaves event unconsumed");
        check(!view->editor().isTooltipPending() && !view->editor().isTooltipVisible(),
              "M3.3.3 middle-click cancels pending tooltip");
      }

      // Unmapped key (Arrow Left) dismisses visible tooltip without consuming key
      revealTooltip(20000.0);
      emitted.clear();
      {
        VSTGUI::KeyboardEvent keyEv;
        keyEv.type = VSTGUI::EventType::KeyDown;
        keyEv.virt = VSTGUI::VirtualKey::Left;
        keyEv.character = 0;
        view->onKeyboardEvent(keyEv);
        check(!keyEv.consumed, "M3.3.3 unmapped key leaves KeyboardEvent unconsumed for host");
        check(!view->editor().isTooltipVisible() && !view->editor().isTooltipPending(),
              "M3.3.3 unmapped key dismisses visible tooltip");
        check(emitted.empty(), "M3.3.3 unmapped key emits zero host events");
      }

      // Unmapped key (F1) cancels pending tooltip before reveal without consuming key
      view->editor().pointerLeave();
      {
        VSTGUI::MouseMoveEvent mv;
        mv.mousePosition = knobPt;
        view->onMouseMoveEvent(mv);
        check(view->editor().isTooltipPending(), "M3.3.3 hover arms pending tooltip before F1 key");

        VSTGUI::KeyboardEvent f1Ev;
        f1Ev.type = VSTGUI::EventType::KeyDown;
        f1Ev.virt = VSTGUI::VirtualKey::F1;
        f1Ev.character = 0;
        view->onKeyboardEvent(f1Ev);
        check(!f1Ev.consumed, "M3.3.3 unmapped F1 key leaves KeyboardEvent unconsumed");
        check(!view->editor().isTooltipPending() && !view->editor().isTooltipVisible(),
              "M3.3.3 unmapped F1 key cancels pending tooltip");
      }
    }

    std::printf("[NativeViewInteractionTest] %d passed, %d failed\n", gPass, gFail);
  }

  exitVstguiRuntime();
  return gFail == 0 ? 0 : 1;
}
