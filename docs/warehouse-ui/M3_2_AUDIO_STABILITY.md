# M3.2 — Audio Stability, Sample-Rate Matrix & Offline Rendering

## 1. Test Coverage Implemented in `AudioTestRunner`

- **Required Sample Rates:** `44100`, `48000`, `88200`, `96000` Hz.
- **Investigative High Sample Rates:** `176400`, `192000` Hz.
- **Block Sizes:** `1, 7, 16, 31, 32, 63, 64, 127, 128, 255, 256, 511, 512, 1024, 2048, 4096`, deterministic PRNG variable block sizes (`1..513`), alternating small/large blocks (`7, 2048, 1, 512, 16, 1024`), zero-sample parameter flushes (`numSamples == 0`), and both in-place and out-of-place stereo buffers.
- **9 Deterministic Synthetic Test Signals (`WavWriter`):** Silence, Stereo Impulse, Left-Only Impulse, Right-Only Impulse, 440 Hz Sine, White Noise, Log Frequency Sweep, Transient Burst, and Low-Level (-96 dBFS) Signal.
- **10 HYDRA Audio Scenarios:** All 7 factory presets (`Init Studio Tape`, `Dub Tri-Head Echo`, `Slapback Studio`, `Vintage Worn Oxide`, `Reverse Rhythmic`, `Accidental Warp`, `Spring Chamber Tails`) + `Extreme Feedback & All Heads`, `Tape Freeze Sustain`, and `Global Bypass Dry Pass`.
- **Transport & ProcessContext (`audio.transport_and_timing`):** 40/60/90/120/128/160/200 BPM, smooth tempo ramps, abrupt jumps, loop/rewind/seek, 7/8 time signature, missing/invalid tempo flags (`tempo = 0.0`, `state = 0`), `Host(120) -> Manual -> Host(120)` recovery, project restore at unchanged host BPM, and deterministic Head-1 impulse echo-delay measurement.
- **Offline Rendering & Unnormalized WAV Export (`audio.offline_and_wav_capture`):** Compares `kRealtime` (256), `kPrefetch` (512), and `kOffline` (4096) equivalence and exports unnormalized 32-bit IEEE float stereo WAV files (`audio/*.wav`) with zero automatic normalization so gain defects are never masked.

## 2. 176.4 kHz & 192 kHz High-Sample-Rate Investigation (Local Verified)

Before M3.2, `176400 Hz` and `192000 Hz` had not been numerically verified against `HydraDspAdapter` + canonical `dsp/core`. Local C++20 UBSan verification (`g++ -std=c++20 -O2 -fno-fast-math -fsanitize=undefined`) confirmed:

- `HydraDspAdapter::prepare()` accepts `[8000, 384000]` Hz and `hydra_dsp_create_v1_4()` allocates `6.0 s` stereo history cleanly (`1,152,000` frames at `192 kHz`, well below the `2,147,483,000`-frame guard).
- **Local `HydraDspAdapter` Matrix Results (All 16 Block Sizes `1..4096`, Transient Burst):**

| Sample Rate | Scope | Peak Abs | NaN / Inf | RT Heap Allocs | Local Status |
| :--- | :--- | :---: | :---: | :---: | :---: |
| `44100 Hz` | Required | `0.524146` | `0` | `0` | **PASS** |
| `48000 Hz` | Required | `0.512153` | `0` | `0` | **PASS** |
| `88200 Hz` | Required | `0.417472` | `0` | `0` | **PASS** |
| `96000 Hz` | Required | `0.481761` | `0` | `0` | **PASS** |
| `176400 Hz` | Investigative | `0.606714` | `0` | `0` | **PASS** |
| `192000 Hz` | Investigative | `0.706524` | `0` | `0` | **PASS** |

- **Existing Audio Parameter Validation (`npm run test:audio-params`):** `38/38` canonical DSP parameter IDs passed locally (`19` direct `AUDIO_VERIFIED`, `19` conditional `AUDIO_VERIFIED`, `1495 ms`).

## 3. Execution Status Boundary

- **Verified Locally:** Direct `HydraDspAdapter` + canonical `dsp/core` sample-rate (`44.1..192 kHz`) & 16-block-size matrix, `WavWriter` unnormalized float32 RIFF verification (explicitly tested with peak `2.5f` preserved unmodified), and `npm run test:audio-params`.
- **Automated in CI:** Full compiled `HYDRA.vst3` binary `IAudioProcessor::process()` stability matrix, ProcessContext transitions, `kRealtime`/`kPrefetch`/`kOffline` equivalence, and WAV artifact generation on Linux and Windows.
