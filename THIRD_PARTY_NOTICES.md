# Third-Party Software & Font Notices — Warehouse Plugins HYDRA

This notice accompanies **Warehouse Plugins — HYDRA Magnetic Tape Echo** (`0.3.0-beta.1`, VST3).  
Full license texts for redistributed components are included in `licenses/` (and inside `HYDRA.vst3/Contents/Resources/licenses/`).

---

## 1. Steinberg VST 3 SDK
- **Version / Tag:** `v3.8.1_build_84` (commit `3cdf9ca5d1f5b1b21e0a86832aa4abe55607bd96`)
- **Upstream:** https://github.com/steinbergmedia/vst3sdk
- **Copyright:** Copyright (c) 2026, Steinberg Media Technologies GmbH
- **License:** MIT License (see `licenses/VST3-SDK-MIT-LICENSE.txt`)
- **Trademark Notice:** VST is a trademark of Steinberg Media Technologies GmbH, registered in Europe and other countries.

## 2. VSTGUI
- **Version / Submodule:** VSTGUI 4.15.1 (`vstgui4`, commit `5db272256172557818b6158cf0bb2c4410bddb25`)
- **Upstream:** https://github.com/steinbergmedia/vstgui
- **Copyright:** Copyright (c) 2019–2022, Steinberg Media Technologies GmbH
- **License:** BSD 3-Clause License (see `licenses/VSTGUI-LICENSE.txt`)

## 3. GeaStack Compiler & C++20 Runtime
- **Package / Version:** `@geastack/compiler@1.0.101`
- **Upstream:** https://github.com/geastack/compiler
- **License:** Apache License, Version 2.0 (see `licenses/GEASTACK-APACHE-2.0.txt`)
- **Usage:** Ahead-of-time TypeScript-to-C++20 compilation of the HYDRA editor and linked C++20 runtime helpers (`gea_runtime.h`, `gea_runtime_builtins.cpp`). No JavaScript engine or WebView runtime is embedded in `HYDRA.vst3`.

## 4. Barlow Font Family
- **Files Bundled:** `Barlow-Medium.ttf`, `Barlow-Bold.ttf`
- **Author / Upstream:** Jeremy Tribby / The Barlow Project Authors (https://github.com/jpt/barlow)
- **Copyright:** Copyright 2017 The Barlow Project Authors
- **License:** SIL Open Font License, Version 1.1 (see `licenses/OFL-Barlow.txt`)

## 5. IBM Plex Mono Font Family
- **Files Bundled:** `IBMPlexMono-Medium.ttf`, `IBMPlexMono-Bold.ttf`
- **Author / Upstream:** IBM Corp. (https://github.com/IBM/plex)
- **Copyright:** Copyright (c) 2017 IBM Corp., with Reserved Font Name `"Plex"`
- **License:** SIL Open Font License, Version 1.1 (see `licenses/OFL-IBMPlex.txt`)

## 6. Dynamically Linked Platform System Libraries (Not Bundled)
`HYDRA.vst3` links dynamically to standard operating-system libraries provided by the host OS (not redistributed inside HYDRA packages):
- **Windows x64:** Windows system DLLs (`KERNEL32`, `USER32`, `GDI32`, `ole32`, `SHELL32`, `SHLWAPI`, `IMM32`, `dwmapi`, `d2d1`, `DWrite`, `d3d11`, `OPENGL32`). The MSVC C/C++ runtime is statically linked (`/MT`).
- **Linux x64:** Host system libraries (`libc`, `libm`, `libstdc++`, `libgcc_s`, `libxcb*`, `libxkbcommon*`, `libcairo`, `libpango*`, `libfontconfig`, `libglib-2.0`, `libgobject-2.0`, and their OS transitive dependencies).
