/**
 * Warehouse Plugin Test Bench — Dynamic VST3 Binary Module Loader
 *
 * Loads the actual compiled `.vst3` bundle through Steinberg VST3::Hosting::Module,
 * inspects factory metadata and class IDs, verifies identity against PluginProfile,
 * and unloads cleanly. Never directly instantiates plugin source classes.
 */

#ifndef WAREHOUSE_TEST_BENCH_PLUGIN_MODULE_LOADER_H
#define WAREHOUSE_TEST_BENCH_PLUGIN_MODULE_LOADER_H

#include "PluginProfile.h"
#include "TestBenchTypes.h"

#include "public.sdk/source/vst/hosting/module.h"

#include <optional>
#include <string>
#include <vector>

namespace warehouse::testbench {

struct LoadedPluginMetadata {
  std::string bundlePath;
  std::string factoryVendor;
  std::string factoryUrl;
  std::string factoryEmail;
  std::string audioEffectName;
  std::string audioEffectVersion;
  std::string audioEffectSubCategories;
  std::string processorUidString;
  std::string controllerUidString;
  std::optional<VST3::UID> processorUid;
  std::optional<VST3::UID> controllerUid;
  size_t totalClasses = 0;
};

class PluginModuleLoader {
 public:
  PluginModuleLoader() = default;
  ~PluginModuleLoader();

  PluginModuleLoader(const PluginModuleLoader&) = delete;
  PluginModuleLoader& operator=(const PluginModuleLoader&) = delete;

  bool load(const std::string& bundlePath, std::string& outError);
  void unload();

  bool isLoaded() const noexcept { return module_ != nullptr; }
  VST3::Hosting::Module::Ptr module() const noexcept { return module_; }
  const LoadedPluginMetadata& metadata() const noexcept { return metadata_; }

  /** Verifies loaded binary factory, classes, FUIDs, category, and version against profile. */
  TestResult verifyBinaryIdentity(const PluginProfile& profile) const;

  static VST3::UID uidFromFuid4(const std::array<uint32_t, 4>& fuid4);

 private:
  VST3::Hosting::Module::Ptr module_;
  LoadedPluginMetadata metadata_;
};

} // namespace warehouse::testbench

#endif /* WAREHOUSE_TEST_BENCH_PLUGIN_MODULE_LOADER_H */
