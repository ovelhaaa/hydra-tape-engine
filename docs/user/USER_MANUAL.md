# HYDRA Magnetic Tape Echo — User Manual

**Warehouse Plugins · Version `0.3.0-beta.1` · Stereo VST3 Audio Effect (`Fx | Delay`)**

![HYDRA Magnetic Tape Echo Interface](images/hydra_default_editor.png)

---

## 1. What Is HYDRA?

**HYDRA** is a stereo magnetic tape echo and time-manipulation instrument inspired by classic three-head tape delay machines and extended with reverse playback, dual-tap time/pitch **Warp**, and a spring reverb tank.

Rather than claiming to emulate a single museum specimen, HYDRA is built as a playable studio instrument: it can stay tight and focused for studio slapback and rhythmic guitar echoes, or drift into saturated dub feedback, worn oxide textures, backward swells, and pitch-shifted ambient washes.

---

## 2. Signal Flow Overview

```text
Stereo Input ─► Tape Saturation / Record Coloration ─► Circular Tape Buffer
                    ▲                                         │
                    │                                         ▼
           Feedback Conditioning ◄───────── 3 Playback Heads / Reverse / Warp
           (Tone, Tape Age, Ping-Pong,                        │
            Freeze, Optional Spring)                          ▼
                                                    Echo Level & Dry/Wet Mix ─► Stereo Output
```

- **Dry / Wet & Echo Level:** **MIX** (`dryWet`) blends the dry input with HYDRA's processed tape path (including tape coloration even when Echo is off). **ECHO LVL** (`delayWet`) sets the level of the delayed repeats inside the wet signal.
- **Non-Exclusive Sound-Design Stages:** The five tabs (**ECHO**, **TAPE**, **REVERSE**, **WARP**, **SPRING**) simply organize the controls on the faceplate. You can combine Reverse, Warp, Spring Reverb, and Tape Mechanics simultaneously.

---

## 3. Interface Tour & Controls

### 3.1 Top Header Bar
- **Preset Selector (`<` / Preset Name / `>`):** Step through Factory and User presets, or click the preset name to open the **Preset Browser** overlay. An indicator marks when a preset has been modified.
- **A / B & Copy (`A>B` / `B>A`):** Instant comparison between two complete sound snapshots (saved inside your DAW project, never overwriting your sound preset files).
- **Undo / Redo:** 64-step plugin edit history for knob drags, toggles, head selections, and preset recalls.
- **Settings (Gear Icon):** Opens **Preferences & Scale** (UI Scale `75%`, `90%`, `100%`, `110%`, `125%`, `150%`, **Mix Lock**, **Tempo Lock**, and **Tape Animation** toggle).
- **Bypass:** Global clickless bypass (`10 ms` crossfade) linked to your DAW's standard VST3 bypass parameter.

### 3.2 Tape Transport Bay, Playback Heads & Tempo Panel
- **Animated Tape Transport (Top-Left):** Visualizes tape speed, direction (reverses smoothly in Reverse mode), active playback head indicators (`H1`, `H2`, `H3`), and pauses automatically when frozen, bypassed, or toggled via **REELS: ON/OFF** (or in Settings).
- **Playback Heads (Top-Right):** Toggle any combination of **HEAD 1**, **HEAD 2**, and **HEAD 3** (`7` possible combinations; at least one head remains active), plus **MUSICAL GRID SYNC** (`headsMusical`) to align multi-head spacing to musical tempo ratios.
  - Single head (`H1`, `H2`, or `H3`): clean, focused echoes.
  - Multi-head combinations (`H1+H2`, `H1+H3`, `H2+H3`, `H1+H2+H3`): syncopated, galloping, or dense overlapping repeats.
- **Tempo & Routing Controls (Top-Right):**
  - **TEMPO LOCK (`LOCK`):** Locks tempo settings (`BPM` and `TIME`) when browsing presets.
  - **TAP TEMPO:** Click rhythmically to set the delay tempo manually (`30–300 BPM`) and switch tempo source to Tap Tempo.
  - **PING-PONG (`pingPong`):** Cross-feeds left and right channels so repeats bounce across the stereo field.
  - **FREEZE (`freeze`):** Locks the current contents of the tape buffer into a sustained ambient loop while keeping the dry signal playable over top.

### 3.3 Performance Panel (Bottom-Left)

#### Primary Controls (Top Row)
| Control | Range | Default | Musical Function |
| :--- | :--- | :--- | :--- |
| **TIME** (`delayTimeMs`) | `10–2000 ms` | `500 ms` | Master echo delay time. |
| **FEEDBACK** (`feedback`) | `0–100%` | `40%` | Controls repeat decay and regeneration into the tape loop. High values build lush dub trails and controlled self-oscillation. |
| **MIX** (`dryWet`) | `0–100%` | `50%` | Overall dry/wet blend. Includes a compact **Mix Lock** badge right beside the knob. |
| **TONE** (`tone`) | `0–100%` | `50%` | Shapes repeat brightness — lower values warm and darken echoes; higher values keep repeats crisp and present. |
| **DRIVE** (`drive`) | `0–100%` | `40%` | Input/tape saturation level — adds harmonic warmth, gentle compression, and vintage edge. |

#### Tape Mechanics Sub-Plate (Bottom Row)
| Control | Range | Default | Musical Function |
| :--- | :--- | :--- | :--- |
| **ECHO LVL** (`delayWet`) | `0–100%` | `50%` | Level of the echo repeats relative to the tape-colored path. |
| **SPEED** (`tapeSpeed`) | `0–100%` | `50%` | Virtual tape transport speed affecting bandwidth and tape response. |
| **AGE** (`tapeAge`) | `0–100%` | `40%` | Simulates magnetic oxide aging and high-frequency wear across repeats. |
| **HISS** (`noise`) | `0–100%` | `30%` | Subtle analog tape noise floor. Turn to `0%` for clean modern mixes. |
| **BPM** (`bpm`) | `30–300 BPM` | `120 BPM` | Tempo reference used by rhythmic head sync and rhythmic Reverse divisions. |

### 3.4 Character & Sound-Design Bay (Bottom-Right Tabs)

#### ECHO Tab
- **ECHO RELAY (`delayActive`):** Engages or disengages the delay path while keeping tape preamp/coloration active when desired.
- **GUITAR FOCUS (`guitarFocus`):** Shapes the echo midrange response so repeats sit behind electric guitars without muddying the low end.
- **HEAD ALIGNMENT:** Direct access to **HEAD BUMP** (`0–100%`), **AZIMUTH** (`0–100%`), and **DROPOUT** (`0–40%`), plus live status readouts for **REVERSE**, **WARP**, and **SPRING**.

#### TAPE Tab
- **WOW (`wowDepth`, `0–35%`) & WOW RATE (`wowRate`, `0.1–5.0 Hz`):** Slow pitch drift mimicking capstan/reel eccentricity.
- **FLUTTER (`flutterDepth`, `0–45%`) & FLUT RATE (`flutterRate`, `0.1–20.0 Hz`):** Faster pitch shimmer mimicking tape guide friction and transport ripple.
- **OXIDE & HEAD ALIGNMENT:** **DROPOUT** (`0–40%` momentary oxide level dips), **HEAD BUMP** (`0–100%` low-frequency head resonance punch), and **AZIMUTH** (`0–100%` stereo L/R phase/HF offset).

#### REVERSE Tab
- **REVERSE (`reverse`):** Enables windowed backward tape playback.
- **PITCH SMEAR (`reverseSmear`):** Softens reverse window transitions into smoother ambient swells.
- **TIMING MODE (`reverseMode`):** `RHYTHMIC` (tempo-synchronized reverse slices), `FREE TIME` (free-running window based on TIME), or `LEGACY` (classic window behavior).
- **DIVISION (`reverseDivision`):** Rhythmic slice length when in `RHYTHMIC` mode: `1/1`, `1/2`, `1/4`, `1/8`, `1/16`, `1/4.`, `1/8.`, `1/4T`, `1/8T`.

#### WARP Tab (Accidental Warp)
- **WARP (`warpActive`):** Engages HYDRA's unconventional dual-tap time and pitch manipulation stage.
- **WRP MODE (`warpMode`):** `2-TAP SMOOTH`, `1-TAP SMOOTH`, `1-TAP RAW`, `2-TAP RAW`.
- **WRP SPD (`warpSpeed`, `0.00–2.00x`):** Pitch/playback ratio (`1.00x` is unity; `2.00x` pitches up an octave; `< 1.00x` slows and drops pitch).
- **GRAIN (`warpGrainMs`, `20–400 ms`):** Tap window size — shorter grains sound tighter/granular, longer grains sound smoother and dreamier.
- **STEREO (`warpStereo`, `0–100%`):** Stereo spread between warp taps.
- **WRP FB (`warpFeedback`, `0–100%`):** Feeds warped pitch-shifted audio back into itself for cascading shimmer or pitch-diving trails.

#### SPRING Tab
- **SPRING (`spring`):** Engages the built-in spring reverb tank.
- **DECAY (`springDecay`, `0–100%`):** Length of the spring reverb tail.
- **DAMPING (`springDamping`, `0–100%`):** High-frequency absorption inside the spring tank.
- **SPG MIX (`springMix`, `0–100%`):** Wet level of the spring reverb.

---

## 4. Tempo Sync, Tap Tempo & Host Integration

- **Host Sync (Default):** When your DAW supplies a valid tempo (`ProcessContext`), HYDRA automatically tracks your project BPM (`Tempo Source = Host / Manual`).
- **Tap Tempo:** Clicking the **TAP** button switches `Tempo Source` to `Tap Tempo` and sets BPM from your taps. Switching back to Host Sync or manually adjusting BPM restores DAW/manual control.
- **Automation:** All 39 host-exposed parameters (37 sound parameters + **Bypass** + **Tempo Source**) support DAW automation. The momentary **Reset** action is intentionally excluded from automation so playback never accidentally wipes your tape buffer.

---

## 5. Presets, A/B Comparison, Undo/Redo & Locks

### 5.1 Factory & User Presets
- HYDRA ships with **7 read-only Factory Presets** and supports up to **64 User Presets** stored as portable `.json` files (interoperable with the HYDRA Web demo):
  - **Windows:** `%APPDATA%\Warehouse Plugins\HYDRA\Presets\`
  - **Linux:** `~/.local/share/Warehouse Plugins/HYDRA/Presets/`
- Inside the **Preset Browser**, you can **Search**, **Save**, **Save As**, **Rename**, **Delete** (with confirmation), **Import**, and **Export** portable `.json` presets.

### 5.2 A/B Comparison
- Click **A** or **B** to switch between two independent parameter states.
- Click **A>B** (or **B>A**) to copy the active slot into the other slot before experimenting.
- Both A and B slots are saved with your DAW project, but are excluded from portable sound presets.

### 5.3 Mix Lock & Tempo Lock
- **Mix Lock:** Keeps your current **MIX** (`dryWet`) unchanged when recalling presets (ideal for send buses).
- **Tempo Lock:** Keeps your current **TIME** and **BPM** unchanged when recalling presets (ideal for auditioning tone/character while locked to a song's groove).
- Both lock preferences persist across sessions in `preferences.json`.

### 5.4 Bypass & Delay Tails
- **Global Bypass (`Bypass`):** Clickless `10 ms` crossfade directly to dry input audio.
- **Delay Tails:** HYDRA reports its active echo tail duration to your DAW (`getTailSamples()`), allowing hosts that support VST3 tail reporting to let repeats ring out cleanly during offline bounces and playback stops. When **FREEZE** is active, HYDRA reports an infinite tail.

---

## 6. Interaction Shortcuts

| Action | Gesture / Shortcut |
| :--- | :--- |
| Adjust knob | Vertical drag or mouse wheel |
| Fine adjustment | **Shift + Drag** or **Shift + Wheel** |
| Reset knob to default | **Double-click** knob |
| Direct numeric entry | Click value readout below knob → type number → **Enter** (**Esc** cancels) |
| Undo / Redo (editor focused) | **Ctrl+Z** / **Ctrl+Y** or **Ctrl+Shift+Z** |
| Close open overlay | **Esc** or click outside overlay |
| Resize UI (`75%–150%`) | Settings (gear icon) → select scale preset |

*(HYDRA intentionally does not capture Spacebar so DAW transport Play/Stop always works reliably.)*

---

## 7. Musical Recipes (Starting Points)

### 1. Classic Slapback (Vocals, Rockabilly & Clean Guitar)
*Starting point: Factory preset `Slapback Console`*
- **Heads:** `H1` only
- **TIME:** `115–145 ms` · **FEEDBACK:** `12–18%` · **MIX:** `30–38%` · **ECHO LVL:** `55%`
- **TONE:** `58%` · **DRIVE:** `50%` · **HEAD BUMP:** `45%` · **WOW:** `6%` · **FLUTTER:** `8%`

### 2. Dub Echo (Snare Throws, Reggae Skank & Synth Stabs)
*Starting point: Factory preset `Dub Tri-Head Echo`*
- **Heads:** `H1+H2+H3` · **PING-PONG:** `ON`
- **TIME:** `420–500 ms` · **FEEDBACK:** `62–78%` · **MIX:** `42%` · **ECHO LVL:** `68%`
- **TONE:** `35%` · **DRIVE:** `58%` · **AGE:** `55%` · **SPRING:** `ON` (`DECAY 65%`, `SPG MIX 35%`)
- *Performance tip:* Automate **FEEDBACK** briefly up to `85%` on snare hits, then pull back to `55%`.

### 3. Ambient Tape Wash (Pads, Ambient Guitar & Piano)
- **Heads:** `H2+H3` · **PING-PONG:** `ON` · **SPRING:** `ON` (`DECAY 80%`, `DAMPING 40%`, `SPG MIX 55%`)
- **TIME:** `650 ms` · **FEEDBACK:** `68%` · **MIX:** `55%` · **TONE:** `40%` · **WOW:** `18%`
- *Performance tip:* Engage **FREEZE** on a sustained chord to hold an evolving bed while playing melodies on top.

### 4. Rhythmic Multi-Head Delay (Arpeggios & Funk/Post-Rock Guitar)
- **Heads:** `H1+H3` (or `H1+H2+H3`) · **GRID SYNC:** `ON` · **GTR FOCUS:** `ON`
- **BPM:** Synced to DAW · **FEEDBACK:** `38–48%` · **MIX:** `36%` · **TONE:** `52%` · **PING-PONG:** `ON`

### 5. Worn Tape Texture (Lo-Fi Keys, Drums & Boards-Style Synths)
*Starting point: Factory preset `Worn Oxide Drift`*
- **Heads:** `H1+H3` · **TIME:** `680 ms` · **FEEDBACK:** `54%` · **MIX:** `58%`
- **TONE:** `30%` · **DRIVE:** `66%` · **AGE:** `78%` · **SPEED:** `32%`
- **WOW:** `26%` (`0.55 Hz`) · **FLUTTER:** `28%` · **DROPOUT:** `22%` · **AZIMUTH:** `38%` · **HISS:** `46%`

### 6. Reverse Atmosphere (Cinematic Swells & Experimental Leads)
*Starting point: Factory preset `Reverse Rhythmic 1/4`*
- **REVERSE:** `ON` · **REV MODE:** `RHYTHM` · **REV DIV:** `1/4` (or `1/2` for slower swells) · **SMEAR:** `ON`
- **PING-PONG:** `ON` · **FEEDBACK:** `52%` · **MIX:** `48%` · **ECHO LVL:** `74%`
- *Optional twist:* Enable **WARP** (`2-TAP SMOOTH`, `WRP SPD 2.00x`, `WRP FB 35%`) for backward octave-up clouds.
