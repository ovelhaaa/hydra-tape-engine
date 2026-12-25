# Milestone M3.0 — Real-Time Audio Safety Audit

This audit covers the complete audio-thread execution path of the HYDRA VST3 plugin (`HydraProcessor::process()` -> `HydraDspAdapter::processBlock()` -> canonical `TapeCore::processStereoBlock()`).

---

## 1. Real-Time Contract Checklist

| Requirement | Status | Implementation Evidence |
|---|---|---|
| Zero heap allocations (`new`/`malloc`/`std::vector` resize) in `process()` | **Verified** | Preallocated scratch buffers in `prepare()`; stack-only sub-block event array (`std::array<SubBlockParamEvent, 256>`); automated `operator new` counter test in `HydraVst3DspEquivalenceTest` passes with `0` allocations |
| Zero mutexes / blocking locks in `process()` | **Verified** | `HydraProcessor` and `HydraDspAdapter` use only `std::atomic` flags/counters (`memory_order_relaxed` / `acquire` / `release`); no `std::mutex` anywhere in audio path |
| Zero file I/O, logging, or UI calls in `process()` | **Verified** | No `printf`, `iostream`, file access, or VSTGUI calls on the audio thread |
| Arbitrary & oversized block sizes (`1..2048+`) | **Verified** | `processBlock()` slices any block larger than `maxBlockSize_` into preallocated scratch chunks (`scratchL_`, `scratchR_`, `dryL_`, `dryR_`) without reallocating |
| In-place (`in == out`) and out-of-place buffers | **Verified** | Dry input is copied into preallocated `dryL_`/`dryR_` before DSP writes output; verified bit-exact for both aliased and separate buffers |
| Sample-accurate / sub-block parameter automation | **Verified** | `IParameterChanges` queues are collected into a stack-allocated fixed array (`kMaxSubBlockEvents = 256`), insertion-sorted in-place by `sampleOffset`, and applied at exact sub-block boundaries without allocating |
| Clickless bypass crossfade | **Verified** | Linear 10 ms equal-amplitude crossfade (`bypassMix_`) between wet DSP output and dry input; once fully bypassed (`bypassMix_ <= 0`), output is a bit-exact copy of dry input (`maxAbsErr = 0`) |
| Denormal / NaN / Inf protection | **Verified** | Non-finite parameter values sanitize to defaults before touching DSP; canonical `TapeCore::processStereoBlock()` calls `flushDenormals()` at block end |

---

## 2. Canonical `TapeCore` Audit (`dsp/core/tape_core.cpp`)

Per `AGENTS.md`, canonical DSP sources were audited **read-only** and were **not modified**:

1. **`TapeCore::processStereoBlock()`:**
   - Purely stack/member-buffer float math. Zero heap allocations, zero locks, zero I/O.
   - Calls `flushDenormals()` on filter/feedback/spring states at the end of every audio block.
2. **`TapeCore::updateParams()`:**
   - Zero heap allocations, zero locks.
   - Re-engaging `delayActive` uses an O(1) epoch counter (`framesSinceDelayEnable = 0`) rather than clearing the delay buffer, so automating `Echo Active` on the audio thread is constant-time and RT-safe.
3. **`TapeCore::reset()` (Important Non-Routine Caveat):**
   - `TapeCore::reset()` performs a full delay-buffer `std::memset` (~6 MB at 48 kHz, ~12 MB at 96 kHz — non-allocating, ~1–3 ms of memory bandwidth on desktop CPUs) and resets `manualBpm = 120.0f` and `tempoSource = Internal`.
   - **Mitigation in `HydraDspAdapter`:**
     - `reset` (ID 29) is **never** called during routine automation, host transport playback, or normal block processing.
     - It is triggered only by explicit user action (`CLEAR BUFFER` button -> `IMessage("HydraResetBuffer")`), after which `HydraDspAdapter::triggerResetBuffer()` immediately restores all 37 active parameter values, active BPM, and tempo source.
     - State restoration before audio playback starts (`!hasProcessedAudio_`) runs on the non-RT setup path (`setState()`), cleanly recreating the DSP handle so restored state matches a fresh C DSP instance bit-for-bit.

---

## 3. Lock-Free Communication Between Audio & UI Threads

| Direction | Mechanism | RT Safety |
|---|---|---|
| DAW Automation -> Processor | VST3 `ProcessData::inputParameterChanges` | Read on audio thread into stack array (`kMaxSubBlockEvents = 256`); zero allocation |
| GUI Parameter Drag -> Host -> Processor | `HydraVst3Editor` -> `HydraController::beginEdit/performEdit/endEdit` -> Host -> `ProcessData` | Standard VST3 thread-safe host routing |
| GUI Clear Buffer -> Processor | `IMessage("HydraResetBuffer")` -> `pendingReset_.store(true, release)` | Consumed on audio thread via `pendingReset_.exchange(false, acq_rel)` |
| GUI Tap Tempo -> Processor | `IMessage("HydraTapTempo")` -> `pendingTapCount_.fetch_add(1, acq_rel)` | Consumed on audio thread via `exchange(0, acq_rel)` + `hydra_dsp_tap_tempo_event()` |
| Processor Telemetry -> GUI (100 ms poll) | Audio thread writes 6 `std::atomic` fields (`effectiveBpm`, `playing`, `reverseActive`, `reversePhase`, `freezeActive`, `bypassed`); controller requests via `IMessage("HydraTelemetryRequest")` | Single-writer relaxed/release atomics on audio thread; UI thread polls at 10 Hz only while editor is open and active |

---

## 4. Automated RT Allocation Proof

`plugins/vst3/tests/HydraVst3DspEquivalenceTest.cpp` overrides global `operator new` and `operator new[]` with a thread-local allocation guard (`gBlockHeapAllocations`) and runs:
- Steady-state stereo processing across `44.1 kHz`, `48 kHz`, and `96 kHz`
- Variable block sizes (`1, 7, 13, 32, 64, 128, 256, 512, 1024, 2048`) and oversized blocks (`> maxBlockSize`)
- Sub-block parameter automation ramps
- Host transport sync updates (`play`, `pause`, `tempo`, `timeSig`, `locate`)
- Clickless bypass enable/disable ramps
- Telemetry snapshot reads

**Measured Local Result:** `0` heap allocations during all RT processing loops (verified under both `-O2` and `-fsanitize=undefined`).
