#ifndef HYDRA_NATIVE_VIEW_H
#define HYDRA_NATIVE_VIEW_H

#include "../common/HydraNativeEditor.h"
#include "WarehouseVstguiRenderer.h"

#include "vstgui/lib/cview.h"
#include "vstgui/lib/cvstguitimer.h"
#include "vstgui/lib/events.h"

#include <cstdint>
#include <functional>
#include <string>
#include <vector>

namespace hydra::native_ui {

/**
 * VSTGUI CView binding the GeaStack-compiled `HydraNativeEditor` to the
 * generic `WarehouseVstguiRenderer`.
 *
 * Responsibilities:
 *  - Translates native VSTGUI pointer/hover/drag/double-click/Shift-fine/
 *    wheel/leave/cancel/focus-loss events into logical 1200x760 coordinates.
 *  - Drives smooth mechanical tape transport animation via `CVSTGUITimer`
 *    while attached, repainting only when state or animation changes.
 *  - Emits drained `WarehouseUiEvent`s to an optional host callback (decoupled
 *    from any DAW or audio engine).
 *  - Performs ZERO custom HYDRA drawing: all visuals come from the canonical
 *    TypeScript editor's RenderCommandBuffer.
 */
class HydraNativeView : public VSTGUI::CView {
public:
  using EventCallback = std::function<void(const std::vector<warehouse::ui::WarehouseUiEvent>&)>;

  static constexpr uint32_t kDefaultAnimationIntervalMs = 16; // ~60 FPS

  explicit HydraNativeView(
      const VSTGUI::CRect& size,
      HydraNativeEditor* editor = nullptr,
      const std::string& fontDirectory = {});
  ~HydraNativeView() override;

  bool attached(VSTGUI::CView* parent) override;
  bool removed(VSTGUI::CView* parent) override;

  void setViewSize(const VSTGUI::CRect& rect, bool invalid = true) override;
  void drawRect(VSTGUI::CDrawContext* ctx, const VSTGUI::CRect& updateRect) override;

  void onMouseDownEvent(VSTGUI::MouseDownEvent& event) override;
  void onMouseMoveEvent(VSTGUI::MouseMoveEvent& event) override;
  void onMouseUpEvent(VSTGUI::MouseUpEvent& event) override;
  void onMouseCancelEvent(VSTGUI::MouseCancelEvent& event) override;
  void onMouseEnterEvent(VSTGUI::MouseEnterEvent& event) override;
  void onMouseExitEvent(VSTGUI::MouseExitEvent& event) override;
  void onMouseWheelEvent(VSTGUI::MouseWheelEvent& event) override;
  void looseFocus() override;

  /** Called by the enclosing host window when deactivated/unfocused. */
  void handleWindowFocusLost();

  /** Enables or disables the internal animation timer (useful for deterministic captures). */
  void setAnimationTimerEnabled(bool enabled);

  void setEventCallback(EventCallback callback) { eventCallback_ = std::move(callback); }

  HydraNativeEditor* editor() noexcept { return editor_; }
  const HydraNativeEditor* editor() const noexcept { return editor_; }

  warehouse::vstgui_backend::WarehouseVstguiRenderer& renderer() noexcept { return renderer_; }
  const warehouse::vstgui_backend::WarehouseVstguiRenderer& renderer() const noexcept {
    return renderer_;
  }

  uint64_t paintCount() const noexcept { return paintCount_; }
  void requestFullRepaint();

private:
  void onAnimationTick();
  void flushPendingEvents();
  static double steadyClockMs() noexcept;
  static int32_t mapModifiers(const VSTGUI::Modifiers& mods, bool doubleClick, bool rightClick) noexcept;

  std::unique_ptr<HydraNativeEditor> ownedEditor_;
  HydraNativeEditor* editor_ = nullptr;
  warehouse::vstgui_backend::WarehouseVstguiRenderer renderer_{};
  VSTGUI::SharedPointer<VSTGUI::CVSTGUITimer> animationTimer_{};
  bool animationTimerEnabled_ = true;
  bool frameNeedsRender_ = true;
  uint64_t paintCount_ = 0;
  EventCallback eventCallback_{};
  std::vector<warehouse::ui::WarehouseUiEvent> eventScratch_{};
};

} // namespace hydra::native_ui

#endif /* HYDRA_NATIVE_VIEW_H */
