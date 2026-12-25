#ifndef WAREHOUSE_VSTGUI_RENDERER_H
#define WAREHOUSE_VSTGUI_RENDERER_H

#include "../common/WarehouseRenderCommandReader.h"
#include "../common/WarehouseRenderCommands.h"
#include "WarehouseFontCache.h"

#include "vstgui/lib/cdrawcontext.h"
#include "vstgui/lib/crect.h"

#include <cstdint>
#include <string>

namespace warehouse::vstgui_backend {

struct RendererFrameStats {
  uint64_t drawnCommands = 0;
  uint64_t culledCommands = 0;
  uint64_t skippedInvalidCommands = 0;
  uint64_t skippedTransparentCommands = 0;
};

/**
 * Generic, product-agnostic Warehouse Plugins VSTGUI vector renderer.
 *
 * Consumes a bounded `WarehouseRenderCommandView` (opcodes 1..13) and renders
 * pure vector graphics onto any `VSTGUI::CDrawContext` (live desktop window
 * or headless `VSTGUI::COffscreenContext`) with Canvas 2D semantic parity:
 *   - Logical origin top-left, +Y downward, uniform aspect-preserving scaling
 *   - Straight-alpha 0xRRGGBBAA color unpacking and source-over blending
 *   - Round lineCap and lineJoin, antialiasing enabled
 *   - Exact Canvas 2D quadratic-corner rounded rectangles via equivalent cubic Beziers
 *   - Clockwise arcs in radians -> degrees (including 0-crossing and full-circle arcs)
 *   - Exact Canvas 2D alphabetic baseline text positioning via CPoint drawString
 *   - Open polylines and closed polygons from validated vertex ranges
 *
 * Strictly independent of HYDRA parameters, presets, DSP, audio, or DAW hosts.
 */
class WarehouseVstguiRenderer {
public:
  WarehouseVstguiRenderer();
  ~WarehouseVstguiRenderer() = default;

  WarehouseVstguiRenderer(const WarehouseVstguiRenderer&) = delete;
  WarehouseVstguiRenderer& operator=(const WarehouseVstguiRenderer&) = delete;

  /**
   * Computes the uniform aspect-preserving fitted rectangle inside `viewRect`
   * for a logical canvas of `(logicalWidth, logicalHeight)`.
   */
  static VSTGUI::CRect computeFittedRect(
      const VSTGUI::CRect& viewRect,
      double logicalWidth,
      double logicalHeight) noexcept;

  /**
   * Maps a view-local point back into logical coordinates using the exact same
   * aspect-preserving transform as `render(...)`.
   */
  static bool viewToLogical(
      const VSTGUI::CPoint& viewPos,
      const VSTGUI::CRect& viewRect,
      double logicalWidth,
      double logicalHeight,
      double& outLogicalX,
      double& outLogicalY) noexcept;

  /** Unpacks a 0xRRGGBBAA color word into a VSTGUI straight-alpha CColor. */
  static VSTGUI::CColor unpackColor(uint32_t rgba) noexcept;

  /**
   * Renders all valid commands in `view` onto `ctx`.
   * Returns per-frame draw/cull/validation counters.
   */
  RendererFrameStats render(
      VSTGUI::CDrawContext* ctx,
      const warehouse::ui::WarehouseRenderCommandView& view,
      const VSTGUI::CRect& viewRect,
      const VSTGUI::CRect& updateRect);

  WarehouseFontCache& fontCache() noexcept { return fontCache_; }
  const WarehouseFontCache& fontCache() const noexcept { return fontCache_; }

  const RendererFrameStats& lastStats() const noexcept { return lastStats_; }

private:
  static void buildQuadraticRoundedRectPath(
      VSTGUI::CGraphicsPath& path,
      VSTGUI::CCoord x,
      VSTGUI::CCoord y,
      VSTGUI::CCoord w,
      VSTGUI::CCoord h,
      VSTGUI::CCoord radX,
      VSTGUI::CCoord radY);

  WarehouseFontCache fontCache_{};
  std::string textScratch_{};
  RendererFrameStats lastStats_{};
};

} // namespace warehouse::vstgui_backend

#endif /* WAREHOUSE_VSTGUI_RENDERER_H */
