/**
 * HYDRA Magnetic Tape Echo — Canonical VST3 Parameter Mapping Implementation
 *
 * Verified 1:1 against:
 *   - include/hydra_dsp.h (enum hydra_dsp_param_id, 0..37)
 *   - dsp/core/hydra_dsp_c_api.cpp (kParamSpecs)
 *   - ui/hydra/model/HydraParamCatalog.ts
 *   - ui/hydra/model/HydraFactoryPresets.ts
 *   - host/web/presetSerialization.js
 */

#include "HydraParameterMapping.h"
#include "HydraPluginIds.h"

#include <algorithm>
#include <cctype>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <sstream>
#include <utility>

namespace hydra::vst3 {
namespace {

std::string trimAscii(const std::string& input) {
  size_t b = 0;
  while (b < input.size() && std::isspace(static_cast<unsigned char>(input[b]))) ++b;
  size_t e = input.size();
  while (e > b && std::isspace(static_cast<unsigned char>(input[e - 1]))) --e;
  return input.substr(b, e - b);
}

std::string toLowerAscii(std::string s) {
  std::transform(s.begin(), s.end(), s.begin(), [](unsigned char c) {
    return static_cast<char>(std::tolower(c));
  });
  return s;
}

const char* formatActiveHeadsBitmask(int mask) noexcept {
  switch (std::clamp(mask, 1, 7)) {
    case 1: return "H1";
    case 2: return "H2";
    case 3: return "H1+H2";
    case 4: return "H3";
    case 5: return "H1+H3";
    case 6: return "H2+H3";
    case 7: return "H1+H2+H3";
    default: return "H3";
  }
}

const char* formatWarpMode(int mode) noexcept {
  switch (std::clamp(mode, 0, 3)) {
    case 0: return "2-Tap Smooth";
    case 1: return "1-Tap Smooth";
    case 2: return "1-Tap Raw";
    case 3: return "2-Tap Raw";
    default: return "2-Tap Smooth";
  }
}

const char* formatReverseMode(int mode) noexcept {
  switch (std::clamp(mode, 0, 2)) {
    case 0: return "Rhythmic";
    case 1: return "Free";
    case 2: return "Legacy";
    default: return "Rhythmic";
  }
}

const char* formatReverseDivision(int div) noexcept {
  switch (std::clamp(div, 0, 8)) {
    case HYDRA_DSP_REVERSE_QUARTER:         return "1/4";
    case HYDRA_DSP_REVERSE_WHOLE:           return "1/1";
    case HYDRA_DSP_REVERSE_HALF:            return "1/2";
    case HYDRA_DSP_REVERSE_EIGHTH:          return "1/8";
    case HYDRA_DSP_REVERSE_SIXTEENTH:       return "1/16";
    case HYDRA_DSP_REVERSE_DOTTED_QUARTER:  return "1/4.";
    case HYDRA_DSP_REVERSE_DOTTED_EIGHTH:   return "1/8.";
    case HYDRA_DSP_REVERSE_TRIPLET_QUARTER: return "1/4T";
    case HYDRA_DSP_REVERSE_TRIPLET_EIGHTH:  return "1/8T";
    default: return "1/4";
  }
}

const char* formatTempoSource(int src) noexcept {
  switch (std::clamp(src, 0, 1)) {
    case 0: return "Host / Manual";
    case 1: return "Tap Tempo";
    default: return "Host / Manual";
  }
}

std::string escapeJson(const char* raw) {
  std::string out;
  if (!raw) return out;
  for (const char* p = raw; *p != '\0'; ++p) {
    switch (*p) {
      case '\\': out += "\\\\"; break;
      case '"':  out += "\\\""; break;
      case '\n': out += "\\n"; break;
      case '\r': out += "\\r"; break;
      case '\t': out += "\\t"; break;
      default: out.push_back(*p); break;
    }
  }
  return out;
}

const char* paramKindName(ParamKind k) noexcept {
  switch (k) {
    case ParamKind::Continuous: return "continuous";
    case ParamKind::Boolean: return "boolean";
    case ParamKind::Enum: return "enum";
    case ParamKind::Bitmask: return "bitmask";
    case ParamKind::MomentaryAction: return "momentary";
  }
  return "continuous";
}

// Exact 1:1 ordering with enum hydra_dsp_param_id (0..37) + 1000 (bypass) + 1001 (tempoSource).
// clang-format off
const std::array<HydraParamSpec, kTotalCatalogParamCount> kParamTable = {{
  // id, jsonKey, displayName, shortTitle, units, group, kind, min, max, vstDef, cDef, steps, dec, expose, auto, bypass, list, persist
  { HYDRA_DSP_PARAM_FLUTTER_DEPTH,    "flutterDepth",    "Flutter Depth",     "Flutter", "%",   "Tape",    ParamKind::Continuous,  0.0,   45.0,  14.0,  14.0, 0, 1, true,  true,  false, false, true  },
  { HYDRA_DSP_PARAM_WOW_DEPTH,        "wowDepth",        "Wow Depth",         "Wow",     "%",   "Tape",    ParamKind::Continuous,  0.0,   35.0,  10.0,  10.0, 0, 1, true,  true,  false, false, true  },
  { HYDRA_DSP_PARAM_DROPOUT,          "dropoutSeverity", "Dropout Severity",  "Dropout", "%",   "Tape",    ParamKind::Continuous,  0.0,   40.0,   5.0,   5.0, 0, 1, true,  true,  false, false, true  },
  { HYDRA_DSP_PARAM_DRIVE,            "drive",           "Input Drive",       "Drive",   "%",   "Tape",    ParamKind::Continuous,  0.0,  100.0,  40.0,  40.0, 0, 0, true,  true,  false, false, true  },
  { HYDRA_DSP_PARAM_NOISE,            "noise",           "Tape Hiss",         "Hiss",    "%",   "Tape",    ParamKind::Continuous,  0.0,  100.0,  30.0,  30.0, 0, 0, true,  true,  false, false, true  },
  { HYDRA_DSP_PARAM_TAPE_SPEED,       "tapeSpeed",       "Tape Speed",        "Speed",   "%",   "Tape",    ParamKind::Continuous,  0.0,  100.0,  50.0,  50.0, 0, 0, true,  true,  false, false, true  },
  { HYDRA_DSP_PARAM_TAPE_AGE,         "tapeAge",         "Tape Age",          "Age",     "%",   "Tape",    ParamKind::Continuous,  0.0,  100.0,  40.0,  40.0, 0, 0, true,  true,  false, false, true  },
  { HYDRA_DSP_PARAM_HEAD_BUMP,        "headBumpAmount",  "Head Bump",         "HdBump",  "%",   "Tape",    ParamKind::Continuous,  0.0,  100.0,  30.0,  30.0, 0, 0, true,  true,  false, false, true  },
  { HYDRA_DSP_PARAM_AZIMUTH,          "azimuthError",    "Azimuth Error",     "Azimuth", "%",   "Tape",    ParamKind::Continuous,  0.0,  100.0,  10.0,  10.0, 0, 0, true,  true,  false, false, true  },
  { HYDRA_DSP_PARAM_FLUTTER_RATE,     "flutterRate",     "Flutter Rate",      "FlutRt",  "Hz",  "Tape",    ParamKind::Continuous,  0.1,   20.0,   6.0,   6.0, 0, 1, true,  true,  false, false, true  },
  { HYDRA_DSP_PARAM_WOW_RATE,         "wowRate",         "Wow Rate",          "WowRt",   "Hz",  "Tape",    ParamKind::Continuous,  0.1,    5.0,   0.8,   0.8, 0, 2, true,  true,  false, false, true  },
  // Reconciled VST3 default = 1.0 (Echo Engaged) to match Web/Native UI; C ABI default stays 0.0
  { HYDRA_DSP_PARAM_DELAY_ACTIVE,     "delayActive",     "Echo Active",       "Echo",    "",    "Echo",    ParamKind::Boolean,     0.0,    1.0,   1.0,   0.0, 1, 0, true,  true,  false, true,  true  },
  { HYDRA_DSP_PARAM_DELAY_MS,         "delayTimeMs",     "Delay Time",        "Time",    "ms",  "Echo",    ParamKind::Continuous, 10.0, 2000.0, 500.0, 500.0, 0, 0, true,  true,  false, false, true  },
  { HYDRA_DSP_PARAM_FEEDBACK,         "feedback",        "Echo Feedback",     "Fdbk",    "%",   "Echo",    ParamKind::Continuous,  0.0,  100.0,  40.0,  40.0, 0, 0, true,  true,  false, false, true  },
  { HYDRA_DSP_PARAM_DRY_WET,          "dryWet",          "Texture Mix",       "Mix",     "%",   "Echo",    ParamKind::Continuous,  0.0,  100.0,  50.0,  50.0, 0, 0, true,  true,  false, false, true  },
  { HYDRA_DSP_PARAM_DELAY_WET,        "delayWet",        "Echo Level",        "EchoLvl", "%",   "Echo",    ParamKind::Continuous,  0.0,  100.0,  50.0,  50.0, 0, 0, true,  true,  false, false, true  },
  { HYDRA_DSP_PARAM_ACTIVE_HEADS,     "activeHeads",     "Active Heads",      "Heads",   "",    "Echo",    ParamKind::Bitmask,     1.0,    7.0,   4.0,   4.0, 6, 0, true,  true,  false, true,  true  },
  { HYDRA_DSP_PARAM_BPM,              "bpm",             "Tempo BPM",         "BPM",     "BPM", "Echo",    ParamKind::Continuous, 30.0,  300.0, 120.0, 120.0, 0, 1, true,  true,  false, false, true  },
  { HYDRA_DSP_PARAM_HEADS_MUSICAL,    "headsMusical",    "Musical Head Sync", "GridSnc", "",    "Echo",    ParamKind::Boolean,     0.0,    1.0,   0.0,   0.0, 1, 0, true,  true,  false, true,  true  },
  { HYDRA_DSP_PARAM_GUITAR_FOCUS,     "guitarFocus",     "Guitar Focus",      "GtrFoc",  "",    "Tape",    ParamKind::Boolean,     0.0,    1.0,   0.0,   0.0, 1, 0, true,  true,  false, true,  true  },
  { HYDRA_DSP_PARAM_TONE,             "tone",            "Tape Tone",         "Tone",    "%",   "Tape",    ParamKind::Continuous,  0.0,  100.0,  50.0,  50.0, 0, 0, true,  true,  false, false, true  },
  { HYDRA_DSP_PARAM_PING_PONG,        "pingPong",        "Ping-Pong Stereo",  "PingPng", "",    "Echo",    ParamKind::Boolean,     0.0,    1.0,   0.0,   0.0, 1, 0, true,  true,  false, true,  true  },
  { HYDRA_DSP_PARAM_FREEZE,           "freeze",          "Tape Freeze",       "Freeze",  "",    "Echo",    ParamKind::Boolean,     0.0,    1.0,   0.0,   0.0, 1, 0, true,  true,  false, true,  true  },
  { HYDRA_DSP_PARAM_REVERSE,          "reverse",         "Reverse Active",    "Reverse", "",    "Reverse", ParamKind::Boolean,     0.0,    1.0,   0.0,   0.0, 1, 0, true,  true,  false, true,  true  },
  { HYDRA_DSP_PARAM_REVERSE_SMEAR,    "reverseSmear",    "Reverse Smear",     "Smear",   "",    "Reverse", ParamKind::Boolean,     0.0,    1.0,   0.0,   0.0, 1, 0, true,  true,  false, true,  true  },
  { HYDRA_DSP_PARAM_SPRING,           "spring",          "Spring Reverb",     "Spring",  "",    "Spring",  ParamKind::Boolean,     0.0,    1.0,   0.0,   0.0, 1, 0, true,  true,  false, true,  true  },
  { HYDRA_DSP_PARAM_SPRING_DECAY,     "springDecay",     "Spring Decay",      "SprDec",  "%",   "Spring",  ParamKind::Continuous,  0.0,  100.0,  60.0,  60.0, 0, 0, true,  true,  false, false, true  },
  { HYDRA_DSP_PARAM_SPRING_DAMPING,   "springDamping",   "Spring Damping",    "SprDmp",  "%",   "Spring",  ParamKind::Continuous,  0.0,  100.0,  45.0,  45.0, 0, 0, true,  true,  false, false, true  },
  { HYDRA_DSP_PARAM_SPRING_MIX,       "springMix",       "Spring Mix",        "SprMix",  "%",   "Spring",  ParamKind::Continuous,  0.0,  100.0,  50.0,  50.0, 0, 0, true,  true,  false, false, true  },
  // ID 29: Momentary destructive buffer-clear action (NOT exposed to DAW automation, NOT serialized)
  { HYDRA_DSP_PARAM_RESET,            "reset",           "Clear Tape Buffer", "Reset",   "",    "Utility", ParamKind::MomentaryAction, 0.0, 1.0,  0.0,   0.0, 1, 0, false, false, false, false, false },
  { HYDRA_DSP_PARAM_WARP_ACTIVE,      "warpActive",      "Warp Active",       "Warp",    "",    "Warp",    ParamKind::Boolean,     0.0,    1.0,   0.0,   0.0, 1, 0, true,  true,  false, true,  true  },
  { HYDRA_DSP_PARAM_WARP_SPEED,       "warpSpeed",       "Warp Speed",        "WrpSpd",  "x",   "Warp",    ParamKind::Continuous,  0.0,    2.0,   1.0,   1.0, 0, 2, true,  true,  false, false, true  },
  { HYDRA_DSP_PARAM_WARP_GRAIN_MS,    "warpGrainMs",     "Warp Grain",        "Grain",   "ms",  "Warp",    ParamKind::Continuous, 20.0,  400.0,  80.0,  80.0, 0, 0, true,  true,  false, false, true  },
  { HYDRA_DSP_PARAM_WARP_STEREO,      "warpStereo",      "Warp Stereo",       "WrpSt",   "%",   "Warp",    ParamKind::Continuous,  0.0,    1.0,   0.5,   0.5, 0, 0, true,  true,  false, false, true  },
  { HYDRA_DSP_PARAM_WARP_FEEDBACK,    "warpFeedback",    "Warp Feedback",     "WrpFb",   "%",   "Warp",    ParamKind::Continuous,  0.0,  100.0,   0.0,   0.0, 0, 0, true,  true,  false, false, true  },
  { HYDRA_DSP_PARAM_WARP_MODE,        "warpMode",        "Warp Mode",         "WrpMd",   "",    "Warp",    ParamKind::Enum,        0.0,    3.0,   0.0,   0.0, 3, 0, true,  true,  false, true,  true  },
  { HYDRA_DSP_PARAM_REVERSE_MODE,     "reverseMode",     "Reverse Mode",      "RevMd",   "",    "Reverse", ParamKind::Enum,        0.0,    2.0,   0.0,   0.0, 2, 0, true,  true,  false, true,  true  },
  { HYDRA_DSP_PARAM_REVERSE_DIVISION, "reverseDivision", "Reverse Division",  "RevDiv",  "",    "Reverse", ParamKind::Enum,        0.0,    8.0,   0.0,   0.0, 8, 0, true,  true,  false, true,  true  },
  // Special VST3 host-level parameters
  { kParamIdBypass,                   "bypass",          "Bypass",            "Bypass",  "",    "Global",  ParamKind::Boolean,     0.0,    1.0,   0.0,   0.0, 1, 0, true,  true,  true,  true,  true  },
  { kParamIdTempoSource,              "tempoSource",     "Tempo Source",      "TmpSrc",  "",    "Global",  ParamKind::Enum,        0.0,    1.0,   0.0,   0.0, 1, 0, true,  true,  false, true,  true  },
}};
// clang-format on

std::array<double, kCanonicalDspParamCount> makeBaseDefaults() noexcept {
  std::array<double, kCanonicalDspParamCount> out{};
  for (uint32_t i = 0; i < kCanonicalDspParamCount; ++i) {
    out[i] = kParamTable[i].defaultValue;
  }
  return out;
}

HydraFactoryPresetSpec buildPreset(
    const char* name,
    std::initializer_list<std::pair<uint32_t, double>> overrides) noexcept {
  HydraFactoryPresetSpec p{};
  p.name = name;
  p.values = makeBaseDefaults();
  for (const auto& kv : overrides) {
    if (kv.first < kCanonicalDspParamCount) {
      p.values[kv.first] = sanitizePlainValue(kParamTable[kv.first], kv.second);
    }
  }
  return p;
}

const std::array<HydraFactoryPresetSpec, kFactoryPresetCount>& createFactoryPresets() noexcept {
  static const std::array<HydraFactoryPresetSpec, kFactoryPresetCount> presets = {{
      buildPreset("Init Studio Tape", {}),
      buildPreset("Dub Tri-Head Echo", {
          {HYDRA_DSP_PARAM_DELAY_ACTIVE, 1.0},
          {HYDRA_DSP_PARAM_DELAY_MS, 460.0},
          {HYDRA_DSP_PARAM_FEEDBACK, 62.0},
          {HYDRA_DSP_PARAM_DRY_WET, 42.0},
          {HYDRA_DSP_PARAM_DELAY_WET, 68.0},
          {HYDRA_DSP_PARAM_ACTIVE_HEADS, 7.0},
          {HYDRA_DSP_PARAM_TONE, 38.0},
          {HYDRA_DSP_PARAM_DRIVE, 58.0},
          {HYDRA_DSP_PARAM_TAPE_AGE, 55.0},
          {HYDRA_DSP_PARAM_TAPE_SPEED, 42.0},
          {HYDRA_DSP_PARAM_PING_PONG, 1.0},
          {HYDRA_DSP_PARAM_SPRING, 1.0},
          {HYDRA_DSP_PARAM_SPRING_DECAY, 65.0},
          {HYDRA_DSP_PARAM_SPRING_MIX, 35.0},
          {HYDRA_DSP_PARAM_WOW_DEPTH, 14.0},
          {HYDRA_DSP_PARAM_FLUTTER_DEPTH, 18.0},
      }),
      buildPreset("Slapback Console", {
          {HYDRA_DSP_PARAM_DELAY_ACTIVE, 1.0},
          {HYDRA_DSP_PARAM_DELAY_MS, 135.0},
          {HYDRA_DSP_PARAM_FEEDBACK, 16.0},
          {HYDRA_DSP_PARAM_DRY_WET, 35.0},
          {HYDRA_DSP_PARAM_DELAY_WET, 55.0},
          {HYDRA_DSP_PARAM_ACTIVE_HEADS, 1.0},
          {HYDRA_DSP_PARAM_TONE, 60.0},
          {HYDRA_DSP_PARAM_DRIVE, 52.0},
          {HYDRA_DSP_PARAM_HEAD_BUMP, 45.0},
          {HYDRA_DSP_PARAM_TAPE_SPEED, 72.0},
          {HYDRA_DSP_PARAM_TAPE_AGE, 24.0},
          {HYDRA_DSP_PARAM_NOISE, 16.0},
          {HYDRA_DSP_PARAM_WOW_DEPTH, 6.0},
          {HYDRA_DSP_PARAM_FLUTTER_DEPTH, 8.0},
      }),
      buildPreset("Worn Oxide Drift", {
          {HYDRA_DSP_PARAM_DELAY_ACTIVE, 1.0},
          {HYDRA_DSP_PARAM_DELAY_MS, 680.0},
          {HYDRA_DSP_PARAM_FEEDBACK, 54.0},
          {HYDRA_DSP_PARAM_DRY_WET, 58.0},
          {HYDRA_DSP_PARAM_DELAY_WET, 64.0},
          {HYDRA_DSP_PARAM_ACTIVE_HEADS, 5.0},
          {HYDRA_DSP_PARAM_TONE, 30.0},
          {HYDRA_DSP_PARAM_DRIVE, 66.0},
          {HYDRA_DSP_PARAM_TAPE_AGE, 78.0},
          {HYDRA_DSP_PARAM_TAPE_SPEED, 32.0},
          {HYDRA_DSP_PARAM_DROPOUT, 22.0},
          {HYDRA_DSP_PARAM_WOW_DEPTH, 26.0},
          {HYDRA_DSP_PARAM_WOW_RATE, 0.55},
          {HYDRA_DSP_PARAM_FLUTTER_DEPTH, 28.0},
          {HYDRA_DSP_PARAM_AZIMUTH, 38.0},
          {HYDRA_DSP_PARAM_NOISE, 46.0},
      }),
      buildPreset("Reverse Rhythmic 1/4", {
          {HYDRA_DSP_PARAM_DELAY_ACTIVE, 1.0},
          {HYDRA_DSP_PARAM_DELAY_MS, 500.0},
          {HYDRA_DSP_PARAM_BPM, 118.0},
          {HYDRA_DSP_PARAM_FEEDBACK, 52.0},
          {HYDRA_DSP_PARAM_DRY_WET, 48.0},
          {HYDRA_DSP_PARAM_DELAY_WET, 74.0},
          {HYDRA_DSP_PARAM_ACTIVE_HEADS, 4.0},
          {HYDRA_DSP_PARAM_REVERSE, 1.0},
          {HYDRA_DSP_PARAM_REVERSE_MODE, 0.0},
          {HYDRA_DSP_PARAM_REVERSE_DIVISION, 0.0},
          {HYDRA_DSP_PARAM_REVERSE_SMEAR, 1.0},
          {HYDRA_DSP_PARAM_PING_PONG, 1.0},
          {HYDRA_DSP_PARAM_TONE, 46.0},
          {HYDRA_DSP_PARAM_DRIVE, 44.0},
      }),
      buildPreset("Accidental Warp Octave", {
          {HYDRA_DSP_PARAM_DELAY_ACTIVE, 1.0},
          {HYDRA_DSP_PARAM_DELAY_MS, 320.0},
          {HYDRA_DSP_PARAM_FEEDBACK, 45.0},
          {HYDRA_DSP_PARAM_DRY_WET, 40.0},
          {HYDRA_DSP_PARAM_DELAY_WET, 72.0},
          {HYDRA_DSP_PARAM_ACTIVE_HEADS, 6.0},
          {HYDRA_DSP_PARAM_WARP_ACTIVE, 1.0},
          {HYDRA_DSP_PARAM_WARP_MODE, 0.0},
          {HYDRA_DSP_PARAM_WARP_SPEED, 1.0},
          {HYDRA_DSP_PARAM_WARP_GRAIN_MS, 95.0},
          {HYDRA_DSP_PARAM_WARP_STEREO, 0.72},
          {HYDRA_DSP_PARAM_WARP_FEEDBACK, 48.0},
          {HYDRA_DSP_PARAM_SPRING, 1.0},
          {HYDRA_DSP_PARAM_SPRING_DECAY, 70.0},
          {HYDRA_DSP_PARAM_SPRING_MIX, 40.0},
          {HYDRA_DSP_PARAM_TONE, 54.0},
      }),
      buildPreset("Spring Chamber Tails", {
          {HYDRA_DSP_PARAM_DELAY_ACTIVE, 1.0},
          {HYDRA_DSP_PARAM_DELAY_MS, 410.0},
          {HYDRA_DSP_PARAM_FEEDBACK, 34.0},
          {HYDRA_DSP_PARAM_DRY_WET, 38.0},
          {HYDRA_DSP_PARAM_DELAY_WET, 52.0},
          {HYDRA_DSP_PARAM_ACTIVE_HEADS, 3.0},
          {HYDRA_DSP_PARAM_HEADS_MUSICAL, 1.0},
          {HYDRA_DSP_PARAM_BPM, 110.0},
          {HYDRA_DSP_PARAM_GUITAR_FOCUS, 1.0},
          {HYDRA_DSP_PARAM_SPRING, 1.0},
          {HYDRA_DSP_PARAM_SPRING_DECAY, 82.0},
          {HYDRA_DSP_PARAM_SPRING_DAMPING, 38.0},
          {HYDRA_DSP_PARAM_SPRING_MIX, 64.0},
          {HYDRA_DSP_PARAM_TONE, 52.0},
          {HYDRA_DSP_PARAM_DRIVE, 48.0},
          {HYDRA_DSP_PARAM_PING_PONG, 0.0},
          {HYDRA_DSP_PARAM_FREEZE, 0.0},
          {HYDRA_DSP_PARAM_FLUTTER_RATE, 5.5},
      }),
  }};
  return presets;
}

} // namespace

const std::array<HydraParamSpec, kTotalCatalogParamCount>& getAllParamSpecs() noexcept {
  return kParamTable;
}

const HydraParamSpec* findParamSpec(uint32_t paramId) noexcept {
  if (paramId < kCanonicalDspParamCount) {
    return &kParamTable[paramId];
  }
  if (paramId == kParamIdBypass) {
    return &kParamTable[38];
  }
  if (paramId == kParamIdTempoSource) {
    return &kParamTable[39];
  }
  return nullptr;
}

const HydraParamSpec* findParamSpecByKey(const std::string& key) noexcept {
  for (const auto& spec : kParamTable) {
    if (key == spec.jsonKey) {
      return &spec;
    }
  }
  return nullptr;
}

double sanitizePlainValue(const HydraParamSpec& spec, double plainValue) noexcept {
  if (!std::isfinite(plainValue)) {
    return spec.defaultValue;
  }
  switch (spec.kind) {
    case ParamKind::Boolean:
    case ParamKind::MomentaryAction:
      return (plainValue >= 0.5) ? 1.0 : 0.0;
    case ParamKind::Bitmask: {
      const int rounded = static_cast<int>(std::lround(plainValue)) & 0x07;
      return static_cast<double>(rounded == 0 ? 1 : std::clamp(rounded, 1, 7));
    }
    case ParamKind::Enum: {
      const double clamped = std::clamp(plainValue, spec.minValue, spec.maxValue);
      return std::floor(clamped + 0.5);
    }
    case ParamKind::Continuous:
    default:
      return std::clamp(plainValue, spec.minValue, spec.maxValue);
  }
}

double plainToNormalized(const HydraParamSpec& spec, double plainValue) noexcept {
  const double sanitized = sanitizePlainValue(spec, plainValue);
  const double span = spec.maxValue - spec.minValue;
  if (span <= 0.0) return 0.0;
  return std::clamp((sanitized - spec.minValue) / span, 0.0, 1.0);
}

double normalizedToPlain(const HydraParamSpec& spec, double normalizedValue) noexcept {
  if (!std::isfinite(normalizedValue)) {
    return spec.defaultValue;
  }
  const double clampedNorm = std::clamp(normalizedValue, 0.0, 1.0);
  if (spec.stepCount > 0) {
    const double step = std::floor(clampedNorm * static_cast<double>(spec.stepCount) + 0.5);
    const double plain = spec.minValue + step;
    return sanitizePlainValue(spec, plain);
  }
  const double plain = spec.minValue + clampedNorm * (spec.maxValue - spec.minValue);
  return sanitizePlainValue(spec, plain);
}

double plainToNormalizedById(uint32_t paramId, double plainValue) noexcept {
  const auto* spec = findParamSpec(paramId);
  return spec ? plainToNormalized(*spec, plainValue) : 0.0;
}

double normalizedToPlainById(uint32_t paramId, double normalizedValue) noexcept {
  const auto* spec = findParamSpec(paramId);
  return spec ? normalizedToPlain(*spec, normalizedValue) : 0.0;
}

std::string formatPlainValue(const HydraParamSpec& spec, double plainValue) {
  const double v = sanitizePlainValue(spec, plainValue);
  const int iv = static_cast<int>(std::lround(v));

  if (spec.id == HYDRA_DSP_PARAM_ACTIVE_HEADS) {
    return formatActiveHeadsBitmask(iv);
  }
  if (spec.id == HYDRA_DSP_PARAM_WARP_MODE) {
    return formatWarpMode(iv);
  }
  if (spec.id == HYDRA_DSP_PARAM_REVERSE_MODE) {
    return formatReverseMode(iv);
  }
  if (spec.id == HYDRA_DSP_PARAM_REVERSE_DIVISION) {
    return formatReverseDivision(iv);
  }
  if (spec.id == kParamIdTempoSource) {
    return formatTempoSource(iv);
  }
  if (spec.kind == ParamKind::Boolean || spec.kind == ParamKind::MomentaryAction) {
    return (v >= 0.5) ? "On" : "Off";
  }

  // Warp Stereo is stored in [0.0, 1.0] in DSP/catalog and displayed as 0%..100%
  if (spec.id == HYDRA_DSP_PARAM_WARP_STEREO) {
    char buf[32];
    std::snprintf(buf, sizeof(buf), "%.0f%%", v * 100.0);
    return std::string(buf);
  }

  char buf[64];
  std::snprintf(buf, sizeof(buf), "%.*f", spec.decimals, v);
  std::string out(buf);
  if (spec.units && spec.units[0] != '\0') {
    if (std::string(spec.units) == "%" || std::string(spec.units) == "x") {
      out += spec.units;
    } else {
      out.push_back(' ');
      out += spec.units;
    }
  }
  return out;
}

bool parsePlainValueFromString(const HydraParamSpec& spec, const std::string& text, double& outPlain) {
  const std::string trimmed = trimAscii(text);
  if (trimmed.empty()) return false;
  const std::string lower = toLowerAscii(trimmed);

  if (spec.kind == ParamKind::Boolean || spec.kind == ParamKind::MomentaryAction) {
    if (lower == "on" || lower == "true" || lower == "yes" || lower == "1" || lower == "active" ||
        lower == "bypassed") {
      outPlain = 1.0;
      return true;
    }
    if (lower == "off" || lower == "false" || lower == "no" || lower == "0") {
      outPlain = 0.0;
      return true;
    }
  }

  if (spec.id == HYDRA_DSP_PARAM_ACTIVE_HEADS) {
    for (int m = 1; m <= 7; ++m) {
      if (lower == toLowerAscii(formatActiveHeadsBitmask(m))) {
        outPlain = static_cast<double>(m);
        return true;
      }
    }
  } else if (spec.id == HYDRA_DSP_PARAM_WARP_MODE) {
    for (int m = 0; m <= 3; ++m) {
      if (lower == toLowerAscii(formatWarpMode(m))) {
        outPlain = static_cast<double>(m);
        return true;
      }
    }
  } else if (spec.id == HYDRA_DSP_PARAM_REVERSE_MODE) {
    for (int m = 0; m <= 2; ++m) {
      if (lower == toLowerAscii(formatReverseMode(m))) {
        outPlain = static_cast<double>(m);
        return true;
      }
    }
  } else if (spec.id == HYDRA_DSP_PARAM_REVERSE_DIVISION) {
    for (int d = 0; d <= 8; ++d) {
      if (lower == toLowerAscii(formatReverseDivision(d))) {
        outPlain = static_cast<double>(d);
        return true;
      }
    }
  } else if (spec.id == kParamIdTempoSource) {
    if (lower == "host / manual" || lower == "host" || lower == "manual" || lower == "internal") {
      outPlain = 0.0;
      return true;
    }
    if (lower == "tap tempo" || lower == "tap") {
      outPlain = 1.0;
      return true;
    }
  }

  char* endPtr = nullptr;
  const double parsed = std::strtod(trimmed.c_str(), &endPtr);
  if (endPtr == trimmed.c_str() || !std::isfinite(parsed)) {
    return false;
  }

  if (spec.id == HYDRA_DSP_PARAM_WARP_STEREO) {
    // Accept either "50%" / "50" (> 1.0) or normalized "0.5"
    const bool hasPercent = (trimmed.find('%') != std::string::npos);
    const double scaled = (hasPercent || parsed > 1.0) ? (parsed * 0.01) : parsed;
    outPlain = sanitizePlainValue(spec, scaled);
    return true;
  }

  outPlain = sanitizePlainValue(spec, parsed);
  return true;
}

const std::array<HydraFactoryPresetSpec, kFactoryPresetCount>& getFactoryPresets() noexcept {
  return createFactoryPresets();
}

std::string buildParameterMappingReportJson() {
  std::ostringstream os;
  os << "{\n";
  os << "  \"product\": \"" << escapeJson(kProductName) << "\",\n";
  os << "  \"manufacturer\": \"" << escapeJson(kVendorName) << "\",\n";
  os << "  \"pluginVersion\": \"" << escapeJson(kProductVersion) << "\",\n";
  os << "  \"canonicalDspParamCount\": " << kCanonicalDspParamCount << ",\n";
  os << "  \"totalCatalogEntries\": " << kTotalCatalogParamCount << ",\n";
  os << "  \"exposedVst3ParameterCount\": 39,\n";
  os << "  \"parameters\": [\n";
  for (size_t i = 0; i < kParamTable.size(); ++i) {
    const auto& s = kParamTable[i];
    os << "    {"
       << "\"id\": " << s.id << ", "
       << "\"jsonKey\": \"" << escapeJson(s.jsonKey) << "\", "
       << "\"displayName\": \"" << escapeJson(s.displayName) << "\", "
       << "\"shortTitle\": \"" << escapeJson(s.shortTitle) << "\", "
       << "\"units\": \"" << escapeJson(s.units) << "\", "
       << "\"group\": \"" << escapeJson(s.group) << "\", "
       << "\"kind\": \"" << paramKindName(s.kind) << "\", "
       << "\"min\": " << s.minValue << ", "
       << "\"max\": " << s.maxValue << ", "
       << "\"default\": " << s.defaultValue << ", "
       << "\"cApiDefault\": " << s.cApiDefaultValue << ", "
       << "\"stepCount\": " << s.stepCount << ", "
       << "\"exposeToVstHost\": " << (s.exposeToVstHost ? "true" : "false") << ", "
       << "\"canAutomate\": " << (s.canAutomate ? "true" : "false") << ", "
       << "\"isBypass\": " << (s.isBypass ? "true" : "false") << ", "
       << "\"persistInState\": " << (s.persistInState ? "true" : "false")
       << "}" << (i + 1 < kParamTable.size() ? "," : "") << "\n";
  }
  os << "  ]\n";
  os << "}\n";
  return os.str();
}

} // namespace hydra::vst3
