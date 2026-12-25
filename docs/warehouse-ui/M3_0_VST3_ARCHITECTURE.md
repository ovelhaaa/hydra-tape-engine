# Milestone M3.0 — HYDRA Native VST3 Architecture

**Manufacturer:** Warehouse Plugins  
**Product:** HYDRA — Magnetic Tape Echo  
**Format:** VST3 (`Fx|Delay`, stereo-in / stereo-out, 32-bit float)  
**Version:** `0.3.0-alpha`  
**Pinned SDK:** Official Steinberg `vst3sdk` tag `v3.8.1_build_84` (bundles VSTGUI `4.15.1`, matching M2.1)

---

## 1. Architectural Principles & Hard Boundaries

HYDRA M3.0 delivers an installable native VST3 audio effect without duplicating DSP or UI code:

1. **Zero edits to canonical DSP:** `dsp/core/tape_core.cpp`, `dsp/core/hydra_dsp_c_api.cpp`, and `include/hydra_dsp.h` remain bit-for-bit untouched. The VST3 plugin compiles them directly via the frozen C ABI v1.7 (`hydra_dsp_create_v1_4`, `hydra_dsp_set_param`, `hydra_dsp_process`, transport/tap/reverse diagnostics).
2. **Zero UI rewrite:** The VST3 GUI mounts the exact M2/M2.1 `HydraNativeView` (`ui/native/vstgui/HydraNativeView.cpp`) driven by the GeaStack-generated C++20 `HydraNativeEditor` (`ui/native/common/HydraNativeEditor.cpp`) and `WarehouseVstguiRenderer`. No WebView, CEF, Electron, JUCE, or embedded JS runtime is used.
3. **Complete isolation under `plugins/vst3/`:** The VST3 CMake project is self-contained and optional. Existing root CMake builds, Native/WASM equivalence, ESP32-S3 PlatformIO builds, Web host, and the standalone `ui/native/preview` app continue to build independently.
4. **Strict Steinberg Processor / Controller separation (`kDistributable`):** Audio processing (`HydraProcessor`) and UI/parameter editing (`HydraController` + `HydraVst3Editor`) are registered as separate VST3 component classes communicating only through standard VST3 `IParameterChanges`, `IBStream`, and `IMessage`.

---

## 2. Plugin Identity & Fixed FUIDs

Defined in `plugins/vst3/source/HydraPluginIds.h` and registered in `plugins/vst3/source/HydraPluginFactory.cpp`:

| Property | Value |
|---|---|
| Vendor | `Warehouse Plugins` |
| Product | `HYDRA` (`HYDRA Magnetic Tape Echo`) |
| SubCategories | `Fx\|Delay` |
| Version | `0.3.0-alpha` (`0.3.0.0`) |
| Processor FUID (`kHydraProcessorUID`) | `{0x5748504C, 0x48594452, 0x4150524F, 0x43303330}` (`WHPLHYDRAPROC030`) |
| Controller FUID (`kHydraControllerUID`) | `{0x5748504C, 0x48594452, 0x41435452, 0x4C303330}` (`WHPLHYDRACTRL030`) |
| Component Flags | `Steinberg::Vst::kDistributable` |

These 128-bit FUIDs are permanent across future milestones so DAW projects saved with `0.3.0-alpha` remain loadable by later versions.

---

## 3. Six-Layer Isolated CMake Architecture (`plugins/vst3/CMakeLists.txt`)

```
+-------------------------------------------------------------------------+
| Layer 6: CTest Verification Suites                                      |
|   HydraVst3ParamContractTest, HydraVst3StateCodecTest,                  |
|   HydraVst3DspEquivalenceTest, HydraVst3HostLifecycleTest               |
+-------------------------------------------------------------------------+
| Layer 5: HYDRA.vst3 Bundle Module (smtg_add_vst3plugin)                 |
|   HydraPluginFactory, HydraProcessor, HydraController, HydraVst3Editor  |
|   + HydraVst3.rc (Windows) + Bundled OFL Fonts/Licenses                 |
+-------------------------------------------------------------------------+
| Layer 4: Shared M2/M2.1 Native UI Libraries (reused from ui/native/)    |
|   hydra_vst3_render_common -> hydra_vst3_native_editor                  |
|   hydra_vst3_renderer (VSTGUI 4.15.1) -> hydra_vst3_view                |
+-------------------------------------------------------------------------+
| Layer 3: Build-time GeaStack Codegen (add_custom_command + OBJECT_DEPS) |
|   scripts/generate_hydra_native_ui.mjs -> generated_ui/*                |
+-------------------------------------------------------------------------+
| Layer 2: Pure C++20 VST3 Domain Core (SDK-independent, testable offline)|
|   HydraParameterMapping, HydraStateCodec, HydraDspAdapter               |
+-------------------------------------------------------------------------+
| Layer 1: Canonical C++ DSP Engine (unmodified dsp/core, C ABI v1.7)     |
|   dsp/core/tape_core.cpp + dsp/core/hydra_dsp_c_api.cpp (-ffp-contract) |
+-------------------------------------------------------------------------+
```

### Build Toolchain Parity with M2.1
- **Windows x64:** `clang-cl` + Ninja + `CMP0091 NEW` + static CRT `/MT` (`SMTG_USE_STATIC_CRT=ON`) to eliminate external MSVC runtime DLL dependency conflicts inside DAWs (REAPER, Cubase, Ableton Live).
- **Linux x64:** Clang/GCC + Ninja + `-fPIC` + `-ffp-contract=off` on DSP + `-fsized-deallocation` on Clang GeaStack output + `fontconfig`/`dl` + X11/Cairo/FreeType via `vstgui`.
- **SDK Pinning:** `HYDRA_VST3_SDK_DIR` supports pre-checked-out local/CI copies; otherwise `FetchContent` fetches pinned `v3.8.1_build_84` with examples and host-machine auto-symlinking disabled (`SMTG_CREATE_PLUGIN_LINK=OFF`).

---

## 4. Component Responsibilities

### 4.1 `HydraProcessor` (`plugins/vst3/source/HydraProcessor.{h,cpp}`)
- Subclasses `Steinberg::Vst::AudioEffect`.
- **Bus topology:** One stereo audio input (`Stereo In`, `kStereo`, `kMain`) and one stereo audio output (`Stereo Out`, `kStereo`, `kMain`). Rejects non-stereo bus arrangements cleanly in `setBusArrangements()`.
- **Sample precision:** Explicitly supports `kSample32` only (`canProcessSampleSize()`).
- **Lifecycle:**
  - `setupProcessing()` stores sample rate and max block size; `setActive(true)` prepares `HydraDspAdapter` (preallocating scratch buffers and creating `hydra_dsp_create_v1_4(sr, 4000.0f, 16100.0f)` outside the audio thread).
  - `process(ProcessData&)` handles flush-only parameter-change blocks (`numSamples == 0`), syncs host transport (`ProcessContext`), collects per-block automation events into a fixed stack array (`kMaxSubBlockEvents = 256`), and delegates to `HydraDspAdapter::processBlock()`.
  - `getLatencySamples()` returns `0`; `getTailSamples()` returns `0` when bypassed, `kInfiniteTailSamples` when Freeze is active, or a conservative finite sample estimate computed from delay time, feedback, and spring decay.
- **State:** `getState()` / `setState()` serialize and restore the versioned `HYD3` binary envelope via `HydraStateCodec`.
- **Messaging (`notify`):** Handles `HydraResetBuffer` (atomic pending flag consumed safely), `HydraTapTempo` (atomic counter), and `HydraTelemetryRequest` -> `HydraTelemetryReply` (reads lock-free atomic telemetry snapshot).

### 4.2 `HydraController` (`plugins/vst3/source/HydraController.{h,cpp}`)
- Subclasses `Steinberg::Vst::EditControllerEx1`.
- Registers all **39 exposed VST3 parameters** (`0..28`, `30..37`, `1000`, `1001`) using a custom `HydraVst3Parameter` backed directly by `HydraParameterMapping` for exact normalized/plain conversion, `toString()`, and `fromString()`.
- `setComponentState(IBStream*)` decodes the processor's `HYD3` state and synchronizes all controller parameter values and active preset metadata to any open editor view.
- `setParamNormalized()` updates the parameter model and pushes host-side automation changes to the active `HydraVst3Editor` with an echo guard (`syncingFromHost_`) to prevent feedback loops.
- Implements factory preset recall (`applyFactoryPreset(int32_t)`): pushes all 37 persisted canonical DSP parameters through standard `beginEdit` / `performEdit` / `endEdit` gestures while preserving `bypass` and `tempoSource`.
- Sends `IMessage` triggers (`HydraResetBuffer`, `HydraTapTempo`, `HydraTelemetryRequest`) via `sendMessage()` and routes `HydraTelemetryReply` back to the open `HydraVst3Editor`.

### 4.3 `HydraVst3Editor` (`plugins/vst3/source/HydraVst3Editor.{h,cpp}`)
- Subclasses `Steinberg::Vst::VSTGUIEditor` (from `vstgui_support`).
- **No `VSTGUI::init()` / `VSTGUI::exit()` calls:** Inside a VST3 plugin, Steinberg's `vstgui_support` manages VSTGUI library lifecycle across host/plugin instances; calling `VSTGUI::init/exit` would break multi-instance hosting.
- **Direct reuse of `HydraNativeView`:** Mounts `HydraNativeView` directly into `CFrame` at default logical size `1200 x 760` with aspect-preserving host resize (`canResize() = true`, `checkSizeConstraint()`, `onSize()`, width bounds `720..2400` px).
- **Gesture lifecycle:** Wires `HydraNativeView::Callbacks` directly to `HydraController` (`beginEdit`, `performEdit`, `endEdit`), with guaranteed active-gesture flush in `~HydraNativeView()` and `HydraVst3Editor::close()` so closing a window mid-drag never leaves a DAW automation lane stuck.
- **Linux X11 `IRunLoop` bridge:** Adapts `Steinberg::Linux::IRunLoop` (queried from `plugFrame`) to `VSTGUI::X11::IRunLoop` so VSTGUI timers and X11 file descriptors run natively inside Linux VST3 hosts (e.g. REAPER on Linux).
- **Telemetry timer:** Polls processor transport/BPM/reverse-phase telemetry at `100 ms` (`CVSTGUITimer`) only while the editor is open and not bypassed; stopped cleanly in `close()`.

---

## 5. Minimal Shared Native UI Enhancements (M2.1 Preserved)

Four targeted, backward-compatible enhancements were added to `ui/native/` to support multi-instance VST3 hosting without breaking `HydraNativePreview` or changing `hydra_geastack_entry.ts` (still `42/42` exports):

1. **`ui/native/vstgui/WarehouseVstguiPlatform.h`:** Added `currentModulePath(const void*)`, `currentModuleDir(const void*)`, and `findBundledFontDirectoryForModule(const void*)` (`GetModuleHandleExW(GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS)` on Windows; `dladdr()` on Linux/macOS) probing `../Resources/Fonts` inside `HYDRA.vst3/Contents/`.
2. **`ui/native/vstgui/WarehouseFontCache.cpp`:** Added a process-wide mutex-guarded reference-counted table around Windows `AddFontResourceExW(..., FR_PRIVATE)` / `RemoveFontResourceExW` so closing one HYDRA editor window never unloads bundled `Barlow` or `IBM Plex Mono` fonts while a second plugin instance remains open.
3. **`ui/native/common/HydraNativeEditor.{h,cpp}`:** Added `setPresetMetadata(int32_t presetIndex, bool modified)` and `syncTransportTelemetry(...)` guarded by `#if HYDRA_UI_HAS_DIRECT_COMMAND_STORAGE`.
4. **`ui/native/vstgui/HydraNativeView.{h,cpp}`:** Added host-to-UI sync entry points (`syncParameterFromHost`, `syncBypassFromHost`, `syncTransportTelemetryFromHost`) and guaranteed active pointer gesture completion in `~HydraNativeView()`.

---

## 6. Bundle Layout (`HYDRA.vst3`)

```
HYDRA.vst3/
  Contents/
    x86_64-win/HYDRA.vst3              (Windows x64)
    x86_64-linux/HYDRA.so              (Linux x64)
    Resources/
      Fonts/
        Barlow-{Regular,Medium,SemiBold,Bold}.ttf
        IBMPlexMono-{Regular,Medium,SemiBold,Bold}.ttf
      licenses/
        OFL-Barlow.txt
        OFL-IBMPlexMono.txt
```
