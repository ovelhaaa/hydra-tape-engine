# HYDRA Magnetic Tape Echo — User Manual

**Warehouse Plugins · Version `0.3.0-beta.1` · Stereo VST3 Audio Effect (`Fx | Delay`)**

![HYDRA Magnetic Tape Echo Interface](images/hydra_default_editor.png)

---

## 1. What Is HYDRA?

**HYDRA** is a stereo magnetic tape echo and time-manipulation instrument inspired by classic three-head tape delay machines and extended with reverse playback, dual-tap time/pitch **Warp**, and a spring reverb tank.

Rather than claiming to emulate a single museum specimen, HYDRA is built as a playable studio instrument: it can stay tight and focused for studio slapback and rhythmic guitar echoes, or drift into saturated dub feedback, worn oxide textures, backward swells, and pitch-shifted ambient washes.

---

## 2. Signal Flow & Real `MIX` / `ECHO LVL` Architecture

```text
Stereo Input ─► Input Conditioning & Drive ─► Magnetic Saturation ─► Circular Tape Buffer
     │                                               ▲                        │
     │                                               │                        ├──► Short Texture Read (~200 samples + wow/flutter)
     │                                      Feedback Conditioning             │         (suppressed when WARP is ON)
     │                                      (HPF, Drive, Head Bump,           │
     │                                       Gap Loss, Saturation,            └──► Delay Read:
     │                                       Compressor, Ping-Pong)                  • WARP (highest precedence)
     │                                                                               • or REVERSE (when WARP is OFF)
     │                                                                               • or 3 Playback Heads (H1/H2/H3)
     │                                                                                       │
     │                                 tapeSig = (textureSig × textureGain) + (delaySig × delayGain)
     │                                           + Dropout/Gap Loss + Azimuth + Tape Hiss
     │                                           ─► Playback Head EQ (Tone, Head Bump, Gap Loss)
     │                                           ─► Optional Spring Reverb
     │                                                                                       │
     └─────────────────────── (input × dryGain) ──────────────────────────────────────► (+) ─► Output Limiter ─► Stereo Out
```

### 2.1 How `MIX` (`dryWet`) and `ECHO LVL` (`delayWet`) Actually Work
Verified directly against HYDRA's compiled TapeCore DSP (`dsp/core/tape_core.cpp`, `plugins/vst3/source/HydraParameterMapping.cpp`):

- **`textureGain = dryWet / 100`** (`MIX`, host parameter *Texture Mix*)
- **`dryGain = 1 - textureGain`**
- **`delayGain = delayWet / 100`** (`ECHO LVL`, host parameter *Echo Level*)
- **`tapeSig = (textureSig × textureGain) + (delaySig × delayGain)`** (before dropout/azimuth/hiss/playback EQ/spring reverb and output limiting)

Key practical consequences:
1. **`MIX` is NOT a conventional global dry/wet fader over the echoes.** It crossfades between direct uncolored input (`dryGain`) and a **short modulated tape-texture read** (~200 samples, subject to wow/flutter modulation).
2. **`ECHO LVL` independently controls the level of the delayed repeats (`delaySig`).**
3. **`MIX = 0%` does NOT silence echoes.** At `MIX = 0%`, direct dry input passes at `100%` (`dryGain = 1`), the short ~200-sample texture read is off (`textureGain = 0`), and **echo repeats remain audible according to `ECHO LVL`**.
4. **`ECHO LVL = 0%` enables pure tape coloration/texture.** With `ECHO LVL = 0%` and `MIX > 0%` (and Warp off), you can use HYDRA for short-path magnetic tape saturation, wow/flutter, tone, and subtle doubling without direct echo repeat output.
5. **`MIX = 100%` removes direct dry input, NOT the short tape texture.** At `MIX = 100%`, `dryGain = 0` eliminates the uncolored dry signal, **but the short ~200-sample modulated tape texture remains present** unless **WARP** is active (Warp suppresses the short texture read completely).
6. **Aux / Send-Return Bus Guidance:** When placing HYDRA on a stereo aux/send bus with `MIX = 100%` (and **Mix Lock** enabled), remember that in normal and Reverse modes the return still carries the short ~200-sample tape texture alongside the echo repeats — it is **not** a strictly echo-only return. If you want zero short-texture doubling on a direct track, use HYDRA as an insert with `MIX = 0%` and dial repeat level via `ECHO LVL`.
7. **Feedback Routing (Default Compiled Build):** In the default compiled build (approved Phase 7.1 / Phase 6.6 routing), when Warp is off, the feedback loop taps `tapeSig` (which carries the combined texture + delay signal after dropout, azimuth, and hiss, crossfaded toward the Reverse window signal when Reverse is active) through feedback conditioning (`HPF`, drive, head bump, gap loss, phase, staged saturation, and feedback compressor) back into the magnetic record head. When **WARP** is active, Warp uses its own dedicated feedback source (`warpFb`) scaled by `WRP FB` (`warpFeedback`).

### 2.2 Stage Precedence (Reverse vs Warp)
- The five tabs (**ECHO**, **TAPE**, **REVERSE**, **WARP**, **SPRING**) organize controls on the faceplate. Tape Mechanics and Spring Reverb combine freely with Echo, Reverse, or Warp.
- **Warp takes precedence over Reverse:** When **WARP** (`warpActive`) is enabled, HYDRA selects the Warp read and **suppresses both the Reverse playback read and the short ~200-sample texture read**. Reverse and Warp cannot process simultaneously; turning Warp off restores Reverse playback if Reverse is engaged.

---

## 3. Interface Tour & Controls

### 3.1 Top Header Bar
- **Preset Selector (`<` / Preset Name / `>`):** Step through Factory and User presets, or click the preset name to open the **Preset Browser** overlay. An indicator marks when a preset has been modified.
- **A / B & Copy (`A>B` / `B>A`):** Instant comparison between two complete sound snapshots (saved inside your DAW project, never overwriting your sound preset files).
- **Undo / Redo:** 64-step plugin edit history for knob drags, toggles, head selections, and preset recalls.
- **Settings (Gear Icon):** Opens **Preferences & Scale** (UI Scale `75%`, `90%`, `100%`, `110%`, `125%`, `150%`, **Mix Lock**, **Tempo Lock**, and **Tape Animation** toggle).
- **Bypass:** Global clickless bypass (`10 ms` crossfade) linked to your DAW's standard VST3 bypass parameter.

### 3.2 Tape Transport Bay, Playback Heads & Tempo Panel
- **Animated Tape Transport (Top-Left):** Visualizes tape speed, direction (reverses smoothly in Reverse mode when Warp is off), active playback head indicators (`H1`, `H2`, `H3`), and pauses automatically when frozen, bypassed, or toggled via **REELS: ON/OFF** (or in Settings).
- **Playback Heads (Top-Right):** Toggle any combination of **HEAD 1**, **HEAD 2**, and **HEAD 3** (`7` possible combinations; at least one head remains active), plus **MUSICAL GRID SYNC** (`headsMusical`) to align multi-head spacing to musical tempo ratios.
  - Single head (`H1`, `H2`, or `H3`): clean, focused echoes.
  - Multi-head combinations (`H1+H2`, `H1+H3`, `H2+H3`, `H1+H2+H3`): syncopated, galloping, or dense overlapping repeats.
- **Tempo & Routing Controls (Top-Right):**
  - **TEMPO LOCK (`LOCK`):** Locks tempo settings (`BPM` and `TIME`) when browsing presets.
  - **TAP TEMPO (`TAP`):** Sends a tap-tempo event (`30–300 BPM`) to the DSP. Clicking `TAP` does **not** automatically change the host-exposed `Tempo Source` parameter (see Section 4).
  - **PING-PONG (`pingPong`):** Cross-feeds left and right channels so repeats bounce across the stereo field.
  - **FREEZE (`freeze`):** Locks the current contents of the tape buffer into a sustained ambient loop while keeping the dry signal playable over top.

### 3.3 Performance Panel (Bottom-Left)

#### Primary Controls (Top Row)
| Control | Range | Default | Musical Function |
| :--- | :--- | :--- | :--- |
| **TIME** (`delayTimeMs`) | `10–2000 ms` | `500 ms` | Master echo delay time. |
| **FEEDBACK** (`feedback`) | `0–100%` | `40%` | Controls repeat decay and regeneration into the tape loop. High values build lush dub trails and controlled self-oscillation. |
| **MIX** (`dryWet`) | `0–100%` | `50%` | Blends direct dry input (`1 - mix`) with the short modulated tape-texture read (~200 samples; suppressed when Warp is active). Does not mute echoes at `0%`. Includes a compact **Mix Lock** badge beside the knob. |
| **TONE** (`tone`) | `0–100%` | `50%` | Shapes playback brightness — lower values warm and darken the tape output; higher values keep it crisp and present. |
| **DRIVE** (`drive`) | `0–100%` | `40%` | Input/tape saturation level — adds harmonic warmth, gentle compression, and vintage edge. |

#### Tape Mechanics Sub-Plate (Bottom Row)
| Control | Range | Default | Musical Function |
| :--- | :--- | :--- | :--- |
| **ECHO LVL** (`delayWet`) | `0–100%` | `50%` | Independent output level of the echo repeats (`0%` mutes direct echo repeats while preserving short tape texture when `MIX > 0%` and Warp is off). |
| **SPEED** (`tapeSpeed`) | `0–100%` | `50%` | Virtual tape transport speed affecting bandwidth and tape response. |
| **AGE** (`tapeAge`) | `0–100%` | `40%` | Simulates magnetic oxide aging and high-frequency wear across repeats. |
| **HISS** (`noise`) | `0–100%` | `30%` | Subtle analog tape noise floor. Turn to `0%` for clean modern mixes. |
| **BPM** (`bpm`) | `30–300 BPM` | `120 BPM` | Tempo reference used by rhythmic head sync and rhythmic Reverse divisions. |

### 3.4 Character & Sound-Design Bay (Bottom-Right Tabs)

#### ECHO Tab
- **ECHO RELAY (`delayActive`):** Engages or disengages the delay path while keeping tape coloration active when `MIX > 0%` and Warp is off.
- **GUITAR FOCUS (`guitarFocus`):** Shapes the echo midrange response so repeats sit behind electric guitars without muddying the low end.
- **HEAD ALIGNMENT:** Direct access to **HEAD BUMP** (`0–100%`), **AZIMUTH** (`0–100%`), and **DROPOUT** (`0–40%`), plus live status readouts for **REVERSE**, **WARP**, and **SPRING**.

#### TAPE Tab
- **WOW (`wowDepth`, `0–35%`) & WOW RATE (`wowRate`, `0.1–5.0 Hz`):** Slow pitch drift mimicking capstan/reel eccentricity.
- **FLUTTER (`flutterDepth`, `0–45%`) & FLUT RATE (`flutterRate`, `0.1–20.0 Hz`):** Faster pitch shimmer mimicking tape guide friction and transport ripple.
- **OXIDE & HEAD ALIGNMENT:** **DROPOUT** (`0–40%` momentary oxide level dips), **HEAD BUMP** (`0–100%` low-frequency head resonance punch), and **AZIMUTH** (`0–100%` stereo L/R phase/HF offset).

#### REVERSE Tab
- **REVERSE (`reverse`):** Enables windowed backward tape playback (active when **ECHO RELAY** is ON and **WARP** is OFF).
- **PITCH SMEAR (`reverseSmear`):** Softens reverse window transitions into smoother ambient swells.
- **TIMING MODE (`reverseMode`):** `RHYTHMIC` (tempo-synchronized reverse slices), `FREE TIME` (free-running window based on TIME), or `LEGACY` (classic window behavior).
- **DIVISION (`reverseDivision`):** Rhythmic slice length when in `RHYTHMIC` mode: `1/1`, `1/2`, `1/4`, `1/8`, `1/16`, `1/4.`, `1/8.`, `1/4T`, `1/8T`.

#### WARP Tab (Accidental Warp)
- **WARP (`warpActive`):** Engages HYDRA's dual-tap time and pitch manipulation stage. **Overrides Reverse and suppresses the short ~200-sample tape texture read while active.**
- **WRP MODE (`warpMode`):** `2-TAP SMOOTH`, `1-TAP SMOOTH`, `1-TAP RAW`, `2-TAP RAW`.
- **WRP SPD (`warpSpeed`, `0.00–2.00x`):** Pitch/playback ratio (`1.00x` is unity; `2.00x` pitches up an octave; `< 1.00x` slows and drops pitch).
- **GRAIN (`warpGrainMs`, `20–400 ms`):** Tap window size — shorter grains sound tighter/granular, longer grains sound smoother and dreamier.
- **STEREO (`warpStereo`, `0–100%`):** Stereo spread between warp taps.
- **WRP FB (`warpFeedback`, `0–100%`):** Feeds warped pitch-shifted audio back through the Warp loop for cascading shimmer or pitch-diving trails.

#### SPRING Tab
- **SPRING (`spring`):** Engages the built-in spring reverb tank.
- **DECAY (`springDecay`, `0–100%`):** Length of the spring reverb tail.
- **DAMPING (`springDamping`, `0–100%`):** High-frequency absorption inside the spring tank.
- **SPG MIX (`springMix`, `0–100%`):** Wet level of the spring reverb.

---

## 4. Tempo Sync, Tap Tempo & Host Integration

- **Host / Manual (`Tempo Source = 0`, Default):** When your DAW supplies a valid tempo (`ProcessContext`), HYDRA tracks your project BPM automatically. Manually editing the **BPM** knob or clicking **TAP** applies a manual BPM override until your DAW's host BPM changes again.
- **Tap Tempo Mode (`Tempo Source = 1`):**
  - The native HYDRA faceplate does **not** include a `Tempo Source` switch. Clicking **TAP** sends a tap-tempo event to the engine, but does **not** automatically change `Tempo Source`.
  - To dedicate HYDRA strictly to **Tap Tempo** (ignoring DAW host tempo changes), select **`Tap Tempo`** on the host-exposed **`Tempo Source`** parameter (VST3 Parameter ID `1001`) via your DAW's generic parameter view or automation lane, then tap rhythmically on the **TAP** button.
  - Editing the **BPM** knob while `Tempo Source = Tap Tempo` leaves `Tempo Source` set to `Tap Tempo` — it does **not** automatically return to host sync. To restore DAW host sync, explicitly switch **`Tempo Source`** back to **`Host / Manual`** in your DAW's parameter view or automation lane.
- **Automation:** All 39 host-exposed parameters (37 sound parameters + **Bypass** + **Tempo Source**) support DAW automation. The momentary **Reset** action is intentionally excluded from automation so playback never accidentally wipes your tape buffer.

---

## 5. Presets, A/B Comparison, Undo/Redo & Locks

### 5.1 Factory & User Presets
- HYDRA ships with **7 read-only Factory Presets** and supports up to **64 User Presets** stored as portable `.json` files (interoperable with the HYDRA Web demo):
  - **Windows:** `%APPDATA%\Warehouse Plugins\HYDRA\Presets\`
  - **Linux:** `${XDG_DATA_HOME:-$HOME/.local/share}/Warehouse Plugins/HYDRA/Presets/`
- Inside the **Preset Browser**, you can **Search**, **Save**, **Save As**, **Rename**, **Delete** (with confirmation), **Import**, and **Export** portable `.json` presets.

### 5.2 A/B Comparison
- Click **A** or **B** to switch between two independent parameter states.
- Click **A>B** (or **B>A**) to copy the active slot into the other slot before experimenting.
- Both A and B slots are saved with your DAW project, but are excluded from portable sound presets.

### 5.3 Mix Lock & Tempo Lock
- **Mix Lock:** Keeps your current **MIX** (`dryWet`) unchanged when recalling presets.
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
| Reset knob to default | **Double-click** the **knob** |
| Direct numeric entry | **Double-click** the **value readout** below a knob → type number → **Enter** to confirm (**Esc** cancels) |
| Undo / Redo (editor focused) | **Ctrl+Z** / **Ctrl+Y** or **Ctrl+Shift+Z** |
| Close open overlay | **Esc** or click outside overlay |
| Resize UI (`75%–150%`) | Settings (gear icon) → select scale preset |

*(HYDRA intentionally does not capture Spacebar so DAW transport Play/Stop always works reliably.)*

---

## 7. Documentary Dialing Examples (`MIX` vs `ECHO LVL` & Musical Recipes)

*(These are manual starting-point settings for learning HYDRA's architecture — they are not additional factory presets.)*

### A. Understanding `MIX` & `ECHO LVL` Examples

1. **Clean Echo** *(Full uncolored dry signal + clean repeats, zero short ~200-sample doubling)*
   - **MIX:** `0%` · **ECHO LVL:** `55%` · **ECHO RELAY:** `ON` · **Heads:** `H3`
   - **TIME:** `380 ms` · **FEEDBACK:** `35%` · **TONE:** `55%` · **DRIVE:** `30%` · **HISS:** `0%` · **WOW / FLUTTER:** `0%`
2. **Tape Color Only** *(Short magnetic tape saturation & warmth with zero echo repeats)*
   - **MIX:** `65–100%` · **ECHO LVL:** `0%` · **WARP:** `OFF` · **ECHO RELAY:** `OFF` · **FEEDBACK:** `0%`
   - **DRIVE:** `55%` · **TONE:** `48%` · **AGE:** `45%` · **HEAD BUMP:** `42%` · **WOW:** `6%` · **FLUTTER:** `8%` · **HISS:** `12%`
3. **Subtle Tape Doubling** *(Uses the ~200-sample modulated texture read for subtle ADT-like thickness)*
   - **MIX:** `35%` · **ECHO LVL:** `0%` (or `15%` for faint room tail) · **WARP:** `OFF`
   - **DRIVE:** `42%` · **WOW:** `10%` · **FLUTTER:** `12%` · **AZIMUTH:** `25%` · **HISS:** `0%`
4. **Vintage Echo** *(Balanced dry/texture blend with warm multi-head tape repeats)*
   - **MIX:** `38%` · **ECHO LVL:** `60%` · **Heads:** `H1+H3` · **TIME:** `400 ms` · **FEEDBACK:** `48%`
   - **TONE:** `42%` · **DRIVE:** `52%` · **AGE:** `52%` · **SPEED:** `48%` · **WOW:** `10%` · **FLUTTER:** `12%`
5. **Modulated Tape Texture** *(Heavy lo-fi oxide drift, wobble, and stereo azimuth shift)*
   - **MIX:** `85%` · **ECHO LVL:** `42%` · **Heads:** `H1+H2` · **TIME:** `560 ms` · **FEEDBACK:** `50%`
   - **DRIVE:** `62%` · **AGE:** `76%` · **WOW:** `26%` · **FLUTTER:** `28%` · **DROPOUT:** `20%` · **AZIMUTH:** `38%` · **HISS:** `35%`

### B. Full Studio Recipes

#### 1. Classic Slapback (Vocals, Rockabilly & Clean Guitar)
*Starting point: Factory preset `Slapback Console`*
- **Heads:** `H1` only
- **TIME:** `115–145 ms` · **FEEDBACK:** `12–18%` · **MIX:** `30–38%` · **ECHO LVL:** `55%`
- **TONE:** `58%` · **DRIVE:** `50%` · **HEAD BUMP:** `45%` · **WOW:** `6%` · **FLUTTER:** `8%`

#### 2. Dub Echo (Snare Throws, Reggae Skank & Synth Stabs)
*Starting point: Factory preset `Dub Tri-Head Echo`*
- **Heads:** `H1+H2+H3` · **PING-PONG:** `ON`
- **TIME:** `420–500 ms` · **FEEDBACK:** `62–78%` · **MIX:** `42%` · **ECHO LVL:** `68%`
- **TONE:** `35%` · **DRIVE:** `58%` · **AGE:** `55%` · **SPRING:** `ON` (`DECAY 65%`, `SPG MIX 35%`)
- *Performance tip:* Automate **FEEDBACK** briefly up to `85%` on snare hits, then pull back to `55%`.

#### 3. Ambient Tape Wash (Pads, Ambient Guitar & Piano)
- **Heads:** `H2+H3` · **PING-PONG:** `ON` · **SPRING:** `ON` (`DECAY 80%`, `DAMPING 40%`, `SPG MIX 55%`)
- **TIME:** `650 ms` · **FEEDBACK:** `68%` · **MIX:** `55%` · **ECHO LVL:** `65%` · **TONE:** `40%` · **WOW:** `18%`
- *Performance tip:* Engage **FREEZE** on a sustained chord to hold an evolving bed while playing melodies on top.

#### 4. Rhythmic Multi-Head Delay (Arpeggios & Funk/Post-Rock Guitar)
- **Heads:** `H1+H3` (or `H1+H2+H3`) · **GRID SYNC:** `ON` · **GTR FOCUS:** `ON`
- **BPM:** Synced to DAW (`Tempo Source = Host / Manual`) · **FEEDBACK:** `38–48%` · **MIX:** `36%` · **ECHO LVL:** `58%` · **TONE:** `52%` · **PING-PONG:** `ON`

#### 5. Worn Tape Texture (Lo-Fi Keys, Drums & Boards-Style Synths)
*Starting point: Factory preset `Worn Oxide Drift`*
- **Heads:** `H1+H3` · **TIME:** `680 ms` · **FEEDBACK:** `54%` · **MIX:** `58%` · **ECHO LVL:** `64%`
- **TONE:** `30%` · **DRIVE:** `66%` · **AGE:** `78%` · **SPEED:** `32%`
- **WOW:** `26%` (`0.55 Hz`) · **FLUTTER:** `28%` · **DROPOUT:** `22%` · **AZIMUTH:** `38%` · **HISS:** `46%`

#### 6. Reverse Atmosphere (Cinematic Swells & Experimental Leads)
*Starting point: Factory preset `Reverse Rhythmic 1/4`*
- **REVERSE:** `ON` · **WARP:** `OFF` *(Warp overrides Reverse)* · **REV MODE:** `RHYTHM` · **REV DIV:** `1/4` (or `1/2` for slower swells) · **SMEAR:** `ON`
- **PING-PONG:** `ON` · **FEEDBACK:** `52%` · **MIX:** `48%` · **ECHO LVL:** `74%`
- *Optional twist:* Add **SPRING** (`DECAY 70%`, `SPG MIX 40%`) for lush backward ambient washes, or switch to **WARP** (`2-TAP SMOOTH`, `WRP SPD 2.00x`, `WRP FB 35%`, noting Warp replaces Reverse) for forward octave-up shimmer clouds.
