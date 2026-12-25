/**
 * HYDRA Magnetic Tape Echo — VST3 EditController
 */

#ifndef HYDRA_VST3_CONTROLLER_H
#define HYDRA_VST3_CONTROLLER_H

#include "HydraParameterMapping.h"
#include "HydraPluginIds.h"

#include "public.sdk/source/vst/vsteditcontroller.h"

#include <cstdint>
#include <vector>

namespace hydra::vst3 {

class HydraVst3Editor;

class HydraController : public Steinberg::Vst::EditControllerEx1 {
 public:
  HydraController() = default;
  ~HydraController() SMTG_OVERRIDE = default;

  static Steinberg::FUnknown* createInstance(void* /*context*/) {
    return static_cast<Steinberg::Vst::IEditController*>(new HydraController());
  }

  // Steinberg::Vst::EditControllerEx1 overrides
  Steinberg::tresult PLUGIN_API initialize(Steinberg::FUnknown* context) SMTG_OVERRIDE;
  Steinberg::tresult PLUGIN_API terminate() SMTG_OVERRIDE;
  Steinberg::tresult PLUGIN_API setComponentState(Steinberg::IBStream* state) SMTG_OVERRIDE;
  Steinberg::tresult PLUGIN_API setParamNormalized(
      Steinberg::Vst::ParamID tag,
      Steinberg::Vst::ParamValue value) SMTG_OVERRIDE;
  Steinberg::IPlugView* PLUGIN_API createView(Steinberg::FIDString name) SMTG_OVERRIDE;
  Steinberg::tresult PLUGIN_API notify(Steinberg::Vst::IMessage* message) SMTG_OVERRIDE;

  // Editor lifecycle registration (UI thread only)
  void registerEditor(HydraVst3Editor* editor);
  void unregisterEditor(HydraVst3Editor* editor);

  // Actions invoked from HydraVst3Editor on user interaction (UI thread only)
  void handleEditorBeginEdit(uint32_t paramId);
  void handleEditorPerformEditPlain(uint32_t paramId, double plainValue);
  void handleEditorEndEdit(uint32_t paramId);
  void handleEditorSetBypass(bool bypassed);
  void handleEditorSelectFactoryPreset(int32_t presetIndex);
  void handleEditorTriggerTapTempo();
  void handleEditorTriggerResetBuffer();
  void requestTelemetryFromProcessor();

  // Read-only state queries for editor initial sync
  double getPlainValue(uint32_t paramId) const;
  bool isBypassed() const;
  int32_t currentPresetIndex() const noexcept { return currentPresetIndex_; }
  bool isPresetModified() const noexcept { return currentPresetModified_; }

 private:
  void sendPresetMetadata();
  void notifyEditorsParamChanged(uint32_t paramId, double plainValue);
  void notifyEditorsBypassChanged(bool bypassed);

  std::vector<HydraVst3Editor*> activeEditors_;
  bool updatingFromEditor_ = false;
  int32_t currentPresetIndex_ = 0;
  bool currentPresetModified_ = false;
};

} // namespace hydra::vst3

#endif /* HYDRA_VST3_CONTROLLER_H */
