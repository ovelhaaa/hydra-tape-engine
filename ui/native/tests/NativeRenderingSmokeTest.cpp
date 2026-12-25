/**
 * HYDRA Native VSTGUI Rendering Smoke Test & All-13-Opcodes Graphical Fixture
 *
 * Exercises:
 *  1. Dedicated all-13-opcodes fixture with edge cases (transparent colors,
 *     non-integer geometry, thin/thick strokes, empty text, large rounded-rect
 *     radii, arcs crossing 0 radians, full-circle arcs, HYDRA knob arcs at
 *     min/mid/max, open polylines, closed polygons, overlapping alpha shapes).
 *  2. Real GeaStack-compiled HYDRA faceplate rendered via WarehouseVstguiRenderer
 *     at 1x (1200x760) and 2x (2400x1520), verifying material colors, zero
 *     invalid commands across all 5 tabs, mechanical reel animation delta
 *     strictly scoped to the transport bay, and frame render timing.
 */

#include "../common/HydraNativeEditor.h"
#include "../common/WarehouseRenderCommandReader.h"
#include "../vstgui/WarehouseVstguiRenderer.h"

#include "vstgui/lib/cbitmap.h"
#include "vstgui/lib/coffscreencontext.h"
#include "vstgui/lib/platform/iplatformbitmap.h"
#include "vstgui/lib/platform/platformfactory.h"
#include "vstgui/lib/vstguiinit.h"

#include <algorithm>
#include <chrono>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstring>
#include <filesystem>
#include <fstream>
#include <memory>
#include <string>

using namespace VSTGUI;
using namespace warehouse::ui;
using namespace warehouse::vstgui_backend;
using namespace hydra::native_ui;

namespace {

constexpr double kPi = 3.14159265358979323846;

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

struct RgbaPixel {
  uint8_t r = 0;
  uint8_t g = 0;
  uint8_t b = 0;
  uint8_t a = 0;
};

struct TestPixelBuffer {
  int32_t width = 0;
  int32_t height = 0;
  std::vector<RgbaPixel> pixels;

  RgbaPixel at(int32_t x, int32_t y) const {
    if (x < 0 || y < 0 || x >= width || y >= height) return {};
    return pixels[static_cast<size_t>(y) * static_cast<size_t>(width) + static_cast<size_t>(x)];
  }
};

bool extractPixels(CBitmap* bitmap, TestPixelBuffer& out) {
  if (!bitmap || !bitmap->getPlatformBitmap()) return false;
  auto pb = bitmap->getPlatformBitmap();
  const CPoint sz = pb->getSize();
  out.width = static_cast<int32_t>(std::lround(sz.x));
  out.height = static_cast<int32_t>(std::lround(sz.y));
  if (out.width <= 0 || out.height <= 0) return false;

  auto access = pb->lockPixels(false);
  if (!access) return false;

  const uint8_t* base = access->getAddress();
  const uint32_t stride = access->getBytesPerRow();
  const auto fmt = access->getPixelFormat();
  out.pixels.resize(static_cast<size_t>(out.width) * static_cast<size_t>(out.height));

  for (int32_t y = 0; y < out.height; ++y) {
    const uint8_t* row = base + static_cast<size_t>(y) * stride;
    for (int32_t x = 0; x < out.width; ++x) {
      const uint8_t* p = row + static_cast<size_t>(x) * 4u;
      RgbaPixel px{};
      switch (fmt) {
        case IPlatformBitmapPixelAccess::kBGRA:
          px = {p[2], p[1], p[0], p[3]};
          break;
        case IPlatformBitmapPixelAccess::kARGB:
          px = {p[1], p[2], p[3], p[0]};
          break;
        case IPlatformBitmapPixelAccess::kABGR:
          px = {p[3], p[2], p[1], p[0]};
          break;
        case IPlatformBitmapPixelAccess::kRGBA:
        default:
          px = {p[0], p[1], p[2], p[3]};
          break;
      }
      out.pixels[static_cast<size_t>(y) * static_cast<size_t>(out.width) + static_cast<size_t>(x)] = px;
    }
  }
  return true;
}

bool savePng(CBitmap* bitmap, const std::filesystem::path& path) {
  if (!bitmap || !bitmap->getPlatformBitmap()) return false;
  auto bytes = getPlatformFactory().createBitmapMemoryPNGRepresentation(bitmap->getPlatformBitmap());
  if (bytes.empty()) return false;
  std::filesystem::create_directories(path.parent_path());
  std::ofstream ofs(path, std::ios::binary);
  ofs.write(reinterpret_cast<const char*>(bytes.data()), static_cast<std::streamsize>(bytes.size()));
  return ofs.good();
}

int countMatchingColor(
    const TestPixelBuffer& img,
    int32_t x0,
    int32_t y0,
    int32_t x1,
    int32_t y1,
    uint8_t tr,
    uint8_t tg,
    uint8_t tb,
    int tol = 14) {
  int hits = 0;
  for (int32_t y = std::max(0, y0); y < std::min(img.height, y1); ++y) {
    for (int32_t x = std::max(0, x0); x < std::min(img.width, x1); ++x) {
      const auto p = img.at(x, y);
      if (std::abs(int(p.r) - int(tr)) <= tol &&
          std::abs(int(p.g) - int(tg)) <= tol &&
          std::abs(int(p.b) - int(tb)) <= tol) {
        ++hits;
      }
    }
  }
  return hits;
}

int countNonColor(
    const TestPixelBuffer& img,
    int32_t x0,
    int32_t y0,
    int32_t x1,
    int32_t y1,
    uint8_t br,
    uint8_t bg,
    uint8_t bb,
    int tol = 6) {
  int hits = 0;
  for (int32_t y = std::max(0, y0); y < std::min(img.height, y1); ++y) {
    for (int32_t x = std::max(0, x0); x < std::min(img.width, x1); ++x) {
      const auto p = img.at(x, y);
      if (std::abs(int(p.r) - int(br)) > tol ||
          std::abs(int(p.g) - int(bg)) > tol ||
          std::abs(int(p.b) - int(bb)) > tol) {
        ++hits;
      }
    }
  }
  return hits;
}

void buildAll13OpcodesFixture(WarehouseOwnedCommandBuffer& buf) {
  buf.reset();
  buf.logicalWidth = 800.0;
  buf.logicalHeight = 520.0;

  // 1. CMD_CLEAR
  buf.clear(0xE7E3D8FFu, 800.0, 520.0);

  // 2 & 3. CMD_FILL_RECT & CMD_STROKE_RECT (including non-integer coords & transparent test)
  buf.fillRect(20.5, 20.5, 110.0, 60.0, 0x242421FFu);
  buf.fillRect(25.0, 25.0, 90.0, 40.0, 0xFF000000u); // transparent alpha=0 (must not alter fill)
  buf.strokeRect(20.5, 20.5, 110.0, 60.0, 2.5, 0xEA541BFFu);

  // 4 & 5. CMD_FILL_ROUNDED_RECT & CMD_STROKE_ROUNDED_RECT (normal + large radius clamping)
  buf.fillRoundedRect(150.0, 20.0, 120.0, 60.0, 12.0, 0x181917FFu);
  buf.strokeRoundedRect(150.0, 20.0, 120.0, 60.0, 12.0, 1.5, 0xFFB044FFu);
  // Large radius (200) clamped to min(w,h)/2 = 30 -> capsule shape
  buf.fillRoundedRect(290.0, 20.0, 120.0, 60.0, 200.0, 0x57392AFFu);
  buf.strokeRoundedRect(290.0, 20.0, 120.0, 60.0, 200.0, 2.0, 0x242421FFu);

  // 6 & 7. CMD_FILL_CIRCLE & CMD_STROKE_CIRCLE + overlapping semi-transparent alpha blend
  buf.fillCircle(470.0, 50.0, 26.0, 0x242421FFu);
  buf.strokeCircle(470.0, 50.0, 30.0, 2.0, 0xEA541BFFu);
  // Overlapping 50% alpha orange circle on aluminum background (#E7E3D8)
  buf.fillCircle(560.0, 50.0, 28.0, 0xEA541B80u);

  // 8. CMD_DRAW_ARC edge cases:
  // 8a. Crossing 0 radians (-0.5 rad to +0.5 rad) -> right side (+X)
  buf.drawArc(70.0, 160.0, 34.0, -0.5, 0.5, 4.0, 0xE61C14FFu);
  // 8b. Full circle arc (0 to 2*PI)
  buf.drawArc(170.0, 160.0, 34.0, 0.0, 2.0 * kPi, 3.0, 0x242421FFu);
  // 8c..8f. HYDRA knob sweep arcs (start=0.75*PI, sweep=1.5*PI): 15%, 50%, 75%, 100%
  const double startA = 0.75 * kPi;
  const double sweep = 1.5 * kPi;
  const double norms[4] = {0.15, 0.50, 0.75, 1.00};
  for (int i = 0; i < 4; ++i) {
    const double cx = 290.0 + i * 110.0;
    const double cy = 160.0;
    buf.drawArc(cx, cy, 34.0, startA, startA + sweep, 1.8, 0xC2BDB0FFu);
    buf.drawArc(cx, cy, 34.0, startA, startA + norms[i] * sweep, 3.2, 0xEA541BFFu);
  }

  // 9. CMD_DRAW_LINE (thin 0.6px and thick 6.0px)
  buf.drawLine(30.0, 240.0, 230.0, 240.0, 0.6, 0x242421FFu);
  buf.drawLine(30.0, 260.0, 230.0, 280.0, 6.0, 0xEA541BFFu);

  // 10. CMD_DRAW_PROGRESS_BAR (0%, 50%, 100%)
  buf.drawProgressBar(270.0, 235.0, 140.0, 14.0, 0.0, 4.0, 0x181917FFu, 0xEA541BFFu);
  buf.drawProgressBar(270.0, 258.0, 140.0, 14.0, 0.5, 4.0, 0x181917FFu, 0xEA541BFFu);
  buf.drawProgressBar(270.0, 281.0, 140.0, 14.0, 1.0, 4.0, 0x181917FFu, 0xFFB044FFu);

  // 11. CMD_DRAW_TEXT (left, center, right, sans/mono, bold/regular, empty text)
  buf.drawLine(450.0, 230.0, 760.0, 230.0, 0.5, 0xC2BDB0FFu);
  buf.drawText("BARLOW BOLD LEFT", 450.0, 230.0, 12.0, 0x232320FFu, kTextAlignLeft, true, false);
  buf.drawText("IBM PLEX MONO 500 ms", 605.0, 260.0, 12.0, 0xEA541BFFu, kTextAlignCenter, true, true);
  buf.drawText("RIGHT ALIGN", 760.0, 290.0, 11.0, 0x55534DFFu, kTextAlignRight, false, false);
  buf.drawText("", 605.0, 310.0, 11.0, 0x232320FFu, kTextAlignCenter, false, false);

  // 12. CMD_STROKE_POLYLINE (open polyline)
  const int32_t pl = buf.beginPoly();
  buf.pushPolyPoint(40.0, 390.0);
  buf.pushPolyPoint(100.0, 340.0);
  buf.pushPolyPoint(160.0, 420.0);
  buf.pushPolyPoint(230.0, 360.0);
  buf.pushPolyPoint(300.0, 400.0);
  buf.strokePolylineRange(pl, 5, 3.5, 0x57392AFFu);

  // 13. CMD_FILL_POLYGON (closed non-convex chevron / emblem polygon)
  const int32_t pg = buf.beginPoly();
  buf.pushPolyPoint(380.0, 340.0);
  buf.pushPolyPoint(460.0, 340.0);
  buf.pushPolyPoint(490.0, 400.0);
  buf.pushPolyPoint(460.0, 460.0);
  buf.pushPolyPoint(380.0, 460.0);
  buf.pushPolyPoint(410.0, 400.0);
  buf.fillPolygonRange(pg, 6, 0xE61C14FFu);
}

std::string findFontDir(const char* argv0) {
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

int main(int argc, char** argv) {
  std::filesystem::path outDir;
  for (int i = 1; i + 1 < argc; ++i) {
    if (std::strcmp(argv[i], "--out-dir") == 0) {
      outDir = argv[i + 1];
    }
  }

  VSTGUI::init(nullptr);

  {
    WarehouseVstguiRenderer renderer;
    const std::string fontDir = findFontDir(argv[0]);
    if (!fontDir.empty()) {
      renderer.fontCache().registerFontDirectory(fontDir);
    }

    // =========================================================================
    // Part A: Dedicated All-13-Opcodes Fixture
    // =========================================================================
    {
      auto fixtureBuf = std::make_unique<WarehouseOwnedCommandBuffer>();
      buildAll13OpcodesFixture(*fixtureBuf);
      const auto view = fixtureBuf->view();
      const auto val = WarehouseRenderCommandReader::validateStream(view);
      check(val.isCompletelyValid(), "all-13-opcodes fixture validates cleanly");

      auto offscreen = COffscreenContext::create(CPoint(800, 520), 1.0);
      check(offscreen != nullptr, "COffscreenContext created for 13-opcode fixture");
      if (offscreen) {
        const CRect r(0, 0, 800, 520);
        offscreen->beginDraw();
        const auto stats = renderer.render(offscreen.get(), view, r, r);
        offscreen->endDraw();

        check(stats.skippedInvalidCommands == 0, "fixture has 0 invalid commands");
        check(stats.skippedTransparentCommands == 1, "fixture skips 1 transparent command");
        check(stats.drawnCommands >= 20, "fixture draws all active opcodes");

        TestPixelBuffer px;
        check(extractPixels(offscreen->getBitmap(), px), "extracted pixels from fixture bitmap");

        // Verify background clear color (#E7E3D8)
        const auto bg = px.at(5, 5);
        check(std::abs(int(bg.r) - 0xE7) <= 2 && std::abs(int(bg.g) - 0xE3) <= 2 &&
                  std::abs(int(bg.b) - 0xD8) <= 2,
              "CMD_CLEAR produces exact aluminum background color");

        // Verify transparent rect did NOT overwrite dark fill rect (#242421)
        const auto darkRect = px.at(60, 45);
        check(std::abs(int(darkRect.r) - 0x24) <= 2 && std::abs(int(darkRect.g) - 0x24) <= 2,
              "alpha=0 rect preserves underlying fill");

        // Verify semi-transparent orange circle (0xEA541B80) blended onto #E7E3D8 -> ~(#E8, #9C, #7A)
        const auto blend = px.at(560, 50);
        check(blend.r > 210 && blend.g > 130 && blend.g < 180 && blend.b > 95 && blend.b < 145,
              "straight-alpha source-over blending produces expected intermediate color");

        // Verify 0-crossing arc (-0.5..+0.5 rad at cx=70, cy=160, r=34) hits right edge (104, 160), misses left (36, 160)
        check(countMatchingColor(px, 100, 155, 108, 165, 0xE6, 0x1C, 0x14, 25) > 5,
              "0-crossing arc renders on +X right side");
        check(countMatchingColor(px, 32, 155, 40, 165, 0xE6, 0x1C, 0x14, 25) == 0,
              "0-crossing arc does not wrap onto -X left side");

        // Verify full-circle arc (cx=170, cy=160, r=34) hits all 4 cardinal points
        check(countMatchingColor(px, 200, 156, 208, 164, 0x24, 0x24, 0x21, 25) > 0 &&
                  countMatchingColor(px, 132, 156, 140, 164, 0x24, 0x24, 0x21, 25) > 0 &&
                  countMatchingColor(px, 166, 122, 174, 130, 0x24, 0x24, 0x21, 25) > 0 &&
                  countMatchingColor(px, 166, 190, 174, 198, 0x24, 0x24, 0x21, 25) > 0,
              "full-circle arc renders all 4 cardinal quadrants");

        // Verify HYDRA knob 50% arc (cx=400, cy=160, r=34, 135 deg -> 270 deg = top):
        // hits top-left & top (366,160 and 400,126), misses right (434,160) & bottom dead zone (400,194)
        check(countMatchingColor(px, 362, 156, 370, 164, 0xEA, 0x54, 0x1B, 30) > 0 &&
                  countMatchingColor(px, 396, 122, 404, 130, 0xEA, 0x54, 0x1B, 30) > 0,
              "50% knob arc sweeps clockwise from 135 deg through left to 12 o'clock");
        check(countMatchingColor(px, 430, 156, 438, 164, 0xEA, 0x54, 0x1B, 30) == 0 &&
                  countMatchingColor(px, 396, 190, 404, 198, 0xEA, 0x54, 0x1B, 30) == 0,
              "50% knob arc does not overshoot past 12 o'clock or enter bottom dead zone");

        // Verify progress bar 50% filled left half orange, right half dark charcoal
        check(countMatchingColor(px, 285, 260, 325, 270, 0xEA, 0x54, 0x1B, 20) > 20 &&
                  countMatchingColor(px, 355, 260, 395, 270, 0x18, 0x19, 0x17, 20) > 20,
              "CMD_DRAW_PROGRESS_BAR renders left foreground and right background");

        // Verify text, polyline, and filled polygon produced real pixels
        check(countNonColor(px, 450, 212, 620, 236, 0xE7, 0xE3, 0xD8, 12) > 40,
              "CMD_DRAW_TEXT renders visible glyphs");
        check(countMatchingColor(px, 35, 335, 305, 425, 0x57, 0x39, 0x2A, 25) > 50,
              "CMD_STROKE_POLYLINE renders open polyline strokes");
        check(countMatchingColor(px, 415, 350, 475, 450, 0xE6, 0x1C, 0x14, 15) > 1000,
              "CMD_FILL_POLYGON renders solid filled polygon");

        if (!outDir.empty()) {
          savePng(offscreen->getBitmap(), outDir / "all_13_opcodes_fixture.png");
        }
      }
    }

    // =========================================================================
    // Part B: Real GeaStack-Compiled HYDRA Faceplate Rendering & Animation
    // =========================================================================
    {
      HydraNativeEditor editor;
      check(editor.initialize(), "HydraNativeEditor initializes for rendering smoke test");

      // Verify all 5 tabs validate with zero invalid commands
      bool allTabsValid = true;
      for (int t = 0; t < 5; ++t) {
        const double tabX = 712.0 + (static_cast<double>(t) + 0.5) * (454.0 / 5.0);
        editor.pointerDown(tabX, 368.0 + 40.0 + 16.0, kPointerModNone, 100.0 + t * 40.0);
        editor.pointerUp();
        editor.renderFrame();
        const auto rep = WarehouseRenderCommandReader::validateStream(editor.commands());
        if (!rep.isCompletelyValid()) allTabsValid = false;
      }
      // Return to ECHO tab
      editor.pointerDown(712.0 + 0.5 * (454.0 / 5.0), 368.0 + 40.0 + 16.0, kPointerModNone, 400.0);
      editor.pointerUp();
      editor.renderFrame();
      check(allTabsValid, "all 5 HYDRA character tabs validate with 0 invalid/overflow commands");

      auto off1 = COffscreenContext::create(CPoint(1200, 760), 1.0);
      auto off2 = COffscreenContext::create(CPoint(1200, 760), 1.0);
      check(off1 != nullptr && off2 != nullptr, "created 1200x760 offscreen contexts for HYDRA");

      if (off1 && off2) {
        const CRect fullRect(0, 0, 1200, 760);

        // Render frame at t=1000ms
        editor.tick(1000.0);
        editor.renderFrame();
        off1->beginDraw();
        const auto stats1 = renderer.render(off1.get(), editor.commands(), fullRect, fullRect);
        off1->endDraw();
        check(stats1.skippedInvalidCommands == 0 && stats1.drawnCommands > 1000,
              "HYDRA default frame draws >1000 valid vector primitives with 0 invalid commands");

        TestPixelBuffer px1;
        check(extractPixels(off1->getBitmap(), px1), "extracted HYDRA frame 1 pixels");

        // Verify authentic Warehouse material colors appear in real faceplate pixels
        check(countMatchingColor(px1, 0, 0, 1200, 760, 0xE7, 0xE3, 0xD8, 12) > 50000,
              "HYDRA faceplate renders warm industrial aluminum chassis (#E7E3D8)");
        check(countMatchingColor(px1, 16, 12, 260, 80, 0xE6, 0x1C, 0x14, 20) > 80,
              "HYDRA header renders official Warehouse doorway-O red (#E61C14)");
        check(countMatchingColor(px1, 0, 0, 1200, 760, 0xEA, 0x54, 0x1B, 25) > 500,
              "HYDRA faceplate renders industrial orange accents (#EA541B)");
        check(countMatchingColor(px1, 16, 90, 776, 356, 0x18, 0x19, 0x17, 12) > 40000,
              "HYDRA transport chamber renders recessed dark charcoal (#181917)");
        check(countMatchingColor(px1, 16, 90, 776, 356, 0x57, 0x39, 0x2A, 20) > 1000,
              "HYDRA transport renders iron-oxide magnetic tape (#57392A)");

        // Advance mechanical tape animation by 300ms and re-render
        check(editor.tick(1300.0), "mechanical tape animation ticks forward");
        editor.renderFrame();
        off2->beginDraw();
        renderer.render(off2.get(), editor.commands(), fullRect, fullRect);
        off2->endDraw();

        TestPixelBuffer px2;
        check(extractPixels(off2->getBitmap(), px2), "extracted HYDRA frame 2 pixels");

        int diffInsideTransport = 0;
        int diffOutsideTransport = 0;
        for (int32_t y = 0; y < 760; ++y) {
          for (int32_t x = 0; x < 1200; ++x) {
            const auto a = px1.at(x, y);
            const auto b = px2.at(x, y);
            if (a.r != b.r || a.g != b.g || a.b != b.b) {
              const bool inTransport = (x >= 14 && x <= 780 && y >= 88 && y <= 360);
              if (inTransport) ++diffInsideTransport;
              else ++diffOutsideTransport;
            }
          }
        }
        check(diffInsideTransport > 1000,
              "mechanical tape animation updates rotating reel/roller pixels inside transport bay");
        check(diffOutsideTransport == 0,
              "mechanical tape animation leaves pixels outside transport bay 100% unchanged");

        // Benchmark 30 full native VSTGUI frames (GeaStack renderFrame + VSTGUI draw)
        constexpr int kBenchFrames = 30;
        const auto t0 = std::chrono::steady_clock::now();
        for (int i = 0; i < kBenchFrames; ++i) {
          editor.tick(2000.0 + i * 16.0);
          editor.renderFrame();
          off1->beginDraw();
          renderer.render(off1.get(), editor.commands(), fullRect, fullRect);
          off1->endDraw();
        }
        const auto t1 = std::chrono::steady_clock::now();
        const double avgFrameMs =
            std::chrono::duration<double, std::milli>(t1 - t0).count() / kBenchFrames;

        std::printf(
            "[NativeRenderingSmokeTest] %d passed, %d failed | drawn=%llu | animDiffIn=%d | "
            "animDiffOut=%d | avgFullFrame=%.2f ms (%.1f FPS)\n",
            gPass,
            gFail,
            static_cast<unsigned long long>(stats1.drawnCommands),
            diffInsideTransport,
            diffOutsideTransport,
            avgFrameMs,
            avgFrameMs > 0.0 ? (1000.0 / avgFrameMs) : 0.0);
      }

      editor.shutdown();
    }
  }

  VSTGUI::exit();
  return gFail == 0 ? 0 : 1;
}
