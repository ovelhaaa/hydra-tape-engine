# M3.1 — A/B Comparison, 64-Op Undo/Redo & Parameter Locks

**Implementation Files:**
- `ui/hydra/model/HydraWorkflowHistory.ts`
- `ui/hydra/model/HydraEditorState.ts`
- `ui/hydra/editor/HydraEditor.ts`
- `plugins/vst3/source/HydraStateCodec.{h,cpp}`
- `plugins/vst3/source/HydraController.{h,cpp}`
- `plugins/vst3/source/HydraProcessor.cpp`

---

## 1. A/B Comparison Engine

### Semantics
- Each HYDRA instance maintains two complete sound states: **Slot A** (`activeSlot = 0`) and **Slot B** (`activeSlot = 1`).
- Each slot stores all 37 persistent canonical sound parameters plus its own preset index, user/factory flag, preset display name, saved baseline snapshot, and modified indicator (`A*` / `B*`).
- On initialization, Slot B is seeded cleanly from Slot A so first switch never produces silent or uninitialized parameters.
- **Switching (`A` / `B`):** Saves the outgoing active slot, activates the target slot, applies its parameters to the DSP/host via `UI_EVENT_APPLY_PARAM_BATCH` (pushing only changed parameters), updates the header preset readout and modified badge (`A*` / `B*`), and records a single atomic Undo entry (`HIST_OP_AB_SWITCH`).
- **Copy (`A>B` when on A, `B>A` when on B):** Copies the active slot's full parameter array, saved snapshot, preset name, and modified state into the inactive slot, emits `UI_EVENT_AB_STATE_CHANGED`, and records a single atomic Undo entry (`HIST_OP_AB_COPY`).

### Persistence & Isolation
- **DAW Project State (`HYD3` v2):** Optionally stores `"ab": { "activeSlot", "slotA", "slotB", "slotAPresetName", "slotBPresetName", "slotAModified", "slotBModified" }` inside the VST3 processor/controller state payload. Older M3.0 `HYD3` blobs lacking `"ab"` deserialize cleanly with Slot B initialized from the restored active state.
- **Sound Preset Files (`.json`):** Explicitly **exclude** `"ab"`, `"vst3"`, and `"reset"` so user presets remain clean, portable sound files interchangeable with the Web app.
- **Lock-Free Host-Thread Sync:** Controller -> Processor A/B state updates use `IMessage` (`kMsgAbState`) handled exclusively in `HydraProcessor::notify()` on the host thread, never inside `process()`.

---

## 2. 64-Operation Bounded Undo/Redo History

### Design (`HydraWorkflowHistory.ts`)
- **Fixed Capacity Ring Buffer:** 64 operations pre-allocated in flat TypedArrays (`beforeA`, `beforeB`, `afterA`, `afterB`, saved snapshots, and metadata). Zero heap allocations per user edit.
- **Per-Instance Isolation:** Owned directly by `HydraEditorState`, ensuring two HYDRA instances in the same DAW project have completely independent Undo/Redo stacks.
- **Drag Transaction Coalescing:** `onPointerDown` captures a `dragBefore` snapshot; intermediate `onPointerMove` steps update the DSP continuously without pushing history; `onPointerUp` (or `onPointerCancel`) commits **exactly 1 entry** only if the final parameter value differs from `dragBefore`.
- **Mouse-Wheel Coalescing:** Rapid wheel ticks on the same `paramId` within `650 ms` (`HYDRA_WHEEL_COALESCE_MS`) merge into the top Undo entry rather than flooding the stack.
- **Atomic Operations:** Discrete toggles, head-mask clicks, enum selectors, double-click resets, inline numeric commits, factory/user preset recalls, A/B switches, and A->B / B->A copies each produce 1 Undo step.
- **No-Op Suppression & Redo Invalidation:** Identical before/after snapshots are never pushed (`snapshotsDiffer === 0`). Any new committed edit truncates the redo tail (`count = cursor`).
- **Host Automation Isolation:** `syncHostParameter()` and `syncTransportTelemetry()` never push Undo history, preventing DAW automation playback from polluting user undo steps.
- **Non-Recursive Apply Guard:** `history.isApplying` prevents feedback loops while restoring snapshots via `performUndo()` / `performRedo()`.

### Keyboard Shortcuts (DAW-Safe)
- `Ctrl+Z` / `Cmd+Z`: Undo (only when no text input is capturing typing).
- `Ctrl+Y` / `Cmd+Shift+Z` / `Ctrl+Shift+Z`: Redo.
- Unrecognized keys — notably **Spacebar** when not typing in Search, Save As, Rename, or Inline Numeric Entry — return `0` (not consumed) so DAW transport shortcuts are never stolen.

---

## 3. Mix Lock & Tempo Lock

### Canonical Protected Parameter Sets
| Lock | Protected Parameter IDs | Visual Location |
|---|---|---|
| **Mix Lock** | `HYDRA_PARAM_DRY_WET` (`14`) | Compact padlock toggle badge in Performance Panel header beside MIX |
| **Tempo Lock** | `HYDRA_PARAM_BPM` (`17`), `HYDRA_PARAM_HEADS_MUSICAL` (`29`), `HYDRA_PARAM_REVERSE_DIVISION` (`26`), `HYDRA_PARAM_REVERSE_MODE` (`25`), `HYDRA_PARAM_TEMPO_SOURCE` (`37` / VST3 `1001`) | Compact padlock toggle badge in Heads & Tempo Panel header beside TEMPO |

### Behavior Contract
- During **factory or user preset recall** (via Prev/Next steppers or Preset Browser), locked parameters retain their current live values while all other parameters recall normally.
- **Manual user edits** (dragging knobs, mouse wheel, inline numeric entry, double-click reset, DAW automation) remain **100% allowed** while a lock is engaged.
- Both lock toggles are also accessible in the Settings overlay and persist independently in user preferences (`preferences.json` / `localStorage`), never inside sound presets.

---

## 4. Verification Coverage
- **TypeScript / Web (`ui/tests/warehouse_ui.test.mjs`, Tests 35–37):** Verified A/B switching, A->B / B->A copy, modified badges, 10-step drag coalescing -> 1 entry, 650ms wheel coalescing -> 1 entry, no-op suppression, redo invalidation, 80-edit -> 64-op ring eviction, host sync isolation, and Mix/Tempo Lock recall filtering + manual override.
- **Compiled Native C++20 (`ui/native/tests/NativeEditorLifecycleTest.cpp`, Section 7):** Verified Mix/Tempo Lock preference sync, lock-filtered factory recall, `Ctrl+Z` Undo + Redo, Spacebar DAW passthrough, and Slot B click in real GeaStack-compiled C++20 (`73/73` checks PASS).
- **VST3 State Codec (`plugins/vst3/tests/HydraVst3StateCodecTest.cpp`):** Verified `HYD3` round-trip with A/B state, backward compatibility with M3.0 state without `"ab"`, and sound-only JSON isolation.
