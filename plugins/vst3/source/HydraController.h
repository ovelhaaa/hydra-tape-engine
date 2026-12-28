/**
 * HYDRA Magnetic Tape Echo — VST3 EditController
 */

#ifndef HYDRA_VST3_CONTROLLER_H
#define HYDRA_VST3_CONTROLLER_H

#include "HydraParameterMapping.h"
#include "HydraPluginIds.h"
#include "HydraPreferencesStore.h"
#include "HydraStateCodec.h"
#include "HydraUserPresetStore.h"

#include "public.sdk/source/vst/vsteditcontroller.h"

#include <array>
#include <cstdint>
#include <filesystem>
#include <string>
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
  void handleEditorSelectFactoryPreset(
      int32_t presetIndex,
      const std::array<double, kCanonicalDspParamCount>* lockFilteredValues = nullptr);
  void handleEditorApplyParameterBatch(
      const std::array<double, kCanonicalDspParamCount>& values);
  void handleEditorAbStateChanged(
      const HydraAbSlotState& ab,
      int32_t presetIndex,
      bool isUser,
      bool modified,
      const std::string& presetName);
  bool handleEditorPreferencesPatch(const HydraPreferencesPatch& patch);
  bool handleEditorPreferencesChanged(const HydraUserPreferences& prefs);
  void handleEditorTriggerTapTempo();
  void handleEditorTriggerResetBuffer();
  void requestTelemetryFromProcessor();

  // M3.1 Non-RT User Preset Library Operations (UI/host thread only)
  int32_t saveCurrentUserPreset(
      int32_t overwriteIndex,
      const std::string& presetName,
      const std::array<double, kCanonicalDspParamCount>& values,
      std::string* outStatus = nullptr);
  bool loadUserPreset(
      int32_t userIndex,
      HydraSoundPreset& outPreset,
      std::string* outStatus = nullptr);
  int32_t renameUserPreset(
      int32_t userIndex,
      const std::string& newName,
      std::string* outStatus = nullptr);
  bool deleteUserPreset(int32_t userIndex, std::string* outStatus = nullptr);
  int32_t importUserPresetFromFile(
      const std::filesystem::path& sourcePath,
      HydraSoundPreset& outPreset,
      std::string* outStatus = nullptr);
  bool exportPresetToFile(
      const std::string& presetName,
      const std::array<double, kCanonicalDspParamCount>& values,
      const std::filesystem::path& destinationPath,
      std::string* outStatus = nullptr) const;
  void rescanUserPresets();

  // Read-only state queries for editor initial sync
  double getPlainValue(uint32_t paramId) const;
  std::array<double, kCanonicalDspParamCount> captureCurrentPlainParams() const;
  bool isBypassed() const;
  int32_t currentPresetIndex() const noexcept { return currentPresetIndex_; }
  bool isPresetUser() const noexcept { return currentPresetIsUser_; }
  bool isPresetModified() const noexcept { return currentPresetModified_; }
  const std::string& currentPresetName() const noexcept { return currentPresetName_; }
  const HydraUserPreferences& preferences() const noexcept { return prefs_; }
  const std::vector<UserPresetEntry>& userPresets() const noexcept {
    return userPresetStore_.entries();
  }
  bool hasAbState() const noexcept { return hasAbState_; }
  const HydraAbSlotState& abState() const noexcept { return abState_; }

  /** Optional test hook to redirect user preset & preference storage to an isolated directory. */
  void setStorageDirectoriesForTesting(
      const std::filesystem::path& presetsDir,
      const std::filesystem::path& prefsFile);

 private:
  void sendPresetMetadata();
  void sendAbStateToProcessor();
  void notifyEditorsParamChanged(uint32_t paramId, double plainValue);
  void notifyEditorsBypassChanged(bool bypassed);
  void notifyEditorsUserPresetListChanged();

  std::vector<HydraVst3Editor*> activeEditors_;
  bool updatingFromEditor_ = false;
  int32_t currentPresetIndex_ = 0;
  bool currentPresetIsUser_ = false;
  bool currentPresetModified_ = false;
  std::string currentPresetName_ = "Init Studio Tape";
  bool hasAbState_ = false;
  HydraAbSlotState abState_ = HydraAbSlotState::makeDefaults();
  HydraUserPreferences prefs_{};
  HydraUserPresetStore userPresetStore_;
  HydraPreferencesStore prefsStore_;
};

} // namespace hydra::vst3

#endif /* HYDRA_VST3_CONTROLLER_H */
