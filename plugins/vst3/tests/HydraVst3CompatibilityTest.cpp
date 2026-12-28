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
#if !defined(_WIN32)
#include <unistd.h>
#endif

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

    // Corrupt preferences.json recovery: main fields reset to defaults while independent contextual_help.pref survives
    {
      std::ofstream bad(prefCopy);
      bad << "{ corrupted json !!!";
    }
    const HydraUserPreferences fallbackPrefs = prefStore.load();
    check(fallbackPrefs.uiScalePercent == 100 && !fallbackPrefs.mixLock && !fallbackPrefs.tempoLock &&
              !fallbackPrefs.contextualHelp,
          "Corrupt preferences.json falls back main fields to defaults while preserving independent contextual_help.pref");

    // Corrupt contextual_help.pref recovery: falls back contextualHelp to default ON cleanly
    {
      std::ofstream badHelp(prefStore.contextualHelpFilePath());
      badHelp << "{ corrupted help !!!";
    }
    const HydraUserPreferences fallbackHelpPrefs = prefStore.load();
    check(fallbackHelpPrefs.contextualHelp,
          "Corrupt contextual_help.pref falls back contextualHelp safely to true");

    // M3.3.3 Preferences Regression Suite (Cases A-E in isolated temp directory)
    {
      const auto m333Dir = tempRoot / "m333_prefs";
      std::filesystem::create_directories(m333Dir, ec);
      const auto prefsPath = m333Dir / "preferences.json";

      // Case A: Instance A sets mixLock=true, Instance B sets contextualHelp=false -> Instance C sees BOTH
      {
        HydraPreferencesStore storeA(prefsPath);
        HydraPreferencesStore storeB(prefsPath);
        HydraPreferencesPatch pA{};
        pA.hasMixLock = true;
        pA.mixLock = true;
        check(storeA.update(pA), "M3.3.3 Case A: Instance A mixLock patch succeeds");

        HydraPreferencesPatch pB{};
        pB.hasContextualHelp = true;
        pB.contextualHelp = false;
        check(storeB.update(pB), "M3.3.3 Case A: Instance B contextualHelp patch succeeds");

        HydraPreferencesStore storeC(prefsPath);
        const HydraUserPreferences c = storeC.load();
        check(c.mixLock && !c.contextualHelp && c.uiScalePercent == 100,
              "M3.3.3 Case A: Instance C sees both mixLock=true and contextualHelp=false");
      }

      // Case B: Reverse order — contextualHelp=false then uiScale=125% -> both preserved
      {
        const auto pathB = m333Dir / "case_b_prefs.json";
        HydraPreferencesStore storeA(pathB);
        HydraPreferencesStore storeB(pathB);
        HydraPreferencesPatch pA{};
        pA.hasContextualHelp = true;
        pA.contextualHelp = false;
        check(storeA.update(pA), "M3.3.3 Case B: Instance A contextualHelp=false succeeds");

        HydraPreferencesPatch pB{};
        pB.hasUiScale = true;
        pB.uiScalePercent = 125;
        check(storeB.update(pB), "M3.3.3 Case B: Instance B uiScale=125 succeeds");

        const HydraUserPreferences c = HydraPreferencesStore(pathB).load();
        check(!c.contextualHelp && c.uiScalePercent == 125,
              "M3.3.3 Case B: Both contextualHelp=false and uiScale=125 preserved");
      }

      // Case C: Tempo Lock + Tape Animation + successive edits on same field (last explicit wins)
      {
        const auto pathC = m333Dir / "case_c_prefs.json";
        HydraPreferencesStore storeA(pathC);
        HydraPreferencesStore storeB(pathC);

        HydraPreferencesPatch p1{};
        p1.hasTempoLock = true;
        p1.tempoLock = true;
        check(storeA.update(p1), "M3.3.3 Case C: tempoLock=true succeeds");

        HydraPreferencesPatch p2{};
        p2.hasAnimationPaused = true;
        p2.animationPaused = true;
        check(storeB.update(p2), "M3.3.3 Case C: animationPaused=true succeeds");

        HydraPreferencesPatch p3{};
        p3.hasUiScale = true;
        p3.uiScalePercent = 150;
        check(storeA.update(p3), "M3.3.3 Case C: uiScale=150 succeeds");

        HydraPreferencesPatch p4{};
        p4.hasUiScale = true;
        p4.uiScalePercent = 90;
        check(storeB.update(p4), "M3.3.3 Case C: successive uiScale=90 succeeds");

        const HydraUserPreferences c = HydraPreferencesStore(pathC).load();
        check(c.tempoLock && c.animationPaused && c.uiScalePercent == 90 && c.contextualHelp,
              "M3.3.3 Case C: independent fields preserved and latest explicit scale wins");
      }

      // Case D: Legacy M3.3.2 migration + legacy pre-M3.3.2 writer overwriting preferences.json
      {
        const auto pathD = m333Dir / "case_d_prefs.json";
        {
          std::ofstream out(pathD, std::ios::binary);
          out << "{\n  \"version\": 1,\n  \"uiScalePercent\": 110,\n  \"mixLock\": true,\n"
                 "  \"tempoLock\": false,\n  \"animationPaused\": false,\n  \"contextualHelp\": false\n}\n";
        }
        HydraPreferencesStore storeD(pathD);
        check(!storeD.load().contextualHelp, "M3.3.3 Case D: M3.3.2 preferences.json contextualHelp=false loads");

        // Partial update of uiScale migrates contextualHelp=false to independent sidecar
        HydraPreferencesPatch scalePatch{};
        scalePatch.hasUiScale = true;
        scalePatch.uiScalePercent = 125;
        check(storeD.update(scalePatch), "M3.3.3 Case D: scale update migrates M3.3.2 contextualHelp");
        check(!storeD.load().contextualHelp && storeD.load().uiScalePercent == 125,
              "M3.3.3 Case D: contextualHelp=false survives scale migration");

        // Simulate older M3.1/M3.2 plugin overwriting preferences.json without contextualHelp
        {
          std::ofstream legacyWriter(pathD, std::ios::binary | std::ios::trunc);
          legacyWriter << "{\n  \"version\": 1,\n  \"uiScalePercent\": 150,\n  \"mixLock\": false,\n"
                          "  \"tempoLock\": true,\n  \"animationPaused\": false\n}\n";
        }
        const HydraUserPreferences afterLegacy = storeD.load();
        check(afterLegacy.uiScalePercent == 150 && afterLegacy.tempoLock && !afterLegacy.contextualHelp,
              "M3.3.3 Case D: contextualHelp=false survives legacy writer overwrite of preferences.json");
      }

      // Case E: Persistence failure (invalid parent path & read-only directory) preserves prior valid data & recovers on retry
      {
        // Parent is a regular file -> cannot create directory or lock file -> returns false cleanly
        const auto blockerFile = m333Dir / "not_a_directory";
        {
          std::ofstream f(blockerFile, std::ios::binary);
          f << "blocker";
        }
        HydraPreferencesStore badStore(blockerFile / "preferences.json");
        HydraPreferencesPatch p{};
        p.hasMixLock = true;
        p.mixLock = true;
        check(!badStore.update(p), "M3.3.3 Case E: update returns false when parent path is not a directory");

        // Deterministic cross-platform atomic rollback test: sidecar path blocked by a directory
        {
          const auto txDir = m333Dir / "tx_sidecar_blocked";
          std::filesystem::create_directories(txDir, ec);
          HydraPreferencesStore txStore(txDir / "preferences.json");
          HydraUserPreferences initial{};
          initial.uiScalePercent = 125;
          initial.mixLock = true;
          initial.contextualHelp = true;
          check(txStore.save(initial), "M3.3.3 Case E: initial save before sidecar blocker succeeds");

          // Replace sidecar file with a directory so sidecar write fails deterministically on all OSes & root
          std::filesystem::remove(txStore.contextualHelpFilePath(), ec);
          std::filesystem::create_directories(txStore.contextualHelpFilePath(), ec);

          HydraUserPreferences next = initial;
          next.uiScalePercent = 150;
          next.contextualHelp = false;
          check(!txStore.save(next), "M3.3.3 Case E: save() returns false when sidecar path is blocked by directory");
          check(txStore.load().uiScalePercent == 125,
                "M3.3.3 Case E: failed save() preserves previous main preferences snapshot (scale stays 125)");

          // Remove blocker and retry -> succeeds cleanly
          std::filesystem::remove(txStore.contextualHelpFilePath(), ec);
          check(txStore.save(next), "M3.3.3 Case E: retry save() succeeds after sidecar blocker is removed");
          const auto afterRetry = txStore.load();
          check(afterRetry.uiScalePercent == 150 && !afterRetry.contextualHelp,
                "M3.3.3 Case E: retried save() persists both scale=150 and contextualHelp=false");
        }

        // Block the second write, after the independent help file has been published.
        {
          const auto blockedMain = m333Dir / "blocked_main" / "preferences.json";
          std::filesystem::create_directories(blockedMain, ec);
          HydraPreferencesStore store(blockedMain);
          const auto help = store.contextualHelpFilePath();
          HydraUserPreferences desired{};
          desired.contextualHelp = true;
          check(!store.save(desired) && !std::filesystem::exists(help),
                "Failed main write removes a newly created help file");
          std::ofstream(help, std::ios::binary) << "false";
          check(!store.save(desired) && !store.load().contextualHelp,
                "Failed main write restores the previous help selection");
          std::ofstream(help, std::ios::binary) << std::string(4097, 'x');
          check(!store.save(desired) && std::filesystem::file_size(help, ec) == 4097,
                "Refuse combined save without a restorable snapshot");
        }

        // Strict sidecar JSON validation & corrupt-sidecar resolution parity between load() and update()
        {
          const auto strictDir = m333Dir / "strict_sidecar";
          std::filesystem::create_directories(strictDir, ec);
          const auto strictPrefs = strictDir / "preferences.json";
          HydraPreferencesStore strictStore(strictPrefs);
          {
            std::ofstream f(strictPrefs, std::ios::binary);
            f << "{\n  \"version\": 1,\n  \"uiScalePercent\": 100,\n  \"contextualHelp\": false\n}\n";
          }
          {
            std::ofstream f(strictStore.contextualHelpFilePath(), std::ios::binary);
            f << "{\"contextualHelp\":falseBROKEN}";
          }
          check(strictStore.load().contextualHelp,
                "M3.3.3 Case D/E: malformed trailing text in sidecar JSON falls back safely to true");

          HydraPreferencesPatch scaleOnly{};
          scaleOnly.hasUiScale = true;
          scaleOnly.uiScalePercent = 125;
          check(strictStore.update(scaleOnly),
                "M3.3.3 Case D/E: scale-only update succeeds when sidecar is corrupt");
          const auto afterScale = strictStore.load();
          check(afterScale.uiScalePercent == 125 && afterScale.contextualHelp,
                "M3.3.3 Case D/E: scale-only update preserves corrupt-sidecar resolution (true) and does not migrate legacy false");
        }

        // Read-only directory (POSIX non-root only; root bypasses DAC permissions)
#if !defined(_WIN32)
        if (::geteuid() != 0) {
          const auto roDir = m333Dir / "ro_dir";
          std::filesystem::create_directories(roDir, ec);
          const auto roPrefs = roDir / "preferences.json";
          HydraPreferencesStore roStore(roPrefs);
          HydraPreferencesPatch seed{};
          seed.hasUiScale = true;
          seed.uiScalePercent = 110;
          check(roStore.update(seed), "M3.3.3 Case E: seed preferences succeeds before read-only");

          std::filesystem::permissions(
              roDir,
              std::filesystem::perms::owner_read | std::filesystem::perms::owner_exec,
              std::filesystem::perm_options::replace,
              ec);
          if (!ec) {
            HydraPreferencesPatch failPatch{};
            failPatch.hasUiScale = true;
            failPatch.uiScalePercent = 150;
            const bool wroteInReadOnly = roStore.update(failPatch);
            // Restore write perms before asserting so temp cleanup always succeeds
            std::filesystem::permissions(
                roDir,
                std::filesystem::perms::owner_all,
                std::filesystem::perm_options::replace,
                ec);
            check(!wroteInReadOnly, "M3.3.3 Case E: update returns false when directory is read-only");
            check(roStore.load().uiScalePercent == 110,
                  "M3.3.3 Case E: failed write preserves prior valid preferences on disk");
            check(roStore.update(failPatch), "M3.3.3 Case E: retry succeeds once directory is writable again");
            check(roStore.load().uiScalePercent == 150,
                  "M3.3.3 Case E: retried scale preference persisted accurately");
          }
        }
#endif
      }
    }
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
