/**
 * HYDRA — Real GeaStack Native C++20 Headless Verification & Command Parity Executable
 *
 * Links the ACTUAL `@geastack/compiler`-generated C++20 code for the canonical
 * TypeScript `HydraEditor` (`hydra_geastack_entry.cpp`) together with
 * `gea_runtime_builtins.cpp` and executes real editor instantiation, rendering,
 * parameter updates, multi-head toggles, all 5 character tabs, pointer drag,
 * bypass, freeze, factory preset switching, deterministic reel animation ticks,
 * event draining, full RenderCommandBuffer extraction, and a 500-iteration
 * stress test natively in C++20.
 *
 * Zero manual C++ reimplementation of the HYDRA editor — every single UI
 * primitive, layout coordinate, hit-test, and RenderCommandBuffer command comes
 * directly from the GeaStack-compiled TypeScript source.
 */

#include <chrono>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <string>
#include <vector>

// Isolate GeaStack generated top-level entrypoints cleanly (MORSE bridge pattern)
#define __gea_top_level hydra_ui_gea_top_level
#define drainMicrotasks hydra_ui_gea_drainMicrotasks
#if defined(_WIN32)
#define gea_cpp_clear_microtasks hydra_ui_gea_cpp_clear_microtasks
#define gea_cycle_collection_defer_begin hydra_ui_gea_cycle_collection_defer_begin
#define gea_cycle_collection_defer_end hydra_ui_gea_cycle_collection_defer_end
#endif

#include "hydra_geastack_entry.cpp"

#if defined(_WIN32)
#undef gea_cycle_collection_defer_end
#undef gea_cycle_collection_defer_begin
#undef gea_cpp_clear_microtasks
#endif
#undef drainMicrotasks
#undef __gea_top_level

#include "hydra_ui_generated_binding.hpp"

namespace {

// Opcodes matching ui/warehouse/rendering/RenderCommandBuffer.ts
constexpr int kCmdClear = 1;
constexpr int kCmdFillRect = 2;
constexpr int kCmdStrokeRect = 3;
constexpr int kCmdFillRoundedRect = 4;
constexpr int kCmdStrokeRoundedRect = 5;
constexpr int kCmdFillCircle = 6;
constexpr int kCmdStrokeCircle = 7;
constexpr int kCmdDrawArc = 8;
constexpr int kCmdDrawLine = 9;
constexpr int kCmdDrawText = 10;
constexpr int kCmdDrawProgressBar = 11;
constexpr int kCmdStrokePolyline = 12;
constexpr int kCmdFillPolygon = 13;

// Authoritative logical coordinates matching ui/hydra/editor/HydraLayout.ts
constexpr double kPresetNextX = 636.0 + 310.0 - 28.0 * 0.5; // 932.0
constexpr double kPresetNextY = 26.0 + 38.0 * 0.5;          // 45.0
constexpr double kBypassBtnX = 1072.0 + 100.0 * 0.5;        // 1122.0
constexpr double kBypassBtnY = 26.0 + 38.0 * 0.5;           // 45.0
constexpr double kHead1BtnX = 806.0 + (346.0 / 3.0) * 0.5;  // 863.6667
constexpr double kHead2BtnX = 806.0 + (346.0 / 3.0) + 8.0 + (346.0 / 3.0) * 0.5; // 987.0
constexpr double kHeadBtnY = 90.0 + 40.0 + 19.0;            // 149.0
constexpr double kFreezeBtnX = 806.0 + 176.0 + 10.0 + 88.0; // 1080.0
constexpr double kFreezeBtnY = 90.0 + 158.0 + 44.0 + 10.0 + 19.0; // 321.0
constexpr double kTimeKnobX = 36.0 + (624.0 / 5.0) * 0.5;   // 98.4
constexpr double kTimeKnobY = 368.0 + 114.0;                // 482.0
constexpr double kTabBarY = 368.0 + 40.0 + 16.0;            // 424.0

struct FrameMetrics {
  int cmdCount = 0;
  int overflowCount = 0;
  int textOverflowCount = 0;
  int polyOverflowCount = 0;
  int textArenaUsed = 0;
  int polyUsed = 0;
  int questionMarkCount = 0;
  int nonAsciiCount = 0;
  uint32_t opcodeHash = 2166136261u;
  uint32_t textHash = 2166136261u;
  std::string textBlob;
};

struct StateSnapshot {
  std::string name;
  int activeTab = 0;
  int bypassed = 0;
  int presetIndex = 0;
  int presetModified = 0;
  double delayActive = 0.0;
  double delayTimeMs = 0.0;
  double feedback = 0.0;
  double activeHeads = 0.0;
  double bpm = 0.0;
  double pingPong = 0.0;
  double freeze = 0.0;
  double reverse = 0.0;
  double spring = 0.0;
  double warpActive = 0.0;
  FrameMetrics metrics;
};

inline uint32_t fnv1aUpdate(uint32_t h, uint8_t b) {
  h ^= static_cast<uint32_t>(b);
  h *= 16777619u;
  return h;
}

std::string jsonEscape(const std::string& s) {
  std::string out;
  out.reserve(s.size() + 8);
  for (char c : s) {
    if (c == '\\') out += "\\\\";
    else if (c == '"') out += "\\\"";
    else if (static_cast<unsigned char>(c) >= 32 && static_cast<unsigned char>(c) <= 126) {
      out.push_back(c);
    } else {
      char buf[8];
      std::snprintf(buf, sizeof(buf), "\\u%04x", static_cast<unsigned char>(c));
      out += buf;
    }
  }
  return out;
}

FrameMetrics inspectFrame(HydraUiExportsStruct* ex, double slot) {
  FrameMetrics m;
  m.cmdCount = static_cast<int>(ex->hydra_ui_cmd_count(slot));
  m.overflowCount = static_cast<int>(ex->hydra_ui_cmd_overflow(slot));
  m.textOverflowCount = static_cast<int>(ex->hydra_ui_text_overflow(slot));
  m.polyOverflowCount = static_cast<int>(ex->hydra_ui_poly_overflow(slot));
  m.textArenaUsed = static_cast<int>(ex->hydra_ui_text_arena_used(slot));
  m.polyUsed = static_cast<int>(ex->hydra_ui_poly_used(slot));

  for (int i = 0; i < m.cmdCount; ++i) {
    const int op = static_cast<int>(ex->hydra_ui_cmd_opcode(slot, static_cast<double>(i)));
    m.opcodeHash = fnv1aUpdate(m.opcodeHash, static_cast<uint8_t>(op & 0xFF));
  }

  m.textBlob.reserve(static_cast<size_t>(m.textArenaUsed));
  for (int i = 0; i < m.textArenaUsed; ++i) {
    const int ch = static_cast<int>(ex->hydra_ui_text_arena_char(slot, static_cast<double>(i)));
    if (ch == '?') m.questionMarkCount++;
    if (ch < 32 || ch > 126) m.nonAsciiCount++;
    const uint8_t byte = static_cast<uint8_t>(ch & 0xFF);
    m.textHash = fnv1aUpdate(m.textHash, byte);
    m.textBlob.push_back(static_cast<char>(byte));
  }
  return m;
}

StateSnapshot captureStateAndDumpFrame(
    HydraUiExportsStruct* ex,
    double slot,
    const std::string& stateName,
    FILE* dumpFp,
    bool& firstDump) {
  StateSnapshot s;
  s.name = stateName;
  s.activeTab = static_cast<int>(ex->hydra_ui_get_active_tab(slot));
  s.bypassed = static_cast<int>(ex->hydra_ui_get_bypass(slot));
  s.presetIndex = static_cast<int>(ex->hydra_ui_get_preset_index(slot));
  s.presetModified = static_cast<int>(ex->hydra_ui_get_preset_modified(slot));
  s.delayActive = ex->hydra_ui_get_param(slot, 11.0);
  s.delayTimeMs = ex->hydra_ui_get_param(slot, 12.0);
  s.feedback = ex->hydra_ui_get_param(slot, 13.0);
  s.activeHeads = ex->hydra_ui_get_param(slot, 16.0);
  s.bpm = ex->hydra_ui_get_param(slot, 17.0);
  s.pingPong = ex->hydra_ui_get_param(slot, 21.0);
  s.freeze = ex->hydra_ui_get_param(slot, 22.0);
  s.reverse = ex->hydra_ui_get_param(slot, 23.0);
  s.spring = ex->hydra_ui_get_param(slot, 25.0);
  s.warpActive = ex->hydra_ui_get_param(slot, 30.0);
  s.metrics = inspectFrame(ex, slot);

  if (dumpFp) {
    if (!firstDump) std::fprintf(dumpFp, ",\n");
    firstDump = false;

    std::fprintf(dumpFp, "  {\n");
    std::fprintf(dumpFp, "    \"name\": \"%s\",\n", jsonEscape(stateName).c_str());
    std::fprintf(
        dumpFp,
        "    \"state\": {\"activeTab\": %d, \"bypassed\": %d, \"presetIndex\": %d, \"presetModified\": %d, "
        "\"delayActive\": %.12g, \"delayTimeMs\": %.12g, \"feedback\": %.12g, \"activeHeads\": %.12g, "
        "\"bpm\": %.12g, \"pingPong\": %.12g, \"freeze\": %.12g, \"reverse\": %.12g, "
        "\"spring\": %.12g, \"warpActive\": %.12g},\n",
        s.activeTab, s.bypassed, s.presetIndex, s.presetModified,
        s.delayActive, s.delayTimeMs, s.feedback, s.activeHeads,
        s.bpm, s.pingPong, s.freeze, s.reverse, s.spring, s.warpActive);
    std::fprintf(
        dumpFp,
        "    \"buffer\": {\"cmdCount\": %d, \"overflowCount\": %d, \"textOverflowCount\": %d, "
        "\"polyOverflowCount\": %d, \"textArenaUsed\": %d, \"polyUsed\": %d, "
        "\"questionMarkCount\": %d, \"nonAsciiCount\": %d},\n",
        s.metrics.cmdCount, s.metrics.overflowCount, s.metrics.textOverflowCount,
        s.metrics.polyOverflowCount, s.metrics.textArenaUsed, s.metrics.polyUsed,
        s.metrics.questionMarkCount, s.metrics.nonAsciiCount);

    std::fprintf(dumpFp, "    \"commands\": [\n");
    for (int i = 0; i < s.metrics.cmdCount; ++i) {
      const double di = static_cast<double>(i);
      const int op = static_cast<int>(ex->hydra_ui_cmd_opcode(slot, di));
      const double x = ex->hydra_ui_cmd_x(slot, di);
      const double y = ex->hydra_ui_cmd_y(slot, di);
      const double w = ex->hydra_ui_cmd_w(slot, di);
      const double h = ex->hydra_ui_cmd_h(slot, di);
      const double p0 = ex->hydra_ui_cmd_p0(slot, di);
      const double p1 = ex->hydra_ui_cmd_p1(slot, di);
      const double p2 = ex->hydra_ui_cmd_p2(slot, di);
      const uint32_t col = static_cast<uint32_t>(ex->hydra_ui_cmd_color(slot, di));
      const uint32_t col2 = static_cast<uint32_t>(ex->hydra_ui_cmd_color2(slot, di));

      std::fprintf(dumpFp, "      {\"op\": %d, \"color\": %u", op, col);
      switch (op) {
        case kCmdClear:
          std::fprintf(dumpFp, ", \"w\": %.12g, \"h\": %.12g", w, h);
          break;
        case kCmdFillRect:
          std::fprintf(dumpFp, ", \"x\": %.12g, \"y\": %.12g, \"w\": %.12g, \"h\": %.12g", x, y, w, h);
          break;
        case kCmdStrokeRect:
          std::fprintf(dumpFp, ", \"x\": %.12g, \"y\": %.12g, \"w\": %.12g, \"h\": %.12g, \"strokeWidth\": %.12g",
                       x, y, w, h, p0);
          break;
        case kCmdFillRoundedRect:
          std::fprintf(dumpFp, ", \"x\": %.12g, \"y\": %.12g, \"w\": %.12g, \"h\": %.12g, \"radius\": %.12g",
                       x, y, w, h, p0);
          break;
        case kCmdStrokeRoundedRect:
          std::fprintf(dumpFp,
                       ", \"x\": %.12g, \"y\": %.12g, \"w\": %.12g, \"h\": %.12g, \"radius\": %.12g, \"strokeWidth\": %.12g",
                       x, y, w, h, p0, p1);
          break;
        case kCmdFillCircle:
          std::fprintf(dumpFp, ", \"x\": %.12g, \"y\": %.12g, \"radius\": %.12g", x, y, p0);
          break;
        case kCmdStrokeCircle:
          std::fprintf(dumpFp, ", \"x\": %.12g, \"y\": %.12g, \"radius\": %.12g, \"strokeWidth\": %.12g",
                       x, y, p0, p1);
          break;
        case kCmdDrawArc:
          std::fprintf(dumpFp,
                       ", \"x\": %.12g, \"y\": %.12g, \"radius\": %.12g, \"strokeWidth\": %.12g, \"startRad\": %.12g, \"endRad\": %.12g",
                       x, y, w, h, p0, p1);
          break;
        case kCmdDrawLine:
          std::fprintf(dumpFp, ", \"x\": %.12g, \"y\": %.12g, \"x2\": %.12g, \"y2\": %.12g, \"strokeWidth\": %.12g",
                       x, y, w, h, p0);
          break;
        case kCmdDrawProgressBar:
          std::fprintf(dumpFp,
                       ", \"x\": %.12g, \"y\": %.12g, \"w\": %.12g, \"h\": %.12g, \"fraction\": %.12g, \"radius\": %.12g, \"color2\": %u",
                       x, y, w, h, p0, p1, col2);
          break;
        case kCmdDrawText: {
          const int tOff = static_cast<int>(ex->hydra_ui_cmd_text_offset(slot, di));
          const int tLen = static_cast<int>(ex->hydra_ui_cmd_text_length(slot, di));
          std::string txt;
          if (tOff >= 0 && tLen > 0 && tOff + tLen <= static_cast<int>(s.metrics.textBlob.size())) {
            txt = s.metrics.textBlob.substr(static_cast<size_t>(tOff), static_cast<size_t>(tLen));
          }
          std::fprintf(
              dumpFp,
              ", \"x\": %.12g, \"y\": %.12g, \"fontSize\": %.12g, \"align\": %d, \"bold\": %d, \"mono\": %d, "
              "\"textOffset\": %d, \"textLength\": %d, \"text\": \"%s\"",
              x, y, w, static_cast<int>(p0), static_cast<int>(p1), static_cast<int>(p2),
              tOff, tLen, jsonEscape(txt).c_str());
          break;
        }
        case kCmdStrokePolyline:
        case kCmdFillPolygon: {
          const int startIdx = static_cast<int>(x);
          const int ptCount = static_cast<int>(y);
          std::fprintf(dumpFp, ", \"startIdx\": %d, \"pointCount\": %d", startIdx, ptCount);
          if (op == kCmdStrokePolyline) {
            std::fprintf(dumpFp, ", \"strokeWidth\": %.12g", w);
          }
          std::fprintf(dumpFp, ", \"points\": [");
          for (int k = 0; k < ptCount; ++k) {
            const double pk = static_cast<double>(startIdx + k);
            const double px = ex->hydra_ui_poly_x(slot, pk);
            const double py = ex->hydra_ui_poly_y(slot, pk);
            std::fprintf(dumpFp, "[%.12g,%.12g]%s", px, py, k + 1 < ptCount ? "," : "");
          }
          std::fprintf(dumpFp, "]");
          break;
        }
        default:
          break;
      }
      std::fprintf(dumpFp, "}%s\n", i + 1 < s.metrics.cmdCount ? "," : "");
    }
    std::fprintf(dumpFp, "    ]\n");
    std::fprintf(dumpFp, "  }");
  }

  return s;
}

} // namespace

int main(int argc, char** argv) {
  const char* dumpPath = nullptr;
  for (int i = 1; i + 1 < argc; ++i) {
    if (std::strcmp(argv[i], "--dump-frames") == 0) {
      dumpPath = argv[i + 1];
    }
  }

  FILE* dumpFp = nullptr;
  bool firstDump = true;
  if (dumpPath) {
    dumpFp = std::fopen(dumpPath, "w");
    if (!dumpFp) {
      std::fprintf(stderr, "FATAL: Unable to open --dump-frames output path: %s\n", dumpPath);
      return 4;
    }
    std::fprintf(dumpFp, "[\n");
  }

  // 1. Initialize GeaStack compiled TypeScript module top-level state
  hydra_ui_gea_top_level();

  auto* ex = hydraUiExportsGlobal().get();
  if (!ex) {
    std::fprintf(stderr, "FATAL: HYDRA_UI_EXPORTS global is null after top-level init\n");
    if (dumpFp) std::fclose(dumpFp);
    return 2;
  }

  // 2. Instantiate HYDRA editor
  const double slot = ex->hydra_ui_create();
  if (slot < 0.0) {
    std::fprintf(stderr, "FATAL: hydra_ui_create() failed\n");
    if (dumpFp) std::fclose(dumpFp);
    return 3;
  }

  // State 1: Default editor (ECHO tab, preset 0)
  ex->hydra_ui_render(slot);
  const StateSnapshot sDefault = captureStateAndDumpFrame(ex, slot, "default_editor", dumpFp, firstDump);

  // State 2: Continuous parameter sync: delayTimeMs (ID 12) -> 825.0
  ex->hydra_ui_sync_param(slot, 12.0, 825.0);
  const double delayAfterSync = ex->hydra_ui_get_param(slot, 12.0);
  ex->hydra_ui_render(slot);
  const StateSnapshot sCont = captureStateAndDumpFrame(ex, slot, "sync_continuous_825ms", dumpFp, firstDump);
  const bool has825msText = sCont.metrics.textBlob.find("825 ms") != std::string::npos;

  // State 3: Discrete parameter sync: pingPong (ID 21) -> 1.0
  ex->hydra_ui_sync_param(slot, 21.0, 1.0);
  const double pingPongAfterSync = ex->hydra_ui_get_param(slot, 21.0);
  ex->hydra_ui_render(slot);
  const StateSnapshot sDisc = captureStateAndDumpFrame(ex, slot, "sync_discrete_pingpong", dumpFp, firstDump);

  // State 4: Multi-head selection H1+H3 via pointer click on Head 1
  ex->hydra_ui_event_clear(slot);
  ex->hydra_ui_pointer_down(slot, kHead1BtnX, kHeadBtnY, 0.0, 100.0);
  ex->hydra_ui_pointer_up(slot);
  const double headsAfterClick = ex->hydra_ui_get_param(slot, 16.0);
  const int headEventCount = static_cast<int>(ex->hydra_ui_event_count(slot));
  int headEventType1 = -1;
  int headEventId1 = -1;
  double headEventVal1 = -1.0;
  if (headEventCount >= 2) {
    headEventType1 = static_cast<int>(ex->hydra_ui_event_type(slot, 1.0));
    headEventId1 = static_cast<int>(ex->hydra_ui_event_id_a(slot, 1.0));
    headEventVal1 = ex->hydra_ui_event_val_a(slot, 1.0);
  }
  ex->hydra_ui_event_clear(slot);
  ex->hydra_ui_render(slot);
  captureStateAndDumpFrame(ex, slot, "multi_head_h1_h3", dumpFp, firstDump);

  // State 5: Multi-head selection H1+H2+H3 (7) via pointer click on Head 2
  ex->hydra_ui_pointer_down(slot, kHead2BtnX, kHeadBtnY, 0.0, 150.0);
  ex->hydra_ui_pointer_up(slot);
  ex->hydra_ui_event_clear(slot);
  ex->hydra_ui_render(slot);
  captureStateAndDumpFrame(ex, slot, "multi_head_all_three", dumpFp, firstDump);

  // States 6..10: Switch across all 5 character tabs via real pointer clicks
  FrameMetrics tabFrames[5];
  int observedTabs[5] = {-1, -1, -1, -1, -1};
  const int tabOrder[5] = {1, 2, 3, 4, 0};
  const char* tabStateNames[5] = {
      "tab_0_echo",
      "tab_1_tape",
      "tab_2_reverse",
      "tab_3_warp",
      "tab_4_spring",
  };
  for (int i = 0; i < 5; ++i) {
    const int t = tabOrder[i];
    const double clickX = 712.0 + (static_cast<double>(t) + 0.5) * (454.0 / 5.0);
    ex->hydra_ui_pointer_down(slot, clickX, kTabBarY, 0.0, 200.0 + static_cast<double>(i) * 50.0);
    ex->hydra_ui_pointer_up(slot);
    observedTabs[t] = static_cast<int>(ex->hydra_ui_get_active_tab(slot));
    ex->hydra_ui_render(slot);
    const StateSnapshot sTab = captureStateAndDumpFrame(ex, slot, tabStateNames[t], dumpFp, firstDump);
    tabFrames[t] = sTab.metrics;
  }

  // State 11: Simulate pointer drag upward on TIME knob (param ID 12)
  ex->hydra_ui_event_clear(slot);
  const double delayBeforeDrag = ex->hydra_ui_get_param(slot, 12.0);
  ex->hydra_ui_pointer_down(slot, kTimeKnobX, kTimeKnobY, 0.0, 600.0);
  for (int step = 1; step <= 5; ++step) {
    ex->hydra_ui_pointer_move(slot, kTimeKnobX, kTimeKnobY - static_cast<double>(step) * 8.0, 0.0);
  }
  ex->hydra_ui_pointer_up(slot);
  const double delayAfterDrag = ex->hydra_ui_get_param(slot, 12.0);
  const int dragEventCount = static_cast<int>(ex->hydra_ui_event_count(slot));
  const int presetModifiedAfterDrag = static_cast<int>(ex->hydra_ui_get_preset_modified(slot));
  ex->hydra_ui_event_clear(slot);
  ex->hydra_ui_render(slot);
  captureStateAndDumpFrame(ex, slot, "edited_knob_state", dumpFp, firstDump);

  // State 12: Toggle global bypass ON via pointer click at authoritative center (1122, 45)
  ex->hydra_ui_pointer_down(slot, kBypassBtnX, kBypassBtnY, 0.0, 700.0);
  ex->hydra_ui_pointer_up(slot);
  const int bypassAfterClick = static_cast<int>(ex->hydra_ui_get_bypass(slot));
  ex->hydra_ui_render(slot);
  const StateSnapshot sBypass = captureStateAndDumpFrame(ex, slot, "bypass_active", dumpFp, firstDump);
  const bool hasBypassedText = sBypass.metrics.textBlob.find("BYPASSED") != std::string::npos;
  ex->hydra_ui_event_clear(slot);
  ex->hydra_ui_sync_bypass(slot, 0.0);

  // State 13: Toggle Freeze ON via pointer click at authoritative center (1080, 321)
  ex->hydra_ui_pointer_down(slot, kFreezeBtnX, kFreezeBtnY, 0.0, 800.0);
  ex->hydra_ui_pointer_up(slot);
  ex->hydra_ui_event_clear(slot);
  ex->hydra_ui_render(slot);
  captureStateAndDumpFrame(ex, slot, "freeze_active", dumpFp, firstDump);
  // Restore Freeze OFF
  ex->hydra_ui_pointer_down(slot, kFreezeBtnX, kFreezeBtnY, 0.0, 850.0);
  ex->hydra_ui_pointer_up(slot);
  ex->hydra_ui_event_clear(slot);

  // State 14: Factory Preset 1 (Dub Tri-Head Echo) via Next Preset click at (932, 45)
  ex->hydra_ui_pointer_down(slot, kPresetNextX, kPresetNextY, 0.0, 900.0);
  ex->hydra_ui_pointer_up(slot);
  ex->hydra_ui_event_clear(slot);
  ex->hydra_ui_render(slot);
  captureStateAndDumpFrame(ex, slot, "preset_1_dub_tri_head", dumpFp, firstDump);

  // State 15: Factory Preset 3 (Worn Oxide Drift) via two more Next Preset clicks
  ex->hydra_ui_pointer_down(slot, kPresetNextX, kPresetNextY, 0.0, 950.0);
  ex->hydra_ui_pointer_up(slot);
  ex->hydra_ui_pointer_down(slot, kPresetNextX, kPresetNextY, 0.0, 1000.0);
  ex->hydra_ui_pointer_up(slot);
  ex->hydra_ui_event_clear(slot);
  ex->hydra_ui_render(slot);
  captureStateAndDumpFrame(ex, slot, "preset_3_worn_oxide", dumpFp, firstDump);

  // State 16 & 17: Animated reel positions at fixed deterministic timestamps
  ex->hydra_ui_tick(slot, 1000.0);
  ex->hydra_ui_tick(slot, 1050.0);
  ex->hydra_ui_render(slot);
  captureStateAndDumpFrame(ex, slot, "animated_reels_t1050", dumpFp, firstDump);

  ex->hydra_ui_tick(slot, 1100.0);
  ex->hydra_ui_tick(slot, 1150.0);
  ex->hydra_ui_tick(slot, 1200.0);
  ex->hydra_ui_render(slot);
  captureStateAndDumpFrame(ex, slot, "animated_reels_t1200", dumpFp, firstDump);

  if (dumpFp) {
    std::fprintf(dumpFp, "\n]\n");
    std::fclose(dumpFp);
  }

  // 18. 500-iteration interaction & render stress test
  constexpr int kStressIters = 500;
  int stressMaxOverflow = 0;
  int stressMaxTextOverflow = 0;
  int stressMaxPolyOverflow = 0;
  int stressMinCmds = 1000000;
  int stressMaxCmds = 0;
  int stressQuestionMarks = 0;

  const auto t0 = std::chrono::steady_clock::now();
  for (int i = 0; i < kStressIters; ++i) {
    const int tabIdx = i % 5;
    if (i % 25 == 0) {
      const double clickX = 712.0 + (static_cast<double>(tabIdx) + 0.5) * (454.0 / 5.0);
      ex->hydra_ui_pointer_down(slot, clickX, kTabBarY, 0.0, 2000.0 + static_cast<double>(i) * 16.0);
      ex->hydra_ui_pointer_up(slot);
    }
    ex->hydra_ui_sync_param(slot, 13.0, static_cast<double>((i * 7) % 101)); // feedback
    ex->hydra_ui_tick(slot, 2000.0 + static_cast<double>(i) * 16.0);
    const int c = static_cast<int>(ex->hydra_ui_render(slot));
    const int ov = static_cast<int>(ex->hydra_ui_cmd_overflow(slot));
    const int tov = static_cast<int>(ex->hydra_ui_text_overflow(slot));
    const int pov = static_cast<int>(ex->hydra_ui_poly_overflow(slot));
    if (ov > stressMaxOverflow) stressMaxOverflow = ov;
    if (tov > stressMaxTextOverflow) stressMaxTextOverflow = tov;
    if (pov > stressMaxPolyOverflow) stressMaxPolyOverflow = pov;
    if (c < stressMinCmds) stressMinCmds = c;
    if (c > stressMaxCmds) stressMaxCmds = c;
    if (i % 50 == 0) {
      const FrameMetrics fm = inspectFrame(ex, slot);
      stressQuestionMarks += fm.questionMarkCount;
    }
    ex->hydra_ui_event_clear(slot);
  }
  const auto t1 = std::chrono::steady_clock::now();
  const double stressTotalMs =
      std::chrono::duration<double, std::milli>(t1 - t0).count();
  const double avgFrameUs = (stressTotalMs * 1000.0) / static_cast<double>(kStressIters);

  // Destroy editor cleanly
  const int destroyed = static_cast<int>(ex->hydra_ui_destroy(slot));

  // Emit structured JSON report
  std::printf("{\n");
  std::printf("  \"slot\": %d,\n", static_cast<int>(slot));
  std::printf("  \"destroyed\": %d,\n", destroyed);
  std::printf("  \"defaultFrame\": {\"cmdCount\": %d, \"overflowCount\": %d, \"textOverflowCount\": %d, \"polyOverflowCount\": %d, \"textArenaUsed\": %d, \"polyUsed\": %d, \"questionMarkCount\": %d, \"nonAsciiCount\": %d, \"opcodeHash\": %u, \"textHash\": %u},\n",
              sDefault.metrics.cmdCount, sDefault.metrics.overflowCount, sDefault.metrics.textOverflowCount,
              sDefault.metrics.polyOverflowCount, sDefault.metrics.textArenaUsed,
              sDefault.metrics.polyUsed, sDefault.metrics.questionMarkCount, sDefault.metrics.nonAsciiCount,
              sDefault.metrics.opcodeHash, sDefault.metrics.textHash);
  std::printf("  \"continuousParam\": {\"delayAfterSync\": %.4f, \"cmdCount\": %d, \"overflowCount\": %d, \"has825msText\": %s},\n",
              delayAfterSync, sCont.metrics.cmdCount, sCont.metrics.overflowCount,
              has825msText ? "true" : "false");
  std::printf("  \"discreteParam\": {\"pingPongAfterSync\": %.4f, \"cmdCount\": %d, \"overflowCount\": %d},\n",
              pingPongAfterSync, sDisc.metrics.cmdCount, sDisc.metrics.overflowCount);
  std::printf("  \"headToggle\": {\"activeHeadsAfterClick\": %.4f, \"eventCount\": %d, \"eventType1\": %d, \"eventId1\": %d, \"eventVal1\": %.4f},\n",
              headsAfterClick, headEventCount, headEventType1, headEventId1, headEventVal1);
  std::printf("  \"tabs\": [\n");
  for (int t = 0; t < 5; ++t) {
    std::printf("    {\"tab\": %d, \"observedTab\": %d, \"cmdCount\": %d, \"overflowCount\": %d, \"textArenaUsed\": %d, \"polyUsed\": %d, \"questionMarkCount\": %d, \"nonAsciiCount\": %d, \"opcodeHash\": %u, \"textHash\": %u}%s\n",
                t, observedTabs[t], tabFrames[t].cmdCount, tabFrames[t].overflowCount,
                tabFrames[t].textArenaUsed, tabFrames[t].polyUsed, tabFrames[t].questionMarkCount,
                tabFrames[t].nonAsciiCount, tabFrames[t].opcodeHash, tabFrames[t].textHash,
                t < 4 ? "," : "");
  }
  std::printf("  ],\n");
  std::printf("  \"pointerDrag\": {\"delayBefore\": %.4f, \"delayAfter\": %.4f, \"eventCount\": %d, \"presetModified\": %d},\n",
              delayBeforeDrag, delayAfterDrag, dragEventCount, presetModifiedAfterDrag);
  std::printf("  \"bypassToggle\": {\"bypassed\": %d, \"hasBypassedText\": %s, \"overflowCount\": %d},\n",
              bypassAfterClick, hasBypassedText ? "true" : "false", sBypass.metrics.overflowCount);
  std::printf("  \"stress\": {\"iterations\": %d, \"maxOverflow\": %d, \"maxTextOverflow\": %d, \"maxPolyOverflow\": %d, \"minCmds\": %d, \"maxCmds\": %d, \"questionMarks\": %d, \"totalMs\": %.3f, \"avgFrameUs\": %.2f}\n",
              kStressIters, stressMaxOverflow, stressMaxTextOverflow, stressMaxPolyOverflow,
              stressMinCmds, stressMaxCmds, stressQuestionMarks, stressTotalMs, avgFrameUs);
  std::printf("}\n");

  const bool ok =
      destroyed == 1 &&
      sDefault.metrics.cmdCount > 200 &&
      sDefault.metrics.overflowCount == 0 &&
      sDefault.metrics.textOverflowCount == 0 &&
      sDefault.metrics.polyOverflowCount == 0 &&
      sDefault.metrics.questionMarkCount == 0 &&
      sDefault.metrics.nonAsciiCount == 0 &&
      std::fabs(delayAfterSync - 825.0) < 1e-4 &&
      has825msText &&
      std::fabs(pingPongAfterSync - 1.0) < 1e-4 &&
      std::fabs(headsAfterClick - 5.0) < 1e-4 &&
      headEventCount == 3 &&
      delayAfterDrag > delayBeforeDrag + 100.0 &&
      dragEventCount >= 3 &&
      presetModifiedAfterDrag == 1 &&
      bypassAfterClick == 1 &&
      hasBypassedText &&
      stressMaxOverflow == 0 &&
      stressMaxTextOverflow == 0 &&
      stressMaxPolyOverflow == 0 &&
      stressQuestionMarks == 0;

  return ok ? 0 : 1;
}
