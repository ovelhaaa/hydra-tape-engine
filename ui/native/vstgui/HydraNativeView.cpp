#include "HydraNativeView.h"

#include "vstgui/lib/cframe.h"

#include <chrono>

namespace hydra::native_ui {

using namespace VSTGUI;
using namespace warehouse::ui;
using namespace warehouse::vstgui_backend;

HydraNativeView::HydraNativeView(
    const CRect& size,
    HydraNativeEditor* externalEditor,
    const std::string& fontDirectory)
    : CView(size) {
  setWantsFocus(true);
  eventScratch_.reserve(32);

  if (!fontDirectory.empty()) {
    renderer_.fontCache().registerFontDirectory(fontDirectory);
  }

  if (externalEditor) {
    editor_ = externalEditor;
  } else {
    ownedEditor_ = std::make_unique<HydraNativeEditor>();
    ownedEditor_->initialize();
    editor_ = ownedEditor_.get();
  }

  if (editor_ && editor_->isInitialized()) {
    editor_->setViewport(
        static_cast<double>(size.getWidth()),
        static_cast<double>(size.getHeight()));
  }
}

HydraNativeView::~HydraNativeView() {
  if (animationTimer_) {
    animationTimer_->stop();
    animationTimer_ = nullptr;
  }
  if (editor_ && editor_->isInitialized()) {
    editor_->pointerCancel();
    flushPendingEvents();
  }
}

double HydraNativeView::steadyClockMs() noexcept {
  return std::chrono::duration<double, std::milli>(
             std::chrono::steady_clock::now().time_since_epoch())
      .count();
}

int32_t HydraNativeView::mapModifiers(
    const Modifiers& mods, bool doubleClick, bool rightClick) noexcept {
  int32_t out = kPointerModNone;
  if (mods.has(ModifierKey::Shift)) out |= kPointerModShift;
  if (mods.has(ModifierKey::Alt)) out |= kPointerModAlt;
  if (doubleClick) out |= kPointerModDoubleClick;
  if (rightClick || mods.has(ModifierKey::Control) || mods.has(ModifierKey::Super)) {
    out |= kPointerModRightOrCtrl;
  }
  return out;
}

bool HydraNativeView::attached(CView* parent) {
  const bool ok = CView::attached(parent);
  if (ok && animationTimerEnabled_ && !animationTimer_) {
    animationTimer_ = makeOwned<CVSTGUITimer>(
        [this](CVSTGUITimer*) { this->onAnimationTick(); },
        kDefaultAnimationIntervalMs,
        true);
  }
  requestFullRepaint();
  return ok;
}

bool HydraNativeView::removed(CView* parent) {
  if (animationTimer_) {
    animationTimer_->stop();
    animationTimer_ = nullptr;
  }
  if (editor_ && editor_->isInitialized()) {
    editor_->pointerCancel();
    flushPendingEvents();
  }
  return CView::removed(parent);
}

void HydraNativeView::setAnimationTimerEnabled(bool enabled) {
  animationTimerEnabled_ = enabled;
  if (!enabled && animationTimer_) {
    animationTimer_->stop();
    animationTimer_ = nullptr;
  } else if (enabled && isAttached() && !animationTimer_) {
    animationTimer_ = makeOwned<CVSTGUITimer>(
        [this](CVSTGUITimer*) { this->onAnimationTick(); },
        kDefaultAnimationIntervalMs,
        true);
  }
}

void HydraNativeView::setViewSize(const CRect& rect, bool invalidFlag) {
  CView::setViewSize(rect, invalidFlag);
  setMouseableArea(rect);
  if (editor_ && editor_->isInitialized()) {
    editor_->setViewport(
        static_cast<double>(rect.getWidth()),
        static_cast<double>(rect.getHeight()));
  }
  frameNeedsRender_ = true;
}

void HydraNativeView::requestFullRepaint() {
  frameNeedsRender_ = true;
  invalid();
}

void HydraNativeView::onAnimationTick() {
  if (!editor_ || !editor_->isInitialized()) return;
  if (editor_->tick(steadyClockMs())) {
    frameNeedsRender_ = true;
    invalid();
  }
}

void HydraNativeView::flushPendingEvents() {
  if (!editor_ || !editor_->isInitialized()) return;
  if (editor_->pendingEventCount() <= 0) return;
  editor_->drainEvents(eventScratch_);
  if (eventCallback_ && !eventScratch_.empty()) {
    eventCallback_(eventScratch_);
  }
}

void HydraNativeView::drawRect(CDrawContext* ctx, const CRect& updateRect) {
  if (!ctx || !editor_ || !editor_->isInitialized()) return;

  if (frameNeedsRender_ || editor_->commands().isEmpty()) {
    editor_->renderFrame();
    frameNeedsRender_ = false;
  }

  renderer_.render(ctx, editor_->commands(), getViewSize(), updateRect);
  ++paintCount_;
  setDirty(false);
}

void HydraNativeView::onMouseDownEvent(MouseDownEvent& event) {
  if (!editor_ || !editor_->isInitialized()) return;
  const bool isLeft = event.buttonState.isLeft();
  const bool isRight = event.buttonState.isRight();
  if (!isLeft && !isRight) return;

  double lx = 0.0;
  double ly = 0.0;
  if (!WarehouseVstguiRenderer::viewToLogical(
          event.mousePosition,
          getViewSize(),
          editor_->logicalWidth(),
          editor_->logicalHeight(),
          lx,
          ly)) {
    return;
  }

  const bool isDoubleClick = isLeft && event.clickCount >= 2;
  const int32_t mods = mapModifiers(event.modifiers, isDoubleClick, isRight);

  if (isLeft) {
    if (auto* f = getFrame()) {
      f->setFocusView(this);
    }
    const bool changed = editor_->pointerDown(lx, ly, mods, steadyClockMs());
    flushPendingEvents();
    if (changed) {
      requestFullRepaint();
    }
  }
  event.consumed = true;
}

void HydraNativeView::onMouseMoveEvent(MouseMoveEvent& event) {
  if (!editor_ || !editor_->isInitialized()) return;

  double lx = 0.0;
  double ly = 0.0;
  if (!WarehouseVstguiRenderer::viewToLogical(
          event.mousePosition,
          getViewSize(),
          editor_->logicalWidth(),
          editor_->logicalHeight(),
          lx,
          ly)) {
    return;
  }

  const int32_t mods = mapModifiers(event.modifiers, false, false);
  const bool changed = editor_->pointerMove(lx, ly, mods);
  flushPendingEvents();
  if (changed) {
    requestFullRepaint();
  }
  event.consumed = true;
}

void HydraNativeView::onMouseUpEvent(MouseUpEvent& event) {
  if (!editor_ || !editor_->isInitialized()) return;
  const bool changed = editor_->pointerUp();
  flushPendingEvents();
  if (changed) {
    requestFullRepaint();
  }
  event.consumed = true;
}

void HydraNativeView::onMouseCancelEvent(MouseCancelEvent& event) {
  if (!editor_ || !editor_->isInitialized()) return;
  const bool changed = editor_->pointerCancel();
  flushPendingEvents();
  if (changed) {
    requestFullRepaint();
  }
  event.consumed = true;
}

void HydraNativeView::onMouseEnterEvent(MouseEnterEvent& event) {
  if (!editor_ || !editor_->isInitialized()) return;
  double lx = 0.0;
  double ly = 0.0;
  if (WarehouseVstguiRenderer::viewToLogical(
          event.mousePosition,
          getViewSize(),
          editor_->logicalWidth(),
          editor_->logicalHeight(),
          lx,
          ly)) {
    const int32_t mods = mapModifiers(event.modifiers, false, false);
    if (editor_->pointerMove(lx, ly, mods)) {
      flushPendingEvents();
      requestFullRepaint();
    }
  }
  event.consumed = true;
}

void HydraNativeView::onMouseExitEvent(MouseExitEvent& event) {
  if (!editor_ || !editor_->isInitialized()) return;
  editor_->pointerLeave();
  flushPendingEvents();
  requestFullRepaint();
  event.consumed = true;
}

void HydraNativeView::onMouseWheelEvent(MouseWheelEvent& event) {
  if (!editor_ || !editor_->isInitialized()) return;
  double lx = 0.0;
  double ly = 0.0;
  if (!WarehouseVstguiRenderer::viewToLogical(
          event.mousePosition,
          getViewSize(),
          editor_->logicalWidth(),
          editor_->logicalHeight(),
          lx,
          ly)) {
    return;
  }

  // VSTGUI deltaY > 0 means scroll UP; HydraEditor expects deltaY < 0 for UP.
  const int32_t mods = mapModifiers(event.modifiers, false, false);
  const bool changed = editor_->wheel(lx, ly, -event.deltaY, mods);
  flushPendingEvents();
  if (changed) {
    requestFullRepaint();
  }
  event.consumed = true;
}

void HydraNativeView::looseFocus() {
  handleWindowFocusLost();
  CView::looseFocus();
}

void HydraNativeView::handleWindowFocusLost() {
  if (!editor_ || !editor_->isInitialized()) return;
  if (editor_->pointerCancel()) {
    flushPendingEvents();
    requestFullRepaint();
  }
}

} // namespace hydra::native_ui
