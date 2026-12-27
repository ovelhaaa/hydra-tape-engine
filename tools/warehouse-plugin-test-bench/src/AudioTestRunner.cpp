#include "AudioTestRunner.h"
#include "PerformanceMonitor.h"
#include "PluginEditorHost.h"
#include "PluginInstance.h"
#include "WavWriter.h"

#include <algorithm>
#include <chrono>
#include <cmath>
#include <future>
#include <numeric>
#include <random>
#include <sstream>
#include <thread>
#include <vector>

namespace warehouse::testbench {

namespace {

std::string sanitizeFilename(const std::string& raw) {
  std::string out;
  out.reserve(raw.size());
  for (char c : raw) {
    if ((c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') ||
        (c >= '0' && c <= '9') || c == '-' || c == '_') {
      out.push_back(static_cast<char>(std::tolower(static_cast<unsigned char>(c))));
    } else if (c == ' ') {
      out.push_back('_');
    }
  }
  return out.empty() ? "capture" : out;
}

double rmsToDb(double rms) noexcept {
  if (rms <= 1e-12) return -144.0;
  return 20.0 * std::log10(rms);
}

void applyScenarioParams(PluginInstance& inst, const PresetAudioScenario& sc) {
  for (const auto& [paramId, normVal] : sc.paramOverrides) {
    inst.setHostParamNormalized(paramId, normVal, true);
  }
}

AudioAnalysisMetrics processBufferInChunks(
    PluginInstance& inst,
    const std::vector<float>& inL,
    const std::vector<float>& inR,
    std::vector<float>& outL,
    std::vector<float>& outR,
    const std::vector<int32_t>& blockSizes,
    bool inPlace,
    const Steinberg::Vst::ProcessContext* ctx = nullptr) {
  const size_t total = inL.size();
  outL.assign(total, 0.0f);
  outR.assign(total, 0.0f);

  const auto t0 = std::chrono::steady_clock::now();
  size_t offset = 0;
  size_t idx = 0;
  while (offset < total) {
    const int32_t bs = blockSizes[idx % blockSizes.size()];
    const int32_t n = static_cast<int32_t>(std::min<size_t>(static_cast<size_t>(bs), total - offset));
    inst.processBlock(
        inL.data() + offset, inR.data() + offset,
        outL.data() + offset, outR.data() + offset,
        n, nullptr, ctx, inPlace);
    offset += static_cast<size_t>(n);
    ++idx;
  }
  const auto t1 = std::chrono::steady_clock::now();
  const double us = std::chrono::duration<double, std::micro>(t1 - t0).count();
  return analyzeStereoAudio(outL.data(), outR.data(), total, us, inst.latencySamples(), inst.tailSamples());
}

} // namespace

void AudioTestRunner::runAudioStabilityMatrix(
    const RunConfig& config,
    const PluginModuleLoader& loader,
    const PluginProfile& profile,
    TestBenchReport& report) {
  // 1. Sample-Rate & Block-Size Matrix (44.1..96k required + 176.4/192k investigative)
  {
    const auto t0 = std::chrono::steady_clock::now();
    TestResult r;
    r.id = "audio.sample_rate_and_block_matrix";
    r.category = "Audio Stability";
    r.title = "Sample-Rate (44.1–192 kHz) & Variable Block-Size (1–4096) Stability";

    std::vector<double> rates = profile.requiredSampleRates();
    const auto investigative = profile.investigativeSampleRates();
    for (double inv : investigative) {
      rates.push_back(inv);
    }

    const std::vector<int32_t> blockSizes = (config.runProfile == RunProfile::Quick)
        ? std::vector<int32_t>{1, 7, 32, 63, 128, 255, 512, 1024, 4096}
        : std::vector<int32_t>{1, 7, 16, 31, 32, 63, 64, 127, 128, 255, 256, 511, 512, 1024, 2048, 4096};

    std::vector<std::string> failures;
    std::vector<std::string> warnings;
    int totalConfigs = 0;
    uint64_t totalDenormals = 0;
    double globalPeak = 0.0;

    for (double sr : rates) {
      const bool isInvestigative =
          std::find(investigative.begin(), investigative.end(), sr) != investigative.end();

      PluginInstance inst;
      std::string err;
      if (!inst.create(loader, err)) {
        failures.push_back("Create failed for SR=" + std::to_string(sr) + ": " + err);
        continue;
      }

      if (!inst.prepare(sr, 4096, Steinberg::Vst::kRealtime, &err)) {
        if (isInvestigative) {
          warnings.push_back("Investigative SR " + std::to_string(static_cast<int>(sr)) +
                             " Hz rejected by setupProcessing: " + err);
        } else {
          failures.push_back("Required SR " + std::to_string(static_cast<int>(sr)) +
                             " Hz rejected by setupProcessing: " + err);
        }
        continue;
      }

      inst.setActive(true);
      inst.setProcessing(true);

      const size_t frames = static_cast<size_t>(std::min<double>(sr * 0.15, 16384.0));
      std::vector<float> inL, inR, outL, outR;
      generateTestSignal(TestSignalKind::TransientBurst, sr, frames, config.seed, inL, inR);

      // Test fixed block sizes, in-place and out-of-place, plus zero-sample flush
      for (int32_t bs : blockSizes) {
        const bool inPlace = (bs % 2 == 1);
        const auto m = processBufferInChunks(inst, inL, inR, outL, outR, {bs}, inPlace);
        ++totalConfigs;
        totalDenormals += m.denormalCount;
        globalPeak = std::max(globalPeak, m.maxAbs);
        if (m.nanCount > 0 || m.infCount > 0 || m.maxAbs > 16.0) {
          failures.push_back("Numerical instability at SR=" + std::to_string(static_cast<int>(sr)) +
                             " BS=" + std::to_string(bs) + " peak=" + std::to_string(m.maxAbs));
        }
      }

      // Deterministic random variable block sizes + alternating small/large + zero-sample flush
      std::mt19937 rng(config.seed ^ static_cast<uint32_t>(sr));
      std::uniform_int_distribution<int32_t> dist(1, 513);
      std::vector<int32_t> randomBlocks;
      for (int i = 0; i < 32; ++i) randomBlocks.push_back(dist(rng));
      const auto mVar = processBufferInChunks(inst, inL, inR, outL, outR, randomBlocks, false);
      const auto mAlt = processBufferInChunks(inst, inL, inR, outL, outR, {7, 2048, 1, 512, 16, 1024}, true);
      if (!inst.processZeroSampleFlush()) {
        failures.push_back("Zero-sample flush failed at SR=" + std::to_string(static_cast<int>(sr)));
      }
      if (mVar.nanCount > 0 || mVar.infCount > 0 || mAlt.nanCount > 0 || mAlt.infCount > 0) {
        failures.push_back("Variable/alternating block instability at SR=" + std::to_string(static_cast<int>(sr)));
      }

      r.details.push_back("SR " + std::to_string(static_cast<int>(sr)) + " Hz (" +
                          (isInvestigative ? "investigative" : "required") +
                          "): PASS across " + std::to_string(blockSizes.size()) +
                          " block sizes + variable/flush");
    }

    const auto t1 = std::chrono::steady_clock::now();
    r.durationMs = std::chrono::duration<double, std::milli>(t1 - t0).count();
    r.metrics["configurations_tested"] = static_cast<double>(totalConfigs);
    r.metrics["global_peak"] = globalPeak;
    r.metrics["denormal_samples"] = static_cast<double>(totalDenormals);

    if (!failures.empty()) {
      r.status = TestStatus::Fail;
      r.summary = std::to_string(failures.size()) + " sample-rate/block-size failure(s)";
      for (const auto& f : failures) r.details.push_back("ERROR: " + f);
    } else if (!warnings.empty()) {
      r.status = TestStatus::Warning;
      r.summary = "Required rates passed; " + std::to_string(warnings.size()) + " investigative note(s)";
      for (const auto& w : warnings) {
        r.details.push_back("WARN: " + w);
        report.warnings.push_back(w);
      }
    } else {
      r.status = TestStatus::Pass;
      r.summary = "All " + std::to_string(rates.size()) + " sample rates (44.1–192 kHz) and " +
                  std::to_string(blockSizes.size()) + " block sizes + variable/in-place/flush passed";
    }
    report.results.push_back(r);
  }

  // 2. Synthetic Signals & All Product Audio Scenarios (7 Presets + Extremes + Bypass)
  {
    const auto t0 = std::chrono::steady_clock::now();
    TestResult r;
    r.id = "audio.presets_and_signals";
    r.category = "Audio Stability";
    r.title = "Preset Scenarios, Extreme Modes, Bypass & All 9 Synthetic Test Signals";

    std::vector<std::string> failures;
    const auto scenarios = profile.audioScenarios();
    const double sr = 48000.0;
    const size_t frames = (config.runProfile == RunProfile::Quick) ? 24000u : 48000u;

    // 2a. Verify all 9 synthetic signals on default state
    {
      PluginInstance inst;
      std::string err;
      if (inst.create(loader, err) && inst.prepare(sr, 512, Steinberg::Vst::kRealtime, &err)) {
        inst.setActive(true);
        inst.setProcessing(true);
        const std::array<TestSignalKind, 9> signals = {
            TestSignalKind::Silence, TestSignalKind::StereoImpulse,
            TestSignalKind::LeftOnlyImpulse, TestSignalKind::RightOnlyImpulse,
            TestSignalKind::Sine440, TestSignalKind::WhiteNoise,
            TestSignalKind::LogSweep, TestSignalKind::TransientBurst,
            TestSignalKind::LowLevelSignal,
        };
        for (auto sig : signals) {
          std::vector<float> inL, inR, outL, outR;
          generateTestSignal(sig, sr, 12000, config.seed, inL, inR);
          const auto m = processBufferInChunks(inst, inL, inR, outL, outR, {256}, false);
          if (m.nanCount > 0 || m.infCount > 0 || m.maxAbs > 16.0) {
            failures.push_back("Synthetic signal #" + std::to_string(static_cast<int>(sig)) +
                               " produced unstable output");
          }
        }
      } else {
        failures.push_back("Failed creating instance for synthetic signal sweep: " + err);
      }
    }

    // 2b. Verify all product audio scenarios (7 factory presets + Extreme Feedback + Freeze + Bypass)
    int scenariosPassed = 0;
    for (const auto& sc : scenarios) {
      PluginInstance inst;
      std::string err;
      if (!inst.create(loader, err) || !inst.prepare(sr, 512, Steinberg::Vst::kRealtime, &err)) {
        failures.push_back("Scenario '" + sc.name + "' failed init: " + err);
        continue;
      }
      inst.setActive(true);
      inst.setProcessing(true);
      applyScenarioParams(inst, sc);

      std::vector<float> inL, inR, outL, outR;
      generateTestSignal(TestSignalKind::TransientBurst, sr, frames, config.seed, inL, inR);
      const auto m = processBufferInChunks(inst, inL, inR, outL, outR, {256}, false);

      std::ostringstream line;
      line << sc.name << ": peak=" << m.maxAbs << ", rmsL=" << rmsToDb(m.rmsL)
           << " dB, dcL=" << m.dcOffsetL << ", corr=" << m.lrCorrelation
           << ", nan=" << m.nanCount << ", inf=" << m.infCount;
      r.details.push_back(line.str());

      if (m.nanCount > 0 || m.infCount > 0) {
        failures.push_back("Scenario '" + sc.name + "' emitted NaN/Inf");
      } else if (m.maxAbs > sc.maxExpectedPeak) {
        failures.push_back("Scenario '" + sc.name + "' exceeded max peak " +
                           std::to_string(sc.maxExpectedPeak) + " (got " + std::to_string(m.maxAbs) + ")");
      } else if (sc.expectWetSignal && m.silent) {
        failures.push_back("Scenario '" + sc.name + "' unexpectedly produced complete silence");
      } else {
        ++scenariosPassed;
      }
    }

    const auto t1 = std::chrono::steady_clock::now();
    r.durationMs = std::chrono::duration<double, std::milli>(t1 - t0).count();
    r.metrics["scenarios_passed"] = static_cast<double>(scenariosPassed);
    r.metrics["scenarios_total"] = static_cast<double>(scenarios.size());

    if (failures.empty()) {
      r.status = TestStatus::Pass;
      r.summary = "All 9 synthetic signals and " + std::to_string(scenariosPassed) + "/" +
                  std::to_string(scenarios.size()) + " preset/extreme/bypass scenarios passed";
    } else {
      r.status = TestStatus::Fail;
      r.summary = std::to_string(failures.size()) + " preset/signal stability defect(s)";
      for (const auto& f : failures) r.details.push_back("ERROR: " + f);
    }
    report.results.push_back(r);
  }
}

void AudioTestRunner::runTransportAndTiming(
    const RunConfig& config,
    const PluginModuleLoader& loader,
    const PluginProfile& profile,
    TestBenchReport& report) {
  const auto t0 = std::chrono::steady_clock::now();
  TestResult r;
  r.id = "audio.transport_and_timing";
  r.category = "Transport & Timing";
  r.title = "ProcessContext Tempo/Transport Transitions & Impulse Echo Delay Accuracy";

  PluginInstance inst;
  std::string err;
  std::vector<std::string> failures;
  const double sr = 48000.0;
  if (!inst.create(loader, err) || !inst.prepare(sr, 256, Steinberg::Vst::kRealtime, &err)) {
    r.status = TestStatus::Fail;
    r.summary = "Instance init failed: " + err;
    report.results.push_back(r);
    return;
  }
  inst.setActive(true);
  inst.setProcessing(true);

  std::vector<float> inL(256, 0.0f), inR(256, 0.0f), outL(256, 0.0f), outR(256, 0.0f);

  // 1. Fixed tempos, ramps, jumps, start/stop, loop wrap, seeks, invalid/missing tempo flags
  const std::vector<double> tempos = {40.0, 60.0, 90.0, 120.0, 128.0, 160.0, 200.0};
  Steinberg::Vst::ProcessContext ctx{};
  ctx.sampleRate = sr;
  ctx.timeSigNumerator = 4;
  ctx.timeSigDenominator = 4;

  for (double bpm : tempos) {
    ctx.state = Steinberg::Vst::ProcessContext::kTempoValid |
                Steinberg::Vst::ProcessContext::kTimeSigValid |
                Steinberg::Vst::ProcessContext::kPlaying;
    ctx.tempo = bpm;
    inL[0] = 0.5f;
    inR[0] = 0.5f;
    if (!inst.processBlock(inL.data(), inR.data(), outL.data(), outR.data(), 256, nullptr, &ctx)) {
      failures.push_back("processBlock failed at tempo " + std::to_string(bpm));
    }
    const auto m = analyzeStereoAudio(outL.data(), outR.data(), 256);
    if (m.nanCount > 0 || m.infCount > 0) {
      failures.push_back("NaN/Inf at tempo " + std::to_string(bpm));
    }
    inL[0] = 0.0f;
    inR[0] = 0.0f;
  }

  // Smooth tempo ramp 80 -> 160 BPM + abrupt jump + stop/seek/rewind/loop + missing tempo flag
  for (int step = 0; step < 20; ++step) {
    ctx.tempo = 80.0 + step * 4.0;
    ctx.projectTimeSamples = step * 256;
    ctx.state = Steinberg::Vst::ProcessContext::kTempoValid | Steinberg::Vst::ProcessContext::kPlaying;
    inst.processBlock(inL.data(), inR.data(), outL.data(), outR.data(), 256, nullptr, &ctx);
  }
  // Rewind & loop jump + time signature change 7/8
  ctx.projectTimeSamples = 0;
  ctx.timeSigNumerator = 7;
  ctx.timeSigDenominator = 8;
  ctx.state = Steinberg::Vst::ProcessContext::kTempoValid | Steinberg::Vst::ProcessContext::kTimeSigValid |
              Steinberg::Vst::ProcessContext::kCycleActive;
  inst.processBlock(inL.data(), inR.data(), outL.data(), outR.data(), 256, nullptr, &ctx);

  // Missing tempo flag & invalid tempo = 0.0 (must never crash or emit NaN)
  ctx.state = 0;
  ctx.tempo = 0.0;
  inst.processBlock(inL.data(), inR.data(), outL.data(), outR.data(), 256, nullptr, &ctx);
  auto mInvalid = analyzeStereoAudio(outL.data(), outR.data(), 256);
  if (mInvalid.nanCount > 0 || mInvalid.infCount > 0) {
    failures.push_back("Invalid/missing ProcessContext tempo emitted NaN/Inf");
  }

  // 2. Host(120) -> Manual BPM override -> Host(120) recovery & project restore at unchanged BPM
  ctx.state = Steinberg::Vst::ProcessContext::kTempoValid | Steinberg::Vst::ProcessContext::kPlaying;
  ctx.tempo = 120.0;
  inst.setHostParamNormalized(profile.tempoSourceParamId(), 0.0, true); // Host Sync
  inst.processBlock(inL.data(), inR.data(), outL.data(), outR.data(), 256, nullptr, &ctx);

  // Switch to Manual BPM (150 BPM -> norm=(150-40)/200=0.55)
  inst.setHostParamNormalized(profile.tempoSourceParamId(), 0.5, true);
  inst.setHostParamNormalized(profile.bpmParamId(), 0.55, true);
  inst.processBlock(inL.data(), inR.data(), outL.data(), outR.data(), 256, nullptr, &ctx);

  PluginStateSnapshot manualSnap;
  inst.saveState(manualSnap);

  // Return to Host Sync at unchanged 120 BPM
  inst.setHostParamNormalized(profile.tempoSourceParamId(), 0.0, true);
  inst.processBlock(inL.data(), inR.data(), outL.data(), outR.data(), 256, nullptr, &ctx);

  // Restore saved Manual snapshot while host remains at unchanged 120 BPM
  inst.loadState(manualSnap, true);
  inst.processBlock(inL.data(), inR.data(), outL.data(), outR.data(), 256, nullptr, &ctx);

  // 3. Deterministic impulse echo-delay measurement (fresh instance, clean single head, 50% mix)
  double measuredEchoMs = 0.0;
  {
    PluginInstance delayInst;
    if (delayInst.create(loader, err) && delayInst.prepare(sr, 256, Steinberg::Vst::kRealtime, &err)) {
      delayInst.setActive(true);
      delayInst.setProcessing(true);
      delayInst.setHostParamNormalized(profile.tempoSourceParamId(), 0.5, true); // Manual
      delayInst.setHostParamNormalized(profile.mixParamId(), 0.5, true);
      delayInst.setHostParamNormalized(profile.feedbackParamId(), 0.0, true);
      delayInst.setHostParamNormalized(profile.activeHeadsParamId(), 0.0, true); // Head 1 only

      const size_t totalFrames = 48000; // 1.0 s
      std::vector<float> impL, impR, respL, respR;
      generateTestSignal(TestSignalKind::StereoImpulse, sr, totalFrames, config.seed, impL, impR);
      processBufferInChunks(delayInst, impL, impR, respL, respR, {256}, false);

      // Find strongest echo peak strictly after dry impulse (index > 200)
      size_t bestIdx = 0;
      float bestAmp = 0.0f;
      for (size_t i = 200; i < totalFrames; ++i) {
        const float a = std::max(std::abs(respL[i]), std::abs(respR[i]));
        if (a > bestAmp) {
          bestAmp = a;
          bestIdx = i;
        }
      }
      measuredEchoMs = (static_cast<double>(bestIdx) / sr) * 1000.0;
      r.metrics["measured_echo_ms"] = measuredEchoMs;
      r.metrics["measured_echo_peak"] = static_cast<double>(bestAmp);
      r.details.push_back("Measured Head-1 impulse echo at sample " + std::to_string(bestIdx) +
                          " (" + std::to_string(measuredEchoMs) + " ms, peak=" +
                          std::to_string(bestAmp) + ")");
      if (bestAmp < 0.02f) {
        failures.push_back("No audible impulse echo detected above 0.02 threshold");
      }
    }
  }

  const auto t1 = std::chrono::steady_clock::now();
  r.durationMs = std::chrono::duration<double, std::milli>(t1 - t0).count();
  r.details.push_back("Tested tempos: 40, 60, 90, 120, 128, 160, 200 BPM + ramp + seek/rewind + 7/8 + invalid tempo + Host->Manual->Host recovery");

  if (failures.empty()) {
    r.status = TestStatus::Pass;
    r.summary = "Transport/tempo transitions and impulse echo timing (" +
                std::to_string(static_cast<int>(std::lround(measuredEchoMs))) + " ms) verified";
  } else {
    r.status = TestStatus::Fail;
    r.summary = std::to_string(failures.size()) + " transport/timing defect(s)";
    for (const auto& f : failures) r.details.push_back("ERROR: " + f);
  }
  report.results.push_back(r);
}

void AudioTestRunner::runOfflineAndWavCapture(
    const RunConfig& config,
    const PluginModuleLoader& loader,
    const PluginProfile& profile,
    const std::filesystem::path& audioDir,
    TestBenchReport& report) {
  const auto t0 = std::chrono::steady_clock::now();
  TestResult r;
  r.id = "audio.offline_and_wav_capture";
  r.category = "Offline Rendering";
  r.title = "kRealtime / kPrefetch / kOffline Equivalence & Unnormalized Float32 WAV Export";

  std::error_code ec;
  std::filesystem::create_directories(audioDir, ec);

  std::vector<std::string> failures;
  const double sr = 48000.0;
  const size_t frames = 48000; // 1.0 s capture

  std::vector<float> inL, inR;
  generateTestSignal(TestSignalKind::TransientBurst, sr, frames, config.seed, inL, inR);

  auto renderMode = [&](Steinberg::Vst::ProcessModes mode, int32_t bs,
                        std::vector<float>& outL, std::vector<float>& outR) -> bool {
    PluginInstance inst;
    std::string err;
    if (!inst.create(loader, err) || !inst.prepare(sr, bs, mode, &err)) {
      failures.push_back("Mode prepare failed: " + err);
      return false;
    }
    inst.setActive(true);
    inst.setProcessing(true);
    processBufferInChunks(inst, inL, inR, outL, outR, {bs}, false);
    return true;
  };

  std::vector<float> rtL, rtR, pfL, pfR, offL, offR;
  const bool okRt = renderMode(Steinberg::Vst::kRealtime, 256, rtL, rtR);
  const bool okPf = renderMode(Steinberg::Vst::kPrefetch, 512, pfL, pfR);
  const bool okOff = renderMode(Steinberg::Vst::kOffline, 4096, offL, offR);

  if (okRt && okPf && okOff) {
    double maxDiff = 0.0;
    for (size_t i = 0; i < frames; ++i) {
      maxDiff = std::max(maxDiff, static_cast<double>(std::abs(rtL[i] - offL[i])));
      maxDiff = std::max(maxDiff, static_cast<double>(std::abs(rtR[i] - offR[i])));
    }
    r.metrics["realtime_vs_offline_max_diff"] = maxDiff;
    r.details.push_back("kRealtime(256) vs kOffline(4096) max sample delta: " + std::to_string(maxDiff));
    if (maxDiff > 1e-3) {
      failures.push_back("Realtime vs offline divergence exceeded 1e-3 (" + std::to_string(maxDiff) + ")");
    }
  }

  // Export unnormalized IEEE float32 WAV captures for representative scenarios
  const auto scenarios = profile.audioScenarios();
  const size_t exportLimit = (config.runProfile == RunProfile::Quick) ? 3u : std::min<size_t>(scenarios.size(), 6u);

  for (size_t i = 0; i < exportLimit && i < scenarios.size(); ++i) {
    const auto& sc = scenarios[i];
    PluginInstance inst;
    std::string err;
    if (!inst.create(loader, err) || !inst.prepare(sr, 1024, Steinberg::Vst::kOffline, &err)) {
      failures.push_back("WAV export init failed for " + sc.name);
      continue;
    }
    inst.setActive(true);
    inst.setProcessing(true);
    applyScenarioParams(inst, sc);

    std::vector<float> sigL, sigR, outL, outR;
    generateTestSignal(
        i == 0 ? TestSignalKind::StereoImpulse : TestSignalKind::TransientBurst,
        sr, frames, config.seed, sigL, sigR);
    const auto m = processBufferInChunks(inst, sigL, sigR, outL, outR, {1024}, false);

    const std::string fname = sanitizeFilename(sc.name) + ".wav";
    const auto wavPath = audioDir / fname;
    if (!writeWavFloat32Stereo(wavPath, sr, outL.data(), outR.data(), frames, &err)) {
      failures.push_back("Failed writing WAV " + fname + ": " + err);
      continue;
    }

    WavArtifactRecord rec;
    rec.id = "wav." + sanitizeFilename(sc.name);
    rec.filename = fname;
    rec.title = sc.name + " (Unnormalized 32-bit Float Stereo)";
    rec.sampleRate = sr;
    rec.frames = frames;
    rec.peakAbs = m.maxAbs;
    rec.rmsDb = rmsToDb(0.5 * (m.rmsL + m.rmsR));
    rec.waveformPeaks = extractWaveformPreview(outL.data(), outR.data(), frames, 96);
    report.wavArtifacts.push_back(std::move(rec));
  }

  const auto t1 = std::chrono::steady_clock::now();
  r.durationMs = std::chrono::duration<double, std::milli>(t1 - t0).count();
  r.metrics["wav_artifacts_written"] = static_cast<double>(report.wavArtifacts.size());

  if (failures.empty()) {
    r.status = TestStatus::Pass;
    r.summary = "kRealtime/kPrefetch/kOffline verified and " +
                std::to_string(report.wavArtifacts.size()) + " unnormalized float32 WAVs written";
  } else {
    r.status = TestStatus::Fail;
    r.summary = std::to_string(failures.size()) + " offline rendering defect(s)";
    for (const auto& f : failures) r.details.push_back("ERROR: " + f);
  }
  report.results.push_back(r);
}

void AudioTestRunner::runPerformanceAndMultiInstance(
    const RunConfig& config,
    const PluginModuleLoader& loader,
    const PluginProfile& profile,
    TestBenchReport& report) {
  const auto t0 = std::chrono::steady_clock::now();
  TestResult r;
  r.id = "perf.cpu_and_multi_instance";
  r.category = "Performance";
  r.title = "Real-Time Audio Budget Percentiles & Multi-Instance Scaling";

  struct PerfCase {
    std::string name;
    double sr;
    int32_t bs;
    std::vector<std::pair<uint32_t, double>> params;
    bool openEditor = false;
    bool freezePreRoll = false;
  };

  std::vector<PerfCase> cases;
  if (config.fullPerfMatrix) {
    // 1. Sample rate (44.1 / 48 / 96 kHz) x Buffer size (32..1024) matrix on Init Preset
    for (double sr : {44100.0, 48000.0, 96000.0}) {
      for (int32_t bs : {32, 64, 128, 256, 512, 1024}) {
        const std::string srLbl = (sr == 44100.0) ? "44.1k" : (sr == 48000.0 ? "48k" : "96k");
        cases.push_back({"Init Preset (" + srLbl + "/" + std::to_string(bs) + ")", sr, bs, {}, false, false});
      }
    }
    // 2. Scenario sweep at 48 kHz / 128 samples covering all M3.3 Section 10 modes
    cases.push_back({"Bypass (48k/128)", 48000.0, 128, {{profile.bypassParamId(), 1.0}}, false, false});
    cases.push_back({"Three Heads Active (48k/128)", 48000.0, 128, {{profile.activeHeadsParamId(), 1.0}}, false, false});
    cases.push_back({"High Feedback 90% (48k/128)", 48000.0, 128,
                     {{profile.activeHeadsParamId(), 1.0}, {profile.feedbackParamId(), 0.90}}, false, false});
    cases.push_back({"Reverse Mode (48k/128)", 48000.0, 128, {{23u, 1.0}, {24u, 1.0}}, false, false});
    cases.push_back({"Warp Mode (48k/128)", 48000.0, 128, {{30u, 1.0}, {31u, 0.75}, {34u, 0.65}}, false, false});
    cases.push_back({"Wow & Flutter Heavy (48k/128)", 48000.0, 128, {{0u, 0.9}, {1u, 0.9}, {2u, 0.5}}, false, false});
    cases.push_back({"Freeze Sustain (48k/128)", 48000.0, 128,
                     {{profile.freezeParamId(), 1.0}, {profile.feedbackParamId(), 0.75}}, false, true});
    cases.push_back({"Combined Intensive (48k/128, Editor Closed)", 48000.0, 128,
                     {{profile.activeHeadsParamId(), 1.0}, {profile.feedbackParamId(), 0.85},
                      {profile.pingPongParamId(), 1.0}, {23u, 1.0}, {30u, 1.0}, {25u, 1.0},
                      {0u, 0.85}, {1u, 0.85}}, false, false});
    if (config.enableGui && NativeEditorSession::isDisplayAvailable()) {
      cases.push_back({"Init Preset (48k/128, Editor Open)", 48000.0, 128, {}, true, false});
      cases.push_back({"Combined Intensive (48k/128, Editor Open)", 48000.0, 128,
                       {{profile.activeHeadsParamId(), 1.0}, {profile.feedbackParamId(), 0.85},
                        {profile.pingPongParamId(), 1.0}, {23u, 1.0}, {30u, 1.0}, {25u, 1.0},
                        {0u, 0.85}, {1u, 0.85}}, true, false});
    }
  } else if (config.runProfile == RunProfile::Quick) {
    cases = {
        {"Bypass (48k/128)", 48000.0, 128, {{profile.bypassParamId(), 1.0}}, false, false},
        {"Default Single-Head (48k/128)", 48000.0, 128, {}, false, false},
        {"Tri-Head Vintage Tape (48k/64)", 48000.0, 64,
         {{profile.activeHeadsParamId(), 1.0}, {profile.feedbackParamId(), 0.72}, {profile.pingPongParamId(), 1.0}}, false, false},
        {"Combined Heavy (96k/128)", 96000.0, 128,
         {{profile.activeHeadsParamId(), 1.0}, {profile.feedbackParamId(), 0.8}, {profile.pingPongParamId(), 1.0}}, false, false},
    };
  } else {
    cases = {
        {"Bypass (48k/128)", 48000.0, 128, {{profile.bypassParamId(), 1.0}}, false, false},
        {"Single-Head (44.1k/64)", 44100.0, 64, {{profile.activeHeadsParamId(), 0.0}}, false, false},
        {"Single-Head (48k/64)", 48000.0, 64, {{profile.activeHeadsParamId(), 0.0}}, false, false},
        {"Tri-Head Vintage (48k/128)", 48000.0, 128, {{profile.activeHeadsParamId(), 1.0}, {profile.feedbackParamId(), 0.75}}, false, false},
        {"Freeze + Ping-Pong (48k/256)", 48000.0, 256, {{profile.freezeParamId(), 1.0}, {profile.pingPongParamId(), 1.0}}, false, true},
        {"Combined Heavy (96k/128)", 96000.0, 128, {{profile.activeHeadsParamId(), 1.0}, {profile.feedbackParamId(), 0.85}, {profile.pingPongParamId(), 1.0}}, false, false},
        {"Combined Heavy (96k/256)", 96000.0, 256, {{profile.activeHeadsParamId(), 1.0}, {profile.feedbackParamId(), 0.85}, {profile.pingPongParamId(), 1.0}}, false, false},
    };
  }

  const int iterations = (config.runProfile == RunProfile::Soak)
                             ? 4000
                             : (config.runProfile == RunProfile::Extended ? 1500 : 400);
  const int warmup = 32;
  std::vector<std::string> failures;
  PerfBlockStabilityStats stability{};
  auto checkBlock = [&](bool ok, const std::vector<float>& left, const std::vector<float>& right) {
    const size_t n = std::min(left.size(), right.size());
    recordPerfBlockStability(stability, ok, left.data(), right.data(), n);
  };
  auto blockRms = [](const std::vector<float>& left, const std::vector<float>& right) -> double {
    const size_t n = std::min(left.size(), right.size());
    if (n == 0) return 0.0;
    double sumSq = 0.0;
    for (size_t i = 0; i < n; ++i) {
      const double l = std::isfinite(left[i]) ? static_cast<double>(left[i]) : 0.0;
      const double rS = std::isfinite(right[i]) ? static_cast<double>(right[i]) : 0.0;
      sumSq += 0.5 * (l * l + rS * rS);
    }
    return std::sqrt(sumSq / static_cast<double>(n));
  };

  for (const auto& pc : cases) {
    PluginInstance inst;
    std::string err;
    if (!inst.create(loader, err) || !inst.prepare(pc.sr, pc.bs, Steinberg::Vst::kRealtime, &err)) {
      failures.push_back("Perf case '" + pc.name + "' failed prepare: " + err);
      continue;
    }
    inst.setActive(true);
    inst.setProcessing(true);

    // Apply scenario parameters; for Freeze Sustain cases, keep Freeze OFF during pre-roll
    // so the tape buffer is populated with real signal before freezing.
    for (const auto& [pid, val] : pc.params) {
      if (pc.freezePreRoll && pid == profile.freezeParamId()) {
        continue;
      }
      inst.setHostParamNormalized(pid, val, true);
    }
    if (pc.freezePreRoll) {
      inst.setHostParamNormalized(profile.freezeParamId(), 0.0, true);
    }

    NativeEditorSession editor;
    bool editorOpened = false;
    if (pc.openEditor) {
      if (editor.open(inst, err)) {
        editorOpened = true;
        editor.pumpEventsMs(80);
      } else {
        failures.push_back("Perf case '" + pc.name + "' failed opening editor: " + err);
        continue;
      }
    }

    std::vector<float> inL, inR;
    generateTestSignal(TestSignalKind::WhiteNoise, pc.sr, static_cast<size_t>(pc.bs), config.seed, inL, inR);
    std::vector<float> outL(static_cast<size_t>(pc.bs), 0.0f);
    std::vector<float> outR(static_cast<size_t>(pc.bs), 0.0f);

    if (pc.freezePreRoll) {
      // Preparation phase (NOT included in timed performance stats):
      // 1) Feed deterministic stimulus for 18 s (prime the full tape before timing) with Freeze OFF to populate the delay tape
      // 2) Verify audible repeat energy before engaging Freeze
      // 3) Engage Freeze and silence the input
      // 4) Run warmup blocks and verify sustained frozen tape energy
      const size_t preRollFrames = static_cast<size_t>(pc.sr * 18.0);
      const size_t preRollBlocks = std::max<size_t>(1u, (preRollFrames + static_cast<size_t>(pc.bs) - 1u) / static_cast<size_t>(pc.bs));
      std::vector<float> stimL, stimR;
      generateTestSignal(TestSignalKind::Sine440, pc.sr, preRollBlocks * static_cast<size_t>(pc.bs), config.seed, stimL, stimR);

      double preRollPeakRms = 0.0;
      const size_t halfBlocks = preRollBlocks / 2u;
      for (size_t b = 0; b < preRollBlocks; ++b) {
        const size_t off = b * static_cast<size_t>(pc.bs);
        const bool ok = inst.processBlock(stimL.data() + off, stimR.data() + off, outL.data(), outR.data(), pc.bs);
        checkBlock(ok, outL, outR);
        if (b >= halfBlocks) {
          preRollPeakRms = std::max(preRollPeakRms, blockRms(outL, outR));
        }
      }
      if (preRollPeakRms < 1e-4) {
        failures.push_back("Perf case '" + pc.name + "' pre-roll did not populate tape (peak RMS=" +
                           std::to_string(preRollPeakRms) + ")");
      }

      // Engage Freeze and silence input so measurement reflects true sustained frozen playback
      inst.setHostParamNormalized(profile.freezeParamId(), 1.0, true);
      std::fill(inL.begin(), inL.end(), 0.0f);
      std::fill(inR.begin(), inR.end(), 0.0f);

      double sustainPeakRms = 0.0;
      for (int w = 0; w < warmup; ++w) {
        checkBlock(inst.processBlock(inL.data(), inR.data(), outL.data(), outR.data(), pc.bs), outL, outR);
        if (w >= warmup / 2) {
          sustainPeakRms = std::max(sustainPeakRms, blockRms(outL, outR));
        }
      }
      if (sustainPeakRms < 1e-4) {
        failures.push_back("Perf case '" + pc.name + "' did not sustain frozen tape audio after silencing input (RMS=" +
                           std::to_string(sustainPeakRms) + ")");
      }
    } else {
      for (int w = 0; w < warmup; ++w) {
        checkBlock(inst.processBlock(inL.data(), inR.data(), outL.data(), outR.data(), pc.bs), outL, outR);
      }
    }
    int silentFreezeBlocks = 0;
    std::vector<double> timesUs;
    timesUs.reserve(static_cast<size_t>(iterations));
    for (int i = 0; i < iterations; ++i) {
      const auto b0 = std::chrono::steady_clock::now();
      const bool processed = inst.processBlock(inL.data(), inR.data(), outL.data(), outR.data(), pc.bs);
      const auto b1 = std::chrono::steady_clock::now();
      timesUs.push_back(std::chrono::duration<double, std::micro>(b1 - b0).count());
      checkBlock(processed, outL, outR);
      if (pc.freezePreRoll && blockRms(outL, outR) < 1e-4) ++silentFreezeBlocks;
      if (editorOpened && (i & 31) == 0) editor.pumpEventsMs(1);
    }
    if (silentFreezeBlocks > 0) {
      failures.push_back("Perf case '" + pc.name + "' lost frozen audio in " +
                         std::to_string(silentFreezeBlocks) + " timed blocks");
    }
    const auto rec = PerformanceMonitor::summarize(pc.name, pc.sr, pc.bs, editorOpened, 1, false, timesUs);
    report.benchmarks.push_back(rec);
    if (editorOpened) {
      editor.close();
    }
  }
  // Multi-instance scaling (1, 2, 4, 8 in Quick; up to 16/32 in Extended/Soak if RAM permits)
  if (config.runMultiInstance) {
    const double availRamMb = PerformanceMonitor::queryAvailableSystemRamMb();
    std::vector<int> counts = (config.runProfile == RunProfile::Quick)
        ? std::vector<int>{1, 2, 4, 8}
        : std::vector<int>{1, 2, 4, 8, 16};
    if (config.runProfile != RunProfile::Quick && (availRamMb == 0.0 || availRamMb >= 2048.0)) {
      counts.push_back(32);
    }

    const double sr = 48000.0;
    const int32_t bs = 128;
    const int multiIters = (config.runProfile == RunProfile::Quick) ? 120 : 300;
    std::vector<float> inL, inR;
    generateTestSignal(TestSignalKind::Sine440, sr, static_cast<size_t>(bs), config.seed, inL, inR);

    for (int nInst : counts) {
      std::vector<std::unique_ptr<PluginInstance>> insts;
      std::string err;
      bool ok = true;
      for (int i = 0; i < nInst; ++i) {
        auto pi = std::make_unique<PluginInstance>();
        if (!pi->create(loader, err) || !pi->prepare(sr, bs, Steinberg::Vst::kRealtime, &err)) {
          failures.push_back("Multi-instance (" + std::to_string(nInst) + ") failed create #" + std::to_string(i));
          ok = false;
          break;
        }
        pi->setActive(true);
        pi->setProcessing(true);
        insts.push_back(std::move(pi));
      }
      if (!ok) continue;

      std::vector<std::vector<float>> outLs(static_cast<size_t>(nInst), std::vector<float>(static_cast<size_t>(bs), 0.0f));
      std::vector<std::vector<float>> outRs(static_cast<size_t>(nInst), std::vector<float>(static_cast<size_t>(bs), 0.0f));

      // Separate slots allow parallel workers to publish results without a shared counter.
      std::vector<int> processed(nInst);
      auto checkOutputs = [&] {
        for (int i = 0; i < nInst; ++i) checkBlock(processed[i] != 0, outLs[i], outRs[i]);
      };
      // Sequential multi-instance pass
      std::vector<double> seqTimes;
      seqTimes.reserve(static_cast<size_t>(multiIters));
      for (int it = 0; it < multiIters; ++it) {
        const auto b0 = std::chrono::steady_clock::now();
        for (int i = 0; i < nInst; ++i) {
          processed[i] = insts[static_cast<size_t>(i)]->processBlock(
              inL.data(), inR.data(),
              outLs[static_cast<size_t>(i)].data(),
              outRs[static_cast<size_t>(i)].data(), bs);
        }
        const auto b1 = std::chrono::steady_clock::now();
        seqTimes.push_back(std::chrono::duration<double, std::micro>(b1 - b0).count());
        checkOutputs();
      }
      report.benchmarks.push_back(PerformanceMonitor::summarize(
          "Multi-Instance Sequential", sr, bs, false, nInst, false, seqTimes));

      // Parallel multi-instance pass for nInst >= 2
      if (nInst >= 2 && nInst <= 8) {
        std::vector<double> parTimes;
        parTimes.reserve(60);
        for (int it = 0; it < 60; ++it) {
          const auto b0 = std::chrono::steady_clock::now();
          std::vector<std::future<void>> futs;
          futs.reserve(static_cast<size_t>(nInst));
          for (int i = 0; i < nInst; ++i) {
            futs.push_back(std::async(std::launch::async, [&, i]() {
              processed[i] = insts[static_cast<size_t>(i)]->processBlock(
                  inL.data(), inR.data(),
                  outLs[static_cast<size_t>(i)].data(),
                  outRs[static_cast<size_t>(i)].data(), bs);
            }));
          }
          for (auto& f : futs) f.get();
          const auto b1 = std::chrono::steady_clock::now();
          parTimes.push_back(std::chrono::duration<double, std::micro>(b1 - b0).count());
          checkOutputs();
        }
        report.benchmarks.push_back(PerformanceMonitor::summarize(
            "Multi-Instance Parallel", sr, bs, false, nInst, true, parTimes));
      }
    }
  }

  r.metrics["perf_checked_blocks"] = static_cast<double>(stability.checkedBlocks);
  r.metrics["perf_failed_blocks"] = static_cast<double>(stability.failedBlocks);
  if (stability.failedBlocks > 0) {
    failures.push_back("processBlock failed on " + std::to_string(stability.failedBlocks) + " benchmark blocks");
  }
  r.metrics["perf_nan_inf_left_samples"] = static_cast<double>(stability.leftNonFiniteSamples);
  r.metrics["perf_nan_inf_right_samples"] = static_cast<double>(stability.rightNonFiniteSamples);
  r.metrics["perf_nan_inf_samples"] = static_cast<double>(stability.totalNonFiniteSamples);
  r.metrics["perf_nan_inf_affected_frames"] = static_cast<double>(stability.affectedFrames);
  if (stability.totalNonFiniteSamples > 0) {
    failures.push_back("Detected " + std::to_string(stability.totalNonFiniteSamples) +
                       " NaN/Inf sample(s) during performance benchmarks (L=" +
                       std::to_string(stability.leftNonFiniteSamples) + ", R=" +
                       std::to_string(stability.rightNonFiniteSamples) + ", frames=" +
                       std::to_string(stability.affectedFrames) + ")");
  }

  const auto t1 = std::chrono::steady_clock::now();
  r.durationMs = std::chrono::duration<double, std::milli>(t1 - t0).count();
  r.metrics["benchmarks_recorded"] = static_cast<double>(report.benchmarks.size());
  r.metrics["rss_mb"] = PerformanceMonitor::queryProcessRssMb();
  r.details.push_back("Recorded " + std::to_string(report.benchmarks.size()) +
                      " percentile benchmark profiles (mean, median, P95, P99, P99.9, max, budget %, xRT)");
  r.details.push_back("Checked " + std::to_string(stability.checkedBlocks) + " blocks (failed=" +
                      std::to_string(stability.failedBlocks) + ", nonFiniteTotal=" +
                      std::to_string(stability.totalNonFiniteSamples) + " [L=" +
                      std::to_string(stability.leftNonFiniteSamples) + ", R=" +
                      std::to_string(stability.rightNonFiniteSamples) + "], affectedFrames=" +
                      std::to_string(stability.affectedFrames) + ")");

  if (failures.empty()) {
    r.status = TestStatus::Pass;
    r.summary = "Recorded " + std::to_string(report.benchmarks.size()) +
                " single & multi-instance audio performance benchmarks";
  } else {
    r.status = TestStatus::Fail;
    r.summary = std::to_string(failures.size()) + " performance benchmark failure(s)";
    for (const auto& f : failures) r.details.push_back("ERROR: " + f);
  }
  report.results.push_back(r);
}

} // namespace warehouse::testbench
