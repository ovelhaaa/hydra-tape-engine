# Changelog — Warehouse Plugins HYDRA

All notable changes to the **HYDRA Magnetic Tape Echo (VST3)** plugin are documented in this file.

## [0.3.0-beta.1] — 2026-12-26 (Beta Candidate — Internal & Controlled Beta Testing)

### Added
- **Centralized Product Metadata (`plugins/vst3/product.json`):** Single source of truth driving CMake, VST3 factory metadata, Windows version resources, Test Bench profiles, packaging manifests, and Windows installer metadata.
- **Versioned Cross-Platform Distribution Packages:**
  - `Warehouse-HYDRA-0.3.0-beta.1-Windows-x64.zip`
  - `Warehouse-HYDRA-0.3.0-beta.1-Windows-x64-Setup.exe` (Inno Setup 6 x64 installer, unsigned beta)
  - `Warehouse-HYDRA-0.3.0-beta.1-Linux-x64.tar.gz` (with local `install.sh` and `uninstall.sh`)
- **Build Provenance & Integrity:** Added `BUILD_INFO.json`, internal `CHECKSUMS.sha256`, external `.sha256` files, and separate diagnostic debug symbol artifacts (excluded from public packages).
- **Cross-Version Compatibility Regression Suite (`HydraVst3CompatibilityTest`):** Verified backward compatibility against authentic binary `HYD3` state chunks and presets generated from prior revisions (`4ce8d23` M3.0.1 and `7ce2a8c` M3.2.1), plus legacy Web v1 preset migration.
- **End-User Documentation & Beta Testing Kit:** Added English Quick Start, Windows/Linux Install guides, User Manual, Troubleshooting, Known Issues, Third-Party Notices/Audit, and Beta Tester Kit (`docs/user/` and `docs/beta/`).
- **Automated Distribution & Installer CI Pipeline (`.github/workflows/hydra-beta-distribution.yml`):** Compiles Windows & Linux x64 Release packages from the same commit, runs Steinberg `validator`, Warehouse Plugin Test Bench, and isolated installer/uninstaller preservation checks.

### Changed
- Bumped distribution version from `0.3.0-alpha` to `0.3.0-beta.1` while preserving immutable VST3 FUIDs, parameter IDs, parameter ordering, `HYD3` state container v1, and portable preset schema v2.
- Hardened Linux Test Bench X11 display reopen handling (`PluginEditorHost.cpp`) against transient Xvfb server reset races.

### Unchanged (Preserved Contracts)
- Canonical C++17 TapeCore DSP engine (C ABI v1.7), coefficients, saturation curves, filters, gains, and sound character remain 100% unmodified.
- All 7 factory presets and the HYDRA industrial hardware visual design remain unmodified.

---

## [0.3.0-alpha] — Prior Engineering Milestones (M3.0 – M3.2.1)

- **M3.2.1 (PR #79):** Native VST3 hosting verification fixes (XEmbed mapping, Cairo XCB teardown, Win32 capture dimensions, host-rejected resize protection, real GUI-driven audio validation).
- **M3.2:** Warehouse Plugin Test Bench — reusable native Steinberg VST3 binary host for automated GUI, audio stability, dense automation, state persistence, offline rendering, and performance benchmarking.
- **M3.1 (PR #78):** Complete VST3 workflow — User Preset Bank (up to 64 presets, Save/Save As/Rename/Delete/Import/Export), A/B comparison slots, 64-step Undo/Redo, Mix Lock, Tempo Lock, inline numeric entry, and persistent UI scaling (75%–150%).
- **M3.0 (PR #77):** Initial native VST3 plugin (`HYDRA.vst3`) built on Steinberg VST3 SDK `v3.8.1_build_84`, VSTGUI 4.15.1, GeaStack C++20 UI codegen, bundled OFL fonts, and canonical C++17 TapeCore DSP.
