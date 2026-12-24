# HYDRA Milestone M1.1 — GeaStack Native C++20 Headless Execution Proof

## 1. Critical M1 Defect Discovered & Fixed

During M1.1 inspection of the M1 GeaStack output (`build-geastack-check/hydra_geastack_entry.cpp`), we discovered a critical silent tree-shaking defect:

- In M1, `ui/hydra/editor/hydra_geastack_entry.ts` guarded its keep-alive block with `const __hydraKeepAlive: number[] = []; if (__hydraKeepAlive.length > 0) ...`.
- `@geastack/compiler@1.0.101` statically constant-folded that empty array length to `0`, dead-code-eliminated `HYDRA_UI_EXPORTS` (`exportsStruct: null`), and emitted only `1,832–1,843` lines of C++20.
- **M1.1 Fix:** Replaced the keep-alive guard with MORSE's proven pattern (`const __hydraKeepAlive = new Uint8Array(0);`), updated `scripts/geastack_compile_check.mjs` to fail hard whenever `exportsStruct` or `exportsGlobal` is missing, and expanded exported buffer/state accessors (`cmd_overflow`, `text_arena_used`, `poly_used`, `get_active_tab`, `get_bypass`, `get_preset_index`, `get_preset_modified`).
- **Result:** `@geastack/compiler@1.0.101` now compiles the **entire** `HydraEditor` + Warehouse UI Kit in strict mode (`dynamicFallback: false`) into **`11,771` lines of C++20** with real exported symbols (`struct gea_record_type_667`, `global gea_global_decl_f193_1938`).

## 2. Real Native C++20 Headless Proof Architecture

No manual C++ reimplementation of the editor was written. Instead, `scripts/geastack_native_proof.mjs` runs the complete end-to-end native compilation and parity pipeline:

1. **Strict DOM-free TypeScript check:** `tsc -p tsconfig.geastack-hydra.json --noEmit` (**PASS**).
2. **Strict GeaStack C++20 compilation:** `@geastack/compiler@1.0.101` on `ui/hydra/editor/hydra_geastack_entry.ts` with `dynamicFallback: false` (**PASS**, `27.2 s`, `11,771` lines).
3. **Native C++20 linking:** Compiles and links the generated `hydra_geastack_entry.cpp` + `gea_runtime_builtins.cpp` + `ui/native/hydra_geastack_native_proof.cpp` via:
   ```bash
   g++ -std=c++20 -O2 \
     -DGEA_CPP_SHARED_RUNTIME_BUILTINS \
     -DGEA_RUNTIME_COMPACT_ALLOCATION=1 \
     ...
   ```
   producing a real Linux native executable (`build-geastack-proof/hydra_geastack_native_proof`, **`1,503.6 KB`**).
4. **Native Headless Execution:** Runs the compiled C++20 binary exercising:
   - Editor instantiation (`create_editor`) and cleanup (`destroy_editor`)
   - Full `render_frame` across all 5 tabs (`ECHO`, `TAPE`, `REVERSE`, `WARP`, `SPRING`)
   - Continuous parameter sync (`delayTimeMs = 825 ms`) + ASCII readout verification (`"825 ms"` in `textArena`)
   - Discrete parameter sync (`pingPong = 1`)
   - Head toggle pointer click (`activeHeads: 4 -> 5`, verifying `UI_EVENT_PARAM_CHANGE` emission)
   - Pointer vertical drag on TIME knob (`825 ms -> 1325 ms`, `7` events, `presetModified = 1`)
   - Bypass toggle (`bypass = 1`, verifying `"BYPASSED"` in `textArena`)
   - 500-iteration continuous tick + render stress test
5. **Bit-for-Bit TypeScript Parity Check:** Replays the exact same sequence on the TypeScript `HydraEditor` in Node.js and compares command counts, overflows, text arena bytes, polygon point counts, FNV-1a opcode stream hashes, FNV-1a text arena hashes, parameter values, and emitted UI events.

## 3. Exact Measured Results (`npm run geastack:proof`)

- **Overall Status:** **PASS (`EXACT_MATCH`, 0 mismatches)**
- **Compiler:** `@geastack/compiler@1.0.101` (`dynamicFallback: false`)
- **Emitted C++20 Lines:** `11,771`
- **Exported Symbols:** `struct gea_record_type_667`, `global gea_global_decl_f193_1938`
- **Linked Native Executable Size:** `1,503.6 KB` (`g++ 12.2.0`, `-std=c++20 -O2`)

| Scenario | Native C++20 `cmdCount` | `overflowCount` | `textArenaUsed` | `polyUsed` | `'?'` / Non-ASCII | FNV-1a `opcodeHash` | FNV-1a `textHash` | TS Parity |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| Default Frame (`ECHO`) | `568` | `0` | `784` | `52` | `0 / 0` | `2999850918` | `3330617024` | **EXACT_MATCH** |
| Tab 0 (`ECHO`) | `573` | `0` | `789` | `52` | `0 / 0` | `3061853948` | `2671937112` | **EXACT_MATCH** |
| Tab 1 (`TAPE`) | `630` | `0` | `807` | `52` | `0 / 0` | `3755133864` | `1800116385` | **EXACT_MATCH** |
| Tab 2 (`REVERSE`) | `536` | `0` | `843` | `52` | `0 / 0` | `2981434234` | `3005716875` | **EXACT_MATCH** |
| Tab 3 (`WARP`) | `584` | `0` | `814` | `52` | `0 / 0` | `3875154896` | `1547052664` | **EXACT_MATCH** |
| Tab 4 (`SPRING`) | `557` | `0` | `756` | `52` | `0 / 0` | `3531591662` | `3870398128` | **EXACT_MATCH** |

### Interaction & Stress Proof
- **Continuous Sync (`delayTimeMs = 825`):** `delayAfterSync = 825`, `has825msText = true`, `overflow = 0` — **EXACT_MATCH**
- **Discrete Sync (`pingPong = 1`):** `pingPongAfterSync = 1`, `cmdCount = 569`, `overflow = 0` — **EXACT_MATCH**
- **Head Toggle Click (H1):** `activeHeadsAfterClick = 5` (`H1+H3`), `eventCount = 3`, `eventId = 16`, `eventVal = 5` — **EXACT_MATCH**
- **TIME Knob Drag:** `delayBefore = 825 -> delayAfter = 1325`, `eventCount = 7`, `presetModified = 1` — **EXACT_MATCH**
- **Bypass Toggle:** `bypassed = 1`, `hasBypassedText = true`, `overflow = 0` — **EXACT_MATCH**
- **500-Frame Native Stress Test:** `minCmds = 571`, `maxCmds = 573`, `maxOverflow = 0`, `questionMarks = 0`, total time `11.373 ms` = **`22.75 µs/frame`** (~43,960 FPS headless command-generation throughput).

## 4. What This Proves for Future Native VST3 (M2/M3)
This proves that the exact TypeScript HYDRA UI (`ui/warehouse/` + `ui/hydra/`) compiles in strict mode without `--dynamic-fallback`, links cleanly into a native C++20 binary, executes without runtime crashes or overflows, and generates identical `RenderCommandBuffer` command streams to the browser engine at headless throughput.

> **Scope Clarification (M1.1.1):** M1.1 originally compared summary command counts and FNV-1a opcode/text hashes. In **M1.1.1**, `scripts/geastack_native_proof.mjs` and `ui/native/hydra_geastack_native_proof.cpp` were extended to perform full field-level comparison across 17 representative deterministic states (`STATE_PARITY`, `COMMAND_STRUCTURE_PARITY`, `COMMAND_GEOMETRY_PARITY`, `COMMAND_COLOR_PARITY`, and `TEXT_PARITY`), writing `build-geastack-proof/command_parity_report.json`. This verifies **render-command equivalence**, NOT rasterized pixel-level native rendering equivalence (a complete native graphics backend is outside M1.1.1). See `docs/warehouse-ui/M1_1_1_RESULTS.md` for full M1.1.1 metrics.

