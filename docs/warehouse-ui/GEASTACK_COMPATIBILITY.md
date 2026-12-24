# HYDRA — GeaStack Strict-Mode Compatibility Report (Milestone M1)

## 1. Real Compiler Verification Executed

Rather than relying on theoretical assumptions, the complete portable HYDRA UI (`ui/warehouse/**` + `ui/hydra/**`) was compiled directly through **`@geastack/compiler@1.0.101`** in **strict mode (NO `--dynamic-fallback`)** and then compiled to a native x86-64 C++20 object file using `g++ 12.2.0`.

**Reproducible Command:**
```bash
npm run geastack:check
```
Script location: `scripts/geastack_compile_check.mjs`
Entry point: `ui/hydra/editor/hydra_geastack_entry.ts`
TSConfig: `tsconfig.geastack-hydra.json` (`"lib": ["ES2022"]`, `"types": []`, `"strict": true`)

## 2. Measured Compilation Results

| Verification Stage | Command / Tool | Result | Measured Metrics |
| --- | --- | --- | --- |
| DOM-free TypeScript check | `tsc -p tsconfig.geastack-hydra.json --noEmit` | **PASS (exit 0)** | 0 errors across all `ui/warehouse/**` and `ui/hydra/**` files |
| GeaStack strict transpilation | `@geastack/compiler@1.0.101 compile ...` (NO `--dynamic-fallback`) | **PASS (exit 0)** | Emitted `hydra_geastack_entry.cpp` (**1,832 lines**), **10 emitted C++20 classes**, `generated_support.hpp`, and runtime headers in **19.3 s** |
| Native C++20 object build | `g++ -std=c++20 -O1 -Ibuild-geastack-check -c hydra_geastack_entry.cpp -o hydra_geastack_entry.o` | **PASS (exit 0)** | Produced native **1,851.3 KB** `.o` object file with 0 warnings/errors |

## 3. Coding Conventions Enforced for Strict GeaStack Compatibility

1. **Zero DOM / Browser APIs:** Enforced statically by `tsconfig.geastack-hydra.json` (`"lib": ["ES2022"]`, `"types": []`) and verified automatically by `ui/tests/warehouse_ui.test.mjs`.
2. **Flat TypedArray SoA Buffers:** `RenderCommandBuffer`, `HitRegionRegistry`, `UiEventQueue`, and `HydraEditorState.params` allocate fixed-size TypedArrays (`Int32Array`, `Float64Array`, `Uint32Array`, `Uint8Array`) once at construction.
3. **Explicit Numeric Types & No Dynamic Object Indexing:** Avoids `Record<string, any>`, `Object.entries` loops, spread-cloned objects, `Map`/`Set`, or reflection in portable UI modules.
4. **Numeric Enums / Const IDs:** Parameter IDs, render opcodes, hit kinds, and UI event types are plain `const` integers.
5. **Deterministic ASCII Text Encoding:** `RenderCommandBuffer.drawText()` writes ASCII char codes directly into a pre-allocated `Uint8Array` arena (`textArena`), matching MORSE's C++ bridge decoding pattern.

## 4. Remaining Steps for Native VST3 / VSTGUI Integration (Future M3/M4)

While strict GeaStack compilation and C++20 object generation are **TESTED and PASSING**, the following native host pieces remain **NOT YET IMPLEMENTED (M3/M4 scope)**:
- Native C++ bridge (`hydra_ui_bridge.cpp` / `.h`) calling into the generated `HYDRA_UI_EXPORTS` / `HydraUiNativeApi` C++20 symbols (analogous to MORSE's `morse_ui_bridge.cpp`).
- Native `HydraVstguiRenderer.cpp` decoding opcodes `1..13` onto `VSTGUI::CDrawContext` (analogous to MORSE's `MorseVstguiRenderer.cpp`).
- Native offscreen rasterizer / C++ headless UI parity test harness.
- VST3 SDK `AudioEffect` + `EditController` + `VSTGUIEditor` wrapper linking `hydra_dsp_core` and the GeaStack-compiled UI object.
