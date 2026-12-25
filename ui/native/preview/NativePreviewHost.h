/**
 * HYDRA — Standalone Native Preview Application Delegate
 */

#ifndef HYDRA_NATIVE_PREVIEW_HOST_H
#define HYDRA_NATIVE_PREVIEW_HOST_H

#include "../vstgui/HydraNativeView.h"

#include "vstgui/standalone/include/helpers/appdelegate.h"
#include "vstgui/standalone/include/helpers/windowcontroller.h"
#include "vstgui/standalone/include/iwindow.h"

#include <string>

namespace hydra::native_ui {

class HydraNativePreviewApp;

class HydraPreviewWindowController : public VSTGUI::Standalone::WindowControllerAdapter {
 public:
  HydraPreviewWindowController(HydraNativeView* view, HydraNativePreviewApp& app)
      : view_(view), app_(app) {}

  void onSizeChanged(
      const VSTGUI::Standalone::IWindow& window,
      const VSTGUI::CPoint& newSize) override;
  void onActivated(const VSTGUI::Standalone::IWindow& window) override;
  void onDeactivated(const VSTGUI::Standalone::IWindow& window) override;
  void onShow(const VSTGUI::Standalone::IWindow& window) override;
  void onHide(const VSTGUI::Standalone::IWindow& window) override;
  void onClosed(const VSTGUI::Standalone::IWindow& window) override;

 private:
  HydraNativeView* view_ = nullptr;
  HydraNativePreviewApp& app_;
};

class HydraNativePreviewApp : public VSTGUI::Standalone::Application::DelegateAdapter {
 public:
  HydraNativePreviewApp();
  ~HydraNativePreviewApp() override;

  void finishLaunching() override;
  void onQuit() override;
  bool canQuit() override { return true; }

 private:
  void parseRuntimeOptions();
  void writeDiagnosticReport(bool shutdownCompleted, int exitStatus);
  void reportFatalError(const std::string& message);

  VSTGUI::Standalone::WindowPtr window_;
  VSTGUI::SharedPointer<HydraNativeView> nativeView_;
  VSTGUI::SharedPointer<VSTGUI::CVSTGUITimer> autoCloseTimer_;
  VSTGUI::SharedPointer<VSTGUI::CVSTGUITimer> screenshotTimer_;

  std::string diagReportPath_;
  std::string screenshotPath_;
  std::string fontDir_;
  uint32_t autoCloseMs_ = 0;
  double requestedScale_ = 0.0;
  double windowWidth_ = 1200.0;
  double windowHeight_ = 760.0;

  bool nativeRuntimeInitialized_ = false;
  bool windowCreated_ = false;
  bool editorInitialized_ = false;
  bool rendererInitialized_ = false;
  bool diagWritten_ = false;
  int exitStatus_ = 0;
};

} // namespace hydra::native_ui

#endif /* HYDRA_NATIVE_PREVIEW_HOST_H */
