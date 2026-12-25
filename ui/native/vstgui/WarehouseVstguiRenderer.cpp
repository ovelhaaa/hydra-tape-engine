/**
 * Warehouse Plugins — Generic Native VSTGUI CDrawContext Vector Renderer
 *
 * Adapted and generalized from MORSE (`ovelhaaa/morse`,
 * plugin/gui/vstgui/MorseVstguiRenderer.cpp), removing all MORSE-specific
 * assumptions and adding exact Canvas 2D parity for quadratic rounded corners,
 * alphabetic baseline text positioning, mono/sans font roles, sub-pixel stroke
 * widths, full-circle arcs, and strict bounds validation.
 */

#include "WarehouseVstguiRenderer.h"

#include "vstgui/lib/cgraphicspath.h"
#include "vstgui/lib/clinestyle.h"
#include "vstgui/lib/cstring.h"

#include <algorithm>
#include <cmath>

namespace warehouse::vstgui_backend {
namespace {

constexpr double kPi = 3.14159265358979323846;
constexpr double kTwoPi = 6.28318530717958647692;
constexpr double kRadToDeg = 180.0 / kPi;
constexpr double kQuadToCubic = 2.0 / 3.0;

inline bool rectsOverlap(const VSTGUI::CRect& a, const VSTGUI::CRect& b) noexcept {
  return !(a.right < b.left || a.left > b.right || a.bottom < b.top || a.top > b.bottom);
}

inline VSTGUI::CCoord clampStrokeWidth(double logicalStroke, double scale) noexcept {
  const double scaled = logicalStroke * scale;
  if (!std::isfinite(scaled) || scaled <= 0.0) return 0.0;
  return static_cast<VSTGUI::CCoord>(std::max(0.25, scaled));
}

} // namespace

WarehouseVstguiRenderer::WarehouseVstguiRenderer() {
  textScratch_.reserve(256);
}

VSTGUI::CColor WarehouseVstguiRenderer::unpackColor(uint32_t rgba) noexcept {
  return VSTGUI::CColor(
      static_cast<uint8_t>((rgba >> 24) & 0xFFu),
      static_cast<uint8_t>((rgba >> 16) & 0xFFu),
      static_cast<uint8_t>((rgba >> 8) & 0xFFu),
      static_cast<uint8_t>(rgba & 0xFFu));
}

VSTGUI::CRect WarehouseVstguiRenderer::computeFittedRect(
    const VSTGUI::CRect& viewRect,
    double logicalWidth,
    double logicalHeight) noexcept {
  const double lw = (std::isfinite(logicalWidth) && logicalWidth > 0.0) ? logicalWidth : 1200.0;
  const double lh = (std::isfinite(logicalHeight) && logicalHeight > 0.0) ? logicalHeight : 760.0;
  const double vw = std::max(1.0, static_cast<double>(viewRect.getWidth()));
  const double vh = std::max(1.0, static_cast<double>(viewRect.getHeight()));

  const double scale = std::min(vw / lw, vh / lh);
  const double drawW = lw * scale;
  const double drawH = lh * scale;
  const double left = static_cast<double>(viewRect.left) + (vw - drawW) * 0.5;
  const double top = static_cast<double>(viewRect.top) + (vh - drawH) * 0.5;
  return VSTGUI::CRect(
      static_cast<VSTGUI::CCoord>(left),
      static_cast<VSTGUI::CCoord>(top),
      static_cast<VSTGUI::CCoord>(left + drawW),
      static_cast<VSTGUI::CCoord>(top + drawH));
}

bool WarehouseVstguiRenderer::viewToLogical(
    const VSTGUI::CPoint& viewPos,
    const VSTGUI::CRect& viewRect,
    double logicalWidth,
    double logicalHeight,
    double& outLogicalX,
    double& outLogicalY) noexcept {
  const double lw = (std::isfinite(logicalWidth) && logicalWidth > 0.0) ? logicalWidth : 1200.0;
  const double lh = (std::isfinite(logicalHeight) && logicalHeight > 0.0) ? logicalHeight : 760.0;
  const VSTGUI::CRect fitted = computeFittedRect(viewRect, lw, lh);
  const double fw = static_cast<double>(fitted.getWidth());
  const double fh = static_cast<double>(fitted.getHeight());
  if (fw <= 0.0 || fh <= 0.0) {
    outLogicalX = -10000.0;
    outLogicalY = -10000.0;
    return false;
  }
  outLogicalX = ((static_cast<double>(viewPos.x) - static_cast<double>(fitted.left)) / fw) * lw;
  outLogicalY = ((static_cast<double>(viewPos.y) - static_cast<double>(fitted.top)) / fh) * lh;
  return std::isfinite(outLogicalX) && std::isfinite(outLogicalY);
}

void WarehouseVstguiRenderer::buildQuadraticRoundedRectPath(
    VSTGUI::CGraphicsPath& path,
    VSTGUI::CCoord x,
    VSTGUI::CCoord y,
    VSTGUI::CCoord w,
    VSTGUI::CCoord h,
    VSTGUI::CCoord radX,
    VSTGUI::CCoord radY) {
  if (w <= 0.0 || h <= 0.0) return;

  const VSTGUI::CCoord rx = std::clamp<VSTGUI::CCoord>(radX, 0.0, w * 0.5);
  const VSTGUI::CCoord ry = std::clamp<VSTGUI::CCoord>(radY, 0.0, h * 0.5);
  if (rx <= 1e-4 || ry <= 1e-4) {
    path.addRect(VSTGUI::CRect(x, y, x + w, y + h));
    return;
  }

  // Exact degree elevation of Canvas 2D quadraticCurveTo(Qx, Qy, P2x, P2y)
  // into cubic Bezier: C1 = P0 + (2/3)*(Q - P0), C2 = P2 + (2/3)*(Q - P2).
  auto addQuadCorner = [&](VSTGUI::CPoint p0, VSTGUI::CPoint q, VSTGUI::CPoint p2) {
    const VSTGUI::CPoint c1(
        p0.x + (q.x - p0.x) * kQuadToCubic,
        p0.y + (q.y - p0.y) * kQuadToCubic);
    const VSTGUI::CPoint c2(
        p2.x + (q.x - p2.x) * kQuadToCubic,
        p2.y + (q.y - p2.y) * kQuadToCubic);
    path.addBezierCurve(c1, c2, p2);
  };

  const VSTGUI::CCoord x1 = x + w;
  const VSTGUI::CCoord y1 = y + h;

  path.beginSubpath(VSTGUI::CPoint(x + rx, y));
  path.addLine(VSTGUI::CPoint(x1 - rx, y));
  addQuadCorner(VSTGUI::CPoint(x1 - rx, y), VSTGUI::CPoint(x1, y), VSTGUI::CPoint(x1, y + ry));
  path.addLine(VSTGUI::CPoint(x1, y1 - ry));
  addQuadCorner(VSTGUI::CPoint(x1, y1 - ry), VSTGUI::CPoint(x1, y1), VSTGUI::CPoint(x1 - rx, y1));
  path.addLine(VSTGUI::CPoint(x + rx, y1));
  addQuadCorner(VSTGUI::CPoint(x + rx, y1), VSTGUI::CPoint(x, y1), VSTGUI::CPoint(x, y1 - ry));
  path.addLine(VSTGUI::CPoint(x, y + ry));
  addQuadCorner(VSTGUI::CPoint(x, y + ry), VSTGUI::CPoint(x, y), VSTGUI::CPoint(x + rx, y));
  path.closeSubpath();
}

RendererFrameStats WarehouseVstguiRenderer::render(
    VSTGUI::CDrawContext* ctx,
    const warehouse::ui::WarehouseRenderCommandView& view,
    const VSTGUI::CRect& viewRect,
    const VSTGUI::CRect& updateRect) {
  using namespace VSTGUI;
  using namespace warehouse::ui;

  RendererFrameStats stats{};
  lastStats_ = stats;
  if (!ctx) return stats;

  const int32_t safeCount = WarehouseRenderCommandReader::safeCommandCount(view);
  if (safeCount <= 0) return stats;

  const double lw = (std::isfinite(view.logicalWidth) && view.logicalWidth > 0.0) ? view.logicalWidth : 1200.0;
  const double lh = (std::isfinite(view.logicalHeight) && view.logicalHeight > 0.0) ? view.logicalHeight : 760.0;
  const CRect fitted = computeFittedRect(viewRect, lw, lh);

  const double sx = static_cast<double>(fitted.getWidth()) / lw;
  const double sy = static_cast<double>(fitted.getHeight()) / lh;
  const double scale = std::min(sx, sy);
  const double ox = static_cast<double>(fitted.left);
  const double oy = static_cast<double>(fitted.top);

  auto mapX = [&](double x) noexcept -> CCoord { return static_cast<CCoord>(ox + x * sx); };
  auto mapY = [&](double y) noexcept -> CCoord { return static_cast<CCoord>(oy + y * sy); };
  auto mapRect = [&](double x, double y, double w, double h) noexcept -> CRect {
    return CRect(mapX(x), mapY(y), mapX(x + w), mapY(y + h));
  };

  ctx->saveGlobalState();

  auto fillExactRect = [&](const CRect& rect, const CColor& fillCol) {
    if (auto path = owned(ctx->createGraphicsPath())) {
      path->addRect(rect);
      ctx->setFillColor(fillCol);
      ctx->drawGraphicsPath(path, CDrawContext::kPathFilled);
    } else {
      ctx->setFillColor(fillCol);
      ctx->drawRect(rect, kDrawFilled);
    }
  };

  auto strokeExactRect = [&](const CRect& rect, CCoord sw, const CColor& strokeCol) {
    if (auto path = owned(ctx->createGraphicsPath())) {
      path->addRect(rect);
      ctx->setFrameColor(strokeCol);
      ctx->setLineWidth(sw);
      ctx->drawGraphicsPath(path, CDrawContext::kPathStroked);
    } else {
      ctx->setFrameColor(strokeCol);
      ctx->setLineWidth(sw);
      ctx->drawRect(rect, kDrawStroked);
    }
  };

  // Fill any aspect-ratio letterbox margins cleanly with dark chassis background
  if (fitted != viewRect) {
    fillExactRect(viewRect, CColor(0x14, 0x15, 0x13, 0xFF));
  }

  // Clip all drawing to the fitted logical faceplate area
  CRect effectiveClip = fitted;
  if (!updateRect.isEmpty()) {
    effectiveClip.bound(updateRect);
  }
  ctx->setClipRect(effectiveClip);

  ctx->setDrawMode(kAntiAliasing | kNonIntegralMode);
  ctx->setLineStyle(CLineStyle(CLineStyle::kLineCapRound, CLineStyle::kLineJoinRound));

  DecodedRenderCommand c{};
  for (int32_t i = 0; i < safeCount; ++i) {
    if (WarehouseRenderCommandReader::decode(view, i, c) != CommandValidationError::None) {
      ++stats.skippedInvalidCommands;
      continue;
    }

    const CColor col = unpackColor(c.color);

    switch (c.opcode) {
      case kCmdClear: {
        if (col.alpha == 0) {
          ++stats.skippedTransparentCommands;
          break;
        }
        CRect r = mapRect(0.0, 0.0, c.w, c.h);
        r.bound(effectiveClip);
        if (!r.isEmpty()) {
          fillExactRect(r, col);
          ++stats.drawnCommands;
        } else {
          ++stats.culledCommands;
        }
        break;
      }

      case kCmdFillRect: {
        if (col.alpha == 0 || c.w <= 0.0 || c.h <= 0.0) {
          if (col.alpha == 0) ++stats.skippedTransparentCommands;
          break;
        }
        const CRect r = mapRect(c.x, c.y, c.w, c.h);
        if (!rectsOverlap(r, effectiveClip)) {
          ++stats.culledCommands;
          break;
        }
        fillExactRect(r, col);
        ++stats.drawnCommands;
        break;
      }

      case kCmdStrokeRect: {
        const CCoord sw = clampStrokeWidth(c.p0, scale);
        if (col.alpha == 0 || sw <= 0.0) {
          if (col.alpha == 0) ++stats.skippedTransparentCommands;
          break;
        }
        const CRect r = mapRect(c.x, c.y, c.w, c.h);
        CRect bounds = r;
        bounds.extend(sw + 1.0, sw + 1.0);
        if (!rectsOverlap(bounds, effectiveClip)) {
          ++stats.culledCommands;
          break;
        }
        strokeExactRect(r, sw, col);
        ++stats.drawnCommands;
        break;
      }

      case kCmdFillRoundedRect: {
        if (col.alpha == 0 || c.w <= 0.0 || c.h <= 0.0) {
          if (col.alpha == 0) ++stats.skippedTransparentCommands;
          break;
        }
        const CRect r = mapRect(c.x, c.y, c.w, c.h);
        if (!rectsOverlap(r, effectiveClip)) {
          ++stats.culledCommands;
          break;
        }
        const double clampedR = std::clamp(c.p0, 0.0, std::min(c.w, c.h) * 0.5);
        if (auto path = owned(ctx->createGraphicsPath())) {
          buildQuadraticRoundedRectPath(
              *path,
              r.left,
              r.top,
              r.getWidth(),
              r.getHeight(),
              static_cast<CCoord>(clampedR * sx),
              static_cast<CCoord>(clampedR * sy));
          ctx->setFillColor(col);
          ctx->drawGraphicsPath(path, CDrawContext::kPathFilled);
        } else {
          ctx->setFillColor(col);
          ctx->drawRect(r, kDrawFilled);
        }
        ++stats.drawnCommands;
        break;
      }

      case kCmdStrokeRoundedRect: {
        const CCoord sw = clampStrokeWidth(c.p1, scale);
        if (col.alpha == 0 || sw <= 0.0 || c.w <= 0.0 || c.h <= 0.0) {
          if (col.alpha == 0) ++stats.skippedTransparentCommands;
          break;
        }
        const CRect r = mapRect(c.x, c.y, c.w, c.h);
        CRect bounds = r;
        bounds.extend(sw + 1.0, sw + 1.0);
        if (!rectsOverlap(bounds, effectiveClip)) {
          ++stats.culledCommands;
          break;
        }
        const double clampedR = std::clamp(c.p0, 0.0, std::min(c.w, c.h) * 0.5);
        if (auto path = owned(ctx->createGraphicsPath())) {
          buildQuadraticRoundedRectPath(
              *path,
              r.left,
              r.top,
              r.getWidth(),
              r.getHeight(),
              static_cast<CCoord>(clampedR * sx),
              static_cast<CCoord>(clampedR * sy));
          ctx->setFrameColor(col);
          ctx->setLineWidth(sw);
          ctx->drawGraphicsPath(path, CDrawContext::kPathStroked);
        } else {
          ctx->setFrameColor(col);
          ctx->setLineWidth(sw);
          ctx->drawRect(r, kDrawStroked);
        }
        ++stats.drawnCommands;
        break;
      }

      case kCmdFillCircle: {
        if (col.alpha == 0 || c.p0 <= 0.0) {
          if (col.alpha == 0) ++stats.skippedTransparentCommands;
          break;
        }
        const CCoord rx = static_cast<CCoord>(c.p0 * sx);
        const CCoord ry = static_cast<CCoord>(c.p0 * sy);
        const CCoord cx = mapX(c.x);
        const CCoord cy = mapY(c.y);
        const CRect r(cx - rx, cy - ry, cx + rx, cy + ry);
        if (!rectsOverlap(r, effectiveClip)) {
          ++stats.culledCommands;
          break;
        }
        ctx->setFillColor(col);
        ctx->drawEllipse(r, kDrawFilled);
        ++stats.drawnCommands;
        break;
      }

      case kCmdStrokeCircle: {
        const CCoord sw = clampStrokeWidth(c.p1, scale);
        if (col.alpha == 0 || c.p0 <= 0.0 || sw <= 0.0) {
          if (col.alpha == 0) ++stats.skippedTransparentCommands;
          break;
        }
        const CCoord rx = static_cast<CCoord>(c.p0 * sx);
        const CCoord ry = static_cast<CCoord>(c.p0 * sy);
        const CCoord cx = mapX(c.x);
        const CCoord cy = mapY(c.y);
        const CRect r(cx - rx, cy - ry, cx + rx, cy + ry);
        CRect bounds = r;
        bounds.extend(sw + 1.0, sw + 1.0);
        if (!rectsOverlap(bounds, effectiveClip)) {
          ++stats.culledCommands;
          break;
        }
        ctx->setFrameColor(col);
        ctx->setLineWidth(sw);
        ctx->drawEllipse(r, kDrawStroked);
        ++stats.drawnCommands;
        break;
      }

      case kCmdDrawArc: {
        const CCoord sw = clampStrokeWidth(c.h, scale);
        if (col.alpha == 0 || c.w <= 0.0 || sw <= 0.0) {
          if (col.alpha == 0) ++stats.skippedTransparentCommands;
          break;
        }
        const CCoord rx = static_cast<CCoord>(c.w * sx);
        const CCoord ry = static_cast<CCoord>(c.w * sy);
        const CCoord cx = mapX(c.x);
        const CCoord cy = mapY(c.y);
        const CRect r(cx - rx, cy - ry, cx + rx, cy + ry);
        CRect bounds = r;
        bounds.extend(sw + 2.0, sw + 2.0);
        if (!rectsOverlap(bounds, effectiveClip)) {
          ++stats.culledCommands;
          break;
        }
        if (auto path = owned(ctx->createGraphicsPath())) {
          const double startRad = c.p0;
          const double endRad = c.p1;
          const double sweepRad = endRad - startRad;
          if (sweepRad >= kTwoPi - 1e-6) {
            // Full circle arc: explicit ellipse avoids 360->0 collapse across backends
            path->addEllipse(r);
          } else {
            // Canvas 2D ctx.arc(..., false) sweeps clockwise in screen space (+Y down).
            // VSTGUI CGraphicsPath::addArc(..., clockwise=true) matches this orientation
            // with angles expressed in degrees (0 deg = +X, 90 deg = +Y).
            path->addArc(r, startRad * kRadToDeg, endRad * kRadToDeg, true);
          }
          ctx->setFrameColor(col);
          ctx->setLineWidth(sw);
          ctx->drawGraphicsPath(path, CDrawContext::kPathStroked);
        }
        ++stats.drawnCommands;
        break;
      }

      case kCmdDrawLine: {
        const CCoord sw = clampStrokeWidth(c.p0, scale);
        if (col.alpha == 0 || sw <= 0.0) {
          if (col.alpha == 0) ++stats.skippedTransparentCommands;
          break;
        }
        const CPoint p1(mapX(c.x), mapY(c.y));
        const CPoint p2(mapX(c.w), mapY(c.h));
        CRect bounds(
            std::min(p1.x, p2.x) - sw - 1.0,
            std::min(p1.y, p2.y) - sw - 1.0,
            std::max(p1.x, p2.x) + sw + 1.0,
            std::max(p1.y, p2.y) + sw + 1.0);
        if (!rectsOverlap(bounds, effectiveClip)) {
          ++stats.culledCommands;
          break;
        }
        ctx->setFrameColor(col);
        ctx->setLineWidth(sw);
        ctx->drawLine(p1, p2);
        ++stats.drawnCommands;
        break;
      }

      case kCmdDrawProgressBar: {
        const CColor fgCol = unpackColor(c.color2);
        if ((col.alpha == 0 && fgCol.alpha == 0) || c.w <= 0.0 || c.h <= 0.0) {
          if (col.alpha == 0 && fgCol.alpha == 0) ++stats.skippedTransparentCommands;
          break;
        }
        const CRect r = mapRect(c.x, c.y, c.w, c.h);
        if (!rectsOverlap(r, effectiveClip)) {
          ++stats.culledCommands;
          break;
        }
        if (col.alpha > 0) {
          const double bgRad = std::clamp(c.p1, 0.0, std::min(c.w, c.h) * 0.5);
          if (auto bgPath = owned(ctx->createGraphicsPath())) {
            buildQuadraticRoundedRectPath(
                *bgPath,
                r.left,
                r.top,
                r.getWidth(),
                r.getHeight(),
                static_cast<CCoord>(bgRad * sx),
                static_cast<CCoord>(bgRad * sy));
            ctx->setFillColor(col);
            ctx->drawGraphicsPath(bgPath, CDrawContext::kPathFilled);
          } else {
            ctx->setFillColor(col);
            ctx->drawRect(r, kDrawFilled);
          }
        }
        const double clampedFrac = std::clamp(c.p0, 0.0, 1.0);
        const double fillW = c.w * clampedFrac;
        if (fgCol.alpha > 0 && fillW > 0.5) {
          const CRect fgRect = mapRect(c.x, c.y, fillW, c.h);
          const double fgRad = std::clamp(c.p1, 0.0, std::min(fillW, c.h) * 0.5);
          if (auto fgPath = owned(ctx->createGraphicsPath())) {
            buildQuadraticRoundedRectPath(
                *fgPath,
                fgRect.left,
                fgRect.top,
                fgRect.getWidth(),
                fgRect.getHeight(),
                static_cast<CCoord>(fgRad * sx),
                static_cast<CCoord>(fgRad * sy));
            ctx->setFillColor(fgCol);
            ctx->drawGraphicsPath(fgPath, CDrawContext::kPathFilled);
          } else {
            ctx->setFillColor(fgCol);
            ctx->drawRect(fgRect, kDrawFilled);
          }
        }
        ++stats.drawnCommands;
        break;
      }

      case kCmdDrawText: {
        if (c.text.empty() || col.alpha == 0) {
          if (col.alpha == 0) ++stats.skippedTransparentCommands;
          break;
        }
        const CCoord anchorX = mapX(c.x);
        const CCoord baselineY = mapY(c.y);
        const double scaledSize = std::max(4.0, c.w * scale);

        // Coarse vertical culling before measuring text width
        const CCoord estTop = baselineY - static_cast<CCoord>(scaledSize * 1.4);
        const CCoord estBottom = baselineY + static_cast<CCoord>(scaledSize * 0.6);
        if (estBottom < effectiveClip.top || estTop > effectiveClip.bottom) {
          ++stats.culledCommands;
          break;
        }

        const FontRole role = c.mono ? FontRole::Mono : FontRole::Sans;
        CFontRef font = fontCache_.getFont(role, c.bold, c.w, scale);
        ctx->setFont(font);
        ctx->setFontColor(col);

        textScratch_.assign(c.text.data(), c.text.size());
        const UTF8String utf8Text(textScratch_);

        CCoord drawX = anchorX;
        if (c.textAlign == kTextAlignCenter) {
          const CCoord strW = ctx->getStringWidth(utf8Text);
          drawX = anchorX - strW * 0.5;
        } else if (c.textAlign == kTextAlignRight) {
          const CCoord strW = ctx->getStringWidth(utf8Text);
          drawX = anchorX - strW;
        }

        // Exact Canvas 2D alphabetic baseline semantics: VSTGUI's
        // CDrawContext::drawString(str, CPoint(x, baselineY), true) invokes
        // IFontPainter::drawString directly at the alphabetic baseline on
        // Linux (Pango/Cairo), Windows (DirectWrite), and macOS (CoreText).
        ctx->drawString(utf8Text, CPoint(drawX, baselineY), true);
        ++stats.drawnCommands;
        break;
      }

      case kCmdStrokePolyline: {
        const CCoord sw = clampStrokeWidth(c.w, scale);
        if (col.alpha == 0 || sw <= 0.0 || c.polyCount < 2) {
          if (col.alpha == 0) ++stats.skippedTransparentCommands;
          break;
        }
        CCoord minX = mapX(c.polyX[0]);
        CCoord maxX = minX;
        CCoord minY = mapY(c.polyY[0]);
        CCoord maxY = minY;
        for (int32_t k = 1; k < c.polyCount; ++k) {
          const CCoord px = mapX(c.polyX[k]);
          const CCoord py = mapY(c.polyY[k]);
          if (px < minX) minX = px;
          if (px > maxX) maxX = px;
          if (py < minY) minY = py;
          if (py > maxY) maxY = py;
        }
        CRect bounds(minX - sw - 2.0, minY - sw - 2.0, maxX + sw + 2.0, maxY + sw + 2.0);
        if (!rectsOverlap(bounds, effectiveClip)) {
          ++stats.culledCommands;
          break;
        }
        if (auto path = owned(ctx->createGraphicsPath())) {
          path->beginSubpath(CPoint(mapX(c.polyX[0]), mapY(c.polyY[0])));
          for (int32_t k = 1; k < c.polyCount; ++k) {
            path->addLine(CPoint(mapX(c.polyX[k]), mapY(c.polyY[k])));
          }
          ctx->setFrameColor(col);
          ctx->setLineWidth(sw);
          ctx->drawGraphicsPath(path, CDrawContext::kPathStroked);
        }
        ++stats.drawnCommands;
        break;
      }

      case kCmdFillPolygon: {
        if (col.alpha == 0 || c.polyCount < 3) {
          if (col.alpha == 0) ++stats.skippedTransparentCommands;
          break;
        }
        CCoord minX = mapX(c.polyX[0]);
        CCoord maxX = minX;
        CCoord minY = mapY(c.polyY[0]);
        CCoord maxY = minY;
        for (int32_t k = 1; k < c.polyCount; ++k) {
          const CCoord px = mapX(c.polyX[k]);
          const CCoord py = mapY(c.polyY[k]);
          if (px < minX) minX = px;
          if (px > maxX) maxX = px;
          if (py < minY) minY = py;
          if (py > maxY) maxY = py;
        }
        CRect bounds(minX - 2.0, minY - 2.0, maxX + 2.0, maxY + 2.0);
        if (!rectsOverlap(bounds, effectiveClip)) {
          ++stats.culledCommands;
          break;
        }
        if (auto path = owned(ctx->createGraphicsPath())) {
          path->beginSubpath(CPoint(mapX(c.polyX[0]), mapY(c.polyY[0])));
          for (int32_t k = 1; k < c.polyCount; ++k) {
            path->addLine(CPoint(mapX(c.polyX[k]), mapY(c.polyY[k])));
          }
          path->closeSubpath();
          ctx->setFillColor(col);
          ctx->drawGraphicsPath(path, CDrawContext::kPathFilled);
        }
        ++stats.drawnCommands;
        break;
      }

      default:
        ++stats.skippedInvalidCommands;
        break;
    }
  }

  ctx->restoreGlobalState();
  lastStats_ = stats;
  return stats;
}

} // namespace warehouse::vstgui_backend
