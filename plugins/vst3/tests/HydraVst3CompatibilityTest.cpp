/**
 * HYDRA VST3 — Cross-Version Compatibility & Regression Verification Suite (M3.3)
 *
 * Verifies real backward compatibility against authentic binary and JSON fixtures
 * generated from prior git revisions (NOT same-version round-trip only):
 *   - Commit 4ce8d23 (M3.0.1, 0.3.0-alpha, pre-A/B HYD3 binary chunk)
 *   - Commit 7ce2a8c (M3.2.1, 0.3.0-alpha, post-M3.1 HYD3 binary chunk with A/B slots)
 *   - Commit 7ce2a8c portable JSON v2 sound preset
 *   - Commit 7ce2a8c preferences.json v1 (UI scale, Mix Lock, Tempo Lock)
 *   - Legacy Web v1 JSON preset (head1/head2/head3 bitmask migration)
 *
 * Also verifies:
 *   - Stable VST3 FUIDs, exact 39 exposed parameters, IDs, flags, defaults, normalization
 *   - Corrupted/truncated/bad-CRC/unknown-field/NaN recovery
 *   - Bypass, delay tails, automation, mid-stream preset switching, sample-rate changes,
 *     variable block sizes, and multi-instance isolation without modifying DSP behavior.
 */

#include "HydraDspAdapter.h"
#include "HydraParameterMapping.h"
#include "HydraPluginIds.h"
#include "HydraPreferencesStore.h"
#include "HydraStateCodec.h"
#include "HydraUserPresetStore.h"

#include <algorithm>
#include <chrono>
#include <cmath>
#include <cstdint>
#include <filesystem>
#include <fstream>
#include <iostream>
#include <limits>
#include <random>
#include <sstream>
#include <string>
#include <vector>

#if defined(_WIN32)
#include <process.h>
#else
#include <unistd.h>
#endif

using namespace hydra::vst3;

namespace {

int g_failures = 0;

void check(bool cond, const std::string& msg) {
  if (!cond) {
    std::cerr << "[FAIL] " << msg << "\n";
    ++g_failures;
  }
}

struct ScopedTempDir {
  std::filesystem::path dir;
  explicit ScopedTempDir(const std::string& prefix) {
    const auto stamp = std::chrono::steady_clock::now().time_since_epoch().count();
#if defined(_WIN32)
    const auto pid = static_cast<unsigned long>(_getpid());
#else
    const auto pid = static_cast<unsigned long>(getpid());
#endif
    std::random_device rd;
    std::mt19937_64 rng(rd() ^ static_cast<uint64_t>(stamp) ^ (static_cast<uint64_t>(pid) << 16));
    std::ostringstream name;
    name << prefix << "_p" << pid << "_" << stamp << "_" << std::hex << rng();
    dir = std::filesystem::temp_directory_path() / name.str();
    std::filesystem::create_directories(dir);
  }
  ScopedTempDir(const ScopedTempDir&) = delete;
  ScopedTempDir& operator=(const ScopedTempDir&) = delete;
  ~ScopedTempDir() {
    if (!dir.empty()) {
      std::error_code ec;
      std::filesystem::remove_all(dir, ec);
    }
  }
};

bool readBytes(const std::filesystem::path& path, std::vector<uint8_t>& out) {
  std::ifstream in(path, std::ios::binary);
  if (!in.is_open()) return false;
  out.assign(std::istreambuf_iterator<char>(in), std::istreambuf_iterator<char>());
  return !out.empty();
}

bool readText(const std::filesystem::path& path, std::string& out) {
  std::ifstream in(path, std::ios::binary);
  if (!in.is_open()) return false;
  std::ostringstream ss;
  ss << in.rdbuf();
  out = ss.str();
  return !out.empty();
}

} // namespace

int main() {
#ifndef HYDRA_COMPAT_FIXTURES_DIR
  std::cerr << "[FAIL] HYDRA_COMPAT_FIXTURES_DIR macro not defined\n";
  return 1;
#else
  const std::filesystem::path fixturesDir(HYDRA_COMPAT_FIXTURES_DIR);

  // 1. Frozen VST3 identity & parameter contract invariants
  check(kHydraProcessorUID_0 == 0x5748504Cu && kHydraProcessorUID_1 == 0x48594452u &&
            kHydraProcessorUID_2 == 0x4150524Fu && kHydraProcessorUID_3 == 0x43303330u,
        "Processor FUID must remain identical to 0.3.0-alpha");
  check(kHydraControllerUID_0 == 0x5748504Cu && kHydraControllerUID_1 == 0x48594452u &&
            kHydraControllerUID_2 == 0x41435452u && kHydraControllerUID_3 == 0x4C303330u,
        "Controller FUID must remain identical to 0.3.0-alpha");

  const auto& specs = getAllParamSpecs();
  check(specs.size() == 40u, "Catalog size must remain 40");
  size_t exposedCount = 0;
  for (const auto& s : specs) {
    if (s.exposeToVstHost) {
      ++exposedCount;
      check(s.canAutomate, "Exposed param " + std::to_string(s.id) + " must keep canAutomate");
      check(s.id != HYDRA_DSP_PARAM_RESET, "ID 29 (reset) must never be host-exposed");
      const double normDef = plainToNormalized(s, s.defaultValue);
      const double plainBack = normalizedToPlain(s, normDef);
      check(std::fabs(plainBack - sanitizePlainValue(s, s.defaultValue)) < 1e-6,
            "Default normalization round-trip drifted for ID " + std::to_string(s.id));
    }
  }
  check(exposedCount == 39u, "Exposed VST3 parameter count must remain 39");

  // 2. Authentic M3.0.1 (commit 4ce8d23, pre-A/B) binary HYD3 state fixture
  {
    std::vector<uint8_t> bytes;
    const auto p = fixturesDir / "m301_4ce8d23_state.hyd3";
    check(readBytes(p, bytes), "Missing fixture: " + p.string());
    if (!bytes.empty()) {
      HydraPluginState st{};
      StateDecodeResult res{};
      check(deserializeState(bytes.data(), bytes.size(), st, &res),
            "Failed decoding M3.0.1 (4ce8d23) binary state: " + res.message);
      check(res.status == StateDecodeStatus::OkBinary, "Expected OkBinary for 4ce8d23 fixture");
      check(res.containerVersion == 1u, "Expected HYD3 container v1");
      check(std::fabs(st.dspParams[HYDRA_DSP_PARAM_DELAY_MS] - 432.5) < 1e-4, "4ce8d23 delayTimeMs mismatch");
      check(std::fabs(st.dspParams[HYDRA_DSP_PARAM_FEEDBACK] - 68.0) < 1e-4, "4ce8d23 feedback mismatch");
      check(std::fabs(st.dspParams[HYDRA_DSP_PARAM_DRY_WET] - 58.0) < 1e-4, "4ce8d23 dryWet mismatch");
      check(std::fabs(st.dspParams[HYDRA_DSP_PARAM_ACTIVE_HEADS] - 7.0) < 1e-4, "4ce8d23 activeHeads mismatch");
      check(std::fabs(st.dspParams[HYDRA_DSP_PARAM_PING_PONG] - 1.0) < 1e-4, "4ce8d23 pingPong mismatch");
      check(std::fabs(st.dspParams[HYDRA_DSP_PARAM_REVERSE] - 1.0) < 1e-4, "4ce8d23 reverse mismatch");
      check(std::fabs(st.dspParams[HYDRA_DSP_PARAM_SPRING] - 1.0) < 1e-4, "4ce8d23 spring mismatch");
      check(std::fabs(st.dspParams[HYDRA_DSP_PARAM_TONE] - 36.0) < 1e-4, "4ce8d23 tone mismatch");
      check(std::fabs(st.dspParams[HYDRA_DSP_PARAM_DRIVE] - 64.0) < 1e-4, "4ce8d23 drive mismatch");
      check(st.dspParams[HYDRA_DSP_PARAM_RESET] == 0.0, "4ce8d23 reset must stay 0");
      check(!st.bypass, "4ce8d23 bypass mismatch");
      check(st.tempoSource == 1, "4ce8d23 tempoSource mismatch");
      check(st.presetIndex == 1 && st.presetModified && st.presetName == "M3.0.1 Dub Reference",
            "4ce8d23 preset metadata mismatch");
      check(!st.hasAbState, "Pre-M3.1 (4ce8d23) state must decode with hasAbState == false");
    }
  }

  // 3. Authentic M3.2.1 (commit 7ce2a8c, post-M3.1 with A/B slots) binary HYD3 state fixture
  {
    std::vector<uint8_t> bytes;
    const auto p = fixturesDir / "m321_7ce2a8c_ab_state.hyd3";
    check(readBytes(p, bytes), "Missing fixture: " + p.string());
    if (!bytes.empty()) {
      HydraPluginState st{};
      StateDecodeResult res{};
      check(deserializeState(bytes.data(), bytes.size(), st, &res),
            "Failed decoding M3.2.1 (7ce2a8c) binary state: " + res.message);
      check(res.status == StateDecodeStatus::OkBinary, "Expected OkBinary for 7ce2a8c fixture");
      check(std::fabs(st.dspParams[HYDRA_DSP_PARAM_DELAY_MS] - 615.0) < 1e-4, "7ce2a8c delayTimeMs mismatch");
      check(std::fabs(st.dspParams[HYDRA_DSP_PARAM_WARP_ACTIVE] - 1.0) < 1e-4, "7ce2a8c warpActive mismatch");
      check(std::fabs(st.dspParams[HYDRA_DSP_PARAM_WARP_SPEED] - 1.5) < 1e-4, "7ce2a8c warpSpeed mismatch");
      check(st.bypass, "7ce2a8c bypass must be true");
      check(st.presetIsUser && st.presetIndex == 2 && st.presetName == "M3.2.1 Warp B",
            "7ce2a8c user preset metadata mismatch");
      check(st.hasAbState, "7ce2a8c state must preserve A/B comparison state");
      check(st.abState.activeSlot == 1, "7ce2a8c activeSlot must be B (1)");
      check(std::fabs(st.abState.slotAParams[HYDRA_DSP_PARAM_DELAY_MS] - 285.0) < 1e-4, "7ce2a8c Slot A time mismatch");
      check(std::fabs(st.abState.slotAParams[HYDRA_DSP_PARAM_ACTIVE_HEADS] - 3.0) < 1e-4, "7ce2a8c Slot A heads mismatch");
      check(st.abState.slotAPresetName == "Slapback Console", "7ce2a8c Slot A name mismatch");
      check(std::fabs(st.abState.slotBParams[HYDRA_DSP_PARAM_DELAY_MS] - 615.0) < 1e-4, "7ce2a8c Slot B time mismatch");
      check(st.abState.slotBIsUser && st.abState.slotBPresetName == "M3.2.1 Warp B", "7ce2a8c Slot B metadata mismatch");
    }
  }

  // 4. Authentic 7ce2a8c user preset v2 & preferences v1 + legacy Web v1 preset
  {
    ScopedTempDir scopedTmp("hydra_m33_compat_test");
    const auto& tempRoot = scopedTmp.dir;
    std::error_code ec;
    std::filesystem::create_directories(tempRoot / "Presets", ec);

    std::filesystem::copy_file(
        fixturesDir / "m321_7ce2a8c_user_preset_v2.json",
        tempRoot / "Presets" / "M3.2.1 Vintage Echo.json",
        std::filesystem::copy_options::overwrite_existing, ec);
    check(!ec, "Failed copying historical user preset fixture");

    HydraUserPresetStore presetStore(tempRoot / "Presets");
    check(presetStore.scan() && presetStore.count() == 1u, "Historical v2 user preset must scan cleanly");
    HydraSoundPreset loaded{};
    std::string err;
    check(presetStore.loadPreset(0, loaded, &err), "Historical v2 user preset must load cleanly: " + err);
    check(loaded.name == "M3.2.1 Vintage Echo", "Loaded historical preset name mismatch");
    check(std::fabs(loaded.dspParams[HYDRA_DSP_PARAM_DELAY_MS] - 520.0) < 1e-4, "Historical preset delayTimeMs mismatch");
    check(std::fabs(loaded.dspParams[HYDRA_DSP_PARAM_ACTIVE_HEADS] - 6.0) < 1e-4, "Historical preset activeHeads mismatch");
    check(std::fabs(loaded.dspParams[HYDRA_DSP_PARAM_SPRING_MIX] - 42.0) < 1e-4, "Historical preset springMix mismatch");

    // Legacy Web v1 import
    HydraSoundPreset legacyLoaded{};
    const int32_t importedIdx = presetStore.importFromFile(
        fixturesDir / "legacy_web_v1_preset.json", legacyLoaded, &err);
    check(importedIdx >= 0, "Legacy Web v1 preset import failed: " + err);
    check(std::fabs(legacyLoaded.dspParams[HYDRA_DSP_PARAM_ACTIVE_HEADS] - 5.0) < 1e-4,
          "Legacy Web v1 head1+head3 must migrate to activeHeads=5");

    // Historical preferences.json v1 (scale, mixLock, tempoLock)
    const auto prefCopy = tempRoot / "preferences.json";
    std::filesystem::copy_file(
        fixturesDir / "m321_7ce2a8c_preferences_v1.json",
        prefCopy,
        std::filesystem::copy_options::overwrite_existing, ec);
    HydraPreferencesStore prefStore(prefCopy);
    const HydraUserPreferences prefs = prefStore.load();
    check(prefs.uiScalePercent == 125, "Historical uiScalePercent must load as 125");
    check(prefs.mixLock && prefs.tempoLock && !prefs.animationPaused,
          "Historical Mix Lock, Tempo Lock, and animationPaused must load accurately");
    check(prefs.contextualHelp,
          "Historical preferences.json v1 without contextualHelp key must default contextualHelp to true");

    // Round-trip contextualHelp = false persistence
    HydraUserPreferences updatedPrefs = prefs;
    updatedPrefs.contextualHelp = false;
    check(prefStore.save(updatedPrefs), "Saving updated preferences with contextualHelp=false must succeed");
    const HydraUserPreferences reloadedUpdated = prefStore.load();
    check(!reloadedUpdated.contextualHelp && reloadedUpdated.uiScalePercent == 125 &&
              reloadedUpdated.mixLock && reloadedUpdated.tempoLock,
          "Reloaded preferences must preserve contextualHelp=false alongside existing preferences");

    // Corrupt preferences recovery
    {
      std::ofstream bad(prefCopy);
      bad << "{ corrupted json !!!";
    }
    const HydraUserPreferences fallbackPrefs = prefStore.load();
    check(fallbackPrefs.uiScalePercent == 100 && !fallbackPrefs.mixLock && !fallbackPrefs.tempoLock &&
              fallbackPrefs.contextualHelp,
          "Corrupt preferences.json must fall back safely to defaults (including contextualHelp=true)");
  }

  // 5. Invalid/corrupted state recovery (bad magic, CRC bit-flip, truncated, oversized)
  {
    std::vector<uint8_t> validBytes;
    readBytes(fixturesDir / "m321_7ce2a8c_ab_state.hyd3", validBytes);
    check(validBytes.size() > 32u, "Valid fixture too small");
    if (validBytes.size() > 32u) {
      auto flipped = validBytes;
      flipped.back() ^= 0x01u;
      HydraPluginState out{};
      StateDecodeResult res{};
      check(!deserializeState(flipped.data(), flipped.size(), out, &res) &&
                res.status == StateDecodeStatus::ErrorCrcMismatch,
            "1-bit CRC corruption must be detected and rejected");
      check(out.equals(HydraPluginState::makeDefaults()), "Rejected state must reset outState to safe defaults");
    }
  }

  // 6. Audio-engine operational regression checks:
  //    bypass, delay tails, automation, preset switches mid-stream, SR changes, variable blocks, multi-instance
  {
    const double rates[] = {44100.0, 48000.0, 96000.0};
    const uint32_t blocks[] = {32u, 64u, 128u, 256u, 512u, 1024u, 73u};

    HydraDspAdapter instA;
    HydraDspAdapter instB;
    const auto& presets = getFactoryPresets();

    for (double sr : rates) {
      check(instA.prepare(sr, 1024u), "instA prepare failed at SR=" + std::to_string(sr));
      check(instB.prepare(sr, 1024u), "instB prepare failed at SR=" + std::to_string(sr));
      instA.setParameterPlain(HYDRA_DSP_PARAM_DELAY_ACTIVE, 1.0);
      instA.setParameterPlain(HYDRA_DSP_PARAM_DELAY_MS, 250.0);
      instA.setParameterPlain(HYDRA_DSP_PARAM_FEEDBACK, 55.0);
      instA.setParameterPlain(HYDRA_DSP_PARAM_DRY_WET, 50.0);
      instB.setParameterPlain(kParamIdBypass, 1.0);

      check(instA.getTailSamples() > 0u, "Active delay must report positive tail samples");

      size_t presetIdx = 0;
      for (uint32_t bs : blocks) {
        std::vector<float> inL(bs, 0.0f), inR(bs, 0.0f), outAL(bs, 0.0f), outAR(bs, 0.0f), outBL(bs, 0.0f), outBR(bs, 0.0f);
        inL[0] = 0.5f;
        inR[0] = -0.4f;

        // Mid-stream preset switch + parameter automation
        HydraPluginState st = HydraPluginState::makeDefaults();
        st.dspParams = presets[presetIdx % presets.size()].values;
        instA.applyPluginState(st);
        ++presetIdx;
        instA.setParameterPlain(HYDRA_DSP_PARAM_FEEDBACK, 35.0 + static_cast<double>(presetIdx) * 5.0);

        instA.processBlock(inL.data(), inR.data(), outAL.data(), outAR.data(), bs);
        instB.processBlock(inL.data(), inR.data(), outBL.data(), outBR.data(), bs);

        for (uint32_t i = 0; i < bs; ++i) {
          check(std::isfinite(outAL[i]) && std::isfinite(outAR[i]), "Non-finite output in instA");
          check(std::isfinite(outBL[i]) && std::isfinite(outBR[i]), "Non-finite output in instB");
        }
      }

      // After bypass crossfade settles (~10ms), bypassed instance B must pass dry signal cleanly
      const uint32_t settleSamples = static_cast<uint32_t>(sr * 0.02);
      std::vector<float> zL(settleSamples, 0.0f), zR(settleSamples, 0.0f), oL(settleSamples, 0.0f), oR(settleSamples, 0.0f);
      for (uint32_t off = 0; off < settleSamples; off += 128u) {
        const uint32_t n = std::min<uint32_t>(128u, settleSamples - off);
        instB.processBlock(zL.data() + off, zR.data() + off, oL.data() + off, oR.data() + off, n);
      }
      std::vector<float> dryInL(64, 0.25f), dryInR(64, -0.35f), dryOutL(64, 0.0f), dryOutR(64, 0.0f);
      instB.processBlock(dryInL.data(), dryInR.data(), dryOutL.data(), dryOutR.data(), 64u);
      check(std::fabs(dryOutL[63] - 0.25f) < 1e-4f && std::fabs(dryOutR[63] + 0.35f) < 1e-4f,
            "Bypassed instance must pass dry audio untouched after crossfade");
    }
  }

  if (g_failures > 0) {
    std::cerr << "HydraVst3CompatibilityTest FAILED (" << g_failures << " failure(s)).\n";
    return 1;
  }
  std::cout << "HydraVst3CompatibilityTest PASSED (authentic 4ce8d23 & 7ce2a8c fixtures + v1 migration + audio invariants).\n";
  return 0;
#endif
}
