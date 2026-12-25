/**
 * HYDRA — Handwritten Native C++20 Adapter for GeaStack-Compiled HydraEditor
 *
 * Isolates all generated GeaStack symbols (`hydra_geastack_entry.cpp` and
 * `hydra_ui_generated_binding.hpp`) strictly inside this single translation
 * unit. Never modifies generated C++ output.
 */

#include "HydraNativeEditor.h"

#include <algorithm>
#include <cmath>
#include <mutex>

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

namespace hydra::native_ui {
namespace {

std::mutex g_hydraUiRuntimeMutex;
bool g_hydraUiRuntimeInitialized = false;

void ensureRuntimeInitializedLocked() {
  if (!g_hydraUiRuntimeInitialized) {
    hydra_ui_gea_top_level();
    g_hydraUiRuntimeInitialized = true;
  }
}

inline HydraUiExportsStruct* exportsLocked() {
  ensureRuntimeInitializedLocked();
  return hydraUiExportsGlobal().get();
}

void copyViaAccessorsLocked(
    HydraUiExportsStruct* ex,
    double dSlot,
    warehouse::ui::WarehouseOwnedCommandBuffer& out) {
  out.reset();
  out.logicalWidth = HydraNativeEditor::kLogicalWidth;
  out.logicalHeight = HydraNativeEditor::kLogicalHeight;

  if (!ex) return;

  const int32_t cmdCount = std::clamp(
      static_cast<int32_t>(ex->hydra_ui_cmd_count(dSlot)),
      0,
      warehouse::ui::kMaxRenderCommands);
  const int32_t textUsed = std::clamp(
      static_cast<int32_t>(ex->hydra_ui_text_arena_used(dSlot)),
      0,
      warehouse::ui::kMaxTextArenaChars);
  const int32_t polyUsed = std::clamp(
      static_cast<int32_t>(ex->hydra_ui_poly_used(dSlot)),
      0,
      warehouse::ui::kMaxPolyPoints);

  out.count = cmdCount;
  out.textArenaUsed = textUsed;
  out.polyUsed = polyUsed;
  out.overflowCount = static_cast<int32_t>(ex->hydra_ui_cmd_overflow(dSlot));
  out.textOverflowCount = static_cast<int32_t>(ex->hydra_ui_text_overflow(dSlot));
  out.polyOverflowCount = static_cast<int32_t>(ex->hydra_ui_poly_overflow(dSlot));

  for (int32_t i = 0; i < cmdCount; ++i) {
    const double di = static_cast<double>(i);
    const size_t idx = static_cast<size_t>(i);
    out.opcodes[idx] = static_cast<int32_t>(ex->hydra_ui_cmd_opcode(dSlot, di));
    out.x[idx] = ex->hydra_ui_cmd_x(dSlot, di);
    out.y[idx] = ex->hydra_ui_cmd_y(dSlot, di);
    out.w[idx] = ex->hydra_ui_cmd_w(dSlot, di);
    out.h[idx] = ex->hydra_ui_cmd_h(dSlot, di);
    out.p0[idx] = ex->hydra_ui_cmd_p0(dSlot, di);
    out.p1[idx] = ex->hydra_ui_cmd_p1(dSlot, di);
    out.p2[idx] = ex->hydra_ui_cmd_p2(dSlot, di);
    out.color[idx] = static_cast<uint32_t>(ex->hydra_ui_cmd_color(dSlot, di));
    out.color2[idx] = static_cast<uint32_t>(ex->hydra_ui_cmd_color2(dSlot, di));
    out.textOffset[idx] = static_cast<int32_t>(ex->hydra_ui_cmd_text_offset(dSlot, di));
    out.textLength[idx] = static_cast<int32_t>(ex->hydra_ui_cmd_text_length(dSlot, di));
  }

  for (int32_t i = 0; i < textUsed; ++i) {
    const double di = static_cast<double>(i);
    out.textArena[static_cast<size_t>(i)] =
        static_cast<uint8_t>(static_cast<int32_t>(ex->hydra_ui_text_arena_char(dSlot, di)) & 0xFF);
  }

  for (int32_t i = 0; i < polyUsed; ++i) {
    const double di = static_cast<double>(i);
    const size_t idx = static_cast<size_t>(i);
    out.polyX[idx] = ex->hydra_ui_poly_x(dSlot, di);
    out.polyY[idx] = ex->hydra_ui_poly_y(dSlot, di);
  }
}

#if HYDRA_UI_HAS_DIRECT_COMMAND_STORAGE
bool buildDirectCommandViewLocked(
    int32_t slot,
    warehouse::ui::WarehouseRenderCommandView& outView) noexcept {
  outView = warehouse::ui::WarehouseRenderCommandView{};
  outView.logicalWidth = HydraNativeEditor::kLogicalWidth;
  outView.logicalHeight = HydraNativeEditor::kLogicalHeight;

  auto* api = hydraUiApiGlobal().get();
  if (!api || !api->editors) return false;
  if (slot < 0 || static_cast<size_t>(slot) >= api->editors->size()) return false;
  if (!api->editors->present(static_cast<size_t>(slot))) return false;

  const auto& edRef = api->editors->readElement(static_cast<size_t>(slot));
  const auto* ed = edRef.get();
  if (!ed || !ed->commands) return false;

  const auto* cmd = ed->commands.get();
  if (!cmd->opcodes || !cmd->x || !cmd->y || !cmd->w || !cmd->h || !cmd->p0 || !cmd->p1 ||
      !cmd->p2 || !cmd->color || !cmd->color2 || !cmd->textOffset || !cmd->textLength ||
      !cmd->textArena || !cmd->polyX || !cmd->polyY) {
    return false;
  }

  const size_t cmdCap = std::min({
      cmd->opcodes->size(),
      cmd->x->size(),
      cmd->y->size(),
      cmd->w->size(),
      cmd->h->size(),
      cmd->p0->size(),
      cmd->p1->size(),
      cmd->p2->size(),
      cmd->color->size(),
      cmd->color2->size(),
      cmd->textOffset->size(),
      cmd->textLength->size(),
  });
  const size_t textCap = cmd->textArena->size();
  const size_t polyCap = std::min(cmd->polyX->size(), cmd->polyY->size());

  outView.commandCapacity = static_cast<int32_t>(cmdCap);
  outView.commandCount = std::clamp(static_cast<int32_t>(cmd->count), 0, outView.commandCapacity);
  outView.textArenaCapacity = static_cast<int32_t>(textCap);
  outView.textArenaUsed =
      std::clamp(static_cast<int32_t>(cmd->textArenaUsed), 0, outView.textArenaCapacity);
  outView.polyCapacity = static_cast<int32_t>(polyCap);
  outView.polyUsed = std::clamp(static_cast<int32_t>(cmd->polyUsed), 0, outView.polyCapacity);

  outView.overflowCount = static_cast<int32_t>(cmd->overflowCount);
  outView.textOverflowCount = static_cast<int32_t>(cmd->textOverflowCount);
  outView.polyOverflowCount = static_cast<int32_t>(cmd->polyOverflowCount);

  outView.opcodes = cmd->opcodes->data();
  outView.x = cmd->x->data();
  outView.y = cmd->y->data();
  outView.w = cmd->w->data();
  outView.h = cmd->h->data();
  outView.p0 = cmd->p0->data();
  outView.p1 = cmd->p1->data();
  outView.p2 = cmd->p2->data();
  outView.color = cmd->color->data();
  outView.color2 = cmd->color2->data();
  outView.textOffset = cmd->textOffset->data();
  outView.textLength = cmd->textLength->data();
  outView.textArena = cmd->textArena->data();
  outView.polyX = cmd->polyX->data();
  outView.polyY = cmd->polyY->data();
  return outView.hasValidCommandArrays();
}
#endif

} // namespace

HydraNativeEditor::HydraNativeEditor() = default;

HydraNativeEditor::~HydraNativeEditor() { shutdown(); }

HydraNativeEditor::HydraNativeEditor(HydraNativeEditor&& other) noexcept
    : slot_(other.slot_),
      viewportWidth_(other.viewportWidth_),
      viewportHeight_(other.viewportHeight_),
      usingDirectView_(other.usingDirectView_),
      animationPaused_(other.animationPaused_),
      currentView_(other.currentView_),
      fallbackBuffer_(std::move(other.fallbackBuffer_)) {
  other.slot_ = -1;
  other.usingDirectView_ = false;
  other.animationPaused_ = false;
  other.currentView_ = warehouse::ui::WarehouseRenderCommandView{};
}

HydraNativeEditor& HydraNativeEditor::operator=(HydraNativeEditor&& other) noexcept {
  if (this != &other) {
    shutdown();
    slot_ = other.slot_;
    viewportWidth_ = other.viewportWidth_;
    viewportHeight_ = other.viewportHeight_;
    usingDirectView_ = other.usingDirectView_;
    animationPaused_ = other.animationPaused_;
    currentView_ = other.currentView_;
    fallbackBuffer_ = std::move(other.fallbackBuffer_);
    other.slot_ = -1;
    other.usingDirectView_ = false;
    other.animationPaused_ = false;
    other.currentView_ = warehouse::ui::WarehouseRenderCommandView{};
  }
  return *this;
}

bool HydraNativeEditor::initialize() {
  if (slot_ >= 0) {
    return true;
  }
  std::lock_guard<std::mutex> lock(g_hydraUiRuntimeMutex);
  auto* ex = exportsLocked();
  if (!ex) return false;

  const int32_t createdSlot = static_cast<int32_t>(ex->hydra_ui_create());
  if (createdSlot < 0) {
    return false;
  }
  slot_ = createdSlot;
  ex->hydra_ui_render(static_cast<double>(slot_));
  refreshCommandViewLocked();
  return true;
}

void HydraNativeEditor::shutdown() {
  if (slot_ < 0) {
    currentView_ = warehouse::ui::WarehouseRenderCommandView{};
    usingDirectView_ = false;
    return;
  }
  {
    std::lock_guard<std::mutex> lock(g_hydraUiRuntimeMutex);
    auto* ex = exportsLocked();
    if (ex) {
      ex->hydra_ui_destroy(static_cast<double>(slot_));
    }
  }
  slot_ = -1;
  usingDirectView_ = false;
  currentView_ = warehouse::ui::WarehouseRenderCommandView{};
  fallbackBuffer_.reset();
}

void HydraNativeEditor::setViewport(double width, double height) noexcept {
  if (std::isfinite(width) && width > 0.0) {
    viewportWidth_ = width;
  }
  if (std::isfinite(height) && height > 0.0) {
    viewportHeight_ = height;
  }
}

void HydraNativeEditor::refreshCommandViewLocked() {
  if (slot_ < 0) {
    currentView_ = warehouse::ui::WarehouseRenderCommandView{};
    usingDirectView_ = false;
    return;
  }

#if HYDRA_UI_HAS_DIRECT_COMMAND_STORAGE
  if (buildDirectCommandViewLocked(slot_, currentView_)) {
    usingDirectView_ = true;
    return;
  }
#endif

  usingDirectView_ = false;
  if (!fallbackBuffer_) {
    fallbackBuffer_ = std::make_unique<warehouse::ui::WarehouseOwnedCommandBuffer>();
  }
  copyViaAccessorsLocked(exportsLocked(), static_cast<double>(slot_), *fallbackBuffer_);
  currentView_ = fallbackBuffer_->view();
}

bool HydraNativeEditor::tick(double timestampMs) {
  if (slot_ < 0 || isAnimationPaused()) return false;
  std::lock_guard<std::mutex> lock(g_hydraUiRuntimeMutex);
  auto* ex = exportsLocked();
  if (!ex) return false;
  return ex->hydra_ui_tick(static_cast<double>(slot_), timestampMs) != 0.0;
}

int32_t HydraNativeEditor::renderFrame() {
  if (slot_ < 0) return 0;
  std::lock_guard<std::mutex> lock(g_hydraUiRuntimeMutex);
  auto* ex = exportsLocked();
  if (!ex) return 0;
  const int32_t count = static_cast<int32_t>(ex->hydra_ui_render(static_cast<double>(slot_)));
  refreshCommandViewLocked();
  return count;
}

bool HydraNativeEditor::setParameter(int32_t paramId, double plainValue) {
  if (slot_ < 0) return false;
  std::lock_guard<std::mutex> lock(g_hydraUiRuntimeMutex);
  auto* ex = exportsLocked();
  if (!ex) return false;
  return ex->hydra_ui_sync_param(
             static_cast<double>(slot_),
             static_cast<double>(paramId),
             plainValue) != 0.0;
}

double HydraNativeEditor::getParameter(int32_t paramId) const {
  if (slot_ < 0) return 0.0;
  std::lock_guard<std::mutex> lock(g_hydraUiRuntimeMutex);
  auto* ex = exportsLocked();
  if (!ex) return 0.0;
  return ex->hydra_ui_get_param(static_cast<double>(slot_), static_cast<double>(paramId));
}

void HydraNativeEditor::setBypass(bool bypassed) {
  if (slot_ < 0) return;
  std::lock_guard<std::mutex> lock(g_hydraUiRuntimeMutex);
  auto* ex = exportsLocked();
  if (ex) {
    ex->hydra_ui_sync_bypass(static_cast<double>(slot_), bypassed ? 1.0 : 0.0);
  }
}

bool HydraNativeEditor::isBypassed() const {
  if (slot_ < 0) return false;
  std::lock_guard<std::mutex> lock(g_hydraUiRuntimeMutex);
  auto* ex = exportsLocked();
  return ex ? (ex->hydra_ui_get_bypass(static_cast<double>(slot_)) != 0.0) : false;
}

void HydraNativeEditor::setAnimationPaused(bool paused) {
  animationPaused_ = paused;
  if (slot_ < 0) return;
  std::lock_guard<std::mutex> lock(g_hydraUiRuntimeMutex);
#if HYDRA_UI_HAS_DIRECT_COMMAND_STORAGE
  auto* api = hydraUiApiGlobal().get();
  if (api && api->editors && static_cast<size_t>(slot_) < api->editors->size() &&
      api->editors->present(static_cast<size_t>(slot_))) {
    auto edRef = api->editors->readElement(static_cast<size_t>(slot_));
    if (auto* ed = edRef.get(); ed && ed->state) {
      const double next = paused ? 1.0 : 0.0;
      if (ed->state->animationPaused != next) {
        ed->state->animationPaused = next;
        ed->state->lastAnimTimeMs = -1.0;
      }
    }
  }
#endif
}

bool HydraNativeEditor::isAnimationPaused() const {
  if (slot_ < 0) return animationPaused_;
  std::lock_guard<std::mutex> lock(g_hydraUiRuntimeMutex);
#if HYDRA_UI_HAS_DIRECT_COMMAND_STORAGE
  auto* api = hydraUiApiGlobal().get();
  if (api && api->editors && static_cast<size_t>(slot_) < api->editors->size() &&
      api->editors->present(static_cast<size_t>(slot_))) {
    const auto& edRef = api->editors->readElement(static_cast<size_t>(slot_));
    if (const auto* ed = edRef.get(); ed && ed->state) {
      return ed->state->animationPaused != 0.0;
    }
  }
#endif
  return animationPaused_;
}

int32_t HydraNativeEditor::activeTab() const {
  if (slot_ < 0) return 0;
  std::lock_guard<std::mutex> lock(g_hydraUiRuntimeMutex);
  auto* ex = exportsLocked();
  return ex ? static_cast<int32_t>(ex->hydra_ui_get_active_tab(static_cast<double>(slot_))) : 0;
}

int32_t HydraNativeEditor::presetIndex() const {
  if (slot_ < 0) return 0;
  std::lock_guard<std::mutex> lock(g_hydraUiRuntimeMutex);
  auto* ex = exportsLocked();
  return ex ? static_cast<int32_t>(ex->hydra_ui_get_preset_index(static_cast<double>(slot_))) : 0;
}

bool HydraNativeEditor::isPresetModified() const {
  if (slot_ < 0) return false;
  std::lock_guard<std::mutex> lock(g_hydraUiRuntimeMutex);
  auto* ex = exportsLocked();
  return ex ? (ex->hydra_ui_get_preset_modified(static_cast<double>(slot_)) != 0.0) : false;
}

void HydraNativeEditor::setPresetMetadata(int32_t presetIndex, bool modified) {
  if (slot_ < 0) return;
  std::lock_guard<std::mutex> lock(g_hydraUiRuntimeMutex);
#if HYDRA_UI_HAS_DIRECT_COMMAND_STORAGE
  auto* api = hydraUiApiGlobal().get();
  if (api && api->editors && static_cast<size_t>(slot_) < api->editors->size() &&
      api->editors->present(static_cast<size_t>(slot_))) {
    auto edRef = api->editors->readElement(static_cast<size_t>(slot_));
    if (auto* ed = edRef.get(); ed && ed->state) {
      const int32_t clamped = std::clamp<int32_t>(presetIndex, 0, 6);
      ed->state->presetIndex = static_cast<double>(clamped);
      ed->state->presetModified = modified ? 1.0 : 0.0;
    }
  }
#else
  (void)presetIndex;
  (void)modified;
#endif
}

void HydraNativeEditor::syncTransportTelemetry(
    double bpm,
    bool playing,
    double beatPhase,
    int32_t tapStatus,
    bool reverseClamped,
    double reverseRequestedMs,
    double reverseEffectiveMs) {
  if (slot_ < 0) return;
  std::lock_guard<std::mutex> lock(g_hydraUiRuntimeMutex);
#if HYDRA_UI_HAS_DIRECT_COMMAND_STORAGE
  auto* api = hydraUiApiGlobal().get();
  if (api && api->editors && static_cast<size_t>(slot_) < api->editors->size() &&
      api->editors->present(static_cast<size_t>(slot_))) {
    auto edRef = api->editors->readElement(static_cast<size_t>(slot_));
    if (auto* ed = edRef.get(); ed && ed->state) {
      if (std::isfinite(bpm) && bpm >= 20.0 && bpm <= 400.0) {
        ed->state->transportBpm = bpm;
      }
      ed->state->transportPlaying = playing ? 1.0 : 0.0;
      if (std::isfinite(beatPhase)) {
        ed->state->transportBeatPhase = std::clamp(beatPhase, 0.0, 1.0);
      }
      ed->state->tapStatus = static_cast<double>(std::clamp<int32_t>(tapStatus, 0, 3));
      ed->state->reverseClamped = reverseClamped ? 1.0 : 0.0;
      if (std::isfinite(reverseRequestedMs) && reverseRequestedMs >= 0.0) {
        ed->state->reverseRequestedMs = reverseRequestedMs;
      }
      if (std::isfinite(reverseEffectiveMs) && reverseEffectiveMs >= 0.0) {
        ed->state->reverseEffectiveMs = reverseEffectiveMs;
      }
    }
  }
#else
  (void)bpm;
  (void)playing;
  (void)beatPhase;
  (void)tapStatus;
  (void)reverseClamped;
  (void)reverseRequestedMs;
  (void)reverseEffectiveMs;
#endif
}

bool HydraNativeEditor::pointerDown(
    double logicalX, double logicalY, int32_t modifiers, double timestampMs) {
  if (slot_ < 0) return false;
  std::lock_guard<std::mutex> lock(g_hydraUiRuntimeMutex);
  auto* ex = exportsLocked();
  if (!ex) return false;
  return ex->hydra_ui_pointer_down(
             static_cast<double>(slot_),
             logicalX,
             logicalY,
             static_cast<double>(modifiers),
             timestampMs) != 0.0;
}

bool HydraNativeEditor::pointerMove(double logicalX, double logicalY, int32_t modifiers) {
  if (slot_ < 0) return false;
  std::lock_guard<std::mutex> lock(g_hydraUiRuntimeMutex);
  auto* ex = exportsLocked();
  if (!ex) return false;
  return ex->hydra_ui_pointer_move(
             static_cast<double>(slot_),
             logicalX,
             logicalY,
             static_cast<double>(modifiers)) != 0.0;
}

bool HydraNativeEditor::pointerUp() {
  if (slot_ < 0) return false;
  std::lock_guard<std::mutex> lock(g_hydraUiRuntimeMutex);
  auto* ex = exportsLocked();
  if (!ex) return false;
  return ex->hydra_ui_pointer_up(static_cast<double>(slot_)) != 0.0;
}

bool HydraNativeEditor::pointerCancel() {
  if (slot_ < 0) return false;
  std::lock_guard<std::mutex> lock(g_hydraUiRuntimeMutex);
  auto* ex = exportsLocked();
  if (!ex) return false;
  const double s = static_cast<double>(slot_);
  const bool released = ex->hydra_ui_pointer_up(s) != 0.0;
  ex->hydra_ui_pointer_leave(s);
  return released;
}

void HydraNativeEditor::pointerLeave() {
  if (slot_ < 0) return;
  std::lock_guard<std::mutex> lock(g_hydraUiRuntimeMutex);
  auto* ex = exportsLocked();
  if (ex) {
    ex->hydra_ui_pointer_leave(static_cast<double>(slot_));
  }
}

bool HydraNativeEditor::wheel(
    double logicalX, double logicalY, double deltaY, int32_t modifiers) {
  if (slot_ < 0) return false;
  std::lock_guard<std::mutex> lock(g_hydraUiRuntimeMutex);
  auto* ex = exportsLocked();
  if (!ex) return false;
  return ex->hydra_ui_wheel(
             static_cast<double>(slot_),
             logicalX,
             logicalY,
             deltaY,
             static_cast<double>(modifiers)) != 0.0;
}

bool HydraNativeEditor::copyCommandsViaAccessors(
    warehouse::ui::WarehouseOwnedCommandBuffer& out) const {
  if (slot_ < 0) {
    out.reset();
    return false;
  }
  std::lock_guard<std::mutex> lock(g_hydraUiRuntimeMutex);
  auto* ex = exportsLocked();
  if (!ex) {
    out.reset();
    return false;
  }
  copyViaAccessorsLocked(ex, static_cast<double>(slot_), out);
  return true;
}

size_t HydraNativeEditor::drainEvents(std::vector<warehouse::ui::WarehouseUiEvent>& out) {
  out.clear();
  if (slot_ < 0) return 0;
  std::lock_guard<std::mutex> lock(g_hydraUiRuntimeMutex);
  auto* ex = exportsLocked();
  if (!ex) return 0;
  const double s = static_cast<double>(slot_);
  const int32_t n = std::max<int32_t>(0, static_cast<int32_t>(ex->hydra_ui_event_count(s)));
  out.reserve(static_cast<size_t>(n));
  for (int32_t i = 0; i < n; ++i) {
    const double di = static_cast<double>(i);
    warehouse::ui::WarehouseUiEvent ev{};
    ev.type = static_cast<int32_t>(ex->hydra_ui_event_type(s, di));
    ev.idA = static_cast<int32_t>(ex->hydra_ui_event_id_a(s, di));
    ev.valA = ex->hydra_ui_event_val_a(s, di);
    out.push_back(ev);
  }
  ex->hydra_ui_event_clear(s);
  return out.size();
}

size_t HydraNativeEditor::drainEvents(warehouse::ui::WarehouseUiEvent* out, size_t maxEvents) {
  if (slot_ < 0) return 0;
  std::lock_guard<std::mutex> lock(g_hydraUiRuntimeMutex);
  auto* ex = exportsLocked();
  if (!ex) return 0;
  const double s = static_cast<double>(slot_);
  const int32_t n = std::max<int32_t>(0, static_cast<int32_t>(ex->hydra_ui_event_count(s)));
  if (n == 0) return 0;
  const size_t count = static_cast<size_t>(n);
  if (out == nullptr || maxEvents < count) {
    return 0;
  }
  for (size_t i = 0; i < count; ++i) {
    const double di = static_cast<double>(i);
    out[i].type = static_cast<int32_t>(ex->hydra_ui_event_type(s, di));
    out[i].idA = static_cast<int32_t>(ex->hydra_ui_event_id_a(s, di));
    out[i].valA = ex->hydra_ui_event_val_a(s, di);
  }
  ex->hydra_ui_event_clear(s);
  return count;
}

int32_t HydraNativeEditor::pendingEventCount() const {
  if (slot_ < 0) return 0;
  std::lock_guard<std::mutex> lock(g_hydraUiRuntimeMutex);
  auto* ex = exportsLocked();
  return ex ? static_cast<int32_t>(ex->hydra_ui_event_count(static_cast<double>(slot_))) : 0;
}

void HydraNativeEditor::clearEvents() {
  if (slot_ < 0) return;
  std::lock_guard<std::mutex> lock(g_hydraUiRuntimeMutex);
  auto* ex = exportsLocked();
  if (ex) {
    ex->hydra_ui_event_clear(static_cast<double>(slot_));
  }
}

} // namespace hydra::native_ui
