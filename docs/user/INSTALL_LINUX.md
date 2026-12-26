# Installing HYDRA on Linux (x86_64)

**Product:** Warehouse Plugins — HYDRA Magnetic Tape Echo (`0.3.0-beta.1`, VST3)  
**Target Platform:** Linux `x86_64`

---

## Verified Environment & Honest Compatibility Scope

- **Validated Reference System:** Automated builds, Steinberg `validator`, and Warehouse Plugin Test Bench are verified on **Ubuntu 24.04 LTS (`x86_64`)** running **X11/XCB** (`Xvfb`).
- **Display Server:** HYDRA's VST3 GUI uses **X11/XCB window embedding** (`kPlatformTypeX11EmbedWindowID`).
  - **X11 sessions:** Supported and validated under Xvfb.
  - **Wayland sessions:** Native Wayland without XWayland is **not tested or promised** in this beta. On Wayland desktops, your DAW must host VST3 editors via XWayland.
- **System Libraries Required (Audited via `readelf` & `ldd` on `HYDRA.so`):**
  - Core C/C++ runtime floors: **`GLIBC >= 2.38`**, **`GLIBCXX >= 3.4.32`**, **`CXXABI >= 1.3.13`** (`libc.so.6`, `libm.so.6`, `libstdc++.so.6`, `libgcc_s.so.1`).
  - X11/XCB & keyboard (`DT_NEEDED`): `libxcb.so.1`, `libxcb-util.so.1`, `libxcb-cursor.so.0`, `libxcb-xkb.so.1`, `libxkbcommon.so.0`, `libxkbcommon-x11.so.0`.
  - 2D Graphics & Text (`DT_NEEDED`): `libcairo.so.2`, `libpangocairo-1.0.so.0`, `libpangoft2-1.0.so.0`, `libpango-1.0.so.0`, `libfontconfig.so.1`, `libglib-2.0.so.0`, `libgobject-2.0.so.0`.
- **Distribution Portability Notice:** Because this beta binary is compiled on Ubuntu 24.04 LTS and requires `GLIBC_2.38` / `GLIBCXX_3.4.32`, older distributions with older `glibc` or `libstdc++` (such as Ubuntu 20.04/22.04 or Debian 11/12) are **not guaranteed** to load the binary.
- **Fonts:** Barlow and IBM Plex Mono TrueType fonts are bundled inside `HYDRA.vst3/Contents/Resources/Fonts/` and registered privately for the plugin process.
- **Offline:** Works 100% offline. No account, no DRM, no telemetry, and no root privileges required for local installation.

---

## Option 1: Using `install.sh` (Recommended — No `sudo` Required)

1. Extract the release archive:
   ```bash
   tar -xzf Warehouse-HYDRA-0.3.0-beta.1-Linux-x64.tar.gz
   ```
2. Optional — preview the installation without modifying any files:
   ```bash
   ./install.sh --dry-run
   ```
3. Run the installer (installs into `~/.vst3/Warehouse Plugins/HYDRA.vst3`):
   ```bash
   ./install.sh
   ```
   To install into a custom VST3 folder (spaces are handled safely):
   ```bash
   ./install.sh --dest "$HOME/.vst3/Warehouse Plugins"
   ```
4. Open your DAW (REAPER, Bitwig Studio, or Ardour), rescan VST3 plugins, and insert **HYDRA (Warehouse Plugins)** on a stereo track.

---

## Option 2: Manual Installation

1. Extract `Warehouse-HYDRA-0.3.0-beta.1-Linux-x64.tar.gz`.
2. Optional — verify file checksums:
   ```bash
   sha256sum -c CHECKSUMS.sha256
   ```
3. Create the recommended user VST3 folder and copy the complete `HYDRA.vst3` bundle:
   ```bash
   mkdir -p "$HOME/.vst3/Warehouse Plugins"
   cp -a HYDRA.vst3 "$HOME/.vst3/Warehouse Plugins/"
   ```
4. Rescan VST3 plugins in your DAW.

---

## Where Your Presets & Preferences Live

- **User Presets:** `${XDG_DATA_HOME:-$HOME/.local/share}/Warehouse Plugins/HYDRA/Presets/`
- **Preferences:** `${XDG_DATA_HOME:-$HOME/.local/share}/Warehouse Plugins/HYDRA/preferences.json`

---

## Updating & Uninstalling

- **Updating:** Run `./install.sh` from the new archive. It atomically replaces only `HYDRA.vst3`, leaving your user presets, preferences, and other Warehouse Plugins untouched.
- **Uninstalling:**
  ```bash
  ./uninstall.sh --dry-run   # preview first
  ./uninstall.sh             # removes ONLY HYDRA.vst3
  ```
  `uninstall.sh` never recursively deletes `~/.vst3/Warehouse Plugins` and always preserves your user presets, preferences, and any sibling plugins.
