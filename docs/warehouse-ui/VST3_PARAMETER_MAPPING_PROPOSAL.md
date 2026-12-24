# HYDRA — Stable VST3 Parameter & State Mapping Proposal (Pre-M3/M4)

> **Scope Note:** This is a design and contract specification prepared during M1.1. No VST3 SDK, JUCE, or native plugin build targets are introduced in this milestone.

## 1. Core Architectural Rule

The canonical C ABI (`include/hydra_dsp.h`, API v1.7, `HYDRA_DSP_PARAM_COUNT = 38`) defines stable numeric parameter IDs `0..37`. Future VST3 `Steinberg::Vst::ParamID` values MUST preserve exact numeric identity (`0..37`) for DSP parameters so presets, automation lanes, and GeaStack UI events (`HydraEditor` -> `UiEvents`) require zero remapping tables.

## 2. Classification of All Parameters & State

### Category A — Automatable Continuous VST3 Parameters (`kCanAutomate`, `stepCount = 0`) — 23 Parameters
Directly map `ParamID = hydra_dsp_param_id` with normalized `[0.0, 1.0]` <-> plain range matching `HydraParamCatalog.ts`:

| ParamID | Key | Plain Range | Default | Notes |
|---:|---|---|---|---|
| `0` | `flutterDepth` | `0..45 %` | `14 %` | Web-tuned musical ceiling; consider exposing full `0..100` only via v2 migration flag |
| `1` | `wowDepth` | `0..35 %` | `10 %` | Web-tuned musical ceiling |
| `2` | `dropoutSeverity` | `0..40 %` | `5 %` | Web-tuned musical ceiling |
| `3` | `drive` | `0..100 %` | `40 %` | |
| `4` | `noise` | `0..100 %` | `30 %` | |
| `5` | `tapeSpeed` | `0..100 %` | `50 %` | Plain percentage (no invented IPS unit) |
| `6` | `tapeAge` | `0..100 %` | `40 %` | |
| `7` | `headBumpAmount` | `0..100 %` | `30 %` | |
| `8` | `azimuthError` | `0..100 %` | `10 %` | |
| `9` | `flutterRate` | `0.1..20.0 Hz` | `6.0 Hz` | |
| `10` | `wowRate` | `0.1..5.0 Hz` | `0.8 Hz` | |
| `12` | `delayTimeMs` | `10..2000 ms` | `500 ms` | |
| `13` | `feedback` | `0..100 %` | `40 %` | |
| `14` | `dryWet` | `0..100 %` | `50 %` | Tape texture dry/wet |
| `15` | `delayWet` | `0..100 %` | `50 %` | Echo wet return |
| `20` | `tone` | `0..100 %` | `50 %` | |
| `26` | `springDecay` | `0..100 %` | `60 %` | |
| `27` | `springDamping` | `0..100 %` | `45 %` | |
| `28` | `springMix` | `0..100 %` | `50 %` | |
| `31` | `warpSpeed` | `0.0..2.0 x` | `1.0 x` | |
| `32` | `warpGrainMs` | `20..400 ms` | `80 ms` | |
| `33` | `warpStereo` | `0.0..1.0` | `0.5` | Display as `0..100 %` |
| `34` | `warpFeedback` | `0..100 %` | `0 %` | |

### Category B — Automatable Stepped / Boolean / Enum VST3 Parameters (`kCanAutomate | kIsList`, `stepCount >= 1`) — 13 Parameters

| ParamID | Key | `stepCount` | Plain Values | Default | Notes |
|---:|---|---:|---|---|---|
| `11` | `delayActive` | `1` | `0=Off, 1=On` | **`1` (Plugin Default)** | Reconcile explicitly with C-API default `0` during VST3 processor `initialize()` by explicitly calling `hydra_dsp_set_parameter(11, 1.0f)` |
| `16` | `activeHeads` | `6` | `1..7` bitmask | `4` (`H3`) | Displays `H1`, `H2`, `H1+H2`, `H3`, `H1+H3`, `H2+H3`, `H1+H2+H3` |
| `18` | `headsMusical` | `1` | `0=Free ms, 1=Grid` | `0` | |
| `19` | `guitarFocus` | `1` | `0=Off, 1=On` | `0` | |
| `21` | `pingPong` | `1` | `0=Stereo, 1=Ping-Pong` | `0` | |
| `22` | `freeze` | `1` | `0=Off, 1=Hold` | `0` | |
| `23` | `reverse` | `1` | `0=Off, 1=On` | `0` | |
| `24` | `reverseSmear` | `1` | `0=Off, 1=On` | `0` | |
| `25` | `spring` | `1` | `0=Off, 1=On` | `0` | |
| `30` | `warpActive` | `1` | `0=Off, 1=On` | `0` | |
| `35` | `warpMode` | `3` | `0..3` | `0` | `2-TAP SMOOTH`, `1-TAP SMOOTH`, `1-TAP RAW`, `2-TAP RAW` |
| `36` | `reverseMode` | `2` | `0..2` | `0` | `RHYTHM`, `FREE`, `LEGACY` |
| `37` | `reverseDivision` | `8` | `0..8` | `0` | `1/4, 1/1, 1/2, 1/8, 1/16, 1/4., 1/8., 1/4T, 1/8T` |

### Category C — Host Transport & Tempo Synchronization (`ProcessContext`)
- **`ParamID 17` (`bpm`, `30..300 BPM`):** Automatable manual BPM fallback when tempo source is `Internal` or `Tap`. When DAW Host Sync is active, `ProcessContext::tempo` drives `hydra_dsp_transport_set_bpm()` and `ProcessContext::projectTimeMusic` / `kPlaying` drives `hydra_dsp_transport_play/pause/locate`.
- **`ParamID 1001` (`tempoSource`, non-DSP, `stepCount = 2`):** `0 = Host/Manual`, `1 = Tap Tempo`, `2 = MIDI Clock`.
- **`ParamID 1000` (`bypass`, `kIsBypass | kCanAutomate`, `stepCount = 1`):** Canonical VST3 bypass parameter routed to clickless dry/wet bypass ramp (mirrors `HydraProcessor` 10 ms ramp).

### Category D — Momentary Actions (NOT Stored in Presets, Non-Latched)
- **`ParamID 29` (`reset`):** Momentary tape/reverb buffer clear. In VST3, handle via `IComponentHandler` trigger or transient button message (`sendMessage("ResetBuffer")`) — NEVER persisted in `IBStream` preset chunks.
- **`tapTempo`:** Momentary editor action forwarded to `hydra_dsp_tap_tempo_event()` using host monotonic audio frame timestamp.

### Category E — Editor-Only Preferences (Never Automated, Never Stored in Audio Presets)
- `activeTab` (`0..4`), `animationPaused` (`0..1`), UI zoom scale (`75%..150%`), `hostRoutingState` (read-only status indicator).

### Category F — Browser Host Only (Excluded from VST3 Completely)
- `lowPowerMode`, audio file player (`<audio>`), `getUserMedia` microphone input, `MediaRecorder` live recording, offline BWF WAV renderer, Web MIDI port selector.

## 3. Preset Serialization Alignment
- VST3 `getState` / `setState` should serialize the exact v2 JSON schema from `host/web/presetSerialization.js` (UTF-8 JSON inside `IBStream` prefixed with version header) so `.json` presets are 100% interchangeable between the Web app and native VST3 plugin!
