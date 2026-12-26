/**
 * HYDRA VST3 — Centralized Product Metadata, Version & Identity Consistency Test
 *
 * Verifies that compiled C++ plugin metadata, immutable VST3 FUIDs, state/preset
 * format versions, parameter report metadata, and plugins/vst3/product.json stay
 * 100% synchronized with zero drift.
 */

#include "HydraParameterMapping.h"
#include "HydraPluginIds.h"
#include "HydraStateCodec.h"

#include <cstdio>
#include <fstream>
#include <iostream>
#include <sstream>
#include <string>

using namespace hydra::vst3;

namespace {

int g_failures = 0;

void check(bool cond, const std::string& msg) {
  if (!cond) {
    std::cerr << "[FAIL] " << msg << "\n";
    ++g_failures;
  }
}

bool containsJsonPair(const std::string& json, const std::string& key, const std::string& val) {
  const std::string needle1 = "\"" + key + "\": \"" + val + "\"";
  const std::string needle2 = "\"" + key + "\":\"" + val + "\"";
  return json.find(needle1) != std::string::npos || json.find(needle2) != std::string::npos;
}

bool containsJsonInt(const std::string& json, const std::string& key, int val) {
  const std::string needle1 = "\"" + key + "\": " + std::to_string(val);
  const std::string needle2 = "\"" + key + "\":" + std::to_string(val);
  return json.find(needle1) != std::string::npos || json.find(needle2) != std::string::npos;
}

} // namespace

int main() {
  // 1. Immutable VST3 Class FUIDs (must NEVER change across releases)
  check(kHydraProcessorUID_0 == 0x5748504Cu &&
            kHydraProcessorUID_1 == 0x48594452u &&
            kHydraProcessorUID_2 == 0x4150524Fu &&
            kHydraProcessorUID_3 == 0x43303330u,
        "Processor FUID drifted from frozen HYDRA identity");
  check(kHydraControllerUID_0 == 0x5748504Cu &&
            kHydraControllerUID_1 == 0x48594452u &&
            kHydraControllerUID_2 == 0x41435452u &&
            kHydraControllerUID_3 == 0x4C303330u,
        "Controller FUID drifted from frozen HYDRA identity");

  // 2. Immutable commercial identity and state/preset format versions
  check(std::string(kVendorName) == "Warehouse Plugins", "Vendor string mismatch");
  check(std::string(kProductName) == "HYDRA", "Product name mismatch");
  check(std::string(kProductSubtitle) == "Magnetic Tape Echo", "Subtitle mismatch");
  check(std::string(kProductFullName) == "HYDRA Magnetic Tape Echo", "Full product name mismatch");
  check(std::string(kProductSubCategories) == "Fx|Delay", "VST3 SubCategories mismatch");
  check(kStateContainerVersion == HYDRA_META_STATE_FORMAT_VERSION,
        "HYD3 state container version mismatch with product.json");
  check(kStatePresetSchemaVersion == HYDRA_META_PRESET_FORMAT_VERSION,
        "Preset schema version mismatch with product.json");

  // 3. SemVer prefix consistency
  const std::string numericPrefix = std::to_string(kVersionMajor) + "." +
                                    std::to_string(kVersionMinor) + "." +
                                    std::to_string(kVersionPatch);
  const std::string versionStr(kProductVersion);
  check(versionStr.rfind(numericPrefix, 0) == 0,
        "productVersion '" + versionStr + "' does not start with numeric prefix '" + numericPrefix + "'");
  check(kVersionBuild >= 0, "buildNumber must be non-negative");

  // 4. Parameter mapping report JSON must emit exact centralized metadata
  const std::string paramReport = buildParameterMappingReportJson();
  check(containsJsonPair(paramReport, "product", kProductName),
        "Parameter mapping report product mismatch");
  check(containsJsonPair(paramReport, "manufacturer", kVendorName),
        "Parameter mapping report manufacturer mismatch");
  check(containsJsonPair(paramReport, "pluginVersion", kProductVersion),
        "Parameter mapping report pluginVersion mismatch");

  // 5. Cross-check compiled constants against on-disk plugins/vst3/product.json
#ifdef HYDRA_PRODUCT_JSON_PATH
  std::ifstream in(HYDRA_PRODUCT_JSON_PATH);
  check(in.is_open(), std::string("Unable to open product.json at ") + HYDRA_PRODUCT_JSON_PATH);
  if (in.is_open()) {
    std::ostringstream ss;
    ss << in.rdbuf();
    const std::string json = ss.str();
    check(containsJsonPair(json, "productName", kProductName), "product.json productName mismatch");
    check(containsJsonPair(json, "vendor", kVendorName), "product.json vendor mismatch");
    check(containsJsonPair(json, "productVersion", kProductVersion), "product.json productVersion mismatch");
    check(containsJsonPair(json, "releaseChannel", kReleaseChannel), "product.json releaseChannel mismatch");
    check(containsJsonInt(json, "versionMajor", kVersionMajor), "product.json versionMajor mismatch");
    check(containsJsonInt(json, "versionMinor", kVersionMinor), "product.json versionMinor mismatch");
    check(containsJsonInt(json, "versionPatch", kVersionPatch), "product.json versionPatch mismatch");
    check(containsJsonInt(json, "buildNumber", kVersionBuild), "product.json buildNumber mismatch");
    check(containsJsonInt(json, "stateFormatVersion", static_cast<int>(kStateContainerVersion)),
          "product.json stateFormatVersion mismatch");
    check(containsJsonInt(json, "presetFormatVersion", static_cast<int>(kStatePresetSchemaVersion)),
          "product.json presetFormatVersion mismatch");
  }
#endif

  if (g_failures > 0) {
    std::cerr << "HydraVst3MetadataTest FAILED (" << g_failures << " failure(s)).\n";
    return 1;
  }
  std::cout << "HydraVst3MetadataTest PASSED (" << kVendorName << " " << kProductName
            << " v" << kProductVersion << " [" << kReleaseChannel << "]).\n";
  return 0;
}
