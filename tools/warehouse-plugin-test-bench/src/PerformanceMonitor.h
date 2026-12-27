/**
 * Warehouse Plugin Test Bench — Performance & Memory Monitor
 *
 * Pure C++20 timing percentile statistics (mean, median, P95, P99, P99.9, max),
 * cross-platform process RSS / system RAM queries (Linux /proc, Windows PSAPI),
 * and explicit distinction between OS RSS and instrumented allocation tracking.
 */

#ifndef WAREHOUSE_TEST_BENCH_PERFORMANCE_MONITOR_H
#define WAREHOUSE_TEST_BENCH_PERFORMANCE_MONITOR_H

#include "TestBenchTypes.h"

#include <algorithm>
#include <cmath>
#include <cstdint>
#include <string>
#include <vector>

namespace warehouse::testbench {

/**
 * Per-channel numerical stability and block-processing failure counters used
 * across performance benchmark pre-roll, warmup, single-instance, and
 * sequential/parallel multi-instance passes.
 */
struct PerfBlockStabilityStats {
  uint64_t checkedBlocks = 0;
  uint64_t failedBlocks = 0;
  uint64_t leftNonFiniteSamples = 0;
  uint64_t rightNonFiniteSamples = 0;
  uint64_t totalNonFiniteSamples = 0;
  uint64_t affectedFrames = 0;
};

inline void recordPerfBlockStability(
    PerfBlockStabilityStats& stats,
    bool processOk,
    const float* left,
    const float* right,
    size_t frameCount) noexcept {
  ++stats.checkedBlocks;
  if (!processOk) {
    ++stats.failedBlocks;
  }
  for (size_t i = 0; i < frameCount; ++i) {
    const bool leftBad = (left != nullptr) && !std::isfinite(left[i]);
    const bool rightBad = (right != nullptr) && !std::isfinite(right[i]);
    if (leftBad) {
      ++stats.leftNonFiniteSamples;
      ++stats.totalNonFiniteSamples;
    }
    if (rightBad) {
      ++stats.rightNonFiniteSamples;
      ++stats.totalNonFiniteSamples;
    }
    if (leftBad || rightBad) {
      ++stats.affectedFrames;
    }
  }
}

class PerformanceMonitor {
 public:
  /** Computes complete percentile statistics & callback budget % from microsecond samples. */
  static PerfBenchmarkRecord summarize(
      const std::string& modeName,
      double sampleRate,
      int32_t blockSize,
      bool editorOpen,
      int32_t instanceCount,
      bool parallel,
      const std::vector<double>& blockTimesUs);

  /** Returns current process Resident Set Size (RSS) in MiB (0.0 if unavailable). */
  static double queryProcessRssMb() noexcept;

  /** Returns available physical system RAM in MiB (0.0 if unavailable). */
  static double queryAvailableSystemRamMb() noexcept;

  /** Returns current UTC ISO-8601 timestamp string. */
  static std::string currentUtcTimestamp();

  /** Returns concise compiler + platform metadata strings. */
  static std::string detectPlatformString();
  static std::string detectCompilerString();
};

} // namespace warehouse::testbench

#endif /* WAREHOUSE_TEST_BENCH_PERFORMANCE_MONITOR_H */
