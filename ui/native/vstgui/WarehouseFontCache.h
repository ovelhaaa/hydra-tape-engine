#ifndef WAREHOUSE_FONT_CACHE_H
#define WAREHOUSE_FONT_CACHE_H

#include "vstgui/lib/cfont.h"

#include <cstdint>
#include <filesystem>
#include <string>
#include <unordered_map>
#include <vector>

namespace warehouse::vstgui_backend {

enum class FontRole : uint8_t {
  Sans = 0,
  Mono = 1,
};

/**
 * Reusable cross-platform VSTGUI font cache for Warehouse Plugins.
 *
 * - Resolves preferred font families (Barlow for UI sans, IBM Plex Mono for
 *   tabular readouts) against installed + bundled offline fonts, with clean
 *   cross-platform fallback chains.
 * - Caches CFontDesc instances keyed by (familyRole, bold, quantizedScaledSize)
 *   so text commands never allocate/destroy native fonts per primitive.
 * - Releases all VSTGUI CFontDesc references properly via `forget()` on clear
 *   or destruction.
 */
class WarehouseFontCache {
public:
  WarehouseFontCache() = default;
  ~WarehouseFontCache();

  WarehouseFontCache(const WarehouseFontCache&) = delete;
  WarehouseFontCache& operator=(const WarehouseFontCache&) = delete;

  /**
   * Registers an offline directory containing bundled `.ttf` / `.otf` fonts
   * (e.g. `<exeDir>/Resources/Fonts`) with the native font subsystem so
   * bundled fonts resolve without network access.
   *
   * Must be called after `VSTGUI::init(...)` and before font queries where
   * supported. Safe to call with an empty or non-existent path (falls back to
   * system fonts).
   */
  void registerFontDirectory(const std::string& fontDir);

  /**
   * Returns a cached VSTGUI font reference for the requested role, weight,
   * logical font size, and effective viewport scale.
   */
  VSTGUI::CFontRef getFont(FontRole role, bool bold, double logicalSizePx, double scale = 1.0);

  /**
   * Returns a cached VSTGUI font reference for an explicit family fallback list
   * (primarily for testing fallback resolution deterministically).
   */
  VSTGUI::CFontRef getFontWithFallbackList(
      const std::vector<std::string>& preferredFamilies,
      bool bold,
      double logicalSizePx,
      double scale = 1.0);

  /**
   * Resolves the first available font family from `candidates` against the
   * platform's font family list. Returns `candidates.back()` if enumeration
   * is unavailable or none match.
   */
  std::string resolveAvailableFamily(const std::vector<std::string>& candidates);

  const std::string& resolvedSansFamily();
  const std::string& resolvedMonoFamily();

  void clear();

  size_t cachedFontCount() const noexcept { return cache_.size(); }
  uint64_t cacheHits() const noexcept { return hits_; }
  uint64_t cacheMisses() const noexcept { return misses_; }

private:
  void ensureFamiliesDiscovered();
  static std::string toLowerAscii(const std::string& s);

  struct FontKey {
    std::string family;
    int32_t sizeHalfPx = 0;
    bool bold = false;

    bool operator==(const FontKey& o) const noexcept {
      return sizeHalfPx == o.sizeHalfPx && bold == o.bold && family == o.family;
    }
  };

  struct FontKeyHash {
    size_t operator()(const FontKey& k) const noexcept {
      size_t h = std::hash<std::string>{}(k.family);
      h ^= static_cast<size_t>(k.sizeHalfPx) + 0x9e3779b9u + (h << 6) + (h >> 2);
      h ^= static_cast<size_t>(k.bold ? 1u : 0u) + 0x9e3779b9u + (h << 6) + (h >> 2);
      return h;
    }
  };

  std::unordered_map<FontKey, VSTGUI::CFontDesc*, FontKeyHash> cache_{};
  std::unordered_map<std::string, std::string> availableFamiliesLower_{};
  bool familiesDiscovered_ = false;
  std::string sansFamily_;
  std::string monoFamily_;
  std::vector<std::filesystem::path> registeredFontFiles_;
  uint64_t hits_ = 0;
  uint64_t misses_ = 0;
};

} // namespace warehouse::vstgui_backend

#endif /* WAREHOUSE_FONT_CACHE_H */
