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

#include <cstdint>
#include <string>
#include <vector>

namespace warehouse::testbench {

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
