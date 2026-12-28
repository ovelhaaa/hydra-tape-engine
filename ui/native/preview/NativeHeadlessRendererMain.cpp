/**
 * HYDRA — Headless / Offscreen Native VSTGUI Renderer & Benchmark Harness
 */

#include "../common/HydraNativeEditor.h"
#include "../common/WarehouseRenderCommandReader.h"
#include "../vstgui/WarehouseVstguiPlatform.h"
#include "../vstgui/WarehouseVstguiRenderer.h"

#include "vstgui/lib/cbitmap.h"
#include "vstgui/lib/coffscreencontext.h"
#include "vstgui/lib/platform/platformfactory.h"

#include <algorithm>
#include <chrono>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <filesystem>
#include <fstream>
#include <iomanip>
#include <numeric>
#include <sstream>
#include <string>
#include <vector>

#if defined(__linux__)
#include <cairo/cairo.h>
#include "vstgui/lib/platform/linux/cairobitmap.h"
#endif

using namespace hydra::native_ui;
using namespace warehouse::ui;
using namespace warehouse::vstgui_backend;

namespace {

constexpr double kTabBarY = 368.0 + 40.0 + 16.0;
constexpr double tabCenterX(int idx) {
  return 712.0 + (static_cast<double>(idx) + 0.5) * (454.0 / 5.0);
}
constexpr double kPresetNextX = 636.0 + 310.0 - 14.0;
constexpr double kPresetY = 26.0 + 19.0;

void selectTab(HydraNativeEditor& ed, int tabIndex) {
  ed.pointerDown(tabCenterX(tabIndex), kTabBarY, kPointerModNone, 100.0);
  ed.pointerUp();
}

void selectPresetByIndex(HydraNativeEditor& ed, int targetPresetIndex) {
  for (int i = 0; i < targetPresetIndex; ++i) {
    ed.pointerDown(kPresetNextX, kPresetY, kPointerModNone, 100.0 + i * 400.0);
    ed.pointerUp();
  }
}

bool saveOffscreenPng(VSTGUI::COffscreenContext* ctx, const std::filesystem::path& outPath) {
  if (!ctx) return false;
  auto* bmp = ctx->getBitmap();
  if (!bmp || !bmp->getPlatformBitmap()) return false;

  if (outPath.has_parent_path()) {
    std::error_code ec;
    std::filesystem::create_directories(outPath.parent_path(), ec);
  }

#if defined(__linux__)
  if (auto cairoBmp = bmp->getPlatformBitmap().cast<VSTGUI::Cairo::Bitmap>()) {
    if (cairo_surface_t* surface = cairoBmp->getSurface()) {
      const std::string utf8 = pathToUtf8(outPath);
      return cairo_surface_write_to_png(surface, utf8.c_str()) == CAIRO_STATUS_SUCCESS;
    }
  }
#endif
  auto pngData = VSTGUI::getPlatformFactory().createBitmapMemoryPNGRepresentation(
      bmp->getPlatformBitmap());
  if (pngData.empty()) return false;
  std::ofstream out(outPath, std::ios::binary | std::ios::trunc);
  if (!out) return false;
  out.write(reinterpret_cast<const char*>(pngData.data()), static_cast<std::streamsize>(pngData.size()));
  return out.good();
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

struct VisualScenarioSpec {
  const char* id;
  const char* filename;
  int width;
  int height;
  double scale;
  int presetIndex;
  int activeTab;
  bool bypassed;
  bool pauseAnimation;
  double fixedTickMs;
  std::vector<std::pair<int32_t, double>> paramOverrides;
};

std::vector<VisualScenarioSpec> buildVisualParityScenarios() {
  return {
      {"01_default", "01_default.png", 1200, 760, 1.0, 0, 0, false, true, 0.0, {}},
      {"02_all_heads", "02_all_heads.png", 1200, 760, 1.0, 0, 0, false, true, 0.0,
       {{16, 7.0}, {18, 1.0}}},
      {"03_tape", "03_tape.png", 1200, 760, 1.0, 0, 1, false, true, 0.0,
       {{1, 24.0}, {3, 18.0}}},
      {"04_reverse", "04_reverse.png", 1200, 760, 1.0, 0, 2, false, true, 0.0,
       {{23, 1.0}}},
      {"05_warp", "05_warp.png", 1200, 760, 1.0, 0, 3, false, true, 0.0,
       {{30, 1.0}, {31, 1.35}}},
      {"06_spring", "06_spring.png", 1200, 760, 1.0, 0, 4, false, true, 0.0,
       {{25, 1.0}}},
      {"07_freeze", "07_freeze.png", 1200, 760, 1.0, 0, 0, false, true, 0.0,
       {{22, 1.0}, {21, 1.0}}},
      {"08_bypass", "08_bypass.png", 1200, 760, 1.0, 0, 0, true, true, 0.0, {}},
      {"09_preset_dub", "09_preset_dub.png", 1200, 760, 1.0, 2, 0, false, true, 0.0, {}},
      {"10_knob_minimum", "10_knob_minimum.png", 1200, 760, 1.0, 0, 0, false, true, 0.0,
       {{12, 10.0}, {13, 0.0}, {14, 0.0}, {15, 0.0}, {17, 0.0}}},
      {"11_knob_maximum", "11_knob_maximum.png", 1200, 760, 1.0, 0, 0, false, true, 0.0,
       {{12, 2000.0}, {13, 100.0}, {14, 100.0}, {15, 100.0}, {17, 100.0}}},
      {"12_reels_fixed_position", "12_reels_fixed_position.png", 1200, 760, 1.0, 0, 0, false, false, 600.0,
       {{5, 80.0}, {16, 5.0}}},
      {"13_scale_75", "13_scale_75.png", 900, 570, 0.75, 0, 0, false, true, 0.0, {}},
      {"14_scale_125", "14_scale_125.png", 1500, 950, 1.25, 0, 0, false, true, 0.0, {}},
      {"15_scale_150", "15_scale_150.png", 1800, 1140, 1.5, 0, 0, false, true, 0.0, {}},
      {"16_scale_200", "16_scale_200.png", 2400, 1520, 2.0, 0, 0, false, true, 0.0, {}},
  };
}

int runVisualParityCapture(
    WarehouseVstguiRenderer& renderer,
    const std::filesystem::path& outDir) {
  std::error_code ec;
  std::filesystem::create_directories(outDir, ec);
  const auto scenarios = buildVisualParityScenarios();

  std::ostringstream manifest;
  manifest << "{\n";
  manifest << "  \"renderer\": \"VSTGUI-4.15.1-Native\",\n";
  manifest << "  \"platform\": \"" << currentPlatformName() << "\",\n";
  manifest << "  \"resolvedSansFont\": \"" << renderer.fontCache().resolvedSansFamily() << "\",\n";
  manifest << "  \"resolvedMonoFont\": \"" << renderer.fontCache().resolvedMonoFamily() << "\",\n";
  manifest << "  \"usingBundledSans\": " << (renderer.fontCache().isUsingBundledSans() ? "true" : "false") << ",\n";
  manifest << "  \"usingBundledMono\": " << (renderer.fontCache().isUsingBundledMono() ? "true" : "false") << ",\n";
  manifest << "  \"scenarios\": [\n";

  for (size_t i = 0; i < scenarios.size(); ++i) {
    const auto& sc = scenarios[i];
    HydraNativeEditor ed;
    if (!ed.initialize()) {
      std::fprintf(stderr, "[HydraNativeHeadless] FATAL: editor init failed on %s\n", sc.id);
      return 1;
    }

    if (sc.presetIndex > 0) selectPresetByIndex(ed, sc.presetIndex);
    ed.setBypass(sc.bypassed);
    if (sc.activeTab > 0) selectTab(ed, sc.activeTab);
    for (const auto& kv : sc.paramOverrides) ed.setParameter(kv.first, kv.second);

    if (sc.fixedTickMs > 0.0) {
      ed.setAnimationPaused(false);
      ed.tick(1000.0);
      const int steps = static_cast<int>(std::round(sc.fixedTickMs / 20.0));
      for (int s = 1; s <= steps; ++s) ed.tick(1000.0 + static_cast<double>(s) * 20.0);
      ed.setAnimationPaused(true);
    } else {
      ed.setAnimationPaused(sc.pauseAnimation);
    }

    ed.setViewport(static_cast<double>(sc.width), static_cast<double>(sc.height));
    const int32_t cmdCount = ed.renderFrame();
    const auto validation = WarehouseRenderCommandReader::validateStream(ed.commands());
    if (!validation.isCompletelyValid()) {
      std::fprintf(stderr, "[HydraNativeHeadless] FATAL: invalid commands in %s\n", sc.id);
      return 1;
    }

    auto offscreen = VSTGUI::COffscreenContext::create(
        VSTGUI::CPoint(static_cast<double>(sc.width), static_cast<double>(sc.height)), 1.0);
    if (!offscreen) {
      std::fprintf(stderr, "[HydraNativeHeadless] FATAL: offscreen context failed on %s\n", sc.id);
      return 1;
    }

    const VSTGUI::CRect rect(0.0, 0.0, static_cast<double>(sc.width), static_cast<double>(sc.height));
    offscreen->beginDraw();
    const auto stats = renderer.render(offscreen.get(), ed.commands(), rect, rect);
    offscreen->endDraw();

    if (stats.skippedInvalidCommands != 0) {
      std::fprintf(stderr, "[HydraNativeHeadless] FATAL: skipped %d invalid commands in %s\n",
                   stats.skippedInvalidCommands, sc.id);
      return 1;
    }

    const auto outPng = outDir / sc.filename;
    if (!saveOffscreenPng(offscreen.get(), outPng)) {
      std::fprintf(stderr, "[HydraNativeHeadless] FATAL: failed writing %s\n", pathToUtf8(outPng).c_str());
      return 1;
    }

    std::printf(
        "[HydraNativeHeadless:parity] %s (%dx%d) cmds=%d drawn=%d -> %s\n",
        sc.id, sc.width, sc.height, cmdCount, stats.drawnCommands, sc.filename);

    manifest << "    {\"id\": \"" << sc.id << "\", \"file\": \"" << sc.filename
             << "\", \"width\": " << sc.width << ", \"height\": " << sc.height
             << ", \"scale\": " << sc.scale << ", \"commands\": " << cmdCount
             << ", \"drawnCommands\": " << stats.drawnCommands
             << ", \"invalidCommands\": " << stats.skippedInvalidCommands << "}"
             << (i + 1 < scenarios.size() ? "," : "") << "\n";
  }

  manifest << "  ]\n}\n";
  std::ofstream mf(outDir / "native_visual_parity_manifest.json", std::ios::binary | std::ios::trunc);
  mf << manifest.str();
  return 0;
}

struct StatsSummary {
  double meanUs = 0.0;
  double medianUs = 0.0;
  double p95Us = 0.0;
  double p99Us = 0.0;
  double maxUs = 0.0;
};

StatsSummary summarizeUs(std::vector<double> samples) {
  StatsSummary s{};
  if (samples.empty()) return s;
  std::sort(samples.begin(), samples.end());
  const double sum = std::accumulate(samples.begin(), samples.end(), 0.0);
  auto pct = [&](double p) -> double {
    const size_t idx = std::min(samples.size() - 1, static_cast<size_t>(std::floor(p * samples.size())));
    return samples[idx];
  };
  s.meanUs = sum / static_cast<double>(samples.size());
  s.medianUs = pct(0.50);
  s.p95Us = pct(0.95);
  s.p99Us = pct(0.99);
  s.maxUs = samples.back();
  return s;
}

void writeSummaryJson(std::ostringstream& js, const StatsSummary& s) {
  js << std::fixed << std::setprecision(2)
     << "{\"meanUs\": " << s.meanUs
     << ", \"medianUs\": " << s.medianUs
     << ", \"p95Us\": " << s.p95Us
     << ", \"p99Us\": " << s.p99Us
     << ", \"maxUs\": " << s.maxUs
     << ", \"meanMs\": " << std::setprecision(4) << (s.meanUs / 1000.0)
     << ", \"p95Ms\": " << (s.p95Us / 1000.0) << "}";
}

int runPerformanceBenchmark(
    WarehouseVstguiRenderer& renderer,
    const std::filesystem::path& outJsonPath,
    int measuredFrames,
    int warmupFrames) {
  struct BenchCase {
    const char* name;
    int width;
    int height;
    int activeTab;
    bool allHeads;
    bool knobDrag;
    bool paused;
  };

  const std::vector<BenchCase> cases = {
      {"default_100", 1200, 760, 0, false, false, false},
      {"tape_tab_100", 1200, 760, 1, false, false, false},
      {"warp_tab_100", 1200, 760, 3, false, false, false},
      {"all_heads_100", 1200, 760, 0, true, false, false},
      {"knob_drag_100", 1200, 760, 0, false, true, false},
      {"scale_150", 1800, 1140, 0, true, false, false},
      {"scale_200", 2400, 1520, 0, true, false, false},
      {"paused_idle_100", 1200, 760, 0, false, false, true},
  };

  std::ostringstream js;
  js << "{\n";
  js << "  \"benchmark\": \"HYDRA-Native-VSTGUI-CPU-Benchmark\",\n";
  js << "  \"platform\": \"" << currentPlatformName() << "\",\n";
  js << "  \"warmupFrames\": " << warmupFrames << ",\n";
  js << "  \"measuredFrames\": " << measuredFrames << ",\n";
  js << "  \"resolvedSansFont\": \"" << renderer.fontCache().resolvedSansFamily() << "\",\n";
  js << "  \"resolvedMonoFont\": \"" << renderer.fontCache().resolvedMonoFamily() << "\",\n";
  js << "  \"notes\": \"Measures synchronous CPU time (GeaStack command gen, zero-copy view access, VSTGUI offscreen draw submission). Does not include GPU presentation or display vsync.\",\n";
  js << "  \"scenarios\": {\n";

  for (size_t cIdx = 0; cIdx < cases.size(); ++cIdx) {
    const auto& bc = cases[cIdx];
    HydraNativeEditor ed;
    if (!ed.initialize()) return 1;
    if (bc.activeTab > 0) selectTab(ed, bc.activeTab);
    if (bc.allHeads) {
      ed.setParameter(16, 7.0);
      ed.setParameter(18, 1.0);
    }
    ed.setAnimationPaused(bc.paused);
    ed.setViewport(static_cast<double>(bc.width), static_cast<double>(bc.height));

    auto offscreen = VSTGUI::COffscreenContext::create(
        VSTGUI::CPoint(static_cast<double>(bc.width), static_cast<double>(bc.height)), 1.0);
    if (!offscreen) return 1;
    const VSTGUI::CRect rect(0.0, 0.0, static_cast<double>(bc.width), static_cast<double>(bc.height));

    for (int w = 0; w < warmupFrames; ++w) {
      if (!bc.paused) ed.tick(1000.0 + w * 16.6667);
      ed.renderFrame();
      offscreen->beginDraw();
      renderer.render(offscreen.get(), ed.commands(), rect, rect);
      offscreen->endDraw();
    }

    std::vector<double> genUs, viewUs, drawUs, fullUs;
    genUs.reserve(static_cast<size_t>(measuredFrames));
    viewUs.reserve(static_cast<size_t>(measuredFrames));
    drawUs.reserve(static_cast<size_t>(measuredFrames));
    fullUs.reserve(static_cast<size_t>(measuredFrames));

    int32_t lastCmds = 0;
    int32_t idleDirtyTicks = 0;

    for (int i = 0; i < measuredFrames; ++i) {
      const auto tFrame0 = std::chrono::steady_clock::now();
      const bool ticked = ed.tick(5000.0 + i * 16.6667);
      if (bc.paused && ticked) ++idleDirtyTicks;
      if (bc.knobDrag) {
        const double sweep = 200.0 + 1600.0 * (static_cast<double>(i % 60) / 59.0);
        ed.setParameter(12, sweep);
      }

      const auto tGen0 = std::chrono::steady_clock::now();
      lastCmds = ed.renderFrame();
      const auto tGen1 = std::chrono::steady_clock::now();

      const auto& view = ed.commands();
      const int32_t safeCount = WarehouseRenderCommandReader::safeCommandCount(view);
      const auto tView1 = std::chrono::steady_clock::now();

      offscreen->beginDraw();
      const auto stats = renderer.render(offscreen.get(), view, rect, rect);
      offscreen->endDraw();
      const auto tEnd = std::chrono::steady_clock::now();

      (void)safeCount;
      (void)stats;

      genUs.push_back(std::chrono::duration<double, std::micro>(tGen1 - tGen0).count());
      viewUs.push_back(std::chrono::duration<double, std::micro>(tView1 - tGen1).count());
      drawUs.push_back(std::chrono::duration<double, std::micro>(tEnd - tView1).count());
      fullUs.push_back(std::chrono::duration<double, std::micro>(tEnd - tFrame0).count());
    }

    const auto sGen = summarizeUs(genUs);
    const auto sView = summarizeUs(viewUs);
    const auto sDraw = summarizeUs(drawUs);
    const auto sFull = summarizeUs(fullUs);

    std::printf(
        "[HydraNativeHeadless:bench] %-16s (%dx%d) cmds=%d | gen=%.1fus (p95=%.1fus) | "
        "draw=%.2fms (p95=%.2fms) | full=%.2fms (p95=%.2fms)\n",
        bc.name, bc.width, bc.height, lastCmds,
        sGen.meanUs, sGen.p95Us,
        sDraw.meanUs / 1000.0, sDraw.p95Us / 1000.0,
        sFull.meanUs / 1000.0, sFull.p95Us / 1000.0);

    js << "    \"" << bc.name << "\": {\n";
    js << "      \"width\": " << bc.width << ", \"height\": " << bc.height
       << ", \"commandCount\": " << lastCmds
       << ", \"zeroCopyView\": " << (ed.usesZeroCopyCommandView() ? "true" : "false")
       << ", \"idleDirtyTicks\": " << idleDirtyTicks << ",\n";
    js << "      \"geastackCommandGen\": "; writeSummaryJson(js, sGen); js << ",\n";
    js << "      \"commandViewAccess\": "; writeSummaryJson(js, sView); js << ",\n";
    js << "      \"vstguiDrawSubmission\": "; writeSummaryJson(js, sDraw); js << ",\n";
    js << "      \"fullCpuFrame\": "; writeSummaryJson(js, sFull); js << "\n";
    js << "    }" << (cIdx + 1 < cases.size() ? "," : "") << "\n";
  }

  js << "  }\n}\n";

  if (!outJsonPath.empty()) {
    if (outJsonPath.has_parent_path()) {
      std::error_code ec;
      std::filesystem::create_directories(outJsonPath.parent_path(), ec);
    }
    std::ofstream out(outJsonPath, std::ios::binary | std::ios::trunc);
    if (!out) {
      std::fprintf(stderr, "[HydraNativeHeadless] Failed to write benchmark JSON: %s\n",
                   pathToUtf8(outJsonPath).c_str());
      return 1;
    }
    out << js.str();
  }
  return 0;
}

int runM332EvidenceCapture(
    WarehouseVstguiRenderer& renderer,
    const std::filesystem::path& outDir) {
  std::error_code ec;
  std::filesystem::create_directories(outDir, ec);

  struct M332Case {
    const char* id;
    const char* filename;
    int width;
    int height;
    int activeTab;
    bool openSettings;
    bool hover;
    double hoverX;
    double hoverY;
    std::vector<std::pair<int32_t, double>> paramOverrides;
  };

  // Authoritative logical coordinates from HydraLayout.ts, HydraPerformancePanel.ts & HydraCharacterPanel.ts
  constexpr double kColStep = 624.0 / 5.0;
  constexpr double kRow1Y = 368.0 + 114.0;
  constexpr double kRow2Y = 368.0 + 292.0;
  constexpr double kFeedbackX = 36.0 + kColStep * 1.5;
  constexpr double kTapeMixX = 36.0 + kColStep * 2.5;
  constexpr double kEchoLvlX = 36.0 + kColStep * 0.5;
  constexpr double kBypassX = 1072.0 + 50.0;
  constexpr double kBypassY = 26.0 + 19.0;
  constexpr double kSettingsBtnX = 586.0 + 21.0;
  constexpr double kSettingsBtnY = 26.0 + 19.0;
  constexpr double kSettingsHelpToggleX = 468.0 + 124.0;
  constexpr double kSettingsHelpToggleY = 70.0 + 137.0 + 3.0 * 28.0 + 11.0;
  // Character panel innerX=712, innerW=454, bodyY=454
  constexpr double kSpringMixX = 712.0 + (454.0 / 3.0) * 2.5;
  constexpr double kSpringMixY = 454.0 + 148.0;
  constexpr double kTapeWowX = 712.0 + (454.0 / 4.0) * 0.5;
  constexpr double kTapeWowY = 454.0 + 66.0;

  const std::vector<M332Case> cases = {
      {"01_main_tape_mix_100", "01_main_tape_mix_100.png", 1200, 760, 0, false, false, 0.0, 0.0, {}},
      {"02_tooltip_tape_mix_100", "02_tooltip_tape_mix_100.png", 1200, 760, 0, false, true, kTapeMixX, kRow1Y, {}},
      {"03_tooltip_echo_lvl_100", "03_tooltip_echo_lvl_100.png", 1200, 760, 0, false, true, kEchoLvlX, kRow2Y, {}},
      {"04_tooltip_feedback_100", "04_tooltip_feedback_100.png", 1200, 760, 0, false, true, kFeedbackX, kRow1Y, {}},
      {"05_tooltip_edge_top_right_100", "05_tooltip_edge_top_right_100.png", 1200, 760, 0, false, true, kBypassX, kBypassY, {}},
      {"06_tooltip_edge_bottom_right_100", "06_tooltip_edge_bottom_right_100.png", 1200, 760, 4, false, true, kSpringMixX, kSpringMixY, {{25, 1.0}}},
      {"07_tooltip_warp_tape_mix_100", "07_tooltip_warp_tape_mix_100.png", 1200, 760, 3, false, true, kTapeMixX, kRow1Y, {{30, 1.0}}},
      {"08_tooltip_character_tape_100", "08_tooltip_character_tape_100.png", 1200, 760, 1, false, true, kTapeWowX, kTapeWowY, {}},
      {"09_settings_contextual_help_100", "09_settings_contextual_help_100.png", 1200, 760, 0, true, true, kSettingsHelpToggleX, kSettingsHelpToggleY, {}},
      {"10_tooltip_tape_mix_scale_75", "10_tooltip_tape_mix_scale_75.png", 900, 570, 0, false, true, kTapeMixX, kRow1Y, {}},
      {"11_tooltip_tape_mix_scale_150", "11_tooltip_tape_mix_scale_150.png", 1800, 1140, 0, false, true, kTapeMixX, kRow1Y, {}},
  };

  for (const auto& sc : cases) {
    HydraNativeEditor ed;
    if (!ed.initialize()) {
      std::fprintf(stderr, "[HydraNativeHeadless:m332] FATAL: editor init failed on %s\n", sc.id);
      return 1;
    }
    ed.setAnimationPaused(true);
    if (sc.activeTab > 0) selectTab(ed, sc.activeTab);
    for (const auto& kv : sc.paramOverrides) ed.setParameter(kv.first, kv.second);
    if (sc.openSettings) {
      ed.pointerDown(kSettingsBtnX, kSettingsBtnY, kPointerModNone, 100.0);
      ed.pointerUp();
    }
    ed.renderFrame(); // populate hit regions

    if (sc.hover) {
      ed.pointerMove(sc.hoverX, sc.hoverY, kPointerModNone);
      ed.tick(1000.0);
      ed.tick(1650.0);
      if (!ed.isTooltipVisible()) {
        std::fprintf(stderr, "[HydraNativeHeadless:m332] FATAL: tooltip did not become visible on %s\n", sc.id);
        return 1;
      }
    }

    ed.setViewport(static_cast<double>(sc.width), static_cast<double>(sc.height));
    const int32_t cmdCount = ed.renderFrame();
    const auto validation = WarehouseRenderCommandReader::validateStream(ed.commands());
    if (!validation.isCompletelyValid()) {
      std::fprintf(stderr, "[HydraNativeHeadless:m332] FATAL: invalid commands in %s\n", sc.id);
      return 1;
    }

    auto offscreen = VSTGUI::COffscreenContext::create(
        VSTGUI::CPoint(static_cast<double>(sc.width), static_cast<double>(sc.height)), 1.0);
    if (!offscreen) return 1;
    const VSTGUI::CRect rect(0.0, 0.0, static_cast<double>(sc.width), static_cast<double>(sc.height));
    offscreen->beginDraw();
    const auto stats = renderer.render(offscreen.get(), ed.commands(), rect, rect);
    offscreen->endDraw();

    if (stats.skippedInvalidCommands != 0) return 1;
    const auto outPng = outDir / sc.filename;
    if (!saveOffscreenPng(offscreen.get(), outPng)) return 1;

    std::printf(
        "[HydraNativeHeadless:m332] %s (%dx%d) cmds=%d tooltip=%s -> %s\n",
        sc.id, sc.width, sc.height, cmdCount,
        ed.isTooltipVisible() ? "VISIBLE" : "HIDDEN", sc.filename);
  }
  return 0;
}

int runM333EvidenceCapture(
    WarehouseVstguiRenderer& renderer,
    const std::filesystem::path& outDir) {
  std::error_code ec;
  std::filesystem::create_directories(outDir, ec);

  struct M333Case {
    const char* id;
    const char* filename;
    int width;
    int height;
    int activeTab;
    bool openSettings;
    bool openBrowser;
    bool prefSaveFailed;
    bool hover;
    double hoverX;
    double hoverY;
    std::vector<std::pair<int32_t, double>> paramOverrides;
  };

  constexpr double kColStep = 624.0 / 5.0;
  constexpr double kRow1Y = 368.0 + 114.0;
  constexpr double kRow2Y = 368.0 + 292.0;
  constexpr double kFeedbackX = 36.0 + kColStep * 1.5;
  constexpr double kTapeMixX = 36.0 + kColStep * 2.5;
  constexpr double kEchoLvlX = 36.0 + kColStep * 0.5;
  constexpr double kBypassX = 1072.0 + 50.0;
  constexpr double kBypassY = 26.0 + 19.0;
  constexpr double kPresetDispX = 636.0 + 155.0;
  constexpr double kPresetDispY = 26.0 + 19.0;
  constexpr double kBrowserRow0X = 562.0 + 180.0;
  constexpr double kBrowserRow0Y = 172.0 + 13.0;
  constexpr double kSettingsBtnX = 586.0 + 21.0;
  constexpr double kSettingsBtnY = 26.0 + 19.0;
  constexpr double kSettingsHelpToggleX = 468.0 + 124.0;
  constexpr double kSettingsHelpToggleY = 70.0 + 137.0 + 3.0 * 28.0 + 11.0;
  constexpr double kSpringMixX = 712.0 + (454.0 / 3.0) * 2.5;
  constexpr double kSpringMixY = 454.0 + 148.0;
  // WARP tab: WRP SPD is 1st of 4 knobs on row y = 454 + 162 = 616
  constexpr double kWarpSpdX = 712.0 + (454.0 / 4.0) * 0.5;
  constexpr double kWarpSpdY = 454.0 + 162.0;

  const std::vector<M333Case> cases = {
      {"01_main_tape_mix_100", "01_main_tape_mix_100.png", 1200, 760, 0, false, false, false, false, 0.0, 0.0, {}},
      {"02_tooltip_tape_mix_100", "02_tooltip_tape_mix_100.png", 1200, 760, 0, false, false, false, true, kTapeMixX, kRow1Y, {}},
      {"03_tooltip_echo_lvl_100", "03_tooltip_echo_lvl_100.png", 1200, 760, 0, false, false, false, true, kEchoLvlX, kRow2Y, {}},
      {"04_tooltip_feedback_100", "04_tooltip_feedback_100.png", 1200, 760, 0, false, false, false, true, kFeedbackX, kRow1Y, {}},
      {"05_tooltip_edge_top_right_100", "05_tooltip_edge_top_right_100.png", 1200, 760, 0, false, false, false, true, kBypassX, kBypassY, {}},
      {"06_tooltip_edge_bottom_right_100", "06_tooltip_edge_bottom_right_100.png", 1200, 760, 4, false, false, false, true, kSpringMixX, kSpringMixY, {{25, 1.0}}},
      {"07_tooltip_preset_browser_100", "07_tooltip_preset_browser_100.png", 1200, 760, 0, false, true, false, true, kBrowserRow0X, kBrowserRow0Y, {}},
      {"08_tooltip_warp_on_relay_off_100", "08_tooltip_warp_on_relay_off_100.png", 1200, 760, 3, false, false, false, true, kWarpSpdX, kWarpSpdY, {{30, 1.0}, {11, 0.0}}},
      {"09_settings_contextual_help_100", "09_settings_contextual_help_100.png", 1200, 760, 0, true, false, false, true, kSettingsHelpToggleX, kSettingsHelpToggleY, {}},
      {"10_settings_pref_save_failed_100", "10_settings_pref_save_failed_100.png", 1200, 760, 0, true, false, true, false, 0.0, 0.0, {}},
      {"11_tooltip_tape_mix_scale_75", "11_tooltip_tape_mix_scale_75.png", 900, 570, 0, false, false, false, true, kTapeMixX, kRow1Y, {}},
      {"12_tooltip_tape_mix_scale_150", "12_tooltip_tape_mix_scale_150.png", 1800, 1140, 0, false, false, false, true, kTapeMixX, kRow1Y, {}},
  };

  for (const auto& sc : cases) {
    HydraNativeEditor ed;
    if (!ed.initialize()) {
      std::fprintf(stderr, "[HydraNativeHeadless:m333] FATAL: editor init failed on %s\n", sc.id);
      return 1;
    }
    ed.setAnimationPaused(true);
    if (sc.activeTab > 0) selectTab(ed, sc.activeTab);
    for (const auto& kv : sc.paramOverrides) ed.setParameter(kv.first, kv.second);
    if (sc.openSettings) {
      ed.pointerDown(kSettingsBtnX, kSettingsBtnY, kPointerModNone, 100.0);
      ed.pointerUp();
    } else if (sc.openBrowser) {
      ed.pointerDown(kPresetDispX, kPresetDispY, kPointerModNone, 100.0);
      ed.pointerUp();
    }
    if (sc.prefSaveFailed) {
      ed.setPreferenceStatus("Preference applied for this session only. Unable to save settings.", true);
    }
    ed.renderFrame();

    if (sc.hover) {
      ed.pointerMove(sc.hoverX, sc.hoverY, kPointerModNone);
      ed.tick(1000.0);
      ed.tick(1650.0);
      if (!ed.isTooltipVisible()) {
        std::fprintf(stderr, "[HydraNativeHeadless:m333] FATAL: tooltip did not become visible on %s\n", sc.id);
        return 1;
      }
    }

    ed.setViewport(static_cast<double>(sc.width), static_cast<double>(sc.height));
    const int32_t cmdCount = ed.renderFrame();
    const auto validation = WarehouseRenderCommandReader::validateStream(ed.commands());
    if (!validation.isCompletelyValid()) {
      std::fprintf(stderr, "[HydraNativeHeadless:m333] FATAL: invalid commands in %s\n", sc.id);
      return 1;
    }

    auto offscreen = VSTGUI::COffscreenContext::create(
        VSTGUI::CPoint(static_cast<double>(sc.width), static_cast<double>(sc.height)), 1.0);
    if (!offscreen) return 1;
    const VSTGUI::CRect rect(0.0, 0.0, static_cast<double>(sc.width), static_cast<double>(sc.height));
    offscreen->beginDraw();
    const auto stats = renderer.render(offscreen.get(), ed.commands(), rect, rect);
    offscreen->endDraw();

    if (stats.skippedInvalidCommands != 0) return 1;
    const auto outPng = outDir / sc.filename;
    if (!saveOffscreenPng(offscreen.get(), outPng)) return 1;

    std::printf(
        "[HydraNativeHeadless:m333] %s (%dx%d) cmds=%d box=(%d,%d %dx%d) -> %s\n",
        sc.id, sc.width, sc.height, cmdCount,
        ed.getWorkflowInt(20), ed.getWorkflowInt(21), ed.getWorkflowInt(22), ed.getWorkflowInt(23),
        sc.filename);
  }
  return 0;
}

} // namespace

int main(int argc, char** argv) {
  std::filesystem::path outDir = std::filesystem::current_path() / "native-renders";
  std::filesystem::path outJsonPath;
  std::string explicitFontDir;
  bool visualParityMode = false;
  bool benchmarkMode = false;
  bool m332EvidenceMode = false;
  bool m333EvidenceMode = false;
  int measuredFrames = 300;
  int warmupFrames = 30;

  for (int i = 1; i < argc; ++i) {
    if (std::strcmp(argv[i], "--out-dir") == 0 && i + 1 < argc) {
      outDir = utf8ToPath(argv[++i]);
    } else if (std::strcmp(argv[i], "--out-json") == 0 && i + 1 < argc) {
      outJsonPath = utf8ToPath(argv[++i]);
    } else if (std::strcmp(argv[i], "--fonts-dir") == 0 && i + 1 < argc) {
      explicitFontDir = argv[++i];
    } else if (std::strcmp(argv[i], "--visual-parity") == 0) {
      visualParityMode = true;
    } else if (std::strcmp(argv[i], "--benchmark") == 0) {
      benchmarkMode = true;
    } else if (std::strcmp(argv[i], "--m332-evidence") == 0) {
      m332EvidenceMode = true;
    } else if (std::strcmp(argv[i], "--m333-evidence") == 0) {
      m333EvidenceMode = true;
    } else if (std::strcmp(argv[i], "--frames") == 0 && i + 1 < argc) {
      measuredFrames = std::max(10, std::atoi(argv[++i]));
    } else if (std::strcmp(argv[i], "--warmup") == 0 && i + 1 < argc) {
      warmupFrames = std::max(1, std::atoi(argv[++i]));
    }
  }

  initVstguiRuntime();
  int rc = 0;

  {
    WarehouseVstguiRenderer renderer;
    const std::string fontDir =
        explicitFontDir.empty() ? findBundledFontDirectory(argv[0]) : explicitFontDir;
    if (!fontDir.empty()) {
      renderer.fontCache().registerFontDirectory(fontDir);
    }

    if (m333EvidenceMode) {
      rc = runM333EvidenceCapture(renderer, outDir);
    } else if (m332EvidenceMode) {
      rc = runM332EvidenceCapture(renderer, outDir);
    } else if (visualParityMode) {
      rc = runVisualParityCapture(renderer, outDir);
    } else if (benchmarkMode) {
      if (outJsonPath.empty()) outJsonPath = outDir / "native_performance_benchmark.json";
      rc = runPerformanceBenchmark(renderer, outJsonPath, measuredFrames, warmupFrames);
    } else {
      rc = runVisualParityCapture(renderer, outDir);
    }
  }

  exitVstguiRuntime();
  return rc;
}
