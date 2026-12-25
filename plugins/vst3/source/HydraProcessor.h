/**
 * HYDRA Magnetic Tape Echo — VST3 AudioEffect Processor
 */

#ifndef HYDRA_VST3_PROCESSOR_H
#define HYDRA_VST3_PROCESSOR_H

#include "HydraDspAdapter.h"
#include "HydraPluginIds.h"

#include "public.sdk/source/vst/vstaudioeffect.h"

#include <atomic>

namespace hydra::vst3 {

class HydraProcessor : public Steinberg::Vst::AudioEffect {
 public:
  HydraProcessor();
  ~HydraProcessor() SMTG_OVERRIDE;

  static Steinberg::FUnknown* createInstance(void* /*context*/) {
    return static_cast<Steinberg::Vst::IAudioProcessor*>(new HydraProcessor());
  }

  // Steinberg::Vst::AudioEffect overrides
  Steinberg::tresult PLUGIN_API initialize(Steinberg::FUnknown* context) SMTG_OVERRIDE;
  Steinberg::tresult PLUGIN_API terminate() SMTG_OVERRIDE;
  Steinberg::tresult PLUGIN_API setActive(Steinberg::TBool state) SMTG_OVERRIDE;
  Steinberg::tresult PLUGIN_API setupProcessing(
      Steinberg::Vst::ProcessSetup& newSetup) SMTG_OVERRIDE;
  Steinberg::tresult PLUGIN_API canProcessSampleSize(
      Steinberg::int32 symbolicSampleSize) SMTG_OVERRIDE;
  Steinberg::tresult PLUGIN_API setBusArrangements(
      Steinberg::Vst::SpeakerArrangement* inputs,
      Steinberg::int32 numIns,
      Steinberg::Vst::SpeakerArrangement* outputs,
      Steinberg::int32 numOuts) SMTG_OVERRIDE;
  Steinberg::uint32 PLUGIN_API getTailSamples() SMTG_OVERRIDE;
  Steinberg::tresult PLUGIN_API process(Steinberg::Vst::ProcessData& data) SMTG_OVERRIDE;

  Steinberg::tresult PLUGIN_API setState(Steinberg::IBStream* state) SMTG_OVERRIDE;
  Steinberg::tresult PLUGIN_API getState(Steinberg::IBStream* state) SMTG_OVERRIDE;
  Steinberg::tresult PLUGIN_API notify(Steinberg::Vst::IMessage* message) SMTG_OVERRIDE;

  /** Direct accessor for native VST3 host lifecycle tests. */
  const HydraDspAdapter& dspAdapter() const noexcept { return adapter_; }

 private:
  // One producer and one consumer per mailbox. At all times each endpoint
  // owns a private slot. The third slot carries the most recent complete value.
  struct Values {
    std::array<double, kCanonicalDspParamCount> params{};
    bool bypass{};
    int32_t source{};
    uint64_t generation{};
  };
  struct Mailbox {
    static_assert(std::atomic<unsigned>::is_always_lock_free);
    Values slots[3]{};
    unsigned writer = 0, reader = 1;
    static constexpr unsigned dirty = 4;
    std::atomic<unsigned> middle{2};
    void publish(const Values& v) noexcept {
      slots[writer] = v;
      writer = middle.exchange(writer | dirty, std::memory_order_acq_rel) & ~dirty;
    }
    bool read(Values& v) noexcept {
      if (!(middle.load(std::memory_order_acquire) & dirty)) return false;
      reader = middle.exchange(reader, std::memory_order_acq_rel) & ~dirty;
      v = slots[reader];
      return true;
    }
  };
  Mailbox restore_, snapshots_;
  HydraPluginState saved_ = HydraPluginState::makeDefaults(); // host thread only
  uint64_t requested_ = 0, applied_ = 0;
  std::atomic<int32_t> presetTag_{-1};
  std::atomic<uint32_t> tail_{0};
  void restoreState(const HydraPluginState& state);
  void publishSnapshot() noexcept;
  HydraDspAdapter adapter_;
  std::atomic<bool> pendingReset_{false};
  std::atomic<bool> pendingTapTempo_{false};
  bool isActive_ = false;
};

} // namespace hydra::vst3

#endif /* HYDRA_VST3_PROCESSOR_H */
