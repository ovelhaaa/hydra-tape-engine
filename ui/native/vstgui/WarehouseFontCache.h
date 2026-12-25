/**
 * Warehouse UI — Native VSTGUI Font Registration, Fallback & Caching
 */

#ifndef WAREHOUSE_FONT_CACHE_H
#define WAREHOUSE_FONT_CACHE_H

#include "vstgui/lib/cfont.h"

#include <cstddef>
#include <cstdint>
#include <string>
#include <unordered_map>
#include <vector>

namespace warehouse::vstgui_backend {

enum class FontRole : uint8_t {
  Sans = 0,
  Mono = 1,
};

struct FontCacheKey {
  std::string family;
  int32_t style = 0;
  int32_t sizeTenthsPx = 100;

  bool operator==(const FontCacheKey& other) const noexcept {
    return style == other.style && sizeTenthsPx == other.sizeTenthsPx && family == other.family;
  }
};

struct FontCacheKeyHash {
  size_t operator()(const FontCacheKey& k) const noexcept {
    const size_t h1 = std::hash<std::string>{}(k.family);
    const size_t h2 = std::hash<int32_t>{}(k.style);
    const size_t h3 = std::hash<int32_t>{}(k.sizeTenthsPx);
    return h1 ^ (h2 * 1315423911u + 0x9e3779b9u) ^ (h3 * 2654435761u);
  }
};

class WarehouseFontCache {
 public:
  WarehouseFontCache() = default;
  ~WarehouseFontCache();

  WarehouseFontCache(const WarehouseFontCache&) = delete;
  WarehouseFontCache& operator=(const WarehouseFontCache&) = delete;

  size_t registerFontDirectory(const std::string& directoryPath);
  std::string resolveAvailableFamily(const std::vector<std::string>& candidates);
  std::string resolvedSansFamily();
  std::string resolvedMonoFamily();

  VSTGUI::SharedPointer<VSTGUI::CFontDesc> getFont(
      FontRole role,
      bool bold,
      double logicalSizePx,
      double scaleFactor = 1.0);

  VSTGUI::SharedPointer<VSTGUI::CFontDesc> getFontWithFallbackList(
      const std::vector<std::string>& fallbackFamilies,
      bool bold,
      double logicalSizePx,
      double scaleFactor = 1.0);

  void clear();

  size_t cachedFontCount() const noexcept { return cache_.size(); }
  uint64_t cacheHits() const noexcept { return cacheHits_; }
  uint64_t cacheMisses() const noexcept { return cacheMisses_; }
  size_t registeredFontFileCount() const noexcept { return registeredFontFiles_; }
  const std::string& registeredFontDirectory() const noexcept { return registeredFontDirectory_; }
  const std::vector<std::string>& discoveredFontFiles() const noexcept {
    return discoveredFontFiles_;
  }
  bool isUsingBundledSans();
  bool isUsingBundledMono();

 private:
  void refreshAvailableFamilies();
  bool hasFamilyCaseInsensitive(const std::string& familyName) const;

  std::unordered_map<FontCacheKey, VSTGUI::SharedPointer<VSTGUI::CFontDesc>, FontCacheKeyHash>
      cache_;
  std::vector<std::string> availableFamilies_;
  bool familiesQueried_ = false;
  std::string resolvedSans_;
  std::string resolvedMono_;
  std::string registeredFontDirectory_;
  std::vector<std::string> discoveredFontFiles_;
  size_t registeredFontFiles_ = 0;
  uint64_t cacheHits_ = 0;
  uint64_t cacheMisses_ = 0;

#if defined(_WIN32)
  std::vector<std::wstring> win32RegisteredFonts_;
#endif
};

} // namespace warehouse::vstgui_backend

#endif /* WAREHOUSE_FONT_CACHE_H */
