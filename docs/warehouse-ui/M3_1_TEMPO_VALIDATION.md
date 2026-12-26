# M3.1 — VST3 Tempo Synchronization Audit & Regression Validation

**Priority:** P0 (Critical M3.0.1 Defect Fix)  
**Modified Files:**
- `plugins/vst3/source/HydraDspAdapter.h`
- `plugins/vst3/source/HydraDspAdapter.cpp`
- `plugins/vst3/tests/HydraVst3TempoSyncTest.cpp`

---

## 1. Root Cause Identified in M3.0.1

In M3.0.1, `HydraDspAdapter::syncHostTransport()` relied on a single cached `lastHostBpm_` float initialized to `120.0` to decide whether to update the canonical DSP engine:

1. **Initial 120 BPM Host Failure:** When a DAW session ran at the default `120.0 BPM` with `tempoSource == Host / Manual`, `hostBpm` matched `lastHostBpm_ (120.0)`, suppressing the initial `hydra_dsp_set_param(..., HYDRA_PARAM_BPM, 120.0)` / host tempo sync call when switching from another preset BPM (e.g., `110 BPM`).
2. **Host -> Tap -> Host Recovery Bug:** Switching `tempoSource` from `Host` (120 BPM) to `Tap` (e.g., 145 BPM) and back to `Host` (still 120 BPM) left `lastHostBpm_` equal to `120.0`, so the return to `Host` mode failed to re-push `120.0 BPM` to the DSP engine!
3. **Host Tempo Disappearance Fallback:** When `ProcessContext::kTempoValid` transitioned from `true` to `false`, the adapter did not cleanly fall back to the user's manual `bpm` parameter without re-triggering stale host values.

---

## 2. Explicit Deterministic State Machine Fix

`HydraDspAdapter` now tracks explicit transport synchronization state (zero allocations, zero locks, pure POD members updated per audio block):

- `hostTempoApplied_` (`bool`): Whether host BPM is currently active and synced to the DSP engine.
- `lastAppliedHostBpm_` (`double`): Last BPM actually pushed from host transport.
- `manualBpm_` (`double`): Authoritative manual/preset BPM from `HYDRA_PARAM_BPM` (`17`), preserved independently from transient host overrides.
- `lastTempoSource_` (`int32_t`): Tracks `Host/Manual` (`0`) vs `Tap Tempo` (`1`) mode transitions.

### State Transitions (`syncHostTransport`)
1. **Manual/Preset BPM Edit (`HYDRA_PARAM_BPM`):** Always updates `manualBpm_`. Applies to DSP immediately unless host tempo is actively overriding in `Host` mode.
2. **`Host` Mode + Valid Host Tempo (`kTempoValid`, finite `20..300 BPM`):**
   - Pushes `hostBpm` to DSP whenever `!hostTempoApplied_` OR `lastTempoSource_ != 0` OR `|hostBpm - lastAppliedHostBpm_| > 1e-4`.
   - Sets `hostTempoApplied_ = true`, `lastAppliedHostBpm_ = hostBpm`.
3. **`Host` Mode + No Valid Host Tempo (`!kTempoValid`):**
   - If `hostTempoApplied_` was `true` (or transitioning from `Tap`), restores `manualBpm_` to DSP and sets `hostTempoApplied_ = false`.
4. **`Tap Tempo` Mode (`tempoSource == 1`):**
   - Resets `hostTempoApplied_ = false` and never overwrites tap-calculated tempo with host `ProcessContext::tempo`.
   - When switching back from `Tap` to `Host` with valid host tempo (even if host BPM is unchanged at `120.0`), `!hostTempoApplied_` guarantees immediate re-synchronization.

---

## 3. Automated Regression Proof (`HydraVst3TempoSyncTest.cpp`)

Compiled and executed locally with `g++ -std=c++20 -O2 -Wall -Wextra -Wpedantic -fsanitize=undefined` and registered in CTest (`.github/workflows/hydra-vst3.yml` & `scripts/windows/build_vst3.ps1`):

| # | Scenario Verified | Audio / DSP Assertion | Result |
|---|---|---|---|
| 1 | Preset at `110 BPM` + DAW at exactly `120.0 BPM` (`kTempoValid`) | DSP effective BPM immediately locks to `120.0 BPM`; musical head/reverse timing reflects `120 BPM` | **PASS** |
| 2 | Live DAW tempo ramp (`90` -> `120` -> `150 BPM`) | DSP tracks every tempo step accurately across blocks | **PASS** |
| 3 | `Host (120 BPM)` -> `Tap Tempo (145 BPM)` -> `Host (120 BPM)` | Tap overrides during Tap mode; returning to Host immediately re-locks to `120.0 BPM` | **PASS** |
| 4 | Host `kTempoValid` drops `true` -> `false` | Cleanly restores stored `manualBpm_` without stale host latch | **PASS** |
| 5 | Invalid / out-of-range host BPM (`0`, `-5`, `NaN`, `Infinity`) | Safely ignored; falls back to finite `manualBpm_` | **PASS** |
| 6 | Real-time allocation audit across 200 processed blocks | Global `operator new` counter records **0 RT heap allocations** | **PASS** |
