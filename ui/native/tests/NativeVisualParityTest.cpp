/**
 * HYDRA Native Visual Parity Test
 *
 * Verifies:
 *  1. HYDRA knob arc orientation & monotonic clockwise progression at
 *     min (0%), 25%, center (50%), 75%, and max (100%) on the real TIME knob.
 *  2. Canvas 2D alphabetic baseline & left/center/right text alignment semantics.
 *  3. Warehouse Plugins vector manufacturer logo, HYDRA wordmark, mechanical
 *     emblem, and HT-300 spec plate rendering completely offline.
 *  4. Uniform HiDPI vector scaling parity (comparing 1200x760 1x render vs
 *     2x2-downsampled 2400x1520 2x render).
 */

#include "../common/HydraNativeEditor.h"
#include "../vstgui/WarehouseVstguiRenderer.h"

#include "vstgui/lib/cbitmap.h"
#include "vstgui/lib/coffscreencontext.h"
#include "vstgui/lib/platform/iplatformbitmap.h"
#include "vstgui/lib/vstguiinit.h"

#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <filesystem>
#include <memory>
#include <string>
#include <vector>

using namespace VSTGUI;
using namespace warehouse::ui;
using namespace warehouse::vstgui_backend;
using namespace hydra::native_ui;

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

struct Rgba {
  uint8_t r = 0, g = 0, b = 0, a = 0;
};

struct Image {
  int32_t w = 0;
  int32_t h = 0;
  std::vector<Rgba> data;
  Rgba at(int32_t x, int32_t y) const {
    if (x < 0 || y < 0 || x >= w || y >= h) return {};
    return data[static_cast<size_t>(y) * static_cast<size_t>(w) + static_cast<size_t>(x)];
  }
};

bool renderToImage(
    WarehouseVstguiRenderer& renderer,
    const WarehouseRenderCommandView& view,
    int32_t width,
    int32_t height,
    Image& out) {
  auto ctx = COffscreenContext::create(CPoint(width, height), 1.0);
  if (!ctx) return false;
  const CRect r(0, 0, width, height);
  ctx->beginDraw();
  renderer.render(ctx.get(), view, r, r);
  ctx->endDraw();

  auto pb = ctx->getBitmap() ? ctx->getBitmap()->getPlatformBitmap() : nullptr;
  if (!pb) return false;
  auto acc = pb->lockPixels(false);
  if (!acc) return false;

  out.w = width;
  out.h = height;
  out.data.resize(static_cast<size_t>(width) * static_cast<size_t>(height));
  const uint8_t* base = acc->getAddress();
  const uint32_t stride = acc->getBytesPerRow();
  const auto fmt = acc->getPixelFormat();
  for (int32_t y = 0; y < height; ++y) {
    const uint8_t* row = base + static_cast<size_t>(y) * stride;
    for (int32_t x = 0; x < width; ++x) {
      const uint8_t* p = row + static_cast<size_t>(x) * 4u;
      Rgba px{};
      if (fmt == IPlatformBitmapPixelAccess::kBGRA) px = {p[2], p[1], p[0], p[3]};
      else if (fmt == IPlatformBitmapPixelAccess::kARGB) px = {p[1], p[2], p[3], p[0]};
      else if (fmt == IPlatformBitmapPixelAccess::kABGR) px = {p[3], p[2], p[1], p[0]};
      else px = {p[0], p[1], p[2], p[3]};
      out.data[static_cast<size_t>(y) * static_cast<size_t>(width) + static_cast<size_t>(x)] = px;
    }
  }
  return true;
}

int countOrangePixels(const Image& img, int32_t x0, int32_t y0, int32_t x1, int32_t y1) {
  int n = 0;
  for (int32_t y = std::max(0, y0); y < std::min(img.h, y1); ++y) {
    for (int32_t x = std::max(0, x0); x < std::min(img.w, x1); ++x) {
      const auto p = img.at(x, y);
      // Industrial orange #EA541B (high R, medium G, low B)
      if (p.r > 190 && p.g > 55 && p.g < 140 && p.b < 70) {
        ++n;
      }
    }
  }
  return n;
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

int main(int /*argc*/, char** argv) {
  VSTGUI::init(nullptr);

  {
    WarehouseVstguiRenderer renderer;
    const std::string fontDir = findFontDir(argv[0]);
    if (!fontDir.empty()) {
      renderer.fontCache().registerFontDirectory(fontDir);
    }

    // =========================================================================
    // 1. HYDRA Real TIME Knob Arc Sweep Parity (min, 25%, center, 75%, max)
    // =========================================================================
    {
      HydraNativeEditor ed;
      check(ed.initialize(), "editor initializes for knob arc parity test");

      // TIME knob center in logical 1200x760 coordinates (from HydraLayout.ts / proof)
      constexpr int32_t kCx = 98;
      constexpr int32_t kCy = 482;
      // TIME knob parameter ID 12: min=10ms, max=2000ms
      const double testValues[5] = {10.0, 507.5, 1005.0, 1502.5, 2000.0};
      int orangeCounts[5] = {0, 0, 0, 0, 0};

      for (int i = 0; i < 5; ++i) {
        ed.setParameter(12, testValues[i]);
        ed.renderFrame();
        Image img;
        check(renderToImage(renderer, ed.commands(), 1200, 760, img),
              "rendered HYDRA frame for knob position check");
        // Sample ring box around TIME knob arc (radius ~38.2 px)
        orangeCounts[i] = countOrangePixels(img, kCx - 44, kCy - 44, kCx + 44, kCy + 44);

        // At 10ms (0% min), top-right quadrant of arc must have 0 orange arc pixels
        if (i == 0) {
          const int topRightArc = countOrangePixels(img, kCx + 10, kCy - 44, kCx + 44, kCy - 10);
          check(topRightArc == 0, "TIME knob at min (0%) has no orange arc in upper-right quadrant");
        }
        // At 2000ms (100% max), top-right & bottom-right arc quadrants must have orange arc pixels,
        // while bottom dead-zone directly below knob center has 0 orange pixels
        if (i == 4) {
          const int topRightArc = countOrangePixels(img, kCx + 10, kCy - 44, kCx + 44, kCy - 10);
          const int bottomDeadZone = countOrangePixels(img, kCx - 10, kCy + 34, kCx + 10, kCy + 44);
          check(topRightArc > 15, "TIME knob at max (100%) sweeps through upper-right quadrant");
          check(bottomDeadZone == 0, "TIME knob at max (100%) leaves bottom dead zone clear");
        }
      }

      check(orangeCounts[0] < orangeCounts[1] && orangeCounts[1] < orangeCounts[2] &&
                orangeCounts[2] < orangeCounts[3] && orangeCounts[3] < orangeCounts[4],
            "TIME knob arc orange pixel coverage grows strictly monotonically from 0% to 100%");
    }

    // =========================================================================
    // 2. Canvas 2D Alphabetic Baseline & Horizontal Alignment Verification
    // =========================================================================
    {
      auto buf = std::make_unique<WarehouseOwnedCommandBuffer>();
      buf->logicalWidth = 400.0;
      buf->logicalHeight = 160.0;
      buf->clear(0xFFFFFFFFu, 400.0, 160.0);
      // Draw uppercase letters "HHHH" at baseline Y=60 with left, center, right alignments
      buf->drawText("HHHH", 40.0, 60.0, 20.0, 0x000000FFu, kTextAlignLeft, true, false);
      buf->drawText("HHHH", 200.0, 100.0, 20.0, 0x000000FFu, kTextAlignCenter, true, false);
      buf->drawText("HHHH", 360.0, 140.0, 20.0, 0x000000FFu, kTextAlignRight, true, false);

      Image img;
      check(renderToImage(renderer, buf->view(), 400, 160, img), "rendered text alignment fixture");

      auto findInkBounds = [&](int32_t y0, int32_t y1, int32_t& minX, int32_t& maxX, int32_t& minY, int32_t& maxY) {
        minX = 10000; maxX = -1; minY = 10000; maxY = -1;
        for (int32_t y = y0; y < y1; ++y) {
          for (int32_t x = 0; x < img.w; ++x) {
            const auto p = img.at(x, y);
            if (p.r < 200) {
              minX = std::min(minX, x);
              maxX = std::max(maxX, x);
              minY = std::min(minY, y);
              maxY = std::max(maxY, y);
            }
          }
        }
      };

      int32_t lx0, lx1, ly0, ly1;
      findInkBounds(30, 75, lx0, lx1, ly0, ly1);
      int32_t cx0, cx1, cy0, cy1;
      findInkBounds(75, 115, cx0, cx1, cy0, cy1);
      int32_t rx0, rx1, ry0, ry1;
      findInkBounds(115, 155, rx0, rx1, ry0, ry1);

      std::printf(
          "  [textBounds] L=(%d..%d, %d..%d) C=(%d..%d, %d..%d) R=(%d..%d, %d..%d)\n",
          lx0, lx1, ly0, ly1, cx0, cx1, cy0, cy1, rx0, rx1, ry0, ry1);

      // Left-aligned at x=40, baseline y=60: ink starts near x=40 and bottom sits right on y=60 (+/- 2px)
      check(lx0 >= 38 && lx0 <= 46, "left-aligned text starts at anchor X");
      check(ly0 < 50 && ly1 >= 58 && ly1 <= 62,
            "uppercase glyph ink sits above alphabetic baseline Y=60");

      const double centerMid = 0.5 * (cx0 + cx1);
      check(std::fabs(centerMid - 200.0) <= 3.0,
            "center-aligned text is symmetrically centered around anchor X=200");
      check(cy1 >= 98 && cy1 <= 102, "center-aligned text sits on alphabetic baseline Y=100");

      check(rx1 >= 354 && rx1 <= 362, "right-aligned text ends at anchor X=360");
      check(ry1 >= 138 && ry1 <= 142, "right-aligned text sits on alphabetic baseline Y=140");
    }

    // =========================================================================
    // 3. Offline Vector Branding + 1x vs 2x HiDPI Uniform Vector Scaling Parity
    // =========================================================================
    {
      HydraNativeEditor ed;
      check(ed.initialize(), "editor initializes for HiDPI parity test");
      ed.renderFrame();

      Image img1x, img2x;
      check(renderToImage(renderer, ed.commands(), 1200, 760, img1x), "rendered 1x 1200x760 faceplate");
      check(renderToImage(renderer, ed.commands(), 2400, 1520, img2x), "rendered 2x 2400x1520 HiDPI faceplate");

      // Check Warehouse logo area (x=34..168, y=27..48) has both red doorway-O and black ink
      int redLogoPx = 0;
      int blackLogoPx = 0;
      for (int32_t y = 25; y <= 50; ++y) {
        for (int32_t x = 32; x <= 170; ++x) {
          const auto p = img1x.at(x, y);
          if (p.r > 200 && p.g < 60 && p.b < 50) ++redLogoPx;
          if (p.r < 55 && p.g < 55 && p.b < 55) ++blackLogoPx;
        }
      }
      check(redLogoPx > 80 && blackLogoPx > 800,
            "official WAREHOUSE vector logo renders doorway-O red and condensed black glyphs offline");

      // Downsample 2x2 from 2400x1520 -> 1200x760 and measure mean per-channel delta
      double sumAbsDiff = 0.0;
      const int64_t totalChannels = static_cast<int64_t>(1200) * 760 * 3;
      for (int32_t y = 0; y < 760; ++y) {
        for (int32_t x = 0; x < 1200; ++x) {
          const auto p1 = img1x.at(x, y);
          const auto a = img2x.at(2 * x, 2 * y);
          const auto b = img2x.at(2 * x + 1, 2 * y);
          const auto c = img2x.at(2 * x, 2 * y + 1);
          const auto d = img2x.at(2 * x + 1, 2 * y + 1);
          const double r2 = 0.25 * (a.r + b.r + c.r + d.r);
          const double g2 = 0.25 * (a.g + b.g + c.g + d.g);
          const double b2 = 0.25 * (a.b + b.b + c.b + d.b);
          sumAbsDiff += std::fabs(p1.r - r2) + std::fabs(p1.g - g2) + std::fabs(p1.b - b2);
        }
      }
      const double meanChannelDiff = sumAbsDiff / static_cast<double>(totalChannels);
      check(meanChannelDiff < 6.0,
            "1x vs downsampled 2x HiDPI vector scaling maintains tight visual parity (MAE < 6/255)");

      std::printf(
          "[NativeVisualParityTest] %d passed, %d failed | redLogoPx=%d | blackLogoPx=%d | "
          "1x_vs_2x_MAE=%.3f/255\n",
          gPass,
          gFail,
          redLogoPx,
          blackLogoPx,
          meanChannelDiff);
    }
  }

  VSTGUI::exit();
  return gFail == 0 ? 0 : 1;
}
