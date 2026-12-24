/**
 * HYDRA — Real GeaStack Native C++20 Headless Verification Executable
 *
 * Links the ACTUAL `@geastack/compiler`-generated C++20 code for the canonical
 * TypeScript `HydraEditor` (`hydra_geastack_entry.cpp`) together with
 * `gea_runtime_builtins.cpp` and executes real editor instantiation, rendering,
 * parameter updates, head toggles, tab switching, pointer drag interaction,
 * event draining, and a 500-iteration stress test natively in C++20.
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

struct FrameMetrics {
  int cmdCount = 0;
  int overflowCount = 0;
  int textArenaUsed = 0;
  int polyUsed = 0;
  int questionMarkCount = 0;
  int nonAsciiCount = 0;
  uint32_t opcodeHash = 2166136261u;
  uint32_t textHash = 2166136261u;
  std::string textBlob;
};

inline uint32_t fnv1aUpdate(uint32_t h, uint8_t b) {
  h ^= static_cast<uint32_t>(b);
  h *= 16777619u;
  return h;
}

FrameMetrics inspectFrame(HydraUiExportsStruct* ex, double slot) {
  FrameMetrics m;
  m.cmdCount = static_cast<int>(ex->hydra_ui_cmd_count(slot));
  m.overflowCount = static_cast<int>(ex->hydra_ui_cmd_overflow(slot));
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

} // namespace

int main() {
  // 1. Initialize GeaStack compiled TypeScript module top-level state
  hydra_ui_gea_top_level();

  auto* ex = hydraUiExportsGlobal().get();
  if (!ex) {
    std::fprintf(stderr, "FATAL: HYDRA_UI_EXPORTS global is null after top-level init\n");
    return 2;
  }

  // 2. Instantiate HYDRA editor
  const double slot = ex->hydra_ui_create();
  if (slot < 0.0) {
    std::fprintf(stderr, "FATAL: hydra_ui_create() failed\n");
    return 3;
  }

  // 3. Render initial default frame (ECHO tab)
  ex->hydra_ui_render(slot);
  const FrameMetrics defaultFrame = inspectFrame(ex, slot);

  // 4. Continuous parameter sync: delayTimeMs (ID 12) -> 825.0
  ex->hydra_ui_sync_param(slot, 12.0, 825.0);
  const double delayAfterSync = ex->hydra_ui_get_param(slot, 12.0);
  ex->hydra_ui_render(slot);
  const FrameMetrics afterContFrame = inspectFrame(ex, slot);
  const bool has825msText = afterContFrame.textBlob.find("825 ms") != std::string::npos;

  // 5. Discrete parameter sync: pingPong (ID 21) -> 1.0
  ex->hydra_ui_sync_param(slot, 21.0, 1.0);
  const double pingPongAfterSync = ex->hydra_ui_get_param(slot, 21.0);
  ex->hydra_ui_render(slot);
  const FrameMetrics afterDiscFrame = inspectFrame(ex, slot);

  // 6. Toggle Head 1 via real pointer click on Head 1 toggle in Head Console
  // Head Console: x=790, y=92, pad=16 -> innerX=806, innerW=362; headY=132, headH=38, headW=115.33
  ex->hydra_ui_event_clear(slot);
  ex->hydra_ui_pointer_down(slot, 840.0, 150.0, 0.0, 100.0);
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

  // 7. Switch across all 5 character tabs via real pointer clicks and inspect every frame
  // CHAR_PANEL: x=694, y=370, w=490, pad=18 -> innerX=712, innerW=454; tabY=410, tabH=32, tabW=90.8
  FrameMetrics tabFrames[5];
  int observedTabs[5] = {-1, -1, -1, -1, -1};
  const int tabOrder[5] = {1, 2, 3, 4, 0};
  for (int i = 0; i < 5; ++i) {
    const int t = tabOrder[i];
    const double clickX = 712.0 + (static_cast<double>(t) + 0.5) * (454.0 / 5.0);
    const double clickY = 426.0;
    ex->hydra_ui_pointer_down(slot, clickX, clickY, 0.0, 200.0 + static_cast<double>(i) * 50.0);
    ex->hydra_ui_pointer_up(slot);
    observedTabs[t] = static_cast<int>(ex->hydra_ui_get_active_tab(slot));
    ex->hydra_ui_render(slot);
    tabFrames[t] = inspectFrame(ex, slot);
  }

  // 8. Simulate pointer drag upward on TIME knob (param ID 12)
  // PERF_PANEL: x=16, y=370, w=664, pad=20 -> innerX=36, innerW=624, colStep=124.8; TIME cx=98.4, row1Cy=484
  ex->hydra_ui_event_clear(slot);
  const double delayBeforeDrag = ex->hydra_ui_get_param(slot, 12.0);
  ex->hydra_ui_pointer_down(slot, 98.4, 484.0, 0.0, 600.0);
  for (int step = 1; step <= 5; ++step) {
    ex->hydra_ui_pointer_move(slot, 98.4, 484.0 - static_cast<double>(step) * 8.0, 0.0);
  }
  ex->hydra_ui_pointer_up(slot);
  const double delayAfterDrag = ex->hydra_ui_get_param(slot, 12.0);
  const int dragEventCount = static_cast<int>(ex->hydra_ui_event_count(slot));
  const int presetModifiedAfterDrag = static_cast<int>(ex->hydra_ui_get_preset_modified(slot));
  ex->hydra_ui_event_clear(slot);

  // 9. Toggle global bypass via pointer click (BYPASS_BTN: x=1066, y=26, w=102, h=30)
  ex->hydra_ui_pointer_down(slot, 1117.0, 41.0, 0.0, 900.0);
  ex->hydra_ui_pointer_up(slot);
  const int bypassAfterClick = static_cast<int>(ex->hydra_ui_get_bypass(slot));
  ex->hydra_ui_render(slot);
  const FrameMetrics bypassFrame = inspectFrame(ex, slot);
  const bool hasBypassedText = bypassFrame.textBlob.find("BYPASSED") != std::string::npos;
  ex->hydra_ui_event_clear(slot);

  // Restore bypass OFF before stress test so animation ticks actively
  ex->hydra_ui_sync_bypass(slot, 0.0);

  // 10. 500-iteration interaction & render stress test
  constexpr int kStressIters = 500;
  int stressMaxOverflow = 0;
  int stressMinCmds = 1000000;
  int stressMaxCmds = 0;
  int stressQuestionMarks = 0;

  const auto t0 = std::chrono::steady_clock::now();
  for (int i = 0; i < kStressIters; ++i) {
    const int tabIdx = i % 5;
    if (i % 25 == 0) {
      const double clickX = 712.0 + (static_cast<double>(tabIdx) + 0.5) * (454.0 / 5.0);
      ex->hydra_ui_pointer_down(slot, clickX, 426.0, 0.0, 1000.0 + static_cast<double>(i) * 16.0);
      ex->hydra_ui_pointer_up(slot);
    }
    ex->hydra_ui_sync_param(slot, 13.0, static_cast<double>((i * 7) % 101)); // feedback
    ex->hydra_ui_tick(slot, 1000.0 + static_cast<double>(i) * 16.0);
    const int c = static_cast<int>(ex->hydra_ui_render(slot));
    const int ov = static_cast<int>(ex->hydra_ui_cmd_overflow(slot));
    if (ov > stressMaxOverflow) stressMaxOverflow = ov;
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

  // 11. Destroy editor cleanly
  const int destroyed = static_cast<int>(ex->hydra_ui_destroy(slot));

  // Emit structured JSON report
  std::printf("{\n");
  std::printf("  \"slot\": %d,\n", static_cast<int>(slot));
  std::printf("  \"destroyed\": %d,\n", destroyed);
  std::printf("  \"defaultFrame\": {\"cmdCount\": %d, \"overflowCount\": %d, \"textArenaUsed\": %d, \"polyUsed\": %d, \"questionMarkCount\": %d, \"nonAsciiCount\": %d, \"opcodeHash\": %u, \"textHash\": %u},\n",
              defaultFrame.cmdCount, defaultFrame.overflowCount, defaultFrame.textArenaUsed,
              defaultFrame.polyUsed, defaultFrame.questionMarkCount, defaultFrame.nonAsciiCount,
              defaultFrame.opcodeHash, defaultFrame.textHash);
  std::printf("  \"continuousParam\": {\"delayAfterSync\": %.4f, \"cmdCount\": %d, \"overflowCount\": %d, \"has825msText\": %s},\n",
              delayAfterSync, afterContFrame.cmdCount, afterContFrame.overflowCount,
              has825msText ? "true" : "false");
  std::printf("  \"discreteParam\": {\"pingPongAfterSync\": %.4f, \"cmdCount\": %d, \"overflowCount\": %d},\n",
              pingPongAfterSync, afterDiscFrame.cmdCount, afterDiscFrame.overflowCount);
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
              bypassAfterClick, hasBypassedText ? "true" : "false", bypassFrame.overflowCount);
  std::printf("  \"stress\": {\"iterations\": %d, \"maxOverflow\": %d, \"minCmds\": %d, \"maxCmds\": %d, \"questionMarks\": %d, \"totalMs\": %.3f, \"avgFrameUs\": %.2f}\n",
              kStressIters, stressMaxOverflow, stressMinCmds, stressMaxCmds, stressQuestionMarks,
              stressTotalMs, avgFrameUs);
  std::printf("}\n");

  const bool ok =
      destroyed == 1 &&
      defaultFrame.cmdCount > 200 &&
      defaultFrame.overflowCount == 0 &&
      defaultFrame.questionMarkCount == 0 &&
      defaultFrame.nonAsciiCount == 0 &&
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
      stressQuestionMarks == 0;

  return ok ? 0 : 1;
}
