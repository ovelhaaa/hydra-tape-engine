# HYDRA Milestone M1.1 — 38-Parameter End-to-End Binding Audit

## 1. End-to-End Signal Path Audited

Every parameter ID (`0..37`, matching `HYDRA_DSP_PARAM_COUNT = 38` in `include/hydra_dsp.h` ABI v1.7) was traced across all seven architectural layers:

1. **UI Control (`ui/hydra/components/*.ts`)** — knob, switch, head bitmask button, segmented selector, or momentary action button
2. **Portable Editor (`ui/hydra/editor/HydraEditor.ts`)** — gesture begin/change/end (`UiEvents`) & state sanitization (`HydraEditorState`)
3. **Catalog & Machine Inventory (`ui/hydra/model/HydraParamCatalog.ts` & `hydra_param_inventory.json`)** — numeric ID, key, min/max, default, unit, formatting
4. **Web Bridge (`host/web/warehouse/HydraWebBridge.ts`)** — loop-free translation between numeric IDs and `window.__HYDRA_WEB_RUNTIME__`
5. **Web Host (`host/web/main.js` & `presetSerialization.js`)** — `PARAM` map, DOM control sync, `setParamByKey`, `syncAllParams`
6. **AudioWorklet (`host/web/hydra-processor.js`)** — 24 smoothed `AudioParam` (`p_<id>`) channels + 14 discrete/momentary `port.postMessage` handlers
7. **Canonical C++ DSP (`dsp/core/hydra_dsp_c_api.cpp` & `dsp/core/tape_core.cpp`)** — `hydra_dsp_set_parameter()` + `hydra_dsp_commit()` -> `TapeCore`

## 2. Findings & Fixes Applied in M1.1

1. **Pre-Init State Flush Gap (`host/web/main.js`)**: Previously `syncAllParams()` flushed the 37 DSP parameters when the AudioWorklet posted `ready`, but did not re-send `bypass`, `transportSetBpm`, or `setTempoSource`. **Fixed**: `syncAllParams()` now flushes `transportSetBpm`, `bypass`, and `setTempoSource` alongside all 37 parameters on `ready`.
2. **Fragile Worklet `onmessage` Monkey-Patch (`host/web/main.js`)**: M1 had wrapped `fxNode.port.onmessage` dynamically inside `attachWarehouseWorkletHook()`. **Fixed**: Removed monkey-patching completely; `emitWarehouseTelemetry()` and `notifyWarehouseState()` are now dispatched cleanly inside the single canonical `fxNode.port.onmessage` handler in `ensureAudioGraph()`.
3. **Concurrent `AudioContext` Guard (`host/web/main.js`)**: Added `audioGraphInitPromise` mutex so rapid clicks cannot instantiate duplicate `AudioContext` or `AudioWorkletNode` instances.
4. **Preset Dirty-State Reset (`ui/hydra/model/HydraEditorState.ts`)**: M1 left `presetModified = 1` permanently even if the user returned a modified knob back to its saved preset value. **Fixed**: Added `savedParams` snapshot + `recomputePresetModified()` so returning all parameters to saved values clears `presetModified` back to `0`.
5. **Intentional Default Distinction Documented (`delayActive`, ID 11)**:
   - `dsp/core/hydra_dsp_c_api.cpp:35` defaults `delayActive = 0.0f` (Tape-only at raw C-API creation).
   - `host/web/presetSerialization.js:24`, `host/web/index.html`, and `ui/hydra/model/HydraParamCatalog.ts:74` intentionally default `delayActive = 1` (Echo active on Web launch).
   - **Preserved untouched** per M1.1 zero-DSP-change rule and documented explicitly in `hydra_param_inventory.json` and `VST3_PARAMETER_MAPPING_PROPOSAL.md`.
6. **Head Timing Ratios Verified Against `tape_core.cpp:436-439, 1132-1140`**:
   - Free ms mode: H1 = `0.33x` (gain 1.00), H2 = `0.66x` (gain 0.75), H3 = `1.00x` (gain 0.55).
   - Musical Grid mode (`headsMusical=1`): H1 = `1/3 beat`, H2 = `3/4 beat`, H3 = `1/1 beat` (`beatMs = 60000 / bpm`).
   - Confirmed exact 1:1 match with `HydraTapeTransport.ts`.

## 3. Complete 38-ID Parameter Verification Matrix

Evidence classification legend:
- **`AUDIO_VERIFIED`**: Verified directly at audio output level in native C++ (`tests/core/warehouse_param_audio_validation.cpp`) against unmodified `dsp/core/tape_core.cpp`, AND verified across catalog/bridge/host/worklet tests (`ui/tests/warehouse_ui.test.mjs`, `host/web/tests/*.test.mjs`).
- **`CONDITIONAL`**: Audio-level output difference verified in native C++ when its documented DSP mode prerequisite is active (e.g., `warpActive=1`, `reverse=1`, `spring=1`, `headsMusical=1`, `flutterDepth>0`).

*(Note: Live AudioWorklet WASM execution in Chromium is `UNVERIFIED` locally due to absent `emcc`/`chromium` in the container and is automated in `.github/workflows/warehouse-ui.yml`.)*

| ID | C Enum | Key | Range | Web Def | C-API Def | Worklet Route | UI Section / Control | Evidence Category | Prerequisite / Notes |
|---:|---|---|---|---|---|---|---|---|---|
| 0 | `HYDRA_DSP_PARAM_FLUTTER_DEPTH` | `flutterDepth` | `0..45 %` | `14` | `14` | `AudioParam p_0` | TAPE / Knob | `AUDIO_VERIFIED` | Narrowed web UX max (`45` vs DSP `100`) |
| 1 | `HYDRA_DSP_PARAM_WOW_DEPTH` | `wowDepth` | `0..35 %` | `10` | `10` | `AudioParam p_1` | TAPE / Knob | `AUDIO_VERIFIED` | Narrowed web UX max (`35` vs DSP `100`) |
| 2 | `HYDRA_DSP_PARAM_DROPOUT` | `dropoutSeverity` | `0..40 %` | `5` | `5` | `AudioParam p_2` | TAPE / Knob | `AUDIO_VERIFIED` | Narrowed web UX max (`40` vs DSP `100`) |
| 3 | `HYDRA_DSP_PARAM_DRIVE` | `drive` | `0..100 %` | `40` | `40` | `AudioParam p_3` | TAPE / Knob | `AUDIO_VERIFIED` | Direct tape saturation |
| 4 | `HYDRA_DSP_PARAM_NOISE` | `noise` | `0..100 %` | `30` | `30` | `AudioParam p_4` | TAPE / Knob | `AUDIO_VERIFIED` | Tape hiss floor verified on silence |
| 5 | `HYDRA_DSP_PARAM_TAPE_SPEED` | `tapeSpeed` | `0..100 %` | `50` | `50` | `AudioParam p_5` | TAPE / Knob | `AUDIO_VERIFIED` | Honest `%` readout (no invented IPS) |
| 6 | `HYDRA_DSP_PARAM_TAPE_AGE` | `tapeAge` | `0..100 %` | `40` | `40` | `AudioParam p_6` | TAPE / Knob | `AUDIO_VERIFIED` | HF rolloff / magnetic wear |
| 7 | `HYDRA_DSP_PARAM_HEAD_BUMP` | `headBumpAmount` | `0..100 %` | `30` | `30` | `AudioParam p_7` | TAPE / Knob | `AUDIO_VERIFIED` | Low-end resonant head bump |
| 8 | `HYDRA_DSP_PARAM_AZIMUTH` | `azimuthError` | `0..100 %` | `10` | `10` | `AudioParam p_8` | TAPE / Knob | `AUDIO_VERIFIED` | Inter-channel phase/delay shift |
| 9 | `HYDRA_DSP_PARAM_FLUTTER_RATE` | `flutterRate` | `0.1..20 Hz` | `6.0` | `6.0` | `AudioParam p_9` | TAPE / Knob | `CONDITIONAL` | Requires `flutterDepth > 0` |
| 10 | `HYDRA_DSP_PARAM_WOW_RATE` | `wowRate` | `0.1..5 Hz` | `0.8` | `0.8` | `AudioParam p_10` | TAPE / Knob | `CONDITIONAL` | Requires `wowDepth > 0` |
| 11 | `HYDRA_DSP_PARAM_DELAY_ACTIVE` | `delayActive` | `0..1` | `1` | `0` | `Message setParam` | HEADER/ECHO / Toggle | `AUDIO_VERIFIED` | Intentional Web `1` vs C-API `0` default |
| 12 | `HYDRA_DSP_PARAM_DELAY_MS` | `delayTimeMs` | `10..2000 ms` | `500` | `500` | `AudioParam p_12` | ECHO / Knob | `AUDIO_VERIFIED` | Active when `delayActive=1`, `headsMusical=0` |
| 13 | `HYDRA_DSP_PARAM_FEEDBACK` | `feedback` | `0..100 %` | `40` | `40` | `AudioParam p_13` | ECHO / Knob | `AUDIO_VERIFIED` | Active when `delayActive=1` |
| 14 | `HYDRA_DSP_PARAM_DRY_WET` | `dryWet` | `0..100 %` | `50` | `50` | `AudioParam p_14` | ECHO / Knob | `AUDIO_VERIFIED` | Tape texture dry/wet blend |
| 15 | `HYDRA_DSP_PARAM_DELAY_WET` | `delayWet` | `0..100 %` | `50` | `50` | `AudioParam p_15` | ECHO / Knob | `AUDIO_VERIFIED` | Echo wet return level (distinct from `dryWet`) |
| 16 | `HYDRA_DSP_PARAM_ACTIVE_HEADS` | `activeHeads` | `1..7` | `4` | `4` | `Message setParam` | HEADS / 3-Head Mask | `AUDIO_VERIFIED` | Bitmask H1=1, H2=2, H3=4 (never 0) |
| 17 | `HYDRA_DSP_PARAM_BPM` | `bpm` | `30..300 BPM` | `120` | `120` | `AudioParam p_17` | HEADS / Knob + Tap | `CONDITIONAL` | Requires `headsMusical=1` or `reverseMode=0` |
| 18 | `HYDRA_DSP_PARAM_HEADS_MUSICAL` | `headsMusical` | `0..1` | `0` | `0` | `Message setParam` | HEADS / Toggle | `CONDITIONAL` | Requires `delayActive=1` & `delayTimeMs != beatMs` |
| 19 | `HYDRA_DSP_PARAM_GUITAR_FOCUS` | `guitarFocus` | `0..1` | `0` | `0` | `Message setParam` | ECHO / Toggle | `AUDIO_VERIFIED` | 150 Hz–5 kHz bandpass shaping |
| 20 | `HYDRA_DSP_PARAM_TONE` | `tone` | `0..100 %` | `50` | `50` | `AudioParam p_20` | ECHO / Knob | `AUDIO_VERIFIED` | Tape/echo tonal tilt |
| 21 | `HYDRA_DSP_PARAM_PING_PONG` | `pingPong` | `0..1` | `0` | `0` | `Message setParam` | ECHO / Toggle | `CONDITIONAL` | Requires `delayActive=1` & `feedback > 0` (stereo L->R bounce) |
| 22 | `HYDRA_DSP_PARAM_FREEZE` | `freeze` | `0..1` | `0` | `0` | `Message setParam` | PERFORMANCE / Toggle | `CONDITIONAL` | Requires `delayActive=1` & populated buffer |
| 23 | `HYDRA_DSP_PARAM_REVERSE` | `reverse` | `0..1` | `0` | `0` | `Message setParam` | REVERSE / Toggle | `CONDITIONAL` | Requires `delayActive=1` & `warpActive=0` |
| 24 | `HYDRA_DSP_PARAM_REVERSE_SMEAR` | `reverseSmear` | `0..1` | `0` | `0` | `Message setParam` | REVERSE / Toggle | `CONDITIONAL` | Requires `delayActive=1` & `reverse=1` |
| 25 | `HYDRA_DSP_PARAM_SPRING` | `spring` | `0..1` | `0` | `0` | `Message setParam` | SPRING / Toggle | `AUDIO_VERIFIED` | Spring tank bypass/enable |
| 26 | `HYDRA_DSP_PARAM_SPRING_DECAY` | `springDecay` | `0..100 %` | `60` | `60` | `AudioParam p_26` | SPRING / Knob | `CONDITIONAL` | Requires `spring=1` & `springMix > 0` |
| 27 | `HYDRA_DSP_PARAM_SPRING_DAMPING` | `springDamping` | `0..100 %` | `45` | `45` | `AudioParam p_27` | SPRING / Knob | `CONDITIONAL` | Requires `spring=1` & `springMix > 0` |
| 28 | `HYDRA_DSP_PARAM_SPRING_MIX` | `springMix` | `0..100 %` | `50` | `50` | `AudioParam p_28` | SPRING / Knob | `CONDITIONAL` | Requires `spring=1` |
| 29 | `HYDRA_DSP_PARAM_RESET` | `reset` | `0..1` (momentary) | `0` | `0` | `Message reset` | PERFORMANCE / Button | `AUDIO_VERIFIED` | Momentary buffer clear; excluded from presets |
| 30 | `HYDRA_DSP_PARAM_WARP_ACTIVE` | `warpActive` | `0..1` | `0` | `0` | `Message setParam` | WARP / Toggle | `CONDITIONAL` | Requires `delayActive=1` & `warpSpeed != 1.0` |
| 31 | `HYDRA_DSP_PARAM_WARP_SPEED` | `warpSpeed` | `0.0..2.0 x` | `1.0` | `1.0` | `AudioParam p_31` | WARP / Knob | `CONDITIONAL` | Requires `delayActive=1` & `warpActive=1` |
| 32 | `HYDRA_DSP_PARAM_WARP_GRAIN_MS` | `warpGrainMs` | `20..400 ms` | `80` | `80` | `AudioParam p_32` | WARP / Knob | `CONDITIONAL` | Requires `delayActive=1` & `warpActive=1` |
| 33 | `HYDRA_DSP_PARAM_WARP_STEREO` | `warpStereo` | `0.0..1.0` | `0.5` | `0.5` | `AudioParam p_33` | WARP / Knob | `CONDITIONAL` | Requires `delayActive=1` & `warpActive=1` |
| 34 | `HYDRA_DSP_PARAM_WARP_FEEDBACK` | `warpFeedback` | `0..100 %` | `0` | `0` | `AudioParam p_34` | WARP / Knob | `CONDITIONAL` | Requires `delayActive=1` & `warpActive=1` |
| 35 | `HYDRA_DSP_PARAM_WARP_MODE` | `warpMode` | `0..3` | `0` | `0` | `Message setParam` | WARP / 4-Way Switch | `CONDITIONAL` | `2-TAP SMOOTH`, `1-TAP SMOOTH`, `1-TAP RAW`, `2-TAP RAW` |
| 36 | `HYDRA_DSP_PARAM_REVERSE_MODE` | `reverseMode` | `0..2` | `0` | `0` | `Message setParam` | REVERSE / 3-Way Switch | `CONDITIONAL` | `0=RHYTHM`, `1=FREE`, `2=LEGACY` |
| 37 | `HYDRA_DSP_PARAM_REVERSE_DIVISION` | `reverseDivision` | `0..8` | `0` | `0` | `Message setParam` | REVERSE / 9-Way Div | `CONDITIONAL` | Active when `reverse=1` & `reverseMode=0` |

## 4. Machine-Readable Verification
- Inventory source of truth: `ui/hydra/model/hydra_param_inventory.json`.
- Automated cross-layer test: `ui/tests/warehouse_ui.test.mjs` (Test 18) + `python3 tests/core/web_param_ids_check.py`.
- Both **PASS** with 0 mismatches across all 38 IDs.
