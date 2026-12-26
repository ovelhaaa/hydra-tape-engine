/**
 * HYDRA Magnetic Tape Echo — Non-RT Cross-Platform User Preset Store
 *
 * Manages portable JSON v2 user presets on disk (strictly UI/host thread only;
 * NEVER called from the real-time audio thread):
 *   - Windows: %APPDATA%\Warehouse Plugins\HYDRA\Presets
 *   - Linux:   $XDG_DATA_HOME/Warehouse Plugins/HYDRA/Presets
 *              (fallback $HOME/.local/share/Warehouse Plugins/HYDRA/Presets)
 *
 * Security & Reliability Guarantees:
 *   - Path traversal & unsafe filename sanitization (including Windows reserved names)
 *   - Atomic write via temporary sibling file + rename
 *   - Deterministic duplicate-name collision resolution ("Name (2)", "Name (3)", ...)
 *   - Factory presets remain strictly read-only
 *   - Corrupt/oversized JSON files on disk are skipped safely during scan without crashing
 */

#ifndef HYDRA_VST3_USER_PRESET_STORE_H
#define HYDRA_VST3_USER_PRESET_STORE_H

#include "HydraStateCodec.h"

#include <cstdint>
#include <filesystem>
#include <string>
#include <vector>

namespace hydra::vst3 {

struct UserPresetEntry {
  std::string name;
  std::string category = "User";
  std::string author;
  std::string description;
  std::filesystem::path filePath;
};

class HydraUserPresetStore {
 public:
  /** Uses platform default preset directory when `overrideRootDir` is empty. */
  explicit HydraUserPresetStore(std::filesystem::path overrideRootDir = {});

  /** Resolves default OS user preset directory (`Warehouse Plugins/HYDRA/Presets`). */
  static std::filesystem::path defaultPresetDirectory();

  /** Resolves parent OS application data directory (`Warehouse Plugins/HYDRA`). */
  static std::filesystem::path defaultAppDataDirectory();

  /** Sanitizes a user preset name into a safe cross-platform filename stem (without .json). */
  static std::string sanitizeFilenameStem(const std::string& rawName);

  const std::filesystem::path& rootDirectory() const noexcept { return rootDir_; }

  /** Scans `rootDirectory()` for valid `.json` presets. Ignores corrupt/oversized files safely. */
  bool scan();

  const std::vector<UserPresetEntry>& entries() const noexcept { return entries_; }
  size_t count() const noexcept { return entries_.size(); }

  /**
   * Saves a new user preset (or updates an existing one if `overwriteIndex >= 0`).
   * Duplicate names automatically resolve to `"Name (2)"`, `"Name (3)"`, etc.
   * Returns new/updated preset index on success, or -1 on failure.
   */
  int32_t savePreset(
      const HydraSoundPreset& preset,
      int32_t overwriteIndex,
      std::string* outError = nullptr);

  /** Loads and validates a user preset by index. */
  bool loadPreset(
      int32_t index,
      HydraSoundPreset& outPreset,
      std::string* outError = nullptr) const;

  /** Renames an existing user preset on disk (updating both JSON `"name"` and filename). */
  int32_t renamePreset(
      int32_t index,
      const std::string& newName,
      std::string* outError = nullptr);

  /** Deletes an existing user preset file on disk. */
  bool deletePreset(int32_t index, std::string* outError = nullptr);

  /** Imports a portable Web/VST3 JSON file from an arbitrary path into the user library. */
  int32_t importFromFile(
      const std::filesystem::path& sourcePath,
      HydraSoundPreset& outPreset,
      std::string* outError = nullptr);

  /** Exports a portable sound-only JSON v2 file to an arbitrary destination path. */
  bool exportToFile(
      const HydraSoundPreset& preset,
      const std::filesystem::path& destinationPath,
      std::string* outError = nullptr) const;

 private:
  bool ensureDirectoryExists(std::string* outError) const;
  bool writeFileAtomic(
      const std::filesystem::path& targetPath,
      const std::string& content,
      std::string* outError, bool replace = true) const;
  std::string makeUniqueName(const std::string& desiredName, int32_t ignoreIndex) const;
  std::filesystem::path makeUniqueFilePath(
      const std::string& displayName,
      const std::filesystem::path& ignorePath) const;
  int32_t findIndexByPath(const std::filesystem::path& path) const;

  std::filesystem::path rootDir_;
  std::vector<UserPresetEntry> entries_;
};

} // namespace hydra::vst3

#endif /* HYDRA_VST3_USER_PRESET_STORE_H */
