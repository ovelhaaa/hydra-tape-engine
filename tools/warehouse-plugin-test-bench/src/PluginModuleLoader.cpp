#include "PluginModuleLoader.h"

#include "pluginterfaces/base/funknown.h"
#include "pluginterfaces/vst/ivstaudioprocessor.h"
#include "pluginterfaces/vst/ivsteditcontroller.h"

#include <chrono>
#include <filesystem>

namespace warehouse::testbench {

PluginModuleLoader::~PluginModuleLoader() {
  unload();
}

VST3::UID PluginModuleLoader::uidFromFuid4(const std::array<uint32_t, 4>& fuid4) {
  Steinberg::FUID fuid(fuid4[0], fuid4[1], fuid4[2], fuid4[3]);
  Steinberg::TUID tuid{};
  fuid.toTUID(tuid);
  return VST3::UID::fromTUID(tuid);
}

bool PluginModuleLoader::load(const std::string& bundlePath, std::string& outError) {
  unload();
  outError.clear();

  if (bundlePath.empty()) {
    outError = "Plugin bundle path is empty";
    return false;
  }

  std::error_code ec;
  if (!std::filesystem::exists(bundlePath, ec)) {
    outError = "Plugin bundle path does not exist: " + bundlePath;
    return false;
  }

  std::string loadErr;
  module_ = VST3::Hosting::Module::create(bundlePath, loadErr);
  if (!module_) {
    outError = "VST3::Hosting::Module::create failed: " + loadErr;
    return false;
  }

  const auto& factory = module_->getFactory();
  const auto info = factory.info();

  metadata_ = LoadedPluginMetadata{};
  metadata_.bundlePath = bundlePath;
  metadata_.factoryVendor = info.vendor();
  metadata_.factoryUrl = info.url();
  metadata_.factoryEmail = info.email();

  const auto classes = factory.classInfos();
  metadata_.totalClasses = classes.size();

  for (const auto& ci : classes) {
    if (ci.category() == kVstAudioEffectClass && !metadata_.processorUid.has_value()) {
      metadata_.processorUid = ci.ID();
      metadata_.processorUidString = ci.ID().toString();
      metadata_.audioEffectName = ci.name();
      metadata_.audioEffectVersion = ci.version();
      metadata_.audioEffectSubCategories = ci.subCategoriesString();
    } else if (ci.category() == kVstComponentControllerClass &&
               !metadata_.controllerUid.has_value()) {
      metadata_.controllerUid = ci.ID();
      metadata_.controllerUidString = ci.ID().toString();
    }
  }

  if (!metadata_.processorUid.has_value()) {
    outError = "Loaded VST3 bundle exposes no kVstAudioEffectClass";
    unload();
    return false;
  }

  return true;
}

void PluginModuleLoader::unload() {
  module_.reset();
  metadata_ = LoadedPluginMetadata{};
}

TestResult PluginModuleLoader::verifyBinaryIdentity(const PluginProfile& profile) const {
  const auto t0 = std::chrono::steady_clock::now();
  TestResult r;
  r.id = "binary.identity";
  r.category = "Binary & Factory";
  r.title = "VST3 Binary Load, Factory Metadata & FUID Verification";

  if (!isLoaded()) {
    r.status = TestStatus::Fail;
    r.summary = "Module is not loaded";
    return r;
  }

  std::vector<std::string> failures;

  r.details.push_back("Bundle: " + metadata_.bundlePath);
  r.details.push_back("Vendor: " + metadata_.factoryVendor);
  r.details.push_back("Audio Effect: " + metadata_.audioEffectName + " v" + metadata_.audioEffectVersion);
  r.details.push_back("SubCategories: " + metadata_.audioEffectSubCategories);
  r.details.push_back("Processor UID: " + metadata_.processorUidString);
  r.details.push_back("Controller UID: " + metadata_.controllerUidString);

  if (metadata_.factoryVendor != profile.expectedManufacturer()) {
    failures.push_back("Vendor mismatch: got '" + metadata_.factoryVendor + "', expected '" +
                       profile.expectedManufacturer() + "'");
  }

  if (metadata_.audioEffectName != profile.expectedProductName() &&
      metadata_.audioEffectName != profile.expectedProductFullName()) {
    failures.push_back("Product name mismatch: got '" + metadata_.audioEffectName + "'");
  }

  if (!profile.expectedCategory().empty() &&
      metadata_.audioEffectSubCategories.find(profile.expectedCategory()) == std::string::npos) {
    failures.push_back("Category mismatch: got '" + metadata_.audioEffectSubCategories +
                       "', expected '" + profile.expectedCategory() + "'");
  }

  if (!profile.expectedVersion().empty() &&
      metadata_.audioEffectVersion != profile.expectedVersion()) {
    failures.push_back("Version mismatch: got '" + metadata_.audioEffectVersion +
                       "', expected '" + profile.expectedVersion() + "'");
  }

  const auto expectedProcUid = uidFromFuid4(profile.expectedProcessorFuid());
  if (!metadata_.processorUid.has_value() || *metadata_.processorUid != expectedProcUid) {
    failures.push_back("Processor FUID mismatch: got " + metadata_.processorUidString +
                       ", expected " + expectedProcUid.toString());
  }

  const auto expectedCtrlUid = uidFromFuid4(profile.expectedControllerFuid());
  if (!metadata_.controllerUid.has_value() || *metadata_.controllerUid != expectedCtrlUid) {
    failures.push_back("Controller FUID mismatch: got " + metadata_.controllerUidString +
                       ", expected " + expectedCtrlUid.toString());
  }

  r.metrics["factory_classes"] = static_cast<double>(metadata_.totalClasses);
  const auto t1 = std::chrono::steady_clock::now();
  r.durationMs = std::chrono::duration<double, std::milli>(t1 - t0).count();

  if (failures.empty()) {
    r.status = TestStatus::Pass;
    r.summary = "Dynamically loaded " + metadata_.audioEffectName + " (" + metadata_.factoryVendor +
                ") with matching FUIDs, category, and version";
  } else {
    r.status = TestStatus::Fail;
    r.summary = std::to_string(failures.size()) + " binary identity mismatch(es)";
    for (const auto& f : failures) r.details.push_back("ERROR: " + f);
  }
  return r;
}

} // namespace warehouse::testbench
