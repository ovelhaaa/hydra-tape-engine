# HYDRA Magnetic Tape Echo — Performance & Diagnostic Report (M3.3)

> **Methodological Notice:**
> - Measurements captured on virtualized/shared runners (local Linux VM or GitHub Actions runners) provide comparative profiling and regression detection, **not guaranteed worst-case real-time performance on end-user production DAW machines**.
> - Memory numbers reflect OS process Resident Set Size (`os-rss`). OS RSS alone does **not** prove the absence of real-time heap allocations; allocation-free verification requires dedicated RT-allocator hook or sanitizer instrumentation.

## Linux x64 (Measured Binary Bundle)

- **Product:** HYDRA (`0.3.0-beta.1`)
- **Platform / Compiler:** Linux x64 / GCC 13.3.0
- **Commit SHA:** `unknown`
- **VST3 SDK:** `v3.8.1_build_84`
- **Timestamp (UTC):** `2026-12-26T21:24:35Z`
- **Overall Test Bench Status:** **PASS**
- **Numerical Stability (NaN / Inf during benchmarks):** `0` observed

### Audio Processing Latency & Real-Time Budget

| Scenario | SR (Hz) | Block | GUI | Inst | Mean (µs) | P95 (µs) | P99 (µs) | Max (µs) | Budget % | RSS (MB) |
| :--- | ---: | ---: | :---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Init Preset (44.1k/32) | 44100 | 32 | Closed | 1 | 11.93 | 11.89 | 35.87 | 75.28 | 1.64% | 44.1 |
| Init Preset (44.1k/64) | 44100 | 64 | Closed | 1 | 23.85 | 26.92 | 59.32 | 96.28 | 1.64% | 44.1 |
| Init Preset (44.1k/128) | 44100 | 128 | Closed | 1 | 46.36 | 60.91 | 105.25 | 142.78 | 1.60% | 44.1 |
| Init Preset (44.1k/256) | 44100 | 256 | Closed | 1 | 95.95 | 155.02 | 200.01 | 378.00 | 1.65% | 44.1 |
| Init Preset (44.1k/512) | 44100 | 512 | Closed | 1 | 189.75 | 250.84 | 387.81 | 2074.25 | 1.63% | 44.1 |
| Init Preset (44.1k/1024) | 44100 | 1024 | Closed | 1 | 370.95 | 465.17 | 528.72 | 712.64 | 1.60% | 44.1 |
| Init Preset (48k/32) | 48000 | 32 | Closed | 1 | 13.16 | 16.05 | 62.66 | 136.76 | 1.97% | 44.1 |
| Init Preset (48k/64) | 48000 | 64 | Closed | 1 | 24.19 | 27.13 | 73.99 | 103.79 | 1.81% | 44.1 |
| Init Preset (48k/128) | 48000 | 128 | Closed | 1 | 60.97 | 89.05 | 261.64 | 3367.85 | 2.29% | 44.1 |
| Init Preset (48k/256) | 48000 | 256 | Closed | 1 | 93.54 | 140.41 | 171.00 | 356.56 | 1.75% | 44.1 |
| Init Preset (48k/512) | 48000 | 512 | Closed | 1 | 184.56 | 242.14 | 362.02 | 589.77 | 1.73% | 44.1 |
| Init Preset (48k/1024) | 48000 | 1024 | Closed | 1 | 368.13 | 451.38 | 598.42 | 914.99 | 1.73% | 44.1 |
| Init Preset (96k/32) | 96000 | 32 | Closed | 1 | 12.40 | 15.84 | 32.81 | 109.90 | 3.72% | 44.1 |
| Init Preset (96k/64) | 96000 | 64 | Closed | 1 | 24.50 | 29.68 | 57.39 | 137.16 | 3.67% | 44.1 |
| Init Preset (96k/128) | 96000 | 128 | Closed | 1 | 49.94 | 66.27 | 134.31 | 508.55 | 3.75% | 44.1 |
| Init Preset (96k/256) | 96000 | 256 | Closed | 1 | 94.28 | 113.39 | 161.16 | 647.45 | 3.54% | 44.1 |
| Init Preset (96k/512) | 96000 | 512 | Closed | 1 | 182.16 | 226.12 | 283.77 | 425.78 | 3.42% | 44.1 |
| Init Preset (96k/1024) | 96000 | 1024 | Closed | 1 | 368.08 | 427.81 | 622.72 | 982.06 | 3.45% | 44.1 |
| Bypass (48k/128) | 48000 | 128 | Closed | 1 | 0.42 | 0.47 | 0.49 | 5.88 | 0.02% | 44.1 |
| Three Heads Active (48k/128) | 48000 | 128 | Closed | 1 | 56.13 | 81.59 | 133.97 | 941.44 | 2.10% | 44.1 |
| High Feedback 90% (48k/128) | 48000 | 128 | Closed | 1 | 52.40 | 68.31 | 112.74 | 219.87 | 1.97% | 44.1 |
| Reverse Mode (48k/128) | 48000 | 128 | Closed | 1 | 54.01 | 73.69 | 126.65 | 157.69 | 2.02% | 44.1 |
| Warp Mode (48k/128) | 48000 | 128 | Closed | 1 | 40.70 | 45.10 | 88.33 | 272.49 | 1.53% | 44.1 |
| Wow & Flutter Heavy (48k/128) | 48000 | 128 | Closed | 1 | 47.95 | 69.36 | 113.89 | 135.37 | 1.80% | 44.1 |
| Freeze Sustain (48k/128) | 48000 | 128 | Closed | 1 | 43.34 | 62.34 | 115.78 | 229.74 | 1.63% | 44.1 |
| Combined Intensive (48k/128, Editor Closed) | 48000 | 128 | Closed | 1 | 49.91 | 70.87 | 108.48 | 137.21 | 1.87% | 44.1 |
| Init Preset (48k/128, Editor Open) | 48000 | 128 | Open | 1 | 62.48 | 83.17 | 148.01 | 2169.18 | 2.34% | 44.1 |
| Combined Intensive (48k/128, Editor Open) | 48000 | 128 | Open | 1 | 52.79 | 73.52 | 173.39 | 313.21 | 1.98% | 44.1 |
| Multi-Instance Sequential | 48000 | 128 | Closed | 1 | 47.09 | 65.17 | 100.06 | 143.76 | 1.77% | 44.1 |
| Multi-Instance Sequential | 48000 | 128 | Closed | 2 | 93.56 | 122.83 | 154.99 | 164.75 | 3.51% | 44.1 |
| Multi-Instance Parallel | 48000 | 128 | Closed | 2p | 169.72 | 328.83 | 354.66 | 357.66 | 6.36% | 44.2 |
| Multi-Instance Sequential | 48000 | 128 | Closed | 4 | 187.82 | 224.26 | 255.99 | 269.01 | 7.04% | 50.1 |
| Multi-Instance Parallel | 48000 | 128 | Closed | 4p | 246.07 | 373.22 | 654.74 | 699.41 | 9.23% | 50.1 |
| Multi-Instance Sequential | 48000 | 128 | Closed | 8 | 397.54 | 458.76 | 699.29 | 1179.95 | 14.91% | 73.7 |
| Multi-Instance Parallel | 48000 | 128 | Closed | 8p | 626.09 | 889.17 | 2082.97 | 2760.59 | 23.48% | 73.7 |

### Memory Profile (OS Resident Set Size — RSS)

| Lifecycle Phase | RSS (MB) | Delta vs Startup (KB) | Measurement Method |
| :--- | ---: | ---: | :--- |
| `01_startup` | 2.78 | 140 | `os-rss` |
| `02_binary_loaded` | 6.84 | 4304 | `os-rss` |
| `03_metadata_and_params` | 7.32 | 4796 | `os-rss` |
| `04_after_gui_suite` | 44.06 | 42412 | `os-rss` |
| `05_after_audio_matrix` | 44.14 | 42492 | `os-rss` |
| `06_after_automation` | 44.14 | 42492 | `os-rss` |
| `07_after_state_suite` | 44.14 | 42492 | `os-rss` |
| `08_after_perf_benchmarks` | 35.48 | 33628 | `os-rss` |
| `09_after_module_unload` | 35.48 | 33628 | `os-rss` |

## Windows x64

*Pending Windows CI artifact download (executed automatically in `.github/workflows/hydra-beta-distribution.yml`).*
