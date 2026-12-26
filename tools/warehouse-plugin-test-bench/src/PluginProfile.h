/**
 * Warehouse Plugin Test Bench — Generic Plugin Test Profile Interface
 *
 * Separates generic Steinberg VST3 host mechanics from product-specific
 * expectations (class IDs, parameters, presets, UI hit coordinates, palette).
 * New Warehouse Plugins products can be validated by adding a new profile
 * under `profiles/<product>/`.
 */

#ifndef WAREHOUSE_TEST_BENCH_PLUGIN_PROFILE_H
#define WAREHOUSE_TEST_BENCH_PLUGIN_PROFILE_H

#include <array>
#include <cstdint>
#include <memory>
#include <string>
#include <vector>

namespace warehouse::testbench {

struct ExpectedParamSpec {
  uint32_t id = 0;
  std::string key;
  std::string title;
  double minPlain = 0.0;
  double maxPlain = 1.0;
  double defaultPlain = 0.0;
  int32_t stepCount = 0;
  bool canAutomate = true;
  bool isBypass = false;
  bool isList = false;
};

struct UiPoint {
  double x = 0.0;
  double y = 0.0;
};

struct UiRectRegion {
  std::string name;
  double x = 0.0; // Normalized [0..1] of client width
  double y = 0.0; // Normalized [0..1] of client height
  double w = 0.0;
  double h = 0.0;
};

struct RgbColor {
  uint8_t r = 0;
  uint8_t g = 0;
  uint8_t b = 0;
};

struct PresetAudioScenario {
  int32_t presetIndex = 0;
  std::string name;
  std::vector<std::pair<uint32_t, double>> paramOverrides; // paramId -> normalized value
  bool expectWetSignal = true;
  bool allowModulationNoise = true;
  double maxExpectedPeak = 4.0;
};

struct GuiScreenshotScenario {
  std::string id;
  std::string filename;
  std::string title;
  int32_t targetScalePercent = 100;
  bool reopenEditor = false;
  std::vector<std::pair<uint32_t, double>> setupParams; // paramId -> normalized
  std::vector<UiPoint> clickSequence; // Logical coordinates in default editor space
  std::string typeText;               // Optional ASCII text typed after clicks
  bool pressEscapeAfter = false;
  bool expectDiffFromDefault = true;
};

struct PluginProfile {
  virtual ~PluginProfile() = default;

  // Identity expectations (verified against loaded VST3 binary IPluginFactory2)
  virtual std::string profileId() const = 0;
  virtual std::string expectedManufacturer() const = 0;
  virtual std::string expectedProductName() const = 0;
  virtual std::string expectedProductFullName() const = 0;
  virtual std::string expectedCategory() const = 0;
  virtual std::string expectedVersion() const = 0;
  virtual std::array<uint32_t, 4> expectedProcessorFuid() const = 0;
  virtual std::array<uint32_t, 4> expectedControllerFuid() const = 0;

  // Bus & sample-size expectations
  virtual int32_t expectedInputChannels() const = 0;
  virtual int32_t expectedOutputChannels() const = 0;
  virtual bool supportsSample32() const = 0;
  virtual bool supportsSample64() const = 0;
  virtual std::vector<double> requiredSampleRates() const = 0;
  virtual std::vector<double> investigativeSampleRates() const = 0;

  // Parameter expectations
  virtual std::vector<ExpectedParamSpec> expectedParameters() const = 0;
  virtual std::vector<uint32_t> forbiddenHostParamIds() const = 0;
  virtual uint32_t bypassParamId() const = 0;
  virtual uint32_t primaryTimeParamId() const = 0;
  virtual uint32_t feedbackParamId() const = 0;
  virtual uint32_t mixParamId() const = 0;
  virtual uint32_t bpmParamId() const = 0;
  virtual uint32_t tempoSourceParamId() const = 0;
  virtual uint32_t echoEngageParamId() const = 0;
  virtual uint32_t freezeParamId() const = 0;
  virtual uint32_t pingPongParamId() const = 0;
  virtual uint32_t activeHeadsParamId() const = 0;

  // Default logical editor geometry & scale options
  virtual int32_t defaultEditorWidth() const = 0;
  virtual int32_t defaultEditorHeight() const = 0;
  virtual std::vector<int32_t> supportedScalePercents() const = 0;

  // Named logical UI targets for simulated native user interaction
  virtual UiPoint uiPoint(const std::string& targetName) const = 0;
  virtual std::vector<UiRectRegion> visualAuditRegions() const = 0;
  virtual std::vector<RgbColor> expectedAccentColors() const = 0;
  virtual std::vector<RgbColor> expectedBackgroundColors() const = 0;

  // Deterministic audio & GUI scenarios
  virtual std::vector<PresetAudioScenario> audioScenarios() const = 0;
  virtual std::vector<GuiScreenshotScenario> guiScenarios() const = 0;

  // Optional factory preset count
  virtual int32_t factoryPresetCount() const = 0;
};

/** Registry factory: returns nullptr if profileName is unknown. */
std::unique_ptr<PluginProfile> createPluginProfile(const std::string& profileName);

/** Lists all compiled-in Warehouse plugin test profiles. */
std::vector<std::string> listAvailableProfiles();

} // namespace warehouse::testbench

#endif /* WAREHOUSE_TEST_BENCH_PLUGIN_PROFILE_H */
