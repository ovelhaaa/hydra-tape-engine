# HYDRA M2.1 — Windows x64 Native Build Architecture

## 1. Toolchain Selection (`clang-cl` + Ninja + Visual Studio x64 SDK)

HYDRA's native UI compiles the canonical TypeScript editor (`ui/hydra/` + `ui/warehouse/`) to native C++20 through `@geastack/compiler@1.0.101` (`dynamicFallback: false`). GeaStack's generated runtime (`gea_runtime.h`) relies on Clang/GCC C++20 intrinsics and extensions that raw MSVC `cl.exe` does not compile.

Following the proven Windows toolchain from Warehouse Plugins' **MORSE** (`ovelhaaa/morse`), `ui/native/preview/CMakeLists.txt` enforces:

- **Architecture:** 64-bit x64 (`CMAKE_SIZEOF_VOID_P == 8`).
- **Compiler:** `clang-cl` (LLVM Clang with MSVC ABI compatibility, verified via `CMAKE_CXX_COMPILER_ID STREQUAL "Clang"`).
- **Generator:** `Ninja` (fast parallel builds, clean incremental dependency tracking).
- **Compiler Flags:** `/EHsc /bigobj /fp:precise /clang:-ffp-contract=off /utf-8` plus `NOMINMAX`, `WIN32_LEAN_AND_MEAN`, `UNICODE`, `_UNICODE`.
- **Static MSVC CRT (`/MT`):** Enabled by default via `CMP0091` + `HYDRA_MSVC_STATIC_RUNTIME=ON` (`MultiThreaded$<$<CONFIG:Debug>:Debug>`), applied across all targets including Steinberg VSTGUI 4.15.1.

## 2. PR #75 Incremental Codegen Fix (Cross-Platform)

Two defects existed in PR #75:
1. `CMakeLists.txt` invoked `execute_process()` at configure time, meaning edits to `ui/hydra/*.ts` or `ui/warehouse/*.ts` did not trigger GeaStack regeneration during `cmake --build`.
2. `scripts/generate_hydra_native_ui.mjs` executed `node_modules/.bin/tsc`, which is a POSIX shell script and fails `execFileSync` on Windows.

M2.1 fixes both:
- `ui/native/preview/CMakeLists.txt` uses `add_custom_command(OUTPUT ... DEPENDS ${HYDRA_UI_GEN_DEPENDS})`, marks generated files `GENERATED TRUE`, sets `OBJECT_DEPENDS` on `HydraNativeEditor.cpp` (which `#include`s the generated entry and binding header), and exposes `add_custom_target(hydra_geastack_ui_codegen)`.
- `scripts/generate_hydra_native_ui.mjs` resolves `node_modules/typescript/bin/tsc` and invokes it via `process.execPath` (`node`), working identically on Windows, Linux, and macOS.

## 3. Windows-Specific Runtime Fixes in VSTGUI 4.15.1

### 3.1 `VSTGUI::init(GetModuleHandleW(nullptr))`
In VSTGUI 4.15.1, `Win32Factory::getInstance()` asserts `impl->instance != nullptr`. Passing `nullptr` to `VSTGUI::init()` works on Linux (X11) but crashes headless and test executables on Windows. `ui/native/vstgui/WarehouseVstguiPlatform.h` provides `initVstguiRuntime()` which passes `GetModuleHandleW(nullptr)` on `_WIN32`, used across `HydraNativeHeadless` and all test binaries.

### 3.2 DirectWrite Private Bundled Fonts (`Barlow` & `IBM Plex Mono`)
`AddFontResourceExW(..., FR_PRIVATE)` registers fonts only with GDI, not DirectWrite. Inspecting VSTGUI 4.15.1 (`vstgui/lib/platform/win32/direct2d/d2dfont.cpp` and `win32factory.cpp`) showed that Direct2D/DirectWrite scans `<resourceBasePath>Fonts\*` via `IDWriteFactory5::CreateFontSetBuilder` only when `Win32Factory::setResourceBasePath(pathWithTrailingBackslash)` is called.

`WarehouseFontCache::registerFontDirectory()` now:
1. Normalizes the discovered font directory via UTF-8 ↔ UTF-16 `std::filesystem::path`.
2. Passes the parent `Resources\` base path (with trailing backslash) to `Win32Factory::setResourceBasePath(...)` so DirectWrite loads `Resources\Fonts\*.ttf` privately without requiring OS font installation.
3. Also calls `AddFontResourceExW(..., FR_PRIVATE, nullptr)` as GDI fallback and tracks all handles for clean `RemoveFontResourceExW` teardown.
4. Exposes diagnostic state (`resolvedSansFamily`, `resolvedMonoFamily`, `isUsingBundledSans`, `isUsingBundledMono`, `discoveredFontFiles`) verified automatically by smoke tests.

### 3.3 Per-Monitor V2 DPI, UTF-8 Code Page, `.rc` Metadata & Laptop Sizing
- `ui/native/preview/HydraNativePreview.manifest` declares `PerMonitorV2` DPI awareness, `<activeCodePage>UTF-8</activeCodePage>`, and `<longPathAware>true</longPathAware>`.
- `ui/native/preview/HydraNativePreview.rc` embeds Windows File Properties (`0.2.1`, `Warehouse Plugins`, `HYDRA Magnetic Tape Echo`, `HYDRA Native Graphical Preview`).
- `NativePreviewHost.cpp` queries `SystemParametersInfoW(SPI_GETWORKAREA)` and `GetDpiForSystem()` so 1200×760 scales cleanly onto 1366×768 or 150%-scaled laptops without clipping off-screen.
- `GetModuleFileNameW` uses a dynamically growing UTF-16 buffer for long and non-ASCII paths (e.g., `HYDRA Prévia Ação`).

## 4. Building Locally on Windows x64

Prerequisites: Visual Studio 2022 (Desktop C++ x64 workload), LLVM (`clang-cl`), Ninja, CMake >= 3.25, Node.js 22, Git.

```powershell
npm ci
pwsh -File scripts/windows/build_native_preview.ps1 -BuildDir build-native-win
pwsh -File scripts/windows/package_windows_preview.ps1 -BuildDir build-native-win -RunSmokeTest
```

`build_native_preview.ps1` automatically imports `vcvars64.bat`, configures and builds Release with `/MT`, runs all 5 CTest suites, and runs `dumpbin /HEADERS` + `dumpbin /DEPENDENTS` to fail if any non-system DLL (`VCRUNTIME*`, `MSVCP*`, `ucrtbase*`, `libclang*`) is referenced.

## 5. Verification Status
- **CMake toolchain guards, `.rc`, `.manifest`, `WarehouseVstguiPlatform.h`, `WarehouseFontCache.cpp`, PowerShell build & package scripts:** **IMPLEMENTED**.
- **Windows `clang-cl` compilation, `dumpbin` audit, DirectWrite font verification, and extracted ZIP smoke tests:** **UNVERIFIED locally** (this workspace is Linux without Windows SDK); automated verification executes in `.github/workflows/native-preview.yml` (`windows-native-preview` on `windows-2022`) upon repository push.
