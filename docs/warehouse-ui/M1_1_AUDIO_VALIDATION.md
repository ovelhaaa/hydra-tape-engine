# HYDRA Milestone M1.1 — Deterministic Audio-Level Parameter Validation

## 1. Methodology

- **Harness:** `tests/core/warehouse_param_audio_validation.cpp` executed via `npm run test:audio-params` (`scripts/run_audio_param_validation.mjs`).
- **Engine Under Test:** Unmodified canonical native C++ DSP (`dsp/core/tape_core.cpp`, `dsp/core/hydra_dsp_c_api.cpp`, `include/hydra_dsp.h`), compiled with `g++ -std=c++17 -O2 -ffp-contract=off`.
- **Configuration:** 48,000 Hz stereo, 128-frame processing blocks, Web host default ranges & values (`DEFAULT_CONTROL_STATE`). Stochastic noise/dropout/wow/flutter are zeroed during unrelated parameter tests so measured differential energy reflects pure parameter response.
- **Pass Criteria:** All output samples finite (`!NaN`, `!Inf`) AND measurable differential RMS (`diffRms`) / peak (`diffPeak`) between baseline and modified value using an acoustically valid stimulus (`Continuous`, `RichBurst`, `LeftPannedBurst`, or `Silence` for hiss).

## 2. Summary Results

- **Command:** `npm run test:audio-params`
- **Status:** **PASS**
- **Parameters Tested:** **38 / 38** (37 user controls + momentary `reset` ID 29)
- **Direct `AUDIO_VERIFIED`:** **19**
- **Mode-Dependent `CONDITIONAL` (audio-verified with active prerequisite):** **19**
- **Non-Finite / Blow-up Events:** **0**
- **Execution Time:** `1454–1642 ms`

## 3. Exact Measured Audio Differentials (All 38 DSP IDs)

| ID | Key | Category | Baseline -> Test | `diffRms` | `diffPeak` | `stereoDiffDelta` | `testPeak` | Finite | Result |
|---:|---|---|---|---:|---:|---:|---:|---|---|
| 0 | `flutterDepth` | `AUDIO_VERIFIED` | `0 -> 40` | `0.005582` | `0.056124` | `0.007504` | `0.958819` | true | **PASS** |
| 1 | `wowDepth` | `AUDIO_VERIFIED` | `0 -> 35` | `0.004948` | `0.033715` | `0.007324` | `0.958845` | true | **PASS** |
| 2 | `dropoutSeverity` | `AUDIO_VERIFIED` | `0 -> 40` | `0.157364` | `0.694682` | `0.000110` | `0.753891` | true | **PASS** |
| 3 | `drive` | `AUDIO_VERIFIED` | `0 -> 95` | `0.613696` | `0.912534` | `0.000330` | `0.912534` | true | **PASS** |
| 4 | `noise` | `AUDIO_VERIFIED` | `0 -> 100` (silence) | `0.007068` | `0.026925` | `0.010056` | `0.026925` | true | **PASS** |
| 5 | `tapeSpeed` | `AUDIO_VERIFIED` | `5 -> 95` | `0.144220` | `0.386774` | `0.000103` | `0.753113` | true | **PASS** |
| 6 | `tapeAge` | `AUDIO_VERIFIED` | `0 -> 100` | `0.242771` | `0.618999` | `0.000180` | `0.538162` | true | **PASS** |
| 7 | `headBumpAmount` | `AUDIO_VERIFIED` | `0 -> 100` | `0.189045` | `0.325719` | `0.000002` | `0.905276` | true | **PASS** |
| 8 | `azimuthError` | `AUDIO_VERIFIED` | `0 -> 100` | `0.260037` | `1.307581` | `0.000000` | `0.902055` | true | **PASS** |
| 9 | `flutterRate` | `CONDITIONAL` | `1 -> 18 Hz` | `0.003759` | `0.033756` | `0.000841` | `0.958839` | true | **PASS** |
| 10 | `wowRate` | `CONDITIONAL` | `0.2 -> 4.5 Hz` | `0.039139` | `0.274487` | `0.059013` | `0.958882` | true | **PASS** |
| 11 | `delayActive` | `AUDIO_VERIFIED` | `0 -> 1` | `0.077621` | `0.697747` | `0.000022` | `0.697747` | true | **PASS** |
| 12 | `delayTimeMs` | `AUDIO_VERIFIED` | `150 -> 450 ms` | `0.111882` | `0.720244` | `0.000024` | `0.683483` | true | **PASS** |
| 13 | `feedback` | `AUDIO_VERIFIED` | `0 -> 80 %` | `0.036071` | `0.336638` | `0.000030` | `0.770363` | true | **PASS** |
| 14 | `dryWet` | `AUDIO_VERIFIED` | `0 -> 100 %` | `0.643606` | `1.318625` | `0.000205` | `0.906927` | true | **PASS** |
| 15 | `delayWet` | `AUDIO_VERIFIED` | `0 -> 95 %` | `0.092458` | `0.826869` | `0.000028` | `0.826869` | true | **PASS** |
| 16 | `activeHeads` | `AUDIO_VERIFIED` | `4 (H3) -> 7 (ALL)` | `0.077496` | `0.543616` | `0.000025` | `0.615881` | true | **PASS** |
| 17 | `bpm` | `CONDITIONAL` | `80 -> 180 BPM` | `0.115708` | `0.662092` | `0.000035` | `0.660671` | true | **PASS** |
| 18 | `headsMusical` | `CONDITIONAL` | `0 -> 1` | `0.069336` | `0.509883` | `0.000000` | `0.615884` | true | **PASS** |
| 19 | `guitarFocus` | `AUDIO_VERIFIED` | `0 -> 1` | `0.308971` | `0.658012` | `0.000045` | `0.627879` | true | **PASS** |
| 20 | `tone` | `AUDIO_VERIFIED` | `5 -> 95 %` | `0.152469` | `0.375509` | `0.000118` | `0.773375` | true | **PASS** |
| 21 | `pingPong` | `CONDITIONAL` | `0 -> 1` (L-panned) | `0.025711` | `0.229784` | `0.000871` | `0.662261` | true | **PASS** |
| 22 | `freeze` | `CONDITIONAL` | `0 -> 1` (at 0.30s) | `0.014896` | `0.108796` | `0.000002` | `0.696611` | true | **PASS** |
| 23 | `reverse` | `CONDITIONAL` | `0 -> 1` | `0.125525` | `1.260436` | `0.000007` | `0.695890` | true | **PASS** |
| 24 | `reverseSmear` | `CONDITIONAL` | `0 -> 1` | `0.159901` | `1.086312` | `0.152523` | `0.865459` | true | **PASS** |
| 25 | `spring` | `AUDIO_VERIFIED` | `0 -> 1` | `0.069295` | `0.596286` | `0.048609` | `0.285615` | true | **PASS** |
| 26 | `springDecay` | `CONDITIONAL` | `10 -> 95 %` | `0.067516` | `0.530400` | `0.015330` | `0.255524` | true | **PASS** |
| 27 | `springDamping` | `CONDITIONAL` | `5 -> 95 %` | `0.049892` | `0.304204` | `0.003224` | `0.323876` | true | **PASS** |
| 28 | `springMix` | `CONDITIONAL` | `0 -> 95 %` | `0.094044` | `0.809246` | `0.065977` | `0.370998` | true | **PASS** |
| 29 | `reset` | `AUDIO_VERIFIED` | `0 -> 1` (mid-tail) | `0.053638` | `0.245207` | `0.000029` | `0.861822` | true | **PASS** |
| 30 | `warpActive` | `CONDITIONAL` | `0 -> 1` | `0.340496` | `1.090063` | `0.293540` | `0.774809` | true | **PASS** |
| 31 | `warpSpeed` | `CONDITIONAL` | `0.5 -> 1.85 x` | `0.252542` | `1.034464` | `0.015316` | `0.729998` | true | **PASS** |
| 32 | `warpGrainMs` | `CONDITIONAL` | `30 -> 320 ms` | `0.242984` | `1.029642` | `0.017141` | `0.760837` | true | **PASS** |
| 33 | `warpStereo` | `CONDITIONAL` | `0.0 -> 1.0` | `0.102224` | `0.561337` | `0.144566` | `0.701599` | true | **PASS** |
| 34 | `warpFeedback` | `CONDITIONAL` | `0 -> 80 %` | `0.014080` | `0.154009` | `0.002401` | `0.745278` | true | **PASS** |
| 35 | `warpMode` | `CONDITIONAL` | `0 -> 2` | `0.306455` | `0.950814` | `0.210332` | `0.816340` | true | **PASS** |
| 36 | `reverseMode` | `CONDITIONAL` | `0 (RHYTHM) -> 1 (FREE)` | `0.102522` | `0.736910` | `0.000017` | `0.736015` | true | **PASS** |
| 37 | `reverseDivision` | `CONDITIONAL` | `0 (1/4) -> 4 (1/16)` | `0.102038` | `0.733209` | `0.000002` | `0.905880` | true | **PASS** |

## 4. Canonical Native DSP Regression & Golden Verification

All existing native core tests and golden audio fixtures were compiled and executed locally against the unmodified DSP:

- `smoke_core`: **PASS**
- `regression_core`: **PASS**
- `f2_wrap_contract`: **PASS**
- `audible_controls`: **PASS**
- `warp_core_test`: **PASS**
- `reverse_core_test`: **PASS**
- `transport_clock_test`: **PASS**
- `tap_tempo_test`: **PASS (20/20)**
- `midi_clock_test`: **PASS (23/23)**
- `abi_legacy_consumer` (frozen C ABI 1.2): **PASS**
- `golden_test.py` (`delay_modes`, `reset_state`, `param_automation`): **PASS** (`max_abs = 0.000000000000e+00`, `rmse = 0.000000000000e+00` across all 3 scenarios)
- `abi_symbols_check.py`: **PASS**
- `test_audio_task_invariants.py`: **PASS (3/3)**

## 5. Scope Boundary Honesty
- The measurements above prove deterministic audio-level behavior of all 38 parameters in the canonical native C++ DSP, combined with automated JS/TS bridge and worklet mapping checks.
- End-to-end live AudioWorklet WASM audio playback in Chrome remains **UNVERIFIED** inside this headless container (no `emcc` or Chrome binary) and is automated in `.github/workflows/warehouse-ui.yml` and `.github/workflows/web-pages.yml`.
