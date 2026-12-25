# HYDRA M2.1 — Portable Release Packaging & Smoke Verification

## 1. Windows x64 Portable Archive (`Warehouse-HYDRA-NativePreview-Windows-x64.zip`)

Produced by `scripts/windows/package_windows_preview.ps1` and uploaded by `.github/workflows/native-preview.yml` as artifact **`Warehouse-HYDRA-NativePreview-Windows-x64`** (alongside `.sha256`).

### Archive Layout
```text
Warehouse-HYDRA-NativePreview-Windows-x64/
  HydraNativePreview.exe          # x64 Windows GUI binary, static /MT CRT, embedded .rc + .manifest
  Resources/
    Fonts/
      Barlow-Bold.ttf
      Barlow-Medium.ttf
      IBMPlexMono-Bold.ttf
      IBMPlexMono-Medium.ttf
      OFL-Barlow.txt
      OFL-IBMPlex.txt
  licenses/
    VSTGUI-LICENSE.txt            # Steinberg BSD 3-Clause (VSTGUI 4.15.1)
    OFL-Barlow.txt                # SIL OFL 1.1
    OFL-IBMPlex.txt               # SIL OFL 1.1
    THIRD_PARTY_NOTICES.txt
  README.txt                      # PT-BR + EN quick-start & testing overview
  BUILD_INFO.txt                  # Version 0.2.1, git SHA, clang-cl version, /MT, dumpbin DLL list
```

### Runtime Self-Containment Checks
- `dumpbin /HEADERS`: verifies `8664 machine (x64)` and `Windows GUI` subsystem.
- `dumpbin /DEPENDENTS`: fails the build if any forbidden runtime DLL (`VCRUNTIME*`, `MSVCP*`, `MSVCR*`, `CONCRT*`, `ucrtbase*`, `api-ms-win-crt*`, `libclang*`, `libstdc++*`, `libgcc*`) is linked. Only standard Windows OS DLLs (`KERNEL32`, `USER32`, `GDI32`, `SHELL32`, `OLE32`, `D2D1`, `DWRITE`, etc.) are permitted.
- **No external installer, no VC++ Redistributable required, no OS font installation required.**
- **Unsigned binary notice:** Because commercial Authenticode signing is not enabled in M2.1, Windows SmartScreen may show an "Unknown publisher" prompt on first launch; `README.txt` and `HYDRA_NATIVE_PREVIEW_TESTE_PT_BR.md` explain how to proceed safely.

---

## 2. Linux x64 Portable Archive (`Warehouse-HYDRA-NativePreview-Linux-x64.tar.gz`)

Produced by `scripts/package_linux_preview.sh` and uploaded as artifact **`Warehouse-HYDRA-NativePreview-Linux-x64`** (alongside `.sha256`).

### Archive Layout
```text
Warehouse-HYDRA-NativePreview-Linux-x64/
  HydraNativePreview
  Resources/Fonts/{Barlow-*, IBMPlexMono-*, OFL-*}
  licenses/{VSTGUI-LICENSE.txt, OFL-Barlow.txt, OFL-IBMPlex.txt, THIRD_PARTY_NOTICES.txt}
  README.txt
  BUILD_INFO.txt                  # Includes full `ldd` shared library audit
```

### Linux Shared Library Audit
- Runs `ldd HydraNativePreview` and saves `linux_ldd_audit.txt` inside `Warehouse-HYDRA-Native-Diagnostics`.
- Fails if any library reports `not found` or references the temporary CMake build tree.
- Explicitly documents required desktop system libraries (X11/XCB, Cairo, Fontconfig, FreeType, GTK3/GLib).

---

## 3. Clean-Directory Extracted Smoke Test Protocol

Both `package_windows_preview.ps1 -RunSmokeTest` and `package_linux_preview.sh --run-smoke-test` verify the final compressed archive (not the build directory!) by:

1. Extracting the archive into **two separate temporary directories outside the repo and build tree**:
   - **Spaces path:** `<temp>/HYDRA Native Preview Smoke/`
   - **Portuguese Unicode path:** `<temp>/HYDRA Prévia Ação/`
2. Launching the extracted executable from an **unrelated working directory** (`%TEMP%` on Windows, `/tmp` on Linux) with:
   ```text
   --auto-close-ms 1500 --diag-report <path.json> --screenshot <path.png>
   ```
3. Asserting exit code `0`, non-empty screenshot PNG (`>= 10 KB`), and all structured JSON diagnostic fields:
   - `nativeRuntimeInitialized == true`
   - `windowCreated == true`
   - `editorInitialized == true`
   - `rendererInitialized == true`
   - `firstFrameRendered == true` and `framesRendered >= 1`
   - `commandsSubmitted > 1000` and `invalidCommandCount == 0`
   - `usingBundledSans == true` and `usingBundledMono == true`
   - `shutdownCompleted == true` and `exitStatus == 0`

---

## 4. Verification Status
- `scripts/package_linux_preview.sh`: `bash -n` syntax check **PASS** (Local); full archive + Xvfb smoke run **UNVERIFIED** (pending GitHub Actions push).
- `scripts/windows/package_windows_preview.ps1`: **IMPLEMENTED / UNVERIFIED** (pending GitHub Actions `windows-2022` push).
- License files (`ui/native/resources/licenses/VSTGUI-LICENSE.txt`, `THIRD_PARTY_NOTICES.txt`) and bundled OFL fonts (`ui/native/resources/fonts/`): **PRESENT & VERIFIED** on disk.
