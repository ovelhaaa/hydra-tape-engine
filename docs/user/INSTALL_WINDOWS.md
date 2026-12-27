# Installing HYDRA on Windows (x64)

**Product:** Warehouse Plugins — HYDRA Magnetic Tape Echo (`0.3.0-beta.1`, VST3)  
**Target Platform:** Windows 10 / Windows 11 (64-bit x64)

---

## Requirements

- **OS:** 64-bit Windows (`x64`). Automated builds and tests are verified on Windows x64 (`windows-2022`).
- **Host:** A 64-bit VST3-compatible DAW (such as REAPER, Ableton Live, Cubase, FL Studio, Studio One, or Bitwig Studio).
- **Runtime:** Built with static MSVC runtime (`/MT`) — **no external Visual C++ Redistributable installation is required**.
- **Fonts & Licenses:** Barlow and IBM Plex Mono fonts and all five third-party license texts are bundled privately inside `HYDRA.vst3` (and copied to HYDRA's support folder) without modifying your Windows system fonts.
- **Offline:** Works 100% offline. No account, no online activation, no DRM, no telemetry, and no background services.

---

## Important Security & Beta Candidate Verification (Windows SmartScreen)

This `0.3.0-beta.1` beta candidate installer is **not yet digitally signed** with an Authenticode code-signing certificate. Because `Setup.exe` installs machine-wide into `C:\Program Files\Common Files\VST3\` by default, Windows UAC will request administrator privileges and Windows Defender SmartScreen may display *"Windows protected your PC"*.

**Do NOT bypass SmartScreen based solely on a `.sha256` file downloaded alongside the installer**, and do **not** treat ordinary Pull Request CI artifacts (`HYDRA-PR-Verification-*`) as approved beta releases:

1. Obtain the **maintainer-approved Beta Candidate manifest** (Candidate ID, full 40-character Commit SHA, GitHub Actions Run ID, version, and artifact SHA-256) through a **trusted maintainer channel**.
2. Compute the SHA-256 hash of your downloaded `Warehouse-HYDRA-0.3.0-beta.1-Windows-x64-Setup.exe`:
   ```powershell
   Get-FileHash .\Warehouse-HYDRA-0.3.0-beta.1-Windows-x64-Setup.exe -Algorithm SHA256
   ```
3. Proceed **only** if the hash exactly matches the SHA-256 published by the maintainer for that approved candidate (matching Commit SHA and Run ID). Then click **More info → Run anyway** in SmartScreen if prompted.

---

## Migrating From Legacy Alpha (`C:\Program Files\Common Files\VST3\HYDRA.vst3`)

Earlier manual alpha ZIP builds installed to:
```text
C:\Program Files\Common Files\VST3\HYDRA.vst3
```
Starting in `0.3.0-beta.1`, HYDRA installs to:
```text
C:\Program Files\Common Files\VST3\Warehouse Plugins\HYDRA.vst3
```

Because manual alpha ZIP installs have no Inno Setup registry entry, leaving the old folder in place would expose **duplicate HYDRA VST3 FUIDs** to your DAW.

- **Automatic Detection & Content Verification:** Setup inspects `C:\Program Files\Common Files\VST3\HYDRA.vst3` by validating the binary, immutable HYDRA VST3 FUIDs, absence of symlinks/junctions, and strict bundle layout — never trusting the folder name alone.
- **Verified Legacy Alpha Bundle:**
  - **Interactive install:** Setup informs you of the legacy alpha folder and asks whether to migrate and remove it safely once the new beta bundle is verified (if installation fails, the legacy bundle is restored).
  - **Silent install (`/VERYSILENT`):** Setup **refuses** to overwrite or leave duplicates by default; pass `/MIGRATELEGACY=1` explicitly to authorize safe migration of a verified legacy alpha copy, or remove the legacy folder manually first.
- **Unrecognized or Ambiguous Folder (contains unknown files, foreign binaries, or junctions):**
  - Setup **never** deletes unrecognized or ambiguous folders automatically (even with `/MIGRATELEGACY=1`). It aborts safely so unknown files are preserved and instructs you to inspect and move the folder aside manually before retrying.

---

## Option 1: Windows Installer (Recommended)

1. Close any DAW currently using HYDRA.
2. Verify candidate provenance and SHA-256 as described above, then run `Warehouse-HYDRA-0.3.0-beta.1-Windows-x64-Setup.exe`.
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
If migrating a verified legacy alpha install in silent mode:
```powershell
.\Warehouse-HYDRA-0.3.0-beta.1-Windows-x64-Setup.exe /VERYSILENT /SUPPRESSMSGBOXES /NORESTART /MIGRATELEGACY=1
```

---

## Option 2: Manual ZIP Installation

1. Verify candidate provenance and SHA-256, then extract `Warehouse-HYDRA-0.3.0-beta.1-Windows-x64.zip`.
2. If you previously installed an alpha copy at `C:\Program Files\Common Files\VST3\HYDRA.vst3`, inspect and remove it first so your DAW does not scan duplicate HYDRA FUIDs.
3. Copy the entire `HYDRA.vst3` folder (preserving its internal `Contents\` directory tree) into:
   ```text
   C:\Program Files\Common Files\VST3\Warehouse Plugins\HYDRA.vst3
   ```
   *(If upgrading manually from an earlier version, replace the old `HYDRA.vst3` folder completely so you do not end up with duplicate copies.)*
4. Rescan VST3 plugins in your DAW.

---

## Where Your Presets & Preferences Live

HYDRA keeps your personal data strictly separate from the plugin installation folder:

- **User Presets:** `%APPDATA%\Warehouse Plugins\HYDRA\Presets\`
- **Preferences (UI scale, Mix Lock, Tempo Lock, Tape Animation):** `%APPDATA%\Warehouse Plugins\HYDRA\preferences.json`

---

## Updating & Uninstalling

- **Updating:** Run the new installer. For previous beta/installer installations, Setup detects and updates `HYDRA.vst3` in place with automatic rollback on failure. For manual legacy alpha installations at `C:\Program Files\Common Files\VST3\HYDRA.vst3`, Setup detects the legacy bundle and guides you through safe migration (or manual removal) so duplicate FUIDs are never left behind. Your user presets, preferences, and other Warehouse Plugins remain untouched.
- **Uninstalling:** Open **Windows Settings → Apps → Installed apps**, find **Warehouse Plugins HYDRA**, and click **Uninstall**.
  - Uninstalling removes **only** HYDRA's plugin bundle and documentation.
  - Your user presets, preferences, and any other Warehouse Plugins remain completely untouched.
