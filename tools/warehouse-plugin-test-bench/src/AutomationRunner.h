/**
 * Warehouse Plugin Test Bench — Automation Torture & Sample-Accurate Queue Runner
 *
 * Stress-tests all exposed automatable parameters, simultaneous multi-param ramps,
 * same-sample collisions, >256 and >1024 points/block bursts (auditing PR #77's
 * K-way cursor merge), rapid toggles, discrete enums, and zero-sample flushes.
 */

#ifndef WAREHOUSE_TEST_BENCH_AUTOMATION_RUNNER_H
#define WAREHOUSE_TEST_BENCH_AUTOMATION_RUNNER_H

#include "PluginModuleLoader.h"
#include "PluginProfile.h"
#include "TestBenchTypes.h"

namespace warehouse::testbench {

class AutomationRunner {
 public:
  static void runAll(
      const RunConfig& config,
      const PluginModuleLoader& loader,
      const PluginProfile& profile,
      TestBenchReport& report);
};

} // namespace warehouse::testbench

#endif /* WAREHOUSE_TEST_BENCH_AUTOMATION_RUNNER_H */
