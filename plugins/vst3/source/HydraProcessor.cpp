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
  restoreState(HydraPluginState::makeDefaults());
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
  if (!wantActive && applied_ != requested_) {
    adapter_.applyPluginState(saved_);
    applied_ = requested_;
  }
  tail_.store(adapter_.getTailSamples());
  isActive_ = wantActive;
  return AudioEffect::setActive(state);
}

Steinberg::uint32 PLUGIN_API HydraProcessor::getTailSamples() {
  const uint32_t tail = tail_.load();
  if (tail == kInfiniteTailSamples) {
    return Steinberg::Vst::kInfiniteTail;
  }
  return tail;
}

Steinberg::tresult PLUGIN_API HydraProcessor::process(Steinberg::Vst::ProcessData& data) {
  Values pending;
  if (restore_.read(pending) && pending.generation > applied_) {
    for (uint32_t id = 0; id < kCanonicalDspParamCount; ++id)
      adapter_.setParameterPlain(id, pending.params[id]);
    adapter_.setParameterPlain(kParamIdBypass, pending.bypass);
    adapter_.setParameterPlain(kParamIdTempoSource, pending.source);
    applied_ = pending.generation;
  }
  // Merge sorted VST3 queues one timestamp at a time. Memory is bounded by
  // the parameter catalog, independent of the number of points in a block.
  struct Cursor {
    Steinberg::Vst::IParamValueQueue* queue{};
    Steinberg::int32 index{}, count{}, offset{};
    uint32_t id{};
    double value{};
    void advance(Steinberg::int32 limit) {
      while (index < count) {
        if (queue->getPoint(index++, offset, value) == Steinberg::kResultTrue) {
          offset = std::clamp<Steinberg::int32>(offset, 0, limit);
          return;
        }
      }
      queue = nullptr;
    }
  };
  Cursor cursors[kCanonicalDspParamCount + 2]{};
  size_t count = 0;
  const auto frames = std::max<Steinberg::int32>(0, data.numSamples);
  if (auto* changes = data.inputParameterChanges) {
    const auto total = changes->getParameterCount();
    for (Steinberg::int32 i = 0; i < total && count < std::size(cursors); ++i) {
      auto* q = changes->getParameterData(i);
      if (!q) continue;
      const auto id = q->getParameterId();
      if (id == HYDRA_DSP_PARAM_RESET || !findParamSpec(id)) continue;
      Cursor& c = cursors[count++];
      c.queue = q;
      c.id = id;
      c.count = q->getPointCount();
      c.advance(frames);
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
  auto stereo = [](const Steinberg::Vst::AudioBusBuffers* bus) {
    return bus && bus->numChannels >= 2 && bus->channelBuffers32 &&
           bus->channelBuffers32[0] && bus->channelBuffers32[1];
  };
  const bool audio = frames && data.numInputs > 0 && data.numOutputs > 0 &&
                     stereo(data.inputs) && stereo(data.outputs);
  Steinberg::int32 pos = 0;
  for (;;) {
    auto next = frames;
    for (size_t i = 0; i < count; ++i) {
      auto& c = cursors[i];
      while (c.queue && (!audio || c.offset <= pos)) {
        adapter_.setParameterNormalized(c.id, c.value);
        c.advance(frames);
      }
      if (c.queue) next = std::min(next, c.offset);
    }
    if (!audio || pos == frames) break;
    auto** in = data.inputs[0].channelBuffers32;
    auto** out = data.outputs[0].channelBuffers32;
    adapter_.processBlock(in[0] + pos, in[1] + pos, out[0] + pos, out[1] + pos,
                          static_cast<uint32_t>(next - pos), nullptr, 0);
    pos = next;
  }
  if (!audio) adapter_.processBlock(nullptr, nullptr, nullptr, nullptr, 0, nullptr, 0);
  publishSnapshot();
  if (audio) data.outputs[0].silenceFlags = 0; // Tails and bypass ramps may still be audible.
  return Steinberg::kResultOk;
}

void HydraProcessor::publishSnapshot() noexcept {
  Values v;
  for (uint32_t id = 0; id < kCanonicalDspParamCount; ++id)
    v.params[id] = adapter_.getParameterPlain(id);
  v.bypass = adapter_.getParameterPlain(kParamIdBypass) >= 0.5;
  v.source = static_cast<int32_t>(adapter_.getParameterPlain(kParamIdTempoSource));
  v.generation = applied_;
  snapshots_.publish(v);
  tail_.store(adapter_.getTailSamples(), std::memory_order_relaxed);
}

void HydraProcessor::restoreState(const HydraPluginState& state) {
  saved_ = state;
  presetTag_.store(-1);
  ++requested_;
  if (isActive_) {
    restore_.publish({state.dspParams, state.bypass, state.tempoSource, requested_});
  } else {
    adapter_.applyPluginState(state);
    applied_ = requested_;
    tail_.store(adapter_.getTailSamples());
  }
}

Steinberg::tresult PLUGIN_API HydraProcessor::getState(Steinberg::IBStream* state) {
  if (!state) return Steinberg::kResultFalse;

  Values v;
  if (snapshots_.read(v) && v.generation == requested_) {
    saved_.dspParams = v.params;
    saved_.bypass = v.bypass;
    saved_.tempoSource = v.source;
  }
  auto snapshot = saved_;
  const int32_t tag = presetTag_.load();
  if (tag >= 0) {
    snapshot.presetIndex = tag / 2;
    snapshot.presetIsUser = false;
    snapshot.presetModified = (tag & 1) != 0;
    snapshot.presetName = getFactoryPresets()[snapshot.presetIndex].name;
  }
  // Host automation can arrive after the controller last sent A/B metadata.
  // Preserve the inactive sound and use the actual audio values for the active one.
  if (snapshot.hasAbState) {
    auto& ab = snapshot.abState;
    (ab.activeSlot == 0 ? ab.slotAParams : ab.slotBParams) = snapshot.dspParams;
  }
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
    restoreState(HydraPluginState::makeDefaults());
    return Steinberg::kResultFalse;
  }
  if (bytes.empty()) {
    restoreState(HydraPluginState::makeDefaults());
    return Steinberg::kResultOk;
  }

  HydraPluginState decoded{};
  StateDecodeResult info{};
  if (!deserializeState(bytes.data(), bytes.size(), decoded, &info)) {
    restoreState(HydraPluginState::makeDefaults());
    return Steinberg::kResultFalse;
  }

  restoreState(decoded);
  return Steinberg::kResultOk;
}

Steinberg::tresult PLUGIN_API HydraProcessor::notify(Steinberg::Vst::IMessage* message) {
  if (!message) return Steinberg::kInvalidArgument;

  if (Steinberg::FIDStringsEqual(message->getMessageID(), kMsgPreset)) {
    Steinberg::int64 tag = -1;
    auto* attrs = message->getAttributes();
    if (!attrs || attrs->getInt("tag", tag) != Steinberg::kResultOk ||
        tag < 0 || tag / 2 >= static_cast<Steinberg::int64>(kFactoryPresetCount))
      return Steinberg::kInvalidArgument;
    presetTag_.store(static_cast<int32_t>(tag));
    return Steinberg::kResultOk;
  }
  if (Steinberg::FIDStringsEqual(message->getMessageID(), kMsgAbState)) {
    // Host-thread-only metadata persistence: never touches audio thread or DSP adapter.
    auto* attrs = message->getAttributes();
    const void* rawData = nullptr;
    Steinberg::uint32 rawSize = 0;
    if (!attrs || attrs->getBinary("state", rawData, rawSize) != Steinberg::kResultOk ||
        !rawData || rawSize == 0) {
      return Steinberg::kInvalidArgument;
    }
    HydraPluginState decoded{};
    if (!deserializeState(static_cast<const uint8_t*>(rawData), rawSize, decoded, nullptr)) {
      return Steinberg::kInvalidArgument;
    }
    saved_.presetIndex = decoded.presetIndex;
    saved_.presetIsUser = decoded.presetIsUser;
    saved_.presetModified = decoded.presetModified;
    saved_.presetName = decoded.presetName;
    saved_.hasAbState = decoded.hasAbState;
    saved_.abState = decoded.abState;
    presetTag_.store(-1);
    return Steinberg::kResultOk;
  }
  if (Steinberg::FIDStringsEqual(message->getMessageID(), kMsgResetBuffer)) {
    pendingReset_.store(true, std::memory_order_release);
    return Steinberg::kResultOk;
  }
  if (Steinberg::FIDStringsEqual(message->getMessageID(), kMsgTapTempo)) {
    pendingTapTempo_.store(true, std::memory_order_release);
    return Steinberg::kResultOk;
  }
  if (Steinberg::FIDStringsEqual(message->getMessageID(), kMsgTelemetryRequest)) {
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
