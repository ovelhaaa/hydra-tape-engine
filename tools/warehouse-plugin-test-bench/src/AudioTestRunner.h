/**
 * Warehouse Plugin Test Bench — Audio Stability, Transport, Offline & Performance Runner
 */

#ifndef WAREHOUSE_TEST_BENCH_AUDIO_TEST_RUNNER_H
#define WAREHOUSE_TEST_BENCH_AUDIO_TEST_RUNNER_H

#include "PluginModuleLoader.h"
#include "PluginProfile.h"
#include "TestBenchTypes.h"

#include <filesystem>

namespace warehouse::testbench {

class AudioTestRunner {
 public:
  static void runAudioStabilityMatrix(
      const RunConfig& config,
      const PluginModuleLoader& loader,
      const PluginProfile& profile,
      TestBenchReport& report);

  static void runTransportAndTiming(
      const RunConfig& config,
      const PluginModuleLoader& loader,
      const PluginProfile& profile,
      TestBenchReport& report);

  static void runOfflineAndWavCapture(
      const RunConfig& config,
      const PluginModuleLoader& loader,
      const PluginProfile& profile,
      const std::filesystem::path& audioDir,
      TestBenchReport& report);

  static void runPerformanceAndMultiInstance(
      const RunConfig& config,
      const PluginModuleLoader& loader,
      const PluginProfile& profile,
      TestBenchReport& report);
};

} // namespace warehouse::testbench

#endif /* WAREHOUSE_TEST_BENCH_AUDIO_TEST_RUNNER_H */
