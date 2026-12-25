# Milestone M3.0 — HYDRA VST3 Parameter Mapping Contract

**Single Source of Truth:** `plugins/vst3/source/HydraParameterMapping.{h,cpp}`  
**Verified 1:1 against:**
- `include/hydra_dsp.h` (`enum hydra_dsp_param_id`, IDs `0..37`, C ABI v1.7)
- `dsp/core/hydra_dsp_c_api.cpp` (`kParamSpecs`)
- `ui/hydra/model/HydraParamIds.ts` & `ui/hydra/model/HydraParamCatalog.ts`
- `ui/hydra/model/HydraFactoryPresets.ts`
- `host/web/presetSerialization.js`

---

## 1. Summary Counts & Contract Decisions

| Category | Count | IDs | Notes |
|---|---:|---|---|
| Canonical DSP Parameters (Persisted & Automated) | 37 | `0..28`, `30..37` | Exact 1:1 IDs with C ABI v1.7 |
| Momentary Action (NOT exposed / NOT serialized) | 1 | `29` (`reset`) | Triggered via `IMessage("HydraResetBuffer")` |
| VST3 Host-Level Parameters | 2 | `1000` (`bypass`), `1001` (`tempoSource`) | `bypass` carries `kIsBypass \| kCanAutomate` |
| **Total Catalog Entries** | **40** | `0..37`, `1000`, `1001` | — |
| **Exposed to VST3 Host** | **39** | All except ID `29` | Registered in `HydraController::initialize()` |

### Key Reconciliations (Audited Against Code)

1. **`delayActive` (ID 11) Default Reconciliation:**
   - Canonical C ABI v1.7 (`dsp/core/hydra_dsp_c_api.cpp`) keeps `default = 0.0f` untouched to preserve all existing DSP/ESP32/Core Equivalence goldens.
   - The Web/Warehouse UI (`HydraParamCatalog.ts`) and VST3 plugin (`HydraParameterMapping.cpp`) use `default = 1.0` (`Echo Active = On`) so inserting HYDRA on a DAW track immediately processes tape echo without requiring an extra click.
   - `HydraDspAdapter::prepare()` explicitly pushes the reconciled VST3 default snapshot to the DSP handle after `hydra_dsp_create_v1_4()`.
2. **`reset` (ID 29) Momentary Buffer Clear:**
   - In `TapeCore::reset()`, calling reset clears the entire delay line (`std::memset`) and resets transport tempo. Exposing it as a continuous/boolean VST3 automation parameter would corrupt saved projects or cause destructive clears on automation playback.
   - Therefore ID `29` has `exposeToVstHost = false`, `canAutomate = false`, `persistInState = false`. Pressing **CLEAR BUFFER** in the GUI sends `IMessage("HydraResetBuffer")`, which clears the tape buffer and immediately reapplies all 37 active parameters plus current BPM and tempo source.
3. **`tempoSource` (ID 1001) Honest M3.0 Scope:**
   - M3.0 exposes **two real, working modes** (`stepCount = 1`):
     - `0` = `Host / Manual` (follows DAW `ProcessContext::tempo` when valid, otherwise uses parameter `17` `bpm`)
     - `1` = `Tap Tempo` (tracks taps from GUI via `IMessage("HydraTapTempo")` using `hydra_dsp_tap_tempo_event`)
   - External MIDI Clock (`HYDRA_DSP_TEMPO_SOURCE_MIDI_CLOCK`) is intentionally **not** advertised in the M3.0 VST3 enum because MIDI event clock input is deferred beyond M3.0.
4. **Warp Stereo (`ID 33`) Plain vs. Display Units:**
   - Stored in canonical DSP range `[0.0, 1.0]` (`default = 0.5`), formatted as `0%..100%` (`50%`) in the DAW UI, and parsed flexibly from either `"50%"` / `"50"` or `"0.5"`.

---

## 2. Complete 40-Entry Parameter Table

| VST3 ID | JSON Key | Display Name | Short | Group | Kind | Min | Max | VST3 Def | C ABI Def | Units | Steps | Exposed | Automate | Persist |
|---:|---|---|---|---|---|---:|---:|---:|---:|---|---:|:---:|:---:|:---:|
| `0` | `flutterDepth` | Flutter Depth | `Flutter` | Tape | Continuous | `0.0` | `45.0` | `14.0` | `14.0` | `%` | `0` | Yes | Yes | Yes |
| `1` | `wowDepth` | Wow Depth | `Wow` | Tape | Continuous | `0.0` | `35.0` | `10.0` | `10.0` | `%` | `0` | Yes | Yes | Yes |
| `2` | `dropoutSeverity` | Dropout Severity | `Dropout` | Tape | Continuous | `0.0` | `40.0` | `5.0` | `5.0` | `%` | `0` | Yes | Yes | Yes |
| `3` | `drive` | Input Drive | `Drive` | Tape | Continuous | `0.0` | `100.0` | `40.0` | `40.0` | `%` | `0` | Yes | Yes | Yes |
| `4` | `noise` | Tape Hiss | `Hiss` | Tape | Continuous | `0.0` | `100.0` | `30.0` | `30.0` | `%` | `0` | Yes | Yes | Yes |
| `5` | `tapeSpeed` | Tape Speed | `Speed` | Tape | Continuous | `0.0` | `100.0` | `50.0` | `50.0` | `%` | `0` | Yes | Yes | Yes |
| `6` | `tapeAge` | Tape Age | `Age` | Tape | Continuous | `0.0` | `100.0` | `40.0` | `40.0` | `%` | `0` | Yes | Yes | Yes |
| `7` | `headBumpAmount` | Head Bump | `HdBump` | Tape | Continuous | `0.0` | `100.0` | `30.0` | `30.0` | `%` | `0` | Yes | Yes | Yes |
| `8` | `azimuthError` | Azimuth Error | `Azimuth` | Tape | Continuous | `0.0` | `100.0` | `10.0` | `10.0` | `%` | `0` | Yes | Yes | Yes |
| `9` | `flutterRate` | Flutter Rate | `FlutRt` | Tape | Continuous | `0.1` | `20.0` | `6.0` | `6.0` | `Hz` | `0` | Yes | Yes | Yes |
| `10` | `wowRate` | Wow Rate | `WowRt` | Tape | Continuous | `0.1` | `5.0` | `0.8` | `0.8` | `Hz` | `0` | Yes | Yes | Yes |
| `11` | `delayActive` | Echo Active | `Echo` | Echo | Boolean | `0.0` | `1.0` | **`1.0`** | `0.0` | — | `1` | Yes | Yes | Yes |
| `12` | `delayTimeMs` | Delay Time | `Time` | Echo | Continuous | `10.0` | `2000.0` | `500.0` | `500.0` | `ms` | `0` | Yes | Yes | Yes |
| `13` | `feedback` | Echo Feedback | `Fdbk` | Echo | Continuous | `0.0` | `100.0` | `40.0` | `40.0` | `%` | `0` | Yes | Yes | Yes |
| `14` | `dryWet` | Texture Mix | `Mix` | Echo | Continuous | `0.0` | `100.0` | `50.0` | `50.0` | `%` | `0` | Yes | Yes | Yes |
| `15` | `delayWet` | Echo Level | `EchoLvl` | Echo | Continuous | `0.0` | `100.0` | `50.0` | `50.0` | `%` | `0` | Yes | Yes | Yes |
| `16` | `activeHeads` | Active Heads | `Heads` | Echo | Bitmask | `1.0` | `7.0` | `4.0` | `4.0` | — | `6` | Yes | Yes | Yes |
| `17` | `bpm` | Tempo BPM | `BPM` | Echo | Continuous | `30.0` | `300.0` | `120.0` | `120.0` | `BPM` | `0` | Yes | Yes | Yes |
| `18` | `headsMusical` | Musical Head Sync | `GridSnc` | Echo | Boolean | `0.0` | `1.0` | `0.0` | `0.0` | — | `1` | Yes | Yes | Yes |
| `19` | `guitarFocus` | Guitar Focus | `GtrFoc` | Tape | Boolean | `0.0` | `1.0` | `0.0` | `0.0` | — | `1` | Yes | Yes | Yes |
| `20` | `tone` | Tape Tone | `Tone` | Tape | Continuous | `0.0` | `100.0` | `50.0` | `50.0` | `%` | `0` | Yes | Yes | Yes |
| `21` | `pingPong` | Ping-Pong Stereo | `PingPng` | Echo | Boolean | `0.0` | `1.0` | `0.0` | `0.0` | — | `1` | Yes | Yes | Yes |
| `22` | `freeze` | Tape Freeze | `Freeze` | Echo | Boolean | `0.0` | `1.0` | `0.0` | `0.0` | — | `1` | Yes | Yes | Yes |
| `23` | `reverse` | Reverse Active | `Reverse` | Reverse | Boolean | `0.0` | `1.0` | `0.0` | `0.0` | — | `1` | Yes | Yes | Yes |
| `24` | `reverseSmear` | Reverse Smear | `Smear` | Reverse | Boolean | `0.0` | `1.0` | `0.0` | `0.0` | — | `1` | Yes | Yes | Yes |
| `25` | `spring` | Spring Reverb | `Spring` | Spring | Boolean | `0.0` | `1.0` | `0.0` | `0.0` | — | `1` | Yes | Yes | Yes |
| `26` | `springDecay` | Spring Decay | `SprDec` | Spring | Continuous | `0.0` | `100.0` | `60.0` | `60.0` | `%` | `0` | Yes | Yes | Yes |
| `27` | `springDamping` | Spring Damping | `SprDmp` | Spring | Continuous | `0.0` | `100.0` | `45.0` | `45.0` | `%` | `0` | Yes | Yes | Yes |
| `28` | `springMix` | Spring Mix | `SprMix` | Spring | Continuous | `0.0` | `100.0` | `50.0` | `50.0` | `%` | `0` | Yes | Yes | Yes |
| `29` | `reset` | Clear Tape Buffer | `Reset` | Utility | Momentary | `0.0` | `1.0` | `0.0` | `0.0` | — | `1` | **No** | **No** | **No** |
| `30` | `warpActive` | Warp Active | `Warp` | Warp | Boolean | `0.0` | `1.0` | `0.0` | `0.0` | — | `1` | Yes | Yes | Yes |
| `31` | `warpSpeed` | Warp Speed | `WrpSpd` | Warp | Continuous | `0.0` | `2.0` | `1.0` | `1.0` | `x` | `0` | Yes | Yes | Yes |
| `32` | `warpGrainMs` | Warp Grain | `Grain` | Warp | Continuous | `20.0` | `400.0` | `80.0` | `80.0` | `ms` | `0` | Yes | Yes | Yes |
| `33` | `warpStereo` | Warp Stereo | `WrpSt` | Warp | Continuous | `0.0` | `1.0` | `0.5` | `0.5` | `%` | `0` | Yes | Yes | Yes |
| `34` | `warpFeedback` | Warp Feedback | `WrpFb` | Warp | Continuous | `0.0` | `100.0` | `0.0` | `0.0` | `%` | `0` | Yes | Yes | Yes |
| `35` | `warpMode` | Warp Mode | `WrpMd` | Warp | Enum | `0.0` | `3.0` | `0.0` | `0.0` | — | `3` | Yes | Yes | Yes |
| `36` | `reverseMode` | Reverse Mode | `RevMd` | Reverse | Enum | `0.0` | `2.0` | `0.0` | `0.0` | — | `2` | Yes | Yes | Yes |
| `37` | `reverseDivision` | Reverse Division | `RevDiv` | Reverse | Enum | `0.0` | `8.0` | `0.0` | `0.0` | — | `8` | Yes | Yes | Yes |
| `1000` | `bypass` | Bypass | `Bypass` | Global | Boolean (`kIsBypass`) | `0.0` | `1.0` | `0.0` | `0.0` | — | `1` | Yes | Yes | Yes |
| `1001` | `tempoSource` | Tempo Source | `TmpSrc` | Global | Enum | `0.0` | `1.0` | `0.0` | `0.0` | — | `1` | Yes | Yes | Yes |

---

## 3. Discrete Enumeration & Bitmask Labels

- **`activeHeads` (ID 16, `1..7`, `stepCount = 6`):** `1="H1"`, `2="H2"`, `3="H1+H2"`, `4="H3"`, `5="H1+H3"`, `6="H2+H3"`, `7="H1+H2+H3"`. Bitmask `0` is never allowed and sanitizes safely to `1` (`H1`).
- **`warpMode` (ID 35, `0..3`, `stepCount = 3`):** `0="2-Tap Smooth"`, `1="1-Tap Smooth"`, `2="1-Tap Raw"`, `3="2-Tap Raw"`.
- **`reverseMode` (ID 36, `0..2`, `stepCount = 2`):** `0="Rhythmic"`, `1="Free"`, `2="Legacy"`.
- **`reverseDivision` (ID 37, `0..8`, `stepCount = 8`):** `0="1/4"`, `1="1/1"`, `2="1/2"`, `3="1/8"`, `4="1/16"`, `5="1/4."`, `6="1/8."`, `7="1/4T"`, `8="1/8T"` (matching `enum hydra_dsp_reverse_division` in `include/hydra_dsp.h`).
- **`tempoSource` (ID 1001, `0..1`, `stepCount = 1`):** `0="Host / Manual"`, `1="Tap Tempo"`.

---

## 4. Curated Factory Presets (7 Presets, 1:1 with `HydraFactoryPresets.ts`)

| Index | Preset Name | Character |
|---:|---|---|
| `0` | `Init Studio Tape` | Clean studio tape defaults (`Echo Active=On`, `500 ms`, `H3`) |
| `1` | `Dub Tri-Head Echo` | Tri-head `H1+H2+H3`, Ping-Pong, Spring, warm drive & age |
| `2` | `Slapback Console` | Fast `135 ms` `H1` console slapback with head bump |
| `3` | `Worn Oxide Drift` | Heavy tape age, dropouts, wow/flutter, azimuth error |
| `4` | `Reverse Rhythmic 1/4` | Tempo-synced `1/4` rhythmic reverse with smear & ping-pong |
| `5` | `Accidental Warp Octave` | 2-Tap Smooth granular warp + spring chamber |
| `6` | `Spring Chamber Tails` | Musical head sync, Guitar Focus, deep spring tank |

Recalling a factory preset from the GUI pushes all 37 persisted canonical DSP parameters via `beginEdit`/`performEdit`/`endEdit` so host automation lanes stay synchronized, while preserving `bypass` and `tempoSource`.

---

## 5. Normalization & Machine-Readable Audit Export

- Continuous parameters use linear normalization `norm = clamp((plain - min) / (max - min), 0, 1)` and `plain = min + norm * (max - min)`.
- Discrete (`stepCount > 0`) parameters round to the nearest integer step `min + floor(norm * stepCount + 0.5)` and sanitize `NaN`/`Inf` back to `defaultValue`.
- `HydraVst3ParamContractTest --emit-report <path>` exports the exact JSON contract (`buildParameterMappingReportJson()`) for CI artifact inspection.
