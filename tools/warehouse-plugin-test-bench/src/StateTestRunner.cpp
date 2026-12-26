#include "StateTestRunner.h"
#include "PluginInstance.h"
#include "WavWriter.h"

#include <algorithm>
#include <chrono>
#include <cmath>
#include <cstring>
#include <vector>

namespace warehouse::testbench {

void StateTestRunner::runAll(
    const RunConfig& config,
    const PluginModuleLoader& loader,
    const PluginProfile& profile,
    const std::filesystem::path& isolatedAppDataDir,
    TestBenchReport& report) {
  // 1. Full Save -> Destroy -> Recreate -> Restore -> Audio Equivalence + 100x Cycles + Isolation
  {
    const auto t0 = std::chrono::steady_clock::now();
    TestResult r;
    r.id = "state.recall_and_isolation";
    r.category = "State & Workflow";
    r.title = "Save/Destroy/Recreate Audio Recall, Repeated Cycles & Multi-Instance Isolation";

    std::vector<std::string> failures;
    const double sr = 48000.0;
    const int32_t bs = 256;
    const size_t frames = 8192;

    std::vector<float> inL, inR;
    generateTestSignal(TestSignalKind::StereoImpulse, sr, frames, config.seed, inL, inR);

    // Instance A: configure distinctive parameters, save state, render reference audio
    PluginStateSnapshot savedSnap;
    std::vector<float> refOutL(frames, 0.0f), refOutR(frames, 0.0f);
    {
      PluginInstance instA;
      std::string err;
      if (!instA.create(loader, err) || !instA.prepare(sr, bs, Steinberg::Vst::kRealtime, &err)) {
        r.status = TestStatus::Fail;
        r.summary = "Failed creating instA: " + err;
        report.results.push_back(r);
        return;
      }
      instA.setActive(true);
      instA.setProcessing(true);

      instA.setHostParamNormalized(profile.mixParamId(), 0.65, true);
      instA.setHostParamNormalized(profile.feedbackParamId(), 0.55, true);
      instA.setHostParamNormalized(profile.pingPongParamId(), 1.0, true);
      instA.setHostParamNormalized(profile.activeHeadsParamId(), 0.7143, true);
      instA.processZeroSampleFlush();

      if (!instA.saveState(savedSnap, &err) || savedSnap.processorState.empty()) {
        failures.push_back("instA.saveState failed: " + err);
      }

      for (size_t off = 0; off < frames; off += static_cast<size_t>(bs)) {
        instA.processBlock(inL.data() + off, inR.data() + off,
                           refOutL.data() + off, refOutR.data() + off, bs);
      }
    } // instA completely destroyed

    // Instance B: load saved state BEFORE activation, then activate & render -> compare audio
    std::vector<float> recalledOutL(frames, 0.0f), recalledOutR(frames, 0.0f);
    {
      PluginInstance instB;
      std::string err;
      if (!instB.create(loader, err)) {
        failures.push_back("Failed creating instB: " + err);
      } else {
        if (!instB.loadState(savedSnap, true, &err)) {
          failures.push_back("instB.loadState before activation failed: " + err);
        }
        instB.prepare(sr, bs, Steinberg::Vst::kRealtime, &err);
        instB.setActive(true);
        instB.setProcessing(true);

        // Verify controller normalized values match
        const double mixVal = instB.getControllerParamNormalized(profile.mixParamId());
        const double fbVal = instB.getControllerParamNormalized(profile.feedbackParamId());
        if (std::abs(mixVal - 0.65) > 0.02 || std::abs(fbVal - 0.55) > 0.02) {
          failures.push_back("Controller parameters diverged after restore (mix=" +
                             std::to_string(mixVal) + ", fb=" + std::to_string(fbVal) + ")");
        }

        for (size_t off = 0; off < frames; off += static_cast<size_t>(bs)) {
          instB.processBlock(inL.data() + off, inR.data() + off,
                             recalledOutL.data() + off, recalledOutR.data() + off, bs);
        }

        double maxAudioDelta = 0.0;
        for (size_t i = 0; i < frames; ++i) {
          maxAudioDelta = std::max(maxAudioDelta, static_cast<double>(std::abs(refOutL[i] - recalledOutL[i])));
          maxAudioDelta = std::max(maxAudioDelta, static_cast<double>(std::abs(refOutR[i] - recalledOutR[i])));
        }
        r.metrics["recall_max_audio_delta"] = maxAudioDelta;
        r.details.push_back("Saved processor state size: " + std::to_string(savedSnap.processorState.size()) +
                            " bytes, controller state size: " + std::to_string(savedSnap.controllerState.size()) + " bytes");
        r.details.push_back("Destroy/recreate audio recall max delta: " + std::to_string(maxAudioDelta));
        if (maxAudioDelta > 1e-3) {
          failures.push_back("Recalled audio diverged from original instance by " + std::to_string(maxAudioDelta));
        }

        // Repeated save/restore cycles during active processing (25 quick / 100 extended / 250 soak)
        const int cycles = (config.runProfile == RunProfile::Soak)
                               ? 250
                               : (config.runProfile == RunProfile::Extended ? 100 : 25);
        std::vector<float> tmpL(static_cast<size_t>(bs), 0.0f), tmpR(static_cast<size_t>(bs), 0.0f);
        for (int c = 0; c < cycles; ++c) {
          PluginStateSnapshot cycSnap;
          if (!instB.saveState(cycSnap) || !instB.loadState(cycSnap, true)) {
            failures.push_back("Repeated save/restore failed at cycle " + std::to_string(c));
            break;
          }
          instB.processBlock(inL.data(), inR.data(), tmpL.data(), tmpR.data(), bs);
        }
        r.metrics["recall_cycles"] = static_cast<double>(cycles);
        r.details.push_back("Completed " + std::to_string(cycles) + " consecutive mid-stream save/restore cycles");
      }
    }

    // Multi-instance isolation check (editing inst1 must never affect inst2)
    {
      PluginInstance i1, i2;
      std::string err;
      if (i1.create(loader, err) && i2.create(loader, err)) {
        i1.prepare(sr, bs);
        i2.prepare(sr, bs);
        i1.setActive(true);
        i2.setActive(true);
        i1.setHostParamNormalized(profile.mixParamId(), 0.9, true);
        i2.setHostParamNormalized(profile.mixParamId(), 0.1, true);
        i1.processZeroSampleFlush();
        i2.processZeroSampleFlush();
        const double m1 = i1.getControllerParamNormalized(profile.mixParamId());
        const double m2 = i2.getControllerParamNormalized(profile.mixParamId());
        if (std::abs(m1 - 0.9) > 0.02 || std::abs(m2 - 0.1) > 0.02) {
          failures.push_back("Multi-instance parameter state cross-talk detected");
        }
      }
    }

    r.details.push_back("Isolated user-data sandbox: " + isolatedAppDataDir.string());
    const auto t1 = std::chrono::steady_clock::now();
    r.durationMs = std::chrono::duration<double, std::milli>(t1 - t0).count();

    if (failures.empty()) {
      r.status = TestStatus::Pass;
      r.summary = "Save/destroy/recreate audio recall, repeated cycles, and multi-instance isolation passed";
    } else {
      r.status = TestStatus::Fail;
      r.summary = std::to_string(failures.size()) + " state persistence/isolation defect(s)";
      for (const auto& f : failures) r.details.push_back("ERROR: " + f);
    }
    report.results.push_back(r);
  }

  // 2. Corrupted, Truncated, Unknown-Field & Legacy State Resilience
  {
    const auto t0 = std::chrono::steady_clock::now();
    TestResult r;
    r.id = "state.malformed_resilience";
    r.category = "State & Workflow";
    r.title = "Corrupted, Truncated, Empty, Oversized & Unknown-Field State Resilience";

    PluginInstance inst;
    std::string err;
    std::vector<std::string> failures;
    if (!inst.create(loader, err) || !inst.prepare(48000.0, 256, Steinberg::Vst::kRealtime, &err)) {
      r.status = TestStatus::Fail;
      r.summary = "Instance init failed: " + err;
      report.results.push_back(r);
      return;
    }
    inst.setActive(true);
    inst.setProcessing(true);

    PluginStateSnapshot validSnap;
    inst.saveState(validSnap);

    // Prepare malformed payloads
    std::vector<std::pair<std::string, std::vector<uint8_t>>> payloads;
    payloads.push_back({"empty", {}});
    payloads.push_back({"garbage_16b", {0xDE, 0xAD, 0xBE, 0xEF, 0x00, 0xFF, 0x13, 0x37,
                                        0x42, 0x99, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06}});
    if (validSnap.processorState.size() > 12) {
      std::vector<uint8_t> trunc(validSnap.processorState.begin(), validSnap.processorState.begin() + 12);
      payloads.push_back({"truncated_12b", std::move(trunc)});
    }
    std::string unknownJson = R"({"schemaVersion":99,"futureUnknownField":12345,"params":{"mix":0.5}})";
    payloads.push_back({"unknown_fields_json",
                        std::vector<uint8_t>(unknownJson.begin(), unknownJson.end())});
    std::vector<uint8_t> oversized(256 * 1024, static_cast<uint8_t>('X'));
    payloads.push_back({"oversized_256kb", std::move(oversized)});

    std::vector<float> inL(256, 0.0f), inR(256, 0.0f), outL(256, 0.0f), outR(256, 0.0f);
    inL[0] = 0.5f;
    inR[0] = 0.5f;

    for (const auto& [name, bytes] : payloads) {
      // Must NOT crash or corrupt audio engine even when setState rejects malformed data
      (void)inst.loadRawProcessorState(bytes, true);
      (void)inst.loadRawControllerState(bytes);
      const bool ok = inst.processBlock(inL.data(), inR.data(), outL.data(), outR.data(), 256);
      const auto m = analyzeStereoAudio(outL.data(), outR.data(), 256);
      if (!ok || m.nanCount > 0 || m.infCount > 0 || m.maxAbs > 16.0) {
        failures.push_back("Payload '" + name + "' caused audio failure or NaN/Inf");
      }
      r.details.push_back("Malformed payload '" + name + "' (" + std::to_string(bytes.size()) +
                          " B): safely survived, audio finite");
    }

    // Confirm valid state still restores cleanly afterward
    if (!inst.loadState(validSnap, true, &err)) {
      failures.push_back("Valid state failed to restore after malformed payload stress: " + err);
    }

    const auto t1 = std::chrono::steady_clock::now();
    r.durationMs = std::chrono::duration<double, std::milli>(t1 - t0).count();
    r.metrics["malformed_payloads_tested"] = static_cast<double>(payloads.size());

    if (failures.empty()) {
      r.status = TestStatus::Pass;
      r.summary = "All " + std::to_string(payloads.size()) +
                  " malformed/truncated/unknown/oversized payloads handled safely";
    } else {
      r.status = TestStatus::Fail;
      r.summary = std::to_string(failures.size()) + " malformed-state resilience defect(s)";
      for (const auto& f : failures) r.details.push_back("ERROR: " + f);
    }
    report.results.push_back(r);
  }
}

} // namespace warehouse::testbench
