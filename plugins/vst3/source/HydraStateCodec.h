/**
 * HYDRA Magnetic Tape Echo — Versioned VST3 State Codec (IBStream + Web Preset v2)
 *
 * Pure C++20 serialization codec (zero Steinberg SDK header dependency) used by
 * both HydraProcessor (getState / setState) and HydraController (setComponentState).
 *
 * Binary Envelope Layout (Little-Endian):
 *   Bytes  0..3  : Magic "HYD3"
 *   Bytes  4..7  : uint32_t containerVersion (= 1)
 *   Bytes  8..11 : uint32_t payloadByteLength (<= kMaxStatePayloadBytes)
 *   Bytes 12..15 : uint32_t payloadCrc32 (IEEE 802.3 CRC-32)
 *   Bytes 16..N  : UTF-8 JSON payload aligned with `host/web/presetSerialization.js` v2
 *
 * Safety & Invariants:
 *   - Momentary action ID 29 (`reset`) is NEVER serialized and NEVER restored.
 *   - Delay buffers, raw pointers, and active UI gestures are NEVER serialized.
 *   - Missing fields fall back to canonical VST3 defaults (`delayActive = 1`).
 *   - Unknown fields are ignored gracefully for forward compatibility.
 *   - Truncated, oversized, corrupted, or CRC-mismatched streams fail cleanly
 *     without crashing and leave `outState` at safe canonical defaults.
 */

#ifndef HYDRA_VST3_STATE_CODEC_H
#define HYDRA_VST3_STATE_CODEC_H

#include "HydraParameterMapping.h"

#include <array>
#include <cstddef>
#include <cstdint>
#include <string>
#include <vector>

namespace hydra::vst3 {

inline constexpr uint32_t kStateContainerVersion = 1u;
inline constexpr uint32_t kStatePresetSchemaVersion = 2u;
inline constexpr size_t kStateHeaderBytes = 16u;
inline constexpr size_t kMaxStatePayloadBytes = 256u * 1024u; // 256 KiB hard ceiling

struct HydraPluginState {
  std::array<double, kCanonicalDspParamCount> dspParams{};
  bool bypass = false;
  int32_t tempoSource = 0; // 0 = Host / Manual, 1 = Tap Tempo
  int32_t presetIndex = 0;
  bool presetModified = false;
  std::string presetName = "Init Studio Tape";

  static HydraPluginState makeDefaults();
  bool equals(const HydraPluginState& other, double epsilon = 1e-6) const noexcept;
};

enum class StateDecodeStatus : uint8_t {
  OkBinary = 0,
  OkRawJson = 1,
  ErrorEmpty = 2,
  ErrorTruncated = 3,
  ErrorBadMagic = 4,
  ErrorUnsupportedVersion = 5,
  ErrorOversized = 6,
  ErrorCrcMismatch = 7,
  ErrorInvalidJson = 8,
};

struct StateDecodeResult {
  StateDecodeStatus status = StateDecodeStatus::ErrorEmpty;
  uint32_t containerVersion = 0;
  int32_t presetSchemaVersion = 0;
  size_t appliedParamCount = 0;
  size_t ignoredUnknownKeys = 0;
  std::string message;

  bool ok() const noexcept {
    return status == StateDecodeStatus::OkBinary || status == StateDecodeStatus::OkRawJson;
  }
};

/** Computes standard IEEE 802.3 CRC-32. */
uint32_t computeCrc32(const uint8_t* data, size_t size) noexcept;

/** Serializes state as a v2 Web-compatible UTF-8 JSON document. */
std::string serializeStateJson(const HydraPluginState& state);

/** Serializes state into the versioned CRC-protected HYD3 binary envelope. */
std::vector<uint8_t> serializeStateBinary(const HydraPluginState& state);

/**
 * Deserializes either a HYD3 binary envelope or a raw UTF-8 Web JSON preset
 * (v2 or v1) into `outState`. On failure, `outState` is reset to safe defaults.
 */
bool deserializeState(
    const uint8_t* data,
    size_t size,
    HydraPluginState& outState,
    StateDecodeResult* outResult = nullptr);

/** Convenience overload for raw JSON strings. */
bool deserializeStateJson(
    const std::string& jsonText,
    HydraPluginState& outState,
    StateDecodeResult* outResult = nullptr);

} // namespace hydra::vst3

#endif /* HYDRA_VST3_STATE_CODEC_H */
