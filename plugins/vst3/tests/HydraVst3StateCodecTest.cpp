/**
 * HYDRA VST3 — State Serialization & Preset Codec Verification Suite
 *
 * Verifies:
 *   1. HYD3 binary envelope save/restore round-trip across defaults, custom
 *      parameters, bypass, tempoSource, and all 7 factory presets.
 *   2. Web preset v2 JSON interoperability & legacy v1 head1/head2/head3 migration.
 *   3. Momentary reset (ID 29) is NEVER serialized and NEVER restored.
 *   4. Unknown future fields are ignored without failing deserialization.
 *   5. Empty, truncated, bad-magic, unsupported-version, oversized, CRC-corrupted,
 *      and malformed JSON streams fail cleanly and leave safe canonical defaults.
 *   6. Two independent HydraDspAdapter instances restored from identical state
 *      chunks produce bit-exact identical stereo audio output.
 */

#include "HydraDspAdapter.h"
#include "HydraStateCodec.h"

#include <cmath>
#include <cstdint>
#include <iostream>
#include <string>
#include <vector>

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

int main() {
  // 1. Default state binary round-trip
  {
    const HydraPluginState def = HydraPluginState::makeDefaults();
    check(def.dspParams[HYDRA_DSP_PARAM_DELAY_ACTIVE] == 1.0,
          "Default VST3 state must have delayActive == 1.0");
    check(def.dspParams[HYDRA_DSP_PARAM_RESET] == 0.0,
          "Default VST3 state must have reset == 0.0");

    const std::vector<uint8_t> bin = serializeStateBinary(def);
    check(bin.size() > kStateHeaderBytes, "Serialized binary must exceed 16-byte header");

    HydraPluginState restored{};
    StateDecodeResult res{};
    check(deserializeState(bin.data(), bin.size(), restored, &res),
          "Default binary state must deserialize cleanly");
    check(res.status == StateDecodeStatus::OkBinary, "Status must be OkBinary");
    check(def.equals(restored), "Default binary round-trip must be exact");
  }

  // 2. Custom complex non-default state round-trip
  {
    HydraPluginState custom = HydraPluginState::makeDefaults();
    custom.dspParams[HYDRA_DSP_PARAM_DELAY_MS] = 742.5;
    custom.dspParams[HYDRA_DSP_PARAM_FEEDBACK] = 77.0;
    custom.dspParams[HYDRA_DSP_PARAM_ACTIVE_HEADS] = 7.0;
    custom.dspParams[HYDRA_DSP_PARAM_PING_PONG] = 1.0;
    custom.dspParams[HYDRA_DSP_PARAM_REVERSE] = 1.0;
    custom.dspParams[HYDRA_DSP_PARAM_REVERSE_MODE] = 1.0;
    custom.dspParams[HYDRA_DSP_PARAM_REVERSE_DIVISION] = 6.0;
    custom.dspParams[HYDRA_DSP_PARAM_WARP_ACTIVE] = 1.0;
    custom.dspParams[HYDRA_DSP_PARAM_WARP_SPEED] = 1.75;
    custom.dspParams[HYDRA_DSP_PARAM_WARP_MODE] = 3.0;
    custom.dspParams[HYDRA_DSP_PARAM_SPRING] = 1.0;
    custom.dspParams[HYDRA_DSP_PARAM_SPRING_DECAY] = 88.0;
    custom.dspParams[HYDRA_DSP_PARAM_RESET] = 1.0; // Attempt to sneak reset=1 into serializer
    custom.bypass = true;
    custom.tempoSource = 1;
    custom.presetIndex = 4;
    custom.presetModified = true;
    custom.presetName = "Custom Dub Session";

    const std::string json = serializeStateJson(custom);
    check(json.find("\"reset\"") == std::string::npos,
          "Serialized JSON must NEVER contain momentary 'reset' key");

    const std::vector<uint8_t> bin = serializeStateBinary(custom);
    HydraPluginState restored{};
    StateDecodeResult res{};
    check(deserializeState(bin.data(), bin.size(), restored, &res),
          "Custom binary state must deserialize cleanly");
    check(restored.dspParams[HYDRA_DSP_PARAM_RESET] == 0.0,
          "Restored reset must always remain 0.0");
    custom.dspParams[HYDRA_DSP_PARAM_RESET] = 0.0;
    check(custom.equals(restored, 1e-4), "Custom binary round-trip must preserve every field");
  }

  // 3. All 7 factory presets round-trip cleanly
  {
    const auto& presets = getFactoryPresets();
    for (size_t i = 0; i < presets.size(); ++i) {
      HydraPluginState st = HydraPluginState::makeDefaults();
      st.dspParams = presets[i].values;
      st.presetIndex = static_cast<int32_t>(i);
      st.presetName = presets[i].name;
      st.presetModified = false;

      const auto bin = serializeStateBinary(st);
      HydraPluginState restored{};
      check(deserializeState(bin.data(), bin.size(), restored),
            "Factory preset binary round-trip failed for index " + std::to_string(i));
      check(st.equals(restored, 1e-4),
            "Factory preset values drifted after round-trip for index " + std::to_string(i));
    }
  }

  // 4. Web preset v2 JSON import + unknown fields + injected reset ignored
  {
    const std::string webV2 = R"({
      "version": 2,
      "name": "Web Exported Tape",
      "engineParams": {
        "delayActive": 1,
        "delayTimeMs": 625,
        "feedback": 55,
        "activeHeads": 5,
        "reset": 1,
        "futureExperimentalParam": 999
      },
      "unknownTopLevel": { "foo": [1, 2, 3] }
    })";
    HydraPluginState restored{};
    StateDecodeResult res{};
    check(deserializeStateJson(webV2, restored, &res), "Web v2 JSON must import cleanly");
    check(res.status == StateDecodeStatus::OkRawJson, "Status must be OkRawJson");
    check(res.ignoredUnknownKeys >= 1, "Unknown parameter keys must be counted and ignored safely");
    check(std::fabs(restored.dspParams[HYDRA_DSP_PARAM_DELAY_MS] - 625.0) < 1e-6,
          "Web v2 delayTimeMs must load");
    check(std::fabs(restored.dspParams[HYDRA_DSP_PARAM_ACTIVE_HEADS] - 5.0) < 1e-6,
          "Web v2 activeHeads must load");
    check(restored.dspParams[HYDRA_DSP_PARAM_RESET] == 0.0,
          "Injected reset=1 in JSON must NEVER be restored");
    check(restored.presetName == "Web Exported Tape", "Preset name must load");
  }

  // 5. Legacy Web v1 head1/head2/head3 migration
  {
    const std::string webV1 = R"({
      "version": 1,
      "params": {
        "head1": true,
        "head2": false,
        "head3": true,
        "delayTimeMs": 280
      }
    })";
    HydraPluginState restored{};
    StateDecodeResult res{};
    check(deserializeStateJson(webV1, restored, &res), "Legacy v1 JSON must migrate cleanly");
    check(std::fabs(restored.dspParams[HYDRA_DSP_PARAM_ACTIVE_HEADS] - 5.0) < 1e-6,
          "Legacy head1+head3 must migrate to activeHeads bitmask 5");
    check(std::fabs(restored.dspParams[HYDRA_DSP_PARAM_DELAY_MS] - 280.0) < 1e-6,
          "Legacy delayTimeMs must migrate");
  }

  // 6. Corrupted, truncated, oversized, bad-magic, bad-version, CRC-flipped streams
  {
    const HydraPluginState def = HydraPluginState::makeDefaults();
    const auto validBin = serializeStateBinary(def);

    HydraPluginState out{};
    StateDecodeResult res{};

    // Empty
    check(!deserializeState(nullptr, 0, out, &res) && res.status == StateDecodeStatus::ErrorEmpty,
          "Empty stream must fail with ErrorEmpty");
    check(out.equals(def), "Failed empty decode must leave safe defaults");

    // Truncated header
    check(!deserializeState(validBin.data(), 8, out, &res) &&
              res.status == StateDecodeStatus::ErrorTruncated,
          "Truncated header must fail with ErrorTruncated");

    // Truncated payload
    check(!deserializeState(validBin.data(), validBin.size() - 5, out, &res) &&
              res.status == StateDecodeStatus::ErrorTruncated,
          "Truncated payload must fail with ErrorTruncated");

    // Single-bit CRC corruption
    auto corrupted = validBin;
    corrupted.back() ^= 0x01u;
    check(!deserializeState(corrupted.data(), corrupted.size(), out, &res) &&
              res.status == StateDecodeStatus::ErrorCrcMismatch,
          "Single-bit payload flip must fail with ErrorCrcMismatch");
    check(out.equals(def), "CRC mismatch must leave safe defaults");

    // Unsupported future container version
    auto badVer = validBin;
    badVer[4] = 99u;
    check(!deserializeState(badVer.data(), badVer.size(), out, &res) &&
              res.status == StateDecodeStatus::ErrorUnsupportedVersion,
          "Future container version must fail with ErrorUnsupportedVersion");

    // Oversized length field
    auto hugeLen = validBin;
    hugeLen[8] = 0xFFu;
    hugeLen[9] = 0xFFu;
    hugeLen[10] = 0xFFu;
    hugeLen[11] = 0x01u;
    check(!deserializeState(hugeLen.data(), hugeLen.size(), out, &res) &&
              res.status == StateDecodeStatus::ErrorOversized,
          "Oversized payload length must fail with ErrorOversized");

    // Garbage bytes
    const uint8_t garbage[] = {0xDE, 0xAD, 0xBE, 0xEF, 0x00, 0x11};
    check(!deserializeState(garbage, sizeof(garbage), out, &res) &&
              res.status == StateDecodeStatus::ErrorBadMagic,
          "Garbage bytes must fail with ErrorBadMagic");

    // Malformed JSON
    check(!deserializeStateJson("{ \"engineParams\": [ broken", out, &res) &&
              res.status == StateDecodeStatus::ErrorInvalidJson,
          "Malformed JSON must fail with ErrorInvalidJson");
  }

  // 7. Two independent DSP adapter instances restored from same state produce identical audio
  {
    HydraPluginState st = HydraPluginState::makeDefaults();
    st.dspParams = getFactoryPresets()[1].values; // Dub Tri-Head Echo
    const auto bin = serializeStateBinary(st);

    HydraPluginState sA{}, sB{};
    check(deserializeState(bin.data(), bin.size(), sA), "Decode A must succeed");
    check(deserializeState(bin.data(), bin.size(), sB), "Decode B must succeed");

    HydraDspAdapter dspA, dspB;
    check(dspA.prepare(48000.0, 256), "Prepare A must succeed");
    check(dspB.prepare(48000.0, 256), "Prepare B must succeed");
    dspA.applyPluginState(sA);
    dspB.applyPluginState(sB);

    constexpr uint32_t kN = 2048;
    std::vector<float> inL(kN, 0.0f), inR(kN, 0.0f);
    inL[0] = 0.8f;
    inR[0] = -0.5f;
    std::vector<float> outAL(kN), outAR(kN), outBL(kN), outBR(kN);
    dspA.processBlock(inL.data(), inR.data(), outAL.data(), outAR.data(), kN);
    dspB.processBlock(inL.data(), inR.data(), outBL.data(), outBR.data(), kN);

    double maxDiff = 0.0;
    for (uint32_t i = 0; i < kN; ++i) {
      maxDiff = std::max(maxDiff, std::fabs(static_cast<double>(outAL[i] - outBL[i])));
      maxDiff = std::max(maxDiff, std::fabs(static_cast<double>(outAR[i] - outBR[i])));
    }
    check(maxDiff == 0.0, "Identical restored state chunks must render bit-identical audio");
  }

  // 8. M3.1 A/B project state persistence, M3.0 backward compatibility & sound-only preset isolation
  {
    HydraPluginState abState = HydraPluginState::makeDefaults();
    abState.hasAbState = true;
    abState.abState.activeSlot = 1;
    abState.abState.slotAParams[HYDRA_DSP_PARAM_DELAY_MS] = 315.0;
    abState.abState.slotAParams[HYDRA_DSP_PARAM_FEEDBACK] = 38.0;
    abState.abState.slotAPresetIndex = 0;
    abState.abState.slotAIsUser = false;
    abState.abState.slotAModified = true;
    abState.abState.slotAPresetName = "Init Studio Tape";

    abState.abState.slotBParams[HYDRA_DSP_PARAM_DELAY_MS] = 890.0;
    abState.abState.slotBParams[HYDRA_DSP_PARAM_FEEDBACK] = 82.0;
    abState.abState.slotBPresetIndex = 2;
    abState.abState.slotBIsUser = true;
    abState.abState.slotBModified = false;
    abState.abState.slotBPresetName = "User Ambient B";

    abState.dspParams = abState.abState.slotBParams;
    abState.presetIndex = 2;
    abState.presetIsUser = true;
    abState.presetModified = false;
    abState.presetName = "User Ambient B";

    const auto bin = serializeStateBinary(abState);
    HydraPluginState restored{};
    check(deserializeState(bin.data(), bin.size(), restored), "A/B state binary must decode cleanly");
    check(restored.hasAbState, "Restored M3.1 state must preserve hasAbState == true");
    check(restored.abState.activeSlot == 1, "Restored activeSlot must be 1 (Slot B)");
    check(std::fabs(restored.abState.slotAParams[HYDRA_DSP_PARAM_DELAY_MS] - 315.0) < 1e-4,
          "Slot A delayTimeMs must survive project save/restore");
    check(std::fabs(restored.abState.slotBParams[HYDRA_DSP_PARAM_DELAY_MS] - 890.0) < 1e-4,
          "Slot B delayTimeMs must survive project save/restore");
    check(restored.abState.slotBIsUser && restored.abState.slotBPresetName == "User Ambient B",
          "Slot B user preset metadata must survive project save/restore");
    check(abState.equals(restored, 1e-4), "Full M3.1 A/B HydraPluginState round-trip must be exact");

    // M3.0 legacy state chunk without "ab" block decodes cleanly with hasAbState == false
    const std::string m30Chunk = R"({
      "version": 2,
      "name": "Dub Tri-Head Echo",
      "engineParams": { "delayActive": 1, "delayTimeMs": 460, "feedback": 62 },
      "vst3": { "bypass": false, "tempoSource": 0, "presetIndex": 1, "presetModified": false }
    })";
    HydraPluginState m30Restored{};
    check(deserializeStateJson(m30Chunk, m30Restored), "M3.0 project state without 'ab' must restore cleanly");
    check(!m30Restored.hasAbState, "M3.0 project state must decode with hasAbState == false");
    check(std::fabs(m30Restored.dspParams[HYDRA_DSP_PARAM_DELAY_MS] - 460.0) < 1e-4,
          "M3.0 project delayTimeMs must restore accurately");

    // Portable sound preset serializer MUST NOT emit ab, vst3, or reset
    HydraSoundPreset sp = HydraSoundPreset::makeDefaults();
    sp.name = "Portable Sound";
    sp.category = "Tape";
    sp.dspParams[HYDRA_DSP_PARAM_DELAY_MS] = 520.0;
    const std::string spJson = serializeSoundPresetJson(sp);
    check(spJson.find("\"ab\"") == std::string::npos, "Sound preset JSON must exclude 'ab'");
    check(spJson.find("\"vst3\"") == std::string::npos, "Sound preset JSON must exclude 'vst3'");
    check(spJson.find("\"reset\"") == std::string::npos, "Sound preset JSON must exclude 'reset'");

    HydraSoundPreset spOut{};
    check(deserializeSoundPresetJson(spJson, spOut), "Portable sound preset must round-trip cleanly");
    check(sp.equals(spOut, 1e-4), "Portable sound preset values and metadata must round-trip identically");
  }

  if (g_failures == 0) {
    std::cout << "[PASS] HydraVst3StateCodecTest: HYD3 envelope, A/B persistence, M3.0 compatibility, Web v1/v2 import, corruption guards, and bit-exact DSP restore verified.\n";
    return 0;
  }
  std::cerr << "[FAIL] HydraVst3StateCodecTest: " << g_failures << " assertion(s) failed.\n";
  return 1;
}
