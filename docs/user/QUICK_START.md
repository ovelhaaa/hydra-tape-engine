# HYDRA Magnetic Tape Echo — Quick Start Guide

**Warehouse Plugins · Version `0.3.0-beta.1` (VST3 · Windows x64 & Linux x64)**

Welcome to **HYDRA**, a stereo multi-head magnetic tape echo with three selectable playback heads, analog-inspired tape coloration, mechanical wow and flutter, reverse playback, dual-tap time/pitch Warp, and a built-in spring reverb.

---

## 1. Install & Load HYDRA

- **Windows:** Run `Warehouse-HYDRA-0.3.0-beta.1-Windows-x64-Setup.exe` (or extract the ZIP and copy `HYDRA.vst3` to `C:\Program Files\Common Files\VST3\Warehouse Plugins\HYDRA.vst3`). See **[INSTALL.md](INSTALL.md)** for full details, trusted-channel candidate verification, and legacy alpha migration.
- **Linux:** Extract the archive and run `./install.sh` (or copy `HYDRA.vst3` to `~/.vst3/Warehouse Plugins/HYDRA.vst3`). See **[INSTALL.md](INSTALL.md)** for custom `--dest` usage and legacy alpha migration.
- Open your DAW, run a VST3 plugin scan, and insert **HYDRA** (manufacturer: **Warehouse Plugins**) on a **stereo** audio track or stereo aux/send bus.

## 2. Understanding Tape Mix and Echo Level

- **TAPE MIX** (`dryWet`, VST3 automation name *Texture Mix*) blends your **direct dry input** (`1 - mix`) with HYDRA's **short modulated tape-texture read** (~200 samples with wow/flutter coloration).
- **ECHO LVL** (`delayWet`, VST3 automation name *Echo Level*) controls the level of the **delayed echo repeats** independently of **TAPE MIX**.
- At **`TAPE MIX = 0%`**, your dry signal passes at full level without the short tape texture, while **echo repeats remain audible according to ECHO LVL**.
- At **`TAPE MIX = 100%`**, the original uncolored dry input is removed, **but the short ~200-sample modulated tape-texture signal still remains present alongside the echoes** (except when **WARP** is active, which suppresses the short texture read). On an aux/send bus with `TAPE MIX = 100%` and **Tape Mix Lock** ON, expect tape-colored short texture + echoes rather than a strictly echo-only signal unless Warp is engaged.

**Quick Exploration Starting Points** *(Start from `Init Studio Tape` with processing `ACTIVE` / not bypassed):*
1. **CLEAN SIGNAL WITH TAPE ECHOES:** `Tape Mix: 0%` · `Echo Level: 50%` · `Feedback: 35%` · `Echo Relay: ON` · `Warp: OFF` · `Freeze: OFF`
2. **TAPE COLOR ONLY:** `Tape Mix: 100%` · `Echo Level: 0%` · `Feedback: 0%` · `Echo Relay: OFF` · `Warp: OFF` · `Freeze: OFF`
3. **SUBTLE TAPE AMBIENCE:** `Tape Mix: 35%` · `Echo Level: 20%` · `Feedback: 25%` · `Echo Relay: ON` · `Warp: OFF` · `Freeze: OFF`
4. **HEAVY MAGNETIC ECHO:** `Tape Mix: 85%` · `Echo Level: 70%` · `Feedback: 55%` · `Echo Relay: ON` · `Warp: OFF` · `Freeze: OFF`

---

## 3. Your First 60 Seconds

1. **Play audio through HYDRA** (guitar, synth, keys, drums, or vocals). By default, HYDRA loads **Init Studio Tape** with **ECHO** engaged and Head 3 active at `500 ms`.
2. **Hover over any control (~0.6 s)** to read a compact contextual tooltip explaining what it does — including live notes whenever modes like **WARP**, **GRID SYNC**, **FREEZE**, or **ECHO RELAY** change its behavior.
3. **Choose your playback heads** (`H1`, `H2`, `H3`) inside the dark tape transport window:
   - Click any combination of **H1**, **H2**, and **H3** to build single repeats, rhythmic multi-head grooves, or lush overlapping echoes. (At least one head always stays active.)
4. **Shape the core echo and tape texture** with the top-row knobs and **ECHO LVL**:
   - **TIME** (`10–2000 ms`) — sets the base delay length.
   - **FEEDBACK** (`0–100%`) — controls how many repeats build up and how intensely they saturate the tape loop.
   - **TAPE MIX** (`0–100%`) — blends direct dry input with the short modulated tape-texture read (`0%` = full dry, no short texture; `100%` = no dry pass-through, full short texture).
   - **ECHO LVL** (`0–100%`, bottom-left row) — independently sets the output level of the echo repeats (`0%` = tape coloration/texture only without repeats).
   - **TONE** (`0–100%`) — darkens or brightens the tape output (`50%` is neutral).
   - **DRIVE** (`0–100%`) — pushes signal harder into magnetic tape saturation.
5. **Explore the 5 sound-design tabs** on the bottom-right panel (**ECHO**, **TAPE**, **REVERSE**, **WARP**, **SPRING**):
   - Switching tabs only changes which controls are displayed. Tape Mechanics and Spring Reverb combine freely with Echo, Reverse, or Warp.
   - **Precedence rule:** When **WARP** is active, it **overrides Reverse** (and suppresses the short ~200-sample tape texture read) so Warp and Reverse do not play simultaneously.
6. **Browse the 7 Factory Presets** using the `<` / `>` arrows or by clicking the preset name in the top bar:
   - `Init Studio Tape`
   - `Dub Tri-Head Echo`
   - `Slapback Console`
   - `Worn Oxide Drift`
   - `Reverse Rhythmic 1/4`
   - `Accidental Warp Octave`
   - `Spring Chamber Tails`

---

## 4. Essential Everyday Shortcuts

- **Contextual help:** Hover steadily over any control (~`600 ms`); toggle on/off anytime in **Settings (gear icon) → CONTEXTUAL HELP**.
- **Fine adjustment:** Hold **Shift** while dragging any knob (or scrolling the mouse wheel over a knob).
- **Reset a knob to default:** **Double-click** the **knob** itself.
- **Type an exact numeric value:** **Double-click** the **numeric value readout** below a knob, type a number (e.g., `375` or `120`), and press **Enter** to confirm (or press **Esc** to cancel).
- **Compare two ideas:** Use **A**, **B**, and **A>B / B>A** in the top utility bay.
- **Undo / Redo:** Click the undo/redo buttons or press **Ctrl+Z** / **Ctrl+Y** (**Ctrl+Shift+Z**) while the HYDRA window is focused.
- **Resize the interface:** Click the **Settings (gear)** button in the top-right corner and choose `75%`, `90%`, `100%`, `110%`, `125%`, or `150%`.

For full control descriptions, exact `TAPE MIX`/`ECHO LVL` signal flow, Tap Tempo details, and musical examples, open **[USER_MANUAL.md](USER_MANUAL.md)**. For recovery steps and common questions, see **[TROUBLESHOOTING.md](TROUBLESHOOTING.md)** and **[KNOWN_ISSUES.md](KNOWN_ISSUES.md)**.
