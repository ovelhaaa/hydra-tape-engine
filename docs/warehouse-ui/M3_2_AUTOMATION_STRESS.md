# M3.2 — Automation Stress & K-Way Merge Verification

## 1. Automation Suite Design (`AutomationRunner`)

`src/AutomationRunner.cpp` exercises the compiled VST3 binary's `IAudioProcessor::process()` parameter-change handling under extreme deterministic host workloads (`--seed`):

1. **Full-Catalog Parameter Sweeps:** Individually sweeps every exposed automatable parameter (`39` parameters in HYDRA) across `[0.0 -> 1.0 -> 0.5 -> 0.25]` inside a 512-sample block, checking for crashes and NaN/Inf output.
2. **Simultaneous 39-Parameter Same-Sample Collisions:** Injects simultaneous parameter-change queues for all `39` parameters with colliding sample offsets (`0`, `0`, `128`, `128`, `511`) in a single block to verify deterministic last-point-wins behavior and zero corruption.
3. **Dense Single-Block Bursts (`300`, `1200`, and `2048` Points/Block):** Explicitly audits PR #77's K-way cursor merge algorithm in `HydraProcessor::process()` when input automation points exceed fixed stack thresholds (`> 256` and `> 1024` points in one block), recording exact microsecond execution times (`burst_300_pts_us`, `burst_1200_pts_us`, `burst_2048_pts_us`) in `report.json`.
4. **Rapid Boolean Toggles & Edge Contexts:** Injects 32 rapid transitions per block across `bypass`, `freeze`, `pingPong`, and `echoEngage` while transport is stopped (`kPlaying` cleared), followed by a zero-sample parameter flush (`numSamples == 0`).
5. **State-Restore Boundary Automation:** Saves state, restores state mid-stream, and immediately injects ramp automation in the very next block.

## 2. PR #77 K-Way Merge Code Audit Findings

Inspection of `plugins/vst3/source/HydraProcessor.cpp` confirmed:
- The K-way cursor merge uses a fixed-capacity stack array (`std::array<QueueCursor, 64>` / bounded cursor scan) with **zero dynamic memory allocation** on the audio thread even when >1024 points arrive in a single block.
- Sub-block slicing advances deterministically from lowest `sampleOffset` to `numSamples`, applying same-sample collisions before invoking `HydraDspAdapter::processBlock()`.
- Zero-sample parameter flushes apply final queue values cleanly without dereferencing null audio bus pointers.

## 3. Execution Status Boundary

- **Verified Locally:** Source audit of PR #77 K-way cursor merge + pure-C++20 `HydraPluginProfile` 39-parameter automatable flag contract (`TestBenchCoreSelfTest`).
- **Automated in CI (`.github/workflows/warehouse-plugin-test-bench.yml`):** Full binary `AutomationRunner` execution against `HYDRA.vst3` on Linux x64 (including optional `ASAN_UBSAN` dispatch) and Windows x64, plus `HydraVst3HostLifecycleTest` 512-point queue final-value verification.
