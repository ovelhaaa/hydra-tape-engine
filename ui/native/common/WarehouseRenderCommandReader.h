#ifndef WAREHOUSE_RENDER_COMMAND_READER_H
#define WAREHOUSE_RENDER_COMMAND_READER_H

#include "WarehouseRenderCommands.h"

#include <cstdint>
#include <string_view>

namespace warehouse::ui {

enum class CommandValidationError : uint8_t {
  None = 0,
  NullStorage,
  IndexOutOfRange,
  InvalidOpcode,
  NonFiniteGeometry,
  InvalidStrokeWidth,
  InvalidRadius,
  InvalidFontSize,
  InvalidTextRange,
  InvalidPolyRange,
  NonFinitePolyVertex,
};

struct DecodedRenderCommand {
  int32_t opcode = 0;
  double x = 0.0;
  double y = 0.0;
  double w = 0.0;
  double h = 0.0;
  double p0 = 0.0;
  double p1 = 0.0;
  double p2 = 0.0;
  uint32_t color = 0u;
  uint32_t color2 = 0u;

  // For CMD_DRAW_TEXT: zero-copy view into textArena
  std::string_view text{};
  int32_t textAlign = kTextAlignLeft;
  bool bold = false;
  bool mono = false;

  // For CMD_STROKE_POLYLINE / CMD_FILL_POLYGON: validated vertex slice
  int32_t polyStart = 0;
  int32_t polyCount = 0;
  const double* polyX = nullptr;
  const double* polyY = nullptr;
};

struct CommandStreamValidationReport {
  int32_t safeCommandCount = 0;
  int32_t validCommands = 0;
  int32_t invalidCommands = 0;
  int32_t unknownOpcodeCount = 0;
  int32_t nonFiniteGeometryCount = 0;
  int32_t invalidStrokeCount = 0;
  int32_t invalidRadiusCount = 0;
  int32_t invalidTextRangeCount = 0;
  int32_t invalidPolyRangeCount = 0;
  int32_t overflowCount = 0;
  int32_t textOverflowCount = 0;
  int32_t polyOverflowCount = 0;
  bool headerValid = false;

  bool isCompletelyValid() const noexcept {
    return headerValid && invalidCommands == 0 && overflowCount == 0 &&
           textOverflowCount == 0 && polyOverflowCount == 0;
  }
};

/**
 * Strictly bounds-checked decoder and validator for WarehouseRenderCommandView.
 *
 * Guarantees that malformed, truncated, or NaN/Inf command streams are
 * rejected predictably without out-of-bounds reads or crashes.
 */
class WarehouseRenderCommandReader {
public:
  /**
   * Returns the safely bounded command count guaranteed to lie within
   * [0, min(commandCount, commandCapacity)] when storage arrays are non-null.
   */
  static int32_t safeCommandCount(const WarehouseRenderCommandView& view) noexcept;

  /**
   * Validates and decodes command at `index` into `out`.
   * Returns CommandValidationError::None if safe to draw.
   */
  static CommandValidationError decode(
      const WarehouseRenderCommandView& view,
      int32_t index,
      DecodedRenderCommand& out) noexcept;

  /**
   * Validates an entire command stream and returns detailed counters.
   */
  static CommandStreamValidationReport validateStream(
      const WarehouseRenderCommandView& view) noexcept;
};

} // namespace warehouse::ui

#endif /* WAREHOUSE_RENDER_COMMAND_READER_H */
