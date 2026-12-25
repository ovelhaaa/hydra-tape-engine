#include "NativePreviewHost.h"

#include "vstgui/standalone/include/iapplication.h"

#if defined(__linux__)
#include "vstgui/lib/platform/linux/cairographicscontext.h"
#include "vstgui/lib/platform/linux/linuxfactory.h"
#include <cairo/cairo.h>
#include <climits>
#include <unistd.h>
#elif defined(_WIN32)
#include <windows.h>
#endif

#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <filesystem>

namespace hydra::native_preview {

using namespace VSTGUI;
using namespace VSTGUI::Standalone;

namespace {

std::filesystem::path currentExecutableDir() {
#if defined(__linux__)
  char buf[PATH_MAX];
  const ssize_t len = ::readlink("/proc/self/exe", buf, sizeof(buf) - 1);
  if (len > 0) {
    buf[len] = '\0';
    return std::filesystem::path(buf).parent_path();
  }
#elif defined(_WIN32)
  wchar_t buf[MAX_PATH];
  const DWORD len = GetModuleFileNameW(nullptr, buf, MAX_PATH);
  if (len > 0 && len < MAX_PATH) {
    return std::filesystem::path(buf).parent_path();
  }
#endif
  return std::filesystem::current_path();
}

} // namespace

HydraPreviewWindowController::HydraPreviewWindowController(
    std::string fontDirectory,
    bool enableAnimation)
    : fontDirectory_(std::move(fontDirectory)),
      enableAnimation_(enableAnimation) {}

HydraPreviewWindowController::~HydraPreviewWindowController() {
  nativeView_ = nullptr;
  frame_ = nullptr;
}

CPoint HydraPreviewWindowController::constraintSize(
    const IWindow& /*window*/, const CPoint& newSize) {
  double w = std::clamp(static_cast<double>(newSize.x), kMinWidth, kMaxWidth);
  double h = std::round(w / kAspectRatio);
  if (h < kMinHeight) {
    h = kMinHeight;
    w = std::round(h * kAspectRatio);
  } else if (h > kMaxHeight) {
    h = kMaxHeight;
    w = std::round(h * kAspectRatio);
  }
  return CPoint(static_cast<CCoord>(w), static_cast<CCoord>(h));
}

void HydraPreviewWindowController::onSizeChanged(
    const IWindow& /*window*/, const CPoint& newSize) {
  if (!frame_) return;
  const CRect vr(0.0, 0.0, newSize.x, newSize.y);
  frame_->setSize(vr.getWidth(), vr.getHeight());
  if (nativeView_) {
    nativeView_->setViewSize(vr);
    nativeView_->requestFullRepaint();
  }
}

void HydraPreviewWindowController::onSetContentView(
    IWindow& /*window*/, const SharedPointer<CFrame>& contentView) {
  frame_ = contentView;
  nativeView_ = nullptr;
  if (!frame_) return;

  const CRect vr(0.0, 0.0, frame_->getWidth(), frame_->getHeight());
  auto* view = new hydra::native_ui::HydraNativeView(vr, nullptr, fontDirectory_);
  view->setAnimationTimerEnabled(enableAnimation_);
  frame_->addView(view);
  nativeView_ = view;
  nativeView_->requestFullRepaint();
}

void HydraPreviewWindowController::onDeactivated(const IWindow& /*window*/) {
  if (nativeView_) {
    nativeView_->handleWindowFocusLost();
  }
}

void HydraPreviewWindowController::onClosed(const IWindow& /*window*/) {
  if (nativeView_) {
    nativeView_->setAnimationTimerEnabled(false);
    nativeView_->handleWindowFocusLost();
  }
  nativeView_ = nullptr;
  if (frame_) {
    frame_->removeAll(true);
    frame_ = nullptr;
  }
  IApplication::instance().quit();
}

HydraPreviewAppDelegate::HydraPreviewAppDelegate()
    : DelegateAdapter(Application::Info{
          "Warehouse Plugins — HYDRA Native Preview",
          "0.2.0",
          "com.warehouseplugins.hydra.nativepreview"}) {}

HydraPreviewAppDelegate::~HydraPreviewAppDelegate() {
  if (autoCloseTimer_) {
    autoCloseTimer_->stop();
    autoCloseTimer_ = nullptr;
  }
}

std::string HydraPreviewAppDelegate::resolveBundledFontDirectory() {
  std::error_code ec;
  const auto exeDir = currentExecutableDir();
  const std::filesystem::path candidates[] = {
      exeDir / "Resources" / "Fonts",
      exeDir / ".." / "Resources" / "Fonts",
      std::filesystem::current_path() / "ui" / "native" / "resources" / "fonts",
  };
  for (const auto& cand : candidates) {
    if (std::filesystem::exists(cand, ec) && std::filesystem::is_directory(cand, ec)) {
      return cand.string();
    }
  }
  return {};
}

void HydraPreviewAppDelegate::finishLaunching() {
  double initialW = HydraPreviewWindowController::kLogicalWidth;
  double initialH = HydraPreviewWindowController::kLogicalHeight;
  int32_t autoCloseMs = 0;
  bool enableAnim = true;

  if (const char* envClose = std::getenv("HYDRA_PREVIEW_AUTO_CLOSE_MS")) {
    autoCloseMs = std::max(0, std::atoi(envClose));
  }
  if (const char* envW = std::getenv("HYDRA_PREVIEW_WIDTH")) {
    const double w = std::atof(envW);
    if (w >= HydraPreviewWindowController::kMinWidth &&
        w <= HydraPreviewWindowController::kMaxWidth) {
      initialW = w;
      initialH = std::round(w / HydraPreviewWindowController::kAspectRatio);
    }
  }
  if (const char* envH = std::getenv("HYDRA_PREVIEW_HEIGHT")) {
    const double h = std::atof(envH);
    if (h >= HydraPreviewWindowController::kMinHeight &&
        h <= HydraPreviewWindowController::kMaxHeight) {
      initialH = h;
    }
  }
  if (const char* envNoAnim = std::getenv("HYDRA_PREVIEW_NO_ANIM")) {
    if (envNoAnim[0] == '1') enableAnim = false;
  }

  const auto& args = IApplication::instance().getCommandLineArguments();
  for (size_t i = 1; i < args.size(); ++i) {
    const std::string& arg = args[i].getString();
    if (arg == "--auto-close-ms" && i + 1 < args.size()) {
      autoCloseMs = std::max(0, std::atoi(args[++i].data()));
    } else if (arg == "--width" && i + 1 < args.size()) {
      const double w = std::atof(args[++i].data());
      if (w >= HydraPreviewWindowController::kMinWidth &&
          w <= HydraPreviewWindowController::kMaxWidth) {
        initialW = w;
        initialH = std::round(w / HydraPreviewWindowController::kAspectRatio);
      }
    } else if (arg == "--height" && i + 1 < args.size()) {
      const double h = std::atof(args[++i].data());
      if (h >= HydraPreviewWindowController::kMinHeight &&
          h <= HydraPreviewWindowController::kMaxHeight) {
        initialH = h;
      }
    } else if (arg == "--no-anim") {
      enableAnim = false;
    }
  }

  const std::string fontDir = resolveBundledFontDirectory();
  windowController_ = std::make_shared<HydraPreviewWindowController>(fontDir, enableAnim);

  WindowConfiguration config{};
  config.type = WindowType::Document;
  config.style.border().close().size().centered();
  config.size = CPoint(static_cast<CCoord>(initialW), static_cast<CCoord>(initialH));
  config.title = "Warehouse Plugins — HYDRA Native Preview";

  window_ = IApplication::instance().createWindow(config, windowController_);
  if (!window_) {
    std::fprintf(stderr, "[HydraNativePreview] FATAL: Failed to create native VSTGUI window.\n");
    IApplication::instance().quit();
    return;
  }

  auto frame = makeOwned<CFrame>(
      CRect(0.0, 0.0, config.size.x, config.size.y),
      nullptr);
  window_->setContentView(frame);
  window_->show();

  if (autoCloseMs > 0) {
    autoCloseTimer_ = makeOwned<CVSTGUITimer>(
        [this](CVSTGUITimer* t) {
          if (t) t->stop();
          if (window_) {
            window_->close();
          } else {
            IApplication::instance().quit();
          }
        },
        static_cast<uint32_t>(autoCloseMs),
        true);
  }
}

void HydraPreviewAppDelegate::onQuit() {
  if (autoCloseTimer_) {
    autoCloseTimer_->stop();
    autoCloseTimer_ = nullptr;
  }
  window_.reset();
  windowController_.reset();
#if defined(__linux__)
  // Upstream VSTGUI4 Linux safety guard (from MORSE): finish active Cairo
  // device before final XCB teardown to avoid stale Cairo XCB screen state.
  if (auto* linuxFactory = VSTGUI::getPlatformFactory().asLinuxFactory()) {
    auto dev = std::dynamic_pointer_cast<VSTGUI::CairoGraphicsDevice>(
        linuxFactory->getCairoGraphicsDeviceFactory().getDeviceForScreen(0));
    if (dev && dev->get()) {
      cairo_device_finish(dev->get());
    }
  }
#endif
}

} // namespace hydra::native_preview
