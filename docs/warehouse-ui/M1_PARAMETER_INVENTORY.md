# HYDRA — Canonical Parameter Inventory (Milestone M1)

Complete mapping of all **38 canonical DSP parameter IDs** (`include/hydra_dsp.h`, API v1.7), verified directly against `dsp/core/tape_core.cpp`, `dsp/core/hydra_dsp_c_api.cpp`, `host/web/hydra-processor.js`, `host/web/presetSerialization.js`, and `ui/hydra/model/HydraParamCatalog.ts`.

## Important Behavioral Notes Discovered During Audit

1. **`dryWet` (ID 14) vs. `delayWet` (ID 15):**
   - `dryWet` controls the **Dry vs. Immediate Tape Texture** blend (`textureWetGain = dryWet * 0.01f`, `dryGain = 1.0f - textureWetGain`).
   - `delayWet` controls the **Echo Repeat Mix** (`delayWetGain = delayWet * 0.01f`) added alongside the immediate tape path (`tapeSig = textureSig * textureGain + delaySig * delayGain`).
   - HYDRA's Warehouse UI exposes **both** independently (`TAPE MIX` for `dryWet` — VST3 automation name *Texture Mix* — and `ECHO LVL` for `delayWet` — VST3 automation name *Echo Level* — in Performance) rather than conflating them.
2. **`delayActive` (ID 11) Default Value Delta:**
   - C API `kParamSpecs` (`dsp/core/hydra_dsp_c_api.cpp`) declares default `0.0f`.
   - Web host (`host/web/index.html`, `host/web/presetSerialization.js`) declares default `1` (echo engaged on load).
   - Warehouse UI matches the web host default (`1`) to preserve 100% parity with existing web presets and tests; future VST3 wrappers should explicitly reconcile this default during M4 processor binding.
3. **`activeHeads` (ID 16) Bitmask Invariant:**
   - 3-bit bitmask in `[1..7]`: `bit 0 = Head 1` (0.33x / 1/3 beat, gain 1.0), `bit 1 = Head 2` (0.66x / 3/4 beat, gain 0.75), `bit 2 = Head 3` (1.00x / 1/1 beat, gain 0.55).
   - Default `4` (`H3` only). Clicking the last active head leaves it enabled so the bitmask never drops to `0`.
4. **Mode Priority (`warpActive` vs. `reverse`):**
   - In `dsp/core/tape_core.cpp`, when `warpActive` (ID 30) is ON, the Accidental Warp engine overrides both Reverse and standard multi-head echo reads (`if (warpActive) delaySig = warpSig`).
   - All 5 character tabs (`ECHO`, `TAPE`, `REVERSE`, `WARP`, `SPRING`) are freely combinable, with live status indicators on each tab.
5. **Tuned Musical Ranges (Preserved Exactly):**
   - `flutterDepth` (`0..45`, default `14`), `wowDepth` (`0..35`, default `10`), `dropoutSeverity` (`0..40`, default `5`).

## Complete 38-Parameter Table

| ID | Canonical Key | C API / Web Channel | Type | Range | Default | Unit | UI Location (M1 / M3.3.2) | VST3 Mapping |
| ---: | --- | --- | --- | --- | ---: | --- | --- | --- |
| 0 | `flutterDepth` | `p_0` AudioParam | Continuous | 0 – 45 | 14 | % | TAPE tab (`FLUTTER`) | Normalized 0..1 |
| 1 | `wowDepth` | `p_1` AudioParam | Continuous | 0 – 35 | 10 | % | TAPE tab (`WOW`) | Normalized 0..1 |
| 2 | `dropoutSeverity` | `p_2` AudioParam | Continuous | 0 – 40 | 5 | % | TAPE tab (`DROPOUT`) | Normalized 0..1 |
| 3 | `drive` | `p_3` AudioParam | Continuous | 0 – 100 | 40 | % | Performance (`DRIVE`) | Normalized 0..1 |
| 4 | `noise` | `p_4` AudioParam | Continuous | 0 – 100 | 30 | % | TAPE tab (`HISS`) | Normalized 0..1 |
| 5 | `tapeSpeed` | `p_5` AudioParam | Continuous | 0 – 100 | 50 | % | TAPE tab (`SPEED`) | Normalized 0..1 |
| 6 | `tapeAge` | `p_6` AudioParam | Continuous | 0 – 100 | 40 | % | TAPE tab (`AGE`) | Normalized 0..1 |
| 7 | `headBumpAmount` | `p_7` AudioParam | Continuous | 0 – 100 | 30 | % | TAPE tab (`HEAD BUMP`) | Normalized 0..1 |
| 8 | `azimuthError` | `p_8` AudioParam | Continuous | 0 – 100 | 10 | % | TAPE tab (`AZIMUTH`) | Normalized 0..1 |
| 9 | `flutterRate` | `p_9` AudioParam | Continuous | 0.1 – 20.0 | 6.0 | Hz | TAPE tab (`FLUT RATE`) | Normalized 0..1 |
| 10 | `wowRate` | `p_10` AudioParam | Continuous | 0.1 – 5.0 | 0.8 | Hz | TAPE tab (`WOW RATE`) | Normalized 0..1 |
| 11 | `delayActive` | MessagePort cmd | Boolean | 0 – 1 | 1 (Web) / 0 (C) | — | Header (`ECHO ON/OFF`) | Step count 1 |
| 12 | `delayTimeMs` | `p_12` AudioParam | Continuous | 10 – 2000 | 500 | ms | Performance (`TIME`) | Normalized 0..1 |
| 13 | `feedback` | `p_13` AudioParam | Continuous | 0 – 100 | 40 | % | Performance (`FEEDBACK`) | Normalized 0..1 |
| 14 | `dryWet` | `p_14` AudioParam | Continuous | 0 – 100 | 50 | % | Performance (`TAPE MIX`) | Normalized 0..1 (`Texture Mix`) |
| 15 | `delayWet` | `p_15` AudioParam | Continuous | 0 – 100 | 50 | % | Performance (`ECHO LVL`) | Normalized 0..1 (`Echo Level`) |
| 16 | `activeHeads` | MessagePort cmd | Bitmask | 1 – 7 | 4 (H3) | bitmask | Head Console + Transport Heads (`H1`, `H2`, `H3`) | Step count 6 (or 3 bools) |
| 17 | `bpm` | `p_17` AudioParam | Continuous | 30 – 300 | 120 | BPM | Head Console (`BPM`) | Normalized 0..1 |
| 18 | `headsMusical` | MessagePort cmd | Boolean | 0 – 1 | 0 | — | Head Console (`GRID SYNC`) | Step count 1 |
| 19 | `guitarFocus` | MessagePort cmd | Boolean | 0 – 1 | 0 | — | ECHO tab (`GUITAR FOCUS`) | Step count 1 |
| 20 | `tone` | `p_20` AudioParam | Continuous | 0 – 100 | 50 | % | Performance (`TONE`) | Normalized 0..1 |
| 21 | `pingPong` | MessagePort cmd | Boolean | 0 – 1 | 0 | — | ECHO tab (`PING-PONG`) | Step count 1 |
| 22 | `freeze` | MessagePort cmd | Boolean | 0 – 1 | 0 | — | ECHO tab (`FREEZE / SOS`) | Step count 1 |
| 23 | `reverse` | MessagePort cmd | Boolean | 0 – 1 | 0 | — | REVERSE tab (`REVERSE`) | Step count 1 |
| 24 | `reverseSmear` | MessagePort cmd | Boolean | 0 – 1 | 0 | — | REVERSE tab (`PITCH SMEAR`) | Step count 1 |
| 25 | `spring` | MessagePort cmd | Boolean | 0 – 1 | 0 | — | SPRING tab (`SPRING TANK`) | Step count 1 |
| 26 | `springDecay` | `p_26` AudioParam | Continuous | 0 – 100 | 60 | % | SPRING tab (`DECAY`) | Normalized 0..1 |
| 27 | `springDamping` | `p_27` AudioParam | Continuous | 0 – 100 | 45 | % | SPRING tab (`DAMPING`) | Normalized 0..1 |
| 28 | `springMix` | `p_28` AudioParam | Continuous | 0 – 100 | 50 | % | SPRING tab (`SPRING MIX`) | Normalized 0..1 |
| 29 | `reset` | Suspended Reset API | Action | — | — | — | External Host (`Clear Buffers`) | Non-automatable action |
| 30 | `warpActive` | MessagePort cmd | Boolean | 0 – 1 | 0 | — | WARP tab (`ENGAGE WARP`) | Step count 1 |
| 31 | `warpSpeed` | `p_31` AudioParam | Continuous | 0.0 – 2.0 | 1.0 | x | WARP tab (`WARP SPEED`) | Normalized 0..1 |
| 32 | `warpGrainMs` | `p_32` AudioParam | Continuous | 20 – 400 | 80 | ms | WARP tab (`GRAIN MS`) | Normalized 0..1 |
| 33 | `warpStereo` | `p_33` AudioParam | Continuous | 0.0 – 1.0 | 0.5 | % (0..100%) | WARP tab (`STEREO`) | Normalized 0..1 |
| 34 | `warpFeedback` | `p_34` AudioParam | Continuous | 0 – 100 | 0 | % | WARP tab (`WARP FB`) | Normalized 0..1 |
| 35 | `warpMode` | MessagePort cmd | Enum | 0 – 3 | 0 | mode | WARP tab (`2T HERM`, `1T HERM`, `1T RAW`, `2T RAW`) | Step count 3 |
| 36 | `reverseMode` | MessagePort cmd | Enum | 0 – 2 | 0 | mode | REVERSE tab (`RHYTHMIC`, `FREE`, `LEGACY V1`) | Step count 2 |
| 37 | `reverseDivision` | MessagePort cmd | Enum | 0 – 8 | 0 (1/4) | div | REVERSE tab (`1/4`..`1/8T`) | Step count 8 |

**Host-level non-DSP controls exposed on faceplate:**
- **Tap Tempo (`TAP`):** Dispatches `tapTempoEvent` to C++ tap tempo estimator (also hotkey `T`).
- **Plugin Bypass (`ACTIVE` / `BYPASSED`):** Toggles AudioWorklet clickless bypass (`{ type: 'bypass', enabled }`).
- **Preset Stepper (`<` / `>`):** Cycles HYDRA factory presets and pushes synchronized snapshots to the shared AudioWorklet.
- **Reels Motion Toggle (`PAUSE` / `RUN`):** Pauses/resumes purely visual reel motion without affecting DSP audio.
