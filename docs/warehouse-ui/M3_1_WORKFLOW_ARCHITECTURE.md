# M3.1 — Shared Professional Workflow Architecture

**Product:** HYDRA — Magnetic Tape Echo (`0.3.0-alpha` -> M3.1 Workflow & Preset Management)  
**Manufacturer:** Warehouse Plugins  
**Scope:** Single-source-of-truth canonical TypeScript workflow engine compiled through `@geastack/compiler@1.0.101`, with thin Web and Native VST3 host adapters.

---

## 1. Architectural Principle: One Workflow Engine, Thin Host Adapters

Milestone M3.1 introduces A/B comparison, 64-operation Undo/Redo history, Mix Lock & Tempo Lock, Compact Preset Browser, Inline Numeric Parameter Entry, and UI Scaling (`75%..150%`) without duplicating business logic across Web and Native VST3.

```text
+-------------------------------------------------------------------------+
| Canonical Shared Editor (ui/hydra/ + ui/warehouse/)                     |
| Compiled natively to C++20 via @geastack/compiler@1.0.101 (strict mode) |
|                                                                         |
|  - HydraWorkflowHistory.ts   (64-op fixed ring buffer, coalescing)      |
|  - HydraNumericParser.ts     (decimal point/comma, units, clamping)     |
|  - HydraEditorState.ts       (A/B slots, locks, browser & scale state)  |
|  - HydraWorkflowOverlays.ts  (header utility bay, lock badges,          |
|                               preset browser, settings/scale, numeric)  |
|  - HydraEditor.ts            (pointer/wheel/key/focus state machine)    |
+------------------------+-----------------------------+------------------+
                         |                             |
          RenderCommandBuffer (1..13)          UiEventQueue (1..19)
                         |                             |
       +-----------------+-----------------+   +-------+-------------------+
       | Web Host Adapter (host/web/)      |   | Native VST3 Adapter       |
       |                                   |   | (ui/native/ + plugins/    |
       | - Canvas2DRenderer                |   |  vst3/source/)            |
       | - HydraWebBridge.ts               |   | - WarehouseVstguiRenderer |
       | - WebPresetStore.ts (localStorage)|   | - HydraNativeEditor.cpp   |
       | - <input type="file"> JSON I/O    |   | - HydraNativeView.cpp     |
       | - Safe keydown/blur forwarding    |   | - HydraVst3Editor.cpp     |
       +-----------------------------------+   | - HydraController.cpp     |
                                               | - HydraUserPresetStore    |
                                               | - HydraPreferencesStore   |
                                               +---------------------------+
```

---

## 2. Shared Event ABI (`ui/warehouse/core/UiEvents.ts` <-> `ui/native/common/WarehouseRenderCommands.h`)

M3.1 extends the portable `UiEventQueue` with strictly typed integer opcodes (`10..19`) while preserving all M1–M3.0 opcodes (`1..9`) unchanged:

| Opcode | Constant | Direction | Payload | Host Responsibility |
|---|---|---|---|---|
| `10` | `UI_EVENT_APPLY_PARAM_BATCH` | Editor -> Host | Slot snapshot ready | Diff active editor parameters against host and push only changed params with balanced `beginEdit` / `performEdit` / `endEdit`. |
| `11` | `UI_EVENT_AB_STATE_CHANGED` | Editor -> Host | `idA = activeSlot` | Capture full A/B snapshot from editor and forward via `kMsgAbState` `IMessage` (VST3) or session memory (Web). |
| `12` | `UI_EVENT_PREFERENCES_CHANGED` | Editor -> Host | `idA = scale`, `idB = bitmask` | Persist `uiScalePercent`, `mixLock`, `tempoLock`, `animationPaused` in separate `preferences.json` / `localStorage`. |
| `13` | `UI_EVENT_UI_SCALE_REQUEST` | Editor -> Host | `idA = scalePercent` | Resize VST3 plugin window (`1200*scale x 760*scale`, clamped `900x570..1800x1140`) or Web preview viewport. |
| `14` | `UI_EVENT_USER_PRESET_LOAD` | Editor -> Host | `idA = userIndex` | Load user preset from store, apply lock filtering (`Mix Lock` / `Tempo Lock`), push batch to host/DSP, sync metadata. |
| `15` | `UI_EVENT_USER_PRESET_SAVE` | Editor -> Host | `idA = overwrite`, text buffer = name | Save or Save As sound-only preset JSON atomically, refresh user preset list in editor. |
| `16` | `UI_EVENT_USER_PRESET_RENAME` | Editor -> Host | `idA = userIndex`, text buffer = new name | Rename user preset safely on disk / storage, refresh list. |
| `17` | `UI_EVENT_USER_PRESET_DELETE` | Editor -> Host | `idA = userIndex` | Delete user preset (only after inline browser confirmation), refresh list. |
| `18` | `UI_EVENT_USER_PRESET_IMPORT` | Editor -> Host | — | Open native `VSTGUI::CNewFileSelector` or Web `<input type="file">` to validate & import JSON v2/v1. |
| `19` | `UI_EVENT_USER_PRESET_EXPORT` | Editor -> Host | — | Open native save dialog or browser download to export sound-only Schema v2 JSON. |

---

## 3. GeaStack Strict-Mode Compatibility Guarantees

All shared workflow modules compile with `@geastack/compiler@1.0.101` in **strict mode (`dynamicFallback = false`)**:
- Fixed-size typed arrays (`Float64Array`, `Int32Array`, `Uint8Array`) — zero per-edit heap churn in history ring buffer.
- Zero regex, zero `try/catch`, zero `window`/`document`/DOM/Web Audio APIs in `ui/hydra/` and `ui/warehouse/`.
- Zero native dialogs (`window.alert`, `window.prompt`, `window.confirm`) — Save As, Rename, and Delete confirmations render directly inside the vector Preset Browser overlay.
- Verified at **59/59 exported FFI methods** (`23,183` generated C++20 lines) with zero-copy `RenderCommandView` (`48.67 µs/frame` measured in `NativeEditorLifecycleTest`).

---

## 4. Real-Time Audio Safety & Immutability Contracts

- **Unmodified DSP:** `dsp/core/*` and `include/hydra_dsp.h` (frozen C ABI v1.7) were not edited.
- **Unmodified VST3 ABI:** Parameter IDs (`0..37`, `1000`, `1001`), plugin processor/controller FUIDs, and the 7 factory preset sound definitions remain unchanged.
- **Zero RT Thread Work:** `HydraProcessor::process()` never touches JSON, filesystem, A/B slot history, preferences, or UI state. `kMsgAbState` arrives exclusively on the host/UI thread in `HydraProcessor::notify()`, updating only the persisted `saved_.ab` snapshot for DAW project saves.
- **Preserved PR #77 Guarantees:** Lock-free `Mailbox` synchronization and K-way sub-block automation merging remain completely intact.
