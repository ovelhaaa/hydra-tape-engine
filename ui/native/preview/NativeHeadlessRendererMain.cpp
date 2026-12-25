/**
 * HYDRA Magnetic Tape Echo — Headless / Offscreen Native VSTGUI Renderer
 *
 * Renders the real GeaStack-compiled HYDRA editor (and optional 13-opcode
 * graphical parity fixture) through `WarehouseVstguiRenderer` into a real
 * `VSTGUI::COffscreenContext` without requiring an X11 display server, DAW,
 * or browser runtime, and exports real PNG images + JSON metrics.
 */

#include "../common/HydraNativeEditor.h"
#include "../common/WarehouseRenderCommandReader.h"
#include "../vstgui/WarehouseVstguiRenderer.h"

#include "vstgui/lib/cbitmap.h"
#include "vstgui/lib/coffscreencontext.h"
#include "vstgui/lib/platform/platformfactory.h"
#include "vstgui/lib/vstguiinit.h"

#include <chrono>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <filesystem>
#include <fstream>
#include <string>
#include <vector>

namespace {

using namespace VSTGUI;
using namespace warehouse::ui;
using namespace warehouse::vstgui_backend;
using namespace hydra::native_ui;

// Authoritative logical hit coordinates matching ui/hydra/editor/HydraLayout.ts
constexpr double kPresetNextX = 636.0 + 310.0 - 28.0 * 0.5;
constexpr double kPresetNextY = 26.0 + 38.0 * 0.5;
constexpr double kBypassBtnX = 1072.0 + 100.0 * 0.5;
constexpr double kBypassBtnY = 26.0 + 38.0 * 0.5;
constexpr double kHead1BtnX = 806.0 + (346.0 / 3.0) * 0.5;
constexpr double kHeadBtnY = 90.0 + 40.0 + 19.0;
constexpr double kFreezeBtnX = 806.0 + 176.0 + 10.0 + 88.0;
constexpr double kFreezeBtnY = 90.0 + 158.0 + 44.0 + 10.0 + 19.0;
constexpr double kTimeKnobX = 36.0 + (624.0 / 5.0) * 0.5;
constexpr double kTimeKnobY = 368.0 + 114.0;
constexpr double kTabBarY = 368.0 + 40.0 + 16.0;

bool saveBitmapPng(CBitmap* bitmap, const std::filesystem::path& outPath) {
  if (!bitmap || !bitmap->getPlatformBitmap()) return false;
  auto pngBytes =
      getPlatformFactory().createBitmapMemoryPNGRepresentation(bitmap->getPlatformBitmap());
  if (pngBytes.empty()) return false;
  std::filesystem::create_directories(outPath.parent_path());
  std::ofstream ofs(outPath, std::ios::binary);
  if (!ofs) return false;
  ofs.write(
      reinterpret_cast<const char*>(pngBytes.data()),
      static_cast<std::streamsize>(pngBytes.size()));
  return ofs.good();
}

struct RenderedShot {
  std::string name;
  std::string filename;
  int32_t width = 0;
  int32_t height = 0;
  double scale = 1.0;
  int32_t commandCount = 0;
  uint64_t drawnCommands = 0;
  uint64_t invalidCommands = 0;
  double renderEditorMs = 0.0;
  double renderVstguiMs = 0.0;
};

bool renderViewToPng(
    WarehouseVstguiRenderer& renderer,
    const WarehouseRenderCommandView& view,
    double scale,
    const std::filesystem::path& outPath,
    RenderedShot& shot) {
  const double lw = view.logicalWidth;
  const double lh = view.logicalHeight;
  const double pw = std::round(lw * scale);
  const double ph = std::round(lh * scale);
  shot.width = static_cast<int32_t>(pw);
  shot.height = static_cast<int32_t>(ph);
  shot.scale = scale;
  shot.commandCount = view.commandCount;

  auto offscreen = COffscreenContext::create(CPoint(pw, ph), 1.0);
  if (!offscreen) return false;

  const CRect rect(0.0, 0.0, pw, ph);
  const auto t0 = std::chrono::steady_clock::now();
  offscreen->beginDraw();
  const auto stats = renderer.render(offscreen.get(), view, rect, rect);
  offscreen->endDraw();
  const auto t1 = std::chrono::steady_clock::now();

  shot.drawnCommands = stats.drawnCommands;
  shot.invalidCommands = stats.skippedInvalidCommands;
  shot.renderVstguiMs = std::chrono::duration<double, std::milli>(t1 - t0).count();

  return saveBitmapPng(offscreen->getBitmap(), outPath);
}

bool captureEditorShot(
    HydraNativeEditor& editor,
    WarehouseVstguiRenderer& renderer,
    const std::string& name,
    double scale,
    const std::filesystem::path& outDir,
    std::vector<RenderedShot>& shots) {
  const auto t0 = std::chrono::steady_clock::now();
  editor.renderFrame();
  const auto t1 = std::chrono::steady_clock::now();

  RenderedShot shot{};
  shot.name = name;
  shot.filename = name + ".png";
  shot.renderEditorMs = std::chrono::duration<double, std::milli>(t1 - t0).count();

  const bool ok =
      renderViewToPng(renderer, editor.commands(), scale, outDir / shot.filename, shot);
  if (ok) {
    shots.push_back(shot);
  }
  return ok;
}

} // namespace

int main(int argc, char** argv) {
  std::filesystem::path outDir = "artifacts/m2-native-renders";
  std::string fontDir;
  double scale = 1.0;

  for (int i = 1; i < argc; ++i) {
    if (std::strcmp(argv[i], "--out-dir") == 0 && i + 1 < argc) {
      outDir = argv[++i];
    } else if (std::strcmp(argv[i], "--font-dir") == 0 && i + 1 < argc) {
      fontDir = argv[++i];
    } else if (std::strcmp(argv[i], "--scale") == 0 && i + 1 < argc) {
      scale = std::max(0.5, std::min(3.0, std::atof(argv[++i])));
    }
  }

  if (fontDir.empty()) {
    const std::filesystem::path exeDir = std::filesystem::path(argv[0]).parent_path();
    const std::filesystem::path candidates[] = {
        exeDir / "Resources" / "Fonts",
        std::filesystem::current_path() / "ui" / "native" / "resources" / "fonts",
    };
    for (const auto& c : candidates) {
      std::error_code ec;
      if (std::filesystem::exists(c, ec) && std::filesystem::is_directory(c, ec)) {
        fontDir = c.string();
        break;
      }
    }
  }

  VSTGUI::init(nullptr);
  int exitCode = 0;

  {
    WarehouseVstguiRenderer renderer;
    if (!fontDir.empty()) {
      renderer.fontCache().registerFontDirectory(fontDir);
    }

    HydraNativeEditor editor;
    if (!editor.initialize()) {
      std::fprintf(stderr, "[HydraNativeHeadless] FATAL: HydraNativeEditor::initialize() failed.\n");
      exitCode = 2;
    } else {
      std::vector<RenderedShot> shots;
      bool allOk = true;

      // 1. Default faceplate (1x and 2x HiDPI)
      allOk &= captureEditorShot(editor, renderer, "01_default_1x", scale, outDir, shots);
      allOk &= captureEditorShot(editor, renderer, "02_default_2x_hidpi", 2.0, outDir, shots);

      // 2. Multi-head + dragged TIME knob state
      editor.pointerDown(kHead1BtnX, kHeadBtnY, kPointerModNone, 100.0);
      editor.pointerUp();
      editor.pointerDown(kTimeKnobX, kTimeKnobY, kPointerModNone, 200.0);
      editor.pointerMove(kTimeKnobX, kTimeKnobY - 48.0, kPointerModNone);
      allOk &= captureEditorShot(editor, renderer, "03_dragging_knob_head1_3", scale, outDir, shots);
      editor.pointerUp();

      // 3. Switch across Tape, Reverse, Warp, Spring tabs
      const char* tabNames[4] = {"04_tab_tape", "05_tab_reverse", "06_tab_warp", "07_tab_spring"};
      for (int t = 1; t <= 4; ++t) {
        const double tabX = 712.0 + (static_cast<double>(t) + 0.5) * (454.0 / 5.0);
        editor.pointerDown(tabX, kTabBarY, kPointerModNone, 300.0 + t * 50.0);
        editor.pointerUp();
        allOk &= captureEditorShot(editor, renderer, tabNames[t - 1], scale, outDir, shots);
      }

      // Return to ECHO tab
      const double echoTabX = 712.0 + 0.5 * (454.0 / 5.0);
      editor.pointerDown(echoTabX, kTabBarY, kPointerModNone, 600.0);
      editor.pointerUp();

      // 4. Bypass active
      editor.pointerDown(kBypassBtnX, kBypassBtnY, kPointerModNone, 700.0);
      editor.pointerUp();
      allOk &= captureEditorShot(editor, renderer, "08_bypass_active", scale, outDir, shots);
      editor.setBypass(false);

      // 5. Freeze active
      editor.pointerDown(kFreezeBtnX, kFreezeBtnY, kPointerModNone, 800.0);
      editor.pointerUp();
      allOk &= captureEditorShot(editor, renderer, "09_freeze_active", scale, outDir, shots);
      editor.pointerDown(kFreezeBtnX, kFreezeBtnY, kPointerModNone, 850.0);
      editor.pointerUp();

      // 6. Preset 1 (Dub Tri-Head Echo) + animated tape reel progression
      editor.pointerDown(kPresetNextX, kPresetNextY, kPointerModNone, 900.0);
      editor.pointerUp();
      editor.tick(1000.0);
      editor.tick(1250.0);
      allOk &= captureEditorShot(editor, renderer, "10_preset1_reels_t1250", scale, outDir, shots);
      editor.tick(1500.0);
      editor.tick(1750.0);
      allOk &= captureEditorShot(editor, renderer, "11_preset1_reels_t1750", scale, outDir, shots);

      const bool zeroCopyView = editor.usesZeroCopyCommandView();
      editor.clearEvents();
      editor.shutdown();

      // Emit JSON manifest
      std::error_code dirEc;
      std::filesystem::create_directories(outDir, dirEc);
      const std::filesystem::path reportPath = outDir / "headless_report.json";
      if (dirEc) {
        std::fprintf(
            stderr,
            "[HydraNativeHeadless] ERROR: Failed to create output directory %s: %s\n",
            outDir.string().c_str(),
            dirEc.message().c_str());
        allOk = false;
      } else {
        std::ofstream rep(reportPath);
        if (!rep) {
          std::fprintf(
              stderr,
              "[HydraNativeHeadless] ERROR: Failed to open report file for writing: %s\n",
              reportPath.string().c_str());
          allOk = false;
        } else {
          rep << "{\n";
          rep << "  \"zeroCopyView\": " << (zeroCopyView ? "true" : "false") << ",\n";
          rep << "  \"sansFont\": \"" << renderer.fontCache().resolvedSansFamily() << "\",\n";
          rep << "  \"monoFont\": \"" << renderer.fontCache().resolvedMonoFamily() << "\",\n";
          rep << "  \"cachedFonts\": " << renderer.fontCache().cachedFontCount() << ",\n";
          rep << "  \"fontCacheHits\": " << renderer.fontCache().cacheHits() << ",\n";
          rep << "  \"fontCacheMisses\": " << renderer.fontCache().cacheMisses() << ",\n";
          rep << "  \"shots\": [\n";
          for (size_t i = 0; i < shots.size(); ++i) {
            const auto& s = shots[i];
            rep << "    {\"name\": \"" << s.name << "\", \"file\": \"" << s.filename
                << "\", \"width\": " << s.width << ", \"height\": " << s.height
                << ", \"scale\": " << s.scale << ", \"commands\": " << s.commandCount
                << ", \"drawn\": " << s.drawnCommands << ", \"invalid\": " << s.invalidCommands
                << ", \"editorMs\": " << s.renderEditorMs
                << ", \"vstguiMs\": " << s.renderVstguiMs << "}"
                << (i + 1 < shots.size() ? "," : "") << "\n";
          }
          rep << "  ]\n";
          rep << "}\n";
          rep.close();
          if (!rep) {
            std::fprintf(
                stderr,
                "[HydraNativeHeadless] ERROR: Failed while writing or closing report file: %s\n",
                reportPath.string().c_str());
            allOk = false;
          }
        }
      }

      std::printf(
          "[HydraNativeHeadless] Rendered %zu PNGs into %s (sans=%s, mono=%s, cachedFonts=%zu, hits=%llu, misses=%llu)\n",
          shots.size(),
          outDir.string().c_str(),
          renderer.fontCache().resolvedSansFamily().c_str(),
          renderer.fontCache().resolvedMonoFamily().c_str(),
          renderer.fontCache().cachedFontCount(),
          static_cast<unsigned long long>(renderer.fontCache().cacheHits()),
          static_cast<unsigned long long>(renderer.fontCache().cacheMisses()));

      if (!allOk) {
        exitCode = 1;
      }
    }
  }

  VSTGUI::exit();
  return exitCode;
}
