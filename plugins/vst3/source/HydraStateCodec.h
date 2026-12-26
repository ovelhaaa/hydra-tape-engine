/**
 * HYDRA Magnetic Tape Echo — Versioned VST3 State Codec (IBStream + Web Preset v2)
 *
 * Pure C++20 serialization codec (zero Steinberg SDK header dependency) used by
 * both HydraProcessor (getState / setState), HydraController (setComponentState),
 * and HydraUserPresetStore (portable JSON preset import/export).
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
 *   - Portable sound presets NEVER contain project-only `ab` or `vst3` blocks.
 *   - Missing fields fall back to canonical VST3 defaults (`delayActive = 1`).
 *   - Unknown fields are ignored gracefully for forward compatibility.
 *   - M3.0 project states without `"ab"` restore cleanly with `hasAbState = false`.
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
inline constexpr int32_t kMaxUserPresetCount = 64;

/** Optional project-session A/B comparison slots (persisted in DAW state, never in sound presets). */
struct HydraAbSlotState {
  int32_t activeSlot = 0; // 0 = A, 1 = B
  std::array<double, kCanonicalDspParamCount> slotAParams{};
  std::array<double, kCanonicalDspParamCount> slotBParams{};
  int32_t slotAPresetIndex = 0;
  bool slotAIsUser = false;
  bool slotAModified = false;
  std::string slotAPresetName = "Init Studio Tape";
  int32_t slotBPresetIndex = 0;
  bool slotBIsUser = false;
  bool slotBModified = false;
  std::string slotBPresetName = "Init Studio Tape";

  static HydraAbSlotState makeDefaults();
  bool equals(const HydraAbSlotState& other, double epsilon = 1e-6) const noexcept;
};

/** Portable sound-only preset compatible with Web JSON v2 and v1 legacy files. */
struct HydraSoundPreset {
  std::string name = "Init Studio Tape";
  std::string category = "User";
  std::string author;
  std::string description;
  std::array<double, kCanonicalDspParamCount> dspParams{};

  static HydraSoundPreset makeDefaults();
  bool equals(const HydraSoundPreset& other, double epsilon = 1e-6) const noexcept;
};

struct HydraPluginState {
  std::array<double, kCanonicalDspParamCount> dspParams{};
  bool bypass = false;
  int32_t tempoSource = 0; // 0 = Host / Manual, 1 = Tap Tempo
  int32_t presetIndex = 0;
  bool presetIsUser = false;
  bool presetModified = false;
  std::string presetName = "Init Studio Tape";

  // Optional M3.1 A/B comparison slots (backward compatible with M3.0 chunks)
  bool hasAbState = false;
  HydraAbSlotState abState = HydraAbSlotState::makeDefaults();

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

/** Serializes full DAW project state as a v2 UTF-8 JSON document (includes `vst3` and optional `ab`). */
std::string serializeStateJson(const HydraPluginState& state);

/** Serializes full DAW project state into the versioned CRC-protected HYD3 binary envelope. */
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

/**
 * Serializes a portable sound-only preset in Web-interoperable v2 JSON format.
 * Explicitly excludes `vst3`, `ab`, and momentary `reset` (ID 29).
 */
std::string serializeSoundPresetJson(const HydraSoundPreset& preset);

/**
 * Strictly validates and deserializes a portable Web/VST3 JSON sound preset (v2 or v1).
 * Rejects malformed JSON, unsupported schema versions (< 1 or > 2), oversized files,
 * and JSON objects that contain zero recognized HYDRA parameters.
 * Ignores/strips project-only `ab`, `vst3`, and momentary `reset` fields.
 */
bool deserializeSoundPresetJson(
    const std::string& jsonText,
    HydraSoundPreset& outPreset,
    StateDecodeResult* outResult = nullptr);

} // namespace hydra::vst3

#endif /* HYDRA_VST3_STATE_CODEC_H */
