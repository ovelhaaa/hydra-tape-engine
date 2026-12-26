# HYDRA Magnetic Tape Echo — Troubleshooting

**Warehouse Plugins · Version `0.3.0-beta.1`**

---

## 1. My DAW Does Not See HYDRA After Installing

1. **Confirm the installation path:**
   - **Windows:** `C:\Program Files\Common Files\VST3\Warehouse Plugins\HYDRA.vst3\Contents\x86_64-win\HYDRA.vst3`
   - **Linux:** `~/.vst3/Warehouse Plugins/HYDRA.vst3/Contents/x86_64-linux/HYDRA.so`
2. **Keep the full `.vst3` folder intact:** Do not move only the inner `.vst3`/`.so` file out of `Contents/`; VST3 hosts require the complete bundle structure.
3. **Trigger a full VST3 rescan** (clear cached/blacklisted plugin scan entries if your DAW skipped a previous copy).
4. **Check architecture:** HYDRA is **64-bit (`x64`) only**. 32-bit DAWs or ARM-only hosts without x64 support cannot load it.
5. **Linux only — check missing system libraries:**
   ```bash
   ldd "$HOME/.vst3/Warehouse Plugins/HYDRA.vst3/Contents/x86_64-linux/HYDRA.so" | grep "not found"
   ```
   If any library reports `not found`, install the corresponding XCB/Cairo/Pango/Fontconfig package for your distribution. If `GLIBC_2.38`/`GLIBC_2.39` is reported missing, your Linux distribution's glibc is older than the Ubuntu 24.04 reference build environment.

---

## 2. Windows SmartScreen Warns About an Unrecognized App

- `0.3.0-beta.1` is an **unsigned beta candidate**. Verify the SHA-256 hash against the provided `.sha256` file, then choose **More info → Run anyway** (see `INSTALL_WINDOWS.md`).

---

## 3. HYDRA Loads on a Track, But I Only Hear Dry Signal (No Echo)

1. Check the **BYPASS** button in the top-right header (and your DAW's plugin bypass switch).
2. Open the **ECHO** tab and confirm **ECHO** (`delayActive`) is **ON**.
3. Check **MIX** (`dryWet`) and **ECHO LVL** (`delayWet`) — if either is at `0%`, echoes will be silent.
4. Make sure HYDRA is inserted on a **stereo** track or stereo bus (HYDRA is a stereo-in / stereo-out effect).

---

## 4. Feedback Runs Away or Sounds Too Loud

- Lower **FEEDBACK** (`feedback`) below `75%` or toggle **ECHO ON** / **ECHO RELAY** off briefly to let the repeats settle cleanly.
- If using **WARP**, check **WRP FB** (`warpFeedback`) as well, since Warp feedback stacks with main tape feedback.

---

## 5. Interface Size Is Too Large or Too Small on My Monitor

- Click the **Settings (gear)** icon in the top-right corner of HYDRA and choose a different **UI Scale** (`75%`, `90%`, `100%`, `110%`, `125%`, `150%`).
- If your DAW refuses a window resize request, HYDRA cleanly preserves the current working size without clipping.
- If a saved scale preference ever becomes unusable, delete or edit `preferences.json`:
  - **Windows:** `%APPDATA%\Warehouse Plugins\HYDRA\preferences.json`
  - **Linux:** `~/.local/share/Warehouse Plugins/HYDRA/preferences.json`

---

## 6. Linux: Editor Window Is Blank or Fails to Open

- HYDRA's Linux VST3 GUI uses **X11/XCB embedding** (`kPlatformTypeX11EmbedWindowID`).
- If you are running a **Wayland** desktop session, ensure your DAW runs with **XWayland** support enabled for X11 VST3 plugins (pure Wayland-only embedding is not verified in this beta).

---

## 7. Presets Are Not Appearing or Cannot Be Saved

- Factory presets (`7`) are read-only; use **Save As** to store modified copies in your User Preset bank (maximum `64` user presets).
- Confirm your user account has write permission to:
  - **Windows:** `%APPDATA%\Warehouse Plugins\HYDRA\Presets\`
  - **Linux:** `~/.local/share/Warehouse Plugins/HYDRA/Presets/`
- Corrupted or non-HYDRA `.json` files placed in the `Presets` folder are safely ignored during scan so they never crash your DAW.

---

## 8. Reporting a Bug

Please include your `BUILD_INFO.json` (version and commit SHA), operating system, DAW name/version, sample rate, buffer size, and steps to reproduce using `docs/beta/BUG_REPORT_TEMPLATE.md`.
