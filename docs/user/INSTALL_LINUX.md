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
- **Fonts & Licenses:** Barlow and IBM Plex Mono TrueType fonts and all five third-party license texts (`OFL-Barlow.txt`, `OFL-IBMPlex.txt`, `VSTGUI-LICENSE.txt`, `VST3-SDK-MIT-LICENSE.txt`, `GEASTACK-APACHE-2.0.txt`) are bundled inside `HYDRA.vst3/Contents/Resources/`.
- **Offline:** Works 100% offline. No account, no DRM, no telemetry, and no root privileges required for local installation.

---

## Before Installing: Verify Beta Candidate Provenance

Pull request CI builds are **development/verification builds**, not approved external beta releases. Before installing a beta archive:
1. Obtain the **Candidate ID**, **full Commit SHA**, **GitHub Actions Run ID**, and **SHA-256** published by the maintainer through a trusted channel.
2. Verify your downloaded archive matches that trusted digest:
   ```bash
   sha256sum Warehouse-HYDRA-0.3.0-beta.1-Linux-x64.tar.gz
   ```
   *(A `.sha256` file downloaded alongside an archive detects transfer corruption, but does not by itself prove maintainer approval.)*

---

## Option 1: Using `install.sh` (Recommended — No `sudo` Required)

1. Close any DAW currently using HYDRA.
2. Extract the release archive:
   ```bash
   tar -xzf Warehouse-HYDRA-0.3.0-beta.1-Linux-x64.tar.gz
   ```
3. Optional — preview the installation without modifying any files:
   ```bash
   ./install.sh --dry-run
   ```
4. Run the installer (default destination: `~/.vst3/Warehouse Plugins/HYDRA.vst3`):
   ```bash
   ./install.sh
   ```
   To install into a custom VST3 folder (spaces are handled safely):
   ```bash
   ./install.sh --dest "/path/to/custom/VST3/Warehouse Plugins"
   ```
   > **Important for `--dest`:** If you install with `--dest`, you **must pass the exact same `--dest` path** when updating or uninstalling later.
5. Open your DAW (REAPER, Bitwig Studio, or Ardour), rescan VST3 plugins, and insert **HYDRA (Warehouse Plugins)** on a stereo track.

---

## Migrating From Legacy Alpha (`~/.vst3/HYDRA.vst3`)

Earlier alpha builds were installed at `~/.vst3/HYDRA.vst3`, whereas `0.3.0-beta.1` installs to `~/.vst3/Warehouse Plugins/HYDRA.vst3`. Leaving both copies on disk exposes **duplicate HYDRA VST3 FUIDs** to your DAW.

- `install.sh` automatically inspects `~/.vst3/HYDRA.vst3` (and `<parent>/HYDRA.vst3` when using a custom `.../Warehouse Plugins` `--dest`) by verifying the binary and immutable VST3 class IDs — never trusting the folder name alone.
- **Verified legacy HYDRA alpha bundle:**
  - In interactive terminals, `install.sh` asks for confirmation before migrating and removing the legacy copy after the new bundle is verified.
  - In non-interactive / scripted runs, pass `--migrate-legacy` to perform transactional migration (rolls back if install fails):
    ```bash
    ./install.sh --migrate-legacy
    ```
  - Or remove the verified alpha bundle manually first before running `./install.sh`.
- **Unrecognized or ambiguous folder (contains unknown files, extra binaries, or symlinks):**
  - `install.sh` **refuses** automatic removal (even with `--migrate-legacy`) to protect unknown files. Inspect and move that folder aside manually before installing.

---

## Option 2: Manual Installation

1. Extract `Warehouse-HYDRA-0.3.0-beta.1-Linux-x64.tar.gz`.
2. Verify internal package checksums:
   ```bash
   sha256sum -c CHECKSUMS.sha256
   ```
3. If you have a previous alpha copy at `~/.vst3/HYDRA.vst3`, remove or move it aside first so your DAW does not scan duplicate FUIDs.
4. Create the recommended user VST3 folder and copy the complete `HYDRA.vst3` bundle:
   ```bash
   mkdir -p "$HOME/.vst3/Warehouse Plugins"
   cp -a HYDRA.vst3 "$HOME/.vst3/Warehouse Plugins/"
   ```
5. Rescan VST3 plugins in your DAW.

---

## Where Your Presets & Preferences Live

- **User Presets:** `${XDG_DATA_HOME:-$HOME/.local/share}/Warehouse Plugins/HYDRA/Presets/`
- **Preferences:** `${XDG_DATA_HOME:-$HOME/.local/share}/Warehouse Plugins/HYDRA/preferences.json`

---

## Updating, Replacement Contract & Uninstalling

- **Shared Locking & Recovery Contract:** `install.sh` and `uninstall.sh` share a per-product, per-destination advisory exclusive lock (`flock`) so concurrent install/update/uninstall invocations never race.
- **Atomic Swap vs Journaled Fallback:**
  - When updating an existing verified HYDRA bundle on Linux filesystems supporting `renameat2(RENAME_EXCHANGE)`, `install.sh` swaps the staged bundle and live bundle in a **single atomic kernel operation** (zero gap where `HYDRA.vst3` is missing).
  - On filesystems where `renameat2(RENAME_EXCHANGE)` is unavailable (e.g., certain network/FUSE mounts), `install.sh` explicitly logs that it is using a **non-atomic journaled backup-and-replace fallback**; if forcibly interrupted (`SIGKILL` / power loss), the next `./install.sh` or `./uninstall.sh` detects the pending backup and recovers cleanly while refusing to delete unrecognized/ambiguous backups.
- **Updating (default destination):**
  ```bash
  ./install.sh
  ```
- **Updating (custom `--dest` installation):**
  ```bash
  ./install.sh --dest "/path/to/custom/VST3/Warehouse Plugins"
  ```
- **Uninstalling (default destination):**
  ```bash
  ./uninstall.sh --dry-run   # preview first
  ./uninstall.sh             # removes ONLY HYDRA.vst3
  ```
- **Uninstalling (custom `--dest` installation — reuse the exact install path):**
  ```bash
  ./uninstall.sh --dest "/path/to/custom/VST3/Warehouse Plugins" --dry-run
  ./uninstall.sh --dest "/path/to/custom/VST3/Warehouse Plugins"
  ```
  `uninstall.sh` never recursively deletes `Warehouse Plugins`, never removes unrecognized or ambiguous folders, and always preserves your user presets, preferences, and any sibling Warehouse Plugins.

Use an owned mode-700 directory for `HYDRA_INSTALL_LOCK_DIR` if overriding the per-user default. Legacy migration starts only after the new installation passes verification. If an interruption leaves a hidden `.HYDRA.vst3.legacy-migrating.*` directory, inspect it and move it outside the scan path before retrying. Both commands preserve such directories for manual review.
