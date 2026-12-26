/**
 * Warehouse Plugin Test Bench — HYDRA Magnetic Tape Echo Product Profile Implementation
 */

#include "HydraProfile.h"

#include <unordered_map>

namespace warehouse::testbench {

std::unique_ptr<PluginProfile> createPluginProfile(const std::string& profileName) {
  if (profileName == "hydra" || profileName == "HYDRA") {
    return std::make_unique<HydraPluginProfile>();
  }
  return nullptr;
}

std::vector<std::string> listAvailableProfiles() {
  return {"hydra"};
}

std::string HydraPluginProfile::profileId() const { return "hydra"; }
std::string HydraPluginProfile::expectedManufacturer() const { return "Warehouse Plugins"; }
std::string HydraPluginProfile::expectedProductName() const { return "HYDRA"; }
std::string HydraPluginProfile::expectedProductFullName() const { return "HYDRA Magnetic Tape Echo"; }
std::string HydraPluginProfile::expectedCategory() const { return "Fx|Delay"; }
std::string HydraPluginProfile::expectedVersion() const { return "0.3.0-alpha"; }

std::array<uint32_t, 4> HydraPluginProfile::expectedProcessorFuid() const {
  return {0x5748504Cu, 0x48594452u, 0x4150524Fu, 0x43303330u};
}

std::array<uint32_t, 4> HydraPluginProfile::expectedControllerFuid() const {
  return {0x5748504Cu, 0x48594452u, 0x41435452u, 0x4C303330u};
}

int32_t HydraPluginProfile::expectedInputChannels() const { return 2; }
int32_t HydraPluginProfile::expectedOutputChannels() const { return 2; }
bool HydraPluginProfile::supportsSample32() const { return true; }
bool HydraPluginProfile::supportsSample64() const { return false; }

std::vector<double> HydraPluginProfile::requiredSampleRates() const {
  return {44100.0, 48000.0, 88200.0, 96000.0};
}

std::vector<double> HydraPluginProfile::investigativeSampleRates() const {
  return {176400.0, 192000.0};
}

std::vector<ExpectedParamSpec> HydraPluginProfile::expectedParameters() const {
  // 39 exposed VST3 parameters (IDs 0..28, 30..37, 1000, 1001; ID 29 reset is forbidden)
  return {
      {0, "flutterDepth", "Flutter Depth", 0.0, 45.0, 14.0, 0, true, false, false},
      {1, "wowDepth", "Wow Depth", 0.0, 35.0, 10.0, 0, true, false, false},
      {2, "dropoutSeverity", "Dropout", 0.0, 40.0, 5.0, 0, true, false, false},
      {3, "drive", "Tape Drive", 0.0, 100.0, 40.0, 0, true, false, false},
      {4, "noise", "Tape Hiss", 0.0, 100.0, 30.0, 0, true, false, false},
      {5, "tapeSpeed", "Tape Speed", 0.0, 100.0, 50.0, 0, true, false, false},
      {6, "tapeAge", "Tape Age", 0.0, 100.0, 40.0, 0, true, false, false},
      {7, "headBumpAmount", "Head Bump", 0.0, 100.0, 30.0, 0, true, false, false},
      {8, "azimuthError", "Azimuth", 0.0, 100.0, 10.0, 0, true, false, false},
      {9, "flutterRate", "Flutter Rate", 0.1, 20.0, 6.0, 0, true, false, false},
      {10, "wowRate", "Wow Rate", 0.1, 5.0, 0.8, 0, true, false, false},
      {11, "delayActive", "Echo Active", 0.0, 1.0, 1.0, 1, true, false, false},
      {12, "delayTimeMs", "Delay Time", 10.0, 2000.0, 500.0, 0, true, false, false},
      {13, "feedback", "Echo Feedback", 0.0, 100.0, 40.0, 0, true, false, false},
      {14, "dryWet", "Texture Mix", 0.0, 100.0, 50.0, 0, true, false, false},
      {15, "delayWet", "Echo Level", 0.0, 100.0, 50.0, 0, true, false, false},
      {16, "activeHeads", "Active Heads", 1.0, 7.0, 4.0, 6, true, false, true},
      {17, "bpm", "Tempo BPM", 30.0, 300.0, 120.0, 0, true, false, false},
      {18, "headsMusical", "Musical Head Sync", 0.0, 1.0, 0.0, 1, true, false, false},
      {19, "guitarFocus", "Guitar Focus", 0.0, 1.0, 0.0, 1, true, false, false},
      {20, "tone", "Tape Tone", 0.0, 100.0, 50.0, 0, true, false, false},
      {21, "pingPong", "Ping-Pong Stereo", 0.0, 1.0, 0.0, 1, true, false, false},
      {22, "freeze", "Tape Freeze", 0.0, 1.0, 0.0, 1, true, false, false},
      {23, "reverse", "Reverse", 0.0, 1.0, 0.0, 1, true, false, false},
      {24, "reverseSmear", "Reverse Smear", 0.0, 1.0, 0.0, 1, true, false, false},
      {25, "spring", "Spring Reverb", 0.0, 1.0, 0.0, 1, true, false, false},
      {26, "springDecay", "Spring Decay", 0.0, 100.0, 60.0, 0, true, false, false},
      {27, "springDamping", "Spring Damping", 0.0, 100.0, 45.0, 0, true, false, false},
      {28, "springMix", "Spring Mix", 0.0, 100.0, 50.0, 0, true, false, false},
      {30, "warpActive", "Warp Active", 0.0, 1.0, 0.0, 1, true, false, false},
      {31, "warpSpeed", "Warp Speed", 0.0, 2.0, 1.0, 0, true, false, false},
      {32, "warpGrainMs", "Warp Grain", 20.0, 400.0, 80.0, 0, true, false, false},
      {33, "warpStereo", "Warp Stereo", 0.0, 1.0, 0.5, 0, true, false, false},
      {34, "warpFeedback", "Warp Feedback", 0.0, 100.0, 0.0, 0, true, false, false},
      {35, "warpMode", "Warp Mode", 0.0, 3.0, 0.0, 3, true, false, true},
      {36, "reverseMode", "Reverse Mode", 0.0, 2.0, 0.0, 2, true, false, true},
      {37, "reverseDivision", "Reverse Division", 0.0, 8.0, 0.0, 8, true, false, true},
      {1000, "bypass", "Bypass", 0.0, 1.0, 0.0, 1, true, true, false},
      {1001, "tempoSource", "Tempo Source", 0.0, 1.0, 0.0, 1, true, false, true},
  };
}

std::vector<uint32_t> HydraPluginProfile::forbiddenHostParamIds() const {
  return {29u}; // HYDRA_DSP_PARAM_RESET is momentary via IMessage only
}

uint32_t HydraPluginProfile::bypassParamId() const { return 1000u; }
uint32_t HydraPluginProfile::primaryTimeParamId() const { return 12u; }
uint32_t HydraPluginProfile::feedbackParamId() const { return 13u; }
uint32_t HydraPluginProfile::mixParamId() const { return 14u; }
uint32_t HydraPluginProfile::bpmParamId() const { return 17u; }
uint32_t HydraPluginProfile::tempoSourceParamId() const { return 1001u; }
uint32_t HydraPluginProfile::echoEngageParamId() const { return 11u; }
uint32_t HydraPluginProfile::freezeParamId() const { return 22u; }
uint32_t HydraPluginProfile::pingPongParamId() const { return 21u; }
uint32_t HydraPluginProfile::activeHeadsParamId() const { return 16u; }

int32_t HydraPluginProfile::defaultEditorWidth() const { return 1200; }
int32_t HydraPluginProfile::defaultEditorHeight() const { return 760; }
std::vector<int32_t> HydraPluginProfile::supportedScalePercents() const {
  return {75, 90, 100, 110, 125, 150};
}

UiPoint HydraPluginProfile::uiPoint(const std::string& targetName) const {
  // Logical coordinates derived directly from ui/hydra/editor/HydraLayout.ts (1200x760)
  static const std::unordered_map<std::string, UiPoint> kPoints = {
      {"ab_slot_a", {483.0, 35.0}},
      {"ab_slot_b", {515.0, 35.0}},
      {"ab_copy", {556.0, 35.0}},
      {"undo", {495.5, 55.0}},
      {"redo", {552.5, 55.0}},
      {"settings", {607.0, 45.0}},
      {"preset_prev", {650.0, 45.0}},
      {"preset_display", {791.0, 45.0}},
      {"preset_next", {932.0, 45.0}},
      {"echo_engage", {1012.0, 45.0}},
      {"bypass", {1122.0, 45.0}},

      // Performance panel knobs (PERF_PANEL_X=16, Y=370, W=666, inner pad=20, 5 columns)
      {"knob_time", {98.6, 484.0}},
      {"knob_time_value", {98.6, 540.0}},
      {"knob_feedback", {223.8, 484.0}},
      {"knob_echo_level", {349.0, 484.0}},
      {"knob_drive", {474.2, 484.0}},
      {"knob_mix", {599.4, 484.0}},
      {"mix_lock", {634.0, 392.0}},

      // Heads & Tempo panel (HEAD_PANEL_X=16, Y=586, W=666, H=160)
      {"head_1", {72.0, 678.0}},
      {"head_2", {156.0, 678.0}},
      {"head_3", {240.0, 678.0}},
      {"ping_pong", {335.0, 678.0}},
      {"freeze", {418.0, 678.0}},
      {"tempo_lock", {634.0, 608.0}},
      {"tap_button", {616.0, 678.0}},

      // Character tabs (CHAR_PANEL_X=694, Y=370, W=490, innerX=712, innerW=454, tabY=410..442)
      {"tab_echo", {757.4, 426.0}},
      {"tab_tape", {848.2, 426.0}},
      {"tab_reverse", {939.0, 426.0}},
      {"tab_warp", {1029.8, 426.0}},
      {"tab_spring", {1120.6, 426.0}},

      // Settings overlay scale options (SETTINGS_MENU_X=526, Y=70, W=260)
      {"scale_75", {560.0, 128.0}},
      {"scale_90", {600.0, 128.0}},
      {"scale_100", {640.0, 128.0}},
      {"scale_110", {680.0, 128.0}},
      {"scale_125", {720.0, 128.0}},
      {"scale_150", {760.0, 128.0}},
  };
  auto it = kPoints.find(targetName);
  return (it != kPoints.end()) ? it->second : UiPoint{600.0, 380.0};
}

std::vector<UiRectRegion> HydraPluginProfile::visualAuditRegions() const {
  return {
      {"header", 16.0 / 1200.0, 12.0 / 760.0, 1168.0 / 1200.0, 66.0 / 760.0},
      {"transport", 16.0 / 1200.0, 90.0 / 760.0, 1168.0 / 1200.0, 268.0 / 760.0},
      {"knobs", 16.0 / 1200.0, 370.0 / 760.0, 666.0 / 1200.0, 204.0 / 760.0},
      {"character", 694.0 / 1200.0, 370.0 / 760.0, 490.0 / 1200.0, 376.0 / 760.0},
  };
}

std::vector<RgbColor> HydraPluginProfile::expectedAccentColors() const {
  return {
      {0xE3, 0x64, 0x14}, // WH_ORANGE
      {0xF0, 0xA5, 0x00}, // WH_AMBER
      {0xC8, 0x28, 0x20}, // WH_LOGO_RED
  };
}

std::vector<RgbColor> HydraPluginProfile::expectedBackgroundColors() const {
  return {
      {0xE8, 0xE3, 0xD8}, // Brushed warm off-white aluminum chassis
      {0x1B, 0x1D, 0x1A}, // Dark charcoal transport / displays
      {0x2D, 0x2F, 0x2C}, // Graphite keycaps
  };
}

std::vector<PresetAudioScenario> HydraPluginProfile::audioScenarios() const {
  return {
      {0, "Init Studio Tape", {}, true, true, 4.0},
      {1, "Dub Tri-Head Echo", {{16, 1.0}, {13, 0.72}, {21, 1.0}}, true, true, 6.0},
      {2, "Slapback Studio", {{12, 0.055}, {13, 0.2}}, true, true, 4.0},
      {3, "Vintage Worn Oxide", {{0, 0.85}, {1, 0.85}, {2, 0.9}, {6, 0.95}, {4, 0.8}}, true, true, 6.0},
      {4, "Reverse Rhythmic", {{23, 1.0}, {36, 0.0}, {37, 0.25}}, true, true, 6.0},
      {5, "Accidental Warp", {{30, 1.0}, {31, 0.65}, {34, 0.65}}, true, true, 6.0},
      {6, "Spring Chamber Tails", {{25, 1.0}, {26, 0.8}, {28, 0.75}}, true, true, 6.0},
      {7, "Extreme Feedback & All Heads", {{13, 1.0}, {16, 1.0}, {21, 1.0}, {3, 1.0}}, true, true, 8.0},
      {8, "Tape Freeze Sustain", {{22, 1.0}, {13, 0.7}}, true, true, 6.0},
      {9, "Global Bypass Dry Pass", {{1000, 1.0}}, false, false, 2.0},
  };
}

std::vector<GuiScreenshotScenario> HydraPluginProfile::guiScenarios() const {
  return {
      {"01_default_editor", "01_default_editor.png", "Default Editor (Echo Tab)", 100, false, {}, {}, "", false, false},
      {"02_tape_tab", "02_tape_tab.png", "Tape Character Tab", 100, false, {}, {uiPoint("tab_tape")}, "", false, true},
      {"03_reverse_tab", "03_reverse_tab.png", "Reverse Character Tab", 100, false, {{23, 1.0}}, {uiPoint("tab_reverse")}, "", false, true},
      {"04_warp_tab", "04_warp_tab.png", "Warp Character Tab", 100, false, {{30, 1.0}}, {uiPoint("tab_warp")}, "", false, true},
      {"05_spring_tab", "05_spring_tab.png", "Spring Reverb Tab", 100, false, {{25, 1.0}}, {uiPoint("tab_spring")}, "", false, true},
      {"06_bypass_enabled", "06_bypass_enabled.png", "Global Bypass Enabled", 100, false, {{1000, 1.0}}, {uiPoint("tab_echo")}, "", false, true},
      {"07_echo_disabled", "07_echo_disabled.png", "Echo Relay Disabled", 100, false, {{11, 0.0}}, {}, "", false, true},
      {"08_all_heads_enabled", "08_all_heads_enabled.png", "All Three Heads Enabled (H1+H2+H3)", 100, false, {{16, 1.0}}, {}, "", false, true},
      {"09_preset_browser", "09_preset_browser.png", "Compact Preset Browser Overlay", 100, false, {}, {uiPoint("preset_display")}, "", true, true},
      {"10_settings_menu", "10_settings_menu.png", "Settings & UI Scaling Overlay", 100, false, {}, {uiPoint("settings")}, "", true, true},
      {"11_ab_slot_b", "11_ab_slot_b.png", "A/B Comparison Slot B Active", 100, false, {}, {uiPoint("ab_slot_b")}, "", false, true},
      {"12_mix_lock", "12_mix_lock.png", "Mix Lock Engaged", 100, false, {}, {uiPoint("mix_lock")}, "", false, true},
      {"13_tempo_lock", "13_tempo_lock.png", "Tempo Lock Engaged", 100, false, {}, {uiPoint("tempo_lock")}, "", false, true},
      {"14_numeric_entry", "14_numeric_entry.png", "Inline Numeric Entry Active", 100, false, {}, {uiPoint("knob_time_value")}, "375", true, true},
      {"15_editor_reopened", "15_editor_reopened.png", "Editor Reopened State Restore", 100, true, {{16, 1.0}, {21, 1.0}}, {}, "", false, true},
      {"16_scale_75", "16_scale_75.png", "UI Scale 75% (900x570)", 75, false, {}, {}, "", false, false},
      {"17_scale_100", "17_scale_100.png", "UI Scale 100% (1200x760)", 100, false, {}, {}, "", false, false},
      {"18_scale_125", "18_scale_125.png", "UI Scale 125% (1500x950)", 125, false, {}, {}, "", false, false},
      {"19_scale_150", "19_scale_150.png", "UI Scale 150% (1800x1140)", 150, false, {}, {}, "", false, false},
  };
}

int32_t HydraPluginProfile::factoryPresetCount() const { return 7; }

} // namespace warehouse::testbench
