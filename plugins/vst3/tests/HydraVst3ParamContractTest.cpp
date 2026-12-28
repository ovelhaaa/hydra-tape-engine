/**
 * HYDRA VST3 — Canonical Parameter Contract & Mapping Verification Suite
 *
 * Verifies 1:1 alignment between `HydraParameterMapping` and canonical C ABI
 * `hydra_dsp_get_param_specs()` across all 38 DSP parameters + bypass (1000)
 * + tempoSource (1001), normalization/denormalization round-trips, edge/NaN
 * safety, string formatting/parsing, factory presets, and JSON report export.
 */

#include "HydraParameterMapping.h"

#include <cmath>
#include <cstdio>
#include <cstring>
#include <fstream>
#include <iostream>
#include <limits>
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

} // namespace

int main(int argc, char** argv) {
  std::string outJsonPath;
  for (int i = 1; i + 1 < argc; ++i) {
    if (std::strcmp(argv[i], "--out-json") == 0) {
      outJsonPath = argv[i + 1];
    }
  }

  // 1. Verify exact 1:1 match with canonical C ABI v1.7 specs (0..37)
  const uint32_t cCount = hydra_dsp_get_param_count();
  check(cCount == kCanonicalDspParamCount, "C API param count must equal 38");

  const hydra_dsp_param_spec* cSpecs = hydra_dsp_get_param_specs();
  check(cSpecs != nullptr, "C API param specs pointer must be non-null");

  const auto& vstSpecs = getAllParamSpecs();
  check(vstSpecs.size() == kTotalCatalogParamCount, "VST3 catalog must have 40 entries");

  int exposedCount = 0;
  for (uint32_t id = 0; id < kCanonicalDspParamCount; ++id) {
    const auto* s = findParamSpec(id);
    check(s != nullptr, "findParamSpec must find canonical ID " + std::to_string(id));
    if (!s || !cSpecs) continue;

    check(s->id == static_cast<uint32_t>(cSpecs[id].id),
          "ID mismatch at " + std::to_string(id));
    check(std::string(s->jsonKey) == std::string(cSpecs[id].name),
          "Key mismatch at ID " + std::to_string(id) + ": " + s->jsonKey + " vs " + cSpecs[id].name);
    check(std::fabs(s->minValue - static_cast<double>(cSpecs[id].min_value)) < 1e-5,
          "Min mismatch at ID " + std::to_string(id));
    check(std::fabs(s->maxValue - static_cast<double>(cSpecs[id].max_value)) < 1e-5,
          "Max mismatch at ID " + std::to_string(id));
    check(std::fabs(s->cApiDefaultValue - static_cast<double>(cSpecs[id].default_value)) < 1e-5,
          "C API default mismatch at ID " + std::to_string(id));

    if (id == HYDRA_DSP_PARAM_DELAY_ACTIVE) {
      check(std::fabs(s->cApiDefaultValue - 0.0) < 1e-6, "C API delayActive default must remain 0");
      check(std::fabs(s->defaultValue - 1.0) < 1e-6, "VST3 delayActive default must be 1 (engaged)");
    } else {
      check(std::fabs(s->defaultValue - static_cast<double>(cSpecs[id].default_value)) < 1e-5,
            "VST3 default must match C API default for ID " + std::to_string(id));
    }

    if (id == HYDRA_DSP_PARAM_RESET) {
      check(!s->exposeToVstHost, "ID 29 (reset) must NOT be exposed as automatable VST host param");
      check(!s->canAutomate, "ID 29 (reset) must NOT be automatable");
      check(!s->persistInState, "ID 29 (reset) must NOT be persisted in state");
    } else {
      check(s->exposeToVstHost && s->canAutomate && s->persistInState,
            "Persistent DSP param ID " + std::to_string(id) + " must be exposed, automatable, persisted");
    }
  }

  // 2. Verify special VST3 host parameters (1000 bypass, 1001 tempoSource)
  const auto* bypassSpec = findParamSpec(kParamIdBypass);
  check(bypassSpec != nullptr && bypassSpec->isBypass && bypassSpec->canAutomate &&
            bypassSpec->stepCount == 1 && bypassSpec->defaultValue == 0.0,
        "ID 1000 (bypass) must be kIsBypass boolean defaulting to 0");

  const auto* tempoSrcSpec = findParamSpec(kParamIdTempoSource);
  check(tempoSrcSpec != nullptr && tempoSrcSpec->exposeToVstHost && tempoSrcSpec->stepCount == 1 &&
            tempoSrcSpec->minValue == 0.0 && tempoSrcSpec->maxValue == 1.0,
        "ID 1001 (tempoSource) must expose only operational M3.0 modes (0=Host/Manual, 1=Tap)");

  // 3. Round-trip normalization, clamping, NaN/Inf, string format/parse across all 40 specs
  for (const auto& spec : vstSpecs) {
    if (spec.exposeToVstHost) ++exposedCount;

    // Boundary & default round-trips
    const double testPlains[] = {
        spec.minValue,
        spec.defaultValue,
        spec.maxValue,
        0.5 * (spec.minValue + spec.maxValue),
    };
    for (double p : testPlains) {
      const double sanitized = sanitizePlainValue(spec, p);
      const double norm = plainToNormalized(spec, sanitized);
      check(norm >= 0.0 && norm <= 1.0, "Normalized out of [0,1] for " + std::string(spec.jsonKey));
      const double back = normalizedToPlain(spec, norm);
      check(std::fabs(back - sanitized) < 1e-6,
            "Plain->Norm->Plain round-trip mismatch for " + std::string(spec.jsonKey));
    }

    // Exhaustive discrete steps
    if (spec.stepCount > 0) {
      for (int32_t step = 0; step <= spec.stepCount; ++step) {
        const double plain = spec.minValue + static_cast<double>(step);
        const double norm = plainToNormalized(spec, plain);
        const double back = normalizedToPlain(spec, norm);
        check(std::fabs(back - plain) < 1e-6,
              "Discrete step round-trip failed for " + std::string(spec.jsonKey) +
                  " step " + std::to_string(step));

        const std::string formatted = formatPlainValue(spec, plain);
        double parsed = -9999.0;
        check(parsePlainValueFromString(spec, formatted, parsed),
              "Failed to parse formatted discrete value '" + formatted + "' for " + spec.jsonKey);
        check(std::fabs(parsed - plain) < 1e-6,
              "Parsed value mismatch for '" + formatted + "' on " + spec.jsonKey);
      }
    } else {
      // Continuous string format/parse round-trip at default
      const std::string formatted = formatPlainValue(spec, spec.defaultValue);
      double parsed = -9999.0;
      check(parsePlainValueFromString(spec, formatted, parsed),
            "Failed to parse formatted continuous value '" + formatted + "' for " + spec.jsonKey);
      check(std::fabs(parsed - spec.defaultValue) < 0.05,
            "Continuous string round-trip drift for " + std::string(spec.jsonKey));
    }

    // Out-of-range, NaN, +/-Inf safety
    const double nanVal = std::numeric_limits<double>::quiet_NaN();
    const double infVal = std::numeric_limits<double>::infinity();
    check(std::fabs(sanitizePlainValue(spec, nanVal) - spec.defaultValue) < 1e-6,
          "NaN must fall back to default for " + std::string(spec.jsonKey));
    check(std::fabs(sanitizePlainValue(spec, infVal) - spec.defaultValue) < 1e-6,
          "+Inf must fall back to default for " + std::string(spec.jsonKey));
    check(std::fabs(normalizedToPlain(spec, nanVal) - spec.defaultValue) < 1e-6,
          "NaN normalized must fall back to default for " + std::string(spec.jsonKey));
    check(std::fabs(normalizedToPlain(spec, -5.0) - spec.minValue) < 1e-6,
          "Negative normalized must clamp to min for " + std::string(spec.jsonKey));
    check(std::fabs(normalizedToPlain(spec, 9.0) - spec.maxValue) < 1e-6,
          "Oversized normalized must clamp to max for " + std::string(spec.jsonKey));
  }

  check(exposedCount == 39, "Expected exactly 39 host-exposed VST3 parameters (37 DSP + bypass + tempoSource)");

  // Special check: activeHeads bitmask sanitizes 0 -> 1
  const auto* headsSpec = findParamSpec(HYDRA_DSP_PARAM_ACTIVE_HEADS);
  check(headsSpec && sanitizePlainValue(*headsSpec, 0.0) == 1.0,
        "activeHeads bitmask 0 must sanitize to 1 (H1)");

  // M3.3.2: Public VST3 automation titles for dryWet & delayWet must remain preserved
  const auto* dryWetSpec = findParamSpec(HYDRA_DSP_PARAM_DRY_WET);
  const auto* delayWetSpec = findParamSpec(HYDRA_DSP_PARAM_DELAY_WET);
  check(dryWetSpec && std::string(dryWetSpec->displayName) == "Texture Mix" &&
            std::string(dryWetSpec->jsonKey) == "dryWet",
        "ID 14 (dryWet) must preserve public VST3 automation title 'Texture Mix'");
  check(delayWetSpec && std::string(delayWetSpec->displayName) == "Echo Level" &&
            std::string(delayWetSpec->jsonKey) == "delayWet",
        "ID 15 (delayWet) must preserve public VST3 automation title 'Echo Level'");

  // 4. Verify all 7 factory presets
  const auto& presets = getFactoryPresets();
  check(presets.size() == 7, "Must define 7 factory presets");
  for (size_t pi = 0; pi < presets.size(); ++pi) {
    check(presets[pi].name != nullptr && std::strlen(presets[pi].name) > 0,
          "Preset name must be non-empty");
    check(presets[pi].values[HYDRA_DSP_PARAM_RESET] == 0.0,
          "Preset reset value must always be 0");
    check(presets[pi].values[HYDRA_DSP_PARAM_DELAY_ACTIVE] == 1.0,
          "All factory presets must engage echo (delayActive=1)");
    for (uint32_t id = 0; id < kCanonicalDspParamCount; ++id) {
      const auto* s = findParamSpec(id);
      const double v = presets[pi].values[id];
      check(v >= s->minValue && v <= s->maxValue,
            "Preset value out of range at preset " + std::to_string(pi) + " param " + std::to_string(id));
    }
  }

  // 5. Generate & optionally emit machine-readable JSON contract report
  const std::string reportJson = buildParameterMappingReportJson();
  check(reportJson.find("\"exposedVst3ParameterCount\": 39") != std::string::npos,
        "Report JSON must contain exposedVst3ParameterCount=39");
  check(reportJson.find("\"delayActive\"") != std::string::npos &&
            reportJson.find("\"tempoSource\"") != std::string::npos,
        "Report JSON must list delayActive and tempoSource");

  if (!outJsonPath.empty()) {
    std::ofstream ofs(outJsonPath, std::ios::binary);
    check(ofs.good(), "Failed to open --out-json path: " + outJsonPath);
    if (ofs.good()) {
      ofs << reportJson;
    }
  }

  if (g_failures == 0) {
    std::cout << "[PASS] HydraVst3ParamContractTest: all 40 catalog entries (39 exposed VST3 params + momentary reset), 7 presets, and C ABI v1.7 parity verified.\n";
    return 0;
  }
  std::cerr << "[FAIL] HydraVst3ParamContractTest: " << g_failures << " assertion(s) failed.\n";
  return 1;
}
