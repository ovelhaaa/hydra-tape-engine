/**
 * HYDRA Magnetic Tape Echo — VST3 Native VSTGUI Editor Implementation
 */

#include "HydraVst3Editor.h"
#include "HydraController.h"
#include "HydraPreferencesStore.h"
#include "HydraUserPresetStore.h"
#include "HydraAtomicFile.h"
#include "WarehouseVstguiPlatform.h"

#include "vstgui/lib/cfileselector.h"
#include "vstgui/lib/cframe.h"

#if defined(__linux__)
#include "pluginterfaces/gui/iplugview.h"
#include "vstgui/lib/platform/platform_x11.h"
#include "vstgui/lib/platform/linux/linuxfactory.h"
#include "vstgui/lib/platform/linux/x11platform.h"
#include <cairo/cairo-xcb.h>
#include <vector>
#endif

#include <algorithm>
#include <cmath>
#include <filesystem>

namespace hydra::vst3 {
namespace {

constexpr int32_t kDefaultEditorWidth = 1200;
constexpr int32_t kDefaultEditorHeight = 760;
constexpr int32_t kMinEditorWidth = 900;  // 75%
constexpr int32_t kMaxEditorWidth = 1800; // 150%
constexpr double kEditorAspect =
    static_cast<double>(kDefaultEditorWidth) / static_cast<double>(kDefaultEditorHeight);

hydra::native_ui::HydraNativeEditor::AbWorkflowSnapshot toNativeAbSnapshot(
    const HydraAbSlotState& ab) {
  hydra::native_ui::HydraNativeEditor::AbWorkflowSnapshot snap{};
  snap.activeSlot = ab.activeSlot;
  snap.slotAParams = ab.slotAParams;
  snap.slotBParams = ab.slotBParams;
  snap.slotAPresetIndex = ab.slotAPresetIndex;
  snap.slotAIsUser = ab.slotAIsUser;
  snap.slotAModified = ab.slotAModified;
  snap.slotAPresetName = ab.slotAPresetName;
  snap.slotBPresetIndex = ab.slotBPresetIndex;
  snap.slotBIsUser = ab.slotBIsUser;
  snap.slotBModified = ab.slotBModified;
  snap.slotBPresetName = ab.slotBPresetName;
  return snap;
}

HydraAbSlotState fromNativeAbSnapshot(
    const hydra::native_ui::HydraNativeEditor::AbWorkflowSnapshot& snap) {
  HydraAbSlotState ab = HydraAbSlotState::makeDefaults();
  ab.activeSlot = (snap.activeSlot == 1) ? 1 : 0;
  ab.slotAParams = snap.slotAParams;
  ab.slotBParams = snap.slotBParams;
  ab.slotAParams[HYDRA_DSP_PARAM_RESET] = 0.0;
  ab.slotBParams[HYDRA_DSP_PARAM_RESET] = 0.0;
  ab.slotAPresetIndex = snap.slotAPresetIndex;
  ab.slotAIsUser = snap.slotAIsUser;
  ab.slotAModified = snap.slotAModified;
  ab.slotAPresetName = snap.slotAPresetName;
  ab.slotBPresetIndex = snap.slotBPresetIndex;
  ab.slotBIsUser = snap.slotBIsUser;
  ab.slotBModified = snap.slotBModified;
  ab.slotBPresetName = snap.slotBPresetName;
  return ab;
}

#if defined(__linux__)
/**
 * Bridges Steinberg::Linux::IRunLoop (provided by Linux VST3 DAWs via IPlugFrame)
 * into VSTGUI::IRunLoop so X11 events and CVSTGUITimer run smoothly on Linux.
 */
class HostLinuxRunLoopAdapter final : public VSTGUI::IRunLoop, public VSTGUI::AtomicReferenceCounted {
 public:
  explicit HostLinuxRunLoopAdapter(Steinberg::IPtr<Steinberg::Linux::IRunLoop> hostLoop)
      : hostLoop_(std::move(hostLoop)) {}

  ~HostLinuxRunLoopAdapter() override {
    for (auto& e : eventHandlers_) {
      if (hostLoop_ && e.bridge) {
        hostLoop_->unregisterEventHandler(e.bridge);
      }
    }
    for (auto& t : timerHandlers_) {
      if (hostLoop_ && t.bridge) {
        hostLoop_->unregisterTimer(t.bridge);
      }
    }
  }

  bool registerEventHandler(int fd, VSTGUI::IEventHandler* handler) override {
    if (!hostLoop_ || !handler) return false;
    auto bridge = Steinberg::owned(new EventBridge(handler));
    if (hostLoop_->registerEventHandler(bridge, static_cast<Steinberg::Linux::FileDescriptor>(fd)) !=
        Steinberg::kResultOk) {
      return false;
    }
    eventHandlers_.push_back({handler, std::move(bridge), fd});
    return true;
  }

  bool unregisterEventHandler(VSTGUI::IEventHandler* handler) override {
    if (!hostLoop_ || !handler) return false;
    for (auto it = eventHandlers_.begin(); it != eventHandlers_.end(); ++it) {
      if (it->target == handler) {
        hostLoop_->unregisterEventHandler(it->bridge);
        eventHandlers_.erase(it);
        return true;
      }
    }
    return false;
  }

  bool registerTimer(uint64_t interval, VSTGUI::ITimerHandler* handler) override {
    if (!hostLoop_ || !handler) return false;
    auto bridge = Steinberg::owned(new TimerBridge(handler));
    if (hostLoop_->registerTimer(bridge, static_cast<Steinberg::Linux::TimerInterval>(interval)) !=
        Steinberg::kResultOk) {
      return false;
    }
    timerHandlers_.push_back({handler, std::move(bridge), interval});
    return true;
  }

  bool unregisterTimer(VSTGUI::ITimerHandler* handler) override {
    if (!hostLoop_ || !handler) return false;
    for (auto it = timerHandlers_.begin(); it != timerHandlers_.end(); ++it) {
      if (it->target == handler) {
        hostLoop_->unregisterTimer(it->bridge);
        timerHandlers_.erase(it);
        return true;
      }
    }
    return false;
  }

  // The X11 connection is shared by all editors in this module. Hosts may
  // provide a separate IRunLoop per frame and close the first frame early.
  void moveTo(Steinberg::Linux::IRunLoop* next) {
    if (next == hostLoop_.get()) return;
    for (auto& e : eventHandlers_) {
      hostLoop_->unregisterEventHandler(e.bridge);
      next->registerEventHandler(e.bridge, e.fd);
    }
    for (auto& t : timerHandlers_) {
      hostLoop_->unregisterTimer(t.bridge);
      next->registerTimer(t.bridge, t.interval);
    }
    hostLoop_ = next;
  }

 private:
  class EventBridge final : public Steinberg::FObject, public Steinberg::Linux::IEventHandler {
   public:
    explicit EventBridge(VSTGUI::IEventHandler* target) : target_(target) {}
    void PLUGIN_API onFDIsSet(Steinberg::Linux::FileDescriptor /*fd*/) override {
      if (target_) target_->onEvent();
    }
    OBJ_METHODS(EventBridge, Steinberg::FObject)
    DEFINE_INTERFACES
      DEF_INTERFACE(Steinberg::Linux::IEventHandler)
    END_DEFINE_INTERFACES(Steinberg::FObject)
    REFCOUNT_METHODS(Steinberg::FObject)
   private:
    VSTGUI::IEventHandler* target_;
  };

  class TimerBridge final : public Steinberg::FObject, public Steinberg::Linux::ITimerHandler {
   public:
    explicit TimerBridge(VSTGUI::ITimerHandler* target) : target_(target) {}
    void PLUGIN_API onTimer() override {
      if (target_) target_->onTimer();
    }
    OBJ_METHODS(TimerBridge, Steinberg::FObject)
    DEFINE_INTERFACES
      DEF_INTERFACE(Steinberg::Linux::ITimerHandler)
    END_DEFINE_INTERFACES(Steinberg::FObject)
    REFCOUNT_METHODS(Steinberg::FObject)
   private:
    VSTGUI::ITimerHandler* target_;
  };

  struct EventEntry {
    VSTGUI::IEventHandler* target;
    Steinberg::IPtr<EventBridge> bridge;
    int fd;
  };
  struct TimerEntry {
    VSTGUI::ITimerHandler* target;
    Steinberg::IPtr<TimerBridge> bridge;
    uint64_t interval;
  };

  Steinberg::IPtr<Steinberg::Linux::IRunLoop> hostLoop_;
  std::vector<EventEntry> eventHandlers_;
  std::vector<TimerEntry> timerHandlers_;
};

// Used only on the GUI thread. Leave a preinstalled factory loop untouched.
struct LinuxEditors {
  VSTGUI::SharedPointer<HostLinuxRunLoopAdapter> adapter;
  std::vector<std::pair<HydraVst3Editor*, Steinberg::IPtr<Steinberg::Linux::IRunLoop>>> frames;
};
LinuxEditors linuxEditors;

// Cairo caches devices by XCB connection address. Finish the device after
// the last frame drops its surfaces but before VSTGUI disconnects XCB.
// A temporary surface on the root drawable retrieves the same device
// without drawing to the desktop or touching any other X connection.
void closeLinuxFrame(VSTGUI::CFrame* frame) {
  using Loop = VSTGUI::X11::RunLoop;
  if (linuxEditors.frames.size() != 1) {
    frame->close();
    return;
  }
  Loop::init(); // hold one connection reference across frame destruction
  frame->close();
  auto* conn = Loop::instance().getXcbConnection();
  auto roots = xcb_setup_roots_iterator(xcb_get_setup(conn));
  if (roots.rem) {
    auto* screen = roots.data;
    for (auto d = xcb_screen_allowed_depths_iterator(screen); d.rem; xcb_depth_next(&d)) {
      for (auto v = xcb_depth_visuals_iterator(d.data); v.rem; xcb_visualtype_next(&v)) {
        if (v.data->visual_id != screen->root_visual) continue;
        auto* surface = cairo_xcb_surface_create(conn, screen->root, v.data, 1, 1);
        if (auto* device = cairo_surface_get_device(surface)) cairo_device_finish(device);
        cairo_surface_destroy(surface);
        Loop::exit();
        return;
      }
    }
  }
  Loop::exit();
}

void releaseLinuxLoop(HydraVst3Editor* editor) {
  auto& state = linuxEditors;
  const auto it = std::find_if(state.frames.begin(), state.frames.end(),
      [editor](const auto& entry) { return entry.first == editor; });
  if (it == state.frames.end()) return;
  state.frames.erase(it);
  if (!state.frames.empty()) {
    state.adapter->moveTo(state.frames.front().second.get());
    return;
  }
  auto* factory = VSTGUI::getPlatformFactory().asLinuxFactory();
  if (factory && factory->getRunLoop().get() == state.adapter.get())
    factory->setRunLoop(nullptr);
  state.adapter = nullptr;
}
#endif

} // namespace

void HydraVst3Editor::moduleAddressAnchor() noexcept {}

HydraVst3Editor::HydraVst3Editor(HydraController* controller)
    : Steinberg::Vst::VSTGUIEditor(controller), hydraController_(controller) {
  int32_t scale = 100;
  if (hydraController_) {
    scale = HydraUserPreferences::sanitizeScalePercent(hydraController_->preferences().uiScalePercent);
  }
  const int32_t initW = std::clamp<int32_t>(
      static_cast<int32_t>(std::lround(static_cast<double>(kDefaultEditorWidth) * scale / 100.0)),
      kMinEditorWidth,
      kMaxEditorWidth);
  const int32_t initH = std::max<int32_t>(
      1, static_cast<int32_t>(std::lround(static_cast<double>(initW) / kEditorAspect)));
  Steinberg::ViewRect defaultRect(0, 0, initW, initH);
  setRect(defaultRect);
}

HydraVst3Editor::~HydraVst3Editor() {
  dialogLifetime_.reset();
  if (hydraController_) {
    hydraController_->unregisterEditor(this);
  }
}

bool PLUGIN_API HydraVst3Editor::open(
    void* parent,
    const VSTGUI::PlatformType& platformType) {
  if (frame) {
    return true;
  }

  const int32_t width = std::clamp<int32_t>(rect.getWidth(), kMinEditorWidth, kMaxEditorWidth);
  const int32_t height = std::max<int32_t>(
      1, static_cast<int32_t>(std::lround(static_cast<double>(width) / kEditorAspect)));
  const VSTGUI::CRect frameRect(0.0, 0.0, static_cast<double>(width), static_cast<double>(height));

  dialogLifetime_ = std::make_shared<int>(0);
  frame = new VSTGUI::CFrame(frameRect, this);
  if (!frame) {
    return false;
  }

  VSTGUI::IPlatformFrameConfig* platformConfig = nullptr;
#if defined(__linux__)
  VSTGUI::X11::FrameConfig x11Config{};
  // VSTGUI 4.15 initializes X11 before consulting FrameConfig. Install the
  // loop first, so XCB can register its file descriptor during frame->open.
  const auto* factory = VSTGUI::getPlatformFactory().asLinuxFactory();
  Steinberg::FUnknownPtr<Steinberg::Linux::IRunLoop> hostRunLoop(plugFrame);
  if (!factory || (!hostRunLoop && (!factory->getRunLoop() || linuxEditors.adapter))) {
    frame->forget();
    frame = nullptr;
    return false;
  }
  if (!factory->getRunLoop()) {
    linuxEditors.adapter = VSTGUI::makeOwned<HostLinuxRunLoopAdapter>(hostRunLoop);
    factory->setRunLoop(linuxEditors.adapter);
  }
  if (linuxEditors.adapter) linuxEditors.frames.emplace_back(this, hostRunLoop);
  x11Config.runLoop = factory->getRunLoop();
  platformConfig = &x11Config;
#endif

  if (!frame->open(parent, platformType, platformConfig)) {
    frame->forget();
    frame = nullptr;
#if defined(__linux__)
    releaseLinuxLoop(this);
#endif
    return false;
  }

  frame->setBackgroundColor(VSTGUI::CColor(0x16, 0x16, 0x14, 0xFF));

  // Discover bundled OFL fonts inside HYDRA.vst3/Contents/Resources/Fonts via plugin DLL/SO path
  const std::string bundledFontsDir =
      warehouse::vstgui_backend::findBundledFontDirectoryForModule(
          reinterpret_cast<const void*>(&HydraVst3Editor::moduleAddressAnchor));

  nativeView_ = new hydra::native_ui::HydraNativeView(frameRect, bundledFontsDir);
  if (!nativeView_ || !nativeView_->isEditorReady()) {
    if (nativeView_) {
      nativeView_->forget();
      nativeView_ = nullptr;
    }
#if defined(__linux__)
    closeLinuxFrame(frame);
#else
    frame->close();
#endif
    frame = nullptr;
#if defined(__linux__)
    releaseLinuxLoop(this);
#endif
    return false;
  }

  nativeView_->setAutosizeFlags(VSTGUI::kAutosizeAll);
  nativeView_->setEventCallback(
      [this](const warehouse::ui::WarehouseUiEvent& ev) { handleUiEvent(ev); });

  syncAllFromController();

  frame->addView(nativeView_);
  if (hydraController_) {
    hydraController_->registerEditor(this);
  }

  telemetryTimer_ = VSTGUI::makeOwned<VSTGUI::CVSTGUITimer>(
      [this](VSTGUI::CVSTGUITimer*) {
        if (hydraController_ && nativeView_ && !nativeView_->editor().isBypassed()) {
          hydraController_->requestTelemetryFromProcessor();
        }
      },
      100u,
      true);

  return true;
}

void PLUGIN_API HydraVst3Editor::close() {
  dialogLifetime_.reset();
  if (telemetryTimer_) {
    telemetryTimer_->stop();
    telemetryTimer_ = nullptr;
  }

  if (hydraController_) {
    hydraController_->unregisterEditor(this);
  }

  if (nativeView_) {
    nativeView_->handleWindowFocusLost();
    nativeView_->setEventCallback(nullptr);
    nativeView_ = nullptr;
  }

  endActiveGestureIfAny();

  if (frame) {
    VSTGUI::CFrame* oldFrame = frame;
    frame = nullptr;
#if defined(__linux__)
    closeLinuxFrame(oldFrame);
#else
    oldFrame->close();
#endif
  }
#if defined(__linux__)
  releaseLinuxLoop(this);
#endif
}

Steinberg::tresult PLUGIN_API HydraVst3Editor::canResize() {
  return Steinberg::kResultTrue;
}

Steinberg::tresult PLUGIN_API HydraVst3Editor::checkSizeConstraint(Steinberg::ViewRect* newSize) {
  if (!newSize) return Steinberg::kInvalidArgument;

  const int32_t clampedW = std::clamp<int32_t>(newSize->getWidth(), kMinEditorWidth, kMaxEditorWidth);
  const int32_t constrainedH =
      std::max<int32_t>(1, static_cast<int32_t>(std::lround(static_cast<double>(clampedW) / kEditorAspect)));

  newSize->right = newSize->left + clampedW;
  newSize->bottom = newSize->top + constrainedH;
  return Steinberg::kResultOk;
}

Steinberg::tresult PLUGIN_API HydraVst3Editor::onSize(Steinberg::ViewRect* newSize) {
  if (!newSize) return Steinberg::kInvalidArgument;

  const Steinberg::tresult rc = VSTGUIEditor::onSize(newSize);
  if (frame) {
    const double w = static_cast<double>(std::max<int32_t>(1, newSize->getWidth()));
    const double h = static_cast<double>(std::max<int32_t>(1, newSize->getHeight()));
    frame->setSize(w, h);
    if (nativeView_) {
      nativeView_->setViewSize(VSTGUI::CRect(0.0, 0.0, w, h), true);
      nativeView_->invalid();
    }
  }
  return rc;
}

void HydraVst3Editor::applyScalePercent(int32_t scalePercent, bool requestHostResize) {
  const int32_t cleanScale = HydraUserPreferences::sanitizeScalePercent(scalePercent);
  const int32_t targetW = std::clamp<int32_t>(
      static_cast<int32_t>(std::lround(static_cast<double>(kDefaultEditorWidth) * cleanScale / 100.0)),
      kMinEditorWidth,
      kMaxEditorWidth);
  const int32_t targetH = std::max<int32_t>(
      1, static_cast<int32_t>(std::lround(static_cast<double>(targetW) / kEditorAspect)));

  Steinberg::ViewRect targetRect(0, 0, targetW, targetH);
  if (requestHostResize && plugFrame) {
    if (plugFrame->resizeView(this, &targetRect) != Steinberg::kResultOk) {
      // Host rejected resize request: keep existing rect & CFrame size intact to avoid clipping.
      return;
    }
  }
  setRect(targetRect);
  if (frame) {
    const double finalW = static_cast<double>(std::max<int32_t>(1, rect.getWidth()));
    const double finalH = static_cast<double>(std::max<int32_t>(1, rect.getHeight()));
    frame->setSize(finalW, finalH);
    if (nativeView_) {
      nativeView_->setViewSize(VSTGUI::CRect(0.0, 0.0, finalW, finalH), true);
      nativeView_->invalid();
    }
  }
}

void HydraVst3Editor::syncUserPresetsFromController() {
  if (!hydraController_ || !nativeView_ || !nativeView_->isEditorReady()) return;
  const auto& entries = hydraController_->userPresets();
  std::vector<hydra::native_ui::HydraNativeEditor::UserPresetMeta> metas;
  metas.reserve(entries.size());
  for (const auto& entry : entries) {
    metas.push_back({entry.name, entry.category});
  }
  nativeView_->editor().setUserPresets(metas);
  nativeView_->editor().renderFrame();
  nativeView_->invalid();
}

void HydraVst3Editor::syncWorkflowStateFromController() {
  if (!hydraController_ || !nativeView_ || !nativeView_->isEditorReady()) return;
  auto& ed = nativeView_->editor();
  if (hydraController_->hasAbState()) {
    ed.syncAbState(toNativeAbSnapshot(hydraController_->abState()));
  } else {
    HydraAbSlotState seeded = hydraController_->abState();
    seeded.slotAParams = hydraController_->captureCurrentPlainParams();
    seeded.slotBParams = seeded.slotAParams;
    seeded.slotAPresetIndex = hydraController_->currentPresetIndex();
    seeded.slotAIsUser = hydraController_->isPresetUser();
    seeded.slotAModified = hydraController_->isPresetModified();
    seeded.slotAPresetName = hydraController_->currentPresetName();
    seeded.slotBPresetIndex = seeded.slotAPresetIndex;
    seeded.slotBIsUser = seeded.slotAIsUser;
    seeded.slotBModified = seeded.slotAModified;
    seeded.slotBPresetName = seeded.slotAPresetName;
    ed.syncAbState(toNativeAbSnapshot(seeded));
  }
  ed.renderFrame();
  nativeView_->invalid();
}

void HydraVst3Editor::syncAllFromController() {
  if (!hydraController_ || !nativeView_ || !nativeView_->isEditorReady()) return;

  auto& ed = nativeView_->editor();
  const auto& prefs = hydraController_->preferences();
  ed.syncPreferences(
      prefs.mixLock,
      prefs.tempoLock,
      prefs.uiScalePercent,
      prefs.animationPaused,
      prefs.contextualHelp);
  nativeView_->setAnimationEnabled(!prefs.animationPaused);

  for (uint32_t id = 0; id < kCanonicalDspParamCount; ++id) {
    if (id == HYDRA_DSP_PARAM_RESET) continue;
    ed.setParameter(static_cast<int32_t>(id), hydraController_->getPlainValue(id));
  }
  ed.setBypass(hydraController_->isBypassed());

  syncUserPresetsFromController();
  syncWorkflowStateFromController();
}

void HydraVst3Editor::syncParameterFromController(uint32_t paramId, double plainValue) {
  if (!nativeView_) return;
  nativeView_->syncParameterFromHost(static_cast<int32_t>(paramId), plainValue);
}

void HydraVst3Editor::syncBypassFromController(bool bypassed) {
  if (!nativeView_) return;
  nativeView_->syncBypassFromHost(bypassed);
}

void HydraVst3Editor::syncPresetMetadataFromController(int32_t presetIndex, bool modified) {
  if (!nativeView_ || !nativeView_->isEditorReady()) return;
  nativeView_->editor().setPresetMetadata(presetIndex, modified);
  nativeView_->editor().renderFrame();
  nativeView_->invalid();
}

void HydraVst3Editor::syncTelemetryFromController(
    double bpm,
    bool playing,
    double beatPhase,
    int32_t tapStatus,
    bool reverseClamped,
    double reverseRequestedMs,
    double reverseEffectiveMs) {
  if (!nativeView_) return;
  nativeView_->syncTransportTelemetryFromHost(
      bpm,
      playing,
      beatPhase,
      tapStatus,
      reverseClamped,
      reverseRequestedMs,
      reverseEffectiveMs);
}

void HydraVst3Editor::endActiveGestureIfAny() {
  if (activeGestureParamId_ >= 0 && hydraController_) {
    const uint32_t id = static_cast<uint32_t>(activeGestureParamId_);
    activeGestureParamId_ = -1;
    hydraController_->handleEditorEndEdit(id);
  } else {
    activeGestureParamId_ = -1;
  }
}

std::array<double, kCanonicalDspParamCount> HydraVst3Editor::readEditorPlainParams() const {
  std::array<double, kCanonicalDspParamCount> vals{};
  if (!nativeView_ || !nativeView_->isEditorReady()) {
    return hydraController_ ? hydraController_->captureCurrentPlainParams()
                            : HydraPluginState::makeDefaults().dspParams;
  }
  const auto& ed = nativeView_->editor();
  for (uint32_t id = 0; id < kCanonicalDspParamCount; ++id) {
    vals[id] = (id == HYDRA_DSP_PARAM_RESET) ? 0.0 : ed.getParameter(static_cast<int32_t>(id));
  }
  return vals;
}

void HydraVst3Editor::openImportPresetDialog() {
  if (!frame || !hydraController_ || !nativeView_) return;
  auto selector = VSTGUI::owned(
      VSTGUI::CNewFileSelector::create(frame, VSTGUI::CNewFileSelector::kSelectFile));
  if (!selector) return;

  selector->setTitle("Import HYDRA Preset JSON");
  selector->setDefaultExtension(VSTGUI::CFileExtension("HYDRA Preset JSON", "json"));
  selector->addFileExtension(VSTGUI::CFileExtension("HYDRA Preset JSON", "json"));

  const std::string initialDir = files::utf8(HydraUserPresetStore::defaultPresetDirectory());
  if (!initialDir.empty()) {
    selector->setInitialDirectory(initialDir.c_str());
  }

  selector->run([this, lifetime = std::weak_ptr<int>(dialogLifetime_)](VSTGUI::CNewFileSelector* fs) {
    if (lifetime.expired() || !fs || fs->getNumSelectedFiles() == 0 || !hydraController_ || !nativeView_) return;
    const VSTGUI::UTF8StringPtr selected = fs->getSelectedFile(0);
    if (!selected || selected[0] == '\0') return;

    HydraSoundPreset imported{};
    std::string status;
    const int32_t idx =
        hydraController_->importUserPresetFromFile(files::fromUtf8(selected), imported, &status);
    if (idx >= 0) {
      nativeView_->editor().applyUserPreset(imported.dspParams, idx, imported.name, true, true);
      // Drain events queued by applyUserPreset (APPLY_PARAM_BATCH + AB_STATE_CHANGED)
      std::vector<warehouse::ui::WarehouseUiEvent> evs;
      nativeView_->editor().drainEvents(evs);
      for (const auto& ev : evs) {
        handleUiEvent(ev);
      }
    }
    nativeView_->editor().setBrowserStatus(status);
    nativeView_->editor().renderFrame();
    nativeView_->invalid();
  });
}

void HydraVst3Editor::openExportPresetDialog(const std::string& suggestedName) {
  if (!frame || !hydraController_ || !nativeView_) return;
  auto selector = VSTGUI::owned(
      VSTGUI::CNewFileSelector::create(frame, VSTGUI::CNewFileSelector::kSelectSaveFile));
  if (!selector) return;

  selector->setTitle("Export HYDRA Preset JSON");
  selector->setDefaultExtension(VSTGUI::CFileExtension("HYDRA Preset JSON", "json"));
  selector->addFileExtension(VSTGUI::CFileExtension("HYDRA Preset JSON", "json"));
  const std::string safeStem = HydraUserPresetStore::sanitizeFilenameStem(suggestedName);
  selector->setDefaultSaveName((safeStem + ".json").c_str());

  const std::string initialDir = files::utf8(HydraUserPresetStore::defaultPresetDirectory());
  if (!initialDir.empty()) {
    selector->setInitialDirectory(initialDir.c_str());
  }

  const auto snapshotValues = readEditorPlainParams();
  selector->run([this, lifetime = std::weak_ptr<int>(dialogLifetime_), suggestedName, snapshotValues](VSTGUI::CNewFileSelector* fs) {
    if (lifetime.expired() || !fs || fs->getNumSelectedFiles() == 0 || !hydraController_ || !nativeView_) return;
    const VSTGUI::UTF8StringPtr selected = fs->getSelectedFile(0);
    if (!selected || selected[0] == '\0') return;

    auto dest = files::fromUtf8(selected);
    if (dest.extension().empty()) {
      dest += ".json";
    }
    std::string status;
    hydraController_->exportPresetToFile(suggestedName, snapshotValues, dest, &status);
    nativeView_->editor().setBrowserStatus(status);
    nativeView_->editor().renderFrame();
    nativeView_->invalid();
  });
}

void HydraVst3Editor::handleUiEvent(const warehouse::ui::WarehouseUiEvent& ev) {
  if (!hydraController_) return;

  using namespace warehouse::ui;
  switch (ev.type) {
    case kUiEventBeginParamEdit: {
      if (ev.idA == static_cast<int32_t>(HYDRA_DSP_PARAM_RESET)) {
        break;
      }
      if (activeGestureParamId_ >= 0 && activeGestureParamId_ != ev.idA) {
        endActiveGestureIfAny();
      }
      activeGestureParamId_ = ev.idA;
      hydraController_->handleEditorBeginEdit(static_cast<uint32_t>(ev.idA));
      break;
    }

    case kUiEventChangeParam:
    case kUiEventSetParamInstant: {
      if (ev.idA == static_cast<int32_t>(HYDRA_DSP_PARAM_RESET)) {
        if (ev.valA >= 0.5) {
          hydraController_->handleEditorTriggerResetBuffer();
        }
        break;
      }
      const bool implicitGesture = (activeGestureParamId_ != ev.idA);
      if (implicitGesture) {
        hydraController_->handleEditorBeginEdit(static_cast<uint32_t>(ev.idA));
      }
      hydraController_->handleEditorPerformEditPlain(static_cast<uint32_t>(ev.idA), ev.valA);
      if (implicitGesture) {
        hydraController_->handleEditorEndEdit(static_cast<uint32_t>(ev.idA));
      }
      break;
    }

    case kUiEventResetParamDefault: {
      if (ev.idA == static_cast<int32_t>(HYDRA_DSP_PARAM_RESET)) {
        break;
      }
      if (const auto* spec = findParamSpec(static_cast<uint32_t>(ev.idA))) {
        const bool implicitGesture = (activeGestureParamId_ != ev.idA);
        if (implicitGesture) {
          hydraController_->handleEditorBeginEdit(spec->id);
        }
        hydraController_->handleEditorPerformEditPlain(spec->id, spec->defaultValue);
        if (implicitGesture) {
          hydraController_->handleEditorEndEdit(spec->id);
        }
      }
      break;
    }

    case kUiEventEndParamEdit: {
      if (ev.idA == static_cast<int32_t>(HYDRA_DSP_PARAM_RESET)) {
        break;
      }
      if (activeGestureParamId_ == ev.idA) {
        activeGestureParamId_ = -1;
      }
      hydraController_->handleEditorEndEdit(static_cast<uint32_t>(ev.idA));
      break;
    }

    case kUiEventTriggerTapTempo:
      hydraController_->handleEditorTriggerTapTempo();
      break;

    case kUiEventSelectPreset: {
      endActiveGestureIfAny();
      const auto lockFiltered = readEditorPlainParams();
      hydraController_->handleEditorSelectFactoryPreset(ev.idA, &lockFiltered);
      break;
    }

    case kUiEventApplyParamBatch: {
      endActiveGestureIfAny();
      const auto batchVals = readEditorPlainParams();
      hydraController_->handleEditorApplyParameterBatch(batchVals);
      break;
    }

    case kUiEventAbStateChanged: {
      if (!nativeView_ || !nativeView_->isEditorReady()) break;
      const auto& ed = nativeView_->editor();
      const auto snap = ed.captureAbState();
      const HydraAbSlotState ab = fromNativeAbSnapshot(snap);
      const bool activeIsUser = (ab.activeSlot == 0) ? ab.slotAIsUser : ab.slotBIsUser;
      const int32_t activeIdx = (ab.activeSlot == 0) ? ab.slotAPresetIndex : ab.slotBPresetIndex;
      const bool activeMod = (ab.activeSlot == 0) ? ab.slotAModified : ab.slotBModified;
      const std::string& activeName =
          (ab.activeSlot == 0) ? ab.slotAPresetName : ab.slotBPresetName;
      hydraController_->handleEditorAbStateChanged(ab, activeIdx, activeIsUser, activeMod, activeName);
      break;
    }

    case kUiEventPresetSave:
    case kUiEventPresetSaveAs: {
      if (!nativeView_ || !nativeView_->isEditorReady()) break;
      endActiveGestureIfAny();
      const std::string desiredName = nativeView_->editor().readPendingText();
      const int32_t overwriteIdx = (ev.type == kUiEventPresetSave) ? ev.idA : -1;
      const auto vals = readEditorPlainParams();
      std::string status;
      const int32_t savedIdx =
          hydraController_->saveCurrentUserPreset(overwriteIdx, desiredName, vals, &status);
      if (savedIdx >= 0) {
        const auto& entries = hydraController_->userPresets();
        const std::string finalName =
            (savedIdx < static_cast<int32_t>(entries.size())) ? entries[static_cast<size_t>(savedIdx)].name : desiredName;
        nativeView_->editor().applyUserPreset(vals, savedIdx, finalName, false, false);
      }
      nativeView_->editor().setBrowserStatus(status);
      nativeView_->editor().renderFrame();
      nativeView_->invalid();
      break;
    }

    case kUiEventPresetLoadUser:
    case kUiEventSelectUserPreset: {
      if (!nativeView_ || !nativeView_->isEditorReady()) break;
      endActiveGestureIfAny();
      HydraSoundPreset loaded{};
      std::string status;
      if (hydraController_->loadUserPreset(ev.idA, loaded, &status)) {
        nativeView_->editor().applyUserPreset(loaded.dspParams, ev.idA, loaded.name, true, true);
        std::vector<warehouse::ui::WarehouseUiEvent> queued;
        nativeView_->editor().drainEvents(queued);
        for (const auto& qev : queued) {
          handleUiEvent(qev);
        }
      }
      nativeView_->editor().setBrowserStatus(status);
      nativeView_->editor().renderFrame();
      nativeView_->invalid();
      break;
    }

    case kUiEventPresetRename: {
      if (!nativeView_ || !nativeView_->isEditorReady()) break;
      const std::string newName = nativeView_->editor().readPendingText();
      std::string status;
      hydraController_->renameUserPreset(ev.idA, newName, &status);
      syncWorkflowStateFromController();
      nativeView_->editor().setBrowserStatus(status);
      nativeView_->editor().renderFrame();
      nativeView_->invalid();
      break;
    }

    case kUiEventPresetDelete: {
      if (!nativeView_ || !nativeView_->isEditorReady()) break;
      std::string status;
      hydraController_->deleteUserPreset(ev.idA, &status);
      syncWorkflowStateFromController();
      nativeView_->editor().setBrowserStatus(status);
      nativeView_->editor().renderFrame();
      nativeView_->invalid();
      break;
    }

    case kUiEventPresetImport: {
      openImportPresetDialog();
      break;
    }

    case kUiEventPresetExport: {
      const std::string suggestedName =
          nativeView_ ? nativeView_->editor().readPendingText() : hydraController_->currentPresetName();
      openExportPresetDialog(suggestedName.empty() ? hydraController_->currentPresetName() : suggestedName);
      break;
    }

    case kUiEventSetUiScale: {
      applyScalePercent(ev.idA, true);
      break;
    }

    case kUiEventPrefsChanged: {
      const int32_t rawMask = (ev.idA >> 8) & 31;
      const int32_t changedMask = (rawMask != 0) ? rawMask : 31;
      const int32_t effectiveMask = changedMask | pendingFailedPrefMask_;
      HydraPreferencesPatch patch{};
      if ((effectiveMask & 1) != 0) {
        patch.hasMixLock = true;
        patch.mixLock = (ev.idA & 1) != 0;
      }
      if ((effectiveMask & 2) != 0) {
        patch.hasTempoLock = true;
        patch.tempoLock = (ev.idA & 2) != 0;
      }
      if ((effectiveMask & 4) != 0) {
        patch.hasAnimationPaused = true;
        patch.animationPaused = (ev.idA & 4) != 0;
      }
      if ((effectiveMask & 8) != 0) {
        patch.hasContextualHelp = true;
        patch.contextualHelp = (ev.idA & 8) == 0;
      }
      if ((effectiveMask & 16) != 0) {
        patch.hasUiScale = true;
        patch.uiScalePercent = HydraUserPreferences::sanitizeScalePercent(ev.idB);
      }
      const bool saved = hydraController_->handleEditorPreferencesPatch(patch);
      pendingFailedPrefMask_ = saved ? 0 : effectiveMask;
      if (nativeView_) {
        if ((changedMask & 4) != 0) {
          nativeView_->setAnimationEnabled((ev.idA & 4) == 0);
        }
        nativeView_->editor().setPreferenceStatus(
            saved ? "" : "Preference applied for this session only. Unable to save settings.",
            !saved);
        nativeView_->editor().renderFrame();
        nativeView_->invalid();
      }
      break;
    }

    case kUiEventToggleBypass:
      hydraController_->handleEditorSetBypass(ev.valA >= 0.5);
      break;

    default:
      break;
  }
}

} // namespace hydra::vst3
