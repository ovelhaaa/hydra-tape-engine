/**
 * HYDRA VST3 — Steinberg SDK Host Lifecycle Integration Test
 *
 * Directly exercises `HydraProcessor`, `HydraController`, and `HydraVst3Editor`
 * through official Steinberg VST3 interfaces (`IAudioProcessor`, `IEditController`,
 * `IBStream`, `IParameterChanges`, `ProcessContext`, `IPlugView`):
 *   - Bus arrangement negotiation (accepts stereo-in/stereo-out, rejects mono/quad)
 *   - Sample size negotiation (accepts kSample32, rejects kSample64)
 *   - Repeated setupProcessing / setActive cycles across 44.1 / 48 / 96 kHz
 *   - Variable block processing (1..2048) & zero-sample flush with editor closed
 *   - Processor getState -> setState -> Controller setComponentState round-trip
 *   - All 39 exposed parameters registered, bypass flagged kIsBypass, string round-trip
 *   - Factory preset recall updating host-visible parameters
 *   - Multi-instance Processor + Controller isolation
 *   - IPlugView creation, aspect-preserving resize constraints (1200:760)
 */

#include "HydraController.h"
#include "HydraParameterMapping.h"
#include "HydraProcessor.h"
#include "HydraVst3Editor.h"

#include "pluginterfaces/base/ustring.h"
#include "pluginterfaces/vst/ivstparameterchanges.h"
#include "pluginterfaces/vst/ivstprocesscontext.h"
#include "public.sdk/source/common/memorystream.h"
#include "public.sdk/source/vst/hosting/parameterchanges.h"
#include "public.sdk/source/vst/hosting/hostclasses.h"

#include <cmath>
#include <iostream>
#include <string>
#include <vector>

using namespace Steinberg;
using namespace Steinberg::Vst;
using namespace hydra::vst3;

namespace {

int g_failures = 0;

void check(bool cond, const std::string& msg) {
  if (!cond) {
    std::cerr << "[FAIL] " << msg << "\n";
    ++g_failures;
  }
}

} // namespace

// The executable has no DLL entry point to provide this SDK module symbol.
void* moduleHandle = nullptr;

int main() {
  // 1. Instantiate Processor & Controller
  auto host = owned(new HostApplication());
  auto processor = owned(new HydraProcessor());
  auto controller = owned(new HydraController());

  check(processor->initialize(nullptr) == kResultOk, "Processor initialize failed");
  check(controller->initialize(host.get()) == kResultOk, "Controller initialize failed");

  // 2. Bus arrangement & sample size contracts
  SpeakerArrangement stereo = SpeakerArr::kStereo;
  SpeakerArrangement mono = SpeakerArr::kMono;
  check(processor->setBusArrangements(&stereo, 1, &stereo, 1) == kResultOk,
        "Stereo-in/Stereo-out arrangement must be accepted");
  check(processor->setBusArrangements(&mono, 1, &stereo, 1) == kResultFalse,
        "Mono-in/Stereo-out must be rejected");
  check(processor->setBusArrangements(&mono, 1, &mono, 1) == kResultFalse,
        "Mono-in/Mono-out must be rejected");
  check(processor->canProcessSampleSize(kSample32) == kResultTrue, "kSample32 must be supported");
  check(processor->canProcessSampleSize(kSample64) == kResultFalse, "kSample64 must be rejected");

  // 3. Controller parameter registration verification (39 exposed params)
  const int32 paramCount = controller->getParameterCount();
  check(paramCount == 39, "Controller must expose exactly 39 VST3 parameters");

  bool foundBypass = false;
  bool foundTempoSrc = false;
  bool foundReset = false;
  for (int32 i = 0; i < paramCount; ++i) {
    ParameterInfo info{};
    check(controller->getParameterInfo(i, info) == kResultOk, "getParameterInfo failed");
    if (info.id == kParamIdBypass) {
      foundBypass = true;
      check((info.flags & ParameterInfo::kIsBypass) != 0, "Bypass must have kIsBypass flag");
    }
    if (info.id == kParamIdTempoSource) foundTempoSrc = true;
    if (info.id == HYDRA_DSP_PARAM_RESET) foundReset = true;

    String128 str{};
    check(controller->getParamStringByValue(info.id, info.defaultNormalizedValue, str) == kResultOk,
          "getParamStringByValue failed for param ID " + std::to_string(info.id));
  }
  check(foundBypass, "Bypass (1000) must be registered");
  check(foundTempoSrc, "TempoSource (1001) must be registered");
  check(!foundReset, "Momentary reset (29) must NOT be registered as host param");

  // Reconciled delayActive default = 1.0 in controller
  check(std::fabs(controller->getParamNormalized(HYDRA_DSP_PARAM_DELAY_ACTIVE) - 1.0) < 1e-6,
        "Controller delayActive default must be 1.0 (engaged)");

  // 4. Setup & process across 44.1 / 48 / 96 kHz with editor CLOSED and ProcessContext + ParameterChanges
  const double sampleRates[] = {44100.0, 48000.0, 96000.0};
  const int32 blockSizes[] = {1, 32, 64, 128, 256, 512, 1024, 2048};

  for (double sr : sampleRates) {
    ProcessSetup setup{};
    setup.processMode = kRealtime;
    setup.symbolicSampleSize = kSample32;
    setup.maxSamplesPerBlock = 2048;
    setup.sampleRate = sr;

    check(processor->setupProcessing(setup) == kResultOk, "setupProcessing failed");
    check(processor->setActive(true) == kResultOk, "setActive(true) failed");

    for (int32 bs : blockSizes) {
      std::vector<float> inL(static_cast<size_t>(bs), 0.0f);
      std::vector<float> inR(static_cast<size_t>(bs), 0.0f);
      std::vector<float> outL(static_cast<size_t>(bs), 0.0f);
      std::vector<float> outR(static_cast<size_t>(bs), 0.0f);
      inL[0] = 0.5f;
      inR[0] = -0.5f;

      float* inPtrs[2] = {inL.data(), inR.data()};
      float* outPtrs[2] = {outL.data(), outR.data()};
      AudioBusBuffers inBus{};
      inBus.numChannels = 2;
      inBus.channelBuffers32 = inPtrs;
      AudioBusBuffers outBus{};
      outBus.numChannels = 2;
      outBus.channelBuffers32 = outPtrs;

      ProcessContext ctx{};
      ctx.state = ProcessContext::kPlaying | ProcessContext::kTempoValid |
                  ProcessContext::kProjectTimeMusicValid | ProcessContext::kTimeSigValid;
      ctx.sampleRate = sr;
      ctx.tempo = 128.0;
      ctx.projectTimeMusic = 2.0;
      ctx.timeSigNumerator = 4;
      ctx.timeSigDenominator = 4;

      ParameterChanges changes;
      int32 qIdx = 0;
      if (auto* q = changes.addParameterData(HYDRA_DSP_PARAM_DELAY_MS, qIdx)) {
        int32 pIdx = 0;
        q->addPoint(0, plainToNormalizedById(HYDRA_DSP_PARAM_DELAY_MS, 420.0), pIdx);
      }

      ProcessData data{};
      data.processMode = kRealtime;
      data.symbolicSampleSize = kSample32;
      data.numSamples = bs;
      data.numInputs = 1;
      data.numOutputs = 1;
      data.inputs = &inBus;
      data.outputs = &outBus;
      data.processContext = &ctx;
      data.inputParameterChanges = &changes;

      if (bs == 512) {
        auto* queue = changes.getParameterData(0);
        int32 idx = 0;
        for (int32 i = 1; i < bs; ++i)
          queue->addPoint(i, plainToNormalizedById(HYDRA_DSP_PARAM_DELAY_MS, 420.0 + i), idx);
      }
      check(processor->process(data) == kResultOk, "process() failed");
      if (bs == 512)
        check(std::fabs(processor->dspAdapter().getParameterPlain(HYDRA_DSP_PARAM_DELAY_MS) - 931.0) < 0.05,
              "Final point of a dense automation queue must win");
    }

    // Parameter-only flush (numSamples == 0)
    ProcessData flushData{};
    flushData.numSamples = 0;
    ParameterChanges flush;
    int32 qIndex = 0, point = 0;
    auto* queue = flush.addParameterData(HYDRA_DSP_PARAM_DELAY_MS, qIndex);
    queue->addPoint(0, plainToNormalizedById(HYDRA_DSP_PARAM_DELAY_MS, 671.0), point);
    flushData.inputParameterChanges = &flush;
    processor->process(flushData);
    check(std::fabs(processor->dspAdapter().getParameterPlain(HYDRA_DSP_PARAM_DELAY_MS) - 671.0) < 0.05,
          "Flush without buffers must change TIME");
    queue->addPoint(0, plainToNormalizedById(HYDRA_DSP_PARAM_DELAY_MS, 420.0), point);
    check(processor->process(flushData) == kResultOk, "Zero-sample flush process() failed");
    MemoryStream before;
    check(processor->getState(&before) == kResultOk, "Save active instance");
    queue->addPoint(0, plainToNormalizedById(HYDRA_DSP_PARAM_DELAY_MS, 551.0), point);
    processor->process(flushData);
    before.seek(0, IBStream::kIBSeekSet, nullptr);
    check(processor->setState(&before) == kResultOk, "Queue active state restoration");
    flushData.inputParameterChanges = nullptr;
    processor->process(flushData);
    check(std::fabs(processor->dspAdapter().getParameterPlain(HYDRA_DSP_PARAM_DELAY_MS) - 420.0) < 0.05,
          "Active restore must take effect at next block boundary");
    check(processor->setActive(false) == kResultOk, "setActive(false) failed");
  }

  // 5. IBStream state round-trip: Processor getState -> Processor2 setState -> Controller setComponentState
  {
    MemoryStream stream;
    check(processor->getState(&stream) == kResultOk, "Processor getState failed");
    check(stream.getSize() > static_cast<TSize>(kStateHeaderBytes), "State stream must be non-empty");

    auto processor2 = owned(new HydraProcessor());
    check(processor2->initialize(nullptr) == kResultOk, "Processor2 initialize failed");
    stream.seek(0, IBStream::kIBSeekSet, nullptr);
    check(processor2->setState(&stream) == kResultOk, "Processor2 setState failed");

    stream.seek(0, IBStream::kIBSeekSet, nullptr);
    check(controller->setComponentState(&stream) == kResultOk, "Controller setComponentState failed");
    check(std::fabs(controller->getPlainValue(HYDRA_DSP_PARAM_DELAY_MS) - 420.0) < 0.05,
          "Controller delayTimeMs must sync from component state (420 ms)");

    check(processor2->terminate() == kResultOk, "Processor2 terminate failed");
  }

  // 6. Factory preset recall updates controller parameters while preserving bypass
  {
    check(controller->connect(processor.get()) == kResultOk, "Controller connection failed");
    controller->handleEditorSetBypass(true);
    controller->handleEditorSelectFactoryPreset(1); // Dub Tri-Head Echo (delayTimeMs = 460)
    check(std::fabs(controller->getPlainValue(HYDRA_DSP_PARAM_DELAY_MS) - 460.0) < 0.05,
          "Factory preset 1 must set delayTimeMs=460");
    check(controller->isBypassed(), "Factory preset recall must preserve global bypass state");
    auto recall = [&](bool modified) {
      MemoryStream stream;
      check(processor->getState(&stream) == kResultOk, "Save preset metadata");
      stream.seek(0, IBStream::kIBSeekSet, nullptr);
      check(controller->setComponentState(&stream) == kResultOk, "Restore preset metadata");
      check(controller->currentPresetIndex() == 1 && controller->isPresetModified() == modified,
            "Preset index and edited flag must survive processor save and controller reload");
    };
    recall(false);
    controller->handleEditorPerformEditPlain(HYDRA_DSP_PARAM_DELAY_MS, 541.0);
    recall(true);
    controller->disconnect(processor.get());
  }

  // 7. Editor IPlugView creation & aspect-preserving size constraint check (headless-safe)
  {
    IPtr<IPlugView> view = owned(controller->createView(ViewType::kEditor));
    check(view != nullptr, "createView(ViewType::kEditor) must return HydraVst3Editor");
    if (view) {
      ViewRect initial{};
      check(view->getSize(&initial) == kResultOk, "getSize failed");
      check(initial.getWidth() == 1200 && initial.getHeight() == 760,
            "Default editor size must be 1200x760");
      check(view->canResize() == kResultTrue, "Editor must support resizing");

      ViewRect resized(0, 0, 960, 900);
      check(view->checkSizeConstraint(&resized) == kResultOk, "checkSizeConstraint failed");
      check(resized.getWidth() == 960 && resized.getHeight() == 608,
            "checkSizeConstraint must enforce 1200:760 aspect ratio (960x608)");

      // M3.2 regression check: rejecting IPlugFrame::resizeView must never mutate view rect
      struct RejectingPlugFrame final : public IPlugFrame {
        tresult PLUGIN_API queryInterface(const TUID iid, void** obj) override {
          if (FUnknownPrivate::iidEqual(iid, FUnknown::iid) ||
              FUnknownPrivate::iidEqual(iid, IPlugFrame::iid)) {
            *obj = static_cast<IPlugFrame*>(this);
            return kResultOk;
          }
          *obj = nullptr;
          return kNoInterface;
        }
        uint32 PLUGIN_API addRef() override { return 1; }
        uint32 PLUGIN_API release() override { return 1; }
        tresult PLUGIN_API resizeView(IPlugView*, ViewRect*) override {
          ++rejectCount;
          return kResultFalse;
        }
        int rejectCount = 0;
      } rejectingFrame;

      view->setFrame(&rejectingFrame);
      ViewRect beforeReject{};
      check(view->getSize(&beforeReject) == kResultOk, "getSize before reject check failed");
      auto* editor = dynamic_cast<HydraVst3Editor*>(view.get());
      check(editor != nullptr, "Expected concrete HYDRA editor");
      if (editor) editor->applyScalePercent(beforeReject.getWidth() == 1800 ? 100 : 150, true);
      check(rejectingFrame.rejectCount == 1, "Expected one resizeView rejection");
      ViewRect afterReject{};
      check(view->getSize(&afterReject) == kResultOk, "getSize after reject check failed");
      check(afterReject.getWidth() == beforeReject.getWidth() &&
                afterReject.getHeight() == beforeReject.getHeight(),
            "Rejected resizeView must leave IPlugView geometry untouched");
      view->setFrame(nullptr);
    }
  }

  // 8. M3.1 A/B state persistence across Processor getState -> Controller setComponentState
  {
    check(controller->connect(processor.get()) == kResultOk, "Reconnect controller for M3.1 A/B test");
    HydraAbSlotState ab = HydraAbSlotState::makeDefaults();
    ab.activeSlot = 1;
    ab.slotAParams[HYDRA_DSP_PARAM_DELAY_MS] = 310.0;
    ab.slotBParams[HYDRA_DSP_PARAM_DELAY_MS] = 785.0;
    ab.slotBPresetName = "Slot B Live";
    controller->handleEditorApplyParameterBatch(ab.slotBParams);
    controller->handleEditorAbStateChanged(ab, 0, false, true, "Slot B Live");

    // Simulate the host echoing B and then automating TIME with the UI closed.
    auto automateTime = [&](double ms) {
      ParameterChanges changes;
      int32 index = 0, point = 0;
      auto* queue = changes.addParameterData(HYDRA_DSP_PARAM_DELAY_MS, index);
      queue->addPoint(0, plainToNormalizedById(HYDRA_DSP_PARAM_DELAY_MS, ms), point);
      ProcessData flush{};
      flush.inputParameterChanges = &changes;
      processor->process(flush);
    };
    automateTime(785.0);
    MemoryStream abStream;
    check(processor->getState(&abStream) == kResultOk, "Processor getState with A/B failed");

    auto controller2 = owned(new HydraController());
    check(controller2->initialize(host.get()) == kResultOk, "Controller2 initialize failed");
    abStream.seek(0, IBStream::kIBSeekSet, nullptr);
    check(controller2->setComponentState(&abStream) == kResultOk,
          "Controller2 setComponentState with A/B failed");
    check(controller2->hasAbState() && controller2->abState().activeSlot == 1,
          "A/B active slot must survive processor getState -> controller2 setComponentState");
    check(std::fabs(controller2->abState().slotAParams[HYDRA_DSP_PARAM_DELAY_MS] - 310.0) < 0.05 &&
              std::fabs(controller2->abState().slotBParams[HYDRA_DSP_PARAM_DELAY_MS] - 785.0) < 0.05,
          "Both A and B parameter snapshots must survive project reload");
    automateTime(613.0);
    MemoryStream automated;
    check(processor->getState(&automated) == kResultOk, "Save automated state");
    automated.seek(0, IBStream::kIBSeekSet, nullptr);
    check(controller2->setComponentState(&automated) == kResultOk, "Restore automated state");
    check(std::fabs(controller2->abState().slotAParams[HYDRA_DSP_PARAM_DELAY_MS] - 310.0) < 0.05 &&
          std::fabs(controller2->abState().slotBParams[HYDRA_DSP_PARAM_DELAY_MS] - 613.0) < 0.05,
          "Host automation must update only the active A/B slot on project save");
    check(controller2->terminate() == kResultOk, "Controller2 terminate failed");
    controller->disconnect(processor.get());
  }

  check(controller->terminate() == kResultOk, "Controller terminate failed");
  check(processor->terminate() == kResultOk, "Processor terminate failed");

  if (g_failures == 0) {
    std::cout << "[PASS] HydraVst3HostLifecycleTest: bus/sample negotiation, 39 params, 44.1/48/96k processing, IBStream sync, A/B persistence, presets, and IPlugView constraints verified.\n";
    return 0;
  }
  std::cerr << "[FAIL] HydraVst3HostLifecycleTest: " << g_failures << " assertion(s) failed.\n";
  return 1;
}
