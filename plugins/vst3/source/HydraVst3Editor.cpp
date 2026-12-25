/**
 * HYDRA Magnetic Tape Echo — VST3 Native VSTGUI Editor Implementation
 */

#include "HydraVst3Editor.h"
#include "HydraController.h"
#include "WarehouseVstguiPlatform.h"

#include "vstgui/lib/cframe.h"

#if defined(__linux__)
#include "pluginterfaces/gui/iplugview.h"
#include "vstgui/lib/platform/platform_x11.h"
#include <algorithm>
#include <vector>
#endif

#include <algorithm>
#include <cmath>

namespace hydra::vst3 {
namespace {

constexpr int32_t kDefaultEditorWidth = 1200;
constexpr int32_t kDefaultEditorHeight = 760;
constexpr int32_t kMinEditorWidth = 720;
constexpr int32_t kMaxEditorWidth = 2400;
constexpr double kEditorAspect =
    static_cast<double>(kDefaultEditorWidth) / static_cast<double>(kDefaultEditorHeight);

#if defined(__linux__)
/**
 * Bridges Steinberg::Linux::IRunLoop (provided by Linux VST3 DAWs via IPlugFrame)
 * into VSTGUI::X11::IRunLoop so X11 events and CVSTGUITimer run smoothly on Linux.
 */
class HostLinuxRunLoopAdapter final : public VSTGUI::X11::IRunLoop {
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

  bool registerEventHandler(int fd, VSTGUI::X11::IEventHandler* handler) override {
    if (!hostLoop_ || !handler) return false;
    auto bridge = Steinberg::owned(new EventBridge(handler));
    if (hostLoop_->registerEventHandler(bridge, static_cast<Steinberg::Linux::FileDescriptor>(fd)) !=
        Steinberg::kResultOk) {
      return false;
    }
    eventHandlers_.push_back({handler, std::move(bridge)});
    return true;
  }

  bool unregisterEventHandler(VSTGUI::X11::IEventHandler* handler) override {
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

  bool registerTimer(uint64_t interval, VSTGUI::X11::ITimerHandler* handler) override {
    if (!hostLoop_ || !handler) return false;
    auto bridge = Steinberg::owned(new TimerBridge(handler));
    if (hostLoop_->registerTimer(bridge, static_cast<Steinberg::Linux::TimerInterval>(interval)) !=
        Steinberg::kResultOk) {
      return false;
    }
    timerHandlers_.push_back({handler, std::move(bridge)});
    return true;
  }

  bool unregisterTimer(VSTGUI::X11::ITimerHandler* handler) override {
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

 private:
  class EventBridge final : public Steinberg::FObject, public Steinberg::Linux::IEventHandler {
   public:
    explicit EventBridge(VSTGUI::X11::IEventHandler* target) : target_(target) {}
    void PLUGIN_API onFDIsSet(Steinberg::Linux::FileDescriptor /*fd*/) override {
      if (target_) target_->onEvent();
    }
    OBJ_METHODS(EventBridge, Steinberg::FObject)
    DEFINE_INTERFACES
      DEF_INTERFACE(Steinberg::Linux::IEventHandler)
    END_DEFINE_INTERFACES(Steinberg::FObject)
    REFCOUNT_METHODS(Steinberg::FObject)
   private:
    VSTGUI::X11::IEventHandler* target_;
  };

  class TimerBridge final : public Steinberg::FObject, public Steinberg::Linux::ITimerHandler {
   public:
    explicit TimerBridge(VSTGUI::X11::ITimerHandler* target) : target_(target) {}
    void PLUGIN_API onTimer() override {
      if (target_) target_->onTimer();
    }
    OBJ_METHODS(TimerBridge, Steinberg::FObject)
    DEFINE_INTERFACES
      DEF_INTERFACE(Steinberg::Linux::ITimerHandler)
    END_DEFINE_INTERFACES(Steinberg::FObject)
    REFCOUNT_METHODS(Steinberg::FObject)
   private:
    VSTGUI::X11::ITimerHandler* target_;
  };

  struct EventEntry {
    VSTGUI::X11::IEventHandler* target;
    Steinberg::IPtr<EventBridge> bridge;
  };
  struct TimerEntry {
    VSTGUI::X11::ITimerHandler* target;
    Steinberg::IPtr<TimerBridge> bridge;
  };

  Steinberg::IPtr<Steinberg::Linux::IRunLoop> hostLoop_;
  std::vector<EventEntry> eventHandlers_;
  std::vector<TimerEntry> timerHandlers_;
};
#endif

} // namespace

void HydraVst3Editor::moduleAddressAnchor() noexcept {}

HydraVst3Editor::HydraVst3Editor(HydraController* controller)
    : Steinberg::Vst::VSTGUIEditor(controller), hydraController_(controller) {
  Steinberg::ViewRect defaultRect(0, 0, kDefaultEditorWidth, kDefaultEditorHeight);
  setRect(defaultRect);
}

HydraVst3Editor::~HydraVst3Editor() {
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

  const int32_t width = std::max<int32_t>(kMinEditorWidth, rect.getWidth());
  const int32_t height = std::max<int32_t>(
      static_cast<int32_t>(std::lround(static_cast<double>(kMinEditorWidth) / kEditorAspect)),
      rect.getHeight());
  const VSTGUI::CRect frameRect(0.0, 0.0, static_cast<double>(width), static_cast<double>(height));

  frame = new VSTGUI::CFrame(frameRect, this);
  if (!frame) {
    return false;
  }

  VSTGUI::IPlatformFrameConfig* platformConfig = nullptr;
#if defined(__linux__)
  VSTGUI::X11::FrameConfig x11Config{};
  if (plugFrame) {
    Steinberg::FUnknownPtr<Steinberg::Linux::IRunLoop> hostRunLoop(plugFrame);
    if (hostRunLoop) {
      x11Config.runLoop = VSTGUI::makeOwned<HostLinuxRunLoopAdapter>(hostRunLoop);
      platformConfig = &x11Config;
    }
  }
#endif

  if (!frame->open(parent, platformType, platformConfig)) {
    frame->forget();
    frame = nullptr;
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
    frame->close();
    frame = nullptr;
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
    oldFrame->close();
  }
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

void HydraVst3Editor::syncAllFromController() {
  if (!hydraController_ || !nativeView_ || !nativeView_->isEditorReady()) return;

  auto& ed = nativeView_->editor();
  for (uint32_t id = 0; id < kCanonicalDspParamCount; ++id) {
    if (id == HYDRA_DSP_PARAM_RESET) continue;
    ed.setParameter(static_cast<int32_t>(id), hydraController_->getPlainValue(id));
  }
  ed.setBypass(hydraController_->isBypassed());
  ed.setPresetMetadata(hydraController_->currentPresetIndex(), hydraController_->isPresetModified());
  ed.renderFrame();
  nativeView_->invalid();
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

    case kUiEventSelectPreset:
      endActiveGestureIfAny();
      hydraController_->handleEditorSelectFactoryPreset(ev.idA);
      break;

    case kUiEventToggleBypass:
      hydraController_->handleEditorSetBypass(ev.valA >= 0.5);
      break;

    default:
      break;
  }
}

} // namespace hydra::vst3
