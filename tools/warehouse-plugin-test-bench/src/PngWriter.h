/**
 * Warehouse Plugin Test Bench — Self-Contained PNG Writer & Pixel Analyzer
 *
 * Pure C++20 zero-external-dependency PNG encoder (valid RFC-1950/1951 stored
 * DEFLATE blocks + IEEE CRC32 + Adler-32) and deterministic screenshot region
 * verifier (blank detection, palette presence, region visibility, pixel diff).
 */

#ifndef WAREHOUSE_TEST_BENCH_PNG_WRITER_H
#define WAREHOUSE_TEST_BENCH_PNG_WRITER_H

#include "PluginProfile.h"
#include "TestBenchTypes.h"

#include <cstdint>
#include <filesystem>
#include <string>
#include <vector>

namespace warehouse::testbench {

struct RgbaImage {
  int32_t width = 0;
  int32_t height = 0;
  std::vector<uint8_t> pixels; // Tightly packed RGBA (width * height * 4)

  bool valid() const noexcept {
    return width > 0 && height > 0 &&
           pixels.size() == static_cast<size_t>(width) * static_cast<size_t>(height) * 4u;
  }
};

/** Writes an RgbaImage to a standard 8-bit RGBA PNG file. */
bool writePngFile(const std::filesystem::path& path, const RgbaImage& img, std::string* outError = nullptr);

/** Analyzes a captured image against profile regions and palette expectations. */
void analyzeScreenshotImage(
    const RgbaImage& img,
    const PluginProfile& profile,
    const RgbaImage* referenceDefault,
    ScreenshotRecord& outRecord);

/** Computes percentage of pixels differing by > threshold (excluding optional animated rect). */
double computeImageDiffPercent(
    const RgbaImage& a,
    const RgbaImage& b,
    int32_t channelThreshold = 8,
    const UiRectRegion* excludeRegion = nullptr);

} // namespace warehouse::testbench

#endif /* WAREHOUSE_TEST_BENCH_PNG_WRITER_H */
