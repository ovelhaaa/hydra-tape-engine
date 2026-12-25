#ifndef HYDRA_NATIVE_PREVIEW_HOST_H
#define HYDRA_NATIVE_PREVIEW_HOST_H

#include "../vstgui/HydraNativeView.h"

#include "vstgui/lib/cframe.h"
#include "vstgui/lib/cvstguitimer.h"
#include "vstgui/standalone/include/helpers/appdelegate.h"
#include "vstgui/standalone/include/helpers/windowcontroller.h"
#include "vstgui/standalone/include/iwindow.h"

#include <cstdint>
#include <memory>
#include <string>

namespace hydra::native_preview {

/**
 * Window controller for the standalone HYDRA Native Preview desktop window.
 *
 * Manages:
 *  - Proportional aspect-ratio resize constraints (1200:760)
 *  - Dynamic view resizing
 *  - Window focus-loss cancellation of active pointer drags
 *  - Clean resource teardown and application quit on window close
 */
class HydraPreviewWindowController : public VSTGUI::Standalone::WindowControllerAdapter {
public:
  static constexpr double kLogicalWidth = 1200.0;
  static constexpr double kLogicalHeight = 760.0;
  static constexpr double kAspectRatio = kLogicalWidth / kLogicalHeight;
  static constexpr double kMinWidth = 750.0;
  static constexpr double kMinHeight = 475.0;
  static constexpr double kMaxWidth = 2400.0;
  static constexpr double kMaxHeight = 1520.0;

  explicit HydraPreviewWindowController(
      std::string fontDirectory,
      bool enableAnimation = true);
  ~HydraPreviewWindowController() override;

  VSTGUI::CPoint constraintSize(
      const VSTGUI::Standalone::IWindow& window,
      const VSTGUI::CPoint& newSize) override;

  void onSizeChanged(
      const VSTGUI::Standalone::IWindow& window,
      const VSTGUI::CPoint& newSize) override;

  void onSetContentView(
      VSTGUI::Standalone::IWindow& window,
      const VSTGUI::SharedPointer<VSTGUI::CFrame>& contentView) override;

  void onDeactivated(const VSTGUI::Standalone::IWindow& window) override;
  void onClosed(const VSTGUI::Standalone::IWindow& window) override;

  hydra::native_ui::HydraNativeView* nativeView() noexcept { return nativeView_; }

private:
  std::string fontDirectory_;
  bool enableAnimation_ = true;
  VSTGUI::SharedPointer<VSTGUI::CFrame> frame_{};
  hydra::native_ui::HydraNativeView* nativeView_ = nullptr; // Owned by CFrame while attached
};

/**
 * VSTGUI Standalone Application Delegate launching `HydraNativePreview`.
 *
 * Supported optional command-line flags (for automated desktop/Xvfb testing):
 *   --auto-close-ms <N>   Close window and exit cleanly after N milliseconds
 *   --width <W>           Initial window width in logical points (default 1200)
 *   --height <H>          Initial window height in logical points (default 760)
 *   --no-anim             Disable continuous mechanical reel animation timer
 */
class HydraPreviewAppDelegate : public VSTGUI::Standalone::Application::DelegateAdapter {
public:
  HydraPreviewAppDelegate();
  ~HydraPreviewAppDelegate() override;

  void finishLaunching() override;
  void onQuit() override;

private:
  static std::string resolveBundledFontDirectory();

  VSTGUI::Standalone::WindowPtr window_{};
  std::shared_ptr<HydraPreviewWindowController> windowController_{};
  VSTGUI::SharedPointer<VSTGUI::CVSTGUITimer> autoCloseTimer_{};
};

} // namespace hydra::native_preview

#endif /* HYDRA_NATIVE_PREVIEW_HOST_H */
