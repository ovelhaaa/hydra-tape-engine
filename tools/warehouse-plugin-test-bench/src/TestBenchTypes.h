/**
 * Warehouse Plugin Test Bench — Core Shared Types & Report Data Model
 *
 * Pure C++20, zero Steinberg SDK dependencies, reusable across all Warehouse Plugins.
 */

#ifndef WAREHOUSE_TEST_BENCH_TYPES_H
#define WAREHOUSE_TEST_BENCH_TYPES_H

#include <array>
#include <cstdint>
#include <map>
#include <string>
#include <vector>

namespace warehouse::testbench {

enum class TestStatus : uint8_t {
  Pass = 0,
  Fail = 1,
  Warning = 2,
  Blocked = 3,
  NotTested = 4,
};

inline const char* statusToString(TestStatus s) noexcept {
  switch (s) {
    case TestStatus::Pass: return "PASS";
    case TestStatus::Fail: return "FAIL";
    case TestStatus::Warning: return "WARNING";
    case TestStatus::Blocked: return "BLOCKED";
    case TestStatus::NotTested: return "NOT TESTED";
  }
  return "FAIL";
}

enum class RunProfile : uint8_t {
  Quick = 0,    // Profile A — Quick CI
  Extended = 1, // Profile B — Extended Validation
  Soak = 2,     // Profile C — Soak Test (manual)
};

inline const char* runProfileToString(RunProfile p) noexcept {
  switch (p) {
    case RunProfile::Quick: return "quick";
    case RunProfile::Extended: return "extended";
    case RunProfile::Soak: return "soak";
  }
  return "quick";
}

struct RunConfig {
  std::string pluginPath;
  std::string profileName = "hydra";
  std::string outputDir = "test-bench-output";
  std::string gitCommit = "unknown";
  std::string sdkVersion = "v3.8.1_build_84";
  RunProfile runProfile = RunProfile::Quick;
  bool enableGui = true;
  bool captureScreenshots = true;
  bool runAudioMatrix = true;
  bool runAutomation = true;
  bool runTransport = true;
  bool runStateAndWorkflow = true;
  bool runPerformance = true;
  bool runOffline = true;
  bool runMultiInstance = true;
  bool fullPerfMatrix = false;
  uint32_t seed = 0x5748504Cu; // "WHPL"
  int32_t editorCyclesOverride = -1; // -1 uses profile default (10 / 100 / 500)
};

struct TestResult {
  std::string id;
  std::string category;
  std::string title;
  TestStatus status = TestStatus::NotTested;
  double durationMs = 0.0;
  std::string summary;
  std::vector<std::string> details;
  std::map<std::string, double> metrics;
};

struct AudioAnalysisMetrics {
  double maxAbsL = 0.0;
  double maxAbsR = 0.0;
  double maxAbs = 0.0;
  double rmsL = 0.0;
  double rmsR = 0.0;
  double dcOffsetL = 0.0;
  double dcOffsetR = 0.0;
  double lrCorrelation = 0.0;
  double maxSampleDelta = 0.0;
  uint64_t nanCount = 0;
  uint64_t infCount = 0;
  uint64_t denormalCount = 0;
  uint64_t totalFrames = 0;
  double processingTimeUs = 0.0;
  uint32_t latencySamples = 0;
  uint32_t tailSamples = 0;
  bool silent = false;
};

struct ScreenshotRecord {
  std::string id;
  std::string filename; // Relative to screenshots/
  std::string title;
  int32_t width = 0;
  int32_t height = 0;
  TestStatus status = TestStatus::NotTested;
  bool nonBlank = false;
  bool hasExpectedPalette = false;
  bool headerVisible = false;
  bool transportVisible = false;
  bool knobsVisible = false;
  bool characterVisible = false;
  double uniqueColorRatio = 0.0;
  double diffFromDefaultPct = 0.0;
  std::string notes;
};

struct PerfBenchmarkRecord {
  std::string modeName;
  double sampleRate = 48000.0;
  int32_t blockSize = 128;
  bool editorOpen = false;
  int32_t instanceCount = 1;
  bool parallel = false;
  uint64_t iterations = 0;
  double meanUs = 0.0;
  double medianUs = 0.0;
  double p95Us = 0.0;
  double p99Us = 0.0;
  double p999Us = 0.0;
  double maxUs = 0.0;
  double deadlineUs = 0.0;
  double budgetPct = 0.0;
  double offlineRealtimeFactor = 0.0;
  double rssMb = 0.0;
};

struct MemorySample {
  std::string phase;
  double rssMb = 0.0;
  int64_t deltaKb = 0;
  uint64_t rtAllocsObserved = 0;
  std::string measurementKind; // "instrumented", "os-rss", "source-audited", "unsupported"
};

struct WavArtifactRecord {
  std::string id;
  std::string filename; // Relative to audio/
  std::string title;
  double sampleRate = 48000.0;
  uint64_t frames = 0;
  double peakAbs = 0.0;
  double rmsDb = -144.0;
  std::vector<float> waveformPeaks; // Downsampled envelope [0..1] for inline HTML SVG preview
};

struct EnvironmentMetadata {
  std::string pluginName;
  std::string manufacturer;
  std::string pluginVersion;
  std::string pluginCategory;
  std::string pluginPath;
  std::string platform;
  std::string compiler;
  std::string sdkVersion;
  std::string gitCommit;
  std::string runProfile;
  std::string timestampUtc;
  std::string workingDir;
  bool sanitizerAsan = false;
  bool sanitizerUbsan = false;
  bool sanitizerTsan = false;
  bool guiSupported = false;
};

struct TestBenchReport {
  EnvironmentMetadata env;
  std::vector<TestResult> results;
  std::vector<ScreenshotRecord> screenshots;
  std::vector<PerfBenchmarkRecord> benchmarks;
  std::vector<MemorySample> memorySamples;
  std::vector<WavArtifactRecord> wavArtifacts;
  std::vector<std::string> warnings;
  std::vector<std::string> limitations;

  int countByStatus(TestStatus s) const noexcept {
    int n = 0;
    for (const auto& r : results) {
      if (r.status == s) ++n;
    }
    return n;
  }

  TestStatus overallStatus() const noexcept {
    if (countByStatus(TestStatus::Fail) > 0) return TestStatus::Fail;
    if (countByStatus(TestStatus::Blocked) > 0) return TestStatus::Blocked;
    if (countByStatus(TestStatus::Warning) > 0) return TestStatus::Warning;
    if (countByStatus(TestStatus::Pass) > 0) return TestStatus::Pass;
    return TestStatus::NotTested;
  }
};

} // namespace warehouse::testbench

#endif /* WAREHOUSE_TEST_BENCH_TYPES_H */
