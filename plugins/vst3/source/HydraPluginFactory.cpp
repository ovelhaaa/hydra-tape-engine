/**
 * HYDRA Magnetic Tape Echo — Steinberg VST3 Plugin Factory Registration
 */

#include "HydraController.h"
#include "HydraPluginIds.h"
#include "HydraProcessor.h"

#include "public.sdk/source/main/pluginfactory.h"

namespace hydra::vst3 {

static const Steinberg::FUID kHydraProcessorFuid(
    kHydraProcessorUID_0,
    kHydraProcessorUID_1,
    kHydraProcessorUID_2,
    kHydraProcessorUID_3);

static const Steinberg::FUID kHydraControllerFuid(
    kHydraControllerUID_0,
    kHydraControllerUID_1,
    kHydraControllerUID_2,
    kHydraControllerUID_3);

} // namespace hydra::vst3

BEGIN_FACTORY_DEF(
    hydra::vst3::kVendorName,
    hydra::vst3::kVendorUrl,
    hydra::vst3::kVendorEmail)

  DEF_CLASS2(
      INLINE_UID_FROM_FUID(hydra::vst3::kHydraProcessorFuid),
      Steinberg::PClassInfo::kManyInstances,
      kVstAudioEffectClass,
      hydra::vst3::kProductName,
      Steinberg::Vst::kDistributable,
      hydra::vst3::kProductSubCategories,
      hydra::vst3::kProductVersion,
      kVstVersionString,
      hydra::vst3::HydraProcessor::createInstance)

  DEF_CLASS2(
      INLINE_UID_FROM_FUID(hydra::vst3::kHydraControllerFuid),
      Steinberg::PClassInfo::kManyInstances,
      kVstComponentControllerClass,
      hydra::vst3::kControllerName,
      0,
      "",
      hydra::vst3::kProductVersion,
      kVstVersionString,
      hydra::vst3::HydraController::createInstance)

END_FACTORY
