/**
 * HYDRA Magnetic Tape Echo — Non-RT Cross-Platform User Preset Store Implementation
 */

#include "HydraUserPresetStore.h"

#include "HydraAtomicFile.h"
#include <algorithm>
#include <cctype>
#include <cstdlib>
#include <fstream>
#include <sstream>

namespace hydra::vst3 {
namespace {

std::string toLowerAscii(const std::string& s) {
  std::string out = s;
  for (char& c : out) {
    c = static_cast<char>(std::tolower(static_cast<unsigned char>(c)));
  }
  return out;
}

std::string trimDisplayName(const std::string& s) {
  size_t start = 0;
  while (start < s.size() && std::isspace(static_cast<unsigned char>(s[start]))) ++start;
  size_t end = s.size();
  while (end > start && std::isspace(static_cast<unsigned char>(s[end - 1]))) --end;
  std::string out;
  out.reserve(std::min<size_t>(48, end - start));
  for (size_t i = start; i < end && out.size() < 48; ++i) {
    const unsigned char c = static_cast<unsigned char>(s[i]);
    if (c >= 0x20u && c != 0x7Fu) {
      out.push_back(static_cast<char>(c));
    }
  }
  return out;
}

bool isWindowsReservedStem(const std::string& lowerStem) {
  if (lowerStem == "con" || lowerStem == "prn" || lowerStem == "aux" || lowerStem == "nul") {
    return true;
  }
  if (lowerStem.size() == 4 &&
      (lowerStem.rfind("com", 0) == 0 || lowerStem.rfind("lpt", 0) == 0) &&
      lowerStem[3] >= '1' && lowerStem[3] <= '9') {
    return true;
  }
  return false;
}

bool readFileBounded(const std::filesystem::path& path, std::string& outText, std::string* outError) {
  std::error_code ec;
  if (!std::filesystem::is_regular_file(path, ec) || ec) {
    if (outError) *outError = "File does not exist";
    return false;
  }
  const auto sz = std::filesystem::file_size(path, ec);
  if (ec || sz == 0 || sz > kMaxStatePayloadBytes) {
    if (outError) *outError = "Preset file is empty or exceeds 256 KiB limit";
    return false;
  }
  std::ifstream in(path, std::ios::binary);
  if (!in.is_open()) {
    if (outError) *outError = "Failed to open preset file for reading";
    return false;
  }
  outText.resize(static_cast<size_t>(sz));
  in.read(outText.data(), static_cast<std::streamsize>(sz));
  if (!in && !in.eof()) {
    if (outError) *outError = "Failed while reading preset file";
    return false;
  }
  outText.resize(static_cast<size_t>(in.gcount()));
  return !outText.empty();
}

} // namespace

std::filesystem::path HydraUserPresetStore::defaultAppDataDirectory() {
#if defined(_WIN32)
  if (const wchar_t* appData = _wgetenv(L"APPDATA"); appData && appData[0] != '\0') {
    return std::filesystem::path(appData) / "Warehouse Plugins" / "HYDRA";
  }
  if (const wchar_t* userProfile = _wgetenv(L"USERPROFILE"); userProfile && userProfile[0] != '\0') {
    return std::filesystem::path(userProfile) / "AppData" / "Roaming" / "Warehouse Plugins" / "HYDRA";
  }
  return std::filesystem::temp_directory_path() / "Warehouse Plugins" / "HYDRA";
#else
  if (const char* xdg = std::getenv("XDG_DATA_HOME"); xdg && xdg[0] != '\0') {
    return std::filesystem::path(xdg) / "Warehouse Plugins" / "HYDRA";
  }
  if (const char* home = std::getenv("HOME"); home && home[0] != '\0') {
    return std::filesystem::path(home) / ".local" / "share" / "Warehouse Plugins" / "HYDRA";
  }
  return std::filesystem::temp_directory_path() / "Warehouse Plugins" / "HYDRA";
#endif
}

std::filesystem::path HydraUserPresetStore::defaultPresetDirectory() {
  return defaultAppDataDirectory() / "Presets";
}

std::string HydraUserPresetStore::sanitizeFilenameStem(const std::string& rawName) {
  std::string out;
  out.reserve(std::min<size_t>(64, rawName.size()));
  bool prevUnderscore = false;

  for (unsigned char c : rawName) {
    // Reject path separators, traversal dots when leading, wildcards, control chars
    if (c < 0x20u || c == 0x7Fu ||
        c == '/' || c == '\\' || c == ':' || c == '*' ||
        c == '?' || c == '"' || c == '<' || c == '>' || c == '|') {
      if (!out.empty() && !prevUnderscore) {
        out.push_back('_');
        prevUnderscore = true;
      }
      continue;
    }
    if (c == '.') {
      // Prevent ".." traversal or hidden/trailing dot files
      if (!out.empty() && !prevUnderscore) {
        out.push_back('_');
        prevUnderscore = true;
      }
      continue;
    }
    if (c == ' ') {
      if (!out.empty() && out.back() != ' ' && !prevUnderscore) {
        out.push_back(' ');
      }
      continue;
    }
    out.push_back(static_cast<char>(c));
    prevUnderscore = false;
    if (out.size() >= 64) break;
  }

  while (!out.empty() && (out.back() == ' ' || out.back() == '_' || out.back() == '.')) {
    out.pop_back();
  }
  while (!out.empty() && (out.front() == ' ' || out.front() == '_' || out.front() == '.')) {
    out.erase(out.begin());
  }

  if (out.empty()) {
    out = "User_Preset";
  }
  if (isWindowsReservedStem(toLowerAscii(out))) {
    out = "Preset_" + out;
  }
  return out;
}

HydraUserPresetStore::HydraUserPresetStore(std::filesystem::path overrideRootDir)
    : rootDir_(overrideRootDir.empty() ? defaultPresetDirectory() : std::move(overrideRootDir)) {}

bool HydraUserPresetStore::ensureDirectoryExists(std::string* outError) const {
  std::error_code ec;
  if (std::filesystem::exists(rootDir_, ec)) {
    if (std::filesystem::is_directory(rootDir_, ec)) {
      return true;
    }
    if (outError) *outError = "Preset root path is not a directory";
    return false;
  }
  if (!std::filesystem::create_directories(rootDir_, ec) && ec) {
    if (outError) *outError = "Unable to create user preset directory";
    return false;
  }
  return true;
}

bool HydraUserPresetStore::writeFileAtomic(
    const std::filesystem::path& targetPath,
    const std::string& content,
    std::string* outError, bool replace) const {
  std::error_code ec;
  const auto parent = targetPath.parent_path();
  if (!parent.empty() && !std::filesystem::exists(parent, ec)) {
    std::filesystem::create_directories(parent, ec);
    if (ec) {
      if (outError) *outError = "Unable to create destination directory";
      return false;
    }
  }

  if (files::write(targetPath, content, replace)) return true;
  if (outError) *outError = "Could not commit preset file. Existing file preserved.";
  return false;
}

bool HydraUserPresetStore::scan() {
  entries_.clear();
  std::error_code ec;
  if (!std::filesystem::exists(rootDir_, ec) || !std::filesystem::is_directory(rootDir_, ec)) {
    return true; // Missing directory simply means zero user presets yet
  }

  for (const auto& dirEntry : std::filesystem::directory_iterator(rootDir_, ec)) {
    if (ec) break;
    if (!dirEntry.is_regular_file(ec)) continue;
    const auto& path = dirEntry.path();
    if (toLowerAscii(files::utf8(path.extension())) != ".json") continue;

    std::string raw;
    if (!readFileBounded(path, raw, nullptr)) continue;

    HydraSoundPreset parsed{};
    StateDecodeResult info{};
    if (!deserializeSoundPresetJson(raw, parsed, &info)) {
      // Corrupt or non-HYDRA JSON file: safely skip without failing scan
      continue;
    }

    UserPresetEntry item{};
    item.name = parsed.name.empty() ? files::utf8(path.stem()) : parsed.name;
    item.category = parsed.category.empty() ? "User" : parsed.category;
    item.author = parsed.author;
    item.description = parsed.description;
    item.filePath = path;
    entries_.push_back(std::move(item));

    if (static_cast<int32_t>(entries_.size()) >= kMaxUserPresetCount) {
      break;
    }
  }

  std::sort(entries_.begin(), entries_.end(), [](const UserPresetEntry& a, const UserPresetEntry& b) {
    const std::string la = toLowerAscii(a.name);
    const std::string lb = toLowerAscii(b.name);
    if (la != lb) return la < lb;
    return a.filePath.filename().native() < b.filePath.filename().native();
  });

  return true;
}

std::string HydraUserPresetStore::makeUniqueName(
    const std::string& desiredName,
    int32_t ignoreIndex) const {
  std::string base = trimDisplayName(desiredName);
  if (base.empty()) base = "User Preset";

  auto nameExists = [&](const std::string& candidate) {
    const std::string lowerCand = toLowerAscii(candidate);
    for (size_t i = 0; i < entries_.size(); ++i) {
      if (static_cast<int32_t>(i) == ignoreIndex) continue;
      if (toLowerAscii(entries_[i].name) == lowerCand) return true;
    }
    return false;
  };

  if (!nameExists(base)) return base;
  for (int suffix = 2; suffix < 999; ++suffix) {
    const std::string candidate = base + " (" + std::to_string(suffix) + ")";
    if (!nameExists(candidate)) return candidate;
  }
  return base + " (Copy)";
}

std::filesystem::path HydraUserPresetStore::makeUniqueFilePath(
    const std::string& displayName,
    const std::filesystem::path& ignorePath) const {
  const std::string stem = sanitizeFilenameStem(displayName);
  std::error_code ec;
  auto candidate = rootDir_ / files::fromUtf8(stem + ".json");
  if (candidate == ignorePath || !std::filesystem::exists(candidate, ec)) {
    return candidate;
  }
  for (int suffix = 2; suffix < 999; ++suffix) {
    candidate = rootDir_ / files::fromUtf8(stem + "_" + std::to_string(suffix) + ".json");
    if (candidate == ignorePath || !std::filesystem::exists(candidate, ec)) {
      return candidate;
    }
  }
  return rootDir_ / files::fromUtf8(stem + "_copy.json");
}

int32_t HydraUserPresetStore::findIndexByPath(const std::filesystem::path& path) const {
  for (size_t i = 0; i < entries_.size(); ++i) {
    if (entries_[i].filePath == path) {
      return static_cast<int32_t>(i);
    }
  }
  return -1;
}

int32_t HydraUserPresetStore::savePreset(
    const HydraSoundPreset& preset,
    int32_t overwriteIndex,
    std::string* outError) {
  if (!ensureDirectoryExists(outError)) {
    return -1;
  }

  // A restored project or an inactive A/B slot can refer to a previous sort order.
  // Only overwrite a uniquely identified existing sound, never its old neighbour.
  if (overwriteIndex >= 0) {
    const auto& expected = preset.name;
    int32_t match = -1;
    for (size_t i = 0; i < entries_.size(); ++i) {
      if (entries_[i].name != expected) continue;
      if (match >= 0) {
        if (outError) *outError = "Ambiguous preset name. Use Save As.";
        return -1;
      }
      match = static_cast<int32_t>(i);
    }
    HydraSoundPreset current{};
    if (match < 0 || !loadPreset(match, current, outError) || current.name != expected) {
      if (outError) *outError = "Preset changed or missing. Use Save As.";
      return -1;
    }
    overwriteIndex = match;
  }
  const bool isOverwrite =
      overwriteIndex >= 0 && overwriteIndex < static_cast<int32_t>(entries_.size());
  if (!isOverwrite && static_cast<int32_t>(entries_.size()) >= kMaxUserPresetCount) {
    if (outError) *outError = "User preset bank is full (max 64)";
    return -1;
  }

  HydraSoundPreset clean = preset;
  clean.dspParams[HYDRA_DSP_PARAM_RESET] = 0.0;
  clean.name = isOverwrite ? preset.name : makeUniqueName(preset.name, -1);
  if (clean.category.empty()) clean.category = "User";

  const std::filesystem::path targetPath = isOverwrite
      ? entries_[static_cast<size_t>(overwriteIndex)].filePath
      : makeUniqueFilePath(clean.name, {});

  const std::string json = serializeSoundPresetJson(clean);
  if (!writeFileAtomic(targetPath, json, outError, isOverwrite)) {
    return -1;
  }

  scan();
  return findIndexByPath(targetPath);
}

bool HydraUserPresetStore::loadPreset(
    int32_t index,
    HydraSoundPreset& outPreset,
    std::string* outError) const {
  if (index < 0 || index >= static_cast<int32_t>(entries_.size())) {
    if (outError) *outError = "User preset index out of range";
    return false;
  }
  std::string raw;
  if (!readFileBounded(entries_[static_cast<size_t>(index)].filePath, raw, outError)) {
    return false;
  }
  StateDecodeResult info{};
  if (!deserializeSoundPresetJson(raw, outPreset, &info)) {
    if (outError) *outError = info.message;
    return false;
  }
  return true;
}

int32_t HydraUserPresetStore::renamePreset(
    int32_t index,
    const std::string& newName,
    std::string* outError) {
  if (index < 0 || index >= static_cast<int32_t>(entries_.size())) {
    if (outError) *outError = "User preset index out of range";
    return -1;
  }

  const std::string trimmed = trimDisplayName(newName);
  if (trimmed.empty()) {
    if (outError) *outError = "Preset name cannot be empty";
    return -1;
  }

  HydraSoundPreset loaded{};
  if (!loadPreset(index, loaded, outError)) {
    return -1;
  }

  const std::filesystem::path oldPath = entries_[static_cast<size_t>(index)].filePath;
  loaded.name = makeUniqueName(trimmed, index);
  const std::filesystem::path newPath = makeUniqueFilePath(loaded.name, oldPath);
  const std::string json = serializeSoundPresetJson(loaded);

  if (!writeFileAtomic(newPath, json, outError, newPath == oldPath)) {
    return -1;
  }
  if (newPath != oldPath) {
    std::error_code ec;
    if (!std::filesystem::remove(oldPath, ec)) {
      if (outError) *outError = "New copy saved, original could not be removed.";
      scan();
      return -1;
    }
  }

  scan();
  return findIndexByPath(newPath);
}

bool HydraUserPresetStore::deletePreset(int32_t index, std::string* outError) {
  if (index < 0 || index >= static_cast<int32_t>(entries_.size())) {
    if (outError) *outError = "User preset index out of range";
    return false;
  }
  std::error_code ec;
  const bool removed = std::filesystem::remove(entries_[static_cast<size_t>(index)].filePath, ec);
  if (ec || !removed) {
    if (outError) *outError = "Unable to delete user preset file";
    return false;
  }
  scan();
  return true;
}

int32_t HydraUserPresetStore::importFromFile(
    const std::filesystem::path& sourcePath,
    HydraSoundPreset& outPreset,
    std::string* outError) {
  std::string raw;
  if (!readFileBounded(sourcePath, raw, outError)) {
    return -1;
  }
  StateDecodeResult info{};
  if (!deserializeSoundPresetJson(raw, outPreset, &info)) {
    if (outError) *outError = info.message;
    return -1;
  }
  if (trimDisplayName(outPreset.name).empty()) {
    outPreset.name = files::utf8(sourcePath.stem());
  }
  return savePreset(outPreset, -1, outError);
}

bool HydraUserPresetStore::exportToFile(
    const HydraSoundPreset& preset,
    const std::filesystem::path& destinationPath,
    std::string* outError) const {
  if (destinationPath.empty()) {
    if (outError) *outError = "Export destination path is empty";
    return false;
  }
  const std::string json = serializeSoundPresetJson(preset);
  return writeFileAtomic(destinationPath, json, outError);
}

} // namespace hydra::vst3
