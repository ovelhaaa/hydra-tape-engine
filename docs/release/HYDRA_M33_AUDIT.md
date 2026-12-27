# HYDRA M3.3 — Pre-Distribution Technical & Packaging Audit

**Repository:** `ovelhaaa/hydra-tape-engine`  
**Audit Baseline Commit (`main`):** `7ce2a8c739d464f04234808007ba7e8a738afa9e` (includes merged PR #79: *HYDRA M3.2.1 — Verify native VST3 hosting and GUI-driven audio*)  
**Audit Date (UTC):** `2026-12-26`  
**Scope:** Pre-modification baseline inventory for Milestone M3.3 (*Beta Candidate Preparation & Distribution*).

---

## 1. Product Identity, Versioning & VST3 Contract (Verified Facts)

### 1.1 Commercial & Internal Naming
| Field | Current Value | Source (`file:line`) |
| :--- | :--- | :--- |
| Vendor / Manufacturer | `Warehouse Plugins` | `plugins/vst3/source/HydraPluginIds.h:30` |
| Vendor URL | `https://github.com/ovelhaaa/hydra-tape-engine` | `plugins/vst3/source/HydraPluginIds.h:31` |
| Vendor Email | `mailto:plugins@warehouseplugins.audio` | `plugins/vst3/source/HydraPluginIds.h:32` |
| Commercial Product Name | `HYDRA` | `plugins/vst3/source/HydraPluginIds.h:34` |
| Full Display Name / Subtitle | `HYDRA Magnetic Tape Echo` (`Magnetic Tape Echo`) | `plugins/vst3/source/HydraPluginIds.h:35` |
| Internal CMake / Bundle Target | `HYDRA` (`HYDRA.vst3`) | `plugins/vst3/CMakeLists.txt:273` |
| VST3 Controller Class Name | `HYDRA Controller` | `plugins/vst3/source/HydraPluginFactory.cpp:47` |
| VST3 SubCategories | `Fx\|Delay` | `plugins/vst3/source/HydraPluginIds.h:37` |
| Copyright String | `Copyright (c) Warehouse Plugins` | `plugins/vst3/source/HydraPluginIds.h:38`, `plugins/vst3/resources/HydraVst3.rc:24` |

### 1.2 Current Version Strings (Scattered — Pre-M3.3)
Before M3.3, version strings were duplicated across multiple files with no single source of truth:
- `plugins/vst3/CMakeLists.txt:14`: `project(HYDRA_VST3 VERSION 0.3.0 LANGUAGES C CXX)`
- `plugins/vst3/source/HydraPluginIds.h:36,40-43`: `kProductVersion = "0.3.0-alpha"`, numeric `0.3.0.0`
- `plugins/vst3/resources/HydraVst3.rc:4-5,22,27`: `FILEVERSION 0,3,0,0`, `PRODUCTVERSION 0,3,0,0`, `"0.3.0-alpha"`, `VS_FF_PRERELEASE`
- `plugins/vst3/source/HydraParameterMapping.cpp:515`: hardcoded `"pluginVersion": "0.3.0-alpha"`
- `tools/warehouse-plugin-test-bench/profiles/hydra/HydraProfile.cpp:27`: hardcoded `"0.3.0-alpha"`
- `scripts/package_linux_vst3.sh:87,104`: hardcoded `0.3.0-alpha`
- `scripts/windows/package_windows_vst3.ps1:76,110`: hardcoded `0.3.0-alpha`
- `package.json:4`: `"version": "0.1.0"` (root Warehouse UI npm toolkit package; independent of plugin release version)
- **About UI:** Verified that no About screen or version string is rendered inside the GeaStack/VSTGUI editor (`ui/hydra/`). Per M3.3 restrictions, visual identity and main layout remain unchanged.

**Compatibility check for adopting `0.3.0-beta.1`:**
- SemVer progression `0.3.0-alpha` -> `0.3.0-beta.1` preserves major/minor/patch `0.3.0` (`FILEVERSION 0,3,0,1` with `buildNumber = 1`).
- `HydraStateCodec::deserializeState()` (`plugins/vst3/source/HydraStateCodec.cpp`) does **not** reject or gate chunks on `pluginVersion`; it validates `HYD3` container version (`1`) and JSON preset schema version (`1` or `2`). Thus updating `productVersion` to `0.3.0-beta.1` is 100% compatible with existing `0.3.0-alpha` project states and presets.

### 1.3 Fixed VST3 Class IDs / FUIDs (Immutable)
- **Processor FUID (`kHydraProcessorFuid`):** `0x5748504C, 0x48594452, 0x4150524F, 0x43303330` (`"WHPLHYDRAPROC030"`, `plugins/vst3/source/HydraPluginIds.h:20-23`, `HydraPluginFactory.cpp:13-17`)
- **Controller FUID (`kHydraControllerFuid`):** `0x5748504C, 0x48594452, 0x41435452, 0x4C303330` (`"WHPLHYDRACTRL030"`, `plugins/vst3/source/HydraPluginIds.h:25-28`, `HydraPluginFactory.cpp:19-23`)
- **Processor Flags & I/O:** `Steinberg::Vst::kDistributable`, `PClassInfo::kManyInstances`, strictly Stereo-in / Stereo-out (`SpeakerArr::kStereo`), `kSample32` only (`canProcessSampleSize(kSample64) == kResultFalse`).
- **Parameter Contract:** Canonical C ABI v1.7 (`include/hydra_dsp.h`, 38 DSP parameters `0..37`). VST3 exposes **39 host parameters**: IDs `0..28`, `30..37`, `1000` (`bypass`, `kIsBypass`), `1001` (`tempoSource`, `kIsList`: `0=Host/Manual`, `1=Tap Tempo`). ID `29` (`reset`) is strictly excluded from host automation and state persistence (`HydraParameterMapping.h:39-43`).

---

## 2. State, Presets & User Storage Locations (Verified Facts)

### 2.1 State Format Version
- **Binary Envelope:** Magic `"HYD3"`, `kStateContainerVersion = 1` (`plugins/vst3/source/HydraStateCodec.h:39-42`), 16-byte little-endian header (`magic[4]`, `containerVersion`, `payloadByteLength`, IEEE 802.3 `payloadCrc32`), hard payload ceiling `256 KiB` (`kMaxStatePayloadBytes = 256 * 1024`).
  - *Audit note:* `docs/warehouse-ui/M3_0_STATE_SERIALIZATION.md:23` mentions `1 MiB`, while the actual compiled codec enforces `256 KiB` (`HydraStateCodec.h:42`).
- **Inner Payload:** UTF-8 JSON aligned with `host/web/presetSerialization.js` schema `v2` (`kStatePresetSchemaVersion = 2`), with optional `vst3` metadata block (`bypass`, `tempoSource`, `presetIndex`, `presetIsUser`, `presetModified`) and optional M3.1 `ab` comparison slot block (`activeSlot`, `slotA`, `slotB`). M3.0 chunks without `ab` restore cleanly (`hasAbState = false`).

### 2.2 Preset Format Version
- **Portable Sound Presets:** UTF-8 JSON schema `v2` (`kStatePresetSchemaVersion = 2`), compatible with v1 legacy `head1`/`head2`/`head3` migration (`HydraStateCodec.h:63-73,146-157`). Rejects schema versions `< 1` or `> 2`, strips `vst3`, `ab`, and momentary `reset`.
- **Factory Presets:** 7 read-only curated presets (`Init Studio Tape`, `Dub Tri-Head Echo`, `Slapback Console`, `Worn Oxide Drift`, `Reverse Rhythmic 1/4`, `Accidental Warp Octave`, `Spring Chamber Tails`) mirrored 1:1 between `ui/hydra/model/HydraFactoryPresets.ts` and `plugins/vst3/source/HydraParameterMapping.cpp`.
- **User Preset Bank Limit:** Maximum `64` user presets (`kMaxUserPresetCount = 64`).

### 2.3 User Preferences & Presets Paths
Implemented in `plugins/vst3/source/HydraUserPresetStore.cpp:81-103` and `plugins/vst3/source/HydraPreferencesStore.cpp:72-77`:
- **Windows:**
  - User Presets: `%APPDATA%\Warehouse Plugins\HYDRA\Presets\*.json` (fallback `%USERPROFILE%\AppData\Roaming\Warehouse Plugins\HYDRA\Presets\`)
  - User Preferences: `%APPDATA%\Warehouse Plugins\HYDRA\preferences.json` (schema `"version": 1`: `uiScalePercent` in `{75, 90, 100, 110, 125, 150}`, `mixLock`, `tempoLock`, `animationPaused`)
- **Linux:**
  - User Presets: `$XDG_DATA_HOME/Warehouse Plugins/HYDRA/Presets/*.json` (fallback `$HOME/.local/share/Warehouse Plugins/HYDRA/Presets/`)
  - User Preferences: `$XDG_DATA_HOME/Warehouse Plugins/HYDRA/preferences.json` (fallback `$HOME/.local/share/Warehouse Plugins/HYDRA/preferences.json`)

---

## 3. Dependencies, Embedded Graphic Assets & Fonts (Verified Facts)

### 3.1 Static & Build-Time Dependencies Linked Into `HYDRA.vst3`
- **Canonical DSP Core:** `dsp/core/tape_core.cpp`, `dsp/core/hydra_dsp_c_api.cpp` (in-repo C++17, frozen C ABI v1.7, `-ffp-contract=off` / `/fp:precise`).
- **Steinberg VST3 SDK:** Pinned tag `v3.8.1_build_84` (commit `3cdf9ca5d1f5b1b21e0a86832aa4abe55607bd96`), statically linked (`sdk`, `vstgui_support`, `vstgui`). Verified `LICENSE.txt` is **MIT License** (Copyright (c) 2026, Steinberg Media Technologies GmbH).
- **VSTGUI:** Submodule `vstgui4` at commit `5db272256172557818b6158cf0bb2c4410bddb25` (VSTGUI 4.15.1), statically linked. Verified `vstgui4/LICENSE` is **BSD 3-Clause License**.
- **GeaStack Compiler & C++20 Runtime:** `@geastack/compiler@1.0.101` (`package.json:20`, `package-lock.json`). Verified `node_modules/@geastack/compiler/package.json` and `LICENSE` are **Apache-2.0**. Generates `hydra_geastack_entry.cpp`, `gea_runtime.h`, and `gea_runtime_builtins.cpp` compiled statically into `hydra_vst3_native_editor` (zero JS engine or WebView at runtime).
- **Windows MSVC CRT:** Statically linked via `/MT` (`HYDRA_MSVC_STATIC_RUNTIME=ON`, `SMTG_USE_STATIC_CRT=ON`). Zero VC++ Redistributable DLL dependency.

### 3.2 Dynamic Runtime Dependencies (Verified from CI Run `52007909415` on `7ce2a8c`)
- **Windows x64 (`dumpbin /DEPENDENTS HYDRA.vst3`):** 12 standard Windows OS system DLLs only:
  `KERNEL32.dll`, `ole32.dll`, `USER32.dll`, `GDI32.dll`, `SHELL32.dll`, `d2d1.dll`, `DWrite.dll`, `d3d11.dll`, `SHLWAPI.dll`, `IMM32.dll`, `dwmapi.dll`, `OPENGL32.dll`.
- **Linux x64 (`ldd HYDRA.so` on `ubuntu-24.04`):**
  - Core C/C++ runtime: `libc.so.6`, `libm.so.6`, `libstdc++.so.6`, `libgcc_s.so.1`
  - X11/XCB & input: `libxcb.so.1`, `libxcb-util.so.1`, `libxcb-cursor.so.0`, `libxcb-xkb.so.1`, `libxkbcommon.so.0`, `libxkbcommon-x11.so.0` (plus transitive `libX11`, `libXext`, `libXrender`, `libxcb-shm`, `libxcb-render*`, `libxcb-image`)
  - 2D Graphics & Text: `libcairo.so.2`, `libpangocairo-1.0.so.0`, `libpangoft2-1.0.so.0`, `libpango-1.0.so.0`, `libfontconfig.so.1`, `libglib-2.0.so.0`, `libgobject-2.0.so.0` (plus transitive `libfreetype`, `libharfbuzz`, `libpixman-1`, `libpng16`, `libz`, etc.)
  - *Exact `GLIBC`/`GLIBCXX` symbol version requirements will be captured from the Release binary via `readelf --version-info` during M3.3 packaging.*

### 3.3 Embedded Graphic Assets & Bundled Fonts
- **UI Graphics:** 100% procedural vector geometry via `RenderCommandBuffer` (`ui/warehouse/` and `ui/hydra/`). No external PNG/SVG/JPG image assets are loaded by `HYDRA.vst3` at runtime.
- **Bundled Fonts (`HYDRA.vst3/Contents/Resources/Fonts/`):**
  - `Barlow-Medium.ttf`, `Barlow-Bold.ttf` — SIL Open Font License 1.1 (`ui/native/resources/fonts/OFL-Barlow.txt`, Copyright 2017 The Barlow Project Authors)
  - `IBMPlexMono-Medium.ttf`, `IBMPlexMono-Bold.ttf` — SIL Open Font License 1.1 (`ui/native/resources/fonts/OFL-IBMPlex.txt`, Copyright 2017 IBM Corp., Reserved Font Name `"Plex"`)
- **Font Loading (`ui/native/vstgui/WarehouseFontCache.cpp`):**
  - Windows: private per-process registration via `AddFontResourceExW(..., FR_PRIVATE, nullptr)` + `Win32Factory::setResourceBasePath()` (never mutates system font registry).
  - Linux: `LinuxFactory::setResourcePath()` + `FcConfigAppFontAddFile()` into process Fontconfig.

---

## 4. Current Packaging Process & Workflows (Verified Facts)

### 4.1 Existing Packaging Scripts
- `scripts/windows/build_vst3.ps1`: Configures and builds `plugins/vst3` with `clang-cl` + Ninja + `/MT`, runs 6 CTest suites, runs `dumpbin` audit (verifying x64 DLL & zero dynamic CRT), and executes Steinberg `validator.exe`.
- `scripts/windows/package_windows_vst3.ps1`: Stages `HYDRA.vst3`, `licenses/OFL-*.txt`, hardcoded `README.txt` and `BUILD_INFO.txt`, zips `Warehouse-HYDRA-VST3-Windows-x64.zip` + `.sha256`, and runs clean-dir + Unicode-path (`HYDRA VST3 Teste Ação`) validator smoke tests.
- `scripts/package_linux_vst3.sh`: Audits `readelf -h` & `ldd`, runs Steinberg `validator` under `xvfb-run`, stages `HYDRA.vst3`, `licenses/OFL-*.txt`, hardcoded `README.txt` and `BUILD_INFO.txt`, creates `Warehouse-HYDRA-VST3-Linux-x64.tar.gz` + `.sha256`, and runs clean-dir validator smoke test.

### 4.2 Existing CI Workflows Affecting VST3 / UI
- `.github/workflows/hydra-vst3.yml`: Linux (`ubuntu-24.04`) & Windows (`windows-2022`) VST3 build, 6 CTest suites, Steinberg validator, packaging, and consolidated validation logs.
- `.github/workflows/warehouse-plugin-test-bench.yml`: Builds `HYDRA.vst3` and `warehouse-plugin-test-bench`, extracts packaged bundle to a clean directory outside the repo, runs Steinberg validator + Test Bench (`quick` on PR/push; `extended`/`soak` + optional `asan_ubsan` on dispatch), consolidates reports/screenshots/audio/performance + cross-platform visual diff.
- `.github/workflows/warehouse-ui.yml`: Runs `node scripts/check_platform_lock.mjs`, `npm ci`, `npm run test:all`, `npm run test:audio-params`, GeaStack check.
- `.github/workflows/core-equivalence.yml`: Native/WASM DSP equivalence and golden regression tests.

### 4.3 Gaps Identified for M3.3
1. No centralized product metadata file (`plugins/vst3/product.json`); version `0.3.0-alpha` is duplicated in 7 places.
2. Package filenames do not include the version (`Warehouse-HYDRA-VST3-...` instead of `Warehouse-HYDRA-0.3.0-beta.1-...`).
3. Packages lack `QUICK_START.md`, `INSTALL.md`, `CHANGELOG.md`, `KNOWN_ISSUES.md`, `THIRD_PARTY_NOTICES.md`, `LICENSE` / applicable license documentation, machine-readable `BUILD_INFO.json`, and internal `CHECKSUMS.sha256`.
4. No Windows Inno Setup 6 installer (`installer/windows/HYDRA.iss`) or automated clean/upgrade/uninstall/preservation verification.
5. No Linux `install.sh` / `uninstall.sh` scripts with dry-run, path validation, space handling, and user-data preservation.
6. No separate debug symbol artifact handling (Windows `.pdb` / Linux stripped `.debug` symbols).
7. No versioned historical state fixtures from a prior commit to prove true cross-version backward compatibility (only same-version round-trips exist).
8. Root repository lacks a top-level `LICENSE` file (explicit pending decision for maintainer before external/commercial distribution).
9. No user-facing English documentation suite (`docs/user/*`) or external Beta Tester Kit (`docs/beta/*`).

---

## 5. Validation Status & Known Minimum Requirements

### 5.1 Baseline CI Validation Status on `main` (`7ce2a8c`)
| Workflow / Job | Status on `7ce2a8c` | Verified Details |
| :--- | :---: | :--- |
| `HYDRA Native VST3 Plugin CI` (Run `52007909415`) — Linux x64 | **PASS** | 6/6 CTests, `ldd` clean, Steinberg validator 47/47 PASS, clean-dir smoke PASS |
| `HYDRA Native VST3 Plugin CI` (Run `52007909415`) — Windows x64 | **PASS** | 6/6 CTests, `dumpbin` static `/MT` clean, Steinberg validator PASS, Unicode/spaces smoke PASS |
| `Warehouse Plugin Test Bench` (Run `52007909374`) — Windows x64 | **PASS** | 14/14 suites PASS, 8/8 real screenshots, 11 perf benchmarks (`0.70%` budget @ 48k/128) |
| `Warehouse Plugin Test Bench` (Run `52007909374`) — Linux x64 | **FAIL (1/14)** | 13/14 PASS; `gui.screenshots_and_render` failed on `16_scale_75` (`XOpenDisplay(nullptr) failed`) when reopening editor immediately after closing the sole X11 client under `xvfb-run` without `-noreset` (PR #79 run `52006481857` passed 14/14). |
| `Warehouse UI Verification CI` (Run `52007909412`) | **PASS** | Lockfile, lint, build, web tests, Warehouse UI tests PASS |
| `Core Equivalence CI` (Run `52007909380`) | **PASS** | Canonical C++ DSP core & WASM parity PASS |

### 5.2 Actually Verified Minimum Requirements
- **Windows:** Verified in automated CI on **Windows Server 2022 x64** (`windows-2022`, MSVC/clang-cl static `/MT`, Direct2D/DirectWrite/D3D11/OpenGL32 OS DLLs). Compatible in principle with 64-bit Windows 10/11 (x64), but physical Windows 10/11 DAW testing remains pending.
- **Linux:** Verified in automated CI on **Ubuntu 24.04 LTS x86_64** (`ubuntu-24.04`, X11/XCB via Xvfb, Cairo, Pango, Fontconfig).
- **Real Commercial DAWs:** **NOT TESTED** in CI (REAPER, Ableton Live, Cubase, FL Studio, Studio One, Bitwig Studio, Ardour require manual testing on real desktop machines).

---

## 6. Explicit Separation: Verified Facts vs. Limitations vs. Hypotheses

### Verified Facts
- PR #79 is merged on `main` at `7ce2a8c`.
- VST3 SDK `v3.8.1_build_84` is licensed under **MIT** (verified directly in SDK `LICENSE.txt` and submodules); VSTGUI 4.15.1 is **BSD 3-Clause**; `@geastack/compiler@1.0.101` is **Apache-2.0**; Barlow and IBM Plex Mono fonts are **SIL OFL 1.1**.
- `HYDRA.vst3` on Windows links statically to the MSVC runtime (`/MT`) and imports only 12 standard OS DLLs.
- User presets and preferences are strictly isolated under `%APPDATA%\Warehouse Plugins\HYDRA` (Windows) and `$XDG_DATA_HOME/Warehouse Plugins/HYDRA` (Linux).

### Limitations
- **No digital code signing** (Windows Authenticode certificate not configured): unsigned Windows installers and binaries will trigger Windows SmartScreen warnings.
- **No macOS target:** macOS (AU/VST3 Universal) is not implemented or tested in M3.3.
- **Linux Wayland-only sessions:** VST3 plugin GUI uses X11/XCB embedding (`kPlatformTypeX11EmbedWindowID`); native Wayland without XWayland is **not tested or supported** in this beta.
- **Linux distribution portability:** Binary built on Ubuntu 24.04 (`GLIBC 2.39`) will not load on older distributions with lower `GLIBC` versions (e.g., Ubuntu 20.04/22.04 or Debian 11/12) without a dedicated older-sysroot build environment.
- **No repository-level `LICENSE` file:** The project license for HYDRA itself is not declared in a root `LICENSE` file; M3.3 must not invent or alter the main project license without maintainer authorization.

### Hypotheses / Unverified Assumptions (Require Subsequent Testing)
- Windows 10/11 x64 compatibility with real DAW hosts (REAPER, Ableton Live, Cubase, FL Studio, Studio One, Bitwig Studio) is expected based on standard OS DLL imports and Steinberg validator pass, but **not yet verified**.
- Real-time audio performance on shared GitHub Actions runners (`< 1%` budget at 48 kHz/128) is indicative of low DSP overhead, but **not a guarantee** of worst-case latency/jitter on production audio hardware or under host plugin bridging.
- Xvfb server-reset flakiness on Linux Test Bench (`16_scale_75`) is hypothesized to be caused by closing the last X11 client on an Xvfb server running without `-noreset`; adding `-noreset` and a brief display-open retry in `PluginEditorHost.cpp` will be verified locally and in CI.
