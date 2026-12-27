/**
 * Pure C++20 Self-Test for Warehouse Plugin Test Bench Core Modules
 *
 * Verifies:
 *  - PluginProfile registry & HydraPluginProfile contract (39 params, forbidden ID 29, 19 GUI scenarios, 10 audio scenarios)
 *  - PngWriter RFC-1950/1951 valid PNG emission + region/palette/diff analyzer
 *  - WavWriter unnormalized IEEE float32 stereo RIFF emission + signal generators + audio analyzer + waveform preview
 *  - PerformanceMonitor percentile math & OS RSS / RAM queries
 *  - ReportWriter JSON, Markdown & self-contained offline HTML generation
 */

#include "../src/PerformanceMonitor.h"
#include "../src/PluginProfile.h"
#include "../src/PngWriter.h"
#include "../src/ReportWriter.h"
#include "../src/WavWriter.h"

#include <algorithm>
#include <cmath>
#include <cstdlib>
#include <filesystem>
#include <fstream>
#include <iostream>
#include <limits>
#include <string>
#include <vector>

namespace {

int gFailures = 0;

#define CHECK(cond, msg)                                                           \
  do {                                                                             \
    if (!(cond)) {                                                                 \
      std::cerr << "FAIL [" << __LINE__ << "]: " << (msg) << "\n";                \
      ++gFailures;                                                                 \
    }                                                                              \
  } while (false)

} // namespace

int main() {
  using namespace warehouse::testbench;

  const std::filesystem::path tmpDir =
      std::filesystem::temp_directory_path() / "warehouse_test_bench_selftest";
  std::error_code ec;
  std::filesystem::remove_all(tmpDir, ec);
  std::filesystem::create_directories(tmpDir / "screenshots", ec);
  std::filesystem::create_directories(tmpDir / "audio", ec);

  // 1. Profile Registry & HYDRA Profile Contract
  const auto profiles = listAvailableProfiles();
  CHECK(!profiles.empty() && profiles[0] == "hydra", "Profile registry must include 'hydra'");
  CHECK(createPluginProfile("unknown_xyz") == nullptr, "Unknown profile must return nullptr");

  auto hydra = createPluginProfile("hydra");
  CHECK(hydra != nullptr, "Hydra profile creation failed");
  CHECK(hydra->expectedManufacturer() == "Warehouse Plugins", "Manufacturer mismatch");
  CHECK(hydra->expectedParameters().size() == 39u, "HYDRA must expect 39 exposed parameters");
  CHECK(hydra->forbiddenHostParamIds().size() == 1u && hydra->forbiddenHostParamIds()[0] == 29u,
        "Param ID 29 (reset) must be forbidden");
  CHECK(hydra->guiScenarios().size() == 19u, "HYDRA must define 19 GUI screenshot scenarios");
  CHECK(hydra->audioScenarios().size() == 10u, "HYDRA must define 10 audio scenarios");
  CHECK(hydra->defaultEditorWidth() == 1200 && hydra->defaultEditorHeight() == 760,
        "HYDRA default geometry must be 1200x760");

  // 2. PngWriter + Visual Content Analyzer
  RgbaImage img;
  img.width = 240;
  img.height = 152;
  img.pixels.resize(static_cast<size_t>(img.width) * static_cast<size_t>(img.height) * 4u, 255u);
  // Paint shaded brushed aluminum + charcoal transport + Warehouse orange/amber accents
  for (int y = 0; y < img.height; ++y) {
    for (int x = 0; x < img.width; ++x) {
      const size_t idx = (static_cast<size_t>(y) * img.width + x) * 4u;
      const int shadeX = ((x * 96) / img.width) - 48;
      const int shadeY = ((y * 48) / img.height) - 24;
      uint8_t r = static_cast<uint8_t>(std::clamp(0xE8 + shadeX, 20, 248));
      uint8_t g = static_cast<uint8_t>(std::clamp(0xE3 + shadeY, 20, 248));
      uint8_t b = static_cast<uint8_t>(std::clamp(0xD8 + (shadeX / 2), 20, 248));
      if ((x + y) % 5 == 0) { r = 0x1B; g = 0x1D; b = 0x1A; }
      if (x % 10 == 0 && y % 4 == 0) { r = 0xE3; g = 0x64; b = 0x14; }
      if (x % 19 == 0) { r = 0x2D; g = 0x2F; b = 0x2C; }
      img.pixels[idx + 0] = r;
      img.pixels[idx + 1] = g;
      img.pixels[idx + 2] = b;
      img.pixels[idx + 3] = 255;
    }
  }

  std::string err;
  const auto pngPath = tmpDir / "screenshots" / "01_default_editor.png";
  CHECK(writePngFile(pngPath, img, &err), "writePngFile failed: " + err);
  CHECK(std::filesystem::file_size(pngPath) > 64u, "PNG file unexpectedly small");

  // Verify PNG magic signature
  {
    std::ifstream ifs(pngPath, std::ios::binary);
    uint8_t sig[8]{};
    ifs.read(reinterpret_cast<char*>(sig), 8);
    CHECK(sig[0] == 137 && sig[1] == 80 && sig[2] == 78 && sig[3] == 71, "Invalid PNG magic");
  }

  ScreenshotRecord shot;
  shot.id = "01_default_editor";
  shot.filename = "01_default_editor.png";
  shot.title = "Default Editor";
  analyzeScreenshotImage(img, *hydra, nullptr, shot);
  CHECK(shot.nonBlank, "Synthetic Warehouse-styled image must be detected as non-blank");
  CHECK(shot.hasExpectedPalette, "Synthetic Warehouse-styled image must match expected palette");
  CHECK(shot.headerVisible && shot.transportVisible && shot.knobsVisible && shot.characterVisible,
        "All 4 UI regions must register visible variance");

  // Blank image MUST be rejected!
  RgbaImage blankImg;
  blankImg.width = 112;
  blankImg.height = 68;
  blankImg.pixels.assign(static_cast<size_t>(blankImg.width) * blankImg.height * 4u, 0u);
  ScreenshotRecord blankShot;
  analyzeScreenshotImage(blankImg, *hydra, nullptr, blankShot);
  CHECK(!blankShot.nonBlank && blankShot.status == TestStatus::Fail,
        "Solid black image must fail non-blank verification");

  // Diff calculation with animated-region exclusion
  RgbaImage img2 = img;
  img2.pixels[0] = 255;
  img2.pixels[1] = 255;
  img2.pixels[2] = 255;
  const double diffPct = computeImageDiffPercent(img, img2, 8, nullptr);
  CHECK(diffPct > 0.0 && diffPct < 0.1, "Single-pixel diff percentage out of range");

  // 3. WavWriter (Unnormalized Float32) + Signal Generators + Analyzer
  std::vector<float> sigL, sigR;
  generateTestSignal(TestSignalKind::Sine440, 48000.0, 4800, 12345u, sigL, sigR);
  // Deliberately push peak > 1.0 to verify NO automatic normalization occurs!
  sigL[10] = 2.5f;
  const auto wavPath = tmpDir / "audio" / "unnormalized_check.wav";
  CHECK(writeWavFloat32Stereo(wavPath, 48000.0, sigL.data(), sigR.data(), sigL.size(), &err),
        "writeWavFloat32Stereo failed: " + err);
  {
    std::ifstream ifs(wavPath, std::ios::binary);
    char riff[4]{};
    ifs.read(riff, 4);
    CHECK(std::string(riff, 4) == "RIFF", "Invalid WAV RIFF header");
    ifs.seekg(20, std::ios::beg);
    uint16_t audioFmt = 0;
    ifs.read(reinterpret_cast<char*>(&audioFmt), 2);
    CHECK(audioFmt == 3u, "WAV audio format must be IEEE float (3)");
    // Read sample index 10 left channel (offset 44 + 10 * 8 = 124)
    ifs.seekg(44 + 10 * 8, std::ios::beg);
    float sample10L = 0.0f;
    ifs.read(reinterpret_cast<char*>(&sample10L), 4);
    CHECK(std::abs(sample10L - 2.5f) < 1e-6f, "WAV writer must NOT normalize or clip samples > 1.0");
  }

  const auto audioMetrics = analyzeStereoAudio(sigL.data(), sigR.data(), sigL.size());
  CHECK(std::abs(audioMetrics.maxAbsL - 2.5) < 1e-5, "Audio analyzer peak mismatch");
  CHECK(audioMetrics.nanCount == 0 && audioMetrics.infCount == 0, "Unexpected NaN/Inf in clean sine");
  const auto env = extractWaveformPreview(sigL.data(), sigR.data(), sigL.size(), 64);
  CHECK(env.size() == 64u, "Waveform preview bin count mismatch");

  // 4. PerformanceMonitor percentiles + RSS
  std::vector<double> samples;
  for (int i = 1; i <= 1000; ++i) samples.push_back(static_cast<double>(i));
  const auto perf = PerformanceMonitor::summarize("SelfTest", 48000.0, 128, false, 1, false, samples);
  CHECK(std::abs(perf.meanUs - 500.5) < 1e-3, "Mean calculation mismatch");
  CHECK(perf.p95Us >= 949.0 && perf.p95Us <= 952.0, "P95 calculation mismatch");
  CHECK(perf.p99Us >= 989.0 && perf.p99Us <= 992.0, "P99 calculation mismatch");
  CHECK(perf.maxUs == 1000.0, "Max calculation mismatch");
  CHECK(perf.budgetPct > 0.0 && perf.offlineRealtimeFactor > 0.0, "Budget/xRT must be positive");
  CHECK(PerformanceMonitor::queryProcessRssMb() > 0.0, "Linux/Windows process RSS query must be > 0");

  // 4b. Per-channel NaN/Inf & failed-block stability counter unit tests (synthetic inputs)
  {
    PerfBlockStabilityStats st{};
    const float qnan = std::numeric_limits<float>::quiet_NaN();
    const float pinf = std::numeric_limits<float>::infinity();
    const float ninf = -std::numeric_limits<float>::infinity();

    // Block 1: clean audio, processOk = true
    std::vector<float> cleanL{0.1f, -0.2f, 0.3f, 0.0f};
    std::vector<float> cleanR{-0.1f, 0.2f, -0.3f, 0.0f};
    recordPerfBlockStability(st, true, cleanL.data(), cleanR.data(), cleanL.size());
    CHECK(st.checkedBlocks == 1u && st.failedBlocks == 0u &&
              st.leftNonFiniteSamples == 0u && st.rightNonFiniteSamples == 0u &&
              st.totalNonFiniteSamples == 0u && st.affectedFrames == 0u,
          "Clean block must record zero failures and zero non-finite samples");

    // Block 2: frame 0 = both NaN, frame 1 = L +Inf only, frame 2 = R -Inf only, frame 3 = clean; processOk = false
    std::vector<float> badL{qnan, pinf, 0.25f, 0.5f};
    std::vector<float> badR{qnan, -0.5f, ninf, 0.5f};
    recordPerfBlockStability(st, false, badL.data(), badR.data(), badL.size());
    CHECK(st.checkedBlocks == 2u, "Expected 2 checked blocks");
    CHECK(st.failedBlocks == 1u, "Expected 1 failed block");
    CHECK(st.leftNonFiniteSamples == 2u, "Expected 2 left-channel non-finite samples (frame 0 NaN + frame 1 +Inf)");
    CHECK(st.rightNonFiniteSamples == 2u, "Expected 2 right-channel non-finite samples (frame 0 NaN + frame 2 -Inf)");
    CHECK(st.totalNonFiniteSamples == 4u,
          "Both channels non-finite on same frame must count as 2 samples (total=4)");
    CHECK(st.affectedFrames == 3u, "Expected 3 affected frames (frames 0, 1, 2)");
  }

  // 5. ReportWriter JSON, Markdown & Self-Contained Offline HTML
  TestBenchReport report;
  report.env.pluginName = "HYDRA";
  report.env.manufacturer = "Warehouse Plugins";
  report.env.pluginVersion = hydra->expectedVersion();
  report.env.platform = PerformanceMonitor::detectPlatformString();
  report.env.compiler = PerformanceMonitor::detectCompilerString();
  report.env.runProfile = "quick";
  report.env.timestampUtc = PerformanceMonitor::currentUtcTimestamp();
  report.results.push_back({"selftest.ok", "Core", "Self-Test Check", TestStatus::Pass, 1.5, "OK", {}, {}});
  report.screenshots.push_back(shot);
  report.benchmarks.push_back(perf);
  report.memorySamples.push_back({"startup", 24.5, 0, 0, "os-rss"});
  report.wavArtifacts.push_back({"wav.check", "unnormalized_check.wav", "Sine", 48000.0, 4800, 2.5, -3.0, env});

  CHECK(ReportWriter::writeAll(tmpDir, report, &err), "ReportWriter::writeAll failed: " + err);
  CHECK(std::filesystem::exists(tmpDir / "report.json"), "report.json missing");
  CHECK(std::filesystem::exists(tmpDir / "report.md"), "report.md missing");
  CHECK(std::filesystem::exists(tmpDir / "report.html"), "report.html missing");

  // Verify HTML has zero external network links (100% self-contained offline)
  {
    std::ifstream ifs(tmpDir / "report.html");
    std::string html((std::istreambuf_iterator<char>(ifs)), std::istreambuf_iterator<char>());
    CHECK(html.find("http://") == std::string::npos && html.find("https://") == std::string::npos,
          "report.html must be 100% self-contained offline with zero external URLs");
    CHECK(html.find("<svg") != std::string::npos, "report.html must include inline SVG charts");
  }

  std::filesystem::remove_all(tmpDir, ec);

  if (gFailures == 0) {
    std::cout << "PASS: TestBenchCoreSelfTest (all pure-C++20 core, PNG, WAV, Perf, Report checks passed)\n";
    return 0;
  }
  std::cerr << "FAILED: " << gFailures << " check(s) failed\n";
  return 1;
}
