/**
 * HYDRA VST3 — M3.1 User Preset Store & Preferences Store Automated Verification Suite
 *
 * Pure C++20 headless tests covering:
 *   1. Save, Save As, Load, Rename, Delete lifecycle in an isolated temp directory
 *   2. Duplicate-name collision resolution ("Warm Tape", "Warm Tape (2)", "Warm Tape (3)")
 *   3. Unsafe filename, path-traversal, and Windows reserved-name sanitization
 *   4. Strict rejection of malformed, truncated, oversized (>256 KiB), unsupported-version,
 *      NaN-bearing, and zero-parameter JSON files without crashing scan()
 *   5. Portable Web v2 / v1 JSON cross-format import/export without `ab`, `vst3`, or `reset` pollution
 *   6. Separate User Preferences persistence (`uiScalePercent`, `mixLock`, `tempoLock`, `animationPaused`)
 *      with scale sanitization and corrupt-file fallback
 */

#include "HydraPreferencesStore.h"
#include "HydraStateCodec.h"
#include "HydraUserPresetStore.h"

#include <chrono>
#include <cmath>
#include <filesystem>
#include <fstream>
#include <iostream>
#include <string>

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
  explicit ScopedTempDir(const std::string& suffix) {
    const auto stamp = std::chrono::steady_clock::now().time_since_epoch().count();
    dir = std::filesystem::temp_directory_path() /
          ("hydra_m31_test_" + suffix + "_" + std::to_string(stamp));
    std::filesystem::create_directories(dir);
  }
  ~ScopedTempDir() {
    std::error_code ec;
    std::filesystem::remove_all(dir, ec);
  }
};

} // namespace

int main() {
  ScopedTempDir tmp("presets");
  const auto presetsDir = tmp.dir / "Presets";
  const auto ioDir = tmp.dir / "IO";
  const auto prefsFile = tmp.dir / "preferences.json";
  std::filesystem::create_directories(ioDir);

  {
    HydraUserPresetStore library(tmp.dir / "sorted");
    auto p = HydraSoundPreset::makeDefaults();
    std::string err;
    p.name = "Zebra";
    const auto oldIndex = library.savePreset(p, -1, &err);
    p.name = "Alpha";
    check(library.savePreset(p, -1, &err) == 0, "Reorder the library before saving");
    p.name = "Zebra";
    check(library.savePreset(p, oldIndex, &err) == 1, "Stale slot must resolve by name");
    check(library.entries().size() == 2 && library.entries()[0].name == "Alpha",
          "Overwriting a reordered preset must preserve its neighbour");
    check(library.deletePreset(1, &err), "Delete the active sound");
    check(library.savePreset(p, oldIndex, &err) < 0, "Missing preset requires Save As");

    const auto unicode = ioDir / std::filesystem::path(u8"Ação teste.json");
    check(library.exportToFile(p, unicode, &err), "Export Unicode path");
    HydraSoundPreset imported{};
    check(library.importFromFile(unicode, imported, &err) >= 0, "Import Unicode path");

    // The old fallback removed an empty destination directory after rename failed.
    const auto blocked = ioDir / "blocked.json";
    std::filesystem::create_directory(blocked);
    check(!library.exportToFile(p, blocked, &err) && std::filesystem::is_directory(blocked),
          "Failed replacement must leave the original destination intact");
    std::ofstream(ioDir / "safe.json.tmp") << "other writer";
    check(library.exportToFile(p, ioDir / "safe.json", &err) &&
          std::filesystem::file_size(ioDir / "safe.json.tmp") == 12,
          "Independent writers must not truncate a common temporary path");
  }

  // 1. Filename sanitization & path traversal defense
  {
    const std::string trav = HydraUserPresetStore::sanitizeFilenameStem("../../etc/passwd");
    check(trav.find('/') == std::string::npos && trav.find('\\') == std::string::npos &&
              trav.find("..") == std::string::npos,
          "Path traversal characters must be stripped from filename stem");

    const std::string winRes1 = HydraUserPresetStore::sanitizeFilenameStem("CON");
    const std::string winRes2 = HydraUserPresetStore::sanitizeFilenameStem("nul");
    const std::string winRes3 = HydraUserPresetStore::sanitizeFilenameStem("LPT1");
    check(winRes1 != "CON" && winRes2 != "nul" && winRes3 != "LPT1",
          "Windows reserved device names must be prefixed safely");

    const std::string emptySan = HydraUserPresetStore::sanitizeFilenameStem("///...***");
    check(!emptySan.empty(), "All-invalid filename stem must fall back to non-empty default");
  }

  // 2. Save, Save As duplicate collision, Load, Rename, Delete
  {
    HydraUserPresetStore store(presetsDir);
    check(store.scan(), "Initial scan on missing dir must succeed");
    check(store.count() == 0, "Empty dir must have 0 user presets");

    HydraSoundPreset p1 = HydraSoundPreset::makeDefaults();
    p1.name = "Warm Dub Echo";
    p1.category = "Dub";
    p1.author = "Warehouse QA";
    p1.description = "Tri-head dub slapback";
    p1.dspParams[HYDRA_DSP_PARAM_DELAY_MS] = 612.5;
    p1.dspParams[HYDRA_DSP_PARAM_FEEDBACK] = 74.0;
    p1.dspParams[HYDRA_DSP_PARAM_ACTIVE_HEADS] = 7.0;
    p1.dspParams[HYDRA_DSP_PARAM_RESET] = 1.0; // Must be stripped!

    std::string err;
    const int32_t idx1 = store.savePreset(p1, -1, &err);
    check(idx1 == 0, "First user preset save must return index 0");
    check(store.count() == 1, "Store must list 1 preset after save");

    // Duplicate name Save As -> auto-resolves to "Warm Dub Echo (2)"
    HydraSoundPreset p2 = p1;
    p2.dspParams[HYDRA_DSP_PARAM_DELAY_MS] = 333.0;
    const int32_t idx2 = store.savePreset(p2, -1, &err);
    check(idx2 >= 0 && store.count() == 2, "Duplicate Save As must create second entry");
    check(store.entries()[static_cast<size_t>(idx2)].name == "Warm Dub Echo (2)",
          "Duplicate name must resolve to 'Warm Dub Echo (2)'");

    // Overwrite existing preset at idx1
    p1.dspParams[HYDRA_DSP_PARAM_FEEDBACK] = 81.0;
    const int32_t overwriteIdx = store.savePreset(p1, idx1, &err);
    check(overwriteIdx >= 0 && store.count() == 2, "Overwrite save must not duplicate entry");

    HydraSoundPreset loaded{};
    check(store.loadPreset(overwriteIdx, loaded, &err), "Load overwritten user preset must succeed");
    check(std::fabs(loaded.dspParams[HYDRA_DSP_PARAM_FEEDBACK] - 81.0) < 1e-4,
          "Overwritten feedback must persist");
    check(loaded.dspParams[HYDRA_DSP_PARAM_RESET] == 0.0,
          "Momentary reset must NEVER be stored or loaded");
    check(loaded.author == "Warehouse QA" && loaded.description == "Tri-head dub slapback",
          "Optional metadata fields must round-trip cleanly");

    // Rename preset
    const int32_t renamedIdx = store.renamePreset(idx2, "Ambient Reverse Swell", &err);
    check(renamedIdx >= 0, "Rename must succeed");
    check(store.entries()[static_cast<size_t>(renamedIdx)].name == "Ambient Reverse Swell",
          "Renamed preset must reflect new name in sorted catalog");

    // Delete preset
    check(store.deletePreset(renamedIdx, &err), "Delete must succeed");
    check(store.count() == 1, "Store count must decrement to 1 after delete");
  }

  // 3. Export -> Web-interoperable JSON verification (no ab/vst3/reset) -> Import
  {
    HydraUserPresetStore store(presetsDir);
    store.scan();

    HydraSoundPreset exp = HydraSoundPreset::makeDefaults();
    exp.name = "Studio Slapback Export";
    exp.category = "Slap";
    exp.dspParams[HYDRA_DSP_PARAM_DELAY_MS] = 148.0;
    exp.dspParams[HYDRA_DSP_PARAM_DRIVE] = 67.0;
    exp.dspParams[HYDRA_DSP_PARAM_SPRING] = 1.0;
    exp.dspParams[HYDRA_DSP_PARAM_RESET] = 1.0;

    const auto exportPath = ioDir / "studio_slapback.json";
    std::string err;
    check(store.exportToFile(exp, exportPath, &err), "Export to JSON file must succeed");

    std::ifstream in(exportPath);
    std::string raw((std::istreambuf_iterator<char>(in)), std::istreambuf_iterator<char>());
    check(raw.find("\"version\": 2") != std::string::npos, "Exported JSON must be schema v2");
    check(raw.find("\"engineParams\"") != std::string::npos, "Exported JSON must contain engineParams");
    check(raw.find("\"ab\"") == std::string::npos, "Exported sound preset must NEVER contain 'ab'");
    check(raw.find("\"vst3\"") == std::string::npos, "Exported sound preset must NEVER contain 'vst3'");
    check(raw.find("\"reset\"") == std::string::npos, "Exported sound preset must NEVER contain 'reset'");

    // Import exported file back into library
    HydraSoundPreset imported{};
    const int32_t importedIdx = store.importFromFile(exportPath, imported, &err);
    check(importedIdx >= 0, "Importing exported JSON v2 must succeed");
    check(std::fabs(imported.dspParams[HYDRA_DSP_PARAM_DELAY_MS] - 148.0) < 1e-4,
          "Imported delayTimeMs must match");
    check(std::fabs(imported.dspParams[HYDRA_DSP_PARAM_DRIVE] - 67.0) < 1e-4,
          "Imported drive must match");
    check(std::fabs(imported.dspParams[HYDRA_DSP_PARAM_SPRING] - 1.0) < 1e-4,
          "Imported spring must match");
  }

  // 4. Web v1 legacy import + strict rejection of malformed, NaN, bad-version, oversized, empty-param JSON
  {
    HydraUserPresetStore store(presetsDir);
    store.scan();
    const size_t countBefore = store.count();

    // Legacy Web v1 file with head1+head2 and extra polluted vst3/ab/reset fields (must migrate cleanly & strip)
    const auto v1Path = ioDir / "legacy_v1.json";
    {
      std::ofstream out(v1Path);
      out << R"({
        "version": 1,
        "name": "Legacy V1 Tape",
        "params": {
          "head1": true,
          "head2": true,
          "head3": false,
          "delayTimeMs": 390,
          "feedback": 52,
          "reset": 1
        },
        "ab": { "activeSlot": 1 },
        "vst3": { "bypass": true }
      })";
    }
    HydraSoundPreset v1Loaded{};
    std::string err;
    const int32_t v1Idx = store.importFromFile(v1Path, v1Loaded, &err);
    check(v1Idx >= 0, "Legacy Web v1 preset import must succeed");
    check(std::fabs(v1Loaded.dspParams[HYDRA_DSP_PARAM_ACTIVE_HEADS] - 3.0) < 1e-4,
          "Legacy head1+head2 must migrate to bitmask 3");
    check(v1Loaded.dspParams[HYDRA_DSP_PARAM_RESET] == 0.0, "Legacy reset=1 must be stripped");

    // Corrupt files placed directly into presetsDir must NOT crash scan()
    {
      std::ofstream bad1(presetsDir / "corrupt_truncated.json");
      bad1 << "{ \"version\": 2, \"engineParams\": { \"delayTimeMs\": ";
      std::ofstream bad2(presetsDir / "bad_version.json");
      bad2 << R"({ "version": 99, "name": "Future", "engineParams": { "delayTimeMs": 500 } })";
      std::ofstream bad3(presetsDir / "zero_params.json");
      bad3 << R"({ "version": 2, "name": "NotHydra", "engineParams": { "unrelated": 123 } })";
      std::ofstream bad4(presetsDir / "nan_value.json");
      bad4 << R"({ "version": 2, "name": "NaNBad", "engineParams": { "delayTimeMs": NaN } })";
      std::ofstream bad5(presetsDir / "oversized.json");
      bad5 << std::string(kMaxStatePayloadBytes + 128, 'A');
    }

    check(store.scan(), "scan() must survive corrupt/oversized/invalid files safely");
    check(store.count() == countBefore + 1,
          "Only valid presets must be listed; corrupt/invalid files must be ignored");

    // Direct importFromFile must fail cleanly on each invalid file
    HydraSoundPreset dummy{};
    check(store.importFromFile(presetsDir / "corrupt_truncated.json", dummy, &err) < 0,
          "Truncated JSON import must fail");
    check(store.importFromFile(presetsDir / "bad_version.json", dummy, &err) < 0,
          "Unsupported schema version import must fail");
    check(store.importFromFile(presetsDir / "zero_params.json", dummy, &err) < 0,
          "Zero-parameter unrelated JSON import must fail");
    check(store.importFromFile(presetsDir / "nan_value.json", dummy, &err) < 0,
          "NaN JSON import must fail");
    check(store.importFromFile(presetsDir / "oversized.json", dummy, &err) < 0,
          "Oversized (>256 KiB) file import must fail");
  }

  // 5. User Preferences Store round-trip, clamping & corrupt fallback
  {
    HydraPreferencesStore prefsStore(prefsFile);
    const HydraUserPreferences def = prefsStore.load();
    check(def.uiScalePercent == 100 && !def.mixLock && !def.tempoLock && !def.animationPaused,
          "Missing preferences.json must return canonical defaults");

    HydraUserPreferences custom{};
    custom.uiScalePercent = 125;
    custom.mixLock = true;
    custom.tempoLock = true;
    custom.animationPaused = true;
    check(prefsStore.save(custom), "Saving preferences.json must succeed");

    const HydraUserPreferences reloaded = prefsStore.load();
    check(reloaded == custom, "Reloaded preferences must match saved values");

    check(HydraUserPreferences::sanitizeScalePercent(10) == 75, "Scale below 75% clamps to 75%");
    check(HydraUserPreferences::sanitizeScalePercent(112) == 110, "Scale snaps to nearest discrete step");
    check(HydraUserPreferences::sanitizeScalePercent(400) == 150, "Scale above 150% clamps to 150%");

    // Corrupt preferences file falls back safely without crashing
    {
      std::ofstream corrupt(prefsFile, std::ios::trunc);
      corrupt << "{{{{not valid json";
    }
    const HydraUserPreferences fallback = prefsStore.load();
    check(fallback.uiScalePercent == 100 && !fallback.mixLock && !fallback.tempoLock,
          "Corrupt preferences.json must fall back safely to defaults");
  }

  if (g_failures == 0) {
    std::cout << "[PASS] HydraVst3UserPresetStoreTest: CRUD, collision, sanitization, strict JSON validation, Web v1/v2 interop, and preferences store verified.\n";
    return 0;
  }
  std::cerr << "[FAIL] HydraVst3UserPresetStoreTest: " << g_failures << " assertion(s) failed.\n";
  return 1;
}
