/**
 * Warehouse Plugin Test Bench — Real Native VST3 GUI Editor Host
 *
 * Hosts the real compiled plugin's IPlugView inside a real OS window:
 *   - Windows x64: real Win32 HWND + PrintWindow/BitBlt client-area capture +
 *     targeted Win32 mouse/wheel/keyboard messages to the embedded VSTGUI child.
 *   - Linux x64: real X11 Window + Steinberg::Linux::IRunLoop (poll() FD loop +
 *     monotonic timer dispatch) + XGetImage client-area capture + targeted
 *     XSendEvent input to the embedded VSTGUI child window (compatible with Xvfb).
 *
 * Never substitutes standalone preview hosts or synthetic images. If no native
 * display/GUI subsystem is available, reports TestStatus::Blocked honestly.
 */

#ifndef WAREHOUSE_TEST_BENCH_PLUGIN_EDITOR_HOST_H
#define WAREHOUSE_TEST_BENCH_PLUGIN_EDITOR_HOST_H

#include "PluginInstance.h"
#include "PluginProfile.h"
#include "PngWriter.h"
#include "TestBenchTypes.h"

#include "pluginterfaces/gui/iplugview.h"

#include <cstdint>
#include <filesystem>
#include <memory>
#include <string>
#include <vector>

namespace warehouse::testbench {

class NativeEditorSession {
 public:
  NativeEditorSession();
  ~NativeEditorSession();

  NativeEditorSession(const NativeEditorSession&) = delete;
  NativeEditorSession& operator=(const NativeEditorSession&) = delete;

  static bool isDisplayAvailable(std::string* outReason = nullptr);

  bool open(PluginInstance& instance, std::string& outError);
  void close();

  bool isOpen() const noexcept;
  int32_t width() const noexcept;
  int32_t height() const noexcept;
  Steinberg::IPlugView* view() const noexcept;

  void setRejectHostResize(bool reject) noexcept;
  int32_t hostResizeRequestCount() const noexcept;

  void pumpEventsMs(int32_t milliseconds);

  // Targeted native input injection in logical default-scale coordinates
  void clickAt(double logicalX, double logicalY, double scaleFactor = 1.0);
  void doubleClickAt(double logicalX, double logicalY, double scaleFactor = 1.0);
  void dragFromTo(
      double logicalX0, double logicalY0,
      double logicalX1, double logicalY1,
      bool shiftHeld = false,
      int steps = 10,
      double scaleFactor = 1.0);
  void wheelAt(double logicalX, double logicalY, int deltaDetents, double scaleFactor = 1.0);
  void typeText(const std::string& asciiText);
  void pressKeyEnter();
  void pressKeyEscape();

  // Real client-area pixel capture
  bool captureClientArea(RgbaImage& outImage, std::string* outError = nullptr);

 private:
  struct Impl;
  std::unique_ptr<Impl> impl_;
};

class GuiTestRunner {
 public:
  static void runAll(
      const RunConfig& config,
      const PluginModuleLoader& loader,
      const PluginProfile& profile,
      const std::filesystem::path& screenshotsDir,
      TestBenchReport& report);
};

} // namespace warehouse::testbench

#endif /* WAREHOUSE_TEST_BENCH_PLUGIN_EDITOR_HOST_H */
