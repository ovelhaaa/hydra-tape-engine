/**
 * HYDRA Magnetic Tape Echo — VST3 AudioEffect Processor Implementation
 */

#include "HydraProcessor.h"
#include "HydraParameterMapping.h"
#include "HydraStateCodec.h"

#include "base/source/fstreamer.h"
#include "pluginterfaces/base/ibstream.h"
#include "pluginterfaces/vst/ivstparameterchanges.h"
#include "pluginterfaces/vst/ivstprocesscontext.h"

#include <algorithm>
#include <cstring>
#include <vector>

namespace hydra::vst3 {
namespace {

const Steinberg::FUID kHydraControllerFuid(
    kHydraControllerUID_0,
    kHydraControllerUID_1,
    kHydraControllerUID_2,
    kHydraControllerUID_3);

bool readEntireStream(Steinberg::IBStream* stream, std::vector<uint8_t>& outBytes) {
  outBytes.clear();
  if (!stream) return false;

  constexpr size_t kHardLimit = kStateHeaderBytes + kMaxStatePayloadBytes + 1024u;
  uint8_t chunk[4096];
  for (;;) {
    Steinberg::int32 numRead = 0;
    const Steinberg::tresult rc = stream->read(chunk, static_cast<Steinberg::int32>(sizeof(chunk)), &numRead);
    if (rc != Steinberg::kResultOk && rc != Steinberg::kResultFalse) {
      return false;
    }
    if (numRead <= 0) {
      break;
    }
    if (outBytes.size() + static_cast<size_t>(numRead) > kHardLimit) {
      return false;
    }
    outBytes.insert(outBytes.end(), chunk, chunk + numRead);
  }
  return true;
}

} // namespace

HydraProcessor::HydraProcessor() {
  setControllerClass(kHydraControllerFuid);
}

HydraProcessor::~HydraProcessor() {
  adapter_.release();
}

Steinberg::tresult PLUGIN_API HydraProcessor::initialize(Steinberg::FUnknown* context) {
  const Steinberg::tresult result = AudioEffect::initialize(context);
  if (result != Steinberg::kResultOk) {
    return result;
  }

  // Strictly stereo-in / stereo-out audio effect
  addAudioInput(STR16("Stereo In"), Steinberg::Vst::SpeakerArr::kStereo);
  addAudioOutput(STR16("Stereo Out"), Steinberg::Vst::SpeakerArr::kStereo);

  // Initialize adapter with canonical VST3 defaults (delayActive = 1.0)
  adapter_.applyPluginState(HydraPluginState::makeDefaults());
  return Steinberg::kResultOk;
}

Steinberg::tresult PLUGIN_API HydraProcessor::terminate() {
  adapter_.release();
  return AudioEffect::terminate();
}

Steinberg::tresult PLUGIN_API HydraProcessor::setBusArrangements(
    Steinberg::Vst::SpeakerArrangement* inputs,
    Steinberg::int32 numIns,
    Steinberg::Vst::SpeakerArrangement* outputs,
    Steinberg::int32 numOuts) {
  if (numIns == 1 && numOuts == 1 && inputs && outputs &&
      inputs[0] == Steinberg::Vst::SpeakerArr::kStereo &&
      outputs[0] == Steinberg::Vst::SpeakerArr::kStereo) {
    return AudioEffect::setBusArrangements(inputs, numIns, outputs, numOuts);
  }
  return Steinberg::kResultFalse;
}

Steinberg::tresult PLUGIN_API HydraProcessor::canProcessSampleSize(
    Steinberg::int32 symbolicSampleSize) {
  return (symbolicSampleSize == Steinberg::Vst::kSample32) ? Steinberg::kResultTrue
                                                           : Steinberg::kResultFalse;
}

Steinberg::tresult PLUGIN_API HydraProcessor::setupProcessing(
    Steinberg::Vst::ProcessSetup& newSetup) {
  if (newSetup.symbolicSampleSize != Steinberg::Vst::kSample32) {
    return Steinberg::kResultFalse;
  }
  const uint32_t maxBlock =
      (newSetup.maxSamplesPerBlock > 0) ? static_cast<uint32_t>(newSetup.maxSamplesPerBlock) : 512u;
  if (!adapter_.prepare(newSetup.sampleRate, maxBlock)) {
    return Steinberg::kResultFalse;
  }
  return AudioEffect::setupProcessing(newSetup);
}

Steinberg::tresult PLUGIN_API HydraProcessor::setActive(Steinberg::TBool state) {
  const bool wantActive = (state != 0);
  if (wantActive && !adapter_.isPrepared()) {
    const double sr = (processSetup.sampleRate > 0.0) ? processSetup.sampleRate : 48000.0;
    const uint32_t maxBlock =
        (processSetup.maxSamplesPerBlock > 0)
            ? static_cast<uint32_t>(processSetup.maxSamplesPerBlock)
            : 512u;
    if (!adapter_.prepare(sr, maxBlock)) {
      return Steinberg::kResultFalse;
    }
  }
  isActive_ = wantActive;
  return AudioEffect::setActive(state);
}

Steinberg::uint32 PLUGIN_API HydraProcessor::getTailSamples() {
  const uint32_t tail = adapter_.getTailSamples();
  if (tail == kInfiniteTailSamples) {
    return Steinberg::Vst::kInfiniteTail;
  }
  return tail;
}

Steinberg::tresult PLUGIN_API HydraProcessor::process(Steinberg::Vst::ProcessData& data) {
  // 1. Collect parameter automation events onto the stack (zero heap allocation, RT-safe)
  ParameterAutomationEvent events[kMaxSubBlockEvents];
  size_t eventCount = 0u;

  if (data.inputParameterChanges) {
    const Steinberg::int32 numParamsChanged = data.inputParameterChanges->getParameterCount();
    for (Steinberg::int32 i = 0; i < numParamsChanged; ++i) {
      Steinberg::Vst::IParamValueQueue* queue = data.inputParameterChanges->getParameterData(i);
      if (!queue) continue;
      const uint32_t paramId = static_cast<uint32_t>(queue->getParameterId());
      if (paramId == HYDRA_DSP_PARAM_RESET) continue; // Momentary reset never driven by automation
      const Steinberg::int32 numPoints = queue->getPointCount();
      for (Steinberg::int32 p = 0; p < numPoints; ++p) {
        Steinberg::int32 sampleOffset = 0;
        Steinberg::Vst::ParamValue value = 0.0;
        if (queue->getPoint(p, sampleOffset, value) == Steinberg::kResultTrue) {
          const uint32_t safeOffset =
              (sampleOffset > 0) ? static_cast<uint32_t>(sampleOffset) : 0u;
          if (eventCount < kMaxSubBlockEvents) {
            events[eventCount++] = ParameterAutomationEvent{safeOffset, paramId, value};
          } else {
            // Bounded overflow fallback: apply latest point immediately without allocating
            adapter_.setParameterNormalized(paramId, value);
          }
        }
      }
    }
  }

  // 2. Consume lock-free momentary messages triggered from the UI/controller
  if (pendingReset_.exchange(false, std::memory_order_acq_rel)) {
    adapter_.triggerResetBuffer();
  }
  if (pendingTapTempo_.exchange(false, std::memory_order_acq_rel)) {
    adapter_.triggerTapTempo();
  }

  // 3. Synchronize host transport context when provided
  if (data.processContext) {
    const auto& ctx = *data.processContext;
    HostTransportState tr{};
    tr.valid = true;
    tr.playing = (ctx.state & Steinberg::Vst::ProcessContext::kPlaying) != 0;
    if ((ctx.state & Steinberg::Vst::ProcessContext::kTempoValid) != 0 && ctx.tempo > 0.0) {
      tr.tempoValid = true;
      tr.tempoBpm = ctx.tempo;
    }
    if ((ctx.state & Steinberg::Vst::ProcessContext::kProjectTimeMusicValid) != 0) {
      tr.projectTimeMusicValid = true;
      tr.projectTimeMusic = ctx.projectTimeMusic;
    }
    if ((ctx.state & Steinberg::Vst::ProcessContext::kTimeSigValid) != 0 &&
        ctx.timeSigNumerator > 0 && ctx.timeSigDenominator > 0) {
      tr.timeSigValid = true;
      tr.timeSigNumerator = static_cast<uint32_t>(ctx.timeSigNumerator);
      tr.timeSigDenominator = static_cast<uint32_t>(ctx.timeSigDenominator);
    }
    adapter_.syncHostTransport(tr);
  }

  // 4. Parameter-only flush call (numSamples == 0 or no audio buses)
  if (data.numSamples <= 0 || data.numInputs == 0 || data.numOutputs == 0 ||
      !data.inputs || !data.outputs) {
    adapter_.processBlock(nullptr, nullptr, nullptr, nullptr, 0u, events, eventCount);
    return Steinberg::kResultOk;
  }

  auto& inBus = data.inputs[0];
  auto& outBus = data.outputs[0];
  if (inBus.numChannels < 2 || outBus.numChannels < 2 ||
      !inBus.channelBuffers32 || !outBus.channelBuffers32 ||
      !inBus.channelBuffers32[0] || !inBus.channelBuffers32[1] ||
      !outBus.channelBuffers32[0] || !outBus.channelBuffers32[1]) {
    adapter_.processBlock(nullptr, nullptr, nullptr, nullptr, 0u, events, eventCount);
    return Steinberg::kResultOk;
  }

  const uint32_t numFrames = static_cast<uint32_t>(data.numSamples);
  const float* inL = inBus.channelBuffers32[0];
  const float* inR = inBus.channelBuffers32[1];
  float* outL = outBus.channelBuffers32[0];
  float* outR = outBus.channelBuffers32[1];

  adapter_.processBlock(inL, inR, outL, outR, numFrames, events, eventCount);

  // Preserve silence flags only when fully bypassed; active tape delay/hiss/spring produces tails
  const bool bypassed = adapter_.getParameterPlain(kParamIdBypass) >= 0.5;
  outBus.silenceFlags = bypassed ? inBus.silenceFlags : 0u;

  return Steinberg::kResultOk;
}

Steinberg::tresult PLUGIN_API HydraProcessor::getState(Steinberg::IBStream* state) {
  if (!state) return Steinberg::kResultFalse;

  const HydraPluginState snapshot = adapter_.capturePluginState();
  const std::vector<uint8_t> bytes = serializeStateBinary(snapshot);
  Steinberg::int32 written = 0;
  const Steinberg::tresult rc =
      state->write(const_cast<uint8_t*>(bytes.data()), static_cast<Steinberg::int32>(bytes.size()), &written);
  return (rc == Steinberg::kResultOk && static_cast<size_t>(written) == bytes.size())
             ? Steinberg::kResultOk
             : Steinberg::kResultFalse;
}

Steinberg::tresult PLUGIN_API HydraProcessor::setState(Steinberg::IBStream* state) {
  if (!state) return Steinberg::kResultFalse;

  std::vector<uint8_t> bytes;
  if (!readEntireStream(state, bytes)) {
    adapter_.applyPluginState(HydraPluginState::makeDefaults());
    return Steinberg::kResultFalse;
  }
  if (bytes.empty()) {
    adapter_.applyPluginState(HydraPluginState::makeDefaults());
    return Steinberg::kResultOk;
  }

  HydraPluginState decoded{};
  StateDecodeResult info{};
  if (!deserializeState(bytes.data(), bytes.size(), decoded, &info)) {
    adapter_.applyPluginState(HydraPluginState::makeDefaults());
    return Steinberg::kResultFalse;
  }

  adapter_.applyPluginState(decoded);
  return Steinberg::kResultOk;
}

Steinberg::tresult PLUGIN_API HydraProcessor::notify(Steinberg::Vst::IMessage* message) {
  if (!message) return Steinberg::kInvalidArgument;

  if (FIDStringsEqual(message->getMessageID(), kMsgResetBuffer)) {
    pendingReset_.store(true, std::memory_order_release);
    return Steinberg::kResultOk;
  }
  if (FIDStringsEqual(message->getMessageID(), kMsgTapTempo)) {
    pendingTapTempo_.store(true, std::memory_order_release);
    return Steinberg::kResultOk;
  }
  if (FIDStringsEqual(message->getMessageID(), kMsgTelemetryRequest)) {
    const HydraTelemetrySnapshot snap = adapter_.readTelemetry();
    if (Steinberg::IPtr<Steinberg::Vst::IMessage> reply = owned(allocateMessage())) {
      reply->setMessageID(kMsgTelemetryReply);
      if (auto* attrs = reply->getAttributes()) {
        attrs->setFloat("bpm", snap.effectiveBpm);
        attrs->setFloat("beatPhase", snap.beatPhase);
        attrs->setInt("playing", snap.playing ? 1 : 0);
        attrs->setInt("tapStatus", snap.tapStatus);
        attrs->setInt("revClamped", snap.reverseClamped ? 1 : 0);
        attrs->setFloat("revReqMs", snap.reverseRequestedMs);
        attrs->setFloat("revEffMs", snap.reverseEffectiveMs);
      }
      sendMessage(reply);
    }
    return Steinberg::kResultOk;
  }

  return AudioEffect::notify(message);
}

} // namespace hydra::vst3
