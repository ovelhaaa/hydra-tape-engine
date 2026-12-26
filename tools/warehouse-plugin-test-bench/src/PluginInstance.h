/**
 * Warehouse Plugin Test Bench — Dynamic VST3 Plugin Instance Host Wrapper
 *
 * Manages the full Steinberg VST3 lifecycle for a single dynamically loaded
 * plugin instance: IComponent, IAudioProcessor, IEditController, ConnectionProxy,
 * IComponentHandler, bus arrangement negotiation, process(), state save/restore,
 * parameter routing, and IPlugView creation.
 */

#ifndef WAREHOUSE_TEST_BENCH_PLUGIN_INSTANCE_H
#define WAREHOUSE_TEST_BENCH_PLUGIN_INSTANCE_H

#include "ComponentHandler.h"
#include "HostApplication.h"
#include "PluginModuleLoader.h"
#include "PluginProfile.h"
#include "TestBenchTypes.h"

#include "pluginterfaces/gui/iplugview.h"
#include "pluginterfaces/vst/ivstaudioprocessor.h"
#include "pluginterfaces/vst/ivstcomponent.h"
#include "pluginterfaces/vst/ivsteditcontroller.h"
#include "pluginterfaces/vst/ivstprocesscontext.h"
#include "public.sdk/source/vst/hosting/connectionproxy.h"
#include "public.sdk/source/vst/hosting/parameterchanges.h"

#include <cstdint>
#include <memory>
#include <string>
#include <vector>

namespace warehouse::testbench {

struct PluginStateSnapshot {
  std::vector<uint8_t> processorState;
  std::vector<uint8_t> controllerState;
};

class PluginInstance {
 public:
  PluginInstance() = default;
  ~PluginInstance();

  PluginInstance(const PluginInstance&) = delete;
  PluginInstance& operator=(const PluginInstance&) = delete;

  bool create(const PluginModuleLoader& loader, std::string& outError);
  void destroy();

  bool isCreated() const noexcept { return component_ != nullptr && processor_ != nullptr; }
  bool hasController() const noexcept { return controller_ != nullptr; }

  // Processing lifecycle
  bool prepare(
      double sampleRate,
      int32_t maxBlockSize,
      Steinberg::Vst::ProcessModes mode = Steinberg::Vst::kRealtime,
      std::string* outError = nullptr);
  bool setActive(bool active);
  bool setProcessing(bool processing);

  /**
   * Processes one stereo audio block through IAudioProcessor::process().
   * Automatically flushes any pending controller edits from ComponentHandler
   * and merges them with optional explicit externalParamChanges.
   */
  bool processBlock(
      const float* inL,
      const float* inR,
      float* outL,
      float* outR,
      int32_t numSamples,
      Steinberg::Vst::ParameterChanges* externalParamChanges = nullptr,
      const Steinberg::Vst::ProcessContext* context = nullptr,
      bool inPlace = false);

  /** Processes a zero-sample parameter flush block (valid VST3 host pattern). */
  bool processZeroSampleFlush(
      Steinberg::Vst::ParameterChanges* externalParamChanges = nullptr,
      const Steinberg::Vst::ProcessContext* context = nullptr);

  // Parameter helpers
  bool setHostParamNormalized(
      Steinberg::Vst::ParamID id,
      double normalized,
      bool updateController = true);
  double getControllerParamNormalized(Steinberg::Vst::ParamID id) const;
  std::vector<Steinberg::Vst::ParameterInfo> listParameters() const;

  // State helpers
  bool saveState(PluginStateSnapshot& outSnapshot, std::string* outError = nullptr);
  bool loadState(
      const PluginStateSnapshot& snapshot,
      bool syncComponentStateToController = true,
      std::string* outError = nullptr);
  bool loadRawProcessorState(const std::vector<uint8_t>& bytes, bool syncToController = true);
  bool loadRawControllerState(const std::vector<uint8_t>& bytes);

  // Diagnostics & metadata
  uint32_t latencySamples() const;
  uint32_t tailSamples() const;
  double currentSampleRate() const noexcept { return sampleRate_; }
  int32_t currentMaxBlockSize() const noexcept { return maxBlockSize_; }
  bool isActive() const noexcept { return active_; }

  // Verification helpers against PluginProfile
  TestResult verifyBusesAndPrecision(const PluginProfile& profile);
  TestResult verifyParameterCatalog(const PluginProfile& profile);

  // Editor view creation (caller owns returned IPtr)
  Steinberg::IPtr<Steinberg::IPlugView> createEditorView();

  // Direct accessors for advanced runners
  Steinberg::Vst::IComponent* component() const noexcept { return component_.get(); }
  Steinberg::Vst::IAudioProcessor* processor() const noexcept { return processor_.get(); }
  Steinberg::Vst::IEditController* controller() const noexcept { return controller_.get(); }
  TestBenchComponentHandler* componentHandler() const noexcept { return handler_.get(); }

 private:
  Steinberg::IPtr<TestBenchHostApplication> hostApp_;
  Steinberg::IPtr<TestBenchComponentHandler> handler_;
  Steinberg::IPtr<Steinberg::Vst::IComponent> component_;
  Steinberg::IPtr<Steinberg::Vst::IAudioProcessor> processor_;
  Steinberg::IPtr<Steinberg::Vst::IEditController> controller_;
  Steinberg::IPtr<Steinberg::Vst::ConnectionProxy> compToCtrlProxy_;
  Steinberg::IPtr<Steinberg::Vst::ConnectionProxy> ctrlToCompProxy_;

  bool singleComponent_ = false;
  bool active_ = false;
  bool processing_ = false;
  double sampleRate_ = 48000.0;
  int32_t maxBlockSize_ = 512;

  std::vector<std::pair<Steinberg::Vst::ParamID, double>> hostPendingEdits_;
  std::vector<float> scratchInL_;
  std::vector<float> scratchInR_;
};

} // namespace warehouse::testbench

#endif /* WAREHOUSE_TEST_BENCH_PLUGIN_INSTANCE_H */
