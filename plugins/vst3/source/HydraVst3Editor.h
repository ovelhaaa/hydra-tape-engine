/**
 * HYDRA Magnetic Tape Echo — VST3 Native VSTGUI Editor
 *
 * Mounts the existing GeaStack-backed `HydraNativeView` directly inside a
 * Steinberg `VSTGUIEditor` frame:
 *   - Logical 1200x760 design size with aspect-preserving host resize
 *   - HiDPI scaling via VSTGUI 4.15.1 native platform frame
 *   - Bundled OFL font discovery from `HYDRA.vst3/Contents/Resources/Fonts`
 *   - Full DAW automation gesture mapping (`beginEdit`/`performEdit`/`endEdit`)
 *   - Safe repeated open/close, multi-instance isolation, and gesture cleanup
 *   - Never calls `VSTGUI::init()` or `VSTGUI::exit()` (managed by `vstgui_support`)
 */

#ifndef HYDRA_VST3_EDITOR_H
#define HYDRA_VST3_EDITOR_H

#include "HydraNativeView.h"
#include "HydraParameterMapping.h"

#include "public.sdk/source/vst/vstguieditor.h"
#include "vstgui/lib/cvstguitimer.h"

#include <cstdint>

namespace hydra::vst3 {

class HydraController;

class HydraVst3Editor : public Steinberg::Vst::VSTGUIEditor {
 public:
  explicit HydraVst3Editor(HydraController* controller);
  ~HydraVst3Editor() SMTG_OVERRIDE;

  // Steinberg::Vst::VSTGUIEditor overrides
  bool PLUGIN_API open(
      void* parent,
      const VSTGUI::PlatformType& platformType = VSTGUI::PlatformType::kDefaultNative) SMTG_OVERRIDE;
  void PLUGIN_API close() SMTG_OVERRIDE;

  // Resizing support (aspect-preserving 1200:760)
  Steinberg::tresult PLUGIN_API canResize() SMTG_OVERRIDE;
  Steinberg::tresult PLUGIN_API checkSizeConstraint(Steinberg::ViewRect* newSize) SMTG_OVERRIDE;
  Steinberg::tresult PLUGIN_API onSize(Steinberg::ViewRect* newSize) SMTG_OVERRIDE;

  // Controller -> View synchronization (UI thread only; never echoes back to host)
  void syncParameterFromController(uint32_t paramId, double plainValue);
  void syncBypassFromController(bool bypassed);
  void syncPresetMetadataFromController(int32_t presetIndex, bool modified);
  void syncTelemetryFromController(
      double bpm,
      bool playing,
      double beatPhase,
      int32_t tapStatus,
      bool reverseClamped,
      double reverseRequestedMs,
      double reverseEffectiveMs);

 private:
  static void moduleAddressAnchor() noexcept;
  void handleUiEvent(const warehouse::ui::WarehouseUiEvent& ev);
  void endActiveGestureIfAny();
  void syncAllFromController();

  HydraController* hydraController_ = nullptr;
  hydra::native_ui::HydraNativeView* nativeView_ = nullptr; // Owned by VSTGUI::CFrame
  VSTGUI::SharedPointer<VSTGUI::CVSTGUITimer> telemetryTimer_;
  int32_t activeGestureParamId_ = -1;
};

} // namespace hydra::vst3

#endif /* HYDRA_VST3_EDITOR_H */
