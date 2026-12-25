/**
 * HYDRA Magnetic Tape Echo — Canonical VST3 Parameter Mapping Contract
 *
 * Pure C++20 parameter contract (zero Steinberg SDK header dependency) aligned
 * 1:1 with:
 *   - include/hydra_dsp.h (frozen C ABI v1.7, IDs 0..37)
 *   - ui/hydra/model/HydraParamCatalog.ts
 *   - ui/hydra/model/HydraFactoryPresets.ts
 *   - host/web/presetSerialization.js (v2 schema)
 *   - docs/warehouse-ui/VST3_PARAMETER_MAPPING_PROPOSAL.md
 *
 * Key M3.0 contract decisions:
 *   1. All 38 canonical DSP parameter IDs (0..37) retain their exact numeric IDs.
 *   2. ID 11 (`delayActive`) uses plugin default `1.0` (Echo Engaged) at the VST3
 *      layer to match the Web/Native UI, while keeping the C ABI default (`0.0`)
 *      untouched.
 *   3. ID 29 (`reset`) is a momentary destructive buffer-clear action: NOT exposed
 *      as an automatable host parameter and NEVER serialized in state chunks.
 *      Triggered explicitly from the UI via VST3 IMessage (`HydraResetBuffer`).
 *   4. ID 1000 (`bypass`) is the official VST3 `kIsBypass` parameter (clickless
 *      10 ms crossfade, distinct from `delayActive`).
 *   5. ID 1001 (`tempoSource`) exposes only actually functional M3.0 modes:
 *      0 = Host/Manual, 1 = Tap Tempo. MIDI Clock is NOT falsely advertised as
 *      operational in M3.0.
 */

#ifndef HYDRA_VST3_PARAMETER_MAPPING_H
#define HYDRA_VST3_PARAMETER_MAPPING_H

#include "hydra_dsp.h"

#include <array>
#include <cstddef>
#include <cstdint>
#include <string>

namespace hydra::vst3 {

inline constexpr uint32_t kParamIdBypass = 1000u;
inline constexpr uint32_t kParamIdTempoSource = 1001u;
inline constexpr uint32_t kCanonicalDspParamCount = HYDRA_DSP_PARAM_COUNT; // 38 (0..37)
inline constexpr size_t kTotalCatalogParamCount = 40u;                     // 38 + bypass + tempoSource
inline constexpr size_t kFactoryPresetCount = 7u;

enum class ParamKind : uint8_t {
  Continuous = 0,
  Boolean = 1,
  Enum = 2,
  Bitmask = 3,
  MomentaryAction = 4,
};

struct HydraParamSpec {
  uint32_t id;
  const char* jsonKey;       // Canonical camelCase key matching presetSerialization.js v2
  const char* displayName;   // Full host parameter title
  const char* shortTitle;    // Short host label (<= 8 chars for DAW strips/controllers)
  const char* units;         // Unit suffix ("ms", "%", "Hz", "BPM", "dB", "x", "")
  const char* group;         // Functional UI tab/section name
  ParamKind kind;
  double minValue;
  double maxValue;
  double defaultValue;       // VST3 plugin default (delayActive = 1.0)
  double cApiDefaultValue;   // Frozen C ABI default (delayActive = 0.0)
  int32_t stepCount;         // 0 for continuous; N for discrete (N+1 states)
  int32_t decimals;          // Display decimal places for continuous params
  bool exposeToVstHost;      // False only for momentary ID 29 (reset)
  bool canAutomate;          // True for all exposed params
  bool isBypass;             // True only for ID 1000
  bool isList;               // True for discrete enums / bitmask / tempoSource
  bool persistInState;       // False only for momentary ID 29 (reset)
};

struct HydraFactoryPresetSpec {
  const char* name;
  std::array<double, kCanonicalDspParamCount> values;
};

/** Returns the complete ordered 40-entry parameter specification table. */
const std::array<HydraParamSpec, kTotalCatalogParamCount>& getAllParamSpecs() noexcept;

/** Lookup by parameter ID (0..37, 1000, 1001). Returns nullptr if unknown. */
const HydraParamSpec* findParamSpec(uint32_t paramId) noexcept;

/** Lookup by canonical JSON key (e.g. "delayTimeMs", "bypass"). Returns nullptr if unknown. */
const HydraParamSpec* findParamSpecByKey(const std::string& key) noexcept;

/** Sanitizes and clamps a plain value into the parameter's valid domain (handles NaN/Inf/bitmask). */
double sanitizePlainValue(const HydraParamSpec& spec, double plainValue) noexcept;

/** Converts a plain parameter value to VST3 normalized [0.0, 1.0]. */
double plainToNormalized(const HydraParamSpec& spec, double plainValue) noexcept;

/** Converts a VST3 normalized [0.0, 1.0] value to sanitized plain value. */
double normalizedToPlain(const HydraParamSpec& spec, double normalizedValue) noexcept;

/** Convenience ID-based helpers (safe on unknown IDs: return 0.0). */
double plainToNormalizedById(uint32_t paramId, double plainValue) noexcept;
double normalizedToPlainById(uint32_t paramId, double normalizedValue) noexcept;

/** Formats a plain value as a human-readable string for DAW display. */
std::string formatPlainValue(const HydraParamSpec& spec, double plainValue);

/** Parses a human-readable string into a sanitized plain value. Returns true on success. */
bool parsePlainValueFromString(const HydraParamSpec& spec, const std::string& text, double& outPlain);

/** Returns the 7 curated factory presets mirrored 1:1 from HydraFactoryPresets.ts. */
const std::array<HydraFactoryPresetSpec, kFactoryPresetCount>& getFactoryPresets() noexcept;

/** Generates a deterministic machine-readable JSON audit report of the VST3 parameter contract. */
std::string buildParameterMappingReportJson();

} // namespace hydra::vst3

#endif /* HYDRA_VST3_PARAMETER_MAPPING_H */
