/**
 * HYDRA Magnetic Tape Echo — Real-Time Safe Canonical DSP Adapter
 *
 * Wraps the canonical C ABI v1.7 (`include/hydra_dsp.h` / `hydra_dsp_core`)
 * with strict audio-thread guarantees:
 *   - ZERO heap allocations inside `processBlock()`
 *   - ZERO locks/mutexes inside `processBlock()`
 *   - ZERO file I/O, logging, or GUI access inside `processBlock()`
 *   - Safe in-place (`in == out`) and out-of-place stereo float32 processing
 *   - Arbitrary block sizes (`1..2048+`), splitting oversized host blocks safely
 *     against preallocated scratch buffers without reallocation
 *   - Sample-accurate / bounded sub-block parameter automation
 *   - Clickless 10 ms linear bypass crossfade (matching Web AudioWorklet)
 *   - Host transport synchronization (tempo, play/stop, position locate)
 *   - Lock-free atomic telemetry snapshot for GUI/controller polling
 */

#ifndef HYDRA_VST3_DSP_ADAPTER_H
#define HYDRA_VST3_DSP_ADAPTER_H

#include "HydraParameterMapping.h"
#include "HydraStateCodec.h"
#include "hydra_dsp.h"

#include <array>
#include <atomic>
#include <cstddef>
#include <cstdint>
#include <vector>

namespace hydra::vst3 {

inline constexpr uint32_t kInfiniteTailSamples = 0xFFFFFFFFu;
inline constexpr size_t kMaxSubBlockEvents = 256u;

// Matches host/web/hydra-processor.js: 4000 ms max delay + 16100 ms shared reverse history
inline constexpr float kHydraMaxDelayBufferMs = 4000.0f;
inline constexpr float kHydraReverseHistoryMs = 16100.0f;

struct ParameterAutomationEvent {
  uint32_t sampleOffset = 0;
  uint32_t paramId = 0;
  double normalizedValue = 0.0;
};

struct HostTransportState {
  bool valid = false;
  bool playing = false;
  bool tempoValid = false;
  double tempoBpm = 120.0;
  bool projectTimeMusicValid = false;
  double projectTimeMusic = 0.0;
  bool timeSigValid = false;
  uint32_t timeSigNumerator = 4;
  uint32_t timeSigDenominator = 4;
};

struct HydraTelemetrySnapshot {
  double effectiveBpm = 120.0;
  double beatPhase = 0.0;
  bool playing = false;
  int32_t tapStatus = 0;
  bool reverseClamped = false;
  double reverseRequestedMs = 0.0;
  double reverseEffectiveMs = 0.0;
};

class HydraDspAdapter {
 public:
  HydraDspAdapter();
  ~HydraDspAdapter();

  HydraDspAdapter(const HydraDspAdapter&) = delete;
  HydraDspAdapter& operator=(const HydraDspAdapter&) = delete;

  /**
   * Allocates/recreates the canonical DSP engine and preallocates scratch buffers.
   * Called strictly on the non-real-time setup path (`setupProcessing` / `setActive`).
   */
  bool prepare(double sampleRate, uint32_t maxBlockSize);

  /** Releases the underlying DSP handle (non-real-time path). */
  void release();

  bool isPrepared() const noexcept { return handle_ != nullptr && sampleRate_ > 0.0; }
  double sampleRate() const noexcept { return sampleRate_; }
  uint32_t maxBlockSize() const noexcept { return scratchCapacity_; }

  /** Applies a full plugin state snapshot (non-RT setup / setState). Never triggers reset. */
  void applyPluginState(const HydraPluginState& state);

  /** Exports the current parameter snapshot (safe on non-RT path). */
  HydraPluginState capturePluginState() const;

  /** Updates a single parameter using a normalized [0..1] value (RT-safe). */
  bool setParameterNormalized(uint32_t paramId, double normalizedValue) noexcept;

  /** Updates a single parameter using a plain value (RT-safe). */
  bool setParameterPlain(uint32_t paramId, double plainValue) noexcept;

  /** Reads current cached plain value for any canonical or special parameter ID. */
  double getParameterPlain(uint32_t paramId) const noexcept;

  /**
   * Explicitly clears the tape delay & reverb buffers (non-automation user action).
   * Preserves all 37 active parameter values, bypass, and tempoSource across reset.
   */
  void triggerResetBuffer() noexcept;

  /** Records a tap tempo event at the current transport sample clock (RT-safe). */
  void triggerTapTempo() noexcept;

  /** Synchronizes host DAW transport state prior to rendering a block (RT-safe). */
  void syncHostTransport(const HostTransportState& transport) noexcept;

  /**
   * Processes one stereo float32 block (safe for in-place, out-of-place, zero-length,
   * and arbitrary block sizes). Zero heap allocations, zero locks.
   */
  void processBlock(
      const float* inL,
      const float* inR,
      float* outL,
      float* outR,
      uint32_t numFrames,
      const ParameterAutomationEvent* events = nullptr,
      size_t eventCount = 0) noexcept;

  /** Conservative VST3 tail sample length estimate for DAW tail rendering. */
  uint32_t getTailSamples() const noexcept;

  /** Lock-free read of the latest audio-thread telemetry snapshot for GUI/controller display. */
  HydraTelemetrySnapshot readTelemetry() const noexcept;

 private:
  void applyAllParamsToDsp() noexcept;
  void processChunkNoEvents(
      const float* inL,
      const float* inR,
      float* outL,
      float* outR,
      uint32_t frames) noexcept;
  void publishTelemetryLockedFree() noexcept;

  hydra_dsp_handle* handle_ = nullptr;
  double sampleRate_ = 48000.0;
  uint32_t scratchCapacity_ = 0u;

  std::vector<float> dryL_;
  std::vector<float> dryR_;
  std::vector<float> wetL_;
  std::vector<float> wetR_;

  // Authoritative cached state (canonical VST3 defaults with delayActive = 1.0)
  HydraPluginState state_;

  // Clickless 10 ms bypass crossfade state (1.0 = wet active, 0.0 = dry bypassed)
  float bypassWetGain_ = 1.0f;
  float bypassRampStep_ = 0.0020833333f;
  bool hasProcessedAudio_ = false;

  // Host transport tracking to detect discontinuities without spamming locate()
  bool lastHostPlaying_ = false;
  double lastHostBeatPos_ = -1.0;

  // Authoritative host tempo synchronization state (M3.1 P0)
  bool hasLastAppliedHostBpm_ = false;
  double lastAppliedHostBpm_ = 120.0;
  bool lastHostTempoValid_ = false;
  bool hasObservedHostBpm_ = false;
  double lastObservedHostBpm_ = 120.0;
  bool manualBpmOverride_ = false;

  // Lock-free atomic telemetry fields written at block end, read on UI/controller thread
  std::atomic<double> telemBpm_{120.0};
  std::atomic<double> telemBeatPhase_{0.0};
  std::atomic<bool> telemPlaying_{false};
  std::atomic<int32_t> telemTapStatus_{0};
  std::atomic<bool> telemReverseClamped_{false};
  std::atomic<double> telemReverseReqMs_{0.0};
  std::atomic<double> telemReverseEffMs_{0.0};
};

} // namespace hydra::vst3

#endif /* HYDRA_VST3_DSP_ADAPTER_H */
