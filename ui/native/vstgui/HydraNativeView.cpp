/**
 * HYDRA — VSTGUI CView Binding
 */

#include "HydraNativeView.h"

#include "vstgui/lib/cdrawcontext.h"
#include "vstgui/lib/cframe.h"

#include <algorithm>
#include <cmath>
#include <vector>

namespace hydra::native_ui {

HydraNativeView::HydraNativeView(
    const VSTGUI::CRect& size,
    const std::string& bundledFontsDir)
    : VSTGUI::CView(size), startClock_(std::chrono::steady_clock::now()) {
  setWantsFocus(true);
  if (!bundledFontsDir.empty()) {
    renderer_.fontCache().registerFontDirectory(bundledFontsDir);
  }
  editor_.initialize();
  editor_.setViewport(size.getWidth(), size.getHeight());
  editor_.renderFrame();
}

HydraNativeView::~HydraNativeView() {
  stopAnimationTimer();
  stopTooltipTimer();
  if (pointerActive_) {
    handleWindowFocusLost();
  }
  eventCallback_ = nullptr;
  renderer_.fontCache().clear();
  editor_.shutdown();
}

double HydraNativeView::elapsedMs() const noexcept {
  const auto now = std::chrono::steady_clock::now();
  return std::chrono::duration<double, std::milli>(now - startClock_).count();
}

int32_t HydraNativeView::translateModifiers(
    const VSTGUI::Modifiers& mods,
    uint32_t clickCount) noexcept {
  int32_t out = warehouse::ui::kPointerModNone;
  if (mods.has(VSTGUI::ModifierKey::Shift)) {
    out |= warehouse::ui::kPointerModShift;
  }
  if (mods.has(VSTGUI::ModifierKey::Alt)) {
    out |= warehouse::ui::kPointerModAlt;
  }
  if (mods.has(VSTGUI::ModifierKey::Control) || mods.has(VSTGUI::ModifierKey::Super)) {
    out |= warehouse::ui::kPointerModRightOrCtrl;
  }
  if (clickCount == 2) {
    out |= warehouse::ui::kPointerModDoubleClick;
  }
  return out;
}

VSTGUI::CRect HydraNativeView::computeDestinationRect() const noexcept {
  const VSTGUI::CRect bounds = getViewSize();
  const double viewW = std::max(1.0, bounds.getWidth());
  const double viewH = std::max(1.0, bounds.getHeight());
  const double logicalW = HydraNativeEditor::kLogicalWidth;
  const double logicalH = HydraNativeEditor::kLogicalHeight;

  const double scale = std::min(viewW / logicalW, viewH / logicalH);
  const double drawW = logicalW * scale;
  const double drawH = logicalH * scale;
  const double offsetX = bounds.left + (viewW - drawW) * 0.5;
  const double offsetY = bounds.top + (viewH - drawH) * 0.5;
  return VSTGUI::CRect(offsetX, offsetY, offsetX + drawW, offsetY + drawH);
}

void HydraNativeView::viewToLogical(
    const VSTGUI::CPoint& viewPos,
    double& outX,
    double& outY) const noexcept {
  const VSTGUI::CRect dest = computeDestinationRect();
  const double w = std::max(1.0, dest.getWidth());
  const double h = std::max(1.0, dest.getHeight());
  outX = ((viewPos.x - dest.left) / w) * HydraNativeEditor::kLogicalWidth;
  outY = ((viewPos.y - dest.top) / h) * HydraNativeEditor::kLogicalHeight;
}

void HydraNativeView::setAnimationEnabled(bool enabled) {
  animationEnabled_ = enabled;
  if (editor_.isInitialized()) {
    editor_.setAnimationPaused(!enabled);
    editor_.renderFrame();
    invalid();
  }
  syncAnimationTimerState();
}

void HydraNativeView::setWindowVisible(bool visible) {
  if (windowVisible_ == visible) return;
  windowVisible_ = visible;
  syncAnimationTimerState();
  if (windowVisible_ && editor_.isInitialized()) {
    editor_.renderFrame();
    invalid();
  }
}

void HydraNativeView::startAnimationTimer() {
  if (animationTimer_ || !isAttached_ || !animationEnabled_ || !windowVisible_) return;
  animationTimer_ = VSTGUI::makeOwned<VSTGUI::CVSTGUITimer>(
      [this](VSTGUI::CVSTGUITimer*) { onAnimationTick(); },
      16u,
      true);
}

void HydraNativeView::stopAnimationTimer() {
  if (animationTimer_) {
    animationTimer_->stop();
    animationTimer_ = nullptr;
  }
}

void HydraNativeView::stopTooltipTimer() {
  if (tooltipTimer_) {
    tooltipTimer_->stop();
    tooltipTimer_ = nullptr;
  }
}

void HydraNativeView::syncTooltipTimerState() {
  const bool needTooltipTimer =
      isAttached_ && windowVisible_ && animationTimer_ == nullptr &&
      editor_.isInitialized() && editor_.isTooltipPending();
  if (needTooltipTimer) {
    if (!tooltipTimer_) {
      tooltipTimer_ = VSTGUI::makeOwned<VSTGUI::CVSTGUITimer>(
          [this](VSTGUI::CVSTGUITimer*) { onTooltipTick(); },
          50u,
          true);
    }
  } else {
    stopTooltipTimer();
  }
}

void HydraNativeView::onTooltipTick() {
  if (!editor_.isInitialized() || !windowVisible_) {
    stopTooltipTimer();
    return;
  }
  if (editor_.tick(elapsedMs())) {
    editor_.renderFrame();
    invalid();
  }
  syncTooltipTimerState();
}

void HydraNativeView::syncAnimationTimerState() {
  const bool shouldRun = isAttached_ && animationEnabled_ && windowVisible_ &&
                         editor_.isInitialized() && !editor_.isAnimationPaused() &&
                         !editor_.isBypassed();
  if (shouldRun) {
    startAnimationTimer();
  } else {
    stopAnimationTimer();
  }
  syncTooltipTimerState();
}

void HydraNativeView::onAnimationTick() {
  if (!editor_.isInitialized() || !animationEnabled_ || !windowVisible_) return;
  ++animationTicks_;
  if (editor_.isAnimationPaused() || editor_.isBypassed()) {
    stopAnimationTimer();
    syncTooltipTimerState();
    return;
  }
  if (editor_.tick(elapsedMs())) {
    editor_.renderFrame();
    invalid();
  }
}

void HydraNativeView::dispatchEditorEvents() {
  if (!eventCallback_ || !editor_.isInitialized()) return;
  if (editor_.pendingEventCount() <= 0) return;
  std::vector<warehouse::ui::WarehouseUiEvent> events;
  editor_.drainEvents(events);
  for (const auto& ev : events) {
    eventCallback_(ev);
  }
}

void HydraNativeView::drawRect(VSTGUI::CDrawContext* context, const VSTGUI::CRect& updateRect) {
  if (!context || !editor_.isInitialized()) return;

  const VSTGUI::CRect viewBounds = getViewSize();
  const VSTGUI::CRect destRect = computeDestinationRect();

  if (destRect != viewBounds) {
    context->setFillColor(VSTGUI::CColor(0x16, 0x16, 0x14, 0xFF));
    context->drawRect(viewBounds, VSTGUI::kDrawFilled);
  }

  if (editor_.commands().isEmpty()) {
    editor_.renderFrame();
  }

  lastRenderStats_ = renderer_.render(context, editor_.commands(), destRect, updateRect);
  ++framesRendered_;
  totalInvalidCommands_ += static_cast<uint64_t>(lastRenderStats_.skippedInvalidCommands);
  setDirty(false);
}

void HydraNativeView::setViewSize(const VSTGUI::CRect& rect, bool invalidFlag) {
  VSTGUI::CView::setViewSize(rect, invalidFlag);
  if (editor_.isInitialized()) {
    editor_.setViewport(rect.getWidth(), rect.getHeight());
  }
}

bool HydraNativeView::attached(VSTGUI::CView* parent) {
  const bool ok = VSTGUI::CView::attached(parent);
  if (ok) {
    isAttached_ = true;
    syncAnimationTimerState();
  }
  return ok;
}

bool HydraNativeView::removed(VSTGUI::CView* parent) {
  isAttached_ = false;
  stopAnimationTimer();
  stopTooltipTimer();
  if (pointerActive_) {
    handleWindowFocusLost();
  }
  return VSTGUI::CView::removed(parent);
}

void HydraNativeView::onMouseDownEvent(VSTGUI::MouseDownEvent& event) {
  if (!editor_.isInitialized()) return;
  if (!event.buttonState.isLeft()) {
    const bool wasVisible = editor_.dismissTooltip();
    syncTooltipTimerState();
    if (wasVisible) {
      editor_.renderFrame();
      invalid();
    }
    return;
  }

  double lx = 0.0;
  double ly = 0.0;
  viewToLogical(event.mousePosition, lx, ly);

  if (auto* frame = getFrame()) {
    frame->setFocusView(this);
  }

  const int32_t mods = translateModifiers(event.modifiers, event.clickCount);
  const bool handled = editor_.pointerDown(lx, ly, mods, elapsedMs());
  if (handled) {
    pointerActive_ = true;
    editor_.renderFrame();
    dispatchEditorEvents();
    syncAnimationTimerState();
    invalid();
    event.consumed = true;
  }
  syncTooltipTimerState();
}

void HydraNativeView::onMouseMoveEvent(VSTGUI::MouseMoveEvent& event) {
  if (!editor_.isInitialized()) return;

  double lx = 0.0;
  double ly = 0.0;
  viewToLogical(event.mousePosition, lx, ly);

  const int32_t mods = translateModifiers(event.modifiers);
  if (editor_.pointerMove(lx, ly, mods)) {
    editor_.renderFrame();
    dispatchEditorEvents();
    invalid();
    event.consumed = true;
  }
  if (editor_.isTooltipPending() && animationTimer_ == nullptr) {
    if (editor_.tick(elapsedMs())) {
      editor_.renderFrame();
      invalid();
    }
  }
  syncTooltipTimerState();
}

void HydraNativeView::onMouseUpEvent(VSTGUI::MouseUpEvent& event) {
  if (!editor_.isInitialized()) return;
  if (!event.buttonState.isLeft() && !pointerActive_) return;

  pointerActive_ = false;
  if (editor_.pointerUp()) {
    editor_.renderFrame();
    dispatchEditorEvents();
    syncAnimationTimerState();
    invalid();
    event.consumed = true;
  }
}

void HydraNativeView::onMouseCancelEvent(VSTGUI::MouseCancelEvent& event) {
  if (!editor_.isInitialized()) return;
  pointerActive_ = false;
  if (editor_.pointerCancel()) {
    editor_.renderFrame();
    dispatchEditorEvents();
    syncAnimationTimerState();
    invalid();
  }
  event.consumed = true;
}

void HydraNativeView::onMouseEnterEvent(VSTGUI::MouseEnterEvent& event) {
  if (!editor_.isInitialized()) return;
  double lx = 0.0;
  double ly = 0.0;
  viewToLogical(event.mousePosition, lx, ly);
  if (editor_.pointerMove(lx, ly, translateModifiers(event.modifiers))) {
    editor_.renderFrame();
    invalid();
  }
  if (editor_.isTooltipPending() && animationTimer_ == nullptr) {
    if (editor_.tick(elapsedMs())) {
      editor_.renderFrame();
      invalid();
    }
  }
  syncTooltipTimerState();
  event.consumed = true;
}

void HydraNativeView::onMouseExitEvent(VSTGUI::MouseExitEvent& event) {
  if (!editor_.isInitialized()) return;
  if (!pointerActive_) {
    editor_.pointerLeave();
    editor_.renderFrame();
    invalid();
  }
  syncTooltipTimerState();
  event.consumed = true;
}

void HydraNativeView::onMouseWheelEvent(VSTGUI::MouseWheelEvent& event) {
  if (!editor_.isInitialized()) return;

  double lx = 0.0;
  double ly = 0.0;
  viewToLogical(event.mousePosition, lx, ly);

  const double editorDeltaY = -event.deltaY;
  const bool wasVisible = editor_.isTooltipVisible();
  if (editor_.wheel(lx, ly, editorDeltaY, translateModifiers(event.modifiers))) {
    editor_.renderFrame();
    dispatchEditorEvents();
    invalid();
    event.consumed = true;
  } else if (wasVisible && !editor_.isTooltipVisible()) {
    editor_.renderFrame();
    invalid();
  }
  syncTooltipTimerState();
}

void HydraNativeView::onKeyboardEvent(VSTGUI::KeyboardEvent& event) {
  if (!editor_.isInitialized()) return;
  if (event.type != VSTGUI::EventType::KeyDown) return;

  int32_t keyMods = warehouse::ui::kKeyModNone;
  if (event.modifiers.has(VSTGUI::ModifierKey::Shift)) keyMods |= warehouse::ui::kKeyModShift;
  if (event.modifiers.has(VSTGUI::ModifierKey::Control)) keyMods |= warehouse::ui::kKeyModCtrl;
  if (event.modifiers.has(VSTGUI::ModifierKey::Alt)) keyMods |= warehouse::ui::kKeyModAlt;
  if (event.modifiers.has(VSTGUI::ModifierKey::Super)) keyMods |= warehouse::ui::kKeyModMeta;

  int32_t keyCode = 0;
  int32_t charCode = 0;
  switch (event.virt) {
    case VSTGUI::VirtualKey::Return:
    case VSTGUI::VirtualKey::Enter:
      keyCode = warehouse::ui::kKeyEnter;
      break;
    case VSTGUI::VirtualKey::Escape:
      keyCode = warehouse::ui::kKeyEscape;
      break;
    case VSTGUI::VirtualKey::Back:
      keyCode = warehouse::ui::kKeyBackspace;
      break;
    case VSTGUI::VirtualKey::Delete:
      keyCode = warehouse::ui::kKeyDelete;
      break;
    case VSTGUI::VirtualKey::Tab:
      keyCode = warehouse::ui::kKeyTab;
      break;
    default:
      if (event.character >= 32u && event.character <= 126u) {
        charCode = static_cast<int32_t>(event.character);
        keyCode = charCode;
      }
      break;
  }

  if (keyCode == 0 && charCode == 0) {
    const bool wasVisible = editor_.dismissTooltip();
    syncTooltipTimerState();
    if (wasVisible) {
      editor_.renderFrame();
      invalid();
    }
    return;
  }

  const bool wasVisible = editor_.isTooltipVisible();
  if (editor_.keyDown(keyCode, charCode, keyMods)) {
    editor_.renderFrame();
    dispatchEditorEvents();
    syncAnimationTimerState();
    invalid();
    event.consumed = true;
  } else if (wasVisible && !editor_.isTooltipVisible()) {
    editor_.renderFrame();
    invalid();
  }
  syncTooltipTimerState();
}

void HydraNativeView::looseFocus() {
  handleWindowFocusLost();
  VSTGUI::CView::looseFocus();
}

void HydraNativeView::handleWindowFocusLost() {
  if (!editor_.isInitialized()) return;
  const bool wasActive = pointerActive_;
  pointerActive_ = false;
  bool dirty = false;
  if (wasActive && editor_.pointerCancel()) {
    dirty = true;
  }
  if (editor_.focusLost()) {
    dirty = true;
  }
  stopTooltipTimer();
  if (dirty) {
    editor_.renderFrame();
    dispatchEditorEvents();
    syncAnimationTimerState();
    invalid();
  }
}

void HydraNativeView::syncParameterFromHost(int32_t paramId, double plainValue) {
  if (!editor_.isInitialized()) return;
  if (editor_.setParameter(paramId, plainValue)) {
    editor_.renderFrame();
    syncAnimationTimerState();
    invalid();
  }
}

void HydraNativeView::syncBypassFromHost(bool bypassed) {
  if (!editor_.isInitialized()) return;
  if (editor_.isBypassed() != bypassed) {
    editor_.setBypass(bypassed);
    editor_.renderFrame();
    syncAnimationTimerState();
    invalid();
  }
}

void HydraNativeView::syncTransportTelemetryFromHost(
    double bpm,
    bool playing,
    double beatPhase,
    int32_t tapStatus,
    bool reverseClamped,
    double reverseRequestedMs,
    double reverseEffectiveMs) {
  if (!editor_.isInitialized()) return;
  editor_.syncTransportTelemetry(
      bpm,
      playing,
      beatPhase,
      tapStatus,
      reverseClamped,
      reverseRequestedMs,
      reverseEffectiveMs);
  editor_.renderFrame();
  invalid();
}

} // namespace hydra::native_ui
