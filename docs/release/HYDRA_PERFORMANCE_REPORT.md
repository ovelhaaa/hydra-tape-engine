# HYDRA Magnetic Tape Echo — Performance & Diagnostic Report (M3.3)

> **Methodological Notice:**
> - Measurements captured on virtualized/shared runners (local Linux VM or GitHub Actions runners) provide comparative profiling and regression detection, **not guaranteed worst-case real-time performance on end-user production DAW machines**.
> - Memory numbers reflect OS process Resident Set Size (`os-rss`). OS RSS alone does **not** prove the absence of real-time heap allocations; allocation-free verification requires dedicated RT-allocator hook or sanitizer instrumentation.

## Linux x64 (Measured Binary Bundle)

- **Product:** HYDRA (`0.3.0-beta.1`)
- **Platform / Compiler:** Linux x64 / GCC 13.3.0
- **Commit SHA:** `1e9857ff9fb8fc4659ace6da75ff6519df078da5`
- **VST3 SDK:** `v3.8.1_build_84`
- **Timestamp (UTC):** `2026-12-26T21:43:42Z`
- **Overall Test Bench Status:** **PASS**
- **Numerical Stability (NaN / Inf during benchmarks):** `0` observed

### Audio Processing Latency & Real-Time Budget

| Scenario | SR (Hz) | Block | GUI | Inst | Mean (µs) | P95 (µs) | P99 (µs) | Max (µs) | Budget % | RSS (MB) |
| :--- | ---: | ---: | :---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Init Preset (44.1k/32) | 44100 | 32 | Closed | 1 | 7.56 | 7.58 | 11.61 | 31.16 | 1.04% | 49.0 |
| Init Preset (44.1k/64) | 44100 | 64 | Closed | 1 | 14.84 | 14.67 | 24.93 | 47.23 | 1.02% | 49.0 |
| Init Preset (44.1k/128) | 44100 | 128 | Closed | 1 | 28.38 | 28.84 | 36.09 | 40.94 | 0.98% | 49.0 |
| Init Preset (44.1k/256) | 44100 | 256 | Closed | 1 | 55.37 | 61.17 | 67.70 | 74.93 | 0.95% | 49.0 |
| Init Preset (44.1k/512) | 44100 | 512 | Closed | 1 | 108.63 | 115.09 | 120.37 | 121.48 | 0.94% | 49.0 |
| Init Preset (44.1k/1024) | 44100 | 1024 | Closed | 1 | 221.37 | 235.76 | 238.71 | 257.82 | 0.95% | 49.0 |
| Init Preset (48k/32) | 48000 | 32 | Closed | 1 | 7.57 | 7.68 | 8.15 | 16.83 | 1.14% | 49.0 |
| Init Preset (48k/64) | 48000 | 64 | Closed | 1 | 14.96 | 14.90 | 22.91 | 30.76 | 1.12% | 49.0 |
| Init Preset (48k/128) | 48000 | 128 | Closed | 1 | 28.95 | 29.31 | 36.57 | 44.47 | 1.08% | 49.0 |
| Init Preset (48k/256) | 48000 | 256 | Closed | 1 | 56.37 | 62.01 | 65.63 | 85.76 | 1.06% | 49.0 |
| Init Preset (48k/512) | 48000 | 512 | Closed | 1 | 111.02 | 116.67 | 126.81 | 138.91 | 1.04% | 49.0 |
| Init Preset (48k/1024) | 48000 | 1024 | Closed | 1 | 221.98 | 230.97 | 236.90 | 243.16 | 1.04% | 49.0 |
| Init Preset (96k/32) | 96000 | 32 | Closed | 1 | 7.56 | 7.67 | 8.43 | 17.01 | 2.27% | 49.0 |
| Init Preset (96k/64) | 96000 | 64 | Closed | 1 | 14.81 | 14.88 | 22.07 | 22.60 | 2.22% | 49.0 |
| Init Preset (96k/128) | 96000 | 128 | Closed | 1 | 29.34 | 29.47 | 36.53 | 37.40 | 2.20% | 49.0 |
| Init Preset (96k/256) | 96000 | 256 | Closed | 1 | 57.58 | 62.07 | 66.23 | 116.05 | 2.16% | 49.0 |
| Init Preset (96k/512) | 96000 | 512 | Closed | 1 | 112.33 | 122.14 | 132.67 | 137.99 | 2.11% | 49.0 |
| Init Preset (96k/1024) | 96000 | 1024 | Closed | 1 | 223.42 | 236.40 | 238.62 | 261.10 | 2.10% | 49.0 |
| Bypass (48k/128) | 48000 | 128 | Closed | 1 | 0.29 | 0.30 | 0.30 | 0.36 | 0.01% | 49.0 |
| Three Heads Active (48k/128) | 48000 | 128 | Closed | 1 | 32.89 | 33.37 | 40.63 | 41.78 | 1.23% | 49.0 |
| High Feedback 90% (48k/128) | 48000 | 128 | Closed | 1 | 33.15 | 39.06 | 41.51 | 49.11 | 1.24% | 49.0 |
| Reverse Mode (48k/128) | 48000 | 128 | Closed | 1 | 32.98 | 35.51 | 44.98 | 51.44 | 1.24% | 49.0 |
| Warp Mode (48k/128) | 48000 | 128 | Closed | 1 | 24.63 | 25.02 | 35.06 | 43.80 | 0.92% | 49.0 |
| Wow & Flutter Heavy (48k/128) | 48000 | 128 | Closed | 1 | 28.99 | 29.22 | 38.50 | 50.11 | 1.09% | 49.0 |
| Freeze Sustain (48k/128) | 48000 | 128 | Closed | 1 | 26.25 | 26.60 | 33.73 | 34.38 | 0.98% | 49.0 |
| Combined Intensive (48k/128, Editor Closed) | 48000 | 128 | Closed | 1 | 29.11 | 29.57 | 37.47 | 44.46 | 1.09% | 49.0 |
| Init Preset (48k/128, Editor Open) | 48000 | 128 | Open | 1 | 29.39 | 35.27 | 45.95 | 52.64 | 1.10% | 49.0 |
| Combined Intensive (48k/128, Editor Open) | 48000 | 128 | Open | 1 | 29.74 | 36.28 | 46.52 | 50.67 | 1.11% | 49.0 |
| Multi-Instance Sequential | 48000 | 128 | Closed | 1 | 28.43 | 29.27 | 39.08 | 46.59 | 1.07% | 49.0 |
| Multi-Instance Sequential | 48000 | 128 | Closed | 2 | 56.91 | 62.26 | 68.15 | 70.20 | 2.13% | 49.0 |
| Multi-Instance Parallel | 48000 | 128 | Closed | 2p | 111.53 | 125.33 | 164.78 | 206.74 | 4.18% | 49.0 |
| Multi-Instance Sequential | 48000 | 128 | Closed | 4 | 114.95 | 131.13 | 134.64 | 150.78 | 4.31% | 54.9 |
| Multi-Instance Parallel | 48000 | 128 | Closed | 4p | 203.35 | 237.78 | 267.31 | 277.64 | 7.63% | 54.9 |
| Multi-Instance Sequential | 48000 | 128 | Closed | 8 | 230.55 | 239.86 | 243.45 | 261.73 | 8.65% | 78.5 |
| Multi-Instance Parallel | 48000 | 128 | Closed | 8p | 395.07 | 479.24 | 501.69 | 511.44 | 14.81% | 78.5 |

### Memory Profile (OS Resident Set Size — RSS)

| Lifecycle Phase | RSS (MB) | Delta vs Startup (KB) | Measurement Method |
| :--- | ---: | ---: | :--- |
| `01_startup` | 4.90 | 128 | `os-rss` |
| `02_binary_loaded` | 10.38 | 5736 | `os-rss` |
| `03_metadata_and_params` | 11.00 | 6376 | `os-rss` |
| `04_after_gui_suite` | 49.00 | 45292 | `os-rss` |
| `05_after_audio_matrix` | 49.00 | 45292 | `os-rss` |
| `06_after_automation` | 49.00 | 45292 | `os-rss` |
| `07_after_state_suite` | 49.00 | 45292 | `os-rss` |
| `08_after_perf_benchmarks` | 40.32 | 36404 | `os-rss` |
| `09_after_module_unload` | 40.32 | 36404 | `os-rss` |

## Windows x64 (Measured Binary Bundle)

- **Product:** HYDRA (`0.3.0-beta.1`)
- **Platform / Compiler:** Windows x64 / clang-cl 19.1.5
- **Commit SHA:** `1e9857ff9fb8fc4659ace6da75ff6519df078da5`
- **VST3 SDK:** `v3.8.1_build_84`
- **Timestamp (UTC):** `2026-12-26T21:43:24Z`
- **Overall Test Bench Status:** **PASS**
- **Numerical Stability (NaN / Inf during benchmarks):** `0` observed

### Audio Processing Latency & Real-Time Budget

| Scenario | SR (Hz) | Block | GUI | Inst | Mean (µs) | P95 (µs) | P99 (µs) | Max (µs) | Budget % | RSS (MB) |
| :--- | ---: | ---: | :---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Init Preset (44.1k/32) | 44100 | 32 | Closed | 1 | 7.18 | 7.60 | 22.00 | 197.30 | 0.99% | 57.5 |
| Init Preset (44.1k/64) | 44100 | 64 | Closed | 1 | 12.58 | 14.90 | 16.80 | 44.30 | 0.87% | 57.5 |
| Init Preset (44.1k/128) | 44100 | 128 | Closed | 1 | 24.39 | 24.81 | 29.50 | 29.70 | 0.84% | 57.5 |
| Init Preset (44.1k/256) | 44100 | 256 | Closed | 1 | 47.57 | 48.90 | 50.60 | 77.10 | 0.82% | 57.5 |
| Init Preset (44.1k/512) | 44100 | 512 | Closed | 1 | 94.05 | 96.70 | 101.16 | 130.40 | 0.81% | 57.5 |
| Init Preset (44.1k/1024) | 44100 | 1024 | Closed | 1 | 189.82 | 201.43 | 229.82 | 324.30 | 0.82% | 57.5 |
| Init Preset (48k/32) | 48000 | 32 | Closed | 1 | 6.34 | 7.50 | 7.60 | 12.80 | 0.95% | 58.0 |
| Init Preset (48k/64) | 48000 | 64 | Closed | 1 | 12.70 | 13.21 | 15.02 | 70.00 | 0.95% | 58.0 |
| Init Preset (48k/128) | 48000 | 128 | Closed | 1 | 24.33 | 24.70 | 29.60 | 31.70 | 0.91% | 58.0 |
| Init Preset (48k/256) | 48000 | 256 | Closed | 1 | 47.56 | 48.70 | 52.21 | 78.20 | 0.89% | 58.0 |
| Init Preset (48k/512) | 48000 | 512 | Closed | 1 | 94.11 | 96.61 | 97.40 | 145.30 | 0.88% | 58.0 |
| Init Preset (48k/1024) | 48000 | 1024 | Closed | 1 | 188.16 | 193.80 | 209.92 | 227.50 | 0.88% | 58.0 |
| Init Preset (96k/32) | 96000 | 32 | Closed | 1 | 6.45 | 7.60 | 7.60 | 14.50 | 1.93% | 63.9 |
| Init Preset (96k/64) | 96000 | 64 | Closed | 1 | 12.99 | 14.90 | 18.80 | 78.00 | 1.95% | 63.9 |
| Init Preset (96k/128) | 96000 | 128 | Closed | 1 | 24.74 | 25.52 | 29.51 | 34.20 | 1.86% | 63.9 |
| Init Preset (96k/256) | 96000 | 256 | Closed | 1 | 48.52 | 49.10 | 53.03 | 99.30 | 1.82% | 63.9 |
| Init Preset (96k/512) | 96000 | 512 | Closed | 1 | 95.43 | 97.70 | 103.98 | 170.30 | 1.79% | 63.9 |
| Init Preset (96k/1024) | 96000 | 1024 | Closed | 1 | 192.80 | 196.53 | 252.90 | 1043.10 | 1.81% | 63.9 |
| Bypass (48k/128) | 48000 | 128 | Closed | 1 | 0.19 | 0.20 | 0.20 | 0.20 | 0.01% | 58.0 |
| Three Heads Active (48k/128) | 48000 | 128 | Closed | 1 | 27.82 | 28.10 | 32.60 | 53.60 | 1.04% | 58.0 |
| High Feedback 90% (48k/128) | 48000 | 128 | Closed | 1 | 27.84 | 28.20 | 32.70 | 64.10 | 1.04% | 58.0 |
| Reverse Mode (48k/128) | 48000 | 128 | Closed | 1 | 27.85 | 28.91 | 34.82 | 50.40 | 1.04% | 58.0 |
| Warp Mode (48k/128) | 48000 | 128 | Closed | 1 | 21.63 | 21.90 | 27.40 | 42.00 | 0.81% | 58.0 |
| Wow & Flutter Heavy (48k/128) | 48000 | 128 | Closed | 1 | 24.33 | 24.70 | 29.30 | 31.40 | 0.91% | 58.0 |
| Freeze Sustain (48k/128) | 48000 | 128 | Closed | 1 | 21.96 | 22.11 | 27.50 | 48.50 | 0.82% | 58.0 |
| Combined Intensive (48k/128, Editor Closed) | 48000 | 128 | Closed | 1 | 24.72 | 24.91 | 29.80 | 55.30 | 0.93% | 58.0 |
| Init Preset (48k/128, Editor Open) | 48000 | 128 | Open | 1 | 35.75 | 53.35 | 402.24 | 474.40 | 1.34% | 55.2 |
| Combined Intensive (48k/128, Editor Open) | 48000 | 128 | Open | 1 | 35.47 | 57.81 | 394.55 | 421.40 | 1.33% | 55.2 |
| Multi-Instance Sequential | 48000 | 128 | Closed | 1 | 29.47 | 36.81 | 98.43 | 280.40 | 1.10% | 54.7 |
| Multi-Instance Sequential | 48000 | 128 | Closed | 2 | 49.22 | 58.80 | 59.34 | 60.30 | 1.85% | 60.5 |
| Multi-Instance Parallel | 48000 | 128 | Closed | 2p | 66.20 | 76.45 | 107.23 | 147.00 | 2.48% | 60.6 |
| Multi-Instance Sequential | 48000 | 128 | Closed | 4 | 98.55 | 117.62 | 118.46 | 118.60 | 3.70% | 72.4 |
| Multi-Instance Parallel | 48000 | 128 | Closed | 4p | 104.56 | 134.38 | 211.24 | 211.30 | 3.92% | 72.4 |
| Multi-Instance Sequential | 48000 | 128 | Closed | 8 | 198.64 | 237.00 | 241.16 | 274.80 | 7.45% | 96.0 |
| Multi-Instance Parallel | 48000 | 128 | Closed | 8p | 152.63 | 163.07 | 285.62 | 429.40 | 5.72% | 96.0 |

### Memory Profile (OS Resident Set Size — RSS)

| Lifecycle Phase | RSS (MB) | Delta vs Startup (KB) | Measurement Method |
| :--- | ---: | ---: | :--- |
| `01_startup` | 4.99 | 20 | `os-rss` |
| `02_binary_loaded` | 11.30 | 6484 | `os-rss` |
| `03_metadata_and_params` | 11.94 | 7132 | `os-rss` |
| `04_after_gui_suite` | 51.45 | 47588 | `os-rss` |
| `05_after_audio_matrix` | 52.33 | 48496 | `os-rss` |
| `06_after_automation` | 52.36 | 48528 | `os-rss` |
| `07_after_state_suite` | 52.84 | 49016 | `os-rss` |
| `08_after_perf_benchmarks` | 48.85 | 44928 | `os-rss` |
| `09_after_module_unload` | 15.49 | 10772 | `os-rss` |
