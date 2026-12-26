#ifndef WAREHOUSE_RENDER_COMMANDS_H
#define WAREHOUSE_RENDER_COMMANDS_H

#include <algorithm>
#include <array>
#include <cstddef>
#include <cstdint>
#include <string_view>

namespace warehouse::ui {

// ============================================================================
// Portable Warehouse Plugins Render Command ABI (Opcodes 1..13)
// Authoritative source: ui/warehouse/rendering/RenderCommandBuffer.ts
// ============================================================================

inline constexpr int32_t kCmdClear = 1;
inline constexpr int32_t kCmdFillRect = 2;
inline constexpr int32_t kCmdStrokeRect = 3;
inline constexpr int32_t kCmdFillRoundedRect = 4;
inline constexpr int32_t kCmdStrokeRoundedRect = 5;
inline constexpr int32_t kCmdFillCircle = 6;
inline constexpr int32_t kCmdStrokeCircle = 7;
inline constexpr int32_t kCmdDrawArc = 8;
inline constexpr int32_t kCmdDrawLine = 9;
inline constexpr int32_t kCmdDrawText = 10;
inline constexpr int32_t kCmdDrawProgressBar = 11;
inline constexpr int32_t kCmdStrokePolyline = 12;
inline constexpr int32_t kCmdFillPolygon = 13;

inline constexpr int32_t kTextAlignLeft = 0;
inline constexpr int32_t kTextAlignCenter = 1;
inline constexpr int32_t kTextAlignRight = 2;

inline constexpr int32_t kMaxRenderCommands = 3072;
inline constexpr int32_t kMaxTextArenaChars = 24576;
inline constexpr int32_t kMaxPolyPoints = 4096;

// Pointer modifiers matching ui/warehouse/interaction/PointerState.ts
inline constexpr int32_t kPointerModNone = 0;
inline constexpr int32_t kPointerModShift = 1;
inline constexpr int32_t kPointerModAlt = 2;
inline constexpr int32_t kPointerModDoubleClick = 4;
inline constexpr int32_t kPointerModRightOrCtrl = 8;

// Portable keyboard codes & modifiers matching PointerState.ts
inline constexpr int32_t kKeyModNone = 0;
inline constexpr int32_t kKeyModShift = 1;
inline constexpr int32_t kKeyModCtrl = 2;
inline constexpr int32_t kKeyModAlt = 4;
inline constexpr int32_t kKeyModMeta = 8;

inline constexpr int32_t kKeyBackspace = 8;
inline constexpr int32_t kKeyTab = 9;
inline constexpr int32_t kKeyEnter = 13;
inline constexpr int32_t kKeyEscape = 27;
inline constexpr int32_t kKeyDelete = 127;

// UI event types matching ui/warehouse/core/UiEvents.ts
inline constexpr int32_t kUiEventNone = 0;
inline constexpr int32_t kUiEventBeginParamEdit = 1;
inline constexpr int32_t kUiEventChangeParam = 2;
inline constexpr int32_t kUiEventEndParamEdit = 3;
inline constexpr int32_t kUiEventSetParamInstant = 4;
inline constexpr int32_t kUiEventResetParamDefault = 5;
inline constexpr int32_t kUiEventTriggerTapTempo = 6;
inline constexpr int32_t kUiEventSelectPreset = 7;
inline constexpr int32_t kUiEventToggleBypass = 8;
inline constexpr int32_t kUiEventApplyParamBatch = 9;
inline constexpr int32_t kUiEventAbStateChanged = 10;
inline constexpr int32_t kUiEventPresetSave = 11;
inline constexpr int32_t kUiEventPresetSaveAs = 12;
inline constexpr int32_t kUiEventPresetLoadUser = 13;
inline constexpr int32_t kUiEventPresetRename = 14;
inline constexpr int32_t kUiEventPresetDelete = 15;
inline constexpr int32_t kUiEventPresetImport = 16;
inline constexpr int32_t kUiEventPresetExport = 17;
inline constexpr int32_t kUiEventSetUiScale = 18;
inline constexpr int32_t kUiEventPrefsChanged = 19;
inline constexpr int32_t kUiEventSelectUserPreset = 20;

struct WarehouseUiEvent {
  int32_t type = kUiEventNone;
  int32_t idA = 0;
  int32_t idB = 0;
  double valA = 0.0;
};

/**
 * Zero-copy read-only bounded view into a flat Structure-of-Arrays (SoA)
 * Warehouse Plugins RenderCommandBuffer.
 *
 * Completely independent of HYDRA parameters, GeaStack runtime types, and
 * VSTGUI headers so the generic renderer and command reader remain reusable
 * across all Warehouse Plugins instruments.
 */
struct WarehouseRenderCommandView {
  double logicalWidth = 1200.0;
  double logicalHeight = 760.0;

  int32_t commandCount = 0;
  int32_t commandCapacity = 0;
  int32_t textArenaUsed = 0;
  int32_t textArenaCapacity = 0;
  int32_t polyUsed = 0;
  int32_t polyCapacity = 0;

  int32_t overflowCount = 0;
  int32_t textOverflowCount = 0;
  int32_t polyOverflowCount = 0;

  const int32_t* opcodes = nullptr;
  const double* x = nullptr;
  const double* y = nullptr;
  const double* w = nullptr;
  const double* h = nullptr;
  const double* p0 = nullptr;
  const double* p1 = nullptr;
  const double* p2 = nullptr;
  const uint32_t* color = nullptr;
  const uint32_t* color2 = nullptr;
  const int32_t* textOffset = nullptr;
  const int32_t* textLength = nullptr;

  const uint8_t* textArena = nullptr;
  const double* polyX = nullptr;
  const double* polyY = nullptr;

  bool hasValidCommandArrays() const noexcept {
    return opcodes != nullptr && x != nullptr && y != nullptr && w != nullptr &&
           h != nullptr && p0 != nullptr && p1 != nullptr && p2 != nullptr &&
           color != nullptr && color2 != nullptr && textOffset != nullptr &&
           textLength != nullptr;
  }

  bool isEmpty() const noexcept { return commandCount <= 0 || !hasValidCommandArrays(); }
};

/**
 * Self-contained pre-allocated SoA command buffer for standalone fixtures,
 * unit tests, and accessor-copy fallback paths. Mirrors RenderCommandBuffer.ts
 * exact field encoding without per-frame heap allocation.
 */
class WarehouseOwnedCommandBuffer {
public:
  double logicalWidth = 1200.0;
  double logicalHeight = 760.0;

  int32_t count = 0;
  int32_t textArenaUsed = 0;
  int32_t polyUsed = 0;
  int32_t overflowCount = 0;
  int32_t textOverflowCount = 0;
  int32_t polyOverflowCount = 0;

  std::array<int32_t, kMaxRenderCommands> opcodes{};
  std::array<double, kMaxRenderCommands> x{};
  std::array<double, kMaxRenderCommands> y{};
  std::array<double, kMaxRenderCommands> w{};
  std::array<double, kMaxRenderCommands> h{};
  std::array<double, kMaxRenderCommands> p0{};
  std::array<double, kMaxRenderCommands> p1{};
  std::array<double, kMaxRenderCommands> p2{};
  std::array<uint32_t, kMaxRenderCommands> color{};
  std::array<uint32_t, kMaxRenderCommands> color2{};
  std::array<int32_t, kMaxRenderCommands> textOffset{};
  std::array<int32_t, kMaxRenderCommands> textLength{};

  std::array<uint8_t, kMaxTextArenaChars> textArena{};
  std::array<double, kMaxPolyPoints> polyX{};
  std::array<double, kMaxPolyPoints> polyY{};

  void reset() noexcept {
    count = 0;
    textArenaUsed = 0;
    polyUsed = 0;
    overflowCount = 0;
    textOverflowCount = 0;
    polyOverflowCount = 0;
  }

  void pushRaw(
      int32_t opcode,
      double cx,
      double cy,
      double cw,
      double ch,
      double cp0,
      double cp1,
      double cp2,
      uint32_t col,
      uint32_t col2,
      int32_t tOff,
      int32_t tLen) noexcept {
    if (count >= kMaxRenderCommands) {
      ++overflowCount;
      return;
    }
    const size_t idx = static_cast<size_t>(count);
    opcodes[idx] = opcode;
    x[idx] = cx;
    y[idx] = cy;
    w[idx] = cw;
    h[idx] = ch;
    p0[idx] = cp0;
    p1[idx] = cp1;
    p2[idx] = cp2;
    color[idx] = col;
    color2[idx] = col2;
    textOffset[idx] = tOff;
    textLength[idx] = tLen;
    ++count;
  }

  void clear(uint32_t col, double width, double height) noexcept {
    pushRaw(kCmdClear, 0.0, 0.0, width, height, 0.0, 0.0, 0.0, col, 0u, 0, 0);
  }

  void fillRect(double rx, double ry, double rw, double rh, uint32_t col) noexcept {
    pushRaw(kCmdFillRect, rx, ry, rw, rh, 0.0, 0.0, 0.0, col, 0u, 0, 0);
  }

  void strokeRect(double rx, double ry, double rw, double rh, double strokeWidth, uint32_t col) noexcept {
    pushRaw(kCmdStrokeRect, rx, ry, rw, rh, strokeWidth, 0.0, 0.0, col, 0u, 0, 0);
  }

  void fillRoundedRect(double rx, double ry, double rw, double rh, double radius, uint32_t col) noexcept {
    pushRaw(kCmdFillRoundedRect, rx, ry, rw, rh, radius, 0.0, 0.0, col, 0u, 0, 0);
  }

  void strokeRoundedRect(
      double rx, double ry, double rw, double rh, double radius, double strokeWidth, uint32_t col) noexcept {
    pushRaw(kCmdStrokeRoundedRect, rx, ry, rw, rh, radius, strokeWidth, 0.0, col, 0u, 0, 0);
  }

  void fillCircle(double cx, double cy, double radius, uint32_t col) noexcept {
    pushRaw(kCmdFillCircle, cx, cy, 0.0, 0.0, radius, 0.0, 0.0, col, 0u, 0, 0);
  }

  void strokeCircle(double cx, double cy, double radius, double strokeWidth, uint32_t col) noexcept {
    pushRaw(kCmdStrokeCircle, cx, cy, 0.0, 0.0, radius, strokeWidth, 0.0, col, 0u, 0, 0);
  }

  void drawArc(
      double cx, double cy, double radius, double startRad, double endRad, double strokeWidth, uint32_t col) noexcept {
    pushRaw(kCmdDrawArc, cx, cy, radius, strokeWidth, startRad, endRad, 0.0, col, 0u, 0, 0);
  }

  void drawLine(double x1, double y1, double x2, double y2, double strokeWidth, uint32_t col) noexcept {
    pushRaw(kCmdDrawLine, x1, y1, x2, y2, strokeWidth, 0.0, 0.0, col, 0u, 0, 0);
  }

  void drawProgressBar(
      double rx,
      double ry,
      double rw,
      double rh,
      double fraction,
      double radius,
      uint32_t bgColor,
      uint32_t fgColor) noexcept {
    const double clamped = std::clamp(fraction, 0.0, 1.0);
    pushRaw(kCmdDrawProgressBar, rx, ry, rw, rh, clamped, radius, 0.0, bgColor, fgColor, 0, 0);
  }

  int32_t beginPoly() const noexcept { return polyUsed; }

  void pushPolyPoint(double px, double py) noexcept {
    if (polyUsed >= kMaxPolyPoints) {
      ++polyOverflowCount;
      return;
    }
    const size_t idx = static_cast<size_t>(polyUsed);
    polyX[idx] = px;
    polyY[idx] = py;
    ++polyUsed;
  }

  void strokePolylineRange(int32_t startIdx, int32_t pointCount, double strokeWidth, uint32_t col) noexcept {
    if (pointCount < 2) return;
    pushRaw(
        kCmdStrokePolyline,
        static_cast<double>(startIdx),
        static_cast<double>(pointCount),
        strokeWidth,
        0.0,
        0.0,
        0.0,
        0.0,
        col,
        0u,
        0,
        0);
  }

  void fillPolygonRange(int32_t startIdx, int32_t pointCount, uint32_t col) noexcept {
    if (pointCount < 3) return;
    pushRaw(
        kCmdFillPolygon,
        static_cast<double>(startIdx),
        static_cast<double>(pointCount),
        0.0,
        0.0,
        0.0,
        0.0,
        0.0,
        col,
        0u,
        0,
        0);
  }

  void drawText(
      std::string_view text,
      double tx,
      double ty,
      double fontSize,
      uint32_t col,
      int32_t align = kTextAlignLeft,
      bool bold = false,
      bool mono = false) noexcept {
    const int32_t start = textArenaUsed;
    int32_t written = 0;
    for (char ch : text) {
      if (textArenaUsed >= kMaxTextArenaChars) {
        ++textOverflowCount;
        break;
      }
      uint8_t code = static_cast<uint8_t>(ch);
      if (code < 32u || code > 126u) code = static_cast<uint8_t>('?');
      textArena[static_cast<size_t>(textArenaUsed)] = code;
      ++textArenaUsed;
      ++written;
    }
    pushRaw(
        kCmdDrawText,
        tx,
        ty,
        fontSize,
        0.0,
        static_cast<double>(align),
        bold ? 1.0 : 0.0,
        mono ? 1.0 : 0.0,
        col,
        0u,
        start,
        written);
  }

  WarehouseRenderCommandView view() const noexcept {
    WarehouseRenderCommandView v{};
    v.logicalWidth = logicalWidth;
    v.logicalHeight = logicalHeight;
    v.commandCount = count;
    v.commandCapacity = kMaxRenderCommands;
    v.textArenaUsed = textArenaUsed;
    v.textArenaCapacity = kMaxTextArenaChars;
    v.polyUsed = polyUsed;
    v.polyCapacity = kMaxPolyPoints;
    v.overflowCount = overflowCount;
    v.textOverflowCount = textOverflowCount;
    v.polyOverflowCount = polyOverflowCount;
    v.opcodes = opcodes.data();
    v.x = x.data();
    v.y = y.data();
    v.w = w.data();
    v.h = h.data();
    v.p0 = p0.data();
    v.p1 = p1.data();
    v.p2 = p2.data();
    v.color = color.data();
    v.color2 = color2.data();
    v.textOffset = textOffset.data();
    v.textLength = textLength.data();
    v.textArena = textArena.data();
    v.polyX = polyX.data();
    v.polyY = polyY.data();
    return v;
  }
};

} // namespace warehouse::ui

#endif /* WAREHOUSE_RENDER_COMMANDS_H */
