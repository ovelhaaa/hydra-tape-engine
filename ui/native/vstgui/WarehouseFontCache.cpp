/**
 * Warehouse UI — Native VSTGUI Font Registration, Fallback & Caching
 */

#include "WarehouseFontCache.h"
#include "WarehouseVstguiPlatform.h"

#include "vstgui/lib/platform/platformfactory.h"

#include <algorithm>
#include <cctype>
#include <cmath>
#include <filesystem>
#include <map>
#include <mutex>

#if defined(__linux__)
#include "vstgui/lib/platform/linux/linuxfactory.h"
#include <fontconfig/fontconfig.h>
#elif defined(_WIN32)
#include "vstgui/lib/platform/win32/win32factory.h"
#include <windows.h>
#elif defined(__APPLE__)
#include <CoreFoundation/CoreFoundation.h>
#include <CoreText/CoreText.h>
#endif

namespace warehouse::vstgui_backend {

namespace {

#if defined(_WIN32)
std::mutex g_win32FontRegMutex;
std::map<std::wstring, size_t> g_win32FontRegRefCounts;
#endif

std::string toLowerAscii(std::string s) {
  std::transform(s.begin(), s.end(), s.begin(), [](unsigned char c) {
    return static_cast<char>(std::tolower(c));
  });
  return s;
}

bool isFontFileExtension(const std::filesystem::path& p) {
  const std::string ext = toLowerAscii(p.extension().string());
  return ext == ".ttf" || ext == ".otf";
}

} // namespace

WarehouseFontCache::~WarehouseFontCache() {
  clear();
#if defined(_WIN32)
  std::lock_guard<std::mutex> lock(g_win32FontRegMutex);
  for (const auto& widePath : win32RegisteredFonts_) {
    auto it = g_win32FontRegRefCounts.find(widePath);
    if (it != g_win32FontRegRefCounts.end()) {
      if (it->second > 1) {
        --it->second;
      } else {
        RemoveFontResourceExW(widePath.c_str(), FR_PRIVATE, nullptr);
        g_win32FontRegRefCounts.erase(it);
      }
    }
  }
  win32RegisteredFonts_.clear();
#endif
}

size_t WarehouseFontCache::registerFontDirectory(const std::string& directoryPath) {
  if (directoryPath.empty()) return 0;

  std::error_code ec;
  const auto dir = std::filesystem::absolute(utf8ToPath(directoryPath), ec);
  if (ec) return 0;
  if (!std::filesystem::exists(dir, ec) || !std::filesystem::is_directory(dir, ec)) {
    return 0;
  }

  registeredFontDirectory_ = pathToUtf8(dir);
  discoveredFontFiles_.clear();

  size_t added = 0;
  std::vector<std::filesystem::path> fontPaths;
  for (const auto& entry : std::filesystem::directory_iterator(dir, ec)) {
    if (ec) break;
    if (entry.is_regular_file(ec) && isFontFileExtension(entry.path())) {
      fontPaths.push_back(entry.path());
    }
  }
  std::sort(fontPaths.begin(), fontPaths.end());

  for (const auto& fp : fontPaths) {
    discoveredFontFiles_.push_back(pathToUtf8(fp.filename()));
  }

#if defined(__linux__)
  // VSTGUI creates a private Pango font map from <resource path>/Fonts/.
  // Set its base before the first family query, in addition to process Fontconfig.
  if (auto* factory = VSTGUI::getPlatformFactory().asLinuxFactory()) {
    if (dir.filename() == "Fonts") {
      factory->setResourcePath(pathToUtf8(dir.parent_path()) + "/");
    }
  }
  if (FcConfig* cfg = FcConfigGetCurrent()) {
    for (const auto& fontPath : fontPaths) {
      const std::string pathStr = fontPath.string();
      if (FcConfigAppFontAddFile(cfg, reinterpret_cast<const FcChar8*>(pathStr.c_str())) ==
          FcTrue) {
        ++added;
      }
    }
  }
#elif defined(_WIN32)
  if (auto* win32Factory = VSTGUI::getPlatformFactory().asWin32Factory()) {
    const std::string leafLower = toLowerAscii(pathToUtf8(dir.filename()));
    std::filesystem::path resourceBase = (leafLower == "fonts") ? dir.parent_path() : dir;
    if (!resourceBase.empty()) {
      std::string baseUtf8 = pathToUtf8(resourceBase);
      if (!baseUtf8.empty() && baseUtf8.back() != '\\' && baseUtf8.back() != '/') {
        baseUtf8.push_back('\\');
      }
      win32Factory->setResourceBasePath(VSTGUI::UTF8String(baseUtf8));
    }
  }

  {
    std::lock_guard<std::mutex> lock(g_win32FontRegMutex);
    for (const auto& fontPath : fontPaths) {
      const std::wstring wide = fontPath.wstring();
      if (std::find(win32RegisteredFonts_.begin(), win32RegisteredFonts_.end(), wide) !=
          win32RegisteredFonts_.end()) {
        ++added;
        continue;
      }
      auto it = g_win32FontRegRefCounts.find(wide);
      if (it != g_win32FontRegRefCounts.end()) {
        ++it->second;
        win32RegisteredFonts_.push_back(wide);
        ++added;
      } else if (AddFontResourceExW(wide.c_str(), FR_PRIVATE, nullptr) > 0) {
        g_win32FontRegRefCounts.emplace(wide, 1u);
        win32RegisteredFonts_.push_back(wide);
        ++added;
      }
    }
  }
#elif defined(__APPLE__)
  for (const auto& fontPath : fontPaths) {
    const std::string pathStr = fontPath.string();
    CFURLRef url = CFURLCreateFromFileSystemRepresentation(
        kCFAllocatorDefault,
        reinterpret_cast<const UInt8*>(pathStr.c_str()),
        static_cast<CFIndex>(pathStr.size()),
        false);
    if (url) {
      if (CTFontManagerRegisterFontsForURL(url, kCTFontManagerScopeProcess, nullptr)) {
        ++added;
      }
      CFRelease(url);
    }
  }
#endif

  registeredFontFiles_ += added;
  familiesQueried_ = false;
  resolvedSans_.clear();
  resolvedMono_.clear();
  return added;
}

void WarehouseFontCache::refreshAvailableFamilies() {
  if (familiesQueried_) return;
  availableFamilies_.clear();
  VSTGUI::getPlatformFactory().getAllFontFamilies(
      [this](const std::string& name) {
        availableFamilies_.push_back(name);
        return true;
      });
  familiesQueried_ = true;
}

bool WarehouseFontCache::hasFamilyCaseInsensitive(const std::string& familyName) const {
  const std::string needle = toLowerAscii(familyName);
  for (const auto& fam : availableFamilies_) {
    if (toLowerAscii(fam) == needle) return true;
  }
  return false;
}

std::string WarehouseFontCache::resolveAvailableFamily(
    const std::vector<std::string>& candidates) {
  refreshAvailableFamilies();
  for (const auto& cand : candidates) {
    if (hasFamilyCaseInsensitive(cand)) {
      return cand;
    }
  }
  return candidates.empty() ? std::string("Sans") : candidates.back();
}

std::string WarehouseFontCache::resolvedSansFamily() {
  if (resolvedSans_.empty()) {
    resolvedSans_ = resolveAvailableFamily({
        "Barlow",
        "Segoe UI",
        "Liberation Sans",
        "DejaVu Sans",
        "Helvetica",
        "Arial",
        "Sans",
    });
  }
  return resolvedSans_;
}

std::string WarehouseFontCache::resolvedMonoFamily() {
  if (resolvedMono_.empty()) {
    resolvedMono_ = resolveAvailableFamily({
        "IBM Plex Mono",
        "Consolas",
        "Liberation Mono",
        "DejaVu Sans Mono",
        "Menlo",
        "Courier New",
        "Monospace",
    });
  }
  return resolvedMono_;
}

bool WarehouseFontCache::isUsingBundledSans() {
  return toLowerAscii(resolvedSansFamily()) == "barlow";
}

bool WarehouseFontCache::isUsingBundledMono() {
  return toLowerAscii(resolvedMonoFamily()) == "ibm plex mono";
}

VSTGUI::SharedPointer<VSTGUI::CFontDesc> WarehouseFontCache::getFont(
    FontRole role,
    bool bold,
    double logicalSizePx,
    double scaleFactor) {
  const std::string family =
      (role == FontRole::Mono) ? resolvedMonoFamily() : resolvedSansFamily();

  const double safeScale = (std::isfinite(scaleFactor) && scaleFactor > 0.05) ? scaleFactor : 1.0;
  const double safeSize = std::max(1.0, logicalSizePx * safeScale);
  const int32_t quantizedTenths = std::max<int32_t>(10, static_cast<int32_t>(std::lround(safeSize * 10.0)));
  const int32_t style = bold ? VSTGUI::kBoldFace : VSTGUI::kNormalFace;

  FontCacheKey key{family, style, quantizedTenths};
  if (auto it = cache_.find(key); it != cache_.end()) {
    ++cacheHits_;
    return it->second;
  }

  ++cacheMisses_;
  const double fontPx = static_cast<double>(quantizedTenths) * 0.1;
  auto font = VSTGUI::makeOwned<VSTGUI::CFontDesc>(family.c_str(), fontPx, style);
  cache_.emplace(std::move(key), font);
  return font;
}

VSTGUI::SharedPointer<VSTGUI::CFontDesc> WarehouseFontCache::getFontWithFallbackList(
    const std::vector<std::string>& fallbackFamilies,
    bool bold,
    double logicalSizePx,
    double scaleFactor) {
  const std::string family = resolveAvailableFamily(fallbackFamilies);
  const double safeScale = (std::isfinite(scaleFactor) && scaleFactor > 0.05) ? scaleFactor : 1.0;
  const double safeSize = std::max(1.0, logicalSizePx * safeScale);
  const int32_t quantizedTenths = std::max<int32_t>(10, static_cast<int32_t>(std::lround(safeSize * 10.0)));
  const int32_t style = bold ? VSTGUI::kBoldFace : VSTGUI::kNormalFace;

  FontCacheKey key{family, style, quantizedTenths};
  if (auto it = cache_.find(key); it != cache_.end()) {
    ++cacheHits_;
    return it->second;
  }

  ++cacheMisses_;
  const double fontPx = static_cast<double>(quantizedTenths) * 0.1;
  auto font = VSTGUI::makeOwned<VSTGUI::CFontDesc>(family.c_str(), fontPx, style);
  cache_.emplace(std::move(key), font);
  return font;
}

void WarehouseFontCache::clear() {
  cache_.clear();
}

} // namespace warehouse::vstgui_backend
