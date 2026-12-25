/**
 * HYDRA Magnetic Tape Echo — Standalone Native VSTGUI Preview Entrypoint
 *
 * Uses VSTGUI Standalone's native desktop application framework (GDK/X11 on
 * Linux, Win32 on Windows, Cocoa on macOS) to open the real GeaStack-compiled
 * HYDRA editor with live vector rendering, pointer interaction, and mechanical
 * tape transport animation — completely independent of any DAW, WebView, or
 * JavaScript runtime.
 */

#include "NativePreviewHost.h"

#include "vstgui/standalone/include/appinit.h"

#include <memory>

namespace {

static VSTGUI::Standalone::Application::Init gHydraPreviewInit(
    std::make_unique<hydra::native_preview::HydraPreviewAppDelegate>());

} // namespace
