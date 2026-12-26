/**
 * HYDRA Magnetic Tape Echo — Real-Time Safe Canonical DSP Adapter Implementation
 */

#include "HydraDspAdapter.h"

#include <algorithm>
#include <cmath>
#include <cstring>

namespace hydra::vst3 {
namespace {

constexpr double kBypassRampMs = 10.0; // Matches host/web/hydra-processor.js

} // namespace

HydraDspAdapter::HydraDspAdapter() : state_(HydraPluginState::makeDefaults()) {}

HydraDspAdapter::~HydraDspAdapter() {
  release();
}

bool HydraDspAdapter::prepare(double sampleRate, uint32_t maxBlockSize) {
  if (!std::isfinite(sampleRate) || sampleRate < 8000.0 || sampleRate > 384000.0) {
    return false;
  }

  const uint32_t safeBlock = std::max<uint32_t>(maxBlockSize, 256u);
  const bool needRecreate = (!handle_) || (std::fabs(sampleRate - sampleRate_) > 1e-3);

  sampleRate_ = sampleRate;
  const double rampSamples = std::max(1.0, std::round(sampleRate_ * (kBypassRampMs * 0.001)));
  bypassRampStep_ = static_cast<float>(1.0 / rampSamples);
  bypassWetGain_ = state_.bypass ? 0.0f : 1.0f;

  if (scratchCapacity_ < safeBlock) {
    dryL_.assign(safeBlock, 0.0f);
    dryR_.assign(safeBlock, 0.0f);
    wetL_.assign(safeBlock, 0.0f);
    wetR_.assign(safeBlock, 0.0f);
    scratchCapacity_ = safeBlock;
  }

  if (needRecreate) {
    if (handle_) {
      hydra_dsp_destroy(handle_);
      handle_ = nullptr;
    }
    hydra_dsp_handle* created = nullptr;
    const int rc = hydra_dsp_create_v1_4(
        static_cast<float>(sampleRate_),
        kHydraMaxDelayBufferMs,
        kHydraReverseHistoryMs,
        &created);
    if (rc != 0 || !created) {
      return false;
    }
    handle_ = created;
  }

  if (hydra_dsp_prepare(handle_, safeBlock, HYDRA_DSP_CHANNELS_STEREO) != 0) {
    return false;
  }

  lastHostPlaying_ = false;
  lastHostBeatPos_ = -1.0;
  hasLastAppliedHostBpm_ = false;
  lastHostTempoValid_ = false;
  hasObservedHostBpm_ = false;
  manualBpmOverride_ = false;
  hasProcessedAudio_ = false;
  applyAllParamsToDsp();
  publishTelemetryLockedFree();
  return true;
}

void HydraDspAdapter::release() {
  if (handle_) {
    hydra_dsp_destroy(handle_);
    handle_ = nullptr;
  }
}

void HydraDspAdapter::applyAllParamsToDsp() noexcept {
  if (!handle_) return;
  for (uint32_t id = 0; id < kCanonicalDspParamCount; ++id) {
    if (id == HYDRA_DSP_PARAM_RESET) continue; // NEVER trigger reset on sync
    const float v = static_cast<float>(state_.dspParams[id]);
    hydra_dsp_set_parameter(handle_, static_cast<hydra_dsp_param_id>(id), v);
  }
  hydra_dsp_transport_set_bpm(
      handle_, static_cast<float>(state_.dspParams[HYDRA_DSP_PARAM_BPM]));
  const uint32_t src = (state_.tempoSource == 1) ? 1u : 0u;
  hydra_dsp_set_tempo_source(handle_, src);
  hydra_dsp_commit(handle_);
}

void HydraDspAdapter::applyPluginState(const HydraPluginState& state) {
  state_ = state;
  state_.dspParams[HYDRA_DSP_PARAM_RESET] = 0.0;
  bypassWetGain_ = state_.bypass ? 0.0f : 1.0f;
  hasLastAppliedHostBpm_ = false;
  lastHostTempoValid_ = false;
  hasObservedHostBpm_ = false;
  manualBpmOverride_ = false;
  if (handle_ && !hasProcessedAudio_) {
    // Non-RT path before first audio block (e.g., DAW setState after setupProcessing):
    // recreate the canonical DSP instance cleanly so RNG seeds, delay smoothing,
    // and filter priming are bit-identical to a freshly created C DSP handle.
    hydra_dsp_destroy(handle_);
    handle_ = nullptr;
    hydra_dsp_handle* fresh = nullptr;
    if (hydra_dsp_create_v1_4(
            static_cast<float>(sampleRate_),
            kHydraMaxDelayBufferMs,
            kHydraReverseHistoryMs,
            &fresh) == 0 &&
        fresh) {
      handle_ = fresh;
      hydra_dsp_prepare(handle_, std::max<uint32_t>(scratchCapacity_, 256u), HYDRA_DSP_CHANNELS_STEREO);
    }
  }
  applyAllParamsToDsp();
  publishTelemetryLockedFree();
}

HydraPluginState HydraDspAdapter::capturePluginState() const {
  HydraPluginState copy = state_;
  copy.dspParams[HYDRA_DSP_PARAM_RESET] = 0.0;
  return copy;
}

bool HydraDspAdapter::setParameterNormalized(uint32_t paramId, double normalizedValue) noexcept {
  const auto* spec = findParamSpec(paramId);
  if (!spec) return false;
  return setParameterPlain(paramId, normalizedToPlain(*spec, normalizedValue));
}

bool HydraDspAdapter::setParameterPlain(uint32_t paramId, double plainValue) noexcept {
  const auto* spec = findParamSpec(paramId);
  if (!spec) return false;

  const double sanitized = sanitizePlainValue(*spec, plainValue);
  if (paramId == HYDRA_DSP_PARAM_RESET) {
    // Momentary action only when explicitly triggered via triggerResetBuffer()
    return true;
  }
  if (paramId == kParamIdBypass) {
    state_.bypass = (sanitized >= 0.5);
    return true;
  }
  if (paramId == kParamIdTempoSource) {
    const int32_t nextSource = static_cast<int32_t>(std::lround(sanitized));
    const bool returningToHost = (nextSource == 0 && state_.tempoSource != 0);
    state_.tempoSource = nextSource;
    if (nextSource == 1) {
      hasLastAppliedHostBpm_ = false;
    } else if (returningToHost) {
      hasLastAppliedHostBpm_ = false;
      manualBpmOverride_ = false;
    }
    if (handle_) {
      const uint32_t src = (state_.tempoSource == 1) ? 1u : 0u;
      hydra_dsp_set_tempo_source(handle_, src);
    }
    return true;
  }
  if (paramId < kCanonicalDspParamCount) {
    state_.dspParams[paramId] = sanitized;
    if (paramId == HYDRA_DSP_PARAM_BPM) {
      if (state_.tempoSource == 0) {
        manualBpmOverride_ = true;
        hasLastAppliedHostBpm_ = false;
      }
    }
    if (handle_) {
      hydra_dsp_set_parameter(
          handle_,
          static_cast<hydra_dsp_param_id>(paramId),
          static_cast<float>(sanitized));
      if (paramId == HYDRA_DSP_PARAM_BPM) {
        hydra_dsp_transport_set_bpm(handle_, static_cast<float>(sanitized));
      }
    }
    return true;
  }
  return false;
}

double HydraDspAdapter::getParameterPlain(uint32_t paramId) const noexcept {
  if (paramId == kParamIdBypass) return state_.bypass ? 1.0 : 0.0;
  if (paramId == kParamIdTempoSource) return static_cast<double>(state_.tempoSource);
  if (paramId < kCanonicalDspParamCount) return state_.dspParams[paramId];
  return 0.0;
}

void HydraDspAdapter::triggerResetBuffer() noexcept {
  if (!handle_) return;
  // TapeCore::reset() clears delay/reverb buffers AND resets manualBpm=120 / tempoSource=Internal.
  // Immediately re-apply the cached parameter snapshot so user knobs and BPM remain intact.
  hasLastAppliedHostBpm_ = false;
  hydra_dsp_reset(handle_);
  applyAllParamsToDsp();
  publishTelemetryLockedFree();
}

void HydraDspAdapter::triggerTapTempo() noexcept {
  if (!handle_) return;
  hydra_dsp_transport_state tr{};
  uint64_t ts = UINT64_MAX;
  if (hydra_dsp_transport_get_state(handle_, &tr) == 0 && tr.absolute_sample_position > 0u) {
    ts = tr.absolute_sample_position;
  }
  hydra_dsp_tap_tempo_event(handle_, ts);
  hydra_dsp_tap_tempo_state tap{};
  if (hydra_dsp_tap_tempo_get_state(handle_, &tap) == 0 && tap.applied_bpm >= 30.0f &&
      tap.applied_bpm <= 300.0f) {
    if (state_.tempoSource == 0) {
      state_.dspParams[HYDRA_DSP_PARAM_BPM] = static_cast<double>(tap.applied_bpm);
      manualBpmOverride_ = true;
      hasLastAppliedHostBpm_ = false;
    }
  }
  publishTelemetryLockedFree();
}

void HydraDspAdapter::syncHostTransport(const HostTransportState& transport) noexcept {
  if (!handle_) return;
  if (!transport.valid) {
    lastHostTempoValid_ = false;
    hasLastAppliedHostBpm_ = false;
    return;
  }

  if (transport.timeSigValid && transport.timeSigNumerator > 0u &&
      transport.timeSigDenominator > 0u) {
    hydra_dsp_transport_set_time_signature(
        handle_, transport.timeSigNumerator, transport.timeSigDenominator);
  }

  const bool hostTempoNowValid =
      transport.tempoValid && std::isfinite(transport.tempoBpm) && transport.tempoBpm > 0.0;
  if (!hostTempoNowValid) {
    lastHostTempoValid_ = false;
    hasLastAppliedHostBpm_ = false;
  } else {
    const double clampedBpm = std::clamp(transport.tempoBpm, 30.0, 300.0);
    const bool hostTempoBecameValid = !lastHostTempoValid_;
    const bool hostBpmChanged =
        !hasObservedHostBpm_ || (std::fabs(clampedBpm - lastObservedHostBpm_) >= 1e-4);

    lastHostTempoValid_ = true;
    lastObservedHostBpm_ = clampedBpm;
    hasObservedHostBpm_ = true;

    // Only adopt host DAW tempo when Tempo Source is Host/Manual (0)
    if (state_.tempoSource == 0) {
      if (hostTempoBecameValid || hostBpmChanged) {
        manualBpmOverride_ = false;
      }
      const bool needsApply =
          !manualBpmOverride_ &&
          (!hasLastAppliedHostBpm_ ||
           std::fabs(clampedBpm - lastAppliedHostBpm_) >= 1e-4 ||
           std::fabs(state_.dspParams[HYDRA_DSP_PARAM_BPM] - clampedBpm) >= 1e-4);
      if (needsApply) {
        lastAppliedHostBpm_ = clampedBpm;
        hasLastAppliedHostBpm_ = true;
        state_.dspParams[HYDRA_DSP_PARAM_BPM] = clampedBpm;
        hydra_dsp_set_parameter(handle_, HYDRA_DSP_PARAM_BPM, static_cast<float>(clampedBpm));
        hydra_dsp_transport_set_bpm(handle_, static_cast<float>(clampedBpm));
      }
    } else {
      hasLastAppliedHostBpm_ = false;
    }
  }

  if (transport.playing != lastHostPlaying_) {
    if (transport.playing) {
      hydra_dsp_transport_play(handle_);
    } else {
      hydra_dsp_transport_pause(handle_);
    }
    lastHostPlaying_ = transport.playing;
  }

  // Locate transport position on start or non-contiguous DAW jump (> 0.25 beats drift)
  if (transport.projectTimeMusicValid && std::isfinite(transport.projectTimeMusic) &&
      transport.projectTimeMusic >= 0.0) {
    const bool needLocate =
        (lastHostBeatPos_ < 0.0) ||
        (!transport.playing && std::fabs(transport.projectTimeMusic - lastHostBeatPos_) > 1e-3) ||
        (transport.playing && std::fabs(transport.projectTimeMusic - lastHostBeatPos_) > 0.25);
    if (needLocate) {
      hydra_dsp_transport_state tr{};
      uint64_t samplePos = 0u;
      if (hydra_dsp_transport_get_state(handle_, &tr) == 0) {
        samplePos = tr.transport_sample_position;
      }
      hydra_dsp_transport_locate(handle_, transport.projectTimeMusic, samplePos);
    }
    lastHostBeatPos_ = transport.projectTimeMusic;
  }
}

void HydraDspAdapter::processChunkNoEvents(
    const float* inL,
    const float* inR,
    float* outL,
    float* outR,
    uint32_t frames) noexcept {
  if (frames == 0u) return;

  const float targetWet = state_.bypass ? 0.0f : 1.0f;

  // Fast path: fully bypassed and crossfade settled -> exact bit-transparent dry pass-through
  if (state_.bypass && bypassWetGain_ <= 0.0f) {
    if (outL != inL) std::memcpy(outL, inL, sizeof(float) * frames);
    if (outR != inR) std::memcpy(outR, inR, sizeof(float) * frames);
    return;
  }

  // Fast path: fully active and crossfade settled -> direct canonical DSP output
  if (!state_.bypass && bypassWetGain_ >= 1.0f) {
    hydra_dsp_process(handle_, inL, inR, outL, outR, frames);
    return;
  }

  // Crossfading path (10 ms clickless transition): preserve dry even when in-place (in == out)
  uint32_t offset = 0u;
  while (offset < frames) {
    const uint32_t n = std::min<uint32_t>(frames - offset, scratchCapacity_);
    std::memcpy(dryL_.data(), inL + offset, sizeof(float) * n);
    std::memcpy(dryR_.data(), inR + offset, sizeof(float) * n);

    hydra_dsp_process(handle_, dryL_.data(), dryR_.data(), wetL_.data(), wetR_.data(), n);

    for (uint32_t i = 0u; i < n; ++i) {
      if (bypassWetGain_ < targetWet) {
        bypassWetGain_ = std::min(targetWet, bypassWetGain_ + bypassRampStep_);
      } else if (bypassWetGain_ > targetWet) {
        bypassWetGain_ = std::max(targetWet, bypassWetGain_ - bypassRampStep_);
      }
      const float w = bypassWetGain_;
      const float d = 1.0f - w;
      outL[offset + i] = dryL_[i] * d + wetL_[i] * w;
      outR[offset + i] = dryR_[i] * d + wetR_[i] * w;
    }
    offset += n;
  }
}

void HydraDspAdapter::processBlock(
    const float* inL,
    const float* inR,
    float* outL,
    float* outR,
    uint32_t numFrames,
    const ParameterAutomationEvent* events,
    size_t eventCount) noexcept {
  if (numFrames == 0u) {
    // Still apply parameter-only flush events when numFrames == 0 (VST3 flush mode)
    if (events && eventCount > 0u) {
      for (size_t i = 0; i < eventCount; ++i) {
        setParameterNormalized(events[i].paramId, events[i].normalizedValue);
      }
    }
    if (handle_) hydra_dsp_commit(handle_);
    return;
  }
  if (!outL || !outR) return;
  if (!inL || !inR) {
    std::memset(outL, 0, sizeof(float) * numFrames);
    std::memset(outR, 0, sizeof(float) * numFrames);
    return;
  }
  if (!handle_ || scratchCapacity_ == 0u) {
    if (outL != inL) std::memcpy(outL, inL, sizeof(float) * numFrames);
    if (outR != inR) std::memcpy(outR, inR, sizeof(float) * numFrames);
    return;
  }
  hasProcessedAudio_ = true;

  // No automation events -> single contiguous processing pass
  if (!events || eventCount == 0u) {
    processChunkNoEvents(inL, inR, outL, outR, numFrames);
    if (lastHostPlaying_ && lastHostBeatPos_ >= 0.0 && sampleRate_ > 0.0) {
      const double hostBpm = lastHostTempoValid_
                                 ? lastObservedHostBpm_
                                 : std::clamp(state_.dspParams[HYDRA_DSP_PARAM_BPM], 30.0, 300.0);
      lastHostBeatPos_ += (static_cast<double>(numFrames) / sampleRate_) * (hostBpm / 60.0);
    }
    publishTelemetryLockedFree();
    return;
  }

  // Copy & sort bounded event list on stack (zero heap allocation)
  const size_t clampedCount = std::min(eventCount, kMaxSubBlockEvents);
  ParameterAutomationEvent sorted[kMaxSubBlockEvents];
  for (size_t i = 0; i < clampedCount; ++i) {
    sorted[i] = events[i];
    if (sorted[i].sampleOffset > numFrames) {
      sorted[i].sampleOffset = numFrames;
    }
  }
  // Insertion sort (RT-safe, O(N) on already-sorted host queues, zero alloc)
  for (size_t i = 1; i < clampedCount; ++i) {
    const ParameterAutomationEvent key = sorted[i];
    size_t j = i;
    while (j > 0 && sorted[j - 1].sampleOffset > key.sampleOffset) {
      sorted[j] = sorted[j - 1];
      --j;
    }
    sorted[j] = key;
  }

  uint32_t cursor = 0u;
  size_t evIdx = 0u;
  while (cursor < numFrames) {
    // Apply all events scheduled at or before `cursor`
    while (evIdx < clampedCount && sorted[evIdx].sampleOffset <= cursor) {
      setParameterNormalized(sorted[evIdx].paramId, sorted[evIdx].normalizedValue);
      ++evIdx;
    }

    const uint32_t nextEventOffset =
        (evIdx < clampedCount) ? sorted[evIdx].sampleOffset : numFrames;
    const uint32_t chunkFrames =
        std::min<uint32_t>(nextEventOffset - cursor, numFrames - cursor);

    if (chunkFrames > 0u) {
      processChunkNoEvents(
          inL + cursor,
          inR + cursor,
          outL + cursor,
          outR + cursor,
          chunkFrames);
      cursor += chunkFrames;
    }
  }

  // Apply any trailing events at sampleOffset == numFrames
  while (evIdx < clampedCount) {
    setParameterNormalized(sorted[evIdx].paramId, sorted[evIdx].normalizedValue);
    ++evIdx;
  }

  if (lastHostPlaying_ && lastHostBeatPos_ >= 0.0 && sampleRate_ > 0.0) {
    const double hostBpm = lastHostTempoValid_
                               ? lastObservedHostBpm_
                               : std::clamp(state_.dspParams[HYDRA_DSP_PARAM_BPM], 30.0, 300.0);
    lastHostBeatPos_ += (static_cast<double>(numFrames) / sampleRate_) * (hostBpm / 60.0);
  }
  publishTelemetryLockedFree();
}

uint32_t HydraDspAdapter::getTailSamples() const noexcept {
  if (state_.bypass) return 0u;
  const bool delayOn = state_.dspParams[HYDRA_DSP_PARAM_DELAY_ACTIVE] >= 0.5;
  const bool springOn = state_.dspParams[HYDRA_DSP_PARAM_SPRING] >= 0.5;
  const bool freezeOn = state_.dspParams[HYDRA_DSP_PARAM_FREEZE] >= 0.5;
  if (!delayOn && !springOn) return 0u;
  if (delayOn && freezeOn) return kInfiniteTailSamples;

  double tailSec = 0.0;
  if (delayOn) {
    const double delaySec = std::clamp(state_.dspParams[HYDRA_DSP_PARAM_DELAY_MS], 10.0, 2000.0) * 0.001;
    const double fb = std::clamp(state_.dspParams[HYDRA_DSP_PARAM_FEEDBACK] * 0.01, 0.0, 0.88);
    // Estimate repeats to reach -60 dB (gain^N = 0.001 => N = -6.907755 / ln(fb))
    double repeats = 1.5;
    if (fb > 0.01) {
      repeats = std::clamp(-6.907755 / std::log(fb), 1.5, 40.0);
    }
    tailSec = std::max(tailSec, delaySec * repeats);
  }
  if (springOn) {
    const double springSec = 0.5 + 3.5 * (state_.dspParams[HYDRA_DSP_PARAM_SPRING_DECAY] * 0.01);
    tailSec += springSec;
  }
  tailSec = std::clamp(tailSec, 0.0, 30.0);
  return static_cast<uint32_t>(std::lround(tailSec * sampleRate_));
}

void HydraDspAdapter::publishTelemetryLockedFree() noexcept {
  if (!handle_) return;
  hydra_dsp_transport_state tr{};
  if (hydra_dsp_transport_get_state(handle_, &tr) == 0) {
    telemBpm_.store(static_cast<double>(tr.bpm), std::memory_order_relaxed);
    telemBeatPhase_.store(static_cast<double>(tr.beat_phase), std::memory_order_relaxed);
    telemPlaying_.store(tr.playing != 0, std::memory_order_relaxed);
  }
  hydra_dsp_tap_tempo_state tap{};
  if (hydra_dsp_tap_tempo_get_state(handle_, &tap) == 0) {
    telemTapStatus_.store(static_cast<int32_t>(tap.status), std::memory_order_relaxed);
  }
  float reqMs = 0.0f;
  float effMs = 0.0f;
  int clamped = 0;
  if (hydra_dsp_get_reverse_diagnostics(handle_, &reqMs, &effMs, &clamped, nullptr) == 0) {
    telemReverseClamped_.store(clamped != 0, std::memory_order_relaxed);
    telemReverseReqMs_.store(static_cast<double>(reqMs), std::memory_order_relaxed);
    telemReverseEffMs_.store(static_cast<double>(effMs), std::memory_order_relaxed);
  }
}

HydraTelemetrySnapshot HydraDspAdapter::readTelemetry() const noexcept {
  HydraTelemetrySnapshot snap{};
  snap.effectiveBpm = telemBpm_.load(std::memory_order_relaxed);
  snap.beatPhase = telemBeatPhase_.load(std::memory_order_relaxed);
  snap.playing = telemPlaying_.load(std::memory_order_relaxed);
  snap.tapStatus = telemTapStatus_.load(std::memory_order_relaxed);
  snap.reverseClamped = telemReverseClamped_.load(std::memory_order_relaxed);
  snap.reverseRequestedMs = telemReverseReqMs_.load(std::memory_order_relaxed);
  snap.reverseEffectiveMs = telemReverseEffMs_.load(std::memory_order_relaxed);
  return snap;
}

} // namespace hydra::vst3
