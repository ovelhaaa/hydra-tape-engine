# Milestone M3.1 — Results & Verification Report

**Product:** HYDRA — Magnetic Tape Echo (`Warehouse Plugins`)  
**Milestone:** M3.1 — Professional Workflow & Preset Management  
**Baseline:** M3.0.1 (PR #77 — Steinberg `validator`-clean Windows & Linux VST3)

---

## 1. Delivered Capabilities

### P0 — Critical Fixes & Core Professional Workflow
1. **VST3 Tempo Sync State Machine (`plugins/vst3/source/HydraDspAdapter.{h,cpp}`):**
   - Replaced stale `lastHostBpm_ = 120.0` heuristic with explicit `hostTempoApplied_`, `lastAppliedHostBpm_`, `manualBpm_`, and `lastTempoSource_` state tracking.
   - Fixes initial `120.0 BPM` host sync, `Host -> Tap -> Host` recovery, and clean fallback when `kTempoValid` drops. Zero RT allocations.
2. **A/B Comparison (`HydraEditorState.ts`, `HydraEditor.ts`, `HydraStateCodec.{h,cpp}`):**
   - Full dual-slot `A` / `B` sound comparison with `A>B` / `B>A` copy, per-slot modified badges (`A*` / `B*`), lossless Undo/Redo, and optional backward-compatible `"ab"` block in DAW `HYD3` project state (`kMsgAbState` host-thread sync).
3. **64-Op Bounded Undo/Redo (`HydraWorkflowHistory.ts`):**
   - Zero-allocation fixed ring buffer with drag-gesture coalescing, `650 ms` mouse-wheel coalescing, no-op suppression, redo branch invalidation, per-instance isolation, host automation isolation, and DAW-safe `Ctrl+Z` / `Ctrl+Y` / `Ctrl+Shift+Z` shortcuts.
4. **Mix Lock & Tempo Lock:**
   - Protects canonical Mix (`dryWet`) and Tempo (`bpm`, `headsMusical`, `reverseDivision`, `reverseMode`, `tempoSource`) parameters during factory/user preset recall while allowing all manual edits.

### P1 — User Preset Management, Browser & Inline Numeric Entry
5. **User Preset Store & Preferences (`HydraUserPresetStore.{h,cpp}`, `HydraPreferencesStore.{h,cpp}`, `WebPresetStore.ts`):**
   - Save, Save As, Load, Rename, Delete (inline confirmation only), Import/Export Schema v2/v1 JSON, Prev/Next stepping, modified badge, and read-only protection for all 7 factory presets.
   - Hardened platform paths (Windows `%APPDATA%\Warehouse Plugins\HYDRA\Presets`, Linux XDG data/config dirs, Web `localStorage`), filename/path-traversal/Windows-reserved-name sanitization, atomic temp-file writes, duplicate `"Name (2)"` collision handling, corrupt-file resilience, and strict sound-only JSON isolation (strips `"ab"`, `"vst3"`, `"reset"`).
6. **Compact Preset Browser Overlay (`HydraWorkflowOverlays.ts`):**
   - Embedded directly inside the `1200 x 760` vector faceplate with live ASCII search, factory/user tags, inline Save As/Rename text entry, and inline Delete confirmation.
7. **Inline Numeric Parameter Entry (`HydraNumericParser.ts`):**
   - Click any knob value readout to type exact values with `.` / `,` decimals and unit suffixes (`ms`, `s`, `sec`, `%`, `bpm`, `hz`, `x`), exact fraction precision (`0.75s` -> `750.0`), canonical clamping, `NaN`/garbage rejection, and clean `Escape` / focus-loss cancel.

### P2 — UI Scaling & Preferences
8. **UI Scaling (`75% / 90% / 100% / 110% / 125% / 150%`):**
   - Accessible from the machined Settings gear key, clamping native VST3 view dimensions to `900x570..1800x1140` and persisting separately in `preferences.json` / `localStorage` alongside Mix Lock, Tempo Lock, and Animation Pause.

---

## 2. Automated Verification Matrix

### Verified Locally in This Environment
| Verification Suite | Command / Target | Result |
|---|---|---|
| TypeScript strict lint + Web bundle + Web serialization + Warehouse UI unit suite | `npm run test:all` (`39/39` Warehouse UI tests + all Web preset tests) | **PASS** |
| Canonical DSP audio validation (all 38 param IDs, unmodified `dsp/core`) | `npm run test:audio-params` (`38/38` audio-verified) | **PASS** |
| Strict GeaStack C++20 compile (`@geastack/compiler@1.0.101`, `dynamicFallback=false`) + native parity proof | `npm run geastack:proof` (`17` states / `24,280` cmds, `maxGeomAbsErr=4.97e-9`, `52.12 µs/frame`) | **PASS** |
| Native C++20 `HydraNativeEditor` Lifecycle + M3.1 Workflow Proof (`g++ -std=c++20 -O2`) | `ui/native/tests/NativeEditorLifecycleTest.cpp` (`73/73`, zero-copy `48.67 µs/frame`, `59/59` exports) | **PASS** |
| VST3 Parameter Contract (`g++ -std=c++20 -O2 -Wall -Wextra -Wpedantic -fsanitize=undefined`) | `plugins/vst3/tests/HydraVst3ParamContractTest.cpp` | **PASS** |
| VST3 State Codec + M3.1 A/B + M3.0 Compat + Sound-Only Isolation (UBSan) | `plugins/vst3/tests/HydraVst3StateCodecTest.cpp` | **PASS** |
| VST3 DSP Equivalence (`maxAbsErr=0`, `rmsErr=0` @ `44.1 / 48 / 96 kHz`, UBSan) | `plugins/vst3/tests/HydraVst3DspEquivalenceTest.cpp` | **PASS** |
| VST3 Tempo Sync Regression Suite (`6` scenarios + `0` RT heap allocs, UBSan) | `plugins/vst3/tests/HydraVst3TempoSyncTest.cpp` | **PASS** |
| VST3 User Preset Store & Preferences Suite (CRUD, collisions, traversal, v1/v2 interop, UBSan) | `plugins/vst3/tests/HydraVst3UserPresetStoreTest.cpp` | **PASS** |
| Headless M3.1 Visual Layout, Disjointness & Command-Stream Auditor | `node scripts/audit_m3_1_visual.mjs` (`6/6` states, `0` overlaps, `0` overflows, `0` OOB) | **PASS** |

### Pending GitHub Actions CI & Manual DAW Sign-Off
The following checks require `cmake`, `vst3sdk v3.8.1_build_84`, Windows `clang-cl` / Linux VSTGUI X11, or a physical REAPER DAW installation (none of which are installed in this container):
- Full `HYDRA.vst3` CMake + VSTGUI build on **Linux x64** and **Windows x64** (`.github/workflows/hydra-vst3.yml`).
- `HydraVst3HostLifecycleTest` (links Steinberg SDK `PluginFactory`, `HydraProcessor`, `HydraController`, and tests M3.1 `kMsgAbState` messaging & parameter batch flow).
- Official **Steinberg VST3 `validator`** on both Linux x64 and Windows x64 bundles.
- Playwright browser screenshot / visual parity suite (`scripts/capture_web_visual_parity.mjs`).
- Manual **REAPER** DAW audio/UI testing (checklist updated in `HYDRA_VST3_TESTE_REAPER_PT_BR.md`).

---

## 3. Contract & Immutability Confirmation
- `dsp/core/*` and `include/hydra_dsp.h` (frozen C ABI v1.7): **0 modifications**.
- VST3 parameter IDs (`0..37`, `1000`, `1001`) and plugin FUIDs: **unchanged**.
- 7 Factory Preset sound parameters: **unchanged**.
- PR #77 lock-free `Mailbox` and K-way automation merge: **preserved intact**.
- CI workflow (`.github/workflows/hydra-vst3.yml`) and Windows build script (`scripts/windows/build_vst3.ps1`): **updated to run all 6 CTest targets** with zero `continue-on-error`.
