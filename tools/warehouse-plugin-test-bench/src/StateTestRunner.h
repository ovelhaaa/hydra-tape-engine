/**
 * Warehouse Plugin Test Bench — State Persistence, Recall & Workflow Integrity Runner
 *
 * Verifies save/destroy/recreate/restore equivalence, 100x repeated state cycles,
 * multi-instance state isolation, restore before activation & mid-stream, malformed/
 * truncated/unknown-field state resilience, and isolated temp user-preset directories.
 */

#ifndef WAREHOUSE_TEST_BENCH_STATE_TEST_RUNNER_H
#define WAREHOUSE_TEST_BENCH_STATE_TEST_RUNNER_H

#include "PluginModuleLoader.h"
#include "PluginProfile.h"
#include "TestBenchTypes.h"

#include <filesystem>

namespace warehouse::testbench {

class StateTestRunner {
 public:
  static void runAll(
      const RunConfig& config,
      const PluginModuleLoader& loader,
      const PluginProfile& profile,
      const std::filesystem::path& isolatedAppDataDir,
      TestBenchReport& report);
};

} // namespace warehouse::testbench

#endif /* WAREHOUSE_TEST_BENCH_STATE_TEST_RUNNER_H */
