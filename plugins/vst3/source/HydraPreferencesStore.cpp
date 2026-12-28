/**
 * HYDRA Magnetic Tape Echo — Non-RT User Preferences Store Implementation
 */

#include "HydraPreferencesStore.h"
#include "HydraUserPresetStore.h"

#include "HydraAtomicFile.h"
#include <algorithm>
#include <array>
#include <cerrno>
#include <cmath>
#include <cstdlib>
#include <fstream>
#include <mutex>
#include <sstream>
#include <string>

#if defined(_WIN32)
#ifndef NOMINMAX
#define NOMINMAX
#endif
#include <windows.h>
#else
#include <fcntl.h>
#include <sys/file.h>
#include <unistd.h>
#endif

namespace hydra::vst3 {
namespace {

constexpr std::array<int32_t, 6> kAllowedScales = {75, 90, 100, 110, 125, 150};
std::mutex g_preferencesProcessMutex;

class ScopedPreferenceFileLock {
 public:
  explicit ScopedPreferenceFileLock(const std::filesystem::path& lockPath) {
#if defined(_WIN32)
    handle_ = CreateFileW(
        lockPath.c_str(),
        GENERIC_READ | GENERIC_WRITE,
        FILE_SHARE_READ | FILE_SHARE_WRITE,
        nullptr,
        OPEN_ALWAYS,
        FILE_ATTRIBUTE_NORMAL,
        nullptr);
    if (handle_ == INVALID_HANDLE_VALUE) {
      return;
    }
    OVERLAPPED ov{};
    if (LockFileEx(handle_, LOCKFILE_EXCLUSIVE_LOCK, 0, MAXDWORD, MAXDWORD, &ov) != 0) {
      locked_ = true;
    } else {
      CloseHandle(handle_);
      handle_ = INVALID_HANDLE_VALUE;
    }
#else
    fd_ = ::open(lockPath.c_str(), O_CREAT | O_RDWR, 0666);
    if (fd_ < 0) {
      return;
    }
    int rc = -1;
    do {
      rc = ::flock(fd_, LOCK_EX);
    } while (rc != 0 && errno == EINTR);
    if (rc == 0) {
      locked_ = true;
    } else {
      ::close(fd_);
      fd_ = -1;
    }
#endif
  }

  ~ScopedPreferenceFileLock() {
#if defined(_WIN32)
    if (handle_ != INVALID_HANDLE_VALUE) {
      if (locked_) {
        OVERLAPPED ov{};
        UnlockFileEx(handle_, 0, MAXDWORD, MAXDWORD, &ov);
      }
      CloseHandle(handle_);
    }
#else
    if (fd_ >= 0) {
      if (locked_) {
        ::flock(fd_, LOCK_UN);
      }
      ::close(fd_);
    }
#endif
  }

  ScopedPreferenceFileLock(const ScopedPreferenceFileLock&) = delete;
  ScopedPreferenceFileLock& operator=(const ScopedPreferenceFileLock&) = delete;

  bool isLocked() const noexcept { return locked_; }

 private:
  bool locked_ = false;
#if defined(_WIN32)
  HANDLE handle_ = INVALID_HANDLE_VALUE;
#else
  int fd_ = -1;
#endif
};

bool extractJsonBool(const std::string& text, const std::string& key, bool& outVal) {
  const std::string needle = "\"" + key + "\"";
  const size_t pos = text.find(needle);
  if (pos == std::string::npos) return false;
  const size_t colon = text.find(':', pos + needle.size());
  if (colon == std::string::npos) return false;
  size_t i = colon + 1;
  while (i < text.size() && (text[i] == ' ' || text[i] == '\t' || text[i] == '\r' || text[i] == '\n')) ++i;
  if (text.compare(i, 4, "true") == 0) {
    outVal = true;
    return true;
  }
  if (text.compare(i, 5, "false") == 0) {
    outVal = false;
    return true;
  }
  return false;
}

bool extractJsonInt(const std::string& text, const std::string& key, int32_t& outVal) {
  const std::string needle = "\"" + key + "\"";
  const size_t pos = text.find(needle);
  if (pos == std::string::npos) return false;
  const size_t colon = text.find(':', pos + needle.size());
  if (colon == std::string::npos) return false;
  size_t i = colon + 1;
  while (i < text.size() && (text[i] == ' ' || text[i] == '\t' || text[i] == '\r' || text[i] == '\n')) ++i;
  if (i >= text.size()) return false;
  char* endPtr = nullptr;
  const long v = std::strtol(text.c_str() + i, &endPtr, 10);
  if (endPtr == text.c_str() + i) return false;
  outVal = static_cast<int32_t>(v);
  return true;
}

bool readBoundedTextFile(const std::filesystem::path& path, size_t maxBytes, std::string& outText) {
  std::error_code ec;
  if (!std::filesystem::is_regular_file(path, ec) || ec) {
    return false;
  }
  const auto sz = std::filesystem::file_size(path, ec);
  if (ec || sz == 0 || sz > maxBytes) {
    return false;
  }
  std::ifstream in(path, std::ios::binary);
  if (!in.is_open()) {
    return false;
  }
  std::ostringstream ss;
  ss << in.rdbuf();
  outText = ss.str();
  return !outText.empty();
}

void parseMainPreferencesFile(
    const std::filesystem::path& mainPath,
    HydraUserPreferences& outPrefs,
    bool& outHasLegacyContextualHelp,
    bool& outLegacyContextualHelp) {
  outHasLegacyContextualHelp = false;
  outLegacyContextualHelp = true;
  std::string text;
  if (!readBoundedTextFile(mainPath, 16u * 1024u, text)) {
    return;
  }
  int32_t scale = 100;
  if (extractJsonInt(text, "uiScalePercent", scale)) {
    outPrefs.uiScalePercent = HydraUserPreferences::sanitizeScalePercent(scale);
  }
  bool b = false;
  if (extractJsonBool(text, "mixLock", b)) outPrefs.mixLock = b;
  if (extractJsonBool(text, "tempoLock", b)) outPrefs.tempoLock = b;
  if (extractJsonBool(text, "animationPaused", b)) outPrefs.animationPaused = b;
  if (extractJsonBool(text, "contextualHelp", b)) {
    outHasLegacyContextualHelp = true;
    outLegacyContextualHelp = b;
  }
}

bool parseContextualHelpSidecar(const std::filesystem::path& helpPath, bool& outValue) {
  std::string text;
  if (!readBoundedTextFile(helpPath, 4u * 1024u, text)) {
    return false;
  }
  if (extractJsonBool(text, "contextualHelp", outValue)) {
    return true;
  }
  // Accept simple trimmed scalar tokens ('1'/'0'/'true'/'false') as well
  size_t start = 0;
  while (start < text.size() &&
         (text[start] == ' ' || text[start] == '\t' || text[start] == '\r' || text[start] == '\n')) {
    ++start;
  }
  size_t end = text.size();
  while (end > start &&
         (text[end - 1] == ' ' || text[end - 1] == '\t' || text[end - 1] == '\r' || text[end - 1] == '\n')) {
    --end;
  }
  const std::string token = text.substr(start, end - start);
  if (token == "1" || token == "true") {
    outValue = true;
    return true;
  }
  if (token == "0" || token == "false") {
    outValue = false;
    return true;
  }
  return false;
}

std::string serializeMainPreferencesJson(const HydraUserPreferences& prefs) {
  std::ostringstream os;
  os << "{\n";
  os << "  \"version\": 1,\n";
  os << "  \"uiScalePercent\": " << HydraUserPreferences::sanitizeScalePercent(prefs.uiScalePercent) << ",\n";
  os << "  \"mixLock\": " << (prefs.mixLock ? "true" : "false") << ",\n";
  os << "  \"tempoLock\": " << (prefs.tempoLock ? "true" : "false") << ",\n";
  os << "  \"animationPaused\": " << (prefs.animationPaused ? "true" : "false") << "\n";
  os << "}\n";
  return os.str();
}

std::string serializeContextualHelpJson(bool enabled) {
  std::ostringstream os;
  os << "{\n";
  os << "  \"contextualHelp\": " << (enabled ? "true" : "false") << "\n";
  os << "}\n";
  return os.str();
}

} // namespace

int32_t HydraUserPreferences::sanitizeScalePercent(int32_t rawPercent) noexcept {
  int32_t best = 100;
  int32_t bestDist = 10000;
  for (int32_t s : kAllowedScales) {
    const int32_t dist = std::abs(rawPercent - s);
    if (dist < bestDist) {
      bestDist = dist;
      best = s;
    }
  }
  return best;
}

std::filesystem::path HydraPreferencesStore::defaultPreferencesFile() {
  return HydraUserPresetStore::defaultAppDataDirectory() / "preferences.json";
}

HydraPreferencesStore::HydraPreferencesStore(std::filesystem::path overrideFilePath)
    : filePath_(overrideFilePath.empty() ? defaultPreferencesFile() : std::move(overrideFilePath)) {}

std::filesystem::path HydraPreferencesStore::contextualHelpFilePath() const {
  if (filePath_.filename() == "preferences.json") {
    return filePath_.parent_path() / "contextual_help.pref";
  }
  std::filesystem::path sibling = filePath_;
  sibling.replace_extension(".contextual_help.pref");
  return sibling;
}

std::filesystem::path HydraPreferencesStore::lockFilePath() const {
  std::filesystem::path lockPath = filePath_;
  lockPath += ".lock";
  return lockPath;
}

HydraUserPreferences HydraPreferencesStore::load() const {
  HydraUserPreferences prefs{};
  bool hasLegacyHelp = false;
  bool legacyHelp = true;
  parseMainPreferencesFile(filePath_, prefs, hasLegacyHelp, legacyHelp);

  const auto helpPath = contextualHelpFilePath();
  std::error_code ec;
  const bool sidecarExists = std::filesystem::exists(helpPath, ec) && !ec;
  bool sidecarVal = true;
  if (parseContextualHelpSidecar(helpPath, sidecarVal)) {
    prefs.contextualHelp = sidecarVal;
  } else if (sidecarExists) {
    // Sidecar exists but is invalid/corrupt: fall back safely to default ON
    prefs.contextualHelp = true;
  } else if (hasLegacyHelp) {
    // Preserve M3.3.2 preference when independent sidecar has not been created yet
    prefs.contextualHelp = legacyHelp;
  } else {
    prefs.contextualHelp = true;
  }
  return prefs;
}

bool HydraPreferencesStore::update(
    const HydraPreferencesPatch& patch,
    HydraUserPreferences* outMerged) const {
  if (patch.empty()) {
    if (outMerged) {
      *outMerged = load();
    }
    return true;
  }

  std::lock_guard<std::mutex> processGuard(g_preferencesProcessMutex);

  std::error_code ec;
  const auto parent = filePath_.parent_path();
  if (!parent.empty() && !std::filesystem::exists(parent, ec)) {
    std::filesystem::create_directories(parent, ec);
    if (ec) return false;
  }
  if (!parent.empty() && !std::filesystem::is_directory(parent, ec)) {
    return false;
  }

  ScopedPreferenceFileLock fileLock(lockFilePath());
  if (!fileLock.isLocked()) {
    return false;
  }

  HydraUserPreferences merged{};
  bool hasLegacyHelp = false;
  bool legacyHelp = true;
  parseMainPreferencesFile(filePath_, merged, hasLegacyHelp, legacyHelp);

  const auto helpPath = contextualHelpFilePath();
  bool sidecarVal = true;
  const bool hasValidSidecar = parseContextualHelpSidecar(helpPath, sidecarVal);
  if (hasValidSidecar) {
    merged.contextualHelp = sidecarVal;
  } else if (hasLegacyHelp) {
    merged.contextualHelp = legacyHelp;
  } else {
    merged.contextualHelp = true;
  }

  if (patch.hasUiScale) {
    merged.uiScalePercent = HydraUserPreferences::sanitizeScalePercent(patch.uiScalePercent);
  }
  if (patch.hasMixLock) merged.mixLock = patch.mixLock;
  if (patch.hasTempoLock) merged.tempoLock = patch.tempoLock;
  if (patch.hasAnimationPaused) merged.animationPaused = patch.animationPaused;
  if (patch.hasContextualHelp) merged.contextualHelp = patch.contextualHelp;

  if (patch.touchesMainFile()) {
    // If migrating from an M3.3.2 preferences.json that held contextualHelp, persist it
    // to the independent sidecar first so updating the v1 record never loses contextualHelp.
    if (!patch.hasContextualHelp && hasLegacyHelp && !hasValidSidecar) {
      if (!files::write(helpPath, serializeContextualHelpJson(legacyHelp), true)) {
        return false;
      }
    }
    if (!files::write(filePath_, serializeMainPreferencesJson(merged), true)) {
      return false;
    }
  }

  if (patch.hasContextualHelp) {
    if (!files::write(helpPath, serializeContextualHelpJson(merged.contextualHelp), true)) {
      return false;
    }
  }

  if (outMerged) {
    *outMerged = merged;
  }
  return true;
}

bool HydraPreferencesStore::save(const HydraUserPreferences& prefs) const {
  HydraPreferencesPatch patch{};
  patch.hasUiScale = true;
  patch.uiScalePercent = HydraUserPreferences::sanitizeScalePercent(prefs.uiScalePercent);
  patch.hasMixLock = true;
  patch.mixLock = prefs.mixLock;
  patch.hasTempoLock = true;
  patch.tempoLock = prefs.tempoLock;
  patch.hasAnimationPaused = true;
  patch.animationPaused = prefs.animationPaused;
  patch.hasContextualHelp = true;
  patch.contextualHelp = prefs.contextualHelp;
  return update(patch, nullptr);
}

} // namespace hydra::vst3
