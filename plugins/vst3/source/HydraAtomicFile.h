#pragma once

#include <atomic>
#include <chrono>
#include <filesystem>
#include <fstream>
#include <string>
#include <cstring>
#if defined(_WIN32)
#ifndef NOMINMAX
#define NOMINMAX
#endif
#include <windows.h>
#endif

namespace hydra::vst3::files {

inline std::filesystem::path fromUtf8(const std::string& text) {
  std::u8string bytes(text.size(), char8_t{});
  std::memcpy(bytes.data(), text.data(), text.size());
  return std::filesystem::path(bytes);
}

inline std::string utf8(const std::filesystem::path& p) {
  const auto bytes = p.u8string();
  return {reinterpret_cast<const char*>(bytes.data()), bytes.size()};
}

// Host thread only. Each save owns its staging directory, even when several
// plugin instances save simultaneously. Never unlink an existing destination.
inline bool write(const std::filesystem::path& target, const std::string& data,
                  bool replace = true) {
  namespace fs = std::filesystem;
  static std::atomic<unsigned> serial{0};
  std::error_code ec;
  fs::path stage;
  const auto tick = std::chrono::steady_clock::now().time_since_epoch().count();
  for (int attempt = 0; attempt < 16; ++attempt) {
    auto candidate = target.parent_path() /
        (".hydra-" + std::to_string(tick) + "-" + std::to_string(serial++));
    if (fs::create_directory(candidate, ec)) {
      stage = candidate;
      break;
    }
    if (ec) return false;
  }
  if (stage.empty()) return false;
  const auto tmp = stage / "data";
  bool ok = false;
  {
    std::ofstream stream(tmp, std::ios::binary | std::ios::trunc);
    stream.write(data.data(), static_cast<std::streamsize>(data.size()));
    stream.close();
    if (stream.good()) {
#if defined(_WIN32)
      ok = MoveFileExW(tmp.c_str(), target.c_str(), replace ? MOVEFILE_REPLACE_EXISTING : 0) != 0;
#else
      if (replace) fs::rename(tmp, target, ec);
      else fs::create_hard_link(tmp, target, ec); // exclusive publish for new presets
      ok = !ec;
#endif
    }
  }
  fs::remove(tmp, ec);
  fs::remove(stage, ec);
  return ok;
}

} // namespace hydra::vst3::files
