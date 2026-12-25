/**
 * HYDRA — Standalone Native Preview Application Delegate
 */

#include "NativePreviewHost.h"
#include "../vstgui/WarehouseVstguiPlatform.h"

#include "vstgui/lib/cbitmap.h"
#include "vstgui/lib/coffscreencontext.h"
#include "vstgui/lib/cframe.h"
#include "vstgui/lib/platform/platformfactory.h"
#include "vstgui/standalone/include/iapplication.h"

#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <filesystem>
#include <fstream>
#include <sstream>
#include <string>

#if defined(__linux__)
#include <cairo/cairo.h>
#include "vstgui/lib/platform/linux/cairobitmap.h"
#elif defined(_WIN32)
#include <windows.h>
#endif

namespace hydra::native_ui {

namespace {

std::string getEnvString(const char* name) {
  if (!name) return {};
#if defined(_WIN32)
  const int wNameLen = MultiByteToWideChar(CP_UTF8, 0, name, -1, nullptr, 0);
  if (wNameLen <= 0) return {};
  std::wstring wName(static_cast<size_t>(wNameLen - 1), L'\0');
  MultiByteToWideChar(CP_UTF8, 0, name, -1, wName.data(), wNameLen);
  const DWORD needed = GetEnvironmentVariableW(wName.c_str(), nullptr, 0);
  if (needed == 0) return {};
  std::wstring wVal(needed, L'\0');
  const DWORD written = GetEnvironmentVariableW(wName.c_str(), wVal.data(), needed);
  if (written == 0) return {};
  wVal.resize(written);
  const int u8Len = WideCharToMultiByte(
      CP_UTF8, 0, wVal.data(), static_cast<int>(wVal.size()), nullptr, 0, nullptr, nullptr);
  if (u8Len <= 0) return {};
  std::string utf8(static_cast<size_t>(u8Len), '\0');
  WideCharToMultiByte(
      CP_UTF8, 0, wVal.data(), static_cast<int>(wVal.size()), utf8.data(), u8Len, nullptr, nullptr);
  return utf8;
#else
  const char* val = std::getenv(name);
  return val ? std::string(val) : std::string();
#endif
}

std::string jsonEscape(const std::string& s) {
  std::string out;
  out.reserve(s.size() + 8);
  for (unsigned char c : s) {
    switch (c) {
      case '"': out += "\\\""; break;
      case '\\': out += "\\\\"; break;
      case '\b': out += "\\b"; break;
      case '\f': out += "\\f"; break;
      case '\n': out += "\\n"; break;
      case '\r': out += "\\r"; break;
      case '\t': out += "\\t"; break;
      default:
        if (c < 0x20) {
          char buf[8];
          std::snprintf(buf, sizeof(buf), "\\u%04x", static_cast<unsigned>(c));
          out += buf;
        } else {
          out.push_back(static_cast<char>(c));
        }
        break;
    }
  }
  return out;
}

const char* currentPlatformName() {
#if defined(_WIN32)
  return "windows-x64";
#elif defined(__APPLE__)
  return "macos";
#elif defined(__linux__)
  return "linux-x64";
#else
  return "unknown";
#endif
}

void computeInitialWindowSize(double requestedScale, double& outW, double& outH) {
  constexpr double kBaseW = HydraNativeEditor::kLogicalWidth;
  constexpr double kBaseH = HydraNativeEditor::kLogicalHeight;
  constexpr double kMinScale = 0.75;
  constexpr double kMaxScale = 2.0;

  if (requestedScale > 0.0) {
    const double s = std::clamp(requestedScale, kMinScale, kMaxScale);
    outW = std::round(kBaseW * s);
    outH = std::round(kBaseH * s);
    return;
  }

  double scale = 1.0;
#if defined(_WIN32)
  RECT workArea{};
  if (SystemParametersInfoW(SPI_GETWORKAREA, 0, &workArea, 0) != 0) {
    double dpiScale = 1.0;
    if (HMODULE user32 = GetModuleHandleW(L"user32.dll")) {
      using GetDpiForSystemFn = UINT(WINAPI*)();
      if (auto* fn = reinterpret_cast<GetDpiForSystemFn>(
              GetProcAddress(user32, "GetDpiForSystem"))) {
        const UINT dpi = fn();
        if (dpi >= 96 && dpi <= 480) {
          dpiScale = static_cast<double>(dpi) / 96.0;
        }
      }
    }
    const double availW = std::max(640.0, static_cast<double>(workArea.right - workArea.left) / dpiScale - 24.0);
    const double availH = std::max(480.0, static_cast<double>(workArea.bottom - workArea.top) / dpiScale - 56.0);
    const double fitScale = std::min((availW * 0.96) / kBaseW, (availH * 0.96) / kBaseH);
    if (fitScale < 1.0) {
      scale = std::clamp(fitScale, kMinScale, 1.0);
    }
  }
#endif

  outW = std::round(kBaseW * scale);
  outH = std::round(kBaseH * scale);
}

bool saveOffscreenPng(
    HydraNativeView* view,
    const std::string& pngPath,
    double width,
    double height) {
  if (!view || pngPath.empty()) return false;
  auto offscreen = VSTGUI::COffscreenContext::create(VSTGUI::CPoint(width, height), 1.0);
  if (!offscreen) return false;
  const VSTGUI::CRect rect(0.0, 0.0, width, height);
  offscreen->beginDraw();
  view->renderer().render(offscreen.get(), view->editor().commands(), rect, rect);
  offscreen->endDraw();

  auto* bmp = offscreen->getBitmap();
  if (!bmp || !bmp->getPlatformBitmap()) return false;

  const auto outFsPath = warehouse::vstgui_backend::utf8ToPath(pngPath);
  if (outFsPath.has_parent_path()) {
    std::error_code ec;
    std::filesystem::create_directories(outFsPath.parent_path(), ec);
  }

#if defined(__linux__)
  if (auto cairoBmp = bmp->getPlatformBitmap().cast<VSTGUI::Cairo::Bitmap>()) {
    if (cairo_surface_t* surface = cairoBmp->getSurface()) {
      return cairo_surface_write_to_png(surface, pngPath.c_str()) == CAIRO_STATUS_SUCCESS;
    }
  }
#endif
  auto pngData = VSTGUI::getPlatformFactory().createBitmapMemoryPNGRepresentation(
      bmp->getPlatformBitmap());
  if (pngData.empty()) return false;
  std::ofstream out(outFsPath, std::ios::binary);
  if (!out) return false;
  out.write(reinterpret_cast<const char*>(pngData.data()), static_cast<std::streamsize>(pngData.size()));
  return out.good();
}

} // namespace

void HydraPreviewWindowController::onSizeChanged(
    const VSTGUI::Standalone::IWindow& /*window*/,
    const VSTGUI::CPoint& newSize) {
  if (view_) {
    view_->setViewSize(VSTGUI::CRect(0.0, 0.0, newSize.x, newSize.y), true);
    view_->setMouseableArea(view_->getViewSize());
    view_->invalid();
  }
}

void HydraPreviewWindowController::onActivated(const VSTGUI::Standalone::IWindow& /*window*/) {
  if (view_) view_->setWindowVisible(true);
}

void HydraPreviewWindowController::onDeactivated(const VSTGUI::Standalone::IWindow& /*window*/) {
  if (view_) view_->handleWindowFocusLost();
}

void HydraPreviewWindowController::onShow(const VSTGUI::Standalone::IWindow& /*window*/) {
  if (view_) view_->setWindowVisible(true);
}

void HydraPreviewWindowController::onHide(const VSTGUI::Standalone::IWindow& /*window*/) {
  if (view_) {
    view_->handleWindowFocusLost();
    view_->setWindowVisible(false);
  }
}

void HydraPreviewWindowController::onClosed(const VSTGUI::Standalone::IWindow& /*window*/) {
  if (view_) {
    view_->handleWindowFocusLost();
    view_->setWindowVisible(false);
  }
  // The GDK standalone loop exits VSTGUI without calling the delegate's onQuit.
  // Release the editor before static GeaStack storage is destroyed.
  view_ = nullptr;
#if defined(__linux__)
  app_.onQuit();
#endif
  VSTGUI::Standalone::IApplication::instance().quit();
}

HydraNativePreviewApp::HydraNativePreviewApp()
    : VSTGUI::Standalone::Application::DelegateAdapter({
          "Warehouse Plugins — HYDRA",
          "0.2.1",
          "com.warehouseplugins.hydra.nativepreview",
      }) {}

HydraNativePreviewApp::~HydraNativePreviewApp() {
  if (autoCloseTimer_) {
    autoCloseTimer_->stop();
    autoCloseTimer_ = nullptr;
  }
  if (screenshotTimer_) {
    screenshotTimer_->stop();
    screenshotTimer_ = nullptr;
  }
}

void HydraNativePreviewApp::parseRuntimeOptions() {
  if (const std::string envClose = getEnvString("HYDRA_PREVIEW_AUTO_CLOSE_MS"); !envClose.empty()) {
    const long ms = std::strtol(envClose.c_str(), nullptr, 10);
    if (ms > 0 && ms <= 120000) autoCloseMs_ = static_cast<uint32_t>(ms);
  }
  if (const std::string envDiag = getEnvString("HYDRA_PREVIEW_DIAG_REPORT"); !envDiag.empty()) {
    diagReportPath_ = envDiag;
  }
  if (const std::string envShot = getEnvString("HYDRA_PREVIEW_SCREENSHOT"); !envShot.empty()) {
    screenshotPath_ = envShot;
  }

  const auto& args = VSTGUI::Standalone::IApplication::instance().getCommandLineArguments();
  for (size_t i = 0; i < args.size(); ++i) {
    const std::string& arg = args[i].getString();
    if ((arg == "--auto-close-ms" || arg == "-auto-close-ms") && i + 1 < args.size()) {
      const long ms = std::strtol(args[++i].getString().c_str(), nullptr, 10);
      if (ms > 0 && ms <= 120000) autoCloseMs_ = static_cast<uint32_t>(ms);
    } else if (arg == "--diag-report" && i + 1 < args.size()) {
      diagReportPath_ = args[++i].getString();
    } else if (arg == "--screenshot" && i + 1 < args.size()) {
      screenshotPath_ = args[++i].getString();
    } else if (arg == "--scale" && i + 1 < args.size()) {
      requestedScale_ = std::strtod(args[++i].getString().c_str(), nullptr);
    } else if (arg == "--fonts-dir" && i + 1 < args.size()) {
      fontDir_ = args[++i].getString();
    }
  }
}

void HydraNativePreviewApp::reportFatalError(const std::string& message) {
  exitStatus_ = 1;
  std::fprintf(stderr, "[HydraNativePreview] FATAL: %s\n", message.c_str());
  if (!diagWritten_) writeDiagnosticReport(true, exitStatus_);

#if defined(_WIN32)
  if (autoCloseMs_ == 0 && diagReportPath_.empty()) {
    const std::wstring wMsg = warehouse::vstgui_backend::utf8ToPath(message).wstring();
    MessageBoxW(
        nullptr,
        wMsg.c_str(),
        L"Warehouse Plugins — HYDRA Native Preview",
        MB_OK | MB_ICONERROR);
  }
#endif
}

void HydraNativePreviewApp::writeDiagnosticReport(bool shutdownCompleted, int exitStatus) {
  if (diagReportPath_.empty()) return;
  const auto outPath = warehouse::vstgui_backend::utf8ToPath(diagReportPath_);
  if (outPath.has_parent_path()) {
    std::error_code ec;
    std::filesystem::create_directories(outPath.parent_path(), ec);
  }

  uint64_t framesRendered = 0;
  uint64_t animationTicks = 0;
  int32_t commandsSubmitted = 0;
  uint64_t invalidCommandCount = 0;
  std::string resolvedSans;
  std::string resolvedMono;
  bool usingBundledSans = false;
  bool usingBundledMono = false;
  std::vector<std::string> fontFiles;
  std::string regFontDir = fontDir_;

  if (nativeView_) {
    framesRendered = nativeView_->framesRendered();
    animationTicks = nativeView_->animationTicks();
    commandsSubmitted = nativeView_->lastRenderStats().drawnCommands;
    if (commandsSubmitted == 0 && nativeView_->editor().isInitialized()) {
      commandsSubmitted = nativeView_->editor().commands().commandCount;
    }
    invalidCommandCount = nativeView_->totalInvalidCommands();
    auto& fc = nativeView_->renderer().fontCache();
    resolvedSans = fc.resolvedSansFamily();
    resolvedMono = fc.resolvedMonoFamily();
    usingBundledSans = fc.isUsingBundledSans();
    usingBundledMono = fc.isUsingBundledMono();
    fontFiles = fc.discoveredFontFiles();
    if (!fc.registeredFontDirectory().empty()) regFontDir = fc.registeredFontDirectory();
  }

  std::ostringstream js;
  js << "{\n";
  js << "  \"manufacturer\": \"Warehouse Plugins\",\n";
  js << "  \"product\": \"HYDRA Magnetic Tape Echo\",\n";
  js << "  \"application\": \"HydraNativePreview\",\n";
  js << "  \"version\": \"0.2.1\",\n";
  js << "  \"platform\": \"" << currentPlatformName() << "\",\n";
  js << "  \"nativeRuntimeInitialized\": " << (nativeRuntimeInitialized_ ? "true" : "false") << ",\n";
  js << "  \"windowCreated\": " << (windowCreated_ ? "true" : "false") << ",\n";
  js << "  \"editorInitialized\": " << (editorInitialized_ ? "true" : "false") << ",\n";
  js << "  \"rendererInitialized\": " << (rendererInitialized_ ? "true" : "false") << ",\n";
  js << "  \"firstFrameRendered\": " << (framesRendered > 0 ? "true" : "false") << ",\n";
  js << "  \"framesRendered\": " << framesRendered << ",\n";
  js << "  \"commandsSubmitted\": " << commandsSubmitted << ",\n";
  js << "  \"invalidCommandCount\": " << invalidCommandCount << ",\n";
  js << "  \"fontDirectory\": \"" << jsonEscape(regFontDir) << "\",\n";
  js << "  \"fontResourcesDiscovered\": [";
  for (size_t i = 0; i < fontFiles.size(); ++i) {
    if (i > 0) js << ", ";
    js << "\"" << jsonEscape(fontFiles[i]) << "\"";
  }
  js << "],\n";
  js << "  \"resolvedSansFont\": \"" << jsonEscape(resolvedSans) << "\",\n";
  js << "  \"resolvedMonoFont\": \"" << jsonEscape(resolvedMono) << "\",\n";
  js << "  \"usingBundledSans\": " << (usingBundledSans ? "true" : "false") << ",\n";
  js << "  \"usingBundledMono\": " << (usingBundledMono ? "true" : "false") << ",\n";
  js << "  \"animationTicks\": " << animationTicks << ",\n";
  js << "  \"windowWidth\": " << static_cast<int>(std::round(windowWidth_)) << ",\n";
  js << "  \"windowHeight\": " << static_cast<int>(std::round(windowHeight_)) << ",\n";
  js << "  \"shutdownCompleted\": " << (shutdownCompleted ? "true" : "false") << ",\n";
  js << "  \"exitStatus\": " << exitStatus << "\n";
  js << "}\n";

  std::ofstream out(outPath, std::ios::binary | std::ios::trunc);
  if (out) {
    const std::string payload = js.str();
    out.write(payload.data(), static_cast<std::streamsize>(payload.size()));
    out.flush();
    diagWritten_ = true;
  }
}

void HydraNativePreviewApp::finishLaunching() {
  nativeRuntimeInitialized_ = true;
  parseRuntimeOptions();

  if (fontDir_.empty()) {
    fontDir_ = warehouse::vstgui_backend::findBundledFontDirectory();
  }

  computeInitialWindowSize(requestedScale_, windowWidth_, windowHeight_);

  VSTGUI::Standalone::WindowConfiguration config;
  config.type = VSTGUI::Standalone::WindowType::Document;
  config.title = "Warehouse Plugins — HYDRA";
  config.size = VSTGUI::CPoint(windowWidth_, windowHeight_);
  config.style.border().close().size().centered();

  auto view = VSTGUI::makeOwned<HydraNativeView>(
      VSTGUI::CRect(0.0, 0.0, windowWidth_, windowHeight_), fontDir_);
  nativeView_ = view;
  editorInitialized_ = nativeView_->isEditorReady();
  rendererInitialized_ = true;

  if (!editorInitialized_) {
    reportFatalError("Failed to initialize GeaStack HYDRA native editor runtime.");
    VSTGUI::Standalone::IApplication::instance().quit();
    return;
  }

  nativeView_->editor().renderFrame();

  auto controller = std::make_shared<HydraPreviewWindowController>(nativeView_.get(), *this);
  window_ = VSTGUI::Standalone::IApplication::instance().createWindow(config, controller);
  if (!window_) {
    reportFatalError("Failed to create native desktop window.");
    VSTGUI::Standalone::IApplication::instance().quit();
    return;
  }
  windowCreated_ = true;

  // The standalone window owns a CFrame. Retain the view separately until
  // onQuit has read the final frame counters, even after the frame closes.
  auto frame = VSTGUI::makeOwned<VSTGUI::CFrame>(
      VSTGUI::CRect(0, 0, windowWidth_, windowHeight_), nullptr);
  if (!frame->addView(view.get())) {
    reportFatalError("Failed to attach HYDRA view to the preview frame.");
    VSTGUI::Standalone::IApplication::instance().quit();
    return;
  }
  view->remember(); // addView takes ownership of one reference.
  window_->setContentView(frame);
  window_->show();
  nativeView_->invalid();

  if (!screenshotPath_.empty()) {
    const std::string shotPath = screenshotPath_;
    screenshotTimer_ = VSTGUI::makeOwned<VSTGUI::CVSTGUITimer>(
        [this, shotPath](VSTGUI::CVSTGUITimer* timer) {
          timer->stop();
          if (nativeView_) {
            saveOffscreenPng(nativeView_.get(), shotPath, windowWidth_, windowHeight_);
          }
        },
        300u,
        true);
  }

  if (autoCloseMs_ > 0) {
    autoCloseTimer_ = VSTGUI::makeOwned<VSTGUI::CVSTGUITimer>(
        [this](VSTGUI::CVSTGUITimer* timer) {
          timer->stop();
          if (auto window = window_) {
            window->close();
          } else {
            VSTGUI::Standalone::IApplication::instance().quit();
          }
        },
        autoCloseMs_,
        true);
  }
}

void HydraNativePreviewApp::onQuit() {
  if (autoCloseTimer_) {
    autoCloseTimer_->stop();
    autoCloseTimer_ = nullptr;
  }
  if (screenshotTimer_) {
    screenshotTimer_->stop();
    screenshotTimer_ = nullptr;
  }
  writeDiagnosticReport(true, exitStatus_);
  nativeView_ = nullptr;
  window_ = nullptr;
}

} // namespace hydra::native_ui
