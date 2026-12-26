# Installing HYDRA on Windows (x64)

**Product:** Warehouse Plugins — HYDRA Magnetic Tape Echo (`0.3.0-beta.1`, VST3)  
**Target Platform:** Windows 10 / Windows 11 (64-bit x64)

---

## Requirements

- **OS:** 64-bit Windows (`x64`). Automated builds and tests are verified on Windows x64 (`windows-2022`).
- **Host:** A 64-bit VST3-compatible DAW (such as REAPER, Ableton Live, Cubase, FL Studio, Studio One, or Bitwig Studio).
- **Runtime:** Built with static MSVC runtime (`/MT`) — **no external Visual C++ Redistributable installation is required**.
- **Fonts:** Barlow and IBM Plex Mono fonts are bundled privately inside `HYDRA.vst3` and do not modify your Windows system fonts.
- **Offline:** Works 100% offline. No account, no online activation, no DRM, no telemetry, and no background services.

---

## Important Beta Notice: Windows SmartScreen

This `0.3.0-beta.1` beta candidate installer is **not yet digitally signed** with an Authenticode code-signing certificate.

When launching `Warehouse-HYDRA-0.3.0-beta.1-Windows-x64-Setup.exe`, Windows Defender SmartScreen may display *"Windows protected your PC"*:

1. Before running the installer, verify its SHA-256 checksum against the companion `.sha256` file:
   ```powershell
   Get-FileHash .\Warehouse-HYDRA-0.3.0-beta.1-Windows-x64-Setup.exe -Algorithm SHA256
   ```
2. If the checksum matches the official beta package, click **More info** and then **Run anyway**.

---

## Option 1: Windows Installer (Recommended)

1. Close any DAW currently using HYDRA.
2. Run `Warehouse-HYDRA-0.3.0-beta.1-Windows-x64-Setup.exe`.
3. Follow the installer wizard. The default destination is:
   ```text
   C:\Program Files\Common Files\VST3\Warehouse Plugins\HYDRA.vst3
   ```
4. Launch your DAW and rescan VST3 plugins.
5. Insert **HYDRA** (under **Warehouse Plugins**) on a stereo audio track.

### Silent Installation (Advanced / Lab / CI Use)
```powershell
.\Warehouse-HYDRA-0.3.0-beta.1-Windows-x64-Setup.exe /VERYSILENT /SUPPRESSMSGBOXES /NORESTART
```

---

## Option 2: Manual ZIP Installation

1. Extract `Warehouse-HYDRA-0.3.0-beta.1-Windows-x64.zip`.
2. Copy the entire `HYDRA.vst3` folder (preserving its internal `Contents\` directory tree) into:
   ```text
   C:\Program Files\Common Files\VST3\Warehouse Plugins\HYDRA.vst3
   ```
   *(If upgrading manually from an earlier version, replace the old `HYDRA.vst3` folder completely so you do not end up with duplicate copies.)*
3. Rescan VST3 plugins in your DAW.

---

## Where Your Presets & Preferences Live

HYDRA keeps your personal data strictly separate from the plugin installation folder:

- **User Presets:** `%APPDATA%\Warehouse Plugins\HYDRA\Presets\`
- **Preferences (UI scale, Mix Lock, Tempo Lock, Tape Animation):** `%APPDATA%\Warehouse Plugins\HYDRA\preferences.json`

---

## Updating & Uninstalling

- **Updating:** Simply run the new installer. It detects your previous HYDRA installation and updates `HYDRA.vst3` cleanly without creating duplicates or touching your presets, preferences, or other Warehouse Plugins.
- **Uninstalling:** Open **Windows Settings → Apps → Installed apps**, find **Warehouse Plugins HYDRA**, and click **Uninstall**.
  - Uninstalling removes **only** HYDRA's plugin bundle and documentation.
  - Your user presets, preferences, and any other Warehouse Plugins remain completely untouched.
