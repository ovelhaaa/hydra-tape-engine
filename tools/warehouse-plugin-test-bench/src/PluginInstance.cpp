#include "PluginInstance.h"

#include "pluginterfaces/base/ustring.h"
#include "pluginterfaces/vst/vstspeaker.h"
#include "public.sdk/source/common/memorystream.h"

#include <algorithm>
#include <chrono>
#include <cmath>
#include <cstring>
#include <unordered_map>

namespace warehouse::testbench {

namespace {

std::string string128ToUtf8(const Steinberg::Vst::String128 str128) {
  std::string out;
  for (int i = 0; i < 128 && str128[i] != 0; ++i) {
    const uint16_t ch = static_cast<uint16_t>(str128[i]);
    if (ch < 0x80) {
      out.push_back(static_cast<char>(ch));
    } else if (ch < 0x800) {
      out.push_back(static_cast<char>(0xC0 | (ch >> 6)));
      out.push_back(static_cast<char>(0x80 | (ch & 0x3F)));
    } else {
      out.push_back(static_cast<char>(0xE0 | (ch >> 12)));
      out.push_back(static_cast<char>(0x80 | ((ch >> 6) & 0x3F)));
      out.push_back(static_cast<char>(0x80 | (ch & 0x3F)));
    }
  }
  return out;
}

} // namespace

PluginInstance::~PluginInstance() {
  destroy();
}

bool PluginInstance::create(const PluginModuleLoader& loader, std::string& outError) {
  destroy();
  outError.clear();

  if (!loader.isLoaded() || !loader.metadata().processorUid.has_value()) {
    outError = "PluginModuleLoader is not loaded";
    return false;
  }

  hostApp_ = Steinberg::owned(new TestBenchHostApplication());
  handler_ = Steinberg::owned(new TestBenchComponentHandler());

  const auto& factory = loader.module()->getFactory();
  component_ = factory.createInstance<Steinberg::Vst::IComponent>(*loader.metadata().processorUid);
  if (!component_) {
    outError = "Factory failed to create IComponent instance";
    destroy();
    return false;
  }

  processor_ = Steinberg::FUnknownPtr<Steinberg::Vst::IAudioProcessor>(component_.get());
  if (!processor_) {
    outError = "IComponent does not expose IAudioProcessor";
    destroy();
    return false;
  }

  if (component_->initialize(hostApp_.get()) != Steinberg::kResultOk) {
    outError = "IComponent::initialize failed";
    destroy();
    return false;
  }

  // Acquire controller (single-component or separated)
  Steinberg::FUnknownPtr<Steinberg::Vst::IEditController> directController(component_.get());
  if (directController) {
    controller_ = directController;
    singleComponent_ = true;
  } else {
    Steinberg::TUID ctrlTuid{};
    if (component_->getControllerClassId(ctrlTuid) == Steinberg::kResultOk) {
      const auto ctrlUid = VST3::UID::fromTUID(ctrlTuid);
      controller_ = factory.createInstance<Steinberg::Vst::IEditController>(ctrlUid);
      if (!controller_) {
        outError = "Factory failed to create separated IEditController (" + ctrlUid.toString() + ")";
        destroy();
        return false;
      }
      if (controller_->initialize(hostApp_.get()) != Steinberg::kResultOk) {
        outError = "IEditController::initialize failed";
        destroy();
        return false;
      }
    }
  }

  if (controller_) {
    controller_->setComponentHandler(handler_.get());

    // Connect IConnectionPoint endpoints through ConnectionProxy
    Steinberg::FUnknownPtr<Steinberg::Vst::IConnectionPoint> compCP(component_.get());
    Steinberg::FUnknownPtr<Steinberg::Vst::IConnectionPoint> ctrlCP(controller_.get());
    if (compCP && ctrlCP && !singleComponent_) {
      compToCtrlProxy_ = Steinberg::owned(new Steinberg::Vst::ConnectionProxy(compCP.get()));
      ctrlToCompProxy_ = Steinberg::owned(new Steinberg::Vst::ConnectionProxy(ctrlCP.get()));
      compToCtrlProxy_->connect(ctrlCP.get());
      ctrlToCompProxy_->connect(compCP.get());
    }

    // Initial state synchronization (standard VST3 host initialization sequence)
    Steinberg::MemoryStream initStream;
    if (component_->getState(&initStream) == Steinberg::kResultOk) {
      initStream.seek(0, Steinberg::IBStream::kIBSeekSet, nullptr);
      controller_->setComponentState(&initStream);
    }
  }

  return true;
}

void PluginInstance::destroy() {
  if (processing_) {
    setProcessing(false);
  }
  if (active_) {
    setActive(false);
  }

  if (compToCtrlProxy_) {
    compToCtrlProxy_->disconnect();
    compToCtrlProxy_ = nullptr;
  }
  if (ctrlToCompProxy_) {
    ctrlToCompProxy_->disconnect();
    ctrlToCompProxy_ = nullptr;
  }

  if (controller_) {
    controller_->setComponentHandler(nullptr);
    if (!singleComponent_) {
      controller_->terminate();
    }
    controller_ = nullptr;
  }

  processor_ = nullptr;
  if (component_) {
    component_->terminate();
    component_ = nullptr;
  }

  handler_ = nullptr;
  hostApp_ = nullptr;
  singleComponent_ = false;
  active_ = false;
  processing_ = false;
  hostPendingEdits_.clear();
}

bool PluginInstance::prepare(
    double sampleRate,
    int32_t maxBlockSize,
    Steinberg::Vst::ProcessModes mode,
    std::string* outError) {
  if (!isCreated()) {
    if (outError) *outError = "PluginInstance not created";
    return false;
  }

  if (processing_) setProcessing(false);
  if (active_) setActive(false);

  // Negotiate stereo bus arrangement and activate main audio buses
  Steinberg::Vst::SpeakerArrangement inArr = Steinberg::Vst::SpeakerArr::kStereo;
  Steinberg::Vst::SpeakerArrangement outArr = Steinberg::Vst::SpeakerArr::kStereo;
  processor_->setBusArrangements(&inArr, 1, &outArr, 1);

  component_->activateBus(Steinberg::Vst::kAudio, Steinberg::Vst::kInput, 0, true);
  component_->activateBus(Steinberg::Vst::kAudio, Steinberg::Vst::kOutput, 0, true);

  Steinberg::Vst::ProcessSetup setup{};
  setup.processMode = mode;
  setup.symbolicSampleSize = Steinberg::Vst::kSample32;
  setup.maxSamplesPerBlock = maxBlockSize;
  setup.sampleRate = sampleRate;

  const auto res = processor_->setupProcessing(setup);
  if (res != Steinberg::kResultOk) {
    if (outError) *outError = "IAudioProcessor::setupProcessing returned error";
    return false;
  }

  sampleRate_ = sampleRate;
  maxBlockSize_ = maxBlockSize;
  scratchInL_.assign(static_cast<size_t>(std::max<int32_t>(1, maxBlockSize)), 0.0f);
  scratchInR_.assign(static_cast<size_t>(std::max<int32_t>(1, maxBlockSize)), 0.0f);
  return true;
}

bool PluginInstance::setActive(bool active) {
  if (!component_) return false;
  if (active == active_) return true;
  if (!active && processing_) {
    setProcessing(false);
  }
  const auto res = component_->setActive(active ? 1 : 0);
  if (res == Steinberg::kResultOk || res == Steinberg::kNotImplemented) {
    active_ = active;
    return true;
  }
  return false;
}

bool PluginInstance::setProcessing(bool processing) {
  if (!processor_) return false;
  if (processing == processing_) return true;
  const auto res = processor_->setProcessing(processing ? 1 : 0);
  if (res == Steinberg::kResultOk || res == Steinberg::kNotImplemented) {
    processing_ = processing;
    return true;
  }
  return false;
}

bool PluginInstance::processBlock(
    const float* inL,
    const float* inR,
    float* outL,
    float* outR,
    int32_t numSamples,
    Steinberg::Vst::ParameterChanges* externalParamChanges,
    const Steinberg::Vst::ProcessContext* context,
    bool inPlace) {
  if (!processor_ || !active_) return false;

  // Build merged ParameterChanges (ComponentHandler edits + hostPendingEdits + external)
  Steinberg::Vst::ParameterChanges mergedChanges;
  auto addPoint = [&](Steinberg::Vst::ParamID id, int32_t offset, double value) {
    Steinberg::int32 queueIdx = 0;
    if (auto* q = mergedChanges.addParameterData(id, queueIdx)) {
      Steinberg::int32 ptIdx = 0;
      q->addPoint(offset, value, ptIdx);
    }
  };

  if (handler_) {
    const auto guiEdits = handler_->drainPendingProcessorEdits();
    for (const auto& [id, val] : guiEdits) {
      addPoint(id, 0, val);
    }
  }
  if (!hostPendingEdits_.empty()) {
    for (const auto& [id, val] : hostPendingEdits_) {
      addPoint(id, 0, val);
    }
    hostPendingEdits_.clear();
  }
  if (externalParamChanges) {
    const auto paramCount = externalParamChanges->getParameterCount();
    for (Steinberg::int32 i = 0; i < paramCount; ++i) {
      auto* srcQ = externalParamChanges->getParameterData(i);
      if (!srcQ) continue;
      const auto ptCount = srcQ->getPointCount();
      if (ptCount <= 0) continue;
      Steinberg::int32 dstIdx = 0;
      auto* dstQ = mergedChanges.addParameterData(srcQ->getParameterId(), dstIdx);
      if (!dstQ) continue;
      for (Steinberg::int32 p = 0; p < ptCount; ++p) {
        Steinberg::int32 sampleOffset = 0;
        Steinberg::Vst::ParamValue val = 0.0;
        if (srcQ->getPoint(p, sampleOffset, val) == Steinberg::kResultOk) {
          Steinberg::int32 outPtIdx = 0;
          dstQ->addPoint(sampleOffset, val, outPtIdx);
        }
      }
    }
  }

  Steinberg::Vst::ParameterChanges outputParamChanges;

  Steinberg::Vst::AudioBusBuffers inputBus{};
  Steinberg::Vst::AudioBusBuffers outputBus{};
  float* inPtrs[2] = {nullptr, nullptr};
  float* outPtrs[2] = {outL, outR};

  if (numSamples > 0) {
    if (inPlace) {
      if (inL && outL && inL != outL) std::memcpy(outL, inL, static_cast<size_t>(numSamples) * sizeof(float));
      if (inR && outR && inR != outR) std::memcpy(outR, inR, static_cast<size_t>(numSamples) * sizeof(float));
      inPtrs[0] = outL;
      inPtrs[1] = outR;
    } else {
      if (static_cast<size_t>(numSamples) > scratchInL_.size()) {
        scratchInL_.resize(static_cast<size_t>(numSamples));
        scratchInR_.resize(static_cast<size_t>(numSamples));
      }
      if (inL) std::memcpy(scratchInL_.data(), inL, static_cast<size_t>(numSamples) * sizeof(float));
      else std::fill_n(scratchInL_.data(), numSamples, 0.0f);
      if (inR) std::memcpy(scratchInR_.data(), inR, static_cast<size_t>(numSamples) * sizeof(float));
      else std::fill_n(scratchInR_.data(), numSamples, 0.0f);
      inPtrs[0] = scratchInL_.data();
      inPtrs[1] = scratchInR_.data();
    }
  }

  inputBus.numChannels = 2;
  inputBus.silenceFlags = 0;
  inputBus.channelBuffers32 = inPtrs;

  outputBus.numChannels = 2;
  outputBus.silenceFlags = 0;
  outputBus.channelBuffers32 = outPtrs;

  Steinberg::Vst::ProcessContext localCtx{};
  if (context) {
    localCtx = *context;
  } else {
    localCtx.state = Steinberg::Vst::ProcessContext::kTempoValid |
                     Steinberg::Vst::ProcessContext::kTimeSigValid |
                     Steinberg::Vst::ProcessContext::kPlaying;
    localCtx.sampleRate = sampleRate_;
    localCtx.tempo = 120.0;
    localCtx.timeSigNumerator = 4;
    localCtx.timeSigDenominator = 4;
  }

  Steinberg::Vst::ProcessData data{};
  data.processMode = Steinberg::Vst::kRealtime;
  data.symbolicSampleSize = Steinberg::Vst::kSample32;
  data.numSamples = numSamples;
  data.numInputs = (numSamples > 0) ? 1 : 0;
  data.numOutputs = (numSamples > 0) ? 1 : 0;
  data.inputs = (numSamples > 0) ? &inputBus : nullptr;
  data.outputs = (numSamples > 0) ? &outputBus : nullptr;
  data.inputParameterChanges = &mergedChanges;
  data.outputParameterChanges = &outputParamChanges;
  data.processContext = &localCtx;

  const auto res = processor_->process(data);
  if (res != Steinberg::kResultOk) {
    return false;
  }

  // Forward output parameter changes to controller (standard DAW behavior)
  if (controller_) {
    const auto outCount = outputParamChanges.getParameterCount();
    for (Steinberg::int32 i = 0; i < outCount; ++i) {
      if (auto* q = outputParamChanges.getParameterData(i)) {
        const auto pts = q->getPointCount();
        if (pts > 0) {
          Steinberg::int32 offset = 0;
          Steinberg::Vst::ParamValue val = 0.0;
          if (q->getPoint(pts - 1, offset, val) == Steinberg::kResultOk) {
            controller_->setParamNormalized(q->getParameterId(), val);
          }
        }
      }
    }
  }

  return true;
}

bool PluginInstance::processZeroSampleFlush(
    Steinberg::Vst::ParameterChanges* externalParamChanges,
    const Steinberg::Vst::ProcessContext* context) {
  return processBlock(nullptr, nullptr, nullptr, nullptr, 0, externalParamChanges, context, false);
}

bool PluginInstance::setHostParamNormalized(
    Steinberg::Vst::ParamID id,
    double normalized,
    bool updateController) {
  const double clamped = std::clamp(normalized, 0.0, 1.0);
  hostPendingEdits_.emplace_back(id, clamped);
  if (updateController && controller_) {
    controller_->setParamNormalized(id, clamped);
  }
  return true;
}

double PluginInstance::getControllerParamNormalized(Steinberg::Vst::ParamID id) const {
  if (!controller_) return 0.0;
  return controller_->getParamNormalized(id);
}

std::vector<Steinberg::Vst::ParameterInfo> PluginInstance::listParameters() const {
  std::vector<Steinberg::Vst::ParameterInfo> out;
  if (!controller_) return out;
  const auto count = controller_->getParameterCount();
  out.reserve(static_cast<size_t>(std::max<Steinberg::int32>(0, count)));
  for (Steinberg::int32 i = 0; i < count; ++i) {
    Steinberg::Vst::ParameterInfo info{};
    if (controller_->getParameterInfo(i, info) == Steinberg::kResultOk) {
      out.push_back(info);
    }
  }
  return out;
}

bool PluginInstance::saveState(PluginStateSnapshot& outSnapshot, std::string* outError) {
  if (!component_) {
    if (outError) *outError = "No IComponent";
    return false;
  }
  outSnapshot = PluginStateSnapshot{};

  Steinberg::MemoryStream procStream;
  if (component_->getState(&procStream) != Steinberg::kResultOk) {
    if (outError) *outError = "IComponent::getState failed";
    return false;
  }
  const auto procSize = procStream.getSize();
  if (procSize > 0 && procStream.getData()) {
    const auto* ptr = reinterpret_cast<const uint8_t*>(procStream.getData());
    outSnapshot.processorState.assign(ptr, ptr + procSize);
  }

  if (controller_) {
    Steinberg::MemoryStream ctrlStream;
    const auto ctrlRes = controller_->getState(&ctrlStream);
    if (ctrlRes == Steinberg::kResultOk) {
      const auto ctrlSize = ctrlStream.getSize();
      if (ctrlSize > 0 && ctrlStream.getData()) {
        const auto* ptr = reinterpret_cast<const uint8_t*>(ctrlStream.getData());
        outSnapshot.controllerState.assign(ptr, ptr + ctrlSize);
      }
    }
  }

  return true;
}

bool PluginInstance::loadState(
    const PluginStateSnapshot& snapshot,
    bool syncComponentStateToController,
    std::string* outError) {
  if (!component_) {
    if (outError) *outError = "No IComponent";
    return false;
  }

  Steinberg::MemoryStream procStream(
      const_cast<uint8_t*>(snapshot.processorState.data()),
      static_cast<Steinberg::TSize>(snapshot.processorState.size()));
  if (component_->setState(&procStream) != Steinberg::kResultOk) {
    if (outError) *outError = "IComponent::setState failed";
    return false;
  }

  if (controller_ && syncComponentStateToController) {
    procStream.seek(0, Steinberg::IBStream::kIBSeekSet, nullptr);
    controller_->setComponentState(&procStream);
  }

  if (controller_ && !snapshot.controllerState.empty()) {
    Steinberg::MemoryStream ctrlStream(
        const_cast<uint8_t*>(snapshot.controllerState.data()),
        static_cast<Steinberg::TSize>(snapshot.controllerState.size()));
    controller_->setState(&ctrlStream);
  }

  return true;
}

bool PluginInstance::loadRawProcessorState(
    const std::vector<uint8_t>& bytes, bool syncToController) {
  if (!component_) return false;
  Steinberg::MemoryStream stream(
      const_cast<uint8_t*>(bytes.data()),
      static_cast<Steinberg::TSize>(bytes.size()));
  const auto res = component_->setState(&stream);
  if (controller_ && syncToController) {
    stream.seek(0, Steinberg::IBStream::kIBSeekSet, nullptr);
    controller_->setComponentState(&stream);
  }
  return res == Steinberg::kResultOk;
}

bool PluginInstance::loadRawControllerState(const std::vector<uint8_t>& bytes) {
  if (!controller_) return false;
  Steinberg::MemoryStream stream(
      const_cast<uint8_t*>(bytes.data()),
      static_cast<Steinberg::TSize>(bytes.size()));
  return controller_->setState(&stream) == Steinberg::kResultOk;
}

uint32_t PluginInstance::latencySamples() const {
  return processor_ ? static_cast<uint32_t>(processor_->getLatencySamples()) : 0u;
}

uint32_t PluginInstance::tailSamples() const {
  return processor_ ? static_cast<uint32_t>(processor_->getTailSamples()) : 0u;
}

TestResult PluginInstance::verifyBusesAndPrecision(const PluginProfile& profile) {
  const auto t0 = std::chrono::steady_clock::now();
  TestResult r;
  r.id = "binary.buses_precision";
  r.category = "Binary & Factory";
  r.title = "Audio Bus Arrangement & Sample Precision Negotiation";

  std::vector<std::string> failures;

  const auto inBuses = component_->getBusCount(Steinberg::Vst::kAudio, Steinberg::Vst::kInput);
  const auto outBuses = component_->getBusCount(Steinberg::Vst::kAudio, Steinberg::Vst::kOutput);
  r.details.push_back("Audio input buses: " + std::to_string(inBuses) +
                      ", output buses: " + std::to_string(outBuses));

  if (inBuses < 1 || outBuses < 1) {
    failures.push_back("Expected at least 1 stereo input and 1 stereo output audio bus");
  } else {
    Steinberg::Vst::BusInfo inInfo{};
    Steinberg::Vst::BusInfo outInfo{};
    component_->getBusInfo(Steinberg::Vst::kAudio, Steinberg::Vst::kInput, 0, inInfo);
    component_->getBusInfo(Steinberg::Vst::kAudio, Steinberg::Vst::kOutput, 0, outInfo);
    r.details.push_back("Main In channels: " + std::to_string(inInfo.channelCount) +
                        ", Main Out channels: " + std::to_string(outInfo.channelCount));
    if (inInfo.channelCount != profile.expectedInputChannels()) {
      failures.push_back("Input channel count mismatch");
    }
    if (outInfo.channelCount != profile.expectedOutputChannels()) {
      failures.push_back("Output channel count mismatch");
    }
  }

  const bool can32 = (processor_->canProcessSampleSize(Steinberg::Vst::kSample32) == Steinberg::kResultTrue);
  const bool can64 = (processor_->canProcessSampleSize(Steinberg::Vst::kSample64) == Steinberg::kResultTrue);
  r.details.push_back("canProcessSampleSize(kSample32)=" + std::string(can32 ? "true" : "false") +
                      ", kSample64=" + std::string(can64 ? "true" : "false"));

  if (can32 != profile.supportsSample32()) {
    failures.push_back("kSample32 capability does not match profile");
  }
  if (can64 != profile.supportsSample64()) {
    failures.push_back("kSample64 capability does not match profile");
  }

  // Test stereo negotiation succeeds and invalid mono-to-5.1 rejection behaves gracefully
  Steinberg::Vst::SpeakerArrangement inStereo = Steinberg::Vst::SpeakerArr::kStereo;
  Steinberg::Vst::SpeakerArrangement outStereo = Steinberg::Vst::SpeakerArr::kStereo;
  if (processor_->setBusArrangements(&inStereo, 1, &outStereo, 1) != Steinberg::kResultOk) {
    failures.push_back("Stereo bus arrangement negotiation rejected");
  }

  Steinberg::Vst::SpeakerArrangement inMono = Steinberg::Vst::SpeakerArr::kMono;
  Steinberg::Vst::SpeakerArrangement out51 = Steinberg::Vst::SpeakerArr::k51;
  const auto unsupportedRes = processor_->setBusArrangements(&inMono, 1, &out51, 1);
  r.details.push_back("Unsupported Mono->5.1 arrangement returned: " + std::to_string(unsupportedRes));
  // Restore stereo
  processor_->setBusArrangements(&inStereo, 1, &outStereo, 1);

  const auto t1 = std::chrono::steady_clock::now();
  r.durationMs = std::chrono::duration<double, std::milli>(t1 - t0).count();
  r.metrics["in_buses"] = static_cast<double>(inBuses);
  r.metrics["out_buses"] = static_cast<double>(outBuses);

  if (failures.empty()) {
    r.status = TestStatus::Pass;
    r.summary = "Stereo audio bus arrangement and float32/float64 precision capabilities verified";
  } else {
    r.status = TestStatus::Fail;
    r.summary = std::to_string(failures.size()) + " bus/precision contract violation(s)";
    for (const auto& f : failures) r.details.push_back("ERROR: " + f);
  }
  return r;
}

TestResult PluginInstance::verifyParameterCatalog(const PluginProfile& profile) {
  const auto t0 = std::chrono::steady_clock::now();
  TestResult r;
  r.id = "binary.parameters";
  r.category = "Binary & Factory";
  r.title = "Exposed VST3 Parameter Catalog, Normalization & String Formatting";

  if (!controller_) {
    r.status = TestStatus::Fail;
    r.summary = "No IEditController available";
    return r;
  }

  const auto exposed = listParameters();
  const auto expected = profile.expectedParameters();
  const auto forbidden = profile.forbiddenHostParamIds();

  std::unordered_map<uint32_t, Steinberg::Vst::ParameterInfo> byId;
  for (const auto& p : exposed) {
    byId[p.id] = p;
  }

  std::vector<std::string> failures;

  if (exposed.size() != expected.size()) {
    failures.push_back("Parameter count mismatch: exposed " + std::to_string(exposed.size()) +
                       ", expected " + std::to_string(expected.size()));
  }

  for (uint32_t badId : forbidden) {
    if (byId.find(badId) != byId.end()) {
      failures.push_back("Forbidden parameter ID " + std::to_string(badId) +
                         " is unexpectedly exposed to VST3 host");
    }
  }

  int roundTripChecked = 0;
  for (const auto& exp : expected) {
    auto it = byId.find(exp.id);
    if (it == byId.end()) {
      failures.push_back("Missing expected parameter ID " + std::to_string(exp.id) +
                         " (" + exp.key + ")");
      continue;
    }

    const auto& info = it->second;
    const bool isAutomatable = (info.flags & Steinberg::Vst::ParameterInfo::kCanAutomate) != 0;
    const bool isBypass = (info.flags & Steinberg::Vst::ParameterInfo::kIsBypass) != 0;

    if (isAutomatable != exp.canAutomate) {
      failures.push_back("Param " + std::to_string(exp.id) + " kCanAutomate flag mismatch");
    }
    if (isBypass != exp.isBypass) {
      failures.push_back("Param " + std::to_string(exp.id) + " kIsBypass flag mismatch");
    }
    if (info.stepCount != exp.stepCount) {
      failures.push_back("Param " + std::to_string(exp.id) + " stepCount mismatch: got " +
                         std::to_string(info.stepCount) + ", expected " +
                         std::to_string(exp.stepCount));
    }

    // Verify normalized <-> plain round-trip and string formatting
    for (double norm : {0.0, 0.25, 0.5, 0.75, 1.0}) {
      const double plain = controller_->normalizedParamToPlain(exp.id, norm);
      const double back = controller_->plainParamToNormalized(exp.id, plain);
      if (!std::isfinite(plain) || !std::isfinite(back) || back < -1e-4 || back > 1.0 + 1e-4) {
        failures.push_back("Param " + std::to_string(exp.id) +
                           " produced non-finite or out-of-range plain/norm conversion");
        break;
      }
      if (exp.stepCount == 0 && std::abs(back - norm) > 1e-3) {
        failures.push_back("Param " + std::to_string(exp.id) +
                           " continuous norm->plain->norm drift > 1e-3");
        break;
      }
      Steinberg::Vst::String128 formatted{};
      if (controller_->getParamStringByValue(exp.id, norm, formatted) == Steinberg::kResultOk) {
        const auto s = string128ToUtf8(formatted);
        if (s.empty()) {
          failures.push_back("Param " + std::to_string(exp.id) + " returned empty formatted string");
          break;
        }
      }
    }
    ++roundTripChecked;
  }

  r.metrics["exposed_params"] = static_cast<double>(exposed.size());
  r.metrics["expected_params"] = static_cast<double>(expected.size());
  r.metrics["round_trip_checked"] = static_cast<double>(roundTripChecked);
  r.details.push_back("Exposed parameters: " + std::to_string(exposed.size()) +
                      " (expected " + std::to_string(expected.size()) + ")");
  r.details.push_back("Verified forbidden IDs absent: " + std::to_string(forbidden.size()));

  const auto t1 = std::chrono::steady_clock::now();
  r.durationMs = std::chrono::duration<double, std::milli>(t1 - t0).count();

  if (failures.empty()) {
    r.status = TestStatus::Pass;
    r.summary = "All " + std::to_string(exposed.size()) +
                " exposed parameters match IDs, flags, stepCounts, conversions, and string formatting";
  } else {
    r.status = TestStatus::Fail;
    r.summary = std::to_string(failures.size()) + " parameter catalog violation(s)";
    for (size_t i = 0; i < std::min<size_t>(failures.size(), 12); ++i) {
      r.details.push_back("ERROR: " + failures[i]);
    }
  }
  return r;
}

Steinberg::IPtr<Steinberg::IPlugView> PluginInstance::createEditorView() {
  if (!controller_) return nullptr;
  return Steinberg::owned(controller_->createView(Steinberg::Vst::ViewType::kEditor));
}

} // namespace warehouse::testbench
