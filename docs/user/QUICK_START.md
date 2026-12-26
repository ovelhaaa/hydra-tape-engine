# HYDRA Magnetic Tape Echo — Quick Start Guide

**Warehouse Plugins · Version `0.3.0-beta.1` (VST3 · Windows x64 & Linux x64)**

Welcome to **HYDRA**, a stereo multi-head magnetic tape echo with three selectable playback heads, analog-inspired tape coloration, mechanical wow and flutter, reverse playback, dual-tap time/pitch Warp, and a built-in spring reverb.

---

## 1. Install & Load HYDRA

- **Windows:** Run `Warehouse-HYDRA-0.3.0-beta.1-Windows-x64-Setup.exe` (or extract the ZIP and copy `HYDRA.vst3` to `C:\Program Files\Common Files\VST3\Warehouse Plugins\HYDRA.vst3`). See `INSTALL_WINDOWS.md` for details.
- **Linux:** Extract the archive and run `./install.sh` (or copy `HYDRA.vst3` to `~/.vst3/Warehouse Plugins/HYDRA.vst3`). See `INSTALL_LINUX.md` for details.
- Open your DAW, run a VST3 plugin scan, and insert **HYDRA** (manufacturer: **Warehouse Plugins**) on a **stereo** audio track or stereo aux/send bus.

> **Send / Return Bus Tip:** If you place HYDRA on an aux/send track, turn **MIX** (`dryWet`) up to `100%` and enable **Mix Lock** (the small lock icon next to MIX or in the Settings menu) so switching presets keeps your send 100% wet.

---

## 2. Your First 60 Seconds

1. **Play audio through HYDRA** (guitar, synth, keys, drums, or vocals). By default, HYDRA loads **Init Studio Tape** with **ECHO** engaged and Head 3 active at `500 ms`.
2. **Choose your playback heads** (`H1`, `H2`, `H3`) inside the dark tape transport window:
   - Click any combination of **H1**, **H2**, and **H3** to build single repeats, rhythmic multi-head grooves, or lush overlapping echoes. (At least one head always stays active.)
3. **Shape the core echo** with the five large top-row knobs:
   - **TIME** (`10–2000 ms`) — sets the base delay length.
   - **FEEDBACK** (`0–100%`) — controls how many repeats build up and how intensely they saturate the tape loop.
   - **MIX** (`0–100%`) — blends your dry signal with the tape-colored output.
   - **TONE** (`0–100%`) — darkens or brightens the repeats (`50%` is neutral).
   - **DRIVE** (`0–100%`) — pushes signal harder into magnetic tape saturation.
4. **Explore the 5 sound-design tabs** on the bottom-right panel (**ECHO**, **TAPE**, **REVERSE**, **WARP**, **SPRING**):
   - Switching tabs only changes which controls are displayed — **the stages combine freely**. An amber indicator on each tab shows when that stage is active.
5. **Browse the 7 Factory Presets** using the `<` / `>` arrows or by clicking the preset name in the top bar:
   - `Init Studio Tape`
   - `Dub Tri-Head Echo`
   - `Slapback Console`
   - `Worn Oxide Drift`
   - `Reverse Rhythmic 1/4`
   - `Accidental Warp Octave`
   - `Spring Chamber Tails`

---

## 3. Essential Everyday Shortcuts

- **Fine adjustment:** Hold **Shift** while dragging any knob (or scrolling the mouse wheel over a knob).
- **Reset a knob to default:** **Double-click** the knob.
- **Type an exact value:** Click the numeric readout below a knob, type a number (e.g., `375` or `120`), and press **Enter** (press **Esc** to cancel).
- **Compare two ideas:** Use **A**, **B**, and **A>B / B>A** in the top utility bay.
- **Undo / Redo:** Click the undo/redo buttons or press **Ctrl+Z** / **Ctrl+Y** (**Ctrl+Shift+Z**) while the HYDRA window is focused.
- **Resize the interface:** Click the **Settings (gear)** button in the top-right corner and choose `75%`, `90%`, `100%`, `110%`, `125%`, or `150%`.

For full control descriptions and 6 ready-to-use musical recipes, open **[USER_MANUAL.md](USER_MANUAL.md)**.
