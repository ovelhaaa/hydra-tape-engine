/**
 * HYDRA Magnetic Tape Echo — M3.1 P0 Tempo Synchronization Regression Suite
 *
 * Verifies all host transport, manual BPM, Tap Tempo, TempoSource switching,
 * state restoration, validity toggling, and reset edge cases in HydraDspAdapter:
 *   1. Host BPM == 120.0 initial sync when restored/manual BPM != 120.0.
 *   2. Switching Host/Manual (0) -> Tap Tempo (1) -> tapping different BPM ->
 *      returning to Host/Manual (0) while host BPM remains unchanged (120.0).
 *   3. Manual BPM edit while host BPM is valid & constant -> manual BPM sticks
 *      until host BPM actually changes (then host BPM takes over cleanly).
 *   4. Restoring project state (`applyPluginState`) while host BPM remains
 *      unchanged (both with valid host tempo and with invalid host tempo).
 *   5. Host tempo becoming invalid (`tempoValid = false` or `valid = false`)
 *      and then becoming valid again at the same BPM.
 *   6. Tap Tempo mode ignores host BPM changes while active and resyncs when
 *      returning to Host/Manual.
 *   7. `triggerResetBuffer()` preserves host sync and manual override cleanly.
 *   8. Zero heap allocations during all transport sync and tap tempo operations.
 */

#include "HydraDspAdapter.h"

#include <atomic>
#include <cmath>
#include <cstdint>
#include <cstdlib>
#include <iostream>
#include <new>
#include <string>
#include <vector>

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

void operator delete(void* p) noexcept { std::free(p); }
void operator delete[](void* p) noexcept { std::free(p); }
void operator delete(void* p, std::size_t) noexcept { std::free(p); }
void operator delete[](void* p, std::size_t) noexcept { std::free(p); }

using namespace hydra::vst3;

namespace {

int g_failures = 0;

void check(bool cond, const std::string& msg) {
  if (!cond) {
    std::cerr << "[FAIL] " << msg << "\n";
    ++g_failures;
  }
}

void checkNear(double actual, double expected, double tol, const std::string& msg) {
  if (!std::isfinite(actual) || std::fabs(actual - expected) > tol) {
    std::cerr << "[FAIL] " << msg << " (expected " << expected << ", got " << actual << ")\n";
    ++g_failures;
  }
}

void runSilenceBlocks(HydraDspAdapter& dsp, uint32_t totalSamples, uint32_t blockSize = 512u) {
  std::vector<float> zero(blockSize, 0.0f);
  std::vector<float> outL(blockSize, 0.0f);
  std::vector<float> outR(blockSize, 0.0f);
  uint32_t done = 0u;
  while (done < totalSamples) {
    const uint32_t n = std::min(blockSize, totalSamples - done);
    dsp.processBlock(zero.data(), zero.data(), outL.data(), outR.data(), n);
    done += n;
  }
}

HostTransportState makeHostTransport(double bpm, bool tempoValid = true, bool valid = true, bool playing = true) {
  HostTransportState tr{};
  tr.valid = valid;
  tr.playing = playing;
  tr.tempoValid = tempoValid;
  tr.tempoBpm = bpm;
  tr.timeSigValid = true;
  tr.timeSigNumerator = 4;
  tr.timeSigDenominator = 4;
  return tr;
}

} // namespace

int main() {
  constexpr double kSr = 48000.0;
  std::vector<float> zero(512u, 0.0f), outL(512u, 0.0f), outR(512u, 0.0f);

  // 1. Initial sync when host BPM == 120.0 (same as old hardcoded default) while state BPM == 145.0
  {
    HydraDspAdapter dsp;
    check(dsp.prepare(kSr, 512u), "T1 prepare");
    HydraPluginState st = HydraPluginState::makeDefaults();
    st.tempoSource = 0;
    st.dspParams[HYDRA_DSP_PARAM_BPM] = 145.0;
    dsp.applyPluginState(st);

    checkNear(dsp.readTelemetry().effectiveBpm, 145.0, 0.05, "T1 pre-sync manual BPM should be 145");

    dsp.syncHostTransport(makeHostTransport(120.0, true, true));
    dsp.processBlock(zero.data(), zero.data(), outL.data(), outR.data(), 512u);

    checkNear(dsp.readTelemetry().effectiveBpm, 120.0, 0.05,
              "T1 host BPM 120.0 must immediately override restored 145.0 when tempoSource=Host/Manual");
    checkNear(dsp.getParameterPlain(HYDRA_DSP_PARAM_BPM), 120.0, 0.05,
              "T1 cached BPM param must reflect synced 120.0");
  }

  // 2. Host (120) -> Tap Tempo (tap ~90 BPM) -> Return to Host/Manual while host stays at 120.0
  {
    HydraDspAdapter dsp;
    check(dsp.prepare(kSr, 512u), "T2 prepare");

    const HostTransportState host120 = makeHostTransport(120.0, true, true);
    dsp.syncHostTransport(host120);
    dsp.processBlock(zero.data(), zero.data(), outL.data(), outR.data(), 512u);
    checkNear(dsp.readTelemetry().effectiveBpm, 120.0, 0.05, "T2 initial host 120 BPM");

    // Switch to Tap Tempo (1)
    dsp.setParameterPlain(kParamIdTempoSource, 1.0);
    // Tap at 90 BPM -> 666.67 ms = 32000 samples apart (4 taps to lock)
    for (int t = 0; t < 4; ++t) {
      dsp.syncHostTransport(host120);
      dsp.triggerTapTempo();
      runSilenceBlocks(dsp, 32000u, 512u);
    }
    const double tapBpm = dsp.readTelemetry().effectiveBpm;
    checkNear(tapBpm, 90.0, 1.5, "T2 Tap Tempo must follow ~90 BPM taps even while host is 120 BPM");

    // Host BPM jumps to 140 while still in Tap Tempo -> MUST be ignored
    dsp.syncHostTransport(makeHostTransport(140.0, true, true));
    dsp.processBlock(zero.data(), zero.data(), outL.data(), outR.data(), 512u);
    checkNear(dsp.readTelemetry().effectiveBpm, 90.0, 1.5,
              "T2 Tap Tempo must ignore host BPM changes while active");

    // Return host to unchanged 120.0 and switch back to Host/Manual (0)
    dsp.setParameterPlain(kParamIdTempoSource, 0.0);
    dsp.syncHostTransport(host120);
    dsp.processBlock(zero.data(), zero.data(), outL.data(), outR.data(), 512u);
    checkNear(dsp.readTelemetry().effectiveBpm, 120.0, 0.05,
              "T2 returning from Tap Tempo to Host/Manual MUST resync to unchanged host 120 BPM");
  }

  // 3. Manual BPM edit while host BPM is constant (120) -> persists until host BPM changes
  {
    HydraDspAdapter dsp;
    check(dsp.prepare(kSr, 512u), "T3 prepare");

    const HostTransportState host120 = makeHostTransport(120.0, true, true);
    dsp.syncHostTransport(host120);
    dsp.processBlock(zero.data(), zero.data(), outL.data(), outR.data(), 512u);
    checkNear(dsp.readTelemetry().effectiveBpm, 120.0, 0.05, "T3 initial host 120");

    // User manually dials BPM to 136 while host stays constant at 120
    dsp.setParameterPlain(HYDRA_DSP_PARAM_BPM, 136.0);
    dsp.syncHostTransport(host120);
    dsp.processBlock(zero.data(), zero.data(), outL.data(), outR.data(), 512u);
    checkNear(dsp.readTelemetry().effectiveBpm, 136.0, 0.05,
              "T3 manual BPM edit must hold while host BPM remains unchanged");

    // Host BPM changes to 128 -> host takes over cleanly
    dsp.syncHostTransport(makeHostTransport(128.0, true, true));
    dsp.processBlock(zero.data(), zero.data(), outL.data(), outR.data(), 512u);
    checkNear(dsp.readTelemetry().effectiveBpm, 128.0, 0.05,
              "T3 subsequent host BPM change must resync cleanly over manual override");
  }

  // 4. Restoring project state (`applyPluginState`) while host BPM stays unchanged
  {
    HydraDspAdapter dsp;
    check(dsp.prepare(kSr, 512u), "T4 prepare");

    const HostTransportState host128 = makeHostTransport(128.0, true, true);
    dsp.syncHostTransport(host128);
    dsp.processBlock(zero.data(), zero.data(), outL.data(), outR.data(), 512u);
    checkNear(dsp.readTelemetry().effectiveBpm, 128.0, 0.05, "T4 initial host 128");

    // Restore project with saved BPM 96, tempoSource = 0 while host is still valid at 128
    HydraPluginState restored = HydraPluginState::makeDefaults();
    restored.tempoSource = 0;
    restored.dspParams[HYDRA_DSP_PARAM_BPM] = 96.0;
    dsp.applyPluginState(restored);

    dsp.syncHostTransport(host128);
    dsp.processBlock(zero.data(), zero.data(), outL.data(), outR.data(), 512u);
    checkNear(dsp.readTelemetry().effectiveBpm, 128.0, 0.05,
              "T4 state restore with valid unchanged host BPM 128 must resync to host 128");

    // Restore project with saved BPM 96, tempoSource = 0 when host tempo is INVALID -> keep 96
    dsp.applyPluginState(restored);
    dsp.syncHostTransport(makeHostTransport(128.0, false, true));
    dsp.processBlock(zero.data(), zero.data(), outL.data(), outR.data(), 512u);
    checkNear(dsp.readTelemetry().effectiveBpm, 96.0, 0.05,
              "T4 state restore with invalid host tempo must preserve restored 96 BPM");
  }

  // 5. Host tempo becoming invalid and valid again at the same BPM
  {
    HydraDspAdapter dsp;
    check(dsp.prepare(kSr, 512u), "T5 prepare");

    const HostTransportState host115 = makeHostTransport(115.0, true, true);
    dsp.syncHostTransport(host115);
    dsp.processBlock(zero.data(), zero.data(), outL.data(), outR.data(), 512u);
    checkNear(dsp.readTelemetry().effectiveBpm, 115.0, 0.05, "T5 initial host 115");

    // Host tempo drops invalid (`tempoValid = false`), user edits manual BPM to 142
    dsp.syncHostTransport(makeHostTransport(115.0, false, true));
    dsp.setParameterPlain(HYDRA_DSP_PARAM_BPM, 142.0);
    dsp.processBlock(zero.data(), zero.data(), outL.data(), outR.data(), 512u);
    checkNear(dsp.readTelemetry().effectiveBpm, 142.0, 0.05, "T5 manual 142 while host tempo invalid");

    // Host tempo returns valid at the SAME 115 BPM -> MUST resync to 115
    dsp.syncHostTransport(host115);
    dsp.processBlock(zero.data(), zero.data(), outL.data(), outR.data(), 512u);
    checkNear(dsp.readTelemetry().effectiveBpm, 115.0, 0.05,
              "T5 host tempo returning valid at unchanged 115 BPM must resync immediately");

    // Missing ProcessContext (`valid = false`) then valid again
    dsp.syncHostTransport(makeHostTransport(115.0, false, false));
    dsp.setParameterPlain(HYDRA_DSP_PARAM_BPM, 88.0);
    dsp.processBlock(zero.data(), zero.data(), outL.data(), outR.data(), 512u);
    checkNear(dsp.readTelemetry().effectiveBpm, 88.0, 0.05, "T5 manual 88 while transport missing");

    dsp.syncHostTransport(host115);
    dsp.processBlock(zero.data(), zero.data(), outL.data(), outR.data(), 512u);
    checkNear(dsp.readTelemetry().effectiveBpm, 115.0, 0.05,
              "T5 transport returning valid at unchanged 115 BPM must resync immediately");
  }

  // 6. ResetBuffer + RT Zero-Alloc verification across full tempo transition cycle
  {
    HydraDspAdapter dsp;
    check(dsp.prepare(kSr, 512u), "T6 prepare");

    const HostTransportState host120 = makeHostTransport(120.0, true, true);
    const HostTransportState host134 = makeHostTransport(134.0, true, true);

    g_rtAllocCount.store(0u, std::memory_order_relaxed);
    g_rtAllocGuardArmed.store(true, std::memory_order_release);

    dsp.syncHostTransport(host134);
    dsp.processBlock(zero.data(), zero.data(), outL.data(), outR.data(), 512u);
    dsp.triggerResetBuffer();
    dsp.syncHostTransport(host134);
    dsp.processBlock(zero.data(), zero.data(), outL.data(), outR.data(), 512u);

    dsp.setParameterPlain(kParamIdTempoSource, 1.0);
    dsp.triggerTapTempo();
    dsp.processBlock(zero.data(), zero.data(), outL.data(), outR.data(), 512u);
    dsp.setParameterPlain(kParamIdTempoSource, 0.0);
    dsp.syncHostTransport(host120);
    dsp.processBlock(zero.data(), zero.data(), outL.data(), outR.data(), 512u);

    g_rtAllocGuardArmed.store(false, std::memory_order_release);

    check(g_rtAllocCount.load(std::memory_order_relaxed) == 0u,
          "T6 zero heap allocations across tempo sync, reset, and tap transitions");
    checkNear(dsp.readTelemetry().effectiveBpm, 120.0, 0.05,
              "T6 post-reset and tap-return sync to 120 BPM");
  }

  if (g_failures == 0) {
    std::cout << "[PASS] HydraVst3TempoSyncTest: all 6 tempo synchronization regression scenarios & RT zero-alloc checks passed.\n";
    return 0;
  }
  std::cerr << "[FAIL] HydraVst3TempoSyncTest: " << g_failures << " assertion(s) failed.\n";
  return 1;
}
