# HYDRA M3.3 — Beta Candidate Preparation & Distribution Results

**Classification:** **`BETA CANDIDATE READY FOR INTERNAL TESTING`**  
*(Not classified as `RELEASE READY`. Public or commercial release remains blocked on manual DAW validation, Authenticode code signing, and maintainer licensing decisions.)*

**Product:** Warehouse Plugins — HYDRA Magnetic Tape Echo (`0.3.0-beta.1`, VST3)  
**Verified Commit SHA (CI Distribution Run `52012521273`):** `1e9857ff9fb8fc4659ace6da75ff6519df078da5`  
**Base Branch:** `main` (`7ce2a8c`, includes PR #79)  
**Pull Request:** `#80` (`feat/hydra-m33-beta-distribution`)  
**Date (UTC):** `2026-12-26`

---

## 1. Executive Summary

Milestone **M3.3** delivers a complete, reproducible, metadata-driven beta distribution infrastructure for **Warehouse Plugins — HYDRA Magnetic Tape Echo (`0.3.0-beta.1`)** across **Windows x64** and **Linux x86_64**, while preserving 100% of the canonical C++17 TapeCore DSP engine, sonic behavior, factory presets, visual identity, immutable VST3 FUIDs, parameter contract, and state/preset formats.

All automated builds, CTest suites (including centralized metadata consistency and cross-version backward compatibility against authentic historical fixtures from commits `4ce8d23` and `7ce2a8c`), Steinberg `validator` checks, isolated Windows Inno Setup 6 and Linux `install.sh`/`uninstall.sh` installation/preservation tests, and extracted-package Warehouse Plugin Test Bench runs (`--perf-matrix`) **passed 100% on both Windows x64 and Linux x64** in GitHub Actions CI.

No tags were created, no GitHub Releases were published, and no packages were uploaded to external distribution services.

---

## 2. Implemented Architecture

1. **Centralized Product Metadata (`plugins/vst3/product.json`):**
   - Single source of truth for commercial identity (`Warehouse Plugins`, `HYDRA`, `Magnetic Tape Echo`), version (`0.3.0-beta.1`, numeric `0.3.0.1`, channel `beta`), VST3 FUIDs, state/preset format versions (`v1`/`v2`), SDK tag (`v3.8.1_build_84`), install paths, and Windows installer `AppId`.
   - Consumed automatically by CMake (`HydraProductMetadata.h.in`, `HydraVst3.rc.in`), C++ plugin factory & parameter reports, Warehouse Plugin Test Bench (`HydraProfile.cpp`), packaging scripts, and Inno Setup 6.
   - Reusable across future Warehouse Plugins (`Duna`, `Morse`, `Apollo`, `LumniVibe`) by supplying each product's `product.json`.
2. **Reusable Distribution Tooling (`scripts/warehouse_dist_manifest.mjs`):**
   - Emits `BUILD_INFO.json` (with full commit SHA, UTC timestamp, platform, architecture, compiler, SDK version, GeaStack version, build config), deterministic `CHECKSUMS.sha256`, and runs strict stage hygiene audits (blocking `.pdb`/`.debug`/`.dbg`, `node_modules`, build paths, or user files from public packages).
3. **Cross-Platform Packaging & Installers:**
   - **Windows x64:** Versioned ZIP (`scripts/windows/package_windows_vst3.ps1`), separate PDB diagnostic symbol archive, Inno Setup 6 x64 installer (`installer/windows/HYDRA.iss`, `scripts/windows/build_installer_windows.ps1`), and isolated automated install/reinstall/upgrade/uninstall/preservation harness (`scripts/windows/test_installer_windows.ps1`).
   - **Linux x86_64:** Versioned `.tar.gz` (`scripts/package_linux_vst3.sh`) with ELF/GLIBC/GLIBCXX dependency auditing, non-root `installer/linux/install.sh` & `uninstall.sh` (dry-run, path validation, space handling, atomic updates, user-data preservation), and isolated sandbox test (`scripts/test_linux_installer.sh`).
4. **Cross-Version Compatibility & Performance Diagnostics:**
   - Authentic historical fixtures generated directly from commits `4ce8d23` (M3.0.1 pre-A/B) and `7ce2a8c` (M3.2.1 with A/B, v2 preset, v1 preferences) + legacy Web v1 preset verified by `HydraVst3CompatibilityTest`.
   - Extended `warehouse-plugin-test-bench` with `--perf-matrix` (44.1/48/96 kHz × 32..1024 samples, 8 DSP scenarios, editor-open vs closed, multi-instance) and hardened Linux X11 display reopen (`PluginEditorHost.cpp` + `-noreset` on `xvfb-run`).
5. **Documentation, Licensing & Beta Kit:**
   - Pre-distribution audit (`docs/release/HYDRA_M33_AUDIT.md`), third-party license audit (`docs/release/THIRD_PARTY_AUDIT.md`), root `THIRD_PARTY_NOTICES.md`, `CHANGELOG.md`, verbatim license texts, English end-user documentation (`docs/user/*` with real captured screenshot), and Beta Tester Kit (`docs/beta/*`).

---

## 3. Files Created & Modified

### Created
- **Metadata & Templates:** `plugins/vst3/product.json`, `plugins/vst3/source/HydraProductMetadata.h.in`, `plugins/vst3/resources/HydraVst3.rc.in`
- **Tests & Historical Fixtures:** `plugins/vst3/tests/HydraVst3MetadataTest.cpp`, `plugins/vst3/tests/HydraVst3CompatibilityTest.cpp`, `plugins/vst3/tests/fixtures/{README.md,m301_4ce8d23_state.hyd3,m321_7ce2a8c_ab_state.hyd3,m321_7ce2a8c_user_preset_v2.json,m321_7ce2a8c_preferences_v1.json,legacy_web_v1_preset.json}`
- **Installers & Distribution Tooling:** `installer/windows/HYDRA.iss`, `installer/linux/{install.sh,uninstall.sh}`, `scripts/{check_product_metadata.mjs,warehouse_dist_manifest.mjs,generate_perf_report.mjs,test_linux_installer.sh}`, `scripts/windows/{build_installer_windows.ps1,test_installer_windows.ps1}`
- **CI Workflow:** `.github/workflows/hydra-beta-distribution.yml`
- **Release Docs & Notices:** `CHANGELOG.md`, `THIRD_PARTY_NOTICES.md`, `ui/native/resources/licenses/{VST3-SDK-MIT-LICENSE.txt,GEASTACK-APACHE-2.0.txt,LICENSE_NOTICE.txt}`, `docs/release/{HYDRA_M33_AUDIT.md,THIRD_PARTY_AUDIT.md,HYDRA_PERFORMANCE_REPORT.md,HYDRA_M33_RESULTS.md}`
- **End-User Docs & Real Screenshot:** `docs/user/{QUICK_START.md,INSTALL_WINDOWS.md,INSTALL_LINUX.md,USER_MANUAL.md,TROUBLESHOOTING.md,KNOWN_ISSUES.md}`, `docs/user/images/hydra_default_editor.png`
- **Beta Tester Kit:** `docs/beta/{BETA_TEST_GUIDE.md,DAW_TEST_MATRIX.md,BUG_REPORT_TEMPLATE.md,FEEDBACK_FORM.md}`

### Modified
- `plugins/vst3/CMakeLists.txt`, `plugins/vst3/source/{HydraPluginIds.h,HydraPluginFactory.cpp,HydraParameterMapping.cpp}` (removed stale static `plugins/vst3/resources/HydraVst3.rc`)
- `tools/warehouse-plugin-test-bench/{CMakeLists.txt,profiles/hydra/HydraProfile.cpp,tests/TestBenchCoreSelfTest.cpp,src/TestBenchTypes.h,src/main.cpp,src/AudioTestRunner.cpp,src/PluginEditorHost.cpp}`
- `scripts/package_linux_vst3.sh`, `scripts/windows/{build_vst3.ps1,package_windows_vst3.ps1}`
- `host/web/warehouse/{WebPresetStore.ts,hydra-warehouse.bundle.js}` (version string aligned to `0.3.0-beta.1`)
- `.github/workflows/{hydra-vst3.yml,warehouse-plugin-test-bench.yml}`

### Untouched (Zero Modifications)
- `dsp/core/*`, `include/hydra_dsp.h`, `src/*`, `lib/*`, `ui/hydra/*`, `ui/warehouse/*`, `package.json`, `package-lock.json`, `tests/fixtures/golden/*`.

---

## 4. Test Results Summary

| Verification Suite | Scope | Environment | Result |
| :--- | :--- | :--- | :---: |
| `node scripts/check_platform_lock.mjs` | Cross-platform npm optional binaries | Local Linux + CI Win/Linux | **PASS** |
| `node scripts/check_product_metadata.mjs` | Version, FUID, schema & cross-file consistency | Local Linux + CI Win/Linux | **PASS** |
| `node scripts/hydra_bench_points.mjs --check` | Editor hit-test coordinate drift guard | Local Linux + CI Win/Linux | **PASS** |
| `npm run test:all` (39 UI/workflow tests) | TypeScript lint, bundle, Web & Warehouse UI | Local Linux + CI | **PASS (39/39)** |
| `npm run test:audio-params` | Canonical DSP C++17 38-param audio validation | Local Linux + CI | **PASS (38/38)** |
| Native VST3 CTests (8 suites) | Metadata, Cross-Version Compat, Param Contract, State Codec, DSP Equivalence (`maxAbsErr=0`), Tempo Sync, User Preset Store, Host Lifecycle | Local Linux + CI Win/Linux | **PASS (8/8)** |
| Steinberg `validator` (built + extracted clean dir + installed bundle) | Official VST3 compliance (47 tests, spaces & Unicode paths on Windows) | Local Linux + CI Win/Linux | **PASS (47/47)** |
| `TestBenchCoreSelfTest` | Pure C++20 Test Bench core self-test | Local Linux + CI Win/Linux | **PASS** |
| Warehouse Plugin Test Bench (`--mode quick --perf-matrix`) on extracted distribution package outside repo | Binary identity, 39 params, 8 real GUI screenshots, interaction round-trip, lifecycle stress, SR/BS matrix, 10 audio scenarios, automation torture, transport, state recall/malformed, offline WAVs, 35 perf benchmarks | Local Linux + CI Win/Linux (`52012521273`) | **PASS (14/14 Win, 14/14 Linux)** |
| Existing Repo CI Workflows (`Core Equivalence`, `ESP32-S3`, `WASM`, `Native Preview`, `Listening Lab`, `HYDRA Native VST3`, `Warehouse Plugin Test Bench`) | Regression check across all prior workflows | GitHub Actions PR #80 | **PASS** |
| Real Commercial DAW Testing (`docs/beta/DAW_TEST_MATRIX.md`) | REAPER, Ableton Live, Cubase, FL Studio, Studio One, Bitwig, Ardour | Manual Desktop Hardware | **NOT TESTED (Pending)** |

---

## 5. Results by Platform (CI Run `52012521273` on `1e9857f`)

### Windows x64 (`windows-2022`, `clang-cl 19.1.5` + Ninja + `/MT`)
- **Build & Static Runtime:** PASS (`dumpbin /DEPENDENTS` confirmed 12 OS system DLLs only; zero VC++ Redistributable DLLs).
- **Separate Debug Symbols:** `HYDRA.pdb` emitted outside `HYDRA.vst3` and packaged separately (`Warehouse-HYDRA-0.3.0-beta.1-Windows-x64-Symbols.zip`). Zero `.pdb` inside public ZIP or installer.
- **ZIP Clean-Directory Smoke:** PASS on both ASCII-with-spaces and Unicode (`HYDRA VST3 Teste Ação`) extraction folders.
- **Inno Setup 6 Installer & Automated Sandbox Verification:** PASS (see Section 7).
- **Extracted-Package Test Bench (`--perf-matrix`):** **14/14 PASS**, 8/8 real Win32 screenshots verified, `0` NaN/Inf.

### Linux x86_64 (`ubuntu-24.04`, `GCC 13.3.0` + Ninja)
- **Build & Dynamic Dependency Audit (`readelf` / `ldd`):** PASS; 0 unresolved libraries; exact measured floors: **`GLIBC >= 2.38`**, **`GLIBCXX >= 3.4.32`**, **`CXXABI >= 1.3.13`**; X11/XCB + Cairo + Pango + Fontconfig dynamically linked.
- **Debug Symbols:** Stripped cleanly by Steinberg SDK Release post-build (`0` `.debug_*` sections in packaged `HYDRA.so`).
- **Tarball & `install.sh` / `uninstall.sh` Sandbox Verification:** PASS (see Section 7).
- **Extracted-Package Test Bench (`--perf-matrix`, Xvfb `-noreset`):** **14/14 PASS**, 8/8 real X11/Cairo screenshots verified (including `16_scale_75` and `19_scale_150`), `0` NaN/Inf.

---

## 6. Generated Distribution Artifacts (CI Run `52012521273`, Commit `1e9857f`)

All artifacts were uploaded solely as **internal GitHub Actions artifacts** (no GitHub Releases, no tags, no external hosting):

| Artifact File | CI Artifact Bundle | Size | SHA-256 |
| :--- | :--- | ---: | :--- |
| `Warehouse-HYDRA-0.3.0-beta.1-Windows-x64.zip` | `Warehouse-HYDRA-Beta-Windows-x64` | 2.6 MB | `b41ab64b53ce9b55f59a4fd3edda4a77d3aaee7e4147ac4cd20b04dd3c794e47` |
| `Warehouse-HYDRA-0.3.0-beta.1-Windows-x64-Setup.exe` | `Warehouse-HYDRA-Beta-Windows-x64` | 3.71 MB | `a6b93efcbb92a2aac5eb1fc811615dbd2f8d274c1ace04484b466b134357bc0c` |
| `Warehouse-HYDRA-0.3.0-beta.1-Windows-x64-Symbols.zip` | `Warehouse-HYDRA-Beta-Windows-x64-Symbols` | 5.8 MB | `3343252f2baa80b4cdf631f9a96fde38ab0e52583c49b4095f5d8d6bde41f617` |
| `Warehouse-HYDRA-0.3.0-beta.1-Linux-x64.tar.gz` | `Warehouse-HYDRA-Beta-Linux-x64` | 1.8 MB | `4c486ac3a7e518373bad07cb3845004ac43afb12a6812d0c676dbc9484c2d019` |
| `HYDRA_PERFORMANCE_REPORT.md` + screenshots + audits | `Warehouse-HYDRA-Beta-Validation-And-Performance` | — | Consolidated internal CI bundle |

---

## 7. Installation & Uninstallation Verification Evidence

### Windows x64 (`scripts/windows/test_installer_windows.ps1`, CI Job `160817997524`)
Executed strictly inside a disposable `%TEMP%\HYDRA Installer Sandbox <guid>` directory with isolated `/DIR=...`, `/SUPPORTDIR=...`, and fake `APPDATA`:
- Clean silent install (`/VERYSILENT /SUPPRESSMSGBOXES /NORESTART /CURRENTUSER`): **PASS** — verified `HYDRA.vst3` binary, all 4 bundled OFL fonts, `BUILD_INFO.json`, `unins000.exe` kept strictly outside `HYDRA.vst3`, and Installed Apps registry entry `Warehouse Plugins HYDRA (0.3.0-beta.1)`.
- Steinberg `validator.exe` on installed `HYDRA.vst3`: **PASS**.
- Reinstallation over same version: **PASS** (1 bundle, zero duplicates).
- Simulated upgrade from previous version: **PASS** (obsolete marker file inside old `HYDRA.vst3` removed cleanly).
- Silent uninstallation (`unins000.exe /VERYSILENT`): **PASS** — `HYDRA.vst3`, support folder, and Uninstall registry key removed completely; fictitious user preset, fictitious `preferences.json`, and fictitious sibling plugin `Duna.vst3` **100% preserved**.

### Linux x86_64 (`scripts/test_linux_installer.sh`, Local & CI Job `160817997910`)
Executed strictly inside a disposable `/tmp/HYDRA Linux Install Sandbox XXXXXX` directory with spaces in `HOME` and isolated `XDG_DATA_HOME`:
- Refusal of invalid destinations (`relative/path`, `/tmp/../tmp/bad`, `/`): **PASS**.
- `install.sh --dry-run`: **PASS** (zero filesystem modifications).
- Clean non-root install to `~/.vst3/Warehouse Plugins/HYDRA.vst3`: **PASS** (checksums verified prior to copy; Steinberg `validator` 47/47 **PASS** on installed bundle).
- Idempotent reinstall / stale-file cleanup on upgrade: **PASS**.
- `uninstall.sh --dry-run` and `uninstall.sh` (including second-run idempotency): **PASS** — removed ONLY `HYDRA.vst3`; fictitious user preset, `preferences.json`, and sibling `Duna.vst3` **100% preserved**.

---

## 8. Performance Summary (Full Matrix in `docs/release/HYDRA_PERFORMANCE_REPORT.md`)

Key highlights from CI Run `52012521273` (`1e9857f`, 48 kHz / 128 samples, 2666.7 µs block budget, `0` NaN/Inf):

| Scenario (48 kHz / 128) | Windows x64 Mean / P99 / Budget % | Linux x64 Mean / P99 / Budget % |
| :--- | ---: | ---: |
| Bypass | 0.19 µs / 0.20 µs / `0.01%` | 0.29 µs / 0.30 µs / `0.01%` |
| Init Preset (Editor Closed) | 24.33 µs / 29.60 µs / `0.91%` | 28.95 µs / 36.57 µs / `1.08%` |
| Init Preset (Editor Open) | 35.75 µs / 402.24 µs / `1.34%` | 29.39 µs / 45.95 µs / `1.10%` |
| Three Heads Active | 27.82 µs / 32.60 µs / `1.04%` | 32.89 µs / 40.63 µs / `1.23%` |
| High Feedback (90%) | 27.84 µs / 32.70 µs / `1.04%` | 33.15 µs / 41.51 µs / `1.24%` |
| Reverse Mode | 27.85 µs / 34.82 µs / `1.04%` | 32.98 µs / 44.98 µs / `1.24%` |
| Warp Mode | 21.63 µs / 27.40 µs / `0.81%` | 24.63 µs / 35.06 µs / `0.92%` |
| Combined Intensive (Editor Closed) | 24.72 µs / 29.80 µs / `0.93%` | 29.11 µs / 37.47 µs / `1.09%` |
| Combined Intensive (Editor Open) | 35.47 µs / 394.55 µs / `1.33%` | 29.74 µs / 46.52 µs / `1.11%` |
| 8 Instances Sequential | 198.64 µs / 241.16 µs / `7.45%` | 230.55 µs / 243.45 µs / `8.65%` |
| 8 Instances Parallel | 152.63 µs / 285.62 µs / `5.72%` | 395.07 µs / 501.69 µs / `14.81%` |

*Disclaimer:* Shared GitHub Actions runner measurements are comparative profiling data, not guaranteed worst-case real-time performance on production DAW hardware. OS RSS measurements do not substitute for dedicated RT heap-allocation hooks (which are verified separately in `HydraVst3DspEquivalenceTest` and `HydraVst3TempoSyncTest`).

---

## 9. License & Third-Party Status

Recorded in `docs/release/THIRD_PARTY_AUDIT.md` and `THIRD_PARTY_NOTICES.md`:
- **Bundled / Linked Third-Party Licenses Verified:** Steinberg VST3 SDK `v3.8.1_build_84` (**MIT**), VSTGUI 4.15.1 (**BSD 3-Clause**), `@geastack/compiler@1.0.101` (**Apache-2.0**), Barlow & IBM Plex Mono fonts (**SIL OFL 1.1**). All required license texts and notices are bundled in packages.
- **Open Pendencies Before Public / Commercial Release:**
  1. Main HYDRA project license / EULA is not yet declared in the repository root.
  2. Visual Studio build-tool licensing tier should be confirmed prior to commercial distribution.
  3. Steinberg VST trademark/logo guidelines apply if official VST branding is displayed externally.
  4. Engineering audit is not a formal legal opinion.

---

## 10. Known Limitations

1. Windows installer and plugin binary are **unsigned** (SmartScreen warnings expected during beta).
2. Linux binary targets **Ubuntu 24.04 LTS x86_64 (`GLIBC >= 2.38`, `GLIBCXX >= 3.4.32`)** and **X11/XCB**; older distros and native Wayland-only sessions (without XWayland) are unsupported/untested.
3. Run `52012521273` produced no separate Linux symbols. The revised pipeline captures DWARF before SDK stripping, checks the binary build ID and requires the diagnostic archive.
4. macOS (AU/VST3 Universal) is out of scope for M3.3.

---

### Follow-up checks on PR #80

The tables above record the original run. Its benchmarks sampled one in 32 timed blocks for NaN/Inf. The revised benchmark checks both channels and process status for every warmup, timed, sequential and parallel block outside the timed interval. See `perf_checked_blocks`, `perf_failed_blocks` and `perf_nan_inf_samples` in the new report.

Both installers require the expected binary and module class IDs before replacing a bundle. Unrecognized folders must be moved aside manually. Regression tests cover foreign destinations and failed upgrades in isolated directories. If an interrupted Windows upgrade leaves a sibling `.upgrade-backup`, preserve it and inspect both directories before retrying. Presets and preferences remain outside the bundle.

## 11. Pending Manual Validation

- Execute `docs/beta/DAW_TEST_MATRIX.md` on physical desktop machines across Windows (REAPER, Ableton Live, Cubase, FL Studio, Studio One, Bitwig Studio) and Linux (REAPER, Bitwig Studio, Ardour).
- Conduct physical interactive Windows Inno Setup wizard test on Windows 10/11 (including UAC prompt, SmartScreen UX, and visual inspection of wizard text).
- Collect structured musical and usability feedback from invited guitarists, keyboardists, and producers using `docs/beta/BETA_TEST_GUIDE.md` and `docs/beta/FEEDBACK_FORM.md`.

---

## 12. Distribution Risks

- **SmartScreen friction:** Unsigned Windows `Setup.exe` may alarm non-technical beta testers unless SHA-256 verification instructions (`INSTALL_WINDOWS.md`) are shared alongside the download.
- **Linux `glibc` compatibility:** Testers on Ubuntu 22.04 LTS or Debian 12 will encounter `GLIBC_2.38 not found` until a lower-glibc build container (e.g., Ubuntu 22.04 / manylinux) is adopted for public Linux releases.
- **Unverified DAW host quirks:** Host-specific quirks (DPI scaling overrides in Cubase/FL Studio, XEmbed focus handling in Ardour/Bitwig) can only be discovered during manual DAW beta testing.

---

## 13. Acceptance Criteria Checklist (Section 17)

- [x] Builds Release Windows and Linux working (`52012521273`).
- [x] Centralized versioning consistent (`plugins/vst3/product.json`, `check_product_metadata.mjs`, `HydraVst3MetadataTest`).
- [x] Packages generated automatically (`Warehouse-HYDRA-0.3.0-beta.1-{Windows-x64.zip,Windows-x64-Setup.exe,Linux-x64.tar.gz}`).
- [x] Windows installer compiled with Inno Setup 6.
- [x] Installation and uninstallation verified automatically in isolated sandboxes on Windows and Linux.
- [x] User presets, preferences, and sibling Warehouse plugins preserved across reinstall, upgrade, and uninstall.
- [x] Final extracted packages passed Steinberg `validator` (47/47).
- [x] Final extracted packages passed Warehouse Plugin Test Bench (14/14 on both Windows & Linux).
- [x] Real screenshots captured and available (`docs/user/images/hydra_default_editor.png` + CI screenshot artifacts).
- [x] Checksums generated and verified (`CHECKSUMS.sha256` + external `.sha256`).
- [x] English end-user documentation suite available (`docs/user/*`).
- [x] Third-party license audit and notices recorded (`docs/release/THIRD_PARTY_AUDIT.md`, `THIRD_PARTY_NOTICES.md`).
- [x] Beta testing kit available (`docs/beta/*`).
- [x] Previous CI workflows continue passing cleanly.
- [x] Zero sonic regressions introduced (`HydraVst3DspEquivalenceTest` `maxAbsErr=0`, `38/38` audio-param validation, zero DSP changes).
- [x] Zero public release / tag / external publishing performed.

---

## 14. Recommendation for Next Stage

1. **Maintainer Review & Merge of PR #80** (after review; no auto-merge).
2. **Controlled Internal Beta Wave (M3.4):** Download the internal CI artifacts from `HYDRA Beta Candidate Distribution & Installer Pipeline`, complete `docs/beta/DAW_TEST_MATRIX.md` across real Windows and Linux DAWs, and gather musical feedback via `docs/beta/FEEDBACK_FORM.md`.
3. **Pre-Public Release Prerequisites:**
   - Adopt an explicit HYDRA license / EULA and complete legal review of `docs/release/THIRD_PARTY_AUDIT.md`.
   - Configure real Windows Authenticode code signing in CI.
   - Evaluate building Linux release binaries in an older `glibc` sysroot (e.g., Ubuntu 22.04) if broader Linux distro compatibility is desired for public release.
