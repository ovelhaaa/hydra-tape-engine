#include "WarehouseRenderCommandReader.h"

#include <algorithm>
#include <cmath>

namespace warehouse::ui {
namespace {

inline bool isFinite(double v) noexcept { return std::isfinite(v); }

inline bool isValidStroke(double sw) noexcept {
  return std::isfinite(sw) && sw >= 0.0 && sw <= 1024.0;
}

inline bool isValidRadius(double r) noexcept {
  return std::isfinite(r) && r >= 0.0 && r <= 16384.0;
}

inline int32_t safeTextLimit(const WarehouseRenderCommandView& view) noexcept {
  if (!view.textArena || view.textArenaUsed <= 0 || view.textArenaCapacity <= 0) {
    return 0;
  }
  return std::min(view.textArenaUsed, view.textArenaCapacity);
}

inline int32_t safePolyLimit(const WarehouseRenderCommandView& view) noexcept {
  if (!view.polyX || !view.polyY || view.polyUsed <= 0 || view.polyCapacity <= 0) {
    return 0;
  }
  return std::min(view.polyUsed, view.polyCapacity);
}

} // namespace

int32_t WarehouseRenderCommandReader::safeCommandCount(
    const WarehouseRenderCommandView& view) noexcept {
  if (!view.hasValidCommandArrays() || view.commandCount <= 0 || view.commandCapacity <= 0) {
    return 0;
  }
  return std::min(view.commandCount, view.commandCapacity);
}

CommandValidationError WarehouseRenderCommandReader::decode(
    const WarehouseRenderCommandView& view,
    int32_t index,
    DecodedRenderCommand& out) noexcept {
  out = DecodedRenderCommand{};

  if (!view.hasValidCommandArrays()) {
    return CommandValidationError::NullStorage;
  }

  const int32_t limit = safeCommandCount(view);
  if (index < 0 || index >= limit) {
    return CommandValidationError::IndexOutOfRange;
  }

  const int32_t op = view.opcodes[index];
  if (op < kCmdClear || op > kCmdFillPolygon) {
    return CommandValidationError::InvalidOpcode;
  }

  out.opcode = op;
  out.x = view.x[index];
  out.y = view.y[index];
  out.w = view.w[index];
  out.h = view.h[index];
  out.p0 = view.p0[index];
  out.p1 = view.p1[index];
  out.p2 = view.p2[index];
  out.color = view.color[index];
  out.color2 = view.color2[index];

  switch (op) {
    case kCmdClear:
      if (!isFinite(out.w) || !isFinite(out.h) || out.w < 0.0 || out.h < 0.0) {
        return CommandValidationError::NonFiniteGeometry;
      }
      return CommandValidationError::None;

    case kCmdFillRect:
      if (!isFinite(out.x) || !isFinite(out.y) || !isFinite(out.w) || !isFinite(out.h)) {
        return CommandValidationError::NonFiniteGeometry;
      }
      return CommandValidationError::None;

    case kCmdStrokeRect:
      if (!isFinite(out.x) || !isFinite(out.y) || !isFinite(out.w) || !isFinite(out.h)) {
        return CommandValidationError::NonFiniteGeometry;
      }
      if (!isValidStroke(out.p0)) {
        return CommandValidationError::InvalidStrokeWidth;
      }
      return CommandValidationError::None;

    case kCmdFillRoundedRect:
      if (!isFinite(out.x) || !isFinite(out.y) || !isFinite(out.w) || !isFinite(out.h)) {
        return CommandValidationError::NonFiniteGeometry;
      }
      if (!isValidRadius(out.p0)) {
        return CommandValidationError::InvalidRadius;
      }
      return CommandValidationError::None;

    case kCmdStrokeRoundedRect:
      if (!isFinite(out.x) || !isFinite(out.y) || !isFinite(out.w) || !isFinite(out.h)) {
        return CommandValidationError::NonFiniteGeometry;
      }
      if (!isValidRadius(out.p0)) {
        return CommandValidationError::InvalidRadius;
      }
      if (!isValidStroke(out.p1)) {
        return CommandValidationError::InvalidStrokeWidth;
      }
      return CommandValidationError::None;

    case kCmdFillCircle:
      if (!isFinite(out.x) || !isFinite(out.y)) {
        return CommandValidationError::NonFiniteGeometry;
      }
      if (!isValidRadius(out.p0)) {
        return CommandValidationError::InvalidRadius;
      }
      return CommandValidationError::None;

    case kCmdStrokeCircle:
      if (!isFinite(out.x) || !isFinite(out.y)) {
        return CommandValidationError::NonFiniteGeometry;
      }
      if (!isValidRadius(out.p0)) {
        return CommandValidationError::InvalidRadius;
      }
      if (!isValidStroke(out.p1)) {
        return CommandValidationError::InvalidStrokeWidth;
      }
      return CommandValidationError::None;

    case kCmdDrawArc:
      if (!isFinite(out.x) || !isFinite(out.y) || !isFinite(out.p0) || !isFinite(out.p1)) {
        return CommandValidationError::NonFiniteGeometry;
      }
      if (!isValidRadius(out.w)) {
        return CommandValidationError::InvalidRadius;
      }
      if (!isValidStroke(out.h)) {
        return CommandValidationError::InvalidStrokeWidth;
      }
      return CommandValidationError::None;

    case kCmdDrawLine:
      if (!isFinite(out.x) || !isFinite(out.y) || !isFinite(out.w) || !isFinite(out.h)) {
        return CommandValidationError::NonFiniteGeometry;
      }
      if (!isValidStroke(out.p0)) {
        return CommandValidationError::InvalidStrokeWidth;
      }
      return CommandValidationError::None;

    case kCmdDrawProgressBar:
      if (!isFinite(out.x) || !isFinite(out.y) || !isFinite(out.w) || !isFinite(out.h) ||
          !isFinite(out.p0)) {
        return CommandValidationError::NonFiniteGeometry;
      }
      if (!isValidRadius(out.p1)) {
        return CommandValidationError::InvalidRadius;
      }
      return CommandValidationError::None;

    case kCmdDrawText: {
      if (!isFinite(out.x) || !isFinite(out.y) || !isFinite(out.p0) || !isFinite(out.p1) ||
          !isFinite(out.p2)) {
        return CommandValidationError::NonFiniteGeometry;
      }
      if (!isFinite(out.w) || out.w <= 0.0 || out.w > 512.0) {
        return CommandValidationError::InvalidFontSize;
      }
      const int32_t tOff = view.textOffset[index];
      const int32_t tLen = view.textLength[index];
      const int32_t textLimit = safeTextLimit(view);
      if (tLen < 0 || tOff < 0) {
        return CommandValidationError::InvalidTextRange;
      }
      if (tLen > 0) {
        if (!view.textArena || tOff > textLimit || tLen > (textLimit - tOff)) {
          return CommandValidationError::InvalidTextRange;
        }
        out.text = std::string_view(
            reinterpret_cast<const char*>(view.textArena + tOff),
            static_cast<size_t>(tLen));
      } else {
        out.text = std::string_view{};
      }
      const int32_t rawAlign = static_cast<int32_t>(std::lround(out.p0));
      out.textAlign =
          (rawAlign == kTextAlignCenter || rawAlign == kTextAlignRight) ? rawAlign : kTextAlignLeft;
      out.bold = (out.p1 >= 0.5);
      out.mono = (out.p2 >= 0.5);
      return CommandValidationError::None;
    }

    case kCmdStrokePolyline:
    case kCmdFillPolygon: {
      if (!isFinite(out.x) || !isFinite(out.y)) {
        return CommandValidationError::NonFiniteGeometry;
      }
      if (op == kCmdStrokePolyline && !isValidStroke(out.w)) {
        return CommandValidationError::InvalidStrokeWidth;
      }
      const int32_t minPts = (op == kCmdFillPolygon) ? 3 : 2;
      const double rx = std::trunc(out.x);
      const double ry = std::trunc(out.y);
      if (rx < 0.0 || ry < static_cast<double>(minPts) ||
          rx > static_cast<double>(kMaxPolyPoints) ||
          ry > static_cast<double>(kMaxPolyPoints)) {
        return CommandValidationError::InvalidPolyRange;
      }
      const int32_t startIdx = static_cast<int32_t>(rx);
      const int32_t ptCount = static_cast<int32_t>(ry);
      const int32_t polyLimit = safePolyLimit(view);
      if (!view.polyX || !view.polyY || startIdx > polyLimit || ptCount > (polyLimit - startIdx)) {
        return CommandValidationError::InvalidPolyRange;
      }
      for (int32_t k = 0; k < ptCount; ++k) {
        if (!isFinite(view.polyX[startIdx + k]) || !isFinite(view.polyY[startIdx + k])) {
          return CommandValidationError::NonFinitePolyVertex;
        }
      }
      out.polyStart = startIdx;
      out.polyCount = ptCount;
      out.polyX = view.polyX + startIdx;
      out.polyY = view.polyY + startIdx;
      return CommandValidationError::None;
    }

    default:
      return CommandValidationError::InvalidOpcode;
  }
}

CommandStreamValidationReport WarehouseRenderCommandReader::validateStream(
    const WarehouseRenderCommandView& view) noexcept {
  CommandStreamValidationReport rep{};
  rep.overflowCount = view.overflowCount;
  rep.textOverflowCount = view.textOverflowCount;
  rep.polyOverflowCount = view.polyOverflowCount;

  const bool dimsValid = isFinite(view.logicalWidth) && view.logicalWidth > 0.0 &&
                         isFinite(view.logicalHeight) && view.logicalHeight > 0.0;
  const bool countsConsistent =
      view.commandCount >= 0 && view.commandCapacity >= 0 &&
      view.commandCount <= view.commandCapacity &&
      view.textArenaUsed >= 0 && view.textArenaCapacity >= 0 &&
      view.textArenaUsed <= view.textArenaCapacity &&
      view.polyUsed >= 0 && view.polyCapacity >= 0 &&
      view.polyUsed <= view.polyCapacity;

  rep.headerValid = dimsValid && countsConsistent && (view.commandCount == 0 || view.hasValidCommandArrays());
  rep.safeCommandCount = safeCommandCount(view);

  DecodedRenderCommand decoded{};
  for (int32_t i = 0; i < rep.safeCommandCount; ++i) {
    const CommandValidationError err = decode(view, i, decoded);
    if (err == CommandValidationError::None) {
      ++rep.validCommands;
    } else {
      ++rep.invalidCommands;
      switch (err) {
        case CommandValidationError::InvalidOpcode:
          ++rep.unknownOpcodeCount;
          break;
        case CommandValidationError::NonFiniteGeometry:
        case CommandValidationError::InvalidFontSize:
          ++rep.nonFiniteGeometryCount;
          break;
        case CommandValidationError::InvalidStrokeWidth:
          ++rep.invalidStrokeCount;
          break;
        case CommandValidationError::InvalidRadius:
          ++rep.invalidRadiusCount;
          break;
        case CommandValidationError::InvalidTextRange:
          ++rep.invalidTextRangeCount;
          break;
        case CommandValidationError::InvalidPolyRange:
        case CommandValidationError::NonFinitePolyVertex:
          ++rep.invalidPolyRangeCount;
          break;
        default:
          break;
      }
    }
  }
  return rep;
}

} // namespace warehouse::ui
