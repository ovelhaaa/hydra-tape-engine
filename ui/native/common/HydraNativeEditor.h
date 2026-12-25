#ifndef HYDRA_NATIVE_EDITOR_H
#define HYDRA_NATIVE_EDITOR_H

#include "WarehouseRenderCommands.h"

#include <cstddef>
#include <cstdint>
#include <memory>
#include <vector>

namespace hydra::native_ui {

/**
 * Stable handwritten C++20 RAII adapter around the GeaStack-compiled canonical
 * TypeScript HydraEditor (`ui/hydra/editor/hydra_geastack_entry.ts`).
 *
 * Architectural guarantees:
 *  - Isolates ALL generated GeaStack symbol names inside HydraNativeEditor.cpp.
 *  - Independent state per instance (backed by GeaStack slot table, max 16
 *    concurrent live instances; returns false safely on slot exhaustion).
 *  - Zero dependency on browser APIs, audio engine, or VSTGUI.
 *  - Exposes a bounded zero-copy read-only view (`WarehouseRenderCommandView`)
 *    into the pre-allocated RenderCommandBuffer storage where supported, with
 *    automatic bounded-buffer fallback if direct storage is unavailable.
 */
class HydraNativeEditor {
public:
  static constexpr double kLogicalWidth = 1200.0;
  static constexpr double kLogicalHeight = 760.0;
  static constexpr int32_t kMaxSlots = 16;

  HydraNativeEditor();
  ~HydraNativeEditor();

  HydraNativeEditor(const HydraNativeEditor&) = delete;
  HydraNativeEditor& operator=(const HydraNativeEditor&) = delete;

  HydraNativeEditor(HydraNativeEditor&& other) noexcept;
  HydraNativeEditor& operator=(HydraNativeEditor&& other) noexcept;

  bool initialize();
  void shutdown();
  bool isInitialized() const noexcept { return slot_ >= 0; }
  int32_t slotIndex() const noexcept { return slot_; }

  void setViewport(double width, double height) noexcept;
  double viewportWidth() const noexcept { return viewportWidth_; }
  double viewportHeight() const noexcept { return viewportHeight_; }
  double logicalWidth() const noexcept { return kLogicalWidth; }
  double logicalHeight() const noexcept { return kLogicalHeight; }

  /** Advances mechanical tape animation and timed UI flashes. Returns true if dirty. */
  bool tick(double timestampMs);

  /** Renders a complete command stream and refreshes `commands()`. Returns command count. */
  int32_t renderFrame();

  /** Synchronizes a host parameter (plain value, canonical IDs 0..37) without emitting UI events. */
  bool setParameter(int32_t paramId, double plainValue);
  double getParameter(int32_t paramId) const;

  void setBypass(bool bypassed);
  bool isBypassed() const;

  void setAnimationPaused(bool paused);
  bool isAnimationPaused() const;

  int32_t activeTab() const;
  int32_t presetIndex() const;
  bool isPresetModified() const;

  /** Synchronizes preset index & modified badge from host state without emitting UI events. */
  void setPresetMetadata(int32_t presetIndex, bool modified);
  /** Synchronizes host transport & DSP telemetry for read-only faceplate display. */
  void syncTransportTelemetry(
      double bpm,
      bool playing,
      double beatPhase,
      int32_t tapStatus,
      bool reverseClamped,
      double reverseRequestedMs,
      double reverseEffectiveMs);

  bool pointerDown(double logicalX, double logicalY, int32_t modifiers, double timestampMs);
  bool pointerMove(double logicalX, double logicalY, int32_t modifiers);
  bool pointerUp();
  bool pointerCancel();
  void pointerLeave();
  bool wheel(double logicalX, double logicalY, double deltaY, int32_t modifiers);

  /**
   * Returns a read-only bounded view of the most recently rendered frame.
   * Lifetime: valid until the next `renderFrame()` or `shutdown()` call on
   * this `HydraNativeEditor` instance.
   */
  const warehouse::ui::WarehouseRenderCommandView& commands() const noexcept {
    return currentView_;
  }

  /** True when `commands()` uses zero-copy direct GeaStack TypedArray storage. */
  bool usesZeroCopyCommandView() const noexcept { return usingDirectView_; }

  /**
   * Copies the latest rendered command buffer via GeaStack's numeric FFI
   * accessors into `out`. Useful for parity verification and fallback testing.
   */
  bool copyCommandsViaAccessors(warehouse::ui::WarehouseOwnedCommandBuffer& out) const;

  /** Drains all queued UI gesture events into `out` and clears the editor queue. */
  size_t drainEvents(std::vector<warehouse::ui::WarehouseUiEvent>& out);
  /**
   * Drains all queued UI gesture events into a caller-provided buffer and clears
   * the editor queue. If `out == nullptr` or `maxEvents < pendingEventCount()`,
   * returns 0 without clearing queued events so no events are lost.
   */
  size_t drainEvents(warehouse::ui::WarehouseUiEvent* out, size_t maxEvents);
  int32_t pendingEventCount() const;
  void clearEvents();

private:
  void refreshCommandViewLocked();

  int32_t slot_ = -1;
  double viewportWidth_ = kLogicalWidth;
  double viewportHeight_ = kLogicalHeight;
  bool usingDirectView_ = false;
  bool animationPaused_ = false;
  warehouse::ui::WarehouseRenderCommandView currentView_{};
  std::unique_ptr<warehouse::ui::WarehouseOwnedCommandBuffer> fallbackBuffer_;
};

} // namespace hydra::native_ui

#endif /* HYDRA_NATIVE_EDITOR_H */
