/**
 * HYDRA Magnetic Tape Echo — VST3 Plugin Identity, Unique FUIDs & Constants
 *
 * Manufacturer: Warehouse Plugins
 * Product:      HYDRA
 * Description:  Magnetic Tape Echo
 * Format:       VST3 (Fx | Delay)
 * Version:      0.3.0-alpha
 */

#ifndef HYDRA_VST3_PLUGIN_IDS_H
#define HYDRA_VST3_PLUGIN_IDS_H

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

inline constexpr const char* kVendorName = "Warehouse Plugins";
inline constexpr const char* kVendorUrl = "https://github.com/ovelhaaa/hydra-tape-engine";
inline constexpr const char* kVendorEmail = "mailto:plugins@warehouseplugins.audio";

inline constexpr const char* kProductName = "HYDRA";
inline constexpr const char* kProductFullName = "HYDRA Magnetic Tape Echo";
inline constexpr const char* kProductVersion = "0.3.0-alpha";
inline constexpr const char* kProductSubCategories = "Fx|Delay";
inline constexpr const char* kProductCopyright = "Copyright (c) Warehouse Plugins";

inline constexpr int kVersionMajor = 0;
inline constexpr int kVersionMinor = 3;
inline constexpr int kVersionPatch = 0;
inline constexpr int kVersionBuild = 0;

// VST3 IMessage identifiers between EditController and AudioEffect
inline constexpr const char* kMsgPreset = "HydraPreset";
inline constexpr const char* kMsgResetBuffer = "HydraResetBuffer";
inline constexpr const char* kMsgTapTempo = "HydraTapTempo";
inline constexpr const char* kMsgTelemetryRequest = "HydraTelemetryRequest";
inline constexpr const char* kMsgTelemetryReply = "HydraTelemetryReply";
inline constexpr const char* kMsgAbState = "HydraAbState";

} // namespace hydra::vst3

#endif /* HYDRA_VST3_PLUGIN_IDS_H */
