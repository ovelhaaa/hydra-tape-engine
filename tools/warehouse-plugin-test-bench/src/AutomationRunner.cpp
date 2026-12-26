#include "AutomationRunner.h"
#include "PluginInstance.h"
#include "WavWriter.h"

#include "public.sdk/source/vst/hosting/parameterchanges.h"

#include <algorithm>
#include <chrono>
#include <cmath>
#include <random>
#include <vector>

namespace warehouse::testbench {

void AutomationRunner::runAll(
    const RunConfig& config,
    const PluginModuleLoader& loader,
    const PluginProfile& profile,
    TestBenchReport& report) {
  const auto t0 = std::chrono::steady_clock::now();
  TestResult r;
  r.id = "automation.torture_suite";
  r.category = "Automation";
  r.title = "Dense Parameter Automation, >1024-Point Bursts & K-Way Merge Stress";

  PluginInstance inst;
  std::string err;
  std::vector<std::string> failures;
  const double sr = 48000.0;
  const int32_t bs = 512;

  if (!inst.create(loader, err) || !inst.prepare(sr, bs, Steinberg::Vst::kRealtime, &err)) {
    r.status = TestStatus::Fail;
    r.summary = "Instance init failed: " + err;
    report.results.push_back(r);
    return;
  }
  inst.setActive(true);
  inst.setProcessing(true);

  const auto params = profile.expectedParameters();
  std::vector<float> inL, inR;
  generateTestSignal(TestSignalKind::WhiteNoise, sr, static_cast<size_t>(bs), config.seed, inL, inR);
  std::vector<float> outL(static_cast<size_t>(bs), 0.0f);
  std::vector<float> outR(static_cast<size_t>(bs), 0.0f);

  std::mt19937 rng(config.seed ^ 0xA07011A7u);
  std::uniform_real_distribution<double> u01(0.0, 1.0);

  // 1. Sweep EVERY exposed automatable parameter individually (0 -> 1 -> 0 -> default)
  int sweptParams = 0;
  for (const auto& p : params) {
    if (!p.canAutomate) continue;
    Steinberg::Vst::ParameterChanges changes;
    Steinberg::int32 qIdx = 0;
    if (auto* q = changes.addParameterData(p.id, qIdx)) {
      Steinberg::int32 pIdx = 0;
      q->addPoint(0, 0.0, pIdx);
      q->addPoint(bs / 4, 1.0, pIdx);
      q->addPoint(bs / 2, 0.5, pIdx);
      q->addPoint(bs - 1, 0.25, pIdx);
    }
    if (!inst.processBlock(inL.data(), inR.data(), outL.data(), outR.data(), bs, &changes)) {
      failures.push_back("processBlock failed sweeping param ID " + std::to_string(p.id));
    }
    const auto m = analyzeStereoAudio(outL.data(), outR.data(), static_cast<size_t>(bs));
    if (m.nanCount > 0 || m.infCount > 0) {
      failures.push_back("NaN/Inf sweeping param ID " + std::to_string(p.id));
    }
    ++sweptParams;
  }

  // 2. Simultaneous multi-parameter dense ramp + same-sample collisions across all 39 params
  {
    Steinberg::Vst::ParameterChanges changes;
    for (const auto& p : params) {
      if (!p.canAutomate) continue;
      Steinberg::int32 qIdx = 0;
      if (auto* q = changes.addParameterData(p.id, qIdx)) {
        Steinberg::int32 pIdx = 0;
        // Same-sample collision at offset 0 and offset 128 across all parameters
        q->addPoint(0, u01(rng), pIdx);
        q->addPoint(0, u01(rng), pIdx);
        q->addPoint(128, u01(rng), pIdx);
        q->addPoint(128, u01(rng), pIdx);
        q->addPoint(bs - 1, u01(rng), pIdx);
      }
    }
    inst.processBlock(inL.data(), inR.data(), outL.data(), outR.data(), bs, &changes);
    const auto m = analyzeStereoAudio(outL.data(), outR.data(), static_cast<size_t>(bs));
    if (m.nanCount > 0 || m.infCount > 0) {
      failures.push_back("Simultaneous 39-param collision block emitted NaN/Inf");
    }
  }

  // 3. >256 and >1024 automation points in a single audio block (PR #77 K-way cursor merge audit)
  auto runDenseBurst = [&](int totalPoints) -> double {
    Steinberg::Vst::ParameterChanges changes;
    const size_t paramCount = params.size();
    const int ptsPerParam = std::max(1, (totalPoints + static_cast<int>(paramCount) - 1) / static_cast<int>(paramCount));
    int inserted = 0;
    for (size_t i = 0; i < paramCount && inserted < totalPoints; ++i) {
      if (!params[i].canAutomate) continue;
      Steinberg::int32 qIdx = 0;
      if (auto* q = changes.addParameterData(params[i].id, qIdx)) {
        for (int k = 0; k < ptsPerParam && inserted < totalPoints; ++k) {
          const int32_t offset = (k * (bs - 1)) / std::max(1, ptsPerParam - 1);
          Steinberg::int32 pIdx = 0;
          q->addPoint(offset, u01(rng), pIdx);
          ++inserted;
        }
      }
    }

    const auto b0 = std::chrono::steady_clock::now();
    const bool ok = inst.processBlock(inL.data(), inR.data(), outL.data(), outR.data(), bs, &changes);
    const auto b1 = std::chrono::steady_clock::now();
    const double us = std::chrono::duration<double, std::micro>(b1 - b0).count();

    const auto m = analyzeStereoAudio(outL.data(), outR.data(), static_cast<size_t>(bs));
    if (!ok || m.nanCount > 0 || m.infCount > 0) {
      failures.push_back("Dense burst (" + std::to_string(inserted) + " pts/block) failed or emitted NaN/Inf");
    }
    return us;
  };

  const double burst300Us = runDenseBurst(300);
  const double burst1200Us = runDenseBurst(1200);
  const double burst2048Us = (config.runProfile == RunProfile::Quick) ? 0.0 : runDenseBurst(2048);

  // 4. Rapid boolean toggles (bypass, freeze, ping-pong, echo engage) + stopped/bypassed/zero-sample flush
  {
    Steinberg::Vst::ParameterChanges toggleChanges;
    const std::array<uint32_t, 4> boolIds = {
        profile.bypassParamId(), profile.freezeParamId(),
        profile.pingPongParamId(), profile.echoEngageParamId(),
    };
    for (uint32_t id : boolIds) {
      Steinberg::int32 qIdx = 0;
      if (auto* q = toggleChanges.addParameterData(id, qIdx)) {
        for (int s = 0; s < 32; ++s) {
          Steinberg::int32 pIdx = 0;
          q->addPoint((s * bs) / 32, (s % 2 == 0) ? 1.0 : 0.0, pIdx);
        }
      }
    }
    Steinberg::Vst::ProcessContext stoppedCtx{};
    stoppedCtx.sampleRate = sr;
    stoppedCtx.tempo = 120.0;
    stoppedCtx.state = Steinberg::Vst::ProcessContext::kTempoValid; // not playing
    inst.processBlock(inL.data(), inR.data(), outL.data(), outR.data(), bs, &toggleChanges, &stoppedCtx);
    const auto mStopped = analyzeStereoAudio(outL.data(), outR.data(), static_cast<size_t>(bs));
    if (mStopped.nanCount > 0 || mStopped.infCount > 0) {
      failures.push_back("Rapid boolean toggles while transport stopped emitted NaN/Inf");
    }

    // Zero-sample flush with automation points
    Steinberg::Vst::ParameterChanges flushChanges;
    Steinberg::int32 qIdx = 0;
    if (auto* q = flushChanges.addParameterData(profile.mixParamId(), qIdx)) {
      Steinberg::int32 pIdx = 0;
      q->addPoint(0, 0.5, pIdx);
    }
    if (!inst.processZeroSampleFlush(&flushChanges, &stoppedCtx)) {
      failures.push_back("Zero-sample parameter flush returned error");
    }
  }

  // 5. Automation before and immediately after state restore
  {
    PluginStateSnapshot snap;
    inst.saveState(snap);
    inst.loadState(snap, true);
    Steinberg::Vst::ParameterChanges postChanges;
    Steinberg::int32 qIdx = 0;
    if (auto* q = postChanges.addParameterData(profile.feedbackParamId(), qIdx)) {
      Steinberg::int32 pIdx = 0;
      q->addPoint(0, 0.35, pIdx);
      q->addPoint(bs / 2, 0.65, pIdx);
    }
    inst.processBlock(inL.data(), inR.data(), outL.data(), outR.data(), bs, &postChanges);
    const auto m = analyzeStereoAudio(outL.data(), outR.data(), static_cast<size_t>(bs));
    if (m.nanCount > 0 || m.infCount > 0) {
      failures.push_back("Post-state-restore automation emitted NaN/Inf");
    }
  }

  const auto t1 = std::chrono::steady_clock::now();
  r.durationMs = std::chrono::duration<double, std::milli>(t1 - t0).count();
  r.metrics["swept_params"] = static_cast<double>(sweptParams);
  r.metrics["burst_300_pts_us"] = burst300Us;
  r.metrics["burst_1200_pts_us"] = burst1200Us;
  if (burst2048Us > 0.0) r.metrics["burst_2048_pts_us"] = burst2048Us;

  r.details.push_back("Individually swept " + std::to_string(sweptParams) + " automatable parameters");
  r.details.push_back("300-point block time: " + std::to_string(burst300Us) + " us");
  r.details.push_back("1200-point block time (PR #77 K-way merge): " + std::to_string(burst1200Us) + " us");
  if (burst2048Us > 0.0) {
    r.details.push_back("2048-point block time: " + std::to_string(burst2048Us) + " us");
  }

  if (failures.empty()) {
    r.status = TestStatus::Pass;
    r.summary = "All " + std::to_string(sweptParams) +
                " automatable params, collisions, >1024-pt bursts, rapid toggles & flushes passed";
  } else {
    r.status = TestStatus::Fail;
    r.summary = std::to_string(failures.size()) + " automation torture defect(s)";
    for (const auto& f : failures) r.details.push_back("ERROR: " + f);
  }
  report.results.push_back(r);
}

} // namespace warehouse::testbench
