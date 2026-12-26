/**
 * Warehouse Plugin Test Bench — CLI Entry Point
 *
 * Reusable native Steinberg VST3 binary validation host for Warehouse Plugins.
 * Dynamically loads a compiled `.vst3` bundle, isolates user-preset/preferences
 * storage into a temporary directory, runs all requested validation suites,
 * writes machine-readable JSON, Markdown, and self-contained offline HTML reports,
 * and exits non-zero if any check fails.
 */

#include "AudioTestRunner.h"
#include "AutomationRunner.h"
#include "PerformanceMonitor.h"
#include "PluginEditorHost.h"
#include "PluginInstance.h"
#include "PluginModuleLoader.h"
#include "PluginProfile.h"
#include "ReportWriter.h"
#include "StateTestRunner.h"
#include "TestBenchTypes.h"

#include <cstdlib>
#include <filesystem>
#include <iostream>
#include <string>

#if defined(_WIN32)
#  include <stdlib.h>
#endif

namespace {

void setIsolatedEnvVar(const char* name, const std::string& value) {
#if defined(_WIN32)
  _putenv_s(name, value.c_str());
#else
  setenv(name, value.c_str(), 1);
#endif
}

void printUsage() {
  std::cout
      << "Warehouse Plugin Test Bench (Steinberg VST3 Binary Host)\n"
      << "Usage:\n"
      << "  warehouse-plugin-test-bench --plugin <path/to/Plugin.vst3> [options]\n\n"
      << "Options:\n"
      << "  --plugin <path>        Path to compiled .vst3 bundle (required)\n"
      << "  --profile <name>       Product test profile (default: hydra)\n"
      << "  --mode <mode>          Run profile: quick | extended | soak (default: quick)\n"
      << "  --out <dir>            Output directory for reports, screenshots, audio\n"
      << "  --no-gui               Skip native GUI editor suite\n"
      << "  --no-perf              Skip performance & multi-instance suite\n"
      << "  --perf-matrix          Run full SR (44.1/48/96k) x BS (32..1024) + scenario + GUI-open perf matrix\n"
      << "  --git-commit <sha>     Record git commit SHA in reports\n"
      << "  --sdk-version <tag>    Record Steinberg VST3 SDK version in reports\n"
      << "  --seed <uint32>        Deterministic PRNG seed\n"
      << "  --editor-cycles <n>    Override editor open/close cycle count\n"
      << "  --list-profiles        Print available compiled-in profiles and exit\n"
      << "  --help                 Show this help message\n";
}

} // namespace

int main(int argc, char** argv) {
  using namespace warehouse::testbench;

  RunConfig config;
  bool listProfiles = false;

  for (int i = 1; i < argc; ++i) {
    const std::string arg = argv[i];
    auto nextVal = [&](std::string& dst) -> bool {
      if (i + 1 >= argc) return false;
      dst = argv[++i];
      return true;
    };

    if (arg == "--help" || arg == "-h") {
      printUsage();
      return 0;
    } else if (arg == "--list-profiles") {
      listProfiles = true;
    } else if (arg == "--plugin") {
      if (!nextVal(config.pluginPath)) { std::cerr << "Missing value for --plugin\n"; return 2; }
    } else if (arg == "--profile") {
      if (!nextVal(config.profileName)) { std::cerr << "Missing value for --profile\n"; return 2; }
    } else if (arg == "--mode") {
      std::string mode;
      if (!nextVal(mode)) { std::cerr << "Missing value for --mode\n"; return 2; }
      if (mode == "quick") config.runProfile = RunProfile::Quick;
      else if (mode == "extended") config.runProfile = RunProfile::Extended;
      else if (mode == "soak") config.runProfile = RunProfile::Soak;
      else { std::cerr << "Unknown --mode: " << mode << "\n"; return 2; }
    } else if (arg == "--out") {
      if (!nextVal(config.outputDir)) { std::cerr << "Missing value for --out\n"; return 2; }
    } else if (arg == "--no-gui") {
      config.enableGui = false;
    } else if (arg == "--no-perf") {
      config.runPerformance = false;
      config.runMultiInstance = false;
    } else if (arg == "--perf-matrix") {
      config.fullPerfMatrix = true;
    } else if (arg == "--git-commit") {
      if (!nextVal(config.gitCommit)) return 2;
    } else if (arg == "--sdk-version") {
      if (!nextVal(config.sdkVersion)) return 2;
    } else if (arg == "--seed") {
      std::string s;
      if (!nextVal(s)) return 2;
      config.seed = static_cast<uint32_t>(std::stoul(s, nullptr, 0));
    } else if (arg == "--editor-cycles") {
      std::string s;
      if (!nextVal(s)) return 2;
      config.editorCyclesOverride = std::stoi(s);
    } else {
      std::cerr << "Unknown argument: " << arg << "\n";
      printUsage();
      return 2;
    }
  }

  if (listProfiles) {
    for (const auto& p : listAvailableProfiles()) {
      std::cout << p << "\n";
    }
    return 0;
  }

  if (config.pluginPath.empty()) {
    std::cerr << "ERROR: --plugin <path/to/Plugin.vst3> is required.\n";
    printUsage();
    return 2;
  }

  auto profile = createPluginProfile(config.profileName);
  if (!profile) {
    std::cerr << "ERROR: Unknown profile '" << config.profileName << "'.\n";
    return 2;
  }

  const std::filesystem::path outDir = std::filesystem::absolute(config.outputDir);
  const std::filesystem::path screenshotsDir = outDir / "screenshots";
  const std::filesystem::path audioDir = outDir / "audio";
  const std::filesystem::path isolatedAppData = outDir / "isolated_appdata";

  std::error_code ec;
  std::filesystem::create_directories(outDir, ec);
  std::filesystem::create_directories(isolatedAppData, ec);

  // Isolate user-preset & preference directories so the host machine's real user data is untouched
  setIsolatedEnvVar("XDG_DATA_HOME", isolatedAppData.string());
  setIsolatedEnvVar("APPDATA", isolatedAppData.string());

  TestBenchReport report;
  report.env.pluginPath = config.pluginPath;
  report.env.platform = PerformanceMonitor::detectPlatformString();
  report.env.compiler = PerformanceMonitor::detectCompilerString();
  report.env.sdkVersion = config.sdkVersion;
  report.env.gitCommit = config.gitCommit;
  report.env.runProfile = runProfileToString(config.runProfile);
  report.env.timestampUtc = PerformanceMonitor::currentUtcTimestamp();
  report.env.workingDir = std::filesystem::current_path(ec).string();
#if defined(WAREHOUSE_ASAN_ENABLED)
  report.env.sanitizerAsan = true;
#endif
#if defined(WAREHOUSE_UBSAN_ENABLED)
  report.env.sanitizerUbsan = true;
#endif
#if defined(WAREHOUSE_TSAN_ENABLED)
  report.env.sanitizerTsan = true;
#endif

  double baseRssMb = PerformanceMonitor::queryProcessRssMb();
  auto recordMemory = [&](const std::string& phase) {
    std::cerr << "Bench phase " << phase << "\n";
    const double cur = PerformanceMonitor::queryProcessRssMb();
    MemorySample s;
    s.phase = phase;
    s.rssMb = cur;
    s.deltaKb = static_cast<int64_t>((cur - baseRssMb) * 1024.0);
    s.rtAllocsObserved = 0;
    s.measurementKind = (cur > 0.0) ? "os-rss" : "unsupported";
    report.memorySamples.push_back(std::move(s));
  };

  recordMemory("01_startup");

  // 1. Dynamically load compiled VST3 binary
  PluginModuleLoader loader;
  std::string loadErr;
  if (!loader.load(config.pluginPath, loadErr)) {
    TestResult failLoad;
    failLoad.id = "binary.load";
    failLoad.category = "Binary & Factory";
    failLoad.title = "Dynamic VST3 Binary Module Load";
    failLoad.status = TestStatus::Fail;
    failLoad.summary = loadErr;
    report.results.push_back(failLoad);

    std::string writeErr;
    ReportWriter::writeAll(outDir, report, &writeErr);
    std::cerr << "FAIL: " << loadErr << "\n";
    return 1;
  }

  report.env.pluginName = loader.metadata().audioEffectName;
  report.env.manufacturer = loader.metadata().factoryVendor;
  report.env.pluginVersion = loader.metadata().audioEffectVersion;
  report.env.pluginCategory = loader.metadata().audioEffectSubCategories;

  recordMemory("02_binary_loaded");

  // 2. Binary identity, bus negotiation & parameter catalog audit
  report.results.push_back(loader.verifyBinaryIdentity(*profile));
  {
    PluginInstance metaInst;
    std::string err;
    if (metaInst.create(loader, err)) {
      report.results.push_back(metaInst.verifyBusesAndPrecision(*profile));
      report.results.push_back(metaInst.verifyParameterCatalog(*profile));
    } else {
      TestResult failInst;
      failInst.id = "binary.instantiate";
      failInst.category = "Binary & Factory";
      failInst.title = "VST3 Component & Controller Instantiation";
      failInst.status = TestStatus::Fail;
      failInst.summary = err;
      report.results.push_back(failInst);
    }
  }
  recordMemory("03_metadata_and_params");

  // 3. Real Native GUI Editor Suite
  GuiTestRunner::runAll(config, loader, *profile, screenshotsDir, report);
  recordMemory("04_after_gui_suite");

  // 4. Audio Stability Matrix & Preset Scenarios
  if (config.runAudioMatrix) {
    AudioTestRunner::runAudioStabilityMatrix(config, loader, *profile, report);
    recordMemory("05_after_audio_matrix");
  }

  // 5. Dense Parameter Automation Torture Suite
  if (config.runAutomation) {
    AutomationRunner::runAll(config, loader, *profile, report);
    recordMemory("06_after_automation");
  }

  // 6. Transport & ProcessContext Timing Suite
  if (config.runTransport) {
    AudioTestRunner::runTransportAndTiming(config, loader, *profile, report);
  }

  // 7. State Persistence, Recall & Malformed Resilience Suite
  if (config.runStateAndWorkflow) {
    StateTestRunner::runAll(config, loader, *profile, isolatedAppData, report);
    recordMemory("07_after_state_suite");
  }

  // 8. Offline Rendering & Unnormalized WAV Export
  if (config.runOffline) {
    AudioTestRunner::runOfflineAndWavCapture(config, loader, *profile, audioDir, report);
  }

  // 9. Performance & Multi-Instance Benchmarks
  if (config.runPerformance) {
    AudioTestRunner::runPerformanceAndMultiInstance(config, loader, *profile, report);
    recordMemory("08_after_perf_benchmarks");
  }

  loader.unload();
  recordMemory("09_after_module_unload");

  // Always explicitly document honest limitations (never hide unexecuted checks)
  report.limitations.push_back(
      "Manual DAW verification (REAPER, Cubase, Ableton Live, FL Studio, Studio One) remains required before public release.");
  report.limitations.push_back(
      "Process RSS reflects OS resident memory (not audio-thread heap allocation counting; run under ASan/UBSan or RT hook builds for allocation verification).");

  std::string writeErr;
  if (!ReportWriter::writeAll(outDir, report, &writeErr)) {
    std::cerr << "ERROR writing reports: " << writeErr << "\n";
    return 1;
  }

  const int failCount = report.countByStatus(TestStatus::Fail);
  const int warnCount = report.countByStatus(TestStatus::Warning);
  const int blockedCount = report.countByStatus(TestStatus::Blocked);
  const int passCount = report.countByStatus(TestStatus::Pass);

  std::cout << "\n==========================================================\n"
            << "Warehouse Plugin Test Bench — Summary (" << statusToString(report.overallStatus()) << ")\n"
            << "  Plugin : " << report.env.pluginName << " v" << report.env.pluginVersion << "\n"
            << "  Profile: " << report.env.runProfile << " (" << report.env.platform << ")\n"
            << "  Results: " << passCount << " PASS | " << failCount << " FAIL | "
            << warnCount << " WARNING | " << blockedCount << " BLOCKED\n"
            << "  Reports: " << (outDir / "report.html").string() << "\n"
            << "==========================================================\n";

  return (failCount > 0 || (config.enableGui && report.screenshots.empty())) ? 1 : 0;
}
