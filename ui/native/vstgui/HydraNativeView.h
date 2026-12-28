/**
 * HYDRA — VSTGUI CView Binding
 */

#ifndef HYDRA_NATIVE_VIEW_H
#define HYDRA_NATIVE_VIEW_H

#include "../common/HydraNativeEditor.h"
#include "WarehouseVstguiRenderer.h"

#include "vstgui/lib/cview.h"
#include "vstgui/lib/cvstguitimer.h"
#include "vstgui/lib/events.h"

#include <chrono>
#include <cstdint>
#include <functional>
#include <string>

namespace hydra::native_ui {

class HydraNativeView : public VSTGUI::CView {
 public:
  using EventCallback = std::function<void(const warehouse::ui::WarehouseUiEvent&)>;

  explicit HydraNativeView(
      const VSTGUI::CRect& size,
      const std::string& bundledFontsDir = {});
  ~HydraNativeView() override;

  bool isEditorReady() const noexcept { return editor_.isInitialized(); }

  HydraNativeEditor& editor() noexcept { return editor_; }
  const HydraNativeEditor& editor() const noexcept { return editor_; }
  warehouse::vstgui_backend::WarehouseVstguiRenderer& renderer() noexcept { return renderer_; }
  const warehouse::vstgui_backend::WarehouseVstguiRenderer& renderer() const noexcept {
    return renderer_;
  }

  void setEventCallback(EventCallback cb) { eventCallback_ = std::move(cb); }
  void setAnimationEnabled(bool enabled);
  void setWindowVisible(bool visible);
  bool isAnimationTimerRunning() const noexcept { return animationTimer_ != nullptr; }

  void viewToLogical(const VSTGUI::CPoint& viewPos, double& outX, double& outY) const noexcept;
  VSTGUI::CRect computeDestinationRect() const noexcept;

  void drawRect(VSTGUI::CDrawContext* context, const VSTGUI::CRect& updateRect) override;
  void setViewSize(const VSTGUI::CRect& rect, bool invalid = true) override;
  bool attached(VSTGUI::CView* parent) override;
  bool removed(VSTGUI::CView* parent) override;

  void onMouseDownEvent(VSTGUI::MouseDownEvent& event) override;
  void onMouseMoveEvent(VSTGUI::MouseMoveEvent& event) override;
  void onMouseUpEvent(VSTGUI::MouseUpEvent& event) override;
  void onMouseCancelEvent(VSTGUI::MouseCancelEvent& event) override;
  void onMouseEnterEvent(VSTGUI::MouseEnterEvent& event) override;
  void onMouseExitEvent(VSTGUI::MouseExitEvent& event) override;
  void onMouseWheelEvent(VSTGUI::MouseWheelEvent& event) override;
  void onKeyboardEvent(VSTGUI::KeyboardEvent& event) override;
  void looseFocus() override;

  void handleWindowFocusLost();

  /** Updates parameter from host/controller without emitting UI events back to host. */
  void syncParameterFromHost(int32_t paramId, double plainValue);
  /** Updates bypass from host/controller, syncs animation timer, and invalidates. */
  void syncBypassFromHost(bool bypassed);
  /** Updates transport/DSP telemetry on the faceplate without emitting UI events. */
  void syncTransportTelemetryFromHost(
      double bpm,
      bool playing,
      double beatPhase,
      int32_t tapStatus,
      bool reverseClamped,
      double reverseRequestedMs,
      double reverseEffectiveMs);

  const warehouse::vstgui_backend::RendererFrameStats& lastRenderStats() const noexcept {
    return lastRenderStats_;
  }
  uint64_t framesRendered() const noexcept { return framesRendered_; }
  uint64_t animationTicks() const noexcept { return animationTicks_; }
  uint64_t totalInvalidCommands() const noexcept { return totalInvalidCommands_; }

 private:
  void startAnimationTimer();
  void stopAnimationTimer();
  void syncAnimationTimerState();
  void onAnimationTick();
  void stopTooltipTimer();
  void syncTooltipTimerState();
  void onTooltipTick();
  void dispatchEditorEvents();
  double elapsedMs() const noexcept;

  static int32_t translateModifiers(const VSTGUI::Modifiers& mods, uint32_t clickCount = 1) noexcept;

  HydraNativeEditor editor_;
  warehouse::vstgui_backend::WarehouseVstguiRenderer renderer_;
  VSTGUI::SharedPointer<VSTGUI::CVSTGUITimer> animationTimer_;
  VSTGUI::SharedPointer<VSTGUI::CVSTGUITimer> tooltipTimer_;
  EventCallback eventCallback_;
  warehouse::vstgui_backend::RendererFrameStats lastRenderStats_{};
  std::chrono::steady_clock::time_point startClock_;
  bool animationEnabled_ = true;
  bool windowVisible_ = true;
  bool isAttached_ = false;
  bool pointerActive_ = false;
  uint64_t framesRendered_ = 0;
  uint64_t animationTicks_ = 0;
  uint64_t totalInvalidCommands_ = 0;
};

} // namespace hydra::native_ui

#endif /* HYDRA_NATIVE_VIEW_H */
