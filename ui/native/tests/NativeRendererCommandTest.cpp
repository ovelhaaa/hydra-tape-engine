/**
 * Warehouse Render Command Reader Validation, Malformed Input Safety & Font Cache Test
 */

#include "../common/WarehouseRenderCommandReader.h"
#include "../vstgui/WarehouseFontCache.h"
#include "../vstgui/WarehouseVstguiRenderer.h"

#include "vstgui/lib/coffscreencontext.h"
#include "vstgui/lib/vstguiinit.h"

#include <cmath>
#include <cstdio>
#include <filesystem>
#include <limits>
#include <memory>
#include <string>
#include <vector>

using namespace warehouse::ui;
using namespace warehouse::vstgui_backend;

namespace {

int gPass = 0;
int gFail = 0;

void check(bool cond, const char* label) {
  if (cond) {
    ++gPass;
  } else {
    ++gFail;
    std::fprintf(stderr, "[FAIL] %s\n", label);
  }
}

std::string findBundledFontDir(const char* argv0) {
  std::error_code ec;
  const std::filesystem::path exeDir = std::filesystem::path(argv0).parent_path();
  const std::filesystem::path candidates[] = {
      exeDir / "Resources" / "Fonts",
      std::filesystem::current_path() / "ui" / "native" / "resources" / "fonts",
  };
  for (const auto& c : candidates) {
    if (std::filesystem::exists(c, ec) && std::filesystem::is_directory(c, ec)) {
      return c.string();
    }
  }
  return {};
}

} // namespace

int main(int /*argc*/, char** argv) {
  // 1. Validate all 13 opcodes decode cleanly from a valid buffer
  {
    auto buf = std::make_unique<WarehouseOwnedCommandBuffer>();
    buf->clear(0xE7E3D8FFu, 1200.0, 760.0);
    buf->fillRect(10.0, 10.0, 100.0, 50.0, 0x242421FFu);
    buf->strokeRect(10.0, 10.0, 100.0, 50.0, 1.5, 0xEA541BFFu);
    buf->fillRoundedRect(20.0, 80.0, 120.0, 40.0, 8.0, 0x181917FFu);
    buf->strokeRoundedRect(20.0, 80.0, 120.0, 40.0, 8.0, 1.0, 0xFFB044FFu);
    buf->fillCircle(200.0, 100.0, 24.0, 0x57392AFFu);
    buf->strokeCircle(200.0, 100.0, 26.0, 2.0, 0xE61C14FFu);
    buf->drawArc(300.0, 100.0, 30.0, 2.356, 7.068, 2.25, 0xEA541BFFu);
    buf->drawLine(10.0, 200.0, 350.0, 200.0, 1.25, 0x232320FFu);
    buf->drawText("HYDRA HT-300", 40.0, 240.0, 12.0, 0x232320FFu, kTextAlignLeft, true, true);
    buf->drawText("", 40.0, 260.0, 10.0, 0x232320FFu, kTextAlignCenter, false, false);
    buf->drawProgressBar(40.0, 280.0, 200.0, 14.0, 0.65, 4.0, 0x181917FFu, 0xEA541BFFu);
    const int32_t plStart = buf->beginPoly();
    buf->pushPolyPoint(50.0, 320.0);
    buf->pushPolyPoint(120.0, 340.0);
    buf->pushPolyPoint(200.0, 315.0);
    buf->strokePolylineRange(plStart, 3, 2.0, 0x57392AFFu);
    const int32_t pgStart = buf->beginPoly();
    buf->pushPolyPoint(250.0, 320.0);
    buf->pushPolyPoint(310.0, 320.0);
    buf->pushPolyPoint(280.0, 370.0);
    buf->fillPolygonRange(pgStart, 3, 0xE61C14FFu);

    const auto view = buf->view();
    const auto rep = WarehouseRenderCommandReader::validateStream(view);
    check(rep.isCompletelyValid(), "all 13 valid opcodes pass validateStream");
    check(rep.validCommands == 14 && rep.invalidCommands == 0,
          "all 14 valid commands (including empty text) decode cleanly");

    DecodedRenderCommand dec{};
    check(WarehouseRenderCommandReader::decode(view, 9, dec) == CommandValidationError::None &&
              dec.text == "HYDRA HT-300" && dec.bold && dec.mono,
          "CMD_DRAW_TEXT decodes exact text slice, bold, and mono flags");
    check(WarehouseRenderCommandReader::decode(view, 10, dec) == CommandValidationError::None &&
              dec.text.empty(),
          "empty text decodes safely with empty string_view");
  }

  // 2. Hostile / corrupted command stream rejection without crashing
  {
    const double qnan = std::numeric_limits<double>::quiet_NaN();
    const double inf = std::numeric_limits<double>::infinity();

    // Null view safety
    WarehouseRenderCommandView nullView{};
    nullView.commandCount = 100;
    nullView.commandCapacity = 100;
    check(WarehouseRenderCommandReader::safeCommandCount(nullView) == 0,
          "null storage returns safeCommandCount == 0");
    DecodedRenderCommand dec{};
    check(WarehouseRenderCommandReader::decode(nullView, 0, dec) ==
              CommandValidationError::NullStorage,
          "decode on null storage returns NullStorage");

    auto bad = std::make_unique<WarehouseOwnedCommandBuffer>();
    // 0: Unknown opcode 0
    bad->pushRaw(0, 0, 0, 10, 10, 0, 0, 0, 0xFFFFFFFFu, 0, 0, 0);
    // 1: Unknown opcode 99
    bad->pushRaw(99, 0, 0, 10, 10, 0, 0, 0, 0xFFFFFFFFu, 0, 0, 0);
    // 2: NaN rect coordinate
    bad->pushRaw(kCmdFillRect, qnan, 10, 50, 50, 0, 0, 0, 0xFFFFFFFFu, 0, 0, 0);
    // 3: Inf arc angle
    bad->pushRaw(kCmdDrawArc, 50, 50, 20, 2, 0.0, inf, 0, 0xFFFFFFFFu, 0, 0, 0);
    // 4: Negative stroke width
    bad->pushRaw(kCmdDrawLine, 0, 0, 100, 100, -3.0, 0, 0, 0xFFFFFFFFu, 0, 0, 0);
    // 5: Negative circle radius
    bad->pushRaw(kCmdFillCircle, 50, 50, 0, 0, -5.0, 0, 0, 0xFFFFFFFFu, 0, 0, 0);
    // 6: OOB text offset/length
    bad->pushRaw(kCmdDrawText, 10, 20, 12, 0, 0, 0, 0, 0xFFFFFFFFu, 0, 50000, 12);
    // 7: Negative text length
    bad->pushRaw(kCmdDrawText, 10, 20, 12, 0, 0, 0, 0, 0xFFFFFFFFu, 0, 0, -4);
    // 8: Zero font size
    bad->pushRaw(kCmdDrawText, 10, 20, 0.0, 0, 0, 0, 0, 0xFFFFFFFFu, 0, 0, 0);
    // 9: OOB polygon start/count
    bad->pushRaw(kCmdFillPolygon, 4090, 20, 0, 0, 0, 0, 0, 0xFFFFFFFFu, 0, 0, 0);
    // 10: Polygon with only 2 points
    const int32_t pStart = bad->beginPoly();
    bad->pushPolyPoint(10.0, 10.0);
    bad->pushPolyPoint(20.0, 20.0);
    bad->pushPolyPoint(qnan, 30.0);
    bad->pushRaw(kCmdFillPolygon, static_cast<double>(pStart), 2.0, 0, 0, 0, 0, 0, 0xFFFFFFFFu, 0, 0, 0);
    // 11: Polygon containing a NaN vertex
    bad->pushRaw(kCmdFillPolygon, static_cast<double>(pStart), 3.0, 0, 0, 0, 0, 0, 0xFFFFFFFFu, 0, 0, 0);
    // 12: One valid command mixed in
    bad->fillRect(10.0, 10.0, 40.0, 40.0, 0xEA541BFFu);

    const auto badView = bad->view();
    const auto rep = WarehouseRenderCommandReader::validateStream(badView);
    check(rep.invalidCommands == 12 && rep.validCommands == 1,
          "validateStream rejects all 12 malformed commands and accepts the 1 valid command");
    check(rep.unknownOpcodeCount == 2, "counts 2 unknown opcodes");
    check(rep.invalidTextRangeCount == 2, "counts 2 invalid text ranges");
    check(rep.invalidPolyRangeCount == 3, "counts 3 invalid polygon ranges/NaN vertices");

    // 3. Verify VSTGUI renderer handles malformed stream safely without crashing
    VSTGUI::init(nullptr);
    {
      WarehouseVstguiRenderer renderer;
      const std::string fontDir = findBundledFontDir(argv[0]);
      if (!fontDir.empty()) {
        renderer.fontCache().registerFontDirectory(fontDir);
      }

      auto ctx = VSTGUI::COffscreenContext::create(VSTGUI::CPoint(200, 200), 1.0);
      check(ctx != nullptr, "COffscreenContext created for malformed-stream safety test");
      if (ctx) {
        ctx->beginDraw();
        const VSTGUI::CRect r(0, 0, 200, 200);
        const auto stats = renderer.render(ctx.get(), badView, r, r);
        ctx->endDraw();
        check(stats.skippedInvalidCommands == 12 && stats.drawnCommands == 1,
              "WarehouseVstguiRenderer skips all 12 invalid commands and draws the 1 valid rect");
      }

      // 4. Font cache tests: bundled resolution, caching, fallback, and release
      auto& fc = renderer.fontCache();
      const std::string sansFam = fc.resolvedSansFamily();
      const std::string monoFam = fc.resolvedMonoFamily();
      check(!sansFam.empty() && !monoFam.empty(), "resolved sans and mono font families are non-empty");
      if (!fontDir.empty()) {
        check(sansFam == "Barlow", "bundled offline Barlow sans font resolved");
        check(monoFam == "IBM Plex Mono", "bundled offline IBM Plex Mono font resolved");
      }

      auto f1 = fc.getFont(FontRole::Sans, true, 10.5, 1.0);
      auto f2 = fc.getFont(FontRole::Sans, true, 10.5, 1.0);
      auto f3 = fc.getFont(FontRole::Mono, false, 9.0, 2.0);
      check(f1 != nullptr && f1 == f2, "font cache returns identical cached CFontRef on repeat query");
      check(f3 != nullptr && f3 != f1, "different role/size/scale creates distinct cached font");
      check(fc.cacheHits() >= 1 && fc.cachedFontCount() == 2,
            "font cache tracks hits and distinct entries accurately");

      // Explicit fallback behavior when preferred family does not exist
      const std::string fallback = fc.resolveAvailableFamily(
          {"NonExistentWarehouseTestFontXYZ", "AnotherMissingFontABC", "DejaVu Sans", "Sans"});
      check(!fallback.empty() && fallback != "NonExistentWarehouseTestFontXYZ",
            "font fallback cleanly resolves past unavailable family names");

      auto fbFont = fc.getFontWithFallbackList(
          {"NonExistentWarehouseTestFontXYZ", "DejaVu Sans", "Sans"}, false, 11.0, 1.0);
      check(fbFont != nullptr, "getFontWithFallbackList returns usable CFontRef");

      fc.clear();
      check(fc.cachedFontCount() == 0, "font cache clear releases all entries");

      std::printf(
          "[NativeRendererCommandTest] %d passed, %d failed | sans=%s | mono=%s | fallback=%s\n",
          gPass,
          gFail,
          sansFam.c_str(),
          monoFam.c_str(),
          fallback.c_str());
    }
    VSTGUI::exit();
  }

  return gFail == 0 ? 0 : 1;
}
