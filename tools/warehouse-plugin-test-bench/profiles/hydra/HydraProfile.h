/**
 * Warehouse Plugin Test Bench — HYDRA Magnetic Tape Echo Product Profile
 *
 * All HYDRA-specific FUIDs, parameter expectations, 7 factory preset scenarios,
 * logical UI coordinates (aligned with ui/hydra/editor/HydraLayout.ts), palette
 * expectations, and 19 deterministic GUI screenshot scenarios live exclusively
 * here — keeping the generic VST3 test bench 100% product-agnostic.
 */

#ifndef WAREHOUSE_TEST_BENCH_HYDRA_PROFILE_H
#define WAREHOUSE_TEST_BENCH_HYDRA_PROFILE_H

#include "../../src/PluginProfile.h"

namespace warehouse::testbench {

class HydraPluginProfile final : public PluginProfile {
 public:
  std::string profileId() const override;
  std::string expectedManufacturer() const override;
  std::string expectedProductName() const override;
  std::string expectedProductFullName() const override;
  std::string expectedCategory() const override;
  std::string expectedVersion() const override;
  std::array<uint32_t, 4> expectedProcessorFuid() const override;
  std::array<uint32_t, 4> expectedControllerFuid() const override;

  int32_t expectedInputChannels() const override;
  int32_t expectedOutputChannels() const override;
  bool supportsSample32() const override;
  bool supportsSample64() const override;
  std::vector<double> requiredSampleRates() const override;
  std::vector<double> investigativeSampleRates() const override;

  std::vector<ExpectedParamSpec> expectedParameters() const override;
  std::vector<uint32_t> forbiddenHostParamIds() const override;
  uint32_t bypassParamId() const override;
  uint32_t primaryTimeParamId() const override;
  uint32_t feedbackParamId() const override;
  uint32_t mixParamId() const override;
  uint32_t bpmParamId() const override;
  uint32_t tempoSourceParamId() const override;
  uint32_t echoEngageParamId() const override;
  uint32_t freezeParamId() const override;
  uint32_t pingPongParamId() const override;
  uint32_t activeHeadsParamId() const override;

  int32_t defaultEditorWidth() const override;
  int32_t defaultEditorHeight() const override;
  std::vector<int32_t> supportedScalePercents() const override;

  UiPoint uiPoint(const std::string& targetName) const override;
  std::vector<UiRectRegion> visualAuditRegions() const override;
  std::vector<RgbColor> expectedAccentColors() const override;
  std::vector<RgbColor> expectedBackgroundColors() const override;

  std::vector<PresetAudioScenario> audioScenarios() const override;
  std::vector<GuiScreenshotScenario> guiScenarios() const override;
  int32_t factoryPresetCount() const override;
};

} // namespace warehouse::testbench

#endif /* WAREHOUSE_TEST_BENCH_HYDRA_PROFILE_H */
