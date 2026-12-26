/**
 * HYDRA Magnetic Tape Echo — Non-RT User Preferences Store Implementation
 */

#include "HydraPreferencesStore.h"
#include "HydraUserPresetStore.h"

#include <algorithm>
#include <array>
#include <cmath>
#include <cstdlib>
#include <fstream>
#include <sstream>
#include <string>

namespace hydra::vst3 {
namespace {

constexpr std::array<int32_t, 6> kAllowedScales = {75, 90, 100, 110, 125, 150};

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

HydraUserPreferences HydraPreferencesStore::load() const {
  HydraUserPreferences prefs{};
  std::error_code ec;
  if (!std::filesystem::is_regular_file(filePath_, ec) || ec) {
    return prefs;
  }
  const auto sz = std::filesystem::file_size(filePath_, ec);
  if (ec || sz == 0 || sz > 16u * 1024u) {
    return prefs;
  }
  std::ifstream in(filePath_, std::ios::binary);
  if (!in.is_open()) {
    return prefs;
  }
  std::ostringstream ss;
  ss << in.rdbuf();
  const std::string text = ss.str();

  int32_t scale = 100;
  if (extractJsonInt(text, "uiScalePercent", scale)) {
    prefs.uiScalePercent = HydraUserPreferences::sanitizeScalePercent(scale);
  }
  bool b = false;
  if (extractJsonBool(text, "mixLock", b)) prefs.mixLock = b;
  if (extractJsonBool(text, "tempoLock", b)) prefs.tempoLock = b;
  if (extractJsonBool(text, "animationPaused", b)) prefs.animationPaused = b;
  return prefs;
}

bool HydraPreferencesStore::save(const HydraUserPreferences& prefs) const {
  std::error_code ec;
  const auto parent = filePath_.parent_path();
  if (!parent.empty() && !std::filesystem::exists(parent, ec)) {
    std::filesystem::create_directories(parent, ec);
    if (ec) return false;
  }

  std::ostringstream os;
  os << "{\n";
  os << "  \"version\": 1,\n";
  os << "  \"uiScalePercent\": " << HydraUserPreferences::sanitizeScalePercent(prefs.uiScalePercent) << ",\n";
  os << "  \"mixLock\": " << (prefs.mixLock ? "true" : "false") << ",\n";
  os << "  \"tempoLock\": " << (prefs.tempoLock ? "true" : "false") << ",\n";
  os << "  \"animationPaused\": " << (prefs.animationPaused ? "true" : "false") << "\n";
  os << "}\n";
  const std::string content = os.str();

  const auto tmpPath = filePath_.parent_path() / (filePath_.filename().string() + ".tmp");
  {
    std::ofstream out(tmpPath, std::ios::binary | std::ios::trunc);
    if (!out.is_open()) return false;
    out.write(content.data(), static_cast<std::streamsize>(content.size()));
    out.flush();
    if (!out.good()) {
      out.close();
      std::filesystem::remove(tmpPath, ec);
      return false;
    }
  }

  std::filesystem::rename(tmpPath, filePath_, ec);
  if (ec) {
    std::error_code rmEc;
    std::filesystem::remove(filePath_, rmEc);
    ec.clear();
    std::filesystem::rename(tmpPath, filePath_, ec);
    if (ec) {
      std::filesystem::remove(tmpPath, rmEc);
      return false;
    }
  }
  return true;
}

} // namespace hydra::vst3
