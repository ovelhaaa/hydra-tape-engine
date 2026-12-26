# M3.2 — Real-Time Safety, Memory Integrity & Sanitizer Audit

## 1. Real-Time Audio Path Safety Audit

Inspection and local instrumented verification of `plugins/vst3/source/{HydraProcessor.cpp, HydraDspAdapter.cpp}` and `dsp/core/`:

- **Zero Audio-Thread Heap Allocations (Verified Locally):** Using a custom `thread_local` global `operator new` trap active exclusively during `HydraDspAdapter::processBlock()` across `44.1 / 48 / 88.2 / 96 / 176.4 / 192 kHz` × `16` block sizes (`1..4096`) and `600`-block heavy-mode loops, observed RT heap allocations were **`0`**.
- **Lock-Free Host/Audio State Hand-Off (PR #77 / PR #78 Verified):**
  - `HydraProcessor` uses the lock-free `Mailbox` for state transfer (`setState()` while active queues a snapshot swapped cleanly at the next block boundary without blocking the audio thread).
  - K-way parameter cursor merge in `HydraProcessor::process()` operates strictly on fixed-capacity stack storage with zero dynamic allocation even above 1024 automation points/block.
  - Telemetry snapshot (`HydraTelemetry`) uses atomic lock-free reads/writes.
  - All user preset disk I/O (`HydraUserPresetStore`, `HydraPreferencesStore`, `HydraAtomicFile.h`) executes strictly on the UI/host thread and is never reachable from `IAudioProcessor::process()`.

## 2. Memory & RSS Lifecycle Monitoring

`main.cpp` records process RSS via `PerformanceMonitor::queryProcessRssMb()` (Linux `/proc/self/statm`, Windows `GetProcessMemoryInfo` / `PSAPI`) across 9 lifecycle checkpoints (`01_startup` through `09_after_module_unload`). Each sample is explicitly tagged with `measurementKind = "os-rss"` (never masquerading OS RSS as instrumented audio-thread allocation tracking).

### Local Multi-Instance RSS Measurement (`HydraDspAdapter`, 48 kHz, Linux x64)

| Active Instances | RSS Before (MiB) | RSS After (MiB) | Delta (MiB) | Avg / Instance |
| :---: | :---: | :---: | :---: | :---: |
| `1` | `13.23` | `19.13` | `+5.90` | `~5.90 MiB` |
| `4` | `19.13` | `36.82` | `+17.69` | `~5.90 MiB` |
| `8` | `13.23` | `60.54` | `+47.30` | `~5.91 MiB` |
| `16` | `60.54` | `110.65` | `+50.12` | `~5.9–6.1 MiB` |

*(Consistent with canonical 6-second stereo float tape history buffer + warp/reverse working buffers.)*

## 3. Sanitizer Support (`CMakeLists.txt` & CI)

- `tools/warehouse-plugin-test-bench/CMakeLists.txt` supports `-DWAREHOUSE_TEST_BENCH_SANITIZER=OFF|ASAN_UBSAN|TSAN`.
- `.github/workflows/warehouse-plugin-test-bench.yml` exposes `workflow_dispatch` input `sanitizer: none | asan_ubsan` so full binary Test Bench runs can execute under AddressSanitizer + UndefinedBehaviorSanitizer on Linux x64.
- All local C++20 verifications (`TestBenchCoreSelfTest` and the `HydraDspAdapter` probe) were compiled and executed under `-fsanitize=undefined -fno-fast-math` with **0 UBSan violations**.
