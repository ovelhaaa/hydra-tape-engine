/**
 * Warehouse Plugin Test Bench — Self-Contained PNG Writer & Pixel Analyzer
 */

#include "PngWriter.h"

#include <algorithm>
#include <cmath>
#include <fstream>
#include <unordered_set>

namespace warehouse::testbench {
namespace {

uint32_t crc32Update(uint32_t crc, const uint8_t* data, size_t len) noexcept {
  static uint32_t table[256];
  static bool initialized = false;
  if (!initialized) {
    for (uint32_t i = 0; i < 256; ++i) {
      uint32_t c = i;
      for (int k = 0; k < 8; ++k) {
        c = (c & 1u) ? (0xEDB88320u ^ (c >> 1)) : (c >> 1);
      }
      table[i] = c;
    }
    initialized = true;
  }
  uint32_t c = crc ^ 0xFFFFFFFFu;
  for (size_t i = 0; i < len; ++i) {
    c = table[(c ^ data[i]) & 0xFFu] ^ (c >> 8);
  }
  return c ^ 0xFFFFFFFFu;
}

uint32_t adler32Compute(const uint8_t* data, size_t len) noexcept {
  uint32_t s1 = 1u;
  uint32_t s2 = 0u;
  constexpr uint32_t kMod = 65521u;
  for (size_t i = 0; i < len; ++i) {
    s1 = (s1 + data[i]) % kMod;
    s2 = (s2 + s1) % kMod;
  }
  return (s2 << 16) | s1;
}

void pushBe32(std::vector<uint8_t>& out, uint32_t v) {
  out.push_back(static_cast<uint8_t>((v >> 24) & 0xFFu));
  out.push_back(static_cast<uint8_t>((v >> 16) & 0xFFu));
  out.push_back(static_cast<uint8_t>((v >> 8) & 0xFFu));
  out.push_back(static_cast<uint8_t>(v & 0xFFu));
}

void pushChunk(std::vector<uint8_t>& out, const char type[4], const uint8_t* data, size_t len) {
  pushBe32(out, static_cast<uint32_t>(len));
  const size_t typePos = out.size();
  out.insert(out.end(), type, type + 4);
  if (len > 0 && data) {
    out.insert(out.end(), data, data + len);
  }
  const uint32_t crc = crc32Update(0u, out.data() + typePos, 4u + len);
  pushBe32(out, crc);
}

bool colorNear(uint8_t r, uint8_t g, uint8_t b, const RgbColor& target, int32_t tol) noexcept {
  return std::abs(static_cast<int32_t>(r) - static_cast<int32_t>(target.r)) <= tol &&
         std::abs(static_cast<int32_t>(g) - static_cast<int32_t>(target.g)) <= tol &&
         std::abs(static_cast<int32_t>(b) - static_cast<int32_t>(target.b)) <= tol;
}

double regionLuminanceStdDev(const RgbaImage& img, const UiRectRegion& reg) {
  const int32_t x0 = std::clamp<int32_t>(static_cast<int32_t>(reg.x * img.width), 0, img.width - 1);
  const int32_t y0 = std::clamp<int32_t>(static_cast<int32_t>(reg.y * img.height), 0, img.height - 1);
  const int32_t x1 = std::clamp<int32_t>(static_cast<int32_t>((reg.x + reg.w) * img.width), x0 + 1, img.width);
  const int32_t y1 = std::clamp<int32_t>(static_cast<int32_t>((reg.y + reg.h) * img.height), y0 + 1, img.height);

  double sum = 0.0;
  double sumSq = 0.0;
  uint64_t count = 0;
  for (int32_t y = y0; y < y1; y += 2) {
    for (int32_t x = x0; x < x1; x += 2) {
      const size_t idx = (static_cast<size_t>(y) * static_cast<size_t>(img.width) + static_cast<size_t>(x)) * 4u;
      const double lum = 0.299 * img.pixels[idx] + 0.587 * img.pixels[idx + 1] + 0.114 * img.pixels[idx + 2];
      sum += lum;
      sumSq += lum * lum;
      ++count;
    }
  }
  if (count == 0) return 0.0;
  const double mean = sum / static_cast<double>(count);
  const double var = std::max(0.0, (sumSq / static_cast<double>(count)) - mean * mean);
  return std::sqrt(var);
}

} // namespace

bool writePngFile(const std::filesystem::path& path, const RgbaImage& img, std::string* outError) {
  if (!img.valid()) {
    if (outError) *outError = "Invalid RgbaImage dimensions or buffer size";
    return false;
  }

  std::error_code ec;
  if (path.has_parent_path()) {
    std::filesystem::create_directories(path.parent_path(), ec);
  }

  // Build raw filtered scanlines (filter type 0 = None)
  const size_t rowBytes = static_cast<size_t>(img.width) * 4u;
  std::vector<uint8_t> raw;
  raw.reserve(static_cast<size_t>(img.height) * (1u + rowBytes));
  for (int32_t y = 0; y < img.height; ++y) {
    raw.push_back(0u);
    const uint8_t* rowPtr = img.pixels.data() + static_cast<size_t>(y) * rowBytes;
    raw.insert(raw.end(), rowPtr, rowPtr + rowBytes);
  }

  // Wrap raw scanlines in valid RFC-1950 zlib stream with RFC-1951 stored DEFLATE blocks
  std::vector<uint8_t> zlibStream;
  zlibStream.reserve(raw.size() + (raw.size() / 65535u + 2u) * 5u + 6u);
  zlibStream.push_back(0x78u); // CMF: deflate, 32K window
  zlibStream.push_back(0x01u); // FLG: FCHECK passes ((0x78*256 + 0x01) % 31 == 0)

  size_t offset = 0;
  while (offset < raw.size()) {
    const size_t chunk = std::min<size_t>(65535u, raw.size() - offset);
    const bool finalBlock = (offset + chunk >= raw.size());
    zlibStream.push_back(finalBlock ? 0x01u : 0x00u);
    const uint16_t len = static_cast<uint16_t>(chunk);
    const uint16_t nlen = static_cast<uint16_t>(~len);
    zlibStream.push_back(static_cast<uint8_t>(len & 0xFFu));
    zlibStream.push_back(static_cast<uint8_t>((len >> 8) & 0xFFu));
    zlibStream.push_back(static_cast<uint8_t>(nlen & 0xFFu));
    zlibStream.push_back(static_cast<uint8_t>((nlen >> 8) & 0xFFu));
    zlibStream.insert(zlibStream.end(), raw.data() + offset, raw.data() + offset + chunk);
    offset += chunk;
  }

  const uint32_t adler = adler32Compute(raw.data(), raw.size());
  pushBe32(zlibStream, adler);

  // Assemble PNG file
  std::vector<uint8_t> png;
  png.reserve(zlibStream.size() + 128u);
  static const uint8_t kSig[8] = {137u, 80u, 78u, 71u, 13u, 10u, 26u, 10u};
  png.insert(png.end(), kSig, kSig + 8);

  std::vector<uint8_t> ihdr;
  ihdr.reserve(13);
  pushBe32(ihdr, static_cast<uint32_t>(img.width));
  pushBe32(ihdr, static_cast<uint32_t>(img.height));
  ihdr.push_back(8u); // bit depth
  ihdr.push_back(6u); // RGBA
  ihdr.push_back(0u); // compression
  ihdr.push_back(0u); // filter
  ihdr.push_back(0u); // interlace
  pushChunk(png, "IHDR", ihdr.data(), ihdr.size());
  pushChunk(png, "IDAT", zlibStream.data(), zlibStream.size());
  pushChunk(png, "IEND", nullptr, 0);

  std::ofstream out(path, std::ios::binary | std::ios::trunc);
  if (!out.is_open()) {
    if (outError) *outError = "Failed to open PNG output path: " + path.string();
    return false;
  }
  out.write(reinterpret_cast<const char*>(png.data()), static_cast<std::streamsize>(png.size()));
  if (!out.good()) {
    if (outError) *outError = "Failed writing PNG bytes to: " + path.string();
    return false;
  }
  return true;
}

double computeImageDiffPercent(
    const RgbaImage& a,
    const RgbaImage& b,
    int32_t channelThreshold,
    const UiRectRegion* excludeRegion) {
  if (!a.valid() || !b.valid() || a.width != b.width || a.height != b.height) {
    return 100.0;
  }
  int32_t ex0 = -1, ey0 = -1, ex1 = -1, ey1 = -1;
  if (excludeRegion) {
    ex0 = static_cast<int32_t>(excludeRegion->x * a.width);
    ey0 = static_cast<int32_t>(excludeRegion->y * a.height);
    ex1 = static_cast<int32_t>((excludeRegion->x + excludeRegion->w) * a.width);
    ey1 = static_cast<int32_t>((excludeRegion->y + excludeRegion->h) * a.height);
  }
  uint64_t compared = 0;
  uint64_t changed = 0;
  for (int32_t y = 0; y < a.height; ++y) {
    for (int32_t x = 0; x < a.width; ++x) {
      if (excludeRegion && x >= ex0 && x < ex1 && y >= ey0 && y < ey1) {
        continue;
      }
      const size_t idx = (static_cast<size_t>(y) * static_cast<size_t>(a.width) + static_cast<size_t>(x)) * 4u;
      const int32_t dr = std::abs(static_cast<int32_t>(a.pixels[idx]) - static_cast<int32_t>(b.pixels[idx]));
      const int32_t dg = std::abs(static_cast<int32_t>(a.pixels[idx + 1]) - static_cast<int32_t>(b.pixels[idx + 1]));
      const int32_t db = std::abs(static_cast<int32_t>(a.pixels[idx + 2]) - static_cast<int32_t>(b.pixels[idx + 2]));
      ++compared;
      if (dr > channelThreshold || dg > channelThreshold || db > channelThreshold) {
        ++changed;
      }
    }
  }
  if (compared == 0) return 0.0;
  return 100.0 * static_cast<double>(changed) / static_cast<double>(compared);
}

void analyzeScreenshotImage(
    const RgbaImage& img,
    const PluginProfile& profile,
    const RgbaImage* referenceDefault,
    ScreenshotRecord& outRecord) {
  outRecord.width = img.width;
  outRecord.height = img.height;
  if (!img.valid()) {
    outRecord.status = TestStatus::Fail;
    outRecord.notes = "Empty or invalid captured framebuffer";
    return;
  }

  const auto accents = profile.expectedAccentColors();
  const auto backgrounds = profile.expectedBackgroundColors();
  uint64_t sampled = 0;
  uint64_t accentHits = 0;
  uint64_t bgHits = 0;
  uint64_t pureBlack = 0;
  uint64_t pureWhite = 0;
  std::unordered_set<uint32_t> quantizedColors;

  for (int32_t y = 0; y < img.height; y += 2) {
    for (int32_t x = 0; x < img.width; x += 2) {
      const size_t idx = (static_cast<size_t>(y) * static_cast<size_t>(img.width) + static_cast<size_t>(x)) * 4u;
      const uint8_t r = img.pixels[idx];
      const uint8_t g = img.pixels[idx + 1];
      const uint8_t b = img.pixels[idx + 2];
      ++sampled;
      if (r <= 3 && g <= 3 && b <= 3) ++pureBlack;
      if (r >= 252 && g >= 252 && b >= 252) ++pureWhite;

      const uint32_t q = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
      quantizedColors.insert(q);

      for (const auto& ac : accents) {
        if (colorNear(r, g, b, ac, 38)) {
          ++accentHits;
          break;
        }
      }
      for (const auto& bg : backgrounds) {
        if (colorNear(r, g, b, bg, 32)) {
          ++bgHits;
          break;
        }
      }
    }
  }

  const double blackRatio = sampled > 0 ? static_cast<double>(pureBlack) / static_cast<double>(sampled) : 1.0;
  const double whiteRatio = sampled > 0 ? static_cast<double>(pureWhite) / static_cast<double>(sampled) : 1.0;
  outRecord.uniqueColorRatio =
      sampled > 0 ? static_cast<double>(quantizedColors.size()) / std::min<double>(4096.0, static_cast<double>(sampled)) : 0.0;
  outRecord.nonBlank = (blackRatio < 0.95 && whiteRatio < 0.95 && quantizedColors.size() >= 16);
  outRecord.hasExpectedPalette = (bgHits >= 200 && accentHits >= 20);

  // Verify required visual regions contain non-flat rendered detail
  outRecord.headerVisible = false;
  outRecord.transportVisible = false;
  outRecord.knobsVisible = false;
  outRecord.characterVisible = false;
  for (const auto& reg : profile.visualAuditRegions()) {
    const double stddev = regionLuminanceStdDev(img, reg);
    const bool visible = stddev > 5.0;
    if (reg.name == "header") outRecord.headerVisible = visible;
    else if (reg.name == "transport") outRecord.transportVisible = visible;
    else if (reg.name == "knobs") outRecord.knobsVisible = visible;
    else if (reg.name == "character") outRecord.characterVisible = visible;
  }

  if (referenceDefault && referenceDefault->valid() &&
      referenceDefault->width == img.width && referenceDefault->height == img.height) {
    outRecord.diffFromDefaultPct = computeImageDiffPercent(img, *referenceDefault, 8, nullptr);
  }

  if (!outRecord.nonBlank) {
    outRecord.status = TestStatus::Fail;
    outRecord.notes = "Window output is blank, all-black, or all-white";
  } else if (!outRecord.hasExpectedPalette || !outRecord.headerVisible ||
             !outRecord.transportVisible || !outRecord.knobsVisible || !outRecord.characterVisible) {
    outRecord.status = TestStatus::Warning;
    outRecord.notes = "Rendered image is non-blank but one or more expected regions/palette accents had low contrast";
  } else {
    outRecord.status = TestStatus::Pass;
    outRecord.notes = "Non-blank, expected Warehouse palette & all 4 faceplate zones verified";
  }
}

} // namespace warehouse::testbench
