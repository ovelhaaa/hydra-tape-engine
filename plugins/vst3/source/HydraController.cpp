/**
 * HYDRA Magnetic Tape Echo — VST3 EditController Implementation
 */

#include "HydraController.h"
#include "HydraVst3Editor.h"

#include "pluginterfaces/base/ibstream.h"
#include "pluginterfaces/base/ustring.h"

#include <algorithm>
#include <cmath>
#include <cstring>
#include <string>
#include <vector>

namespace hydra::vst3 {
namespace {

/**
 * Custom Steinberg::Vst::Parameter backed directly by the canonical
 * HydraParamSpec contract (`HydraParameterMapping`), ensuring 100% single
 * source of truth for normalization, formatting, and string parsing.
 */
class HydraVst3Parameter : public Steinberg::Vst::Parameter {
 public:
  explicit HydraVst3Parameter(const HydraParamSpec& spec) : spec_(spec) {
    info.id = static_cast<Steinberg::Vst::ParamID>(spec.id);
    Steinberg::UString(info.title, str16BufferSize(Steinberg::Vst::String128))
        .fromAscii(spec.displayName);
    Steinberg::UString(info.shortTitle, str16BufferSize(Steinberg::Vst::String128))
        .fromAscii(spec.shortTitle);
    Steinberg::UString(info.units, str16BufferSize(Steinberg::Vst::String128))
        .fromAscii(spec.units);
    info.stepCount = spec.stepCount;
    info.defaultNormalizedValue = plainToNormalized(spec, spec.defaultValue);
    info.unitId = Steinberg::Vst::kRootUnitId;

    Steinberg::int32 flags = 0;
    if (spec.canAutomate) flags |= Steinberg::Vst::ParameterInfo::kCanAutomate;
    if (spec.isBypass) flags |= Steinberg::Vst::ParameterInfo::kIsBypass;
    if (spec.isList) flags |= Steinberg::Vst::ParameterInfo::kIsList;
    info.flags = flags;

    setNormalized(info.defaultNormalizedValue);
  }

  void toString(
      Steinberg::Vst::ParamValue valueNormalized,
      Steinberg::Vst::String128 string) const SMTG_OVERRIDE {
    const double plain = normalizedToPlain(spec_, valueNormalized);
    const std::string formatted = formatPlainValue(spec_, plain);
    Steinberg::UString(string, str16BufferSize(Steinberg::Vst::String128))
        .fromAscii(formatted.c_str());
  }

  bool fromString(
      const Steinberg::Vst::TChar* string,
      Steinberg::Vst::ParamValue& valueNormalized) const SMTG_OVERRIDE {
    if (!string) return false;
    char asciiBuf[128] = {};
    Steinberg::UString(const_cast<Steinberg::Vst::TChar*>(string), 128)
        .toAscii(asciiBuf, sizeof(asciiBuf));
    double plain = 0.0;
    if (!parsePlainValueFromString(spec_, std::string(asciiBuf), plain)) {
      return false;
    }
    valueNormalized = plainToNormalized(spec_, plain);
    return true;
  }

  Steinberg::Vst::ParamValue toPlain(
      Steinberg::Vst::ParamValue valueNormalized) const SMTG_OVERRIDE {
    return normalizedToPlain(spec_, valueNormalized);
  }

  Steinberg::Vst::ParamValue toNormalized(
      Steinberg::Vst::ParamValue plainValue) const SMTG_OVERRIDE {
    return plainToNormalized(spec_, plainValue);
  }

 private:
  const HydraParamSpec& spec_;
};

bool readEntireStream(Steinberg::IBStream* stream, std::vector<uint8_t>& outBytes) {
  outBytes.clear();
  if (!stream) return false;
  constexpr size_t kHardLimit = kStateHeaderBytes + kMaxStatePayloadBytes + 1024u;
  uint8_t chunk[4096];
  for (;;) {
    Steinberg::int32 numRead = 0;
    const Steinberg::tresult rc =
        stream->read(chunk, static_cast<Steinberg::int32>(sizeof(chunk)), &numRead);
    if (rc != Steinberg::kResultOk && rc != Steinberg::kResultFalse) {
      return false;
    }
    if (numRead <= 0) break;
    if (outBytes.size() + static_cast<size_t>(numRead) > kHardLimit) return false;
    outBytes.insert(outBytes.end(), chunk, chunk + numRead);
  }
  return true;
}

} // namespace

Steinberg::tresult PLUGIN_API HydraController::initialize(Steinberg::FUnknown* context) {
  const Steinberg::tresult result = EditControllerEx1::initialize(context);
  if (result != Steinberg::kResultOk) {
    return result;
  }

  // Register all 39 host-exposed parameters (0..37 excluding momentary reset 29, plus 1000 & 1001)
  const auto& specs = getAllParamSpecs();
  for (const auto& spec : specs) {
    if (!spec.exposeToVstHost) continue;
    parameters.addParameter(new HydraVst3Parameter(spec));
  }

  currentPresetIndex_ = 0;
  currentPresetIsUser_ = false;
  currentPresetModified_ = false;
  currentPresetName_ = getFactoryPresets()[0].name;
  abState_ = HydraAbSlotState::makeDefaults();
  hasAbState_ = false;

  prefs_ = prefsStore_.load();
  userPresetStore_.scan();

  return Steinberg::kResultOk;
}

Steinberg::tresult PLUGIN_API HydraController::terminate() {
  activeEditors_.clear();
  return EditControllerEx1::terminate();
}

void HydraController::setStorageDirectoriesForTesting(
    const std::filesystem::path& presetsDir,
    const std::filesystem::path& prefsFile) {
  userPresetStore_ = HydraUserPresetStore(presetsDir);
  userPresetStore_.scan();
  prefsStore_ = HydraPreferencesStore(prefsFile);
  prefs_ = prefsStore_.load();
}

Steinberg::tresult PLUGIN_API HydraController::setComponentState(Steinberg::IBStream* state) {
  if (!state) return Steinberg::kResultFalse;

  std::vector<uint8_t> bytes;
  if (!readEntireStream(state, bytes)) {
    return Steinberg::kResultFalse;
  }

  HydraPluginState decoded = HydraPluginState::makeDefaults();
  if (!bytes.empty()) {
    StateDecodeResult info{};
    if (!deserializeState(bytes.data(), bytes.size(), decoded, &info)) {
      return Steinberg::kResultFalse;
    }
  }

  currentPresetIndex_ = decoded.presetIndex;
  currentPresetIsUser_ = decoded.presetIsUser;
  currentPresetModified_ = decoded.presetModified;
  currentPresetName_ = decoded.presetName;

  if (decoded.hasAbState) {
    hasAbState_ = true;
    abState_ = decoded.abState;
  } else {
    hasAbState_ = false;
    abState_ = HydraAbSlotState::makeDefaults();
    abState_.activeSlot = 0;
    abState_.slotAParams = decoded.dspParams;
    abState_.slotBParams = decoded.dspParams;
    abState_.slotAPresetIndex = decoded.presetIndex;
    abState_.slotAIsUser = decoded.presetIsUser;
    abState_.slotAModified = decoded.presetModified;
    abState_.slotAPresetName = decoded.presetName;
    abState_.slotBPresetIndex = decoded.presetIndex;
    abState_.slotBIsUser = decoded.presetIsUser;
    abState_.slotBModified = decoded.presetModified;
    abState_.slotBPresetName = decoded.presetName;
  }

  for (uint32_t id = 0; id < kCanonicalDspParamCount; ++id) {
    if (id == HYDRA_DSP_PARAM_RESET) continue;
    const auto* spec = findParamSpec(id);
    if (!spec || !spec->exposeToVstHost) continue;
    const double norm = plainToNormalized(*spec, decoded.dspParams[id]);
    EditControllerEx1::setParamNormalized(id, norm);
    notifyEditorsParamChanged(id, decoded.dspParams[id]);
  }

  const double bypassNorm = decoded.bypass ? 1.0 : 0.0;
  EditControllerEx1::setParamNormalized(kParamIdBypass, bypassNorm);
  notifyEditorsBypassChanged(decoded.bypass);

  const double tempoSrcNorm =
      plainToNormalizedById(kParamIdTempoSource, static_cast<double>(decoded.tempoSource));
  EditControllerEx1::setParamNormalized(kParamIdTempoSource, tempoSrcNorm);

  for (auto* editor : activeEditors_) {
    if (editor) {
      editor->syncWorkflowStateFromController();
    }
  }

  return Steinberg::kResultOk;
}

Steinberg::tresult PLUGIN_API HydraController::setParamNormalized(
    Steinberg::Vst::ParamID tag,
    Steinberg::Vst::ParamValue value) {
  const Steinberg::tresult result = EditControllerEx1::setParamNormalized(tag, value);
  if (result != Steinberg::kResultOk) {
    return result;
  }

  if (!updatingFromEditor_) {
    const uint32_t id = static_cast<uint32_t>(tag);
    if (id == kParamIdBypass) {
      notifyEditorsBypassChanged(value >= 0.5);
    } else if (id < kCanonicalDspParamCount && id != HYDRA_DSP_PARAM_RESET) {
      const double plain = normalizedToPlainById(id, value);
      if (abState_.activeSlot == 0) {
        abState_.slotAParams[id] = plain;
      } else {
        abState_.slotBParams[id] = plain;
      }
      notifyEditorsParamChanged(id, plain);
    }
  }
  return result;
}

Steinberg::IPlugView* PLUGIN_API HydraController::createView(Steinberg::FIDString name) {
  if (Steinberg::FIDStringsEqual(name, Steinberg::Vst::ViewType::kEditor)) {
    return new HydraVst3Editor(this);
  }
  return nullptr;
}

void HydraController::registerEditor(HydraVst3Editor* editor) {
  if (!editor) return;
  if (std::find(activeEditors_.begin(), activeEditors_.end(), editor) == activeEditors_.end()) {
    activeEditors_.push_back(editor);
  }
}

void HydraController::unregisterEditor(HydraVst3Editor* editor) {
  activeEditors_.erase(
      std::remove(activeEditors_.begin(), activeEditors_.end(), editor),
      activeEditors_.end());
}

void HydraController::handleEditorBeginEdit(uint32_t paramId) {
  const auto* spec = findParamSpec(paramId);
  if (!spec || !spec->exposeToVstHost) return;
  beginEdit(static_cast<Steinberg::Vst::ParamID>(paramId));
}

void HydraController::handleEditorPerformEditPlain(uint32_t paramId, double plainValue) {
  const auto* spec = findParamSpec(paramId);
  if (!spec || !spec->exposeToVstHost) return;

  const double clean = sanitizePlainValue(*spec, plainValue);
  const double norm = plainToNormalized(*spec, clean);
  updatingFromEditor_ = true;
  EditControllerEx1::setParamNormalized(static_cast<Steinberg::Vst::ParamID>(paramId), norm);
  performEdit(static_cast<Steinberg::Vst::ParamID>(paramId), norm);
  updatingFromEditor_ = false;

  if (paramId < kCanonicalDspParamCount) {
    if (abState_.activeSlot == 0) {
      abState_.slotAParams[paramId] = clean;
      abState_.slotAModified = true;
    } else {
      abState_.slotBParams[paramId] = clean;
      abState_.slotBModified = true;
    }
  }
  if (!currentPresetModified_) {
    currentPresetModified_ = true;
    if (hasAbState_ || currentPresetIsUser_) {
      sendAbStateToProcessor();
    } else {
      sendPresetMetadata();
    }
  }
}

void HydraController::handleEditorEndEdit(uint32_t paramId) {
  const auto* spec = findParamSpec(paramId);
  if (!spec || !spec->exposeToVstHost) return;
  endEdit(static_cast<Steinberg::Vst::ParamID>(paramId));
}

void HydraController::handleEditorSetBypass(bool bypassed) {
  const double norm = bypassed ? 1.0 : 0.0;
  updatingFromEditor_ = true;
  beginEdit(kParamIdBypass);
  EditControllerEx1::setParamNormalized(kParamIdBypass, norm);
  performEdit(kParamIdBypass, norm);
  endEdit(kParamIdBypass);
  updatingFromEditor_ = false;
}

void HydraController::handleEditorApplyParameterBatch(
    const std::array<double, kCanonicalDspParamCount>& values) {
  updatingFromEditor_ = true;
  // Push ONLY changed canonical parameters with balanced beginEdit/performEdit/endEdit.
  // Momentary reset (ID 29), bypass (1000), and tempoSource (1001) are never touched.
  for (uint32_t id = 0; id < kCanonicalDspParamCount; ++id) {
    if (id == HYDRA_DSP_PARAM_RESET) continue;
    const auto* spec = findParamSpec(id);
    if (!spec || !spec->exposeToVstHost) continue;
    const double clean = sanitizePlainValue(*spec, values[id]);
    const double newNorm = plainToNormalized(*spec, clean);
    const double curNorm = EditControllerEx1::getParamNormalized(id);
    if (std::fabs(curNorm - newNorm) > 1e-7) {
      beginEdit(id);
      EditControllerEx1::setParamNormalized(id, newNorm);
      performEdit(id, newNorm);
      endEdit(id);
    }
  }
  updatingFromEditor_ = false;
}

void HydraController::handleEditorSelectFactoryPreset(
    int32_t presetIndex,
    const std::array<double, kCanonicalDspParamCount>* lockFilteredValues) {
  const auto& presets = getFactoryPresets();
  const int32_t count = static_cast<int32_t>(presets.size());
  int32_t wrapped = presetIndex % count;
  if (wrapped < 0) wrapped += count;

  const auto& preset = presets[static_cast<size_t>(wrapped)];
  const auto& targetValues = lockFilteredValues ? *lockFilteredValues : preset.values;
  handleEditorApplyParameterBatch(targetValues);

  currentPresetIndex_ = wrapped;
  currentPresetIsUser_ = false;
  currentPresetModified_ = false;
  currentPresetName_ = preset.name;

  if (abState_.activeSlot == 0) {
    abState_.slotAParams = targetValues;
    abState_.slotAPresetIndex = wrapped;
    abState_.slotAIsUser = false;
    abState_.slotAModified = false;
    abState_.slotAPresetName = preset.name;
  } else {
    abState_.slotBParams = targetValues;
    abState_.slotBPresetIndex = wrapped;
    abState_.slotBIsUser = false;
    abState_.slotBModified = false;
    abState_.slotBPresetName = preset.name;
  }

  if (hasAbState_) {
    sendAbStateToProcessor();
  } else {
    sendPresetMetadata();
  }
}

void HydraController::handleEditorAbStateChanged(
    const HydraAbSlotState& ab,
    int32_t presetIndex,
    bool isUser,
    bool modified,
    const std::string& presetName) {
  hasAbState_ = true;
  abState_ = ab;
  currentPresetIndex_ = presetIndex;
  currentPresetIsUser_ = isUser;
  currentPresetModified_ = modified;
  if (!presetName.empty()) {
    currentPresetName_ = presetName;
  }
  sendAbStateToProcessor();
}

bool HydraController::handleEditorPreferencesPatch(const HydraPreferencesPatch& patch) {
  if (patch.hasUiScale) {
    prefs_.uiScalePercent = HydraUserPreferences::sanitizeScalePercent(patch.uiScalePercent);
  }
  if (patch.hasMixLock) prefs_.mixLock = patch.mixLock;
  if (patch.hasTempoLock) prefs_.tempoLock = patch.tempoLock;
  if (patch.hasAnimationPaused) prefs_.animationPaused = patch.animationPaused;
  if (patch.hasContextualHelp) prefs_.contextualHelp = patch.contextualHelp;
  return prefsStore_.update(patch);
}

bool HydraController::handleEditorPreferencesChanged(const HydraUserPreferences& prefs) {
  HydraPreferencesPatch patch{};
  patch.hasUiScale = true;
  patch.uiScalePercent = HydraUserPreferences::sanitizeScalePercent(prefs.uiScalePercent);
  patch.hasMixLock = true;
  patch.mixLock = prefs.mixLock;
  patch.hasTempoLock = true;
  patch.tempoLock = prefs.tempoLock;
  patch.hasAnimationPaused = true;
  patch.animationPaused = prefs.animationPaused;
  patch.hasContextualHelp = true;
  patch.contextualHelp = prefs.contextualHelp;
  return handleEditorPreferencesPatch(patch);
}

int32_t HydraController::saveCurrentUserPreset(
    int32_t overwriteIndex,
    const std::string& presetName,
    const std::array<double, kCanonicalDspParamCount>& values,
    std::string* outStatus) {
  HydraSoundPreset preset = HydraSoundPreset::makeDefaults();
  preset.name = presetName.empty() ? currentPresetName_ : presetName;
  preset.category = "User";
  preset.dspParams = values;
  preset.dspParams[HYDRA_DSP_PARAM_RESET] = 0.0;

  std::string err;
  const int32_t savedIdx = userPresetStore_.savePreset(preset, overwriteIndex, &err);
  if (savedIdx < 0) {
    if (outStatus) *outStatus = err.empty() ? "SAVE FAILED" : err;
    return -1;
  }

  const std::string finalName = userPresetStore_.entries()[static_cast<size_t>(savedIdx)].name;
  currentPresetIndex_ = savedIdx;
  currentPresetIsUser_ = true;
  currentPresetModified_ = false;
  currentPresetName_ = finalName;
  if (abState_.activeSlot == 0) {
    abState_.slotAParams = preset.dspParams;
    abState_.slotAPresetIndex = savedIdx;
    abState_.slotAIsUser = true;
    abState_.slotAModified = false;
    abState_.slotAPresetName = finalName;
  } else {
    abState_.slotBParams = preset.dspParams;
    abState_.slotBPresetIndex = savedIdx;
    abState_.slotBIsUser = true;
    abState_.slotBModified = false;
    abState_.slotBPresetName = finalName;
  }
  sendAbStateToProcessor();
  notifyEditorsUserPresetListChanged();
  if (outStatus) *outStatus = "SAVED: " + finalName;
  return savedIdx;
}

bool HydraController::loadUserPreset(
    int32_t userIndex,
    HydraSoundPreset& outPreset,
    std::string* outStatus) {
  std::string err;
  if (!userPresetStore_.loadPreset(userIndex, outPreset, &err)) {
    if (outStatus) *outStatus = err.empty() ? "LOAD FAILED" : err;
    return false;
  }
  if (outStatus) *outStatus = "LOADED: " + outPreset.name;
  return true;
}

int32_t HydraController::renameUserPreset(
    int32_t userIndex,
    const std::string& newName,
    std::string* outStatus) {
  std::string err;
  const int32_t renamedIdx = userPresetStore_.renamePreset(userIndex, newName, &err);
  if (renamedIdx < 0) {
    if (outStatus) *outStatus = err.empty() ? "RENAME FAILED" : err;
    return -1;
  }
  const std::string finalName = userPresetStore_.entries()[static_cast<size_t>(renamedIdx)].name;
  if (currentPresetIsUser_ && currentPresetIndex_ == userIndex) {
    currentPresetIndex_ = renamedIdx;
    currentPresetName_ = finalName;
    if (abState_.activeSlot == 0) {
      abState_.slotAPresetIndex = renamedIdx;
      abState_.slotAPresetName = finalName;
    } else {
      abState_.slotBPresetIndex = renamedIdx;
      abState_.slotBPresetName = finalName;
    }
    sendAbStateToProcessor();
  }
  notifyEditorsUserPresetListChanged();
  if (outStatus) *outStatus = "RENAMED: " + finalName;
  return renamedIdx;
}

bool HydraController::deleteUserPreset(int32_t userIndex, std::string* outStatus) {
  std::string err;
  if (!userPresetStore_.deletePreset(userIndex, &err)) {
    if (outStatus) *outStatus = err.empty() ? "DELETE FAILED" : err;
    return false;
  }
  if (currentPresetIsUser_) {
    if (currentPresetIndex_ == userIndex) {
      currentPresetIsUser_ = false;
      currentPresetIndex_ = 0;
      currentPresetModified_ = true;
    } else if (currentPresetIndex_ > userIndex) {
      --currentPresetIndex_;
    }
    sendAbStateToProcessor();
  }
  notifyEditorsUserPresetListChanged();
  if (outStatus) *outStatus = "PRESET DELETED";
  return true;
}

int32_t HydraController::importUserPresetFromFile(
    const std::filesystem::path& sourcePath,
    HydraSoundPreset& outPreset,
    std::string* outStatus) {
  std::string err;
  const int32_t importedIdx = userPresetStore_.importFromFile(sourcePath, outPreset, &err);
  if (importedIdx < 0) {
    if (outStatus) *outStatus = err.empty() ? "IMPORT FAILED" : err;
    return -1;
  }
  outPreset.name = userPresetStore_.entries()[static_cast<size_t>(importedIdx)].name;
  notifyEditorsUserPresetListChanged();
  if (outStatus) *outStatus = "IMPORTED: " + outPreset.name;
  return importedIdx;
}

bool HydraController::exportPresetToFile(
    const std::string& presetName,
    const std::array<double, kCanonicalDspParamCount>& values,
    const std::filesystem::path& destinationPath,
    std::string* outStatus) const {
  HydraSoundPreset preset = HydraSoundPreset::makeDefaults();
  preset.name = presetName.empty() ? currentPresetName_ : presetName;
  preset.category = "User";
  preset.dspParams = values;
  preset.dspParams[HYDRA_DSP_PARAM_RESET] = 0.0;

  std::string err;
  if (!userPresetStore_.exportToFile(preset, destinationPath, &err)) {
    if (outStatus) *outStatus = err.empty() ? "EXPORT FAILED" : err;
    return false;
  }
  if (outStatus) *outStatus = "EXPORTED JSON";
  return true;
}

void HydraController::rescanUserPresets() {
  userPresetStore_.scan();
  notifyEditorsUserPresetListChanged();
}

void HydraController::sendPresetMetadata() {
  if (Steinberg::IPtr<Steinberg::Vst::IMessage> msg = owned(allocateMessage())) {
    msg->setMessageID(kMsgPreset);
    if (auto* attrs = msg->getAttributes()) {
      const int32_t clampedIdx = std::clamp<int32_t>(
          currentPresetIndex_, 0, static_cast<int32_t>(kFactoryPresetCount - 1));
      attrs->setInt("tag", 2 * clampedIdx + (currentPresetModified_ ? 1 : 0));
      sendMessage(msg);
    }
  }
}

void HydraController::sendAbStateToProcessor() {
  if (Steinberg::IPtr<Steinberg::Vst::IMessage> msg = owned(allocateMessage())) {
    msg->setMessageID(kMsgAbState);
    if (auto* attrs = msg->getAttributes()) {
      HydraPluginState tmp = HydraPluginState::makeDefaults();
      tmp.presetIndex = currentPresetIndex_;
      tmp.presetIsUser = currentPresetIsUser_;
      tmp.presetModified = currentPresetModified_;
      tmp.presetName = currentPresetName_;
      tmp.hasAbState = hasAbState_;
      tmp.abState = abState_;
      const std::vector<uint8_t> bytes = serializeStateBinary(tmp);
      attrs->setBinary("state", bytes.data(), static_cast<Steinberg::uint32>(bytes.size()));
      sendMessage(msg);
    }
  }
}

void HydraController::handleEditorTriggerTapTempo() {
  if (Steinberg::IPtr<Steinberg::Vst::IMessage> msg = owned(allocateMessage())) {
    msg->setMessageID(kMsgTapTempo);
    sendMessage(msg);
  }
}

void HydraController::handleEditorTriggerResetBuffer() {
  if (Steinberg::IPtr<Steinberg::Vst::IMessage> msg = owned(allocateMessage())) {
    msg->setMessageID(kMsgResetBuffer);
    sendMessage(msg);
  }
}

void HydraController::requestTelemetryFromProcessor() {
  if (Steinberg::IPtr<Steinberg::Vst::IMessage> msg = owned(allocateMessage())) {
    msg->setMessageID(kMsgTelemetryRequest);
    sendMessage(msg);
  }
}

Steinberg::tresult PLUGIN_API HydraController::notify(Steinberg::Vst::IMessage* message) {
  if (!message) return Steinberg::kInvalidArgument;

  if (Steinberg::FIDStringsEqual(message->getMessageID(), kMsgTelemetryReply)) {
    if (auto* attrs = message->getAttributes()) {
      double bpm = 120.0;
      double beatPhase = 0.0;
      Steinberg::int64 playing = 0;
      Steinberg::int64 tapStatus = 0;
      Steinberg::int64 revClamped = 0;
      double revReqMs = 0.0;
      double revEffMs = 0.0;

      attrs->getFloat("bpm", bpm);
      attrs->getFloat("beatPhase", beatPhase);
      attrs->getInt("playing", playing);
      attrs->getInt("tapStatus", tapStatus);
      attrs->getInt("revClamped", revClamped);
      attrs->getFloat("revReqMs", revReqMs);
      attrs->getFloat("revEffMs", revEffMs);

      for (auto* editor : activeEditors_) {
        if (editor) {
          editor->syncTelemetryFromController(
              bpm,
              playing != 0,
              beatPhase,
              static_cast<int32_t>(tapStatus),
              revClamped != 0,
              revReqMs,
              revEffMs);
        }
      }
    }
    return Steinberg::kResultOk;
  }

  return EditControllerEx1::notify(message);
}

double HydraController::getPlainValue(uint32_t paramId) const {
  const auto* spec = findParamSpec(paramId);
  if (!spec) return 0.0;
  const Steinberg::Vst::ParamValue norm =
      const_cast<HydraController*>(this)->getParamNormalized(
          static_cast<Steinberg::Vst::ParamID>(paramId));
  return normalizedToPlain(*spec, norm);
}

std::array<double, kCanonicalDspParamCount> HydraController::captureCurrentPlainParams() const {
  std::array<double, kCanonicalDspParamCount> vals{};
  for (uint32_t id = 0; id < kCanonicalDspParamCount; ++id) {
    vals[id] = (id == HYDRA_DSP_PARAM_RESET) ? 0.0 : getPlainValue(id);
  }
  return vals;
}

bool HydraController::isBypassed() const {
  return const_cast<HydraController*>(this)->getParamNormalized(kParamIdBypass) >= 0.5;
}

void HydraController::notifyEditorsParamChanged(uint32_t paramId, double plainValue) {
  for (auto* editor : activeEditors_) {
    if (editor) {
      editor->syncParameterFromController(paramId, plainValue);
    }
  }
}

void HydraController::notifyEditorsBypassChanged(bool bypassed) {
  for (auto* editor : activeEditors_) {
    if (editor) {
      editor->syncBypassFromController(bypassed);
    }
  }
}

void HydraController::notifyEditorsUserPresetListChanged() {
  for (auto* editor : activeEditors_) {
    if (editor) {
      editor->syncUserPresetsFromController();
    }
  }
}

} // namespace hydra::vst3
