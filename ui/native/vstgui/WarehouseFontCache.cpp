#include "WarehouseFontCache.h"

#include "vstgui/lib/platform/iplatformfont.h"
#include "vstgui/lib/platform/platformfactory.h"

#if defined(__linux__)
#include "vstgui/lib/platform/linux/linuxfactory.h"
#include <fontconfig/fontconfig.h>
#elif defined(_WIN32)
#include <windows.h>
#elif defined(__APPLE__)
#include <CoreFoundation/CoreFoundation.h>
#include <CoreText/CoreText.h>
#endif

#include <algorithm>
#include <cctype>
#include <cmath>
#include <filesystem>

namespace warehouse::vstgui_backend {
namespace {

const std::vector<std::string>& defaultSansFallbackChain() {
  static const std::vector<std::string> kChain = {
      "Barlow",
      "Space Grotesk",
      "Helvetica Neue",
      "Liberation Sans",
      "DejaVu Sans",
      "Segoe UI",
      "Arial",
      "Sans",
  };
  return kChain;
}

const std::vector<std::string>& defaultMonoFallbackChain() {
  static const std::vector<std::string> kChain = {
      "IBM Plex Mono",
      "JetBrains Mono",
      "Liberation Mono",
      "DejaVu Sans Mono",
      "Consolas",
      "Menlo",
      "Monospace",
  };
  return kChain;
}

} // namespace

WarehouseFontCache::~WarehouseFontCache() {
  clear();
#if defined(_WIN32)
  for (const auto& path : registeredFontFiles_) {
    std::wstring wpath(path.begin(), path.end());
    RemoveFontResourceExW(wpath.c_str(), FR_PRIVATE, nullptr);
  }
  registeredFontFiles_.clear();
#endif
}

std::string WarehouseFontCache::toLowerAscii(const std::string& s) {
  std::string out = s;
  for (char& ch : out) {
    ch = static_cast<char>(std::tolower(static_cast<unsigned char>(ch)));
  }
  return out;
}

void WarehouseFontCache::registerFontDirectory(const std::string& fontDir) {
  if (fontDir.empty()) return;
  std::error_code ec;
  const std::filesystem::path dirPath(fontDir);
  if (!std::filesystem::exists(dirPath, ec) || !std::filesystem::is_directory(dirPath, ec)) {
    return;
  }

#if defined(__linux__)
  // VSTGUI's Cairo::FontList automatically scans `<resourcePath>/Fonts/` when
  // initialized. If `fontDir` ends in `Fonts`, set the parent directory as the
  // LinuxFactory resource path so VSTGUI loads bundled fonts cleanly.
  if (auto* linuxFactory = VSTGUI::getPlatformFactory().asLinuxFactory()) {
    std::filesystem::path normalized = std::filesystem::weakly_canonical(dirPath, ec);
    if (ec) normalized = dirPath;
    std::filesystem::path resRoot = normalized;
    if (resRoot.filename() == "Fonts" || resRoot.filename() == "fonts") {
      resRoot = resRoot.parent_path();
    }
    std::string resStr = resRoot.string();
    if (!resStr.empty() && resStr.back() != '/') {
      resStr.push_back('/');
    }
    if (linuxFactory->getResourcePath().empty()) {
      linuxFactory->setResourcePath(resStr);
    }
  }
  // Also register directly with Fontconfig in case FontList was already
  // constructed before registerFontDirectory() was invoked.
  if (FcConfig* cfg = FcConfigGetCurrent()) {
    FcConfigAppFontAddDir(cfg, reinterpret_cast<const FcChar8*>(fontDir.c_str()));
  }
#elif defined(_WIN32)
  for (const auto& entry : std::filesystem::directory_iterator(dirPath, ec)) {
    if (!entry.is_regular_file(ec)) continue;
    const auto ext = toLowerAscii(entry.path().extension().string());
    if (ext == ".ttf" || ext == ".otf") {
      const std::wstring wpath = entry.path().wstring();
      if (AddFontResourceExW(wpath.c_str(), FR_PRIVATE, nullptr) > 0) {
        registeredFontFiles_.push_back(entry.path().string());
      }
    }
  }
#elif defined(__APPLE__)
  for (const auto& entry : std::filesystem::directory_iterator(dirPath, ec)) {
    if (!entry.is_regular_file(ec)) continue;
    const auto ext = toLowerAscii(entry.path().extension().string());
    if (ext == ".ttf" || ext == ".otf") {
      const std::string p = entry.path().string();
      CFURLRef url = CFURLCreateFromFileSystemRepresentation(
          kCFAllocatorDefault,
          reinterpret_cast<const UInt8*>(p.c_str()),
          static_cast<CFIndex>(p.size()),
          false);
      if (url) {
        CTFontManagerRegisterFontsForURL(url, kCTFontManagerScopeProcess, nullptr);
        CFRelease(url);
      }
    }
  }
#endif

  // Invalidate cached family discovery so newly registered fonts are seen.
  familiesDiscovered_ = false;
  sansFamily_.clear();
  monoFamily_.clear();
}

void WarehouseFontCache::ensureFamiliesDiscovered() {
  if (familiesDiscovered_) return;
  availableFamiliesLower_.clear();

  VSTGUI::getPlatformFactory().getAllFontFamilies([this](const std::string& raw) {
    if (!raw.empty()) {
      availableFamiliesLower_.emplace(toLowerAscii(raw), raw);
    }
    return true;
  });

  familiesDiscovered_ = true;
}

std::string WarehouseFontCache::resolveAvailableFamily(
    const std::vector<std::string>& candidates) {
  if (candidates.empty()) return "Sans";
  ensureFamiliesDiscovered();
  for (const auto& cand : candidates) {
    const auto it = availableFamiliesLower_.find(toLowerAscii(cand));
    if (it != availableFamiliesLower_.end()) {
      return it->second;
    }
  }
  return candidates.back();
}

const std::string& WarehouseFontCache::resolvedSansFamily() {
  if (sansFamily_.empty()) {
    sansFamily_ = resolveAvailableFamily(defaultSansFallbackChain());
  }
  return sansFamily_;
}

const std::string& WarehouseFontCache::resolvedMonoFamily() {
  if (monoFamily_.empty()) {
    monoFamily_ = resolveAvailableFamily(defaultMonoFallbackChain());
  }
  return monoFamily_;
}

VSTGUI::CFontRef WarehouseFontCache::getFont(
    FontRole role, bool bold, double logicalSizePx, double scale) {
  const std::string& family =
      (role == FontRole::Mono) ? resolvedMonoFamily() : resolvedSansFamily();

  const double safeScale = (std::isfinite(scale) && scale > 0.0) ? scale : 1.0;
  const double scaledPx = std::clamp(logicalSizePx * safeScale, 4.0, 512.0);
  // Quantize to 0.5 px increments to preserve fine fractional typography (e.g. 9.2, 10.5)
  // while maintaining high cache hit rates across steady view sizes.
  const int32_t sizeHalfPx = std::max<int32_t>(8, static_cast<int32_t>(std::lround(scaledPx * 2.0)));

  FontKey key{family, sizeHalfPx, bold};
  const auto it = cache_.find(key);
  if (it != cache_.end()) {
    ++hits_;
    return it->second;
  }

  ++misses_;
  const VSTGUI::CCoord finalSize = static_cast<VSTGUI::CCoord>(sizeHalfPx) * 0.5;
  const int32_t style = bold ? VSTGUI::kBoldFace : VSTGUI::kNormalFace;
  auto* font = new VSTGUI::CFontDesc(family.c_str(), finalSize, style);
  cache_.emplace(std::move(key), font);
  return font;
}

VSTGUI::CFontRef WarehouseFontCache::getFontWithFallbackList(
    const std::vector<std::string>& preferredFamilies,
    bool bold,
    double logicalSizePx,
    double scale) {
  const std::string family = resolveAvailableFamily(preferredFamilies);
  const double safeScale = (std::isfinite(scale) && scale > 0.0) ? scale : 1.0;
  const double scaledPx = std::clamp(logicalSizePx * safeScale, 4.0, 512.0);
  const int32_t sizeHalfPx = std::max<int32_t>(8, static_cast<int32_t>(std::lround(scaledPx * 2.0)));

  FontKey key{family, sizeHalfPx, bold};
  const auto it = cache_.find(key);
  if (it != cache_.end()) {
    ++hits_;
    return it->second;
  }

  ++misses_;
  const VSTGUI::CCoord finalSize = static_cast<VSTGUI::CCoord>(sizeHalfPx) * 0.5;
  const int32_t style = bold ? VSTGUI::kBoldFace : VSTGUI::kNormalFace;
  auto* font = new VSTGUI::CFontDesc(family.c_str(), finalSize, style);
  cache_.emplace(std::move(key), font);
  return font;
}

void WarehouseFontCache::clear() {
  for (auto& kv : cache_) {
    if (kv.second) {
      kv.second->forget();
    }
  }
  cache_.clear();
}

} // namespace warehouse::vstgui_backend
