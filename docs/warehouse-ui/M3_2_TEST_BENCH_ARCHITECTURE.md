# M3.2 — Warehouse Plugin Test Bench Architecture

## 1. Purpose & Design Philosophy

The **Warehouse Plugin Test Bench** (`tools/warehouse-plugin-test-bench/`) is a reusable, standalone C++20 native **Steinberg VST3 SDK (`v3.8.1_build_84`)** validation host built for **Warehouse Plugins**. Its immediate target is validating the **compiled `HYDRA.vst3` binary** before manual DAW sign-off; its long-term purpose is serving as the shared automated verification harness for every future Warehouse Plugins product.

### Core Architectural Invariants
1. **True Binary Loading Only:** The Test Bench dynamically loads compiled `.vst3` bundles via `VST3::Hosting::Module::create()`. It never links against `plugins/vst3/source/*`, never instantiates `HydraProcessor`/`HydraController` directly, and never substitutes standalone `HydraNativeView` previews for hosted VST3 GUI captures.
2. **Product-Agnostic Host vs. Product Profiles:**
   - `src/` contains 100% generic VST3 hosting, OS GUI window hosting, PNG/WAV writers, percentile/RSS monitoring, and report generation.
   - `profiles/<product>/` supplies product-specific expectations (`PluginProfile` interface): FUIDs, exposed/forbidden parameters, logical UI hit coordinates, palette checks, audio scenarios, and deterministic screenshot scenarios.
3. **Zero External Dependencies Outside Steinberg VST3 SDK & OS APIs:** No DAW dependency, no JUCE, no WebView, no libpng/libsndfile/Chart.js dependencies. PNG writing uses an internal RFC-1950/1951 encoder; WAV writing emits unnormalized IEEE float32 stereo RIFF files; `report.html` is 100% self-contained offline with inline SVG charts and waveform envelopes.
4. **Honest Status Reporting:** Every test emits one of `PASS`, `FAIL`, `WARNING`, `BLOCKED`, or `NOT TESTED`. Unexecuted checks (such as headless GUI without an X11 display, or manual DAW verification) are never reported as `PASS`.

## 2. Directory & Module Map

```
tools/warehouse-plugin-test-bench/
├── CMakeLists.txt                   # Standalone C++20 CMake project (pinned vst3sdk v3.8.1_build_84)
├── README.md                        # CLI & build guide
├── resources/
│   └── testbench.manifest           # Windows UTF-8 activeCodePage manifest for Unicode/spaces paths
├── src/
│   ├── TestBenchTypes.h             # Core data model (TestStatus, RunProfile, Report structs)
│   ├── PluginProfile.h              # Product-agnostic profile interface + registry factory
│   ├── PngWriter.{h,cpp}            # Zero-dep RGBA PNG writer + blank/palette/4-region/diff analyzer
│   ├── WavWriter.{h,cpp}            # Unnormalized float32 stereo WAV + 9 synthetic signals + analyzer
│   ├── PerformanceMonitor.{h,cpp}   # Percentiles (mean/median/P95/P99/P99.9/max) & OS RSS/RAM
│   ├── ReportWriter.{h,cpp}         # report.json, report.md, self-contained Warehouse report.html
│   ├── HostApplication.{h,cpp}      # Steinberg::Vst::IHostApplication ("Warehouse Plugin Test Bench")
│   ├── ComponentHandler.{h,cpp}     # IComponentHandler + IComponentHandler2 + gesture audit + edit queue
│   ├── PluginModuleLoader.{h,cpp}   # Dynamic VST3::Hosting::Module loader & FUID identity verifier
│   ├── PluginInstance.{h,cpp}       # Full IComponent/IAudioProcessor/IEditController/ConnectionProxy host
│   ├── PluginEditorHost.{h,cpp}     # Real Win32 HWND & Linux X11 + Steinberg::Linux::IRunLoop GUI host
│   ├── AudioTestRunner.{h,cpp}      # Sample-rate/block matrix, presets, transport, offline WAV, perf
│   ├── AutomationRunner.{h,cpp}     # 39-param sweeps, collisions, >1024-pt bursts, rapid toggles
│   ├── StateTestRunner.{h,cpp}      # Save/destroy/recreate recall, 100x cycles, isolation, malformed fuzz
│   └── main.cpp                     # CLI, isolated APPDATA/XDG_DATA_HOME sandbox, orchestration
├── profiles/
│   └── hydra/
│       └── HydraProfile.{h,cpp}     # HYDRA FUIDs, 39 params, 10 audio scenarios, 19 GUI scenarios
└── tests/
    └── TestBenchCoreSelfTest.cpp    # Pure C++20 self-test (zero SDK dependency, runnable anywhere)
```

## 3. Run Profiles

| Profile | CLI Flag | Intended Trigger | Scope |
| :--- | :--- | :--- | :--- |
| **Profile A — Quick CI** | `--mode quick` | PR / push | Representative 8 GUI screenshots, 10 editor cycles, 9 block sizes, 44.1–192 kHz, 25 state cycles, 1–8 instances |
| **Profile B — Extended Validation** | `--mode extended` | `workflow_dispatch` | All 19 GUI screenshots, 100 editor cycles, all 16 block sizes (1–4096), 44.1–192 kHz, 100 state cycles, up to 32 instances |
| **Profile C — Soak Test** | `--mode soak` | Manual dispatch only | 500 editor open/close cycles, 250 state recall cycles, 4000-block performance iterations |

## 4. Adding a Future Warehouse Plugins Product

To onboard a second Warehouse Plugins VST3 product:
1. Create `tools/warehouse-plugin-test-bench/profiles/<product>/<Product>Profile.{h,cpp}` implementing `warehouse::testbench::PluginProfile`.
2. Register the profile name in `createPluginProfile()` and `listAvailableProfiles()`.
3. Invoke `warehouse-plugin-test-bench --plugin <Product>.vst3 --profile <product> --mode extended`.

No changes are required in the generic host, GUI windowing layer, audio runners, or report writers.
