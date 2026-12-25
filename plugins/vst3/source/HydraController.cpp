/**
 * HYDRA Magnetic Tape Echo — VST3 EditController Implementation
 */

#include "HydraController.h"
#include "HydraStateCodec.h"
#include "HydraVst3Editor.h"

#include "pluginterfaces/base/ibstream.h"
#include "pluginterfaces/base/ustring.h"

#include <algorithm>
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
  currentPresetModified_ = false;
  return Steinberg::kResultOk;
}

Steinberg::tresult PLUGIN_API HydraController::terminate() {
  activeEditors_.clear();
  return EditControllerEx1::terminate();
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
  currentPresetModified_ = decoded.presetModified;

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
      editor->syncPresetMetadataFromController(currentPresetIndex_, currentPresetModified_);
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

  const double norm = plainToNormalized(*spec, plainValue);
  updatingFromEditor_ = true;
  EditControllerEx1::setParamNormalized(static_cast<Steinberg::Vst::ParamID>(paramId), norm);
  performEdit(static_cast<Steinberg::Vst::ParamID>(paramId), norm);
  updatingFromEditor_ = false;
  if (!currentPresetModified_) {
    currentPresetModified_ = true;
    sendPresetMetadata();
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

void HydraController::handleEditorSelectFactoryPreset(int32_t presetIndex) {
  const auto& presets = getFactoryPresets();
  const int32_t count = static_cast<int32_t>(presets.size());
  int32_t wrapped = presetIndex % count;
  if (wrapped < 0) wrapped += count;

  const auto& preset = presets[static_cast<size_t>(wrapped)];
  updatingFromEditor_ = true;
  // Push all 37 canonical preset parameters to DAW + Processor while preserving bypass & tempoSource
  for (uint32_t id = 0; id < kCanonicalDspParamCount; ++id) {
    if (id == HYDRA_DSP_PARAM_RESET) continue;
    const auto* spec = findParamSpec(id);
    if (!spec || !spec->exposeToVstHost) continue;
    const double norm = plainToNormalized(*spec, preset.values[id]);
    beginEdit(id);
    EditControllerEx1::setParamNormalized(id, norm);
    performEdit(id, norm);
    endEdit(id);
  }
  updatingFromEditor_ = false;

  currentPresetIndex_ = wrapped;
  currentPresetModified_ = false;
  sendPresetMetadata();
}

void HydraController::sendPresetMetadata() {
  if (Steinberg::IPtr<Steinberg::Vst::IMessage> msg = owned(allocateMessage())) {
    msg->setMessageID("HydraPreset");
    if (auto* attrs = msg->getAttributes()) {
      attrs->setInt("tag", 2 * currentPresetIndex_ + (currentPresetModified_ ? 1 : 0));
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

} // namespace hydra::vst3
