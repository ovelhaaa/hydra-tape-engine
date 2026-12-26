# M3.2 — Audio Performance & Multi-Instance Scaling Benchmarks

## 1. Benchmark Methodology (`PerformanceMonitor` + `AudioTestRunner`)

For every benchmark profile, `AudioTestRunner::runPerformanceAndMultiInstance()` runs warmup blocks followed by timed steady-state iterations (`400` quick / `1500` extended / `4000` soak) and computes:
- **Latency percentiles:** `mean`, `median`, `P95`, `P99`, `P99.9`, `max` (microseconds).
- **Callback Budget %:** `(meanUs / blockDeadlineUs) * 100.0`, where `blockDeadlineUs = (blockSize / sampleRate) * 1e6`.
- **Offline Real-Time Factor (`xRT`):** `blockDeadlineUs / meanUs`.
- **Process RSS (MiB)** and **multi-instance scaling** (`1, 2, 4, 8` quick; `1, 2, 4, 8, 16, 32` extended/soak gated by `queryAvailableSystemRamMb() >= 2048 MiB`), both sequential and parallel (`std::async`).

All percentile records are serialized into `report.json`, rendered as Markdown tables in `report.md`, and plotted as inline SVG bar charts in `report.html`.

## 2. Local Measured Baseline (`HydraDspAdapter` + Canonical `dsp/core`)

Measured locally on Linux x64 (`g++ 12.2.0 -std=c++20 -O2 -fno-fast-math -fsanitize=undefined`, 600 blocks after 32-block warmup — note that UBSan adds ~15–25% overhead compared to clean Release binaries):

| Mode | SR / Block | Mean (µs) | P95 (µs) | P99 (µs) | Max (µs) | Budget % | Offline xRT | RT Allocs | RSS (MiB) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| Default Single-Head | `48 kHz / 64` | `50.91` | `56.05` | `62.69` | `94.31` | `3.82%` | `26.19×` | `0` | `19.11` |
| Default Single-Head | `48 kHz / 128` | `99.37` | `107.49` | `138.20` | `261.28` | `3.73%` | `26.83×` | `0` | `19.13` |
| Heavy (3H + 80% FB + PP + Spring + Warp) | `48 kHz / 128` | `130.72` | `142.94` | `163.29` | `191.66` | `4.90%` | `20.40×` | `0` | `19.13` |
| Heavy Combined | `96 kHz / 128` | `140.44` | `163.96` | `214.69` | `450.60` | `10.53%` | `9.49×` | `0` | `25.02` |
| Heavy Combined | `192 kHz / 256` | `276.19` | `300.55` | `357.57` | `682.70` | `20.71%` | `4.83×` | `0` | `36.82` |

## 3. Execution Status Boundary

- **Verified Locally:** Direct `HydraDspAdapter` + canonical `dsp/core` UBSan benchmarks above + `PerformanceMonitor` percentile unit tests (`TestBenchCoreSelfTest`).
- **Automated in CI (`Warehouse-HYDRA-TestBench-Performance` artifact):** Clean Release `HYDRA.vst3` binary benchmarks (single-instance & multi-instance sequential/parallel) on GitHub Actions `ubuntu-24.04` and `windows-2022`.
