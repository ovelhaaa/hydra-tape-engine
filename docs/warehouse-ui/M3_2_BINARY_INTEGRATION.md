# M3.2 — Dynamic VST3 Binary Integration Verification

## 1. Binary Loading Architecture

The Test Bench validates the **actual packaged `HYDRA.vst3` binary** through `PluginModuleLoader` (`src/PluginModuleLoader.cpp`) and `PluginInstance` (`src/PluginInstance.cpp`):

- **Module Load:** Calls `VST3::Hosting::Module::create(bundlePath, error)` against the extracted `.vst3` bundle inside an unrelated temporary directory (`/tmp/clean-hydra-extract` on Linux, `C:\clean-hydra-extract` on Windows) while executing from an unrelated working directory (`/tmp/clean-bench-cwd` / `C:\clean-bench-cwd`). This catches hidden repository-relative font or asset path dependencies.
- **Cross-Platform FUID Matching:** Converts expected 4-word `Steinberg::FUID` constants via `FUID::toTUID()` -> `VST3::UID::fromTUID()` so COM-order Windows and native-order Linux class IDs compare identically without endianness drift.
- **Separated Component & Controller Hosting:** Instantiates `IComponent`, queries `IAudioProcessor`, retrieves controller CID via `getControllerClassId()`, instantiates `IEditController`, attaches `TestBenchComponentHandler`, connects bidirectional `IConnectionPoint` endpoints via `Steinberg::Vst::ConnectionProxy`, and runs initial `IComponent::getState()` -> `IEditController::setComponentState()` synchronization.
- **Real DAW Parameter Delivery:** `TestBenchComponentHandler::performEdit()` records the gesture and queues the edit into a thread-safe pending buffer. `PluginInstance::processBlock()` drains those pending edits into `Steinberg::Vst::ParameterChanges` and delivers them into `IAudioProcessor::process()`, mirroring genuine DAW routing.

## 2. Verified Binary Identity Contract (HYDRA Profile)

| Contract Field | Expected Value | Verification Source |
| :--- | :--- | :--- |
| Manufacturer | `Warehouse Plugins` | `IPluginFactory::info().vendor()` |
| Product Name | `HYDRA` / `HYDRA Magnetic Tape Echo` | `kVstAudioEffectClass` info |
| SubCategories | `Fx\|Delay` | `ClassInfo::subCategoriesString()` |
| Version | `0.3.0-alpha` | `ClassInfo::version()` |
| Processor FUID | `0x5748504C, 0x48594452, 0x4150524F, 0x43303330` | `WHPL/HYDR/APRO/C030` |
| Controller FUID | `0x5748504C, 0x48594452, 0x41435452, 0x4C303330` | `WHPL/HYDR/ACTR/L030` |
| Audio Buses | 1 Stereo In (2 ch) / 1 Stereo Out (2 ch) | `getBusCount`, `getBusInfo`, `setBusArrangements` |
| Precision | `kSample32 = true`, `kSample64 = false` | `canProcessSampleSize` |
| Exposed Parameters | Exactly `39` (`0..28`, `30..37`, `1000`, `1001`) | `IEditController::getParameterCount/Info` |
| Forbidden Host Param | ID `29` (`HYDRA_DSP_PARAM_RESET`) must be absent | Verified explicitly |

## 3. Isolated Sandbox Storage

Before loading the `.vst3` binary, `main.cpp` overrides `XDG_DATA_HOME` (Linux) and `APPDATA` (Windows) to `<outputDir>/isolated_appdata`. Because `HydraUserPresetStore` and `HydraPreferencesStore` honor those standard platform paths, automated tests never read or modify the developer's or CI runner's real user preset library or preferences.

## 4. Execution Status Boundary

- **Verified Locally:** Pure-C++20 `HydraPluginProfile` contract (`39` expected params, forbidden ID `29`, FUIDs, 10 audio & 19 GUI scenarios) via `TestBenchCoreSelfTest` (`g++ -std=c++20 -O2 -Wall -Wextra -Wpedantic -fsanitize=undefined`).
- **Automated in CI (`.github/workflows/warehouse-plugin-test-bench.yml`):** Full dynamic binary load of compiled `HYDRA.vst3` + independent Steinberg `validator` execution on `ubuntu-24.04` and `windows-2022`. *(Pending CI run in GitHub Actions; Steinberg SDK is not installed in the local sandbox.)*
