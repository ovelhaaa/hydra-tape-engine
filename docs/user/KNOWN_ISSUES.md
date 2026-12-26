# Known Issues & Beta Limitations — HYDRA `0.3.0-beta.1`

**Warehouse Plugins · Beta Candidate**

This list transparently documents verified limitations and pending items in `0.3.0-beta.1`:

---

## 1. Distribution & Platform Limitations

1. **Unsigned Windows Installer & Binary (SmartScreen):**
   - Windows `Setup.exe` and `HYDRA.vst3` are **not digitally signed** in this beta. Windows Defender SmartScreen will show an unrecognized-app warning until a real Authenticode certificate is configured.
2. **Real Commercial DAW Testing Pending:**
   - Automated testing validates the compiled binaries with Steinberg `validator` and Warehouse Plugin Test Bench on Windows and Linux, but manual end-to-end validation inside commercial DAWs (REAPER, Ableton Live, Cubase, FL Studio, Studio One, Bitwig Studio, Ardour) is **pending** (see `docs/beta/DAW_TEST_MATRIX.md`).
3. **macOS Not Supported Yet:**
   - Only **Windows x64** and **Linux x86_64** VST3 builds are provided in `0.3.0-beta.1`. macOS (VST3 / AU Universal) is not implemented in this milestone.
4. **Linux Distribution & Wayland Scope:**
   - The Linux binary is built and validated on **Ubuntu 24.04 LTS (`x86_64`)** under **X11/XCB**.
   - Older Linux distributions with lower `glibc` versions than Ubuntu 24.04 may fail to load `HYDRA.so`.
   - Native Wayland-only plugin hosting (without XWayland) is **not tested or supported** in this beta.

---

## 2. Functional & Audio Constraints

5. **Stereo-In / Stereo-Out Float32 Only:**
   - HYDRA negotiates stereo-in / stereo-out (`SpeakerArr::kStereo`) and 32-bit float (`kSample32`) audio only. Mono-only bus arrangements and 64-bit (`kSample64`) processing are declined cleanly so DAWs fall back to stereo float32 automatically.
6. **Tempo Source Modes:**
   - VST3 exposes two operational tempo sources: `Host / Manual` and `Tap Tempo`. External VST3 MIDI Clock input is intentionally not advertised as operational in `0.3.0-beta.1`.
7. **User Preset Bank Ceiling:**
   - The built-in User Preset Browser scans up to `64` user presets in the user presets folder.
8. **No Built-In About Dialog:**
   - Version and build provenance are provided via VST3 plugin metadata, Windows file properties, and `BUILD_INFO.json` rather than an in-editor About overlay.

---

## 3. Licensing & Commercial Release Readiness

9. **Controlled Beta Evaluation Only:**
   - `0.3.0-beta.1` is strictly a controlled beta candidate, not a general public or commercial release.
   - A formal main project EULA/license and legal review of commercial release pendencies (documented in `docs/release/THIRD_PARTY_AUDIT.md`) remain open for the maintainer.
