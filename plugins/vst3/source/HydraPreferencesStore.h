/**
 * HYDRA Magnetic Tape Echo — Non-RT User Preferences Store
 *
 * Persists user-global UI & workflow preferences separately from DAW project
 * audio chunks and sound presets:
 *   - Windows: %APPDATA%\Warehouse Plugins\HYDRA\preferences.json
 *   - Linux:   $XDG_DATA_HOME/Warehouse Plugins/HYDRA/preferences.json
 *              (fallback $HOME/.local/share/Warehouse Plugins/HYDRA/preferences.json)
 *
 * Strictly UI/host thread only — NEVER called from the real-time audio thread.
 */

#ifndef HYDRA_VST3_PREFERENCES_STORE_H
#define HYDRA_VST3_PREFERENCES_STORE_H

#include <cstdint>
#include <filesystem>

namespace hydra::vst3 {

struct HydraUserPreferences {
  int32_t uiScalePercent = 100; // Allowed: 75, 90, 100, 110, 125, 150
  bool mixLock = false;
  bool tempoLock = false;
  bool animationPaused = false;
  bool contextualHelp = true;

  static int32_t sanitizeScalePercent(int32_t rawPercent) noexcept;
  bool operator==(const HydraUserPreferences& other) const noexcept = default;
};

/** Selective field-update patch so concurrent plugin instances never overwrite unrelated preferences. */
struct HydraPreferencesPatch {
  bool hasUiScale = false;
  int32_t uiScalePercent = 100;
  bool hasMixLock = false;
  bool mixLock = false;
  bool hasTempoLock = false;
  bool tempoLock = false;
  bool hasAnimationPaused = false;
  bool animationPaused = false;
  bool hasContextualHelp = false;
  bool contextualHelp = true;

  bool empty() const noexcept {
    return !hasUiScale && !hasMixLock && !hasTempoLock && !hasAnimationPaused && !hasContextualHelp;
  }

  bool touchesMainFile() const noexcept {
    return hasUiScale || hasMixLock || hasTempoLock || hasAnimationPaused;
  }
};

class HydraPreferencesStore {
 public:
  /** Uses platform default `preferences.json` path when `overrideFilePath` is empty. */
  explicit HydraPreferencesStore(std::filesystem::path overrideFilePath = {});

  static std::filesystem::path defaultPreferencesFile();

  const std::filesystem::path& filePath() const noexcept { return filePath_; }
  std::filesystem::path contextualHelpFilePath() const;
  std::filesystem::path lockFilePath() const;

  /** Loads preferences from disk; falls back safely to defaults on missing/corrupt files. */
  HydraUserPreferences load() const;

  /**
   * Selectively persists only the fields marked present in `patch`, preserving unrelated
   * preferences written by other instances via cross-process file locking + atomic writes.
   * Stores `contextualHelp` in an independent sidecar file immune to legacy writer overwrites.
   */
  bool update(const HydraPreferencesPatch& patch, HydraUserPreferences* outMerged = nullptr) const;

  /** Replaces each file atomically, with best-effort rollback across files. */
  bool save(const HydraUserPreferences& prefs) const;

 private:
  std::filesystem::path filePath_;
};

} // namespace hydra::vst3

#endif /* HYDRA_VST3_PREFERENCES_STORE_H */
