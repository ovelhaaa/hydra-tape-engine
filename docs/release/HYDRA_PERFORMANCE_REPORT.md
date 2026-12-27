# HYDRA Magnetic Tape Echo — Performance & Diagnostic Report

## Report Provenance & Summary

- **Product Version:** `0.3.0-beta.1`
- **Commit SHA:** `9838a7ecf15758b6afd04ca13c6961fe7073ffe3`
- **GitHub Actions Run ID:** `52037613115`
- **Build Classification:** `pr-verification-build`
- **Measured Platforms Included:** Linux x64, Windows x64
- **Consolidated Status:** **PASS**

| Platform | Status | Checked Blocks | Failed Blocks | Non-Finite Samples | Notes |
| :--- | :---: | ---: | ---: | ---: | :--- |
| Linux x64 | **PASS** | `15186` | `0` | `0` | All checked blocks passed with zero failures and zero non-finite samples |
| Windows x64 | **PASS** | `15186` | `0` | `0` | All checked blocks passed with zero failures and zero non-finite samples |

> **Methodological Notice & Limitations:**
> - Measurements captured on virtualized/shared runners (local Linux VM or GitHub Actions runners) provide comparative profiling and regression detection, **not guaranteed worst-case real-time performance on end-user production DAW machines**.
> - Memory numbers reflect OS process Resident Set Size (`os-rss`). OS RSS alone does **not** prove the absence of real-time heap allocations; allocation-free verification requires dedicated RT-allocator hook or sanitizer instrumentation.
> - Missing or omitted stability metrics are NEVER rendered as `0 observed`; they are explicitly classified as `NOT TESTED`, `BLOCKED`, or `INCOMPLETE`.
> - A consolidated report alone does **not** constitute maintainer approval for external beta distribution.

## Linux x64 (Measured Binary Bundle)

- **Product:** HYDRA (`0.3.0-beta.1`)
- **Platform / Compiler:** Linux x64 / GCC 13.3.0
- **Commit SHA:** `9838a7ecf15758b6afd04ca13c6961fe7073ffe3`
- **VST3 SDK:** `v3.8.1_build_84`
- **Benchmark Configuration:** profile=`quick`, recordedProfiles=`35`
- **Timestamp (UTC):** `2026-12-27T01:26:56Z`
- **Overall Test Bench Status:** **PASS**
- **Performance & Stability Classification:** **PASS** — All checked blocks passed with zero failures and zero non-finite samples
- **Checked Audio Blocks (`perf_checked_blocks`):** `15186`
- **Failed Audio Blocks (`perf_failed_blocks`):** `0`
- **Non-Finite Samples (`perf_nan_inf_samples`):** `0` (Left: `0`, Right: `0`, Affected Frames: `0`)

### Audio Processing Latency & Real-Time Budget

| Scenario | SR (Hz) | Block | GUI | Inst | Mean (µs) | P95 (µs) | P99 (µs) | Max (µs) | Budget % | RSS (MB) |
| :--- | ---: | ---: | :---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Init Preset (44.1k/32) | 44100 | 32 | Closed | 1 | 6.06 | 6.07 | 6.15 | 21.40 | 0.83% | 49.3 |
| Init Preset (44.1k/64) | 44100 | 64 | Closed | 1 | 11.91 | 11.92 | 18.53 | 23.70 | 0.82% | 49.3 |
| Init Preset (44.1k/128) | 44100 | 128 | Closed | 1 | 23.24 | 23.48 | 30.81 | 32.28 | 0.80% | 49.3 |
| Init Preset (44.1k/256) | 44100 | 256 | Closed | 1 | 45.52 | 47.45 | 54.70 | 59.59 | 0.78% | 49.3 |
| Init Preset (44.1k/512) | 44100 | 512 | Closed | 1 | 91.66 | 97.22 | 104.79 | 136.21 | 0.79% | 49.3 |
| Init Preset (44.1k/1024) | 44100 | 1024 | Closed | 1 | 183.37 | 192.17 | 195.68 | 214.69 | 0.79% | 49.3 |
| Init Preset (48k/32) | 48000 | 32 | Closed | 1 | 6.13 | 6.16 | 6.80 | 18.36 | 0.92% | 49.3 |
| Init Preset (48k/64) | 48000 | 64 | Closed | 1 | 12.03 | 12.04 | 16.11 | 19.17 | 0.90% | 49.3 |
| Init Preset (48k/128) | 48000 | 128 | Closed | 1 | 23.65 | 23.86 | 31.61 | 35.56 | 0.89% | 49.3 |
| Init Preset (48k/256) | 48000 | 256 | Closed | 1 | 46.25 | 48.58 | 54.87 | 57.03 | 0.87% | 49.3 |
| Init Preset (48k/512) | 48000 | 512 | Closed | 1 | 91.63 | 97.16 | 101.39 | 137.76 | 0.86% | 49.3 |
| Init Preset (48k/1024) | 48000 | 1024 | Closed | 1 | 183.27 | 189.73 | 194.70 | 210.85 | 0.86% | 49.3 |
| Init Preset (96k/32) | 96000 | 32 | Closed | 1 | 6.14 | 6.19 | 8.00 | 19.42 | 1.84% | 49.3 |
| Init Preset (96k/64) | 96000 | 64 | Closed | 1 | 12.05 | 12.05 | 18.43 | 19.10 | 1.81% | 49.3 |
| Init Preset (96k/128) | 96000 | 128 | Closed | 1 | 23.88 | 23.87 | 30.35 | 36.42 | 1.79% | 49.3 |
| Init Preset (96k/256) | 96000 | 256 | Closed | 1 | 46.96 | 49.82 | 55.73 | 60.31 | 1.76% | 49.3 |
| Init Preset (96k/512) | 96000 | 512 | Closed | 1 | 92.41 | 99.56 | 107.95 | 131.38 | 1.73% | 49.3 |
| Init Preset (96k/1024) | 96000 | 1024 | Closed | 1 | 184.82 | 193.91 | 199.80 | 480.09 | 1.73% | 49.3 |
| Bypass (48k/128) | 48000 | 128 | Closed | 1 | 0.22 | 0.22 | 0.23 | 0.27 | 0.01% | 49.3 |
| Three Heads Active (48k/128) | 48000 | 128 | Closed | 1 | 26.62 | 26.87 | 33.54 | 39.57 | 1.00% | 49.3 |
| High Feedback 90% (48k/128) | 48000 | 128 | Closed | 1 | 26.56 | 26.90 | 33.12 | 34.32 | 1.00% | 49.3 |
| Reverse Mode (48k/128) | 48000 | 128 | Closed | 1 | 26.36 | 27.47 | 33.83 | 35.40 | 0.99% | 49.3 |
| Warp Mode (48k/128) | 48000 | 128 | Closed | 1 | 20.24 | 20.49 | 28.47 | 33.89 | 0.76% | 49.3 |
| Wow & Flutter Heavy (48k/128) | 48000 | 128 | Closed | 1 | 23.89 | 28.95 | 32.25 | 44.95 | 0.90% | 49.3 |
| Freeze Sustain (48k/128) | 48000 | 128 | Closed | 1 | 20.63 | 20.57 | 26.94 | 35.98 | 0.77% | 49.3 |
| Combined Intensive (48k/128, Editor Closed) | 48000 | 128 | Closed | 1 | 23.58 | 23.86 | 30.49 | 33.60 | 0.88% | 49.3 |
| Init Preset (48k/128, Editor Open) | 48000 | 128 | Open | 1 | 23.94 | 26.36 | 36.90 | 39.76 | 0.90% | 49.3 |
| Combined Intensive (48k/128, Editor Open) | 48000 | 128 | Open | 1 | 24.05 | 27.09 | 37.24 | 38.88 | 0.90% | 49.3 |
| Multi-Instance Sequential | 48000 | 128 | Closed | 1 | 23.73 | 23.94 | 33.49 | 44.36 | 0.89% | 49.3 |
| Multi-Instance Sequential | 48000 | 128 | Closed | 2 | 47.32 | 52.50 | 56.96 | 57.22 | 1.77% | 49.3 |
| Multi-Instance Parallel | 48000 | 128 | Closed | 2p | 81.73 | 94.95 | 128.18 | 175.13 | 3.06% | 49.3 |
| Multi-Instance Sequential | 48000 | 128 | Closed | 4 | 95.26 | 107.02 | 111.73 | 119.38 | 3.57% | 55.2 |
| Multi-Instance Parallel | 48000 | 128 | Closed | 4p | 150.04 | 176.78 | 193.12 | 207.63 | 5.63% | 55.2 |
| Multi-Instance Sequential | 48000 | 128 | Closed | 8 | 188.70 | 196.65 | 197.49 | 198.94 | 7.08% | 78.8 |
| Multi-Instance Parallel | 48000 | 128 | Closed | 8p | 277.55 | 326.84 | 397.93 | 408.08 | 10.41% | 78.8 |

### Memory Profile (OS Resident Set Size — RSS)

| Lifecycle Phase | RSS (MB) | Delta vs Startup (KB) | Measurement Method |
| :--- | ---: | ---: | :--- |
| `01_startup` | 5.05 | 128 | `os-rss` |
| `02_binary_loaded` | 10.66 | 5864 | `os-rss` |
| `03_metadata_and_params` | 11.28 | 6504 | `os-rss` |
| `04_after_gui_suite` | 49.22 | 45348 | `os-rss` |
| `05_after_audio_matrix` | 49.22 | 45348 | `os-rss` |
| `06_after_automation` | 49.22 | 45348 | `os-rss` |
| `07_after_state_suite` | 49.22 | 45348 | `os-rss` |
| `08_after_perf_benchmarks` | 40.55 | 36480 | `os-rss` |
| `09_after_module_unload` | 40.55 | 36480 | `os-rss` |

## Windows x64 (Measured Binary Bundle)

- **Product:** HYDRA (`0.3.0-beta.1`)
- **Platform / Compiler:** Windows x64 / clang-cl 19.1.5
- **Commit SHA:** `9838a7ecf15758b6afd04ca13c6961fe7073ffe3`
- **VST3 SDK:** `v3.8.1_build_84`
- **Benchmark Configuration:** profile=`quick`, recordedProfiles=`35`
- **Timestamp (UTC):** `2026-12-27T01:27:21Z`
- **Overall Test Bench Status:** **PASS**
- **Performance & Stability Classification:** **PASS** — All checked blocks passed with zero failures and zero non-finite samples
- **Checked Audio Blocks (`perf_checked_blocks`):** `15186`
- **Failed Audio Blocks (`perf_failed_blocks`):** `0`
- **Non-Finite Samples (`perf_nan_inf_samples`):** `0` (Left: `0`, Right: `0`, Affected Frames: `0`)

### Audio Processing Latency & Real-Time Budget

| Scenario | SR (Hz) | Block | GUI | Inst | Mean (µs) | P95 (µs) | P99 (µs) | Max (µs) | Budget % | RSS (MB) |
| :--- | ---: | ---: | :---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Init Preset (44.1k/32) | 44100 | 32 | Closed | 1 | 4.99 | 5.80 | 5.90 | 10.20 | 0.69% | 61.5 |
| Init Preset (44.1k/64) | 44100 | 64 | Closed | 1 | 9.88 | 11.12 | 11.71 | 51.30 | 0.68% | 61.5 |
| Init Preset (44.1k/128) | 44100 | 128 | Closed | 1 | 19.19 | 19.30 | 22.80 | 33.10 | 0.66% | 61.5 |
| Init Preset (44.1k/256) | 44100 | 256 | Closed | 1 | 37.37 | 38.10 | 38.30 | 64.40 | 0.64% | 61.5 |
| Init Preset (44.1k/512) | 44100 | 512 | Closed | 1 | 74.21 | 75.50 | 76.96 | 118.10 | 0.64% | 61.5 |
| Init Preset (44.1k/1024) | 44100 | 1024 | Closed | 1 | 148.83 | 152.20 | 173.44 | 193.20 | 0.64% | 61.5 |
| Init Preset (48k/32) | 48000 | 32 | Closed | 1 | 5.04 | 5.80 | 5.90 | 5.90 | 0.76% | 62.0 |
| Init Preset (48k/64) | 48000 | 64 | Closed | 1 | 9.81 | 9.90 | 11.50 | 35.40 | 0.74% | 62.0 |
| Init Preset (48k/128) | 48000 | 128 | Closed | 1 | 19.14 | 19.30 | 22.70 | 22.90 | 0.72% | 62.0 |
| Init Preset (48k/256) | 48000 | 256 | Closed | 1 | 37.54 | 38.30 | 38.50 | 77.90 | 0.70% | 62.0 |
| Init Preset (48k/512) | 48000 | 512 | Closed | 1 | 74.46 | 76.40 | 77.30 | 107.40 | 0.70% | 62.0 |
| Init Preset (48k/1024) | 48000 | 1024 | Closed | 1 | 149.54 | 151.60 | 189.01 | 301.10 | 0.70% | 62.0 |
| Init Preset (96k/32) | 96000 | 32 | Closed | 1 | 5.02 | 5.80 | 5.90 | 5.90 | 1.50% | 68.0 |
| Init Preset (96k/64) | 96000 | 64 | Closed | 1 | 9.76 | 11.30 | 11.40 | 16.90 | 1.46% | 68.0 |
| Init Preset (96k/128) | 96000 | 128 | Closed | 1 | 19.40 | 20.30 | 26.90 | 50.70 | 1.46% | 68.0 |
| Init Preset (96k/256) | 96000 | 256 | Closed | 1 | 37.74 | 38.00 | 38.31 | 111.40 | 1.42% | 68.0 |
| Init Preset (96k/512) | 96000 | 512 | Closed | 1 | 74.33 | 75.50 | 80.24 | 102.10 | 1.39% | 68.0 |
| Init Preset (96k/1024) | 96000 | 1024 | Closed | 1 | 148.47 | 152.00 | 166.52 | 209.00 | 1.39% | 68.0 |
| Bypass (48k/128) | 48000 | 128 | Closed | 1 | 0.15 | 0.20 | 0.20 | 0.20 | 0.01% | 62.0 |
| Three Heads Active (48k/128) | 48000 | 128 | Closed | 1 | 21.55 | 21.80 | 25.20 | 26.90 | 0.81% | 62.0 |
| High Feedback 90% (48k/128) | 48000 | 128 | Closed | 1 | 21.59 | 21.70 | 25.30 | 60.90 | 0.81% | 62.0 |
| Reverse Mode (48k/128) | 48000 | 128 | Closed | 1 | 20.58 | 20.70 | 25.10 | 62.30 | 0.77% | 62.0 |
| Warp Mode (48k/128) | 48000 | 128 | Closed | 1 | 15.87 | 16.10 | 18.80 | 19.20 | 0.59% | 62.0 |
| Wow & Flutter Heavy (48k/128) | 48000 | 128 | Closed | 1 | 19.30 | 19.30 | 22.60 | 82.70 | 0.72% | 62.0 |
| Freeze Sustain (48k/128) | 48000 | 128 | Closed | 1 | 16.92 | 16.90 | 18.23 | 91.60 | 0.63% | 62.0 |
| Combined Intensive (48k/128, Editor Closed) | 48000 | 128 | Closed | 1 | 18.57 | 18.80 | 21.60 | 21.80 | 0.70% | 62.0 |
| Init Preset (48k/128, Editor Open) | 48000 | 128 | Open | 1 | 26.01 | 36.92 | 57.31 | 412.60 | 0.97% | 53.3 |
| Combined Intensive (48k/128, Editor Open) | 48000 | 128 | Open | 1 | 25.04 | 39.73 | 54.02 | 358.70 | 0.94% | 55.4 |
| Multi-Instance Sequential | 48000 | 128 | Closed | 1 | 19.03 | 22.10 | 22.20 | 33.70 | 0.71% | 54.8 |
| Multi-Instance Sequential | 48000 | 128 | Closed | 2 | 37.40 | 43.91 | 44.18 | 44.40 | 1.40% | 60.7 |
| Multi-Instance Parallel | 48000 | 128 | Closed | 2p | 52.16 | 58.98 | 81.28 | 109.30 | 1.96% | 60.8 |
| Multi-Instance Sequential | 48000 | 128 | Closed | 4 | 81.78 | 98.64 | 139.88 | 444.90 | 3.07% | 72.6 |
| Multi-Instance Parallel | 48000 | 128 | Closed | 4p | 86.68 | 97.44 | 116.03 | 120.10 | 3.25% | 72.6 |
| Multi-Instance Sequential | 48000 | 128 | Closed | 8 | 153.40 | 177.70 | 247.62 | 302.90 | 5.75% | 96.2 |
| Multi-Instance Parallel | 48000 | 128 | Closed | 8p | 117.25 | 127.75 | 131.95 | 135.90 | 4.40% | 96.2 |

### Memory Profile (OS Resident Set Size — RSS)

| Lifecycle Phase | RSS (MB) | Delta vs Startup (KB) | Measurement Method |
| :--- | ---: | ---: | :--- |
| `01_startup` | 5.01 | 20 | `os-rss` |
| `02_binary_loaded` | 11.33 | 6492 | `os-rss` |
| `03_metadata_and_params` | 11.96 | 7144 | `os-rss` |
| `04_after_gui_suite` | 55.50 | 51720 | `os-rss` |
| `05_after_audio_matrix` | 56.36 | 52604 | `os-rss` |
| `06_after_automation` | 56.39 | 52636 | `os-rss` |
| `07_after_state_suite` | 57.18 | 53444 | `os-rss` |
| `08_after_perf_benchmarks` | 49.03 | 45104 | `os-rss` |
| `09_after_module_unload` | 15.36 | 10624 | `os-rss` |
