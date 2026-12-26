/**
 * HYDRA Magnetic Tape Echo — VST3 Plugin Identity, Unique FUIDs & Constants
 *
 * Manufacturer: Warehouse Plugins
 * Product:      HYDRA
 * Description:  Magnetic Tape Echo
 * Format:       VST3 (Fx | Delay)
 * Metadata:     Generated from plugins/vst3/product.json
 */

#ifndef HYDRA_VST3_PLUGIN_IDS_H
#define HYDRA_VST3_PLUGIN_IDS_H

#include "HydraProductMetadata.h"

#include <cstdint>

namespace hydra::vst3 {

// Fixed, globally unique 128-bit VST3 Class IDs for Warehouse Plugins HYDRA.
// Never change once released — DAWs identify saved plugin chunks by these FUIDs.
inline constexpr uint32_t kHydraProcessorUID_0 = 0x5748504Cu; // "WHPL"
inline constexpr uint32_t kHydraProcessorUID_1 = 0x48594452u; // "HYDR"
inline constexpr uint32_t kHydraProcessorUID_2 = 0x4150524Fu; // "APRO"
inline constexpr uint32_t kHydraProcessorUID_3 = 0x43303330u; // "C030"

inline constexpr uint32_t kHydraControllerUID_0 = 0x5748504Cu; // "WHPL"
inline constexpr uint32_t kHydraControllerUID_1 = 0x48594452u; // "HYDR"
inline constexpr uint32_t kHydraControllerUID_2 = 0x41435452u; // "ACTR"
inline constexpr uint32_t kHydraControllerUID_3 = 0x4C303330u; // "L030"

inline constexpr const char* kVendorName = HYDRA_META_VENDOR_NAME;
inline constexpr const char* kVendorUrl = HYDRA_META_VENDOR_URL;
inline constexpr const char* kVendorEmail = HYDRA_META_VENDOR_EMAIL;

inline constexpr const char* kProductName = HYDRA_META_PRODUCT_NAME;
inline constexpr const char* kProductFullName = HYDRA_META_PRODUCT_FULL_NAME;
inline constexpr const char* kProductSubtitle = HYDRA_META_SUBTITLE;
inline constexpr const char* kProductVersion = HYDRA_META_PRODUCT_VERSION;
inline constexpr const char* kReleaseChannel = HYDRA_META_RELEASE_CHANNEL;
inline constexpr const char* kControllerName = HYDRA_META_CONTROLLER_NAME;
inline constexpr const char* kProductSubCategories = HYDRA_META_VST3_SUBCATEGORIES;
inline constexpr const char* kProductCopyright = HYDRA_META_COPYRIGHT;

inline constexpr int kVersionMajor = HYDRA_META_VERSION_MAJOR;
inline constexpr int kVersionMinor = HYDRA_META_VERSION_MINOR;
inline constexpr int kVersionPatch = HYDRA_META_VERSION_PATCH;
inline constexpr int kVersionBuild = HYDRA_META_BUILD_NUMBER;

// VST3 IMessage identifiers between EditController and AudioEffect
inline constexpr const char* kMsgPreset = "HydraPreset";
inline constexpr const char* kMsgResetBuffer = "HydraResetBuffer";
inline constexpr const char* kMsgTapTempo = "HydraTapTempo";
inline constexpr const char* kMsgTelemetryRequest = "HydraTelemetryRequest";
inline constexpr const char* kMsgTelemetryReply = "HydraTelemetryReply";
inline constexpr const char* kMsgAbState = "HydraAbState";

} // namespace hydra::vst3

#endif /* HYDRA_VST3_PLUGIN_IDS_H */
