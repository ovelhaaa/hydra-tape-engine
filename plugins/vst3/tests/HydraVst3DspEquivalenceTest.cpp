/**
 * HYDRA VST3 — DSP Integration, Numerical Equivalence & Real-Time Safety Suite
 *
 * Verifies:
 *   1. Numerical equivalence (max abs & RMS error) between `HydraDspAdapter`
 *      and direct canonical C DSP (`hydra_dsp_create_v1_4` + `hydra_dsp_process`)
 *      across 44.1 / 48 / 96 kHz and variable block sizes (1..2048), in-place
 *      and out-of-place.
 *   2. Real-time heap-allocation guard (`operator new` instrumentation) proving
 *      ZERO heap allocations during steady-state `processBlock()`, automation
 *      sub-block splitting, transport sync, oversized host blocks, and telemetry.
 *   3. Audible DSP correctness: impulse delay timing, stereo ping-pong, silence
 *      delay tails, feedback & dry/wet modulation, reverse, warp, spring reverb,
 *      clickless 10 ms bypass ramp, momentary reset buffer clear preserving user
 *      parameters, multi-instance isolation, and sample-rate switching.
 */

#include "HydraDspAdapter.h"

#include <atomic>
#include <cmath>
#include <cstdint>
#include <cstdlib>
#include <cstring>
#include <iostream>
#include <new>
#include <string>
#include <vector>

// ---------------------------------------------------------------------------
// Global RT Heap-Allocation Instrumentation (strictly for test verification)
// ---------------------------------------------------------------------------
namespace {

std::atomic<bool> g_rtAllocGuardArmed{false};
std::atomic<uint64_t> g_rtAllocCount{0};

} // namespace

void* operator new(std::size_t size) {
  if (g_rtAllocGuardArmed.load(std::memory_order_acquire)) {
    g_rtAllocCount.fetch_add(1u, std::memory_order_relaxed);
  }
  void* p = std::malloc(size == 0 ? 1 : size);
  if (!p) throw std::bad_alloc();
  return p;
}

void* operator new[](std::size_t size) {
  if (g_rtAllocGuardArmed.load(std::memory_order_acquire)) {
    g_rtAllocCount.fetch_add(1u, std::memory_order_relaxed);
  }
  void* p = std::malloc(size == 0 ? 1 : size);
  if (!p) throw std::bad_alloc();
  return p;
}

void operator delete(void* p) noexcept {
  std::free(p);
}

void operator delete[](void* p) noexcept {
  std::free(p);
}

void operator delete(void* p, std::size_t) noexcept {
  std::free(p);
}

void operator delete[](void* p, std::size_t) noexcept {
  std::free(p);
}

using namespace hydra::vst3;

namespace {

int g_failures = 0;

void check(bool cond, const std::string& msg) {
  if (!cond) {
    std::cerr << "[FAIL] " << msg << "\n";
    ++g_failures;
  }
}

double computeRms(const std::vector<float>& buf, size_t start, size_t count) {
  double sumSq = 0.0;
  for (size_t i = 0; i < count && (start + i) < buf.size(); ++i) {
    const double s = static_cast<double>(buf[start + i]);
    sumSq += s * s;
  }
  return (count > 0) ? std::sqrt(sumSq / static_cast<double>(count)) : 0.0;
}

void verifyEquivalenceAtSampleRate(double sampleRate) {
  constexpr uint32_t kTotalFrames = 8192u;
  std::vector<float> inL(kTotalFrames), inR(kTotalFrames);
  for (uint32_t i = 0; i < kTotalFrames; ++i) {
    const double t = static_cast<double>(i) / sampleRate;
    const double env = (i < 1200u) ? std::exp(-t * 14.0) : 0.0;
    inL[i] = static_cast<float>(0.65 * env * std::sin(2.0 * 3.14159265358979 * 330.0 * t));
    inR[i] = static_cast<float>(0.55 * env * std::sin(2.0 * 3.14159265358979 * 440.0 * t + 0.4));
  }

  // Reference direct canonical C DSP instance
  hydra_dsp_handle* ref = nullptr;
  check(hydra_dsp_create_v1_4(
            static_cast<float>(sampleRate),
            kHydraMaxDelayBufferMs,
            kHydraReverseHistoryMs,
            &ref) == 0 &&
            ref != nullptr,
        "Reference hydra_dsp_create_v1_4 failed");

  const auto& preset = getFactoryPresets()[1]; // Dub Tri-Head Echo (multi-head + ping-pong + spring)
  for (uint32_t id = 0; id < kCanonicalDspParamCount; ++id) {
    if (id == HYDRA_DSP_PARAM_RESET) continue;
    hydra_dsp_set_parameter(ref, static_cast<hydra_dsp_param_id>(id), static_cast<float>(preset.values[id]));
  }
  hydra_dsp_commit(ref);

  std::vector<float> refOutL(kTotalFrames, 0.0f), refOutR(kTotalFrames, 0.0f);
  hydra_dsp_process(ref, inL.data(), inR.data(), refOutL.data(), refOutR.data(), kTotalFrames);
  hydra_dsp_destroy(ref);

  // VST3 Adapter processed in irregular variable block sizes (1..2048) AND in-place!
  HydraDspAdapter adapter;
  check(adapter.prepare(sampleRate, 512u), "Adapter prepare failed");
  HydraPluginState st = HydraPluginState::makeDefaults();
  st.dspParams = preset.values;
  adapter.applyPluginState(st);

  std::vector<float> vstBufL = inL; // In-place buffer!
  std::vector<float> vstBufR = inR;

  const uint32_t blockSizes[] = {1, 16, 32, 64, 128, 256, 512, 1024, 2048, 37, 113, 512, 1024, 2431};

  g_rtAllocCount.store(0u, std::memory_order_relaxed);
  g_rtAllocGuardArmed.store(true, std::memory_order_release);

  uint32_t cursor = 0u;
  size_t bIdx = 0u;
  while (cursor < kTotalFrames) {
    const uint32_t n = std::min<uint32_t>(blockSizes[bIdx % (sizeof(blockSizes) / sizeof(blockSizes[0]))],
                                          kTotalFrames - cursor);
    adapter.processBlock(
        vstBufL.data() + cursor,
        vstBufR.data() + cursor,
        vstBufL.data() + cursor,
        vstBufR.data() + cursor,
        n);
    cursor += n;
    ++bIdx;
  }

  g_rtAllocGuardArmed.store(false, std::memory_order_release);
  check(g_rtAllocCount.load(std::memory_order_relaxed) == 0u,
        "RT heap allocation detected during variable-block processing at SR " +
            std::to_string(static_cast<int>(sampleRate)));

  double maxAbsErr = 0.0;
  double sumSqErr = 0.0;
  bool anyNonFinite = false;
  for (uint32_t i = 0; i < kTotalFrames; ++i) {
    if (!std::isfinite(vstBufL[i]) || !std::isfinite(vstBufR[i])) {
      anyNonFinite = true;
    }
    const double dL = std::fabs(static_cast<double>(vstBufL[i] - refOutL[i]));
    const double dR = std::fabs(static_cast<double>(vstBufR[i] - refOutR[i]));
    maxAbsErr = std::max(maxAbsErr, std::max(dL, dR));
    sumSqErr += dL * dL + dR * dR;
  }
  const double rmsErr = std::sqrt(sumSqErr / (2.0 * static_cast<double>(kTotalFrames)));

  std::cout << "[INFO] Equivalence @" << static_cast<int>(sampleRate)
            << " Hz (variable blocks 1..2048, in-place): maxAbsErr=" << maxAbsErr
            << " rmsErr=" << rmsErr << "\n";

  check(!anyNonFinite, "Non-finite output detected at SR " + std::to_string(static_cast<int>(sampleRate)));
  check(maxAbsErr < 1e-6, "Max abs equivalence error exceeded 1e-6 at SR " +
                              std::to_string(static_cast<int>(sampleRate)));
  check(rmsErr < 1e-7, "RMS equivalence error exceeded 1e-7 at SR " +
                           std::to_string(static_cast<int>(sampleRate)));
}

} // namespace

int main() {
  // 1. Canonical C DSP vs. VST3 Adapter equivalence across 44.1 / 48 / 96 kHz
  verifyEquivalenceAtSampleRate(44100.0);
  verifyEquivalenceAtSampleRate(48000.0);
  verifyEquivalenceAtSampleRate(96000.0);

  // 2. Impulse response delay timing, silence tails, stereo ping-pong, and reset buffer clear
  {
    constexpr double kSr = 48000.0;
    constexpr uint32_t kDelayMs = 100u; // 4800 samples at 48 kHz
    constexpr uint32_t kTotal = 16000u;

    HydraDspAdapter dsp;
    check(dsp.prepare(kSr, 512u), "Prepare for impulse test failed");

    HydraPluginState st = HydraPluginState::makeDefaults();
    st.dspParams[HYDRA_DSP_PARAM_DELAY_ACTIVE] = 1.0;
    st.dspParams[HYDRA_DSP_PARAM_DELAY_MS] = static_cast<double>(kDelayMs);
    st.dspParams[HYDRA_DSP_PARAM_FEEDBACK] = 55.0;
    st.dspParams[HYDRA_DSP_PARAM_DRY_WET] = 0.0;
    st.dspParams[HYDRA_DSP_PARAM_DELAY_WET] = 100.0;
    st.dspParams[HYDRA_DSP_PARAM_ACTIVE_HEADS] = 4.0; // Head 3 = 1.0 * delayTimeMs
    st.dspParams[HYDRA_DSP_PARAM_PING_PONG] = 1.0;
    st.dspParams[HYDRA_DSP_PARAM_NOISE] = 0.0;
    st.dspParams[HYDRA_DSP_PARAM_FLUTTER_DEPTH] = 0.0;
    st.dspParams[HYDRA_DSP_PARAM_WOW_DEPTH] = 0.0;
    st.dspParams[HYDRA_DSP_PARAM_DROPOUT] = 0.0;
    dsp.applyPluginState(st);

    check(dsp.getTailSamples() > 4800u, "Tail samples must be > delay length when echo active");

    std::vector<float> inL(kTotal, 0.0f), inR(kTotal, 0.0f);
    for (uint32_t i = 0; i < 64u; ++i) {
      inL[i] = 0.8f * std::sin(static_cast<float>(i) * 0.2f);
    }
    std::vector<float> outL(kTotal, 0.0f), outR(kTotal, 0.0f);

    dsp.processBlock(inL.data(), inR.data(), outL.data(), outR.data(), kTotal);

    // Expect strong first echo around 4800 samples on L and second ping-pong echo around 9600 on R!
    const double echo1L = computeRms(outL, 4700u, 300u);
    const double echo2R = computeRms(outR, 9500u, 300u);
    check(echo1L > 0.02, "Expected audible first delay repeat around 100 ms (4800 samples)");
    check(echo2R > 0.005, "Expected stereo ping-pong repeat on right channel around 200 ms");

    // Trigger momentary ResetBuffer: clears tail while preserving user delayTimeMs & feedback!
    dsp.triggerResetBuffer();
    check(std::fabs(dsp.getParameterPlain(HYDRA_DSP_PARAM_DELAY_MS) - 100.0) < 1e-6,
          "ResetBuffer must preserve user delayTimeMs");
    check(std::fabs(dsp.getParameterPlain(HYDRA_DSP_PARAM_FEEDBACK) - 55.0) < 1e-6,
          "ResetBuffer must preserve user feedback");

    std::vector<float> zero(2048u, 0.0f), postL(2048u, 0.0f), postR(2048u, 0.0f);
    dsp.processBlock(zero.data(), zero.data(), postL.data(), postR.data(), 2048u);
    check(computeRms(postL, 0, 2048u) < 1e-4 && computeRms(postR, 0, 2048u) < 1e-4,
          "ResetBuffer must silence active delay buffer immediately");
  }

  // 3. Clickless 10 ms bypass crossfade & bit-transparent dry pass-through
  {
    constexpr double kSr = 48000.0;
    HydraDspAdapter dsp;
    check(dsp.prepare(kSr, 512u), "Prepare for bypass test failed");

    HydraPluginState st = HydraPluginState::makeDefaults();
    st.dspParams[HYDRA_DSP_PARAM_DRIVE] = 90.0;
    st.dspParams[HYDRA_DSP_PARAM_DRY_WET] = 100.0;
    st.dspParams[HYDRA_DSP_PARAM_NOISE] = 40.0;
    dsp.applyPluginState(st);

    constexpr uint32_t kN = 1024u;
    std::vector<float> inL(kN), inR(kN), outL(kN), outR(kN);
    for (uint32_t i = 0; i < kN; ++i) {
      inL[i] = 0.5f * std::sin(2.0f * 3.14159265f * 220.0f * static_cast<float>(i) / 48000.0f);
      inR[i] = inL[i];
    }

    // Engage bypass at sample 256 via automation event (zero allocs)
    ParameterAutomationEvent ev{256u, kParamIdBypass, 1.0};
    g_rtAllocCount.store(0u, std::memory_order_relaxed);
    g_rtAllocGuardArmed.store(true, std::memory_order_release);
    dsp.processBlock(inL.data(), inR.data(), outL.data(), outR.data(), kN, &ev, 1u);
    g_rtAllocGuardArmed.store(false, std::memory_order_release);
    check(g_rtAllocCount.load(std::memory_order_relaxed) == 0u,
          "Zero heap allocations during bypass automation crossfade");

    // Verify smooth transition around sample 256 (no hard step discontinuity)
    const float jumpAtBoundary = std::fabs(outL[256] - outL[255]);
    check(jumpAtBoundary < 0.08f, "Bypass transition must be clickless (smooth 10 ms ramp)");

    // After 10 ms (480 samples) -> at sample 900+, output must be bit-identical to dry input
    double dryDiff = 0.0;
    for (uint32_t i = 800u; i < kN; ++i) {
      dryDiff = std::max(dryDiff, std::fabs(static_cast<double>(outL[i] - inL[i])));
      dryDiff = std::max(dryDiff, std::fabs(static_cast<double>(outR[i] - inR[i])));
    }
    check(dryDiff == 0.0, "Settled bypass must output bit-exact dry signal");
    check(dsp.getTailSamples() == 0u, "Bypassed plugin must report 0 tail samples");
  }

  // 4. Reverse, Warp, Spring Reverb modes + Host Transport Sync + RT Zero-Alloc Audit
  {
    HydraDspAdapter dsp;
    check(dsp.prepare(48000.0, 256u), "Prepare for mode/transport test failed");

    const size_t modePresets[] = {4, 5, 6}; // Reverse Rhythmic, Accidental Warp, Spring Chamber
    for (size_t idx : modePresets) {
      HydraPluginState st = HydraPluginState::makeDefaults();
      st.dspParams = getFactoryPresets()[idx].values;
      dsp.applyPluginState(st);

      HostTransportState tr{};
      tr.valid = true;
      tr.playing = true;
      tr.tempoValid = true;
      tr.tempoBpm = 132.5;
      tr.projectTimeMusicValid = true;
      tr.projectTimeMusic = 4.0;
      tr.timeSigValid = true;
      tr.timeSigNumerator = 4;
      tr.timeSigDenominator = 4;

      std::vector<float> inL(1024u, 0.0f), inR(1024u, 0.0f), outL(1024u), outR(1024u);
      for (uint32_t i = 0; i < 256u; ++i) {
        inL[i] = 0.4f * std::sin(0.08f * static_cast<float>(i));
        inR[i] = 0.4f * std::cos(0.08f * static_cast<float>(i));
      }

      ParameterAutomationEvent autoEvs[3] = {
          {64u, HYDRA_DSP_PARAM_TONE, 0.75},
          {192u, HYDRA_DSP_PARAM_DELAY_WET, 0.80},
          {512u, HYDRA_DSP_PARAM_FEEDBACK, 0.60},
      };

      g_rtAllocCount.store(0u, std::memory_order_relaxed);
      g_rtAllocGuardArmed.store(true, std::memory_order_release);

      dsp.syncHostTransport(tr);
      dsp.processBlock(inL.data(), inR.data(), outL.data(), outR.data(), 1024u, autoEvs, 3u);
      // Zero-sample flush mode test
      dsp.processBlock(nullptr, nullptr, outL.data(), outR.data(), 0u, autoEvs, 1u);
      // Oversized block (> prepared 256) without reallocation
      dsp.processBlock(inL.data(), inR.data(), outL.data(), outR.data(), 1024u);
      const HydraTelemetrySnapshot snap = dsp.readTelemetry();

      g_rtAllocGuardArmed.store(false, std::memory_order_release);

      check(g_rtAllocCount.load(std::memory_order_relaxed) == 0u,
            "Zero heap allocations during mode preset " + std::to_string(idx) + " + transport + automation");
      check(std::fabs(snap.effectiveBpm - 132.5) < 0.01 && snap.playing,
            "Host transport BPM and playing state must reflect in lock-free telemetry");
      check(computeRms(outL, 0, 1024u) > 1e-4, "Mode preset " + std::to_string(idx) + " must output audible audio");
    }
  }

  // 5. Multi-instance isolation & sample-rate switch
  {
    HydraDspAdapter instA, instB;
    check(instA.prepare(44100.0, 256u), "instA prepare 44.1k failed");
    check(instB.prepare(96000.0, 512u), "instB prepare 96k failed");

    instA.setParameterPlain(HYDRA_DSP_PARAM_DELAY_MS, 120.0);
    instB.setParameterPlain(HYDRA_DSP_PARAM_DELAY_MS, 950.0);
    check(std::fabs(instA.getParameterPlain(HYDRA_DSP_PARAM_DELAY_MS) - 120.0) < 1e-6 &&
              std::fabs(instB.getParameterPlain(HYDRA_DSP_PARAM_DELAY_MS) - 950.0) < 1e-6,
          "Multi-instance parameters must remain strictly isolated");

    // Re-prepare instA at 96 kHz
    check(instA.prepare(96000.0, 1024u), "Sample-rate switch 44.1k -> 96k failed");
    check(std::fabs(instA.getParameterPlain(HYDRA_DSP_PARAM_DELAY_MS) - 120.0) < 1e-6,
          "Sample-rate switch must preserve parameter snapshot");
  }

  if (g_failures == 0) {
    std::cout << "[PASS] HydraVst3DspEquivalenceTest: canonical equivalence (44.1/48/96 kHz), zero RT heap allocations, clickless bypass, sub-block automation, transport sync, and multi-instance isolation verified.\n";
    return 0;
  }
  std::cerr << "[FAIL] HydraVst3DspEquivalenceTest: " << g_failures << " assertion(s) failed.\n";
  return 1;
}
