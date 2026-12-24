/**
 * HYDRA — Deterministic Native C++ Audio-Level Parameter Validation (M1.1)
 *
 * Exercises EVERY ONE of the 38 canonical DSP parameter IDs (0..37: 37 user
 * controls + momentary reset ID 29) against the REAL unmodified canonical C++
 * DSP (`dsp/core/tape_core.cpp` + `dsp/core/hydra_dsp_c_api.cpp`) using the
 * exact ranges and default values from `HydraParamCatalog` / `presetSerialization.js`.
 *
 * Outputs a machine-readable JSON verification matrix measuring real peak, RMS,
 * baseline-vs-modified differential energy (diffRms, diffPeak), stereo L-R
 * divergence, and finiteness/stability for every parameter, explicitly marking
 * conditional mode dependencies (e.g., delayActive, reverse, warpActive, spring).
 */

#include "hydra_dsp.h"

#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <string>
#include <vector>

namespace {

constexpr float kSampleRate = 48000.0f;
constexpr float kMaxDelayMs = 4000.0f;
constexpr float kHistoryMs = 16100.0f;
constexpr uint32_t kBlockSize = 128;

struct RenderStats {
  double peak = 0.0;
  double rms = 0.0;
  double stereoDiffRms = 0.0;
  bool allFinite = true;
  std::vector<float> outL;
  std::vector<float> outR;
};

struct ParamCheckResult {
  int id = 0;
  std::string key;
  std::string category; // AUDIO_VERIFIED or CONDITIONAL
  std::string prerequisite;
  float baselineVal = 0.0f;
  float testVal = 0.0f;
  double diffRms = 0.0;
  double diffPeak = 0.0;
  double stereoDiffDelta = 0.0;
  double testPeak = 0.0;
  bool allFinite = true;
  bool passed = false;
};

void applyWebDefaults(hydra_dsp_handle* h) {
  // Exact DEFAULT_CONTROL_STATE from host/web/presetSerialization.js & HydraParamCatalog.ts
  // (Noise/wow/flutter/dropout set low in base fixture where needed per test,
  //  starting from canonical defaults first.)
  const float defaults[HYDRA_DSP_PARAM_COUNT] = {
      14.0f,  // 0 flutterDepth
      10.0f,  // 1 wowDepth
      5.0f,   // 2 dropoutSeverity
      40.0f,  // 3 drive
      30.0f,  // 4 noise
      50.0f,  // 5 tapeSpeed
      40.0f,  // 6 tapeAge
      30.0f,  // 7 headBumpAmount
      10.0f,  // 8 azimuthError
      6.0f,   // 9 flutterRate
      0.8f,   // 10 wowRate
      1.0f,   // 11 delayActive (Web Host default = 1)
      500.0f, // 12 delayTimeMs
      40.0f,  // 13 feedback
      50.0f,  // 14 dryWet
      50.0f,  // 15 delayWet
      4.0f,   // 16 activeHeads
      120.0f, // 17 bpm
      0.0f,   // 18 headsMusical
      0.0f,   // 19 guitarFocus
      50.0f,  // 20 tone
      0.0f,   // 21 pingPong
      0.0f,   // 22 freeze
      0.0f,   // 23 reverse
      0.0f,   // 24 reverseSmear
      0.0f,   // 25 spring
      60.0f,  // 26 springDecay
      45.0f,  // 27 springDamping
      50.0f,  // 28 springMix
      0.0f,   // 29 reset
      0.0f,   // 30 warpActive
      1.0f,   // 31 warpSpeed
      80.0f,  // 32 warpGrainMs
      0.5f,   // 33 warpStereo
      0.0f,   // 34 warpFeedback
      0.0f,   // 35 warpMode
      0.0f,   // 36 reverseMode
      0.0f    // 37 reverseDivision
  };
  for (int i = 0; i < HYDRA_DSP_PARAM_COUNT; ++i) {
    if (i == HYDRA_DSP_PARAM_RESET) continue;
    hydra_dsp_set_parameter(h, static_cast<hydra_dsp_param_id>(i), defaults[i]);
  }
  hydra_dsp_transport_set_bpm(h, 120.0f);
  hydra_dsp_commit(h);
}

enum class StimulusKind {
  RichBurst,       // Broadband multi-sine + transient burst followed by tail silence
  LeftPannedBurst, // Asymmetric L-only burst for stereo ping-pong verification
  Continuous,      // Continuous stereo harmonic tone across full window
  Silence,         // Pure digital silence (for noise floor / hiss verification)
};

void buildStimulus(StimulusKind kind, uint32_t totalFrames, std::vector<float>& inL, std::vector<float>& inR) {
  inL.assign(totalFrames, 0.0f);
  inR.assign(totalFrames, 0.0f);
  if (kind == StimulusKind::Silence) return;

  const double twoPi = 6.28318530717958647692;
  for (uint32_t i = 0; i < totalFrames; ++i) {
    const double t = static_cast<double>(i) / static_cast<double>(kSampleRate);
    double sigL = 0.0;
    double sigR = 0.0;
    if (kind == StimulusKind::RichBurst || kind == StimulusKind::LeftPannedBurst) {
      // 180ms broadband musical burst (90Hz + 440Hz + 1850Hz + 5200Hz) + short impulse
      if (i < static_cast<uint32_t>(kSampleRate * 0.18f)) {
        const double env = std::sin(3.14159265358979 * static_cast<double>(i) / (kSampleRate * 0.18));
        const double s =
            0.28 * std::sin(twoPi * 90.0 * t) +
            0.28 * std::sin(twoPi * 440.0 * t) +
            0.22 * std::sin(twoPi * 1850.0 * t) +
            0.16 * std::sin(twoPi * 5200.0 * t);
        sigL = s * env * 0.75;
        sigR = (kind == StimulusKind::LeftPannedBurst) ? 0.0 : (s * env * 0.75);
        if (i == 64) {
          sigL += 0.35;
          if (kind != StimulusKind::LeftPannedBurst) sigR += 0.35;
        }
      }
    } else if (kind == StimulusKind::Continuous) {
      const double s =
          0.25 * std::sin(twoPi * 110.0 * t) +
          0.25 * std::sin(twoPi * 440.0 * t) +
          0.20 * std::sin(twoPi * 1760.0 * t) +
          0.15 * std::sin(twoPi * 6000.0 * t);
      sigL = s * 0.65;
      sigR = s * 0.65;
    }
    inL[i] = static_cast<float>(sigL);
    inR[i] = static_cast<float>(sigR);
  }
}

RenderStats runRender(
    const std::vector<std::pair<hydra_dsp_param_id, float>>& overrides,
    StimulusKind stimulus,
    uint32_t totalFrames,
    bool engageFreezeMidway = false,
    bool triggerResetMidway = false,
    bool runTransport = false,
    float transportBpm = 120.0f,
    uint32_t customTriggerFrame = 0) {
  hydra_dsp_handle* h = nullptr;
  hydra_dsp_create_v1_4(kSampleRate, kMaxDelayMs, kHistoryMs, &h);
  hydra_dsp_prepare(h, kBlockSize, HYDRA_DSP_CHANNELS_STEREO);
  applyWebDefaults(h);
  // Zero stochastic noise unless specifically testing noise/dropout so differentials are clean
  hydra_dsp_set_parameter(h, HYDRA_DSP_PARAM_NOISE, 0.0f);
  hydra_dsp_set_parameter(h, HYDRA_DSP_PARAM_DROPOUT, 0.0f);
  hydra_dsp_set_parameter(h, HYDRA_DSP_PARAM_WOW_DEPTH, 0.0f);
  hydra_dsp_set_parameter(h, HYDRA_DSP_PARAM_FLUTTER_DEPTH, 0.0f);
  for (const auto& kv : overrides) {
    hydra_dsp_set_parameter(h, kv.first, kv.second);
  }
  if (runTransport) {
    hydra_dsp_transport_set_bpm(h, transportBpm);
    hydra_dsp_transport_play(h);
  }
  hydra_dsp_commit(h);

  std::vector<float> inL, inR;
  buildStimulus(stimulus, totalFrames, inL, inR);

  RenderStats st;
  st.outL.assign(totalFrames, 0.0f);
  st.outR.assign(totalFrames, 0.0f);

  double sumSq = 0.0;
  double stereoDiffSq = 0.0;
  const uint32_t midwayFrame = customTriggerFrame > 0 ? customTriggerFrame : (totalFrames / 2);
  bool midwayDone = false;

  for (uint32_t offset = 0; offset < totalFrames; offset += kBlockSize) {
    const uint32_t n = std::min(kBlockSize, totalFrames - offset);
    if (!midwayDone && offset >= midwayFrame) {
      midwayDone = true;
      if (engageFreezeMidway) {
        hydra_dsp_set_parameter(h, HYDRA_DSP_PARAM_FREEZE, 1.0f);
        hydra_dsp_commit(h);
      }
      if (triggerResetMidway) {
        hydra_dsp_set_parameter(h, HYDRA_DSP_PARAM_RESET, 1.0f);
        hydra_dsp_commit(h);
      }
    }
    hydra_dsp_process(h, &inL[offset], &inR[offset], &st.outL[offset], &st.outR[offset], n);
    for (uint32_t i = 0; i < n; ++i) {
      const float l = st.outL[offset + i];
      const float r = st.outR[offset + i];
      if (!std::isfinite(l) || !std::isfinite(r)) {
        st.allFinite = false;
        continue;
      }
      const double al = std::fabs(static_cast<double>(l));
      const double ar = std::fabs(static_cast<double>(r));
      if (al > st.peak) st.peak = al;
      if (ar > st.peak) st.peak = ar;
      sumSq += static_cast<double>(l) * l + static_cast<double>(r) * r;
      const double d = static_cast<double>(l) - static_cast<double>(r);
      stereoDiffSq += d * d;
    }
  }

  st.rms = std::sqrt(sumSq / static_cast<double>(2 * totalFrames));
  st.stereoDiffRms = std::sqrt(stereoDiffSq / static_cast<double>(totalFrames));

  hydra_dsp_destroy(h);
  return st;
}

void computeDiff(const RenderStats& a, const RenderStats& b, double& diffRms, double& diffPeak, uint32_t startFrame = 0) {
  const size_t n = std::min(a.outL.size(), b.outL.size());
  double sq = 0.0;
  double pk = 0.0;
  size_t count = 0;
  for (size_t i = startFrame; i < n; ++i) {
    const double dl = static_cast<double>(a.outL[i]) - static_cast<double>(b.outL[i]);
    const double dr = static_cast<double>(a.outR[i]) - static_cast<double>(b.outR[i]);
    sq += dl * dl + dr * dr;
    pk = std::max(pk, std::max(std::fabs(dl), std::fabs(dr)));
    count += 2;
  }
  diffRms = count > 0 ? std::sqrt(sq / static_cast<double>(count)) : 0.0;
  diffPeak = pk;
}

ParamCheckResult checkParam(
    hydra_dsp_param_id id,
    const char* key,
    const char* category,
    const char* prerequisite,
    const std::vector<std::pair<hydra_dsp_param_id, float>>& commonOverrides,
    float baselineVal,
    float testVal,
    StimulusKind stimulus,
    uint32_t totalFrames,
    double minDiffRms = 1e-4,
    bool runTransport = false,
    float baseTransportBpm = 120.0f,
    float testTransportBpm = 120.0f) {
  std::vector<std::pair<hydra_dsp_param_id, float>> baseOv = commonOverrides;
  baseOv.push_back({id, baselineVal});
  std::vector<std::pair<hydra_dsp_param_id, float>> testOv = commonOverrides;
  testOv.push_back({id, testVal});

  const RenderStats baseR = runRender(baseOv, stimulus, totalFrames, false, false, runTransport, baseTransportBpm);
  const RenderStats testR = runRender(testOv, stimulus, totalFrames, false, false, runTransport, testTransportBpm);

  ParamCheckResult res;
  res.id = static_cast<int>(id);
  res.key = key;
  res.category = category;
  res.prerequisite = prerequisite;
  res.baselineVal = baselineVal;
  res.testVal = testVal;
  computeDiff(baseR, testR, res.diffRms, res.diffPeak);
  res.stereoDiffDelta = std::fabs(testR.stereoDiffRms - baseR.stereoDiffRms);
  res.testPeak = testR.peak;
  res.allFinite = baseR.allFinite && testR.allFinite;
  res.passed = res.allFinite && (res.diffRms >= minDiffRms || res.diffPeak >= minDiffRms * 2.0);
  return res;
}

} // namespace

int main() {
  std::vector<ParamCheckResult> results;
  results.reserve(HYDRA_DSP_PARAM_COUNT);

  constexpr uint32_t kShortFrames = 48000;      // 1.0s
  constexpr uint32_t kMedFrames = 72000;        // 1.5s
  constexpr uint32_t kLongFrames = 120000;      // 2.5s

  // 0: flutterDepth
  results.push_back(checkParam(
      HYDRA_DSP_PARAM_FLUTTER_DEPTH, "flutterDepth", "AUDIO_VERIFIED", "delayActive=1, dryWet=100",
      {{HYDRA_DSP_PARAM_DRY_WET, 100.0f}, {HYDRA_DSP_PARAM_DELAY_WET, 100.0f}, {HYDRA_DSP_PARAM_DELAY_MS, 180.0f}},
      0.0f, 40.0f, StimulusKind::Continuous, kShortFrames));

  // 1: wowDepth
  results.push_back(checkParam(
      HYDRA_DSP_PARAM_WOW_DEPTH, "wowDepth", "AUDIO_VERIFIED", "delayActive=1, dryWet=100",
      {{HYDRA_DSP_PARAM_DRY_WET, 100.0f}, {HYDRA_DSP_PARAM_DELAY_WET, 100.0f}, {HYDRA_DSP_PARAM_DELAY_MS, 180.0f}},
      0.0f, 35.0f, StimulusKind::Continuous, kMedFrames));

  // 2: dropoutSeverity
  results.push_back(checkParam(
      HYDRA_DSP_PARAM_DROPOUT, "dropoutSeverity", "AUDIO_VERIFIED", "dryWet=100",
      {{HYDRA_DSP_PARAM_DRY_WET, 100.0f}, {HYDRA_DSP_PARAM_DELAY_ACTIVE, 0.0f}},
      0.0f, 40.0f, StimulusKind::Continuous, kLongFrames, 1e-5));

  // 3: drive
  results.push_back(checkParam(
      HYDRA_DSP_PARAM_DRIVE, "drive", "AUDIO_VERIFIED", "dryWet=100",
      {{HYDRA_DSP_PARAM_DRY_WET, 100.0f}, {HYDRA_DSP_PARAM_DELAY_ACTIVE, 0.0f}},
      0.0f, 95.0f, StimulusKind::Continuous, kShortFrames));

  // 4: noise (hiss) on pure silence
  results.push_back(checkParam(
      HYDRA_DSP_PARAM_NOISE, "noise", "AUDIO_VERIFIED", "dryWet=100, silence input",
      {{HYDRA_DSP_PARAM_DRY_WET, 100.0f}, {HYDRA_DSP_PARAM_DELAY_ACTIVE, 0.0f}},
      0.0f, 100.0f, StimulusKind::Silence, kShortFrames, 1e-5));

  // 5: tapeSpeed
  results.push_back(checkParam(
      HYDRA_DSP_PARAM_TAPE_SPEED, "tapeSpeed", "AUDIO_VERIFIED", "dryWet=100",
      {{HYDRA_DSP_PARAM_DRY_WET, 100.0f}, {HYDRA_DSP_PARAM_DELAY_ACTIVE, 0.0f}},
      5.0f, 95.0f, StimulusKind::Continuous, kShortFrames));

  // 6: tapeAge
  results.push_back(checkParam(
      HYDRA_DSP_PARAM_TAPE_AGE, "tapeAge", "AUDIO_VERIFIED", "dryWet=100",
      {{HYDRA_DSP_PARAM_DRY_WET, 100.0f}, {HYDRA_DSP_PARAM_DELAY_ACTIVE, 0.0f}},
      0.0f, 100.0f, StimulusKind::Continuous, kShortFrames));

  // 7: headBumpAmount
  results.push_back(checkParam(
      HYDRA_DSP_PARAM_HEAD_BUMP, "headBumpAmount", "AUDIO_VERIFIED", "dryWet=100",
      {{HYDRA_DSP_PARAM_DRY_WET, 100.0f}, {HYDRA_DSP_PARAM_DELAY_ACTIVE, 0.0f}},
      0.0f, 100.0f, StimulusKind::Continuous, kShortFrames));

  // 8: azimuthError (stereo L-R phase/delay offset)
  results.push_back(checkParam(
      HYDRA_DSP_PARAM_AZIMUTH, "azimuthError", "AUDIO_VERIFIED", "dryWet=100 (stereo phase shift)",
      {{HYDRA_DSP_PARAM_DRY_WET, 100.0f}, {HYDRA_DSP_PARAM_DELAY_ACTIVE, 0.0f}},
      0.0f, 100.0f, StimulusKind::Continuous, kShortFrames));

  // 9: flutterRate (conditional on flutterDepth > 0)
  results.push_back(checkParam(
      HYDRA_DSP_PARAM_FLUTTER_RATE, "flutterRate", "CONDITIONAL", "requires flutterDepth > 0 & delayActive=1",
      {{HYDRA_DSP_PARAM_FLUTTER_DEPTH, 35.0f}, {HYDRA_DSP_PARAM_DRY_WET, 100.0f}, {HYDRA_DSP_PARAM_DELAY_WET, 100.0f}, {HYDRA_DSP_PARAM_DELAY_MS, 180.0f}},
      1.0f, 18.0f, StimulusKind::Continuous, kShortFrames));

  // 10: wowRate (conditional on wowDepth > 0)
  results.push_back(checkParam(
      HYDRA_DSP_PARAM_WOW_RATE, "wowRate", "CONDITIONAL", "requires wowDepth > 0 & delayActive=1",
      {{HYDRA_DSP_PARAM_WOW_DEPTH, 30.0f}, {HYDRA_DSP_PARAM_DRY_WET, 100.0f}, {HYDRA_DSP_PARAM_DELAY_WET, 100.0f}, {HYDRA_DSP_PARAM_DELAY_MS, 180.0f}},
      0.2f, 4.5f, StimulusKind::Continuous, kMedFrames));

  // 11: delayActive
  results.push_back(checkParam(
      HYDRA_DSP_PARAM_DELAY_ACTIVE, "delayActive", "AUDIO_VERIFIED", "default echo parameters",
      {{HYDRA_DSP_PARAM_DELAY_MS, 200.0f}, {HYDRA_DSP_PARAM_DELAY_WET, 80.0f}},
      0.0f, 1.0f, StimulusKind::RichBurst, kMedFrames));

  // 12: delayTimeMs
  results.push_back(checkParam(
      HYDRA_DSP_PARAM_DELAY_MS, "delayTimeMs", "AUDIO_VERIFIED", "delayActive=1, headsMusical=0",
      {{HYDRA_DSP_PARAM_DELAY_ACTIVE, 1.0f}, {HYDRA_DSP_PARAM_DELAY_WET, 80.0f}},
      150.0f, 450.0f, StimulusKind::RichBurst, kMedFrames));

  // 13: feedback
  results.push_back(checkParam(
      HYDRA_DSP_PARAM_FEEDBACK, "feedback", "AUDIO_VERIFIED", "delayActive=1",
      {{HYDRA_DSP_PARAM_DELAY_ACTIVE, 1.0f}, {HYDRA_DSP_PARAM_DELAY_MS, 180.0f}, {HYDRA_DSP_PARAM_DELAY_WET, 80.0f}},
      0.0f, 80.0f, StimulusKind::RichBurst, kMedFrames));

  // 14: dryWet (tape texture dry/wet blend)
  results.push_back(checkParam(
      HYDRA_DSP_PARAM_DRY_WET, "dryWet", "AUDIO_VERIFIED", "drive=80, tone=20",
      {{HYDRA_DSP_PARAM_DRIVE, 80.0f}, {HYDRA_DSP_PARAM_TONE, 20.0f}, {HYDRA_DSP_PARAM_DELAY_ACTIVE, 0.0f}},
      0.0f, 100.0f, StimulusKind::Continuous, kShortFrames));

  // 15: delayWet (echo wet return level)
  results.push_back(checkParam(
      HYDRA_DSP_PARAM_DELAY_WET, "delayWet", "AUDIO_VERIFIED", "delayActive=1",
      {{HYDRA_DSP_PARAM_DELAY_ACTIVE, 1.0f}, {HYDRA_DSP_PARAM_DELAY_MS, 200.0f}},
      0.0f, 95.0f, StimulusKind::RichBurst, kMedFrames));

  // 16: activeHeads (bitmask 1..7)
  results.push_back(checkParam(
      HYDRA_DSP_PARAM_ACTIVE_HEADS, "activeHeads", "AUDIO_VERIFIED", "delayActive=1 (H3=4 vs H1+H2+H3=7)",
      {{HYDRA_DSP_PARAM_DELAY_ACTIVE, 1.0f}, {HYDRA_DSP_PARAM_DELAY_MS, 300.0f}, {HYDRA_DSP_PARAM_DELAY_WET, 80.0f}},
      4.0f, 7.0f, StimulusKind::RichBurst, kMedFrames));

  // 17: bpm (conditional on headsMusical=1 or Rhythmic Reverse)
  results.push_back(checkParam(
      HYDRA_DSP_PARAM_BPM, "bpm", "CONDITIONAL", "requires headsMusical=1 (or reverseMode=0)",
      {{HYDRA_DSP_PARAM_DELAY_ACTIVE, 1.0f}, {HYDRA_DSP_PARAM_HEADS_MUSICAL, 1.0f}, {HYDRA_DSP_PARAM_DELAY_WET, 80.0f}},
      80.0f, 180.0f, StimulusKind::RichBurst, kMedFrames, 1e-4, true, 80.0f, 180.0f));

  // 18: headsMusical
  results.push_back(checkParam(
      HYDRA_DSP_PARAM_HEADS_MUSICAL, "headsMusical", "CONDITIONAL", "requires delayActive=1 & delayTimeMs != beatMs",
      {{HYDRA_DSP_PARAM_DELAY_ACTIVE, 1.0f}, {HYDRA_DSP_PARAM_DELAY_MS, 220.0f}, {HYDRA_DSP_PARAM_BPM, 120.0f}, {HYDRA_DSP_PARAM_ACTIVE_HEADS, 7.0f}, {HYDRA_DSP_PARAM_DELAY_WET, 80.0f}},
      0.0f, 1.0f, StimulusKind::RichBurst, kMedFrames));

  // 19: guitarFocus
  results.push_back(checkParam(
      HYDRA_DSP_PARAM_GUITAR_FOCUS, "guitarFocus", "AUDIO_VERIFIED", "dryWet=100 (150Hz..5kHz bandpass)",
      {{HYDRA_DSP_PARAM_DRY_WET, 100.0f}, {HYDRA_DSP_PARAM_DELAY_ACTIVE, 0.0f}},
      0.0f, 1.0f, StimulusKind::Continuous, kShortFrames));

  // 20: tone
  results.push_back(checkParam(
      HYDRA_DSP_PARAM_TONE, "tone", "AUDIO_VERIFIED", "dryWet=100",
      {{HYDRA_DSP_PARAM_DRY_WET, 100.0f}, {HYDRA_DSP_PARAM_DELAY_ACTIVE, 0.0f}},
      5.0f, 95.0f, StimulusKind::Continuous, kShortFrames));

  // 21: pingPong (asymmetric L-only input exposes cross-channel stereo bounce)
  results.push_back(checkParam(
      HYDRA_DSP_PARAM_PING_PONG, "pingPong", "CONDITIONAL", "requires delayActive=1 & feedback > 0 (stereo L->R bounce)",
      {{HYDRA_DSP_PARAM_DELAY_ACTIVE, 1.0f}, {HYDRA_DSP_PARAM_DELAY_MS, 200.0f}, {HYDRA_DSP_PARAM_FEEDBACK, 65.0f}, {HYDRA_DSP_PARAM_DELAY_WET, 80.0f}},
      0.0f, 1.0f, StimulusKind::LeftPannedBurst, kMedFrames));

  // 22: freeze (engage at 0.30s while burst is active in 250ms tape buffer, verify sustained tail vs decay)
  {
    std::vector<std::pair<hydra_dsp_param_id, float>> ov = {
        {HYDRA_DSP_PARAM_DELAY_ACTIVE, 1.0f},
        {HYDRA_DSP_PARAM_DELAY_MS, 250.0f},
        {HYDRA_DSP_PARAM_FEEDBACK, 30.0f},
        {HYDRA_DSP_PARAM_DELAY_WET, 85.0f},
    };
    const uint32_t freezeFrame = static_cast<uint32_t>(kSampleRate * 0.30f);
    const RenderStats baseR = runRender(ov, StimulusKind::RichBurst, kMedFrames, false, false, false, 120.0f, freezeFrame);
    const RenderStats testR = runRender(ov, StimulusKind::RichBurst, kMedFrames, true, false, false, 120.0f, freezeFrame);
    ParamCheckResult res;
    res.id = HYDRA_DSP_PARAM_FREEZE;
    res.key = "freeze";
    res.category = "CONDITIONAL";
    res.prerequisite = "requires delayActive=1 & non-empty tape buffer";
    res.baselineVal = 0.0f;
    res.testVal = 1.0f;
    computeDiff(baseR, testR, res.diffRms, res.diffPeak, freezeFrame);
    res.stereoDiffDelta = std::fabs(testR.stereoDiffRms - baseR.stereoDiffRms);
    res.testPeak = testR.peak;
    res.allFinite = baseR.allFinite && testR.allFinite;
    res.passed = res.allFinite && res.diffRms > 1e-3;
    results.push_back(res);
  }

  // 23: reverse
  results.push_back(checkParam(
      HYDRA_DSP_PARAM_REVERSE, "reverse", "CONDITIONAL", "requires delayActive=1 & warpActive=0",
      {{HYDRA_DSP_PARAM_DELAY_ACTIVE, 1.0f}, {HYDRA_DSP_PARAM_DELAY_MS, 250.0f}, {HYDRA_DSP_PARAM_DELAY_WET, 85.0f}, {HYDRA_DSP_PARAM_REVERSE_MODE, 1.0f}},
      0.0f, 1.0f, StimulusKind::RichBurst, kMedFrames));

  // 24: reverseSmear
  results.push_back(checkParam(
      HYDRA_DSP_PARAM_REVERSE_SMEAR, "reverseSmear", "CONDITIONAL", "requires delayActive=1 & reverse=1",
      {{HYDRA_DSP_PARAM_DELAY_ACTIVE, 1.0f}, {HYDRA_DSP_PARAM_REVERSE, 1.0f}, {HYDRA_DSP_PARAM_REVERSE_MODE, 1.0f}, {HYDRA_DSP_PARAM_DELAY_MS, 250.0f}, {HYDRA_DSP_PARAM_DELAY_WET, 85.0f}},
      0.0f, 1.0f, StimulusKind::RichBurst, kMedFrames));

  // 25: spring
  results.push_back(checkParam(
      HYDRA_DSP_PARAM_SPRING, "spring", "AUDIO_VERIFIED", "springMix=70",
      {{HYDRA_DSP_PARAM_DELAY_ACTIVE, 0.0f}, {HYDRA_DSP_PARAM_SPRING_MIX, 70.0f}, {HYDRA_DSP_PARAM_SPRING_DECAY, 75.0f}},
      0.0f, 1.0f, StimulusKind::RichBurst, kMedFrames));

  // 26: springDecay
  results.push_back(checkParam(
      HYDRA_DSP_PARAM_SPRING_DECAY, "springDecay", "CONDITIONAL", "requires spring=1 & springMix > 0",
      {{HYDRA_DSP_PARAM_DELAY_ACTIVE, 0.0f}, {HYDRA_DSP_PARAM_SPRING, 1.0f}, {HYDRA_DSP_PARAM_SPRING_MIX, 80.0f}},
      10.0f, 95.0f, StimulusKind::RichBurst, kMedFrames));

  // 27: springDamping
  results.push_back(checkParam(
      HYDRA_DSP_PARAM_SPRING_DAMPING, "springDamping", "CONDITIONAL", "requires spring=1 & springMix > 0",
      {{HYDRA_DSP_PARAM_DELAY_ACTIVE, 0.0f}, {HYDRA_DSP_PARAM_SPRING, 1.0f}, {HYDRA_DSP_PARAM_SPRING_MIX, 80.0f}, {HYDRA_DSP_PARAM_SPRING_DECAY, 80.0f}},
      5.0f, 95.0f, StimulusKind::RichBurst, kMedFrames));

  // 28: springMix
  results.push_back(checkParam(
      HYDRA_DSP_PARAM_SPRING_MIX, "springMix", "CONDITIONAL", "requires spring=1",
      {{HYDRA_DSP_PARAM_DELAY_ACTIVE, 0.0f}, {HYDRA_DSP_PARAM_SPRING, 1.0f}, {HYDRA_DSP_PARAM_SPRING_DECAY, 75.0f}},
      0.0f, 95.0f, StimulusKind::RichBurst, kMedFrames));

  // 29: reset (momentary trigger clears active echo buffer midway)
  {
    std::vector<std::pair<hydra_dsp_param_id, float>> ov = {
        {HYDRA_DSP_PARAM_DELAY_ACTIVE, 1.0f},
        {HYDRA_DSP_PARAM_DELAY_MS, 250.0f},
        {HYDRA_DSP_PARAM_FEEDBACK, 80.0f},
        {HYDRA_DSP_PARAM_DELAY_WET, 90.0f},
    };
    const RenderStats baseR = runRender(ov, StimulusKind::RichBurst, kMedFrames, false, false);
    const RenderStats testR = runRender(ov, StimulusKind::RichBurst, kMedFrames, false, true);
    ParamCheckResult res;
    res.id = HYDRA_DSP_PARAM_RESET;
    res.key = "reset";
    res.category = "AUDIO_VERIFIED";
    res.prerequisite = "momentary buffer clear during active echo tail";
    res.baselineVal = 0.0f;
    res.testVal = 1.0f;
    computeDiff(baseR, testR, res.diffRms, res.diffPeak, kMedFrames / 2);
    res.stereoDiffDelta = std::fabs(testR.stereoDiffRms - baseR.stereoDiffRms);
    res.testPeak = testR.peak;
    res.allFinite = baseR.allFinite && testR.allFinite;
    res.passed = res.allFinite && res.diffRms > 1e-3;
    results.push_back(res);
  }

  // 30: warpActive
  results.push_back(checkParam(
      HYDRA_DSP_PARAM_WARP_ACTIVE, "warpActive", "CONDITIONAL", "requires delayActive=1 & warpSpeed != 1.0",
      {{HYDRA_DSP_PARAM_DELAY_ACTIVE, 1.0f}, {HYDRA_DSP_PARAM_DELAY_WET, 90.0f}, {HYDRA_DSP_PARAM_WARP_SPEED, 1.65f}, {HYDRA_DSP_PARAM_WARP_GRAIN_MS, 90.0f}},
      0.0f, 1.0f, StimulusKind::Continuous, kShortFrames));

  // 31: warpSpeed
  results.push_back(checkParam(
      HYDRA_DSP_PARAM_WARP_SPEED, "warpSpeed", "CONDITIONAL", "requires delayActive=1 & warpActive=1",
      {{HYDRA_DSP_PARAM_DELAY_ACTIVE, 1.0f}, {HYDRA_DSP_PARAM_DELAY_WET, 90.0f}, {HYDRA_DSP_PARAM_WARP_ACTIVE, 1.0f}, {HYDRA_DSP_PARAM_WARP_GRAIN_MS, 80.0f}},
      0.5f, 1.85f, StimulusKind::Continuous, kShortFrames));

  // 32: warpGrainMs
  results.push_back(checkParam(
      HYDRA_DSP_PARAM_WARP_GRAIN_MS, "warpGrainMs", "CONDITIONAL", "requires delayActive=1 & warpActive=1",
      {{HYDRA_DSP_PARAM_DELAY_ACTIVE, 1.0f}, {HYDRA_DSP_PARAM_DELAY_WET, 90.0f}, {HYDRA_DSP_PARAM_WARP_ACTIVE, 1.0f}, {HYDRA_DSP_PARAM_WARP_SPEED, 1.5f}},
      30.0f, 320.0f, StimulusKind::Continuous, kShortFrames));

  // 33: warpStereo
  results.push_back(checkParam(
      HYDRA_DSP_PARAM_WARP_STEREO, "warpStereo", "CONDITIONAL", "requires delayActive=1 & warpActive=1",
      {{HYDRA_DSP_PARAM_DELAY_ACTIVE, 1.0f}, {HYDRA_DSP_PARAM_DELAY_WET, 90.0f}, {HYDRA_DSP_PARAM_WARP_ACTIVE, 1.0f}, {HYDRA_DSP_PARAM_WARP_SPEED, 1.4f}},
      0.0f, 1.0f, StimulusKind::Continuous, kShortFrames));

  // 34: warpFeedback
  results.push_back(checkParam(
      HYDRA_DSP_PARAM_WARP_FEEDBACK, "warpFeedback", "CONDITIONAL", "requires delayActive=1 & warpActive=1",
      {{HYDRA_DSP_PARAM_DELAY_ACTIVE, 1.0f}, {HYDRA_DSP_PARAM_DELAY_WET, 90.0f}, {HYDRA_DSP_PARAM_WARP_ACTIVE, 1.0f}, {HYDRA_DSP_PARAM_WARP_SPEED, 1.5f}},
      0.0f, 80.0f, StimulusKind::RichBurst, kMedFrames));

  // 35: warpMode
  results.push_back(checkParam(
      HYDRA_DSP_PARAM_WARP_MODE, "warpMode", "CONDITIONAL", "requires delayActive=1 & warpActive=1 (mode 0 vs mode 2)",
      {{HYDRA_DSP_PARAM_DELAY_ACTIVE, 1.0f}, {HYDRA_DSP_PARAM_DELAY_WET, 90.0f}, {HYDRA_DSP_PARAM_WARP_ACTIVE, 1.0f}, {HYDRA_DSP_PARAM_WARP_SPEED, 1.5f}},
      0.0f, 2.0f, StimulusKind::Continuous, kShortFrames));

  // 36: reverseMode
  results.push_back(checkParam(
      HYDRA_DSP_PARAM_REVERSE_MODE, "reverseMode", "CONDITIONAL", "requires delayActive=1 & reverse=1 (Rhythmic vs Free)",
      {{HYDRA_DSP_PARAM_DELAY_ACTIVE, 1.0f}, {HYDRA_DSP_PARAM_DELAY_WET, 90.0f}, {HYDRA_DSP_PARAM_REVERSE, 1.0f}, {HYDRA_DSP_PARAM_DELAY_MS, 210.0f}, {HYDRA_DSP_PARAM_BPM, 120.0f}},
      0.0f, 1.0f, StimulusKind::RichBurst, kLongFrames, 1e-4, true, 120.0f, 120.0f));

  // 37: reverseDivision
  results.push_back(checkParam(
      HYDRA_DSP_PARAM_REVERSE_DIVISION, "reverseDivision", "CONDITIONAL", "requires delayActive=1 & reverse=1 & reverseMode=0 (1/4 vs 1/16)",
      {{HYDRA_DSP_PARAM_DELAY_ACTIVE, 1.0f}, {HYDRA_DSP_PARAM_DELAY_WET, 90.0f}, {HYDRA_DSP_PARAM_REVERSE, 1.0f}, {HYDRA_DSP_PARAM_REVERSE_MODE, 0.0f}, {HYDRA_DSP_PARAM_BPM, 120.0f}},
      0.0f, 4.0f, StimulusKind::RichBurst, kLongFrames, 1e-4, true, 120.0f, 120.0f));

  int passedCount = 0;
  int directCount = 0;
  int conditionalCount = 0;
  for (const auto& r : results) {
    if (r.passed) passedCount++;
    if (r.category == "AUDIO_VERIFIED") directCount++;
    else conditionalCount++;
  }

  std::printf("{\n");
  std::printf("  \"totalParamsTested\": %zu,\n", results.size());
  std::printf("  \"passedCount\": %d,\n", passedCount);
  std::printf("  \"directAudioVerified\": %d,\n", directCount);
  std::printf("  \"conditionalAudioVerified\": %d,\n", conditionalCount);
  std::printf("  \"results\": [\n");
  for (size_t i = 0; i < results.size(); ++i) {
    const auto& r = results[i];
    std::printf(
        "    {\"id\": %d, \"key\": \"%s\", \"category\": \"%s\", \"prerequisite\": \"%s\", "
        "\"baselineVal\": %.3f, \"testVal\": %.3f, \"diffRms\": %.6f, \"diffPeak\": %.6f, "
        "\"stereoDiffDelta\": %.6f, \"testPeak\": %.6f, \"allFinite\": %s, \"passed\": %s}%s\n",
        r.id, r.key.c_str(), r.category.c_str(), r.prerequisite.c_str(),
        r.baselineVal, r.testVal, r.diffRms, r.diffPeak,
        r.stereoDiffDelta, r.testPeak, r.allFinite ? "true" : "false",
        r.passed ? "true" : "false", (i + 1 < results.size()) ? "," : "");
  }
  std::printf("  ]\n");
  std::printf("}\n");

  return (passedCount == static_cast<int>(results.size())) ? 0 : 1;
}
