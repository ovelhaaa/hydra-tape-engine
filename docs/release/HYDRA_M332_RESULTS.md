# HYDRA Magnetic Tape Echo — M3.3.2 Parameter Clarity & Contextual Help Results

**Product:** Warehouse Plugins — HYDRA Magnetic Tape Echo (`0.3.0-beta.1`)  
**Milestone:** M3.3.2 — Parameter Clarity (`TAPE MIX`) & Shared Contextual Help  
**Branch:** `feat/hydra-m332-parameter-clarity-help` (branched from `main` at `4c2b84395ad868e2307b37cf86610d3ece4a128b`)  
**Date:** 2026-12-28  

---

## 1. Executive Summary

Milestone **M3.3.2** improves first-time usability and semantic clarity across HYDRA's shared Web and Native VST3 interface while keeping the DSP core, audio routing, parameter IDs, ranges, defaults, VST3 FUIDs, public automation names, state serialization, and factory presets **100% untouched**:

1. **Visual Clarification (`MIX` -> `TAPE MIX`):** Renamed the main `dryWet` (ID `14`) visual label from `MIX` to **`TAPE MIX`** (keeping `ECHO LVL` and `FEEDBACK` intact, shifting the adjacent `LOCK` badge right by `14 px` to prevent collision, and updating Settings/Browser copy to **`TAPE MIX LOCK (PRESETS)`** / **`TAPE MIX LOCKED`**). Public VST3 automation titles **`Texture Mix`** (ID `14`) and **`Echo Level`** (ID `15`) remain preserved verbatim.
2. **Shared Cross-Platform Contextual Help:** Implemented a single DOM-free GeaStack-compiled tooltip architecture (`HydraHelpCatalog.ts`, `HydraTooltipState.ts`, `HydraTooltipRenderer.ts`) rendering compact Warehouse studio-tag tooltips (`600 ms` hover delay, automatic edge clamping across `75%–150%`, live mode-aware descriptions, immediate dismissal on interaction, zero event interception, zero host/automation emission, and zero idle polling) identically on both Web Canvas 2D and Native VST3 VSTGUI.
3. **UI-Only Preference (`CONTEXTUAL HELP`):** Added a persistent `CONTEXTUAL HELP` (`ON`/`OFF`, default `ON`) toggle inside **Settings**, stored exclusively in UI preferences (`preferences.json` on Native VST3, `hydra.preferences.v1` in Web `localStorage`) with full backward compatibility for existing preference files and zero impact on DSP ABI, automation, or sound presets.
4. **Canonical Audit & Documentation Alignment:** Audited every control against `dsp/core/tape_core.cpp`, added `"Understanding Tape Mix and Echo Level"` with musical exploration starting points to user docs, recorded **Echo Only / Kill Dry** as a future roadmap candidate (out of scope for M3.3.2), and corrected three pre-existing documentation discrepancies (Tempo Lock scope, Spring Damping cutoff direction, and Azimuth implementation).

---

## 2. Semantic Audit Conducted Against Canonical DSP

Every control label, tooltip description, and manual statement was audited directly against `dsp/core/tape_core.cpp`, `dsp/core/hydra_dsp_c_api.cpp`, `plugins/vst3/source/HydraParameterMapping.cpp`, `plugins/vst3/source/HydraDspAdapter.cpp`, and `ui/hydra/model/HydraEditorState.ts`:

| Area Audited | Canonical Implementation Verified | Audit Finding & Action Taken |
| :--- | :--- | :--- |
| **`TAPE MIX` (`dryWet`, ID 14) & `ECHO LVL` (`delayWet`, ID 15)** | `tape_core.cpp`: `textureWetGain = dryWet * 0.01f`, `dryGain = 1.0f - textureWetGain`, `delayWetGain = delayWet * 0.01f`; `textureSig = (textureGain > 0 && !warpActive) ? readTapeAt(200 + mod) : 0`; `tapeSig = textureSig * textureGain + delaySig * delayGain`; `out = outputLimiter(input * dryGain + tapeOutput)`. Note: when Warp is off and feedback is active, the default feedback loop taps `tapeSig`, so `TAPE MIX` and `ECHO LVL` share that feedback tap while remaining independent output mix controls. | Confirmed independent direct-mix controls (`dryWet` vs `delayWet`) and documented shared feedback tap when Warp is off. Renamed visual label `MIX` -> `TAPE MIX`. Preserved `dryWet`/`delayWet` keys, numeric IDs `14`/`15`, and VST3 automation names **`Texture Mix`** and **`Echo Level`**. |
| **`WARP` (`warpActive`, ID 30)** | `tape_core.cpp`: When `warpActive` is enabled, Warp overrides Reverse and suppresses the short ~200-sample modulated tape texture read (`!warpActive`). | Confirmed. Added live contextual tooltip override on `TAPE MIX`, `TIME`, `FEEDBACK`, `REVERSE`, and playback heads when Warp is active. |
| **`TEMPO LOCK` (`tempoLock`)** | `HydraEditorState.ts` (`recallPresetValues`): Preserves **`BPM` (17)**, **`MUSICAL GRID SYNC` (18)**, and **`REV DIV` (37)** during preset recall — does **not** lock `TIME` (12). | **Discrepancy corrected:** `docs/user/USER_MANUAL.md` previously claimed Tempo Lock locked `BPM` and `TIME`. Updated manual and tooltip copy to reflect the real locked parameters. |
| **`DAMPING` (`springDamping`, ID 27)** | `tape_core.cpp`: `dampFreq = 1500.0f + springDampMod * 3000.0f; springLPF.setLowpass(fs, dampFreq, 0.5f)`. | **Discrepancy corrected:** Higher values open the spring tank lowpass cutoff (`1.5–4.5 kHz`, brighter tail); lower values damp more highs. Updated tooltip and manual accurately. |
| **`AZIMUTH` (`azimuthError`, ID 8)** | `tape_core.cpp`: Slowly triangle-modulated allpass phase shift applied symmetrically to L and R (`azimuthFilter` / `azimuthFilterR`). | **Discrepancy corrected:** Updated tooltip and manual to describe slowly drifting allpass phase shift rather than differential L/R delay. |
| **`FREEZE` (`freeze`, ID 22)** | `tape_core.cpp`: Gates buffer recording (`if (!freeze) buffer[writeHead] = ...`) while `writeHead` advances and playback heads loop captured audio; dry input remains playable; feedback writes pause. | Confirmed. Reflected accurately in `FREEZE`, `FEEDBACK`, and `WRP FB` tooltips and manual. |
| **`TIME` (`delayTimeMs`, ID 12) + `GRID SYNC` / `REVERSE` / `WARP`** | `tape_core.cpp`: `headsMusical` locks `H1=1/8T`, `H2=1/8.`, `H3=1/4` to BPM (overriding `TIME`); `reverse` in `RHYTHM` mode uses BPM/Division, in `FREE` mode uses `TIME`; `warpActive` uses `GRAIN`/`WRP SPD`. | Confirmed. Added live contextual descriptions on `TIME` for each mode. |

---

## 3. Complete Catalog of Controls & Tooltip Descriptions

Source of truth: [`ui/hydra/model/HydraHelpCatalog.ts`](../../ui/hydra/model/HydraHelpCatalog.ts) (100% pure 7-bit printable ASCII, zero `'?'` artifacts, zero duplicate IDs).

### 3.1 All 38 Canonical DSP Parameters (IDs 0–37)

| ID | Stable Catalog ID | Title | Default Description |
| ---: | :--- | :--- | :--- |
| 0 | `param.flutterDepth` | **FLUTTER** | Adds fast pitch shimmer simulating high-frequency tape transport vibration. |
| 1 | `param.wowDepth` | **WOW** | Adds slow pitch drift simulating uneven capstan and reel motion. |
| 2 | `param.dropoutSeverity` | **DROPOUT** | Simulates brief random tape-contact losses with momentary level dips and high-frequency dulling. |
| 3 | `param.drive` | **DRIVE** | Sets the tape record level and pushes magnetic saturation for harmonic warmth and compression. |
| 4 | `param.noise` | **HISS** | Controls simulated analog tape noise, subtly ducked by incoming audio. |
| 5 | `param.tapeSpeed` | **SPEED** | Adjusts virtual tape speed, shifting high-frequency bandwidth, head-bump frequency, and reel speed. |
| 6 | `param.tapeAge` | **AGE** | Increases oxide wear, high-frequency rolloff, magnetic hysteresis, and feedback dispersion. |
| 7 | `param.headBumpAmount` | **HEAD BUMP** | Boosts the low-frequency playback head resonance (60-200 Hz, shifting with Tape Speed). |
| 8 | `param.azimuthError` | **AZIMUTH** | Adds slowly drifting phase shift simulating tape head azimuth misalignment. |
| 9 | `param.flutterRate` | **FLUT RATE** | Sets the speed (0.1-20.0 Hz) of the fast flutter modulation. |
| 10 | `param.wowRate` | **WOW RATE** | Sets the speed (0.1-5.0 Hz) of the slow wow pitch drift. |
| 11 | `param.delayActive` | **ECHO RELAY** | Switches the echo path on or off while keeping short tape coloration available when Warp is off. |
| 12 | `param.delayTimeMs` | **TIME** | Sets the base delay time (10-2000 ms) between the input sound and its echoes. |
| 13 | `param.feedback` | **FEEDBACK** | Feeds echoes back into the tape, controlling how long they repeat. |
| 14 | `param.dryWet` | **TAPE MIX** | Blends the dry signal with magnetic tape texture. Echo level is controlled separately. |
| 15 | `param.delayWet` | **ECHO LVL** | Sets the volume of the echoes independently of Tape Mix. |
| 16 | `param.activeHeads` | **PLAYBACK HEADS** | Selects any combination of the three playback heads (H1, H2, H3). At least one head stays active. |
| 17 | `param.bpm` | **BPM** | Sets the tempo reference (30-300 BPM) for Musical Grid Sync and Rhythmic Reverse. |
| 18 | `param.headsMusical` | **MUSICAL GRID SYNC** | Switches playback heads from TIME ratios (33%/66%/100%) to BPM divisions (1/8T, 1/8., 1/4). |
| 19 | `param.guitarFocus` | **GUITAR FOCUS** | Band-limits the tape input (150 Hz-5 kHz) so echoes sit cleanly behind guitar and midrange sources. |
| 20 | `param.tone` | **TONE** | Shapes the high-frequency playback response of the tape, from warm and dark to open. |
| 21 | `param.pingPong` | **PING-PONG** | Cross-feeds left and right feedback channels so echoes alternate across the stereo field. |
| 22 | `param.freeze` | **FREEZE** | Halts recording into the tape buffer so captured audio loops continuously while dry input plays. |
| 23 | `param.reverse` | **REVERSE** | Plays delayed echoes backwards in crossfaded reverse windows. |
| 24 | `param.reverseSmear` | **PITCH SMEAR** | Adds allpass diffusion during Reverse playback to soften slice transitions into smooth swells. |
| 25 | `param.spring` | **SPRING REVERB** | Engages the post-tape metallic spring reverb tank. |
| 26 | `param.springDecay` | **DECAY** | Controls spring reverb tail length and active tank diffusion stages. |
| 27 | `param.springDamping` | **DAMPING** | Shapes the spring tank high-frequency cutoff (1.5-4.5 kHz) from dark and damped to bright. |
| 28 | `param.springMix` | **SPG MIX** | Blends the post-tape signal with the spring reverb output. |
| 29 | `param.reset` | **CLEAR TAPE BUFFER** | Clears the tape delay line and spring reverb buffers to silence lingering repeats. |
| 30 | `param.warpActive` | **WARP** | Engages granular pitch/time-scanning playback. Overrides Reverse and suppresses short Tape Mix texture. |
| 31 | `param.warpSpeed` | **WRP SPD** | Sets the Warp grain scanning rate (0.00x-2.00x), shifting pitch and playback motion. |
| 32 | `param.warpGrainMs` | **GRAIN** | Sets the Warp grain size (20-400 ms), from tight granular texture to smooth washes. |
| 33 | `param.warpStereo` | **STEREO** | Offsets left and right Warp grain phases (0-100%) to widen the stereo image. |
| 34 | `param.warpFeedback` | **WRP FB** | Feeds band-limited Warp output back into the loop for cascading pitch trails. |
| 35 | `param.warpMode` | **WARP MODE** | Selects single or dual Warp taps with smooth interpolation or stepped raw reads. |
| 36 | `param.reverseMode` | **TIMING MODE** | Selects Rhythmic (BPM-synced), Free Time (TIME knob), or Legacy single-head Reverse timing. |
| 37 | `param.reverseDivision` | **DIVISION** | Sets the musical note division for Reverse windows when Timing Mode is Rhythmic. |

### 3.2 Interactive Non-DSP UI Controls

All interactive controls outside IDs `0–37` also have verified entries in `HydraHelpCatalog.ts`:
- **Playback Heads:** `HEAD 1` (`head.1`), `HEAD 2` (`head.2`), `HEAD 3` (`head.3`)
- **Enum Selectors:** Reverse Timing Mode (`RHYTHMIC`, `FREE TIME`, `LEGACY`), Reverse Division (`1/1`..`1/8T`), Warp Mode (`2-TAP SMOOTH`, `1-TAP SMOOTH`, `1-TAP RAW`, `2-TAP RAW`)
- **Transport & Utility Header:** `TAP TEMPO` (`ui.tapTempo`), `BYPASS` (`ui.bypass`), `TAPE REELS ANIMATION` (`ui.animToggle`), `SLOT A` / `SLOT B` (`ui.abSlot.a`/`b`), `COPY A>B` / `COPY B>A` (`ui.abCopy`), `UNDO` (`ui.undo`), `REDO` (`ui.redo`), `PREFERENCES & SCALE` (`ui.settings`), `PREVIOUS PRESET` / `NEXT PRESET` / `PRESET LIBRARY` (`ui.presetPrev`/`Next`/`Display`)
- **Locks:** `TAPE MIX LOCK` (`ui.lockMix`), `TEMPO LOCK` (`ui.lockTempo`)
- **Character Tabs:** `ECHO SECTION`, `TAPE SECTION`, `REVERSE SECTION`, `WARP SECTION`, `SPRING SECTION`
- **Settings Overlay:** `UI SCALE 75%–150%` (`ui.scale`), `TAPE MIX LOCK` (`ui.pref.mixLock`), `TEMPO LOCK` (`ui.pref.tempoLock`), `TAPE ANIMATION` (`ui.pref.animation`), `CONTEXTUAL HELP` (`ui.pref.contextualHelp`)
- **Preset Browser Overlay:** `PRESET SEARCH`, `SAVE PRESET`, `SAVE AS`, `IMPORT PRESET`, `EXPORT PRESET`, `RENAME PRESET`, `DELETE PRESET`, `CLOSE LIBRARY`

---

## 4. Context-Sensitive Descriptions Table

*(Note: M3.3.3 refined multi-mode precedence and Warp + Echo Relay OFF copy further; see `docs/release/HYDRA_M333_RESULTS.md` for the stabilized table.)*

| Control | Live Mode / Condition (in precedence order) | Contextual Description Shown |
| :--- | :--- | :--- |
| **TAPE MIX** | `WARP` is ON | `Controls the dry signal level. Warp suppresses the short tape texture path.` |
| **ECHO LVL** | `ECHO RELAY` is OFF | `Sets the echo output level. Enable Echo Relay to hear the repeats.` |
| **TIME** | `ECHO RELAY` is OFF | `Sets the base delay time (10-2000 ms). Enable Echo Relay to hear echoes.` |
| **TIME** | `WARP` is ON | `Warp is active: Grain and Warp Speed control timing instead of standard delay Time.` |
| **TIME** | `REVERSE` ON & `REV MODE = RHYTHMIC` | `Reverse Rhythmic mode follows BPM and Division instead of delay Time.` |
| **TIME** | `REVERSE` ON & `REV MODE = FREE TIME` | `Sets the free-running Reverse slice length (10-2000 ms).` |
| **TIME** | `MUSICAL GRID SYNC` is ON | `Musical Grid Sync is active: playback heads follow BPM divisions instead of Time.` |
| **BPM** | `tapStatus == 2` (Tap locked) | `Tempo is locked to Tap Tempo (30-300 BPM). Adjust BPM or tap again to update.` |
| **BPM** | `transportPlaying == 1` (Host sync) | `Following host DAW tempo during playback. Manual edits apply until host tempo changes.` |
| **FEEDBACK** | `WARP` ON & `FREEZE` ON | `Freeze pauses tape writes, and Warp uses Warp Feedback (WRP FB) instead of standard Feedback.` |
| **FEEDBACK** | `WARP` ON (with/without `ECHO RELAY`) | `Warp is active: use Warp Feedback (WRP FB) to control repeats in Warp mode.` (or notes Echo Relay when off) |
| **FEEDBACK** | `FREEZE` ON (with/without `ECHO RELAY`) | `Freeze is active: tape buffer recording and feedback writes are paused until Freeze is turned off.` (or notes Echo Relay when off) |
| **FEEDBACK** | `ECHO RELAY` is OFF | `Controls echo regeneration. Turn on Echo Relay to engage the feedback loop.` |
| **FREEZE** | `FREEZE` ON (with/without `ECHO RELAY`) | `Active: recording and feedback writes are paused while captured tape audio loops.` (or notes Echo Relay when off) |
| **REVERSE** | `WARP` is ON | `Overridden while Warp is active. Turn off Warp to hear Reverse playback.` |
| **HEAD 1/2/3** | `WARP` ON / `ECHO RELAY` OFF / `GRID SYNC` ON | Adapts dynamically to indicate Warp bypass, Echo Relay off, or BPM division (`1/8T`, `1/8.`, `1/4`). |
| **TAPE MIX LOCK** | Locked vs Unlocked | Explains exact lock status and that `TAPE MIX` (`dryWet`) is preserved across preset recalls. |
| **TEMPO LOCK** | Locked vs Unlocked | Explains exact lock status and that `BPM`, `Musical Grid Sync`, and `Reverse Division` are preserved across preset recalls. |
| **WARP / SPRING / REVERSE sub-controls** | Parent stage or `ECHO RELAY` OFF | Explicitly distinguishes disabled `Warp` / `Reverse` / `Spring` vs disabled `Echo Relay`. |

---

## 5. Contextual Help System Architecture

- **Single Shared Portable Core (`ui/hydra/`):**
  - `ui/hydra/model/HydraHelpCatalog.ts` — Pure-TypeScript, DOM-free, GeaStack-strict catalog keyed by canonical param IDs `0..37` and stable hit-region identifiers.
  - `ui/hydra/model/HydraTooltipState.ts` — Deterministic monotonic hover timer (`TOOLTIP_HOVER_DELAY_MS = 600.0`), anti-flicker same-target stability, post-interaction suppression (`dismiss()`), full state reset (`clearAll()`), and preference enable/disable toggle.
  - `ui/hydra/components/HydraTooltipRenderer.ts` — Warehouse studio-tag renderer emitting standard `RenderCommandBuffer` opcodes `1..13` (`WH_CHARCOAL` body, `WH_DARK_BORDER` frame, `WH_ORANGE` 2.5 px left index bar & bold mono title, `WH_INK_LIGHT` wrapped Barlow copy). Automatically flips above/below/beside the control anchor rect and hard-clamps inside `[8, 1192] x [8, 752]` across all scales (`75%–150%`). Registers zero hit regions and creates zero external native OS windows.
- **Zero Idle Polling On-Demand Timers:**
  - **Web (`host/web/warehouse/WarehousePreview.ts`):** When continuous reel animation RAF is parked, schedules a single one-shot `setTimeout` strictly while `tooltip.pending !== 0`, cleared immediately on pointer down/leave, wheel, keydown, blur, hidden, or dispose.
  - **Native VST3 (`ui/native/vstgui/HydraNativeView.cpp`):** Runs a lightweight `50 ms` `CVSTGUITimer` strictly while `animationTimer_ == nullptr && editor_.isTooltipPending()`, stopping immediately once the tooltip reveals or is dismissed.
- **Zero Audio-Thread & Zero Host-Automation Touch:** All tooltip logic lives exclusively on the UI thread inside `HydraEditor` / `HydraNativeView` / `WarehousePreview`. Hovering and revealing tooltips push `0` events to `UiEventQueue`, send `0` parameter edits to `IComponentHandler`, and never touch `dsp/core` or the audio thread.
- **Preference Persistence:** Bit `8` of `UI_EVENT_PREFS_CHANGED` carries the `contextualHelp` disabled flag (so `0` preserves default `ON`). Stored as `"contextualHelp": true|false` in Native `preferences.json` (`HydraPreferencesStore`) and Web `hydra.preferences.v1` (`WebPresetStore`), defaulting to `true` when absent from legacy files.

---

## 6. Files Modified & Added

### Added
- `ui/hydra/model/HydraTooltipState.ts`
- `ui/hydra/model/HydraHelpCatalog.ts`
- `ui/hydra/components/HydraTooltipRenderer.ts`
- `docs/evidence/m332/` (`11` Web PNGs, `11` Native Linux Cairo PNGs, `linux_native_benchmark.json`, `visual_parity_report_linux.json`)
- `docs/release/HYDRA_M332_RESULTS.md`

### Modified
- **Portable UI Core:** `ui/warehouse/interaction/HitTest.ts`, `ui/hydra/model/HydraParamCatalog.ts`, `ui/hydra/model/hydra_param_inventory.json`, `ui/hydra/model/HydraEditorState.ts`, `ui/hydra/components/HydraPerformancePanel.ts`, `ui/hydra/components/HydraWorkflowOverlays.ts`, `ui/hydra/editor/HydraLayout.ts`, `ui/hydra/editor/HydraEditor.ts`, `ui/hydra/editor/hydra_geastack_entry.ts`
- **Codegen & Hit Points:** `scripts/generate_hydra_native_ui.mjs`, `tools/warehouse-plugin-test-bench/profiles/hydra/HydraHitPoints.inc`
- **Web Host:** `host/web/warehouse/WebPresetStore.ts`, `host/web/warehouse/HydraWebBridge.ts`, `host/web/warehouse/WarehousePreview.ts`, `host/web/warehouse/hydra-warehouse.bundle.js` (rebuilt via `npm run build:warehouse-ui`)
- **Native UI & VST3 Wrapper (UI/Prefs only — zero DSP/ABI changes):** `ui/native/common/HydraNativeEditor.h`, `ui/native/common/HydraNativeEditor.cpp`, `ui/native/vstgui/HydraNativeView.h`, `ui/native/vstgui/HydraNativeView.cpp`, `ui/native/preview/NativeHeadlessRendererMain.cpp`, `plugins/vst3/source/HydraPreferencesStore.h`, `plugins/vst3/source/HydraPreferencesStore.cpp`, `plugins/vst3/source/HydraController.cpp`, `plugins/vst3/source/HydraVst3Editor.cpp`
- **Automated Tests:** `ui/tests/warehouse_ui.test.mjs`, `ui/native/tests/NativeEditorLifecycleTest.cpp`, `plugins/vst3/tests/HydraVst3CompatibilityTest.cpp`, `plugins/vst3/tests/HydraVst3ParamContractTest.cpp`
- **Documentation & Manual Image:** `docs/user/USER_MANUAL.md`, `docs/user/QUICK_START.md`, `docs/user/TROUBLESHOOTING.md`, `docs/user/images/hydra_default_editor.png`, `docs/beta/BETA_TEST_GUIDE.md`, `docs/beta/FEEDBACK_FORM.md`, `docs/warehouse-ui/M1_PARAMETER_INVENTORY.md`, `docs/warehouse-ui/WAREHOUSE_UI_ARCHITECTURE.md`, `docs/warehouse-ui/ROADMAP.md`

---

## 7. Real Visual Evidence

All screenshots were captured directly from real renders of both **Web Canvas 2D (Chromium Skia)** and **Native VSTGUI 4.15.1 (Linux Cairo/Pango)** using the identical bundled OFL fonts (`Barlow` + `IBM Plex Mono`), and visually inspected for zero clipping, zero control collisions, legibility, and Warehouse aesthetic fidelity:

| Scenario | Dimensions | Scale | Web Canvas 2D | Native VSTGUI 4.15.1 | Cmds (Web = Native) | Visual Check |
| :--- | :---: | :---: | :--- | :--- | :---: | :---: |
| Main panel (`TAPE MIX` + `LOCK` badge) | `1200x760` | 100% | `docs/evidence/m332/web/01_main_tape_mix_100.png` | `docs/evidence/m332/native-linux/01_main_tape_mix_100.png` | `1417 = 1417` | **PASS** |
| Tooltip: `TAPE MIX` | `1200x760` | 100% | `docs/evidence/m332/web/02_tooltip_tape_mix_100.png` | `docs/evidence/m332/native-linux/02_tooltip_tape_mix_100.png` | `1426 = 1426` | **PASS** |
| Tooltip: `ECHO LVL` | `1200x760` | 100% | `docs/evidence/m332/web/03_tooltip_echo_lvl_100.png` | `docs/evidence/m332/native-linux/03_tooltip_echo_lvl_100.png` | `1426 = 1426` | **PASS** |
| Tooltip: `FEEDBACK` | `1200x760` | 100% | `docs/evidence/m332/web/04_tooltip_feedback_100.png` | `docs/evidence/m332/native-linux/04_tooltip_feedback_100.png` | `1426 = 1426` | **PASS** |
| Edge clamp: Top-right (`BYPASS`) | `1200x760` | 100% | `docs/evidence/m332/web/05_tooltip_edge_top_right_100.png` | `docs/evidence/m332/native-linux/05_tooltip_edge_top_right_100.png` | `1427 = 1427` | **PASS** |
| Edge clamp: Bottom-right (`SPG MIX`) | `1200x760` | 100% | `docs/evidence/m332/web/06_tooltip_edge_bottom_right_100.png` | `docs/evidence/m332/native-linux/06_tooltip_edge_bottom_right_100.png` | `1395 = 1395` | **PASS** |
| Context-sensitive: `TAPE MIX` w/ `WARP` ON | `1200x760` | 100% | `docs/evidence/m332/web/07_tooltip_warp_tape_mix_100.png` | `docs/evidence/m332/native-linux/07_tooltip_warp_tape_mix_100.png` | `1454 = 1454` | **PASS** |
| Character panel (`TAPE` tab, `WOW` tooltip) | `1200x760` | 100% | `docs/evidence/m332/web/08_tooltip_character_tape_100.png` | `docs/evidence/m332/native-linux/08_tooltip_character_tape_100.png` | `1503 = 1503` | **PASS** |
| Preferences overlay (`CONTEXTUAL HELP` + tooltip) | `1200x760` | 100% | `docs/evidence/m332/web/09_settings_contextual_help_100.png` | `docs/evidence/m332/native-linux/09_settings_contextual_help_100.png` | `1468 = 1468` | **PASS** |
| Scale `75%` (`TAPE MIX` tooltip) | `900x570` | 75% | `docs/evidence/m332/web/10_tooltip_tape_mix_scale_75.png` | `docs/evidence/m332/native-linux/10_tooltip_tape_mix_scale_75.png` | `1426 = 1426` | **PASS** |
| Scale `150%` (`TAPE MIX` tooltip) | `1800x1140` | 150% | `docs/evidence/m332/web/11_tooltip_tape_mix_scale_150.png` | `docs/evidence/m332/native-linux/11_tooltip_tape_mix_scale_150.png` | `1426 = 1426` | **PASS** |

- Refreshed User Manual default screenshot: `docs/user/images/hydra_default_editor.png` (`1200x760`, updated from Native VSTGUI render showing `TAPE MIX`).
- Full 16-scenario Web vs. Native visual parity report (`docs/evidence/m332/visual_parity_report_linux.json`): **`16/16 PASS`**, `0 WARN`, `0 FAIL`, `meanWholeMae = 1.217 / 255`, `maxWholeMae = 1.494 / 255`.

---

## 8. Executed Tests & Verification Matrix

| Suite / Verification | Environment | Result | Status |
| :--- | :--- | :--- | :---: |
| `npm run test:all` (lint + bundle + Web tests + Warehouse UI tests) | Local Linux (Node 22.23.5) | `34/34` non-WASM Web tests (`7` WASM-gated skipped), `43/43` Warehouse UI tests (incl. 4 new M3.3.2 semantic/tooltip/prefs suites) | **PASS** |
| `npm run test:audio-params` (canonical 38-param DSP audio check) | Local Linux (`g++ 13.3.0`) | `38/38` params audio-verified (`19` direct + `19` conditional) | **PASS** |
| Root DSP Core CTest (`cmake -S .` / `tests/core/`) | Local Linux (`g++ 13.3.0`) | `20/20` tests passed (incl. golden audio regressions & ABI v1.2 legacy consumer) | **PASS** |
| `npm run geastack:check` & `npm run geastack:proof` | Local Linux (`@geastack/compiler@1.0.101`) | Strict C++20 (`dynamicFallback: false`, `42/42` exports), `17/17` states / `24,280` commands `EXACT_MATCH` (`maxGeomAbsErr = 4.97e-9`) | **PASS** |
| `scripts/check_platform_lock.mjs`, `hydra_bench_points.mjs --check`, `web_param_ids_check.py`, `test_packaged_docs_and_licenses.mjs` | Local Linux | All 4 contract & packaged-doc link/license audits succeeded | **PASS** |
| Native VSTGUI 4.15.1 build & 5 CTests (`ui/native/preview`) | Local Linux (`Xvfb`, VSTGUI `5db2722`) | `5/5` passed (`NativeEditorLifecycleTest 86/86` incl. M3.3.2, `RendererCommand 21/21`, `RenderingSmoke 32/32`, `VisualParity 22/22`, `ViewInteraction 50/50`) | **PASS** |
| Web Canvas 2D vs. Native VSTGUI Visual Parity (`16` scenarios) | Local Linux (Chrome + Cairo) | `16/16 PASS`, `0 WARN`, `0 FAIL` (`meanMAE = 1.217`, `maxMAE = 1.494`) | **PASS** |
| Linux x64 `HYDRA.vst3` Release Build + 8 VST3 CTests | Local Linux (VST3 SDK `v3.8.1_build_84`) | `8/8` passed (`Metadata`, `Compatibility` w/ v1 prefs migration, `ParamContract` w/ `Texture Mix`/`Echo Level`, `StateCodec`, `DspEquivalence`, `TempoSync`, `UserPresetStore`, `HostLifecycle`) | **PASS** |
| Steinberg `validator` (direct + extracted clean package smoke) | Local Linux (`Xvfb`) | `47/47` tests passed, `0` failed; `Parameter 014 = "Texture Mix"`, `Parameter 015 = "Echo Level"`; stage audit `30` files PASS | **PASS** |
| Warehouse Plugin Test Bench (`profile=quick` on extracted `HYDRA.vst3`) | Local Linux (`Xvfb`) | `TestBenchCoreSelfTest 1/1` PASS; Test Bench `14/14 PASS`, `0 FAIL`, `0 WARNING`, `0 BLOCKED` (GUI interaction round-trip, host-rejected resize, audio matrix, automation, state, offline WAV, perf) | **PASS** |
| Emscripten WASM Web AudioWorklet integration tests (`7` skipped locally) | Local VM (no Emscripten) / GitHub CI | Skipped locally (`HYDRA_WEB_BUILD` unset); covered by GitHub Actions CI | **NOT TESTED** (local) / CI pending |
| Windows x64 `HYDRA.vst3`, Native Preview & Test Bench (`clang-cl /MT`) | GitHub Actions Windows CI | Covered by PR CI workflows (`hydra-vst3.yml`, `native-preview.yml`, `warehouse-plugin-test-bench.yml`) | **NOT TESTED** (local) / CI pending |
| Manual DAW Testing (REAPER, Ableton Live, Cubase, FL Studio, Studio One) | Real desktop DAWs | Requires physical DAW sign-off by maintainer/beta testers | **NOT TESTED** |

---

## 9. Performance Impact

- **RenderCommandBuffer Overhead:** A visible tooltip emits only **9 commands** (`1417` -> `1426` commands, `+0.6%` of frame command count; `0` overflows against the `3072`-command pre-allocated buffer). When hidden, tooltip rendering performs a single integer branch (`tooltip.visible === 0`) and emits `0` commands.
- **Native GeaStack C++20 Frame Generation (`HydraNativeHeadless --benchmark`, Linux x64 Release):**
  - `default_100 (1200x760)`: `mean = 144.03 us`, `p95 = 180.73 us`, `zeroCopyView = true`, `idleDirtyTicks = 0`
  - `paused_idle_100 (1200x760)`: `idleDirtyTicks = 0` (zero spurious repaints while idle)
  - `NativeEditorLifecycleTest` 200-frame zero-copy loop: `82.94 us/frame`
- **Audio Real-Time Budget (`Warehouse Plugin Test Bench` on extracted Linux `HYDRA.vst3`):**
  - Default Single-Head (`48 kHz / 128`): `mean = 46.28 us` (`1.74%` RT budget, `57.6x` real-time)
  - Tri-Head Vintage Tape (`48 kHz / 64`): `mean = 26.55 us` (`1.99%` RT budget, `50.2x` real-time)
  - Combined Heavy (`96 kHz / 128`): `mean = 54.34 us` (`4.08%` RT budget, `24.5x` real-time)
  - Audio-thread heap allocations / strings / UI work introduced: **0** (DSP untouched).

---

## 10. Web & Native Compatibility

- **Identical Single Source of Truth:** Both Web Canvas (`HydraEditor` + `Canvas2DRenderer`) and Native VST3 (`HydraNativeEditor` + `WarehouseVstguiRenderer`) execute the exact same `HydraHelpCatalog`, `HydraTooltipState`, and `HydraTooltipRenderer` compiled strictly without `--dynamic-fallback`.
- **Scaling:** Verified cleanly at `75%` (`900x570`), `100%` (`1200x760`), and `150%` (`1800x1140`), plus full parity suite at `125%` and `200%`.
- **Platform Preferences:** Backward-compatible on both Web (`hydra.preferences.v1`) and Native (`preferences.json` under `%APPDATA%\Warehouse Plugins\HYDRA\` and XDG data dir). Legacy preference files without `"contextualHelp"` load with `contextualHelp = true`.

---

## 11. Explicit Confirmation of DSP, Automation, State & Preset Preservation

- `git diff dsp/` is **empty** (0 lines changed in `dsp/core/tape_core.cpp`, `dsp/core/tape_core.hpp`, `dsp/core/hydra_dsp_c_api.cpp`, `include/hydra_dsp.h`).
- `git diff plugins/vst3/source/HydraParameterMapping.cpp plugins/vst3/source/HydraStateCodec.cpp plugins/vst3/source/HydraPluginIds.h ui/hydra/model/HydraFactoryPresets.ts package-lock.json` is **empty**.
- All `38` canonical DSP parameter IDs (`0..37`), ranges, defaults, VST3 FUIDs, `39` host-exposed VST3 parameters (including `"Texture Mix"` on ID `14` and `"Echo Level"` on ID `15`), `HYD3` binary state codec, JSON v2/v1 preset interop, and all `7` factory presets are **100% preserved**.
- Verified by `HydraVst3DspEquivalenceTest`, `HydraVst3CompatibilityTest` (authentic `4ce8d23` & `7ce2a8c` binary/JSON fixtures), `HydraVst3ParamContractTest`, `npm run test:audio-params` (`38/38`), and `tests/core/` golden regressions (`20/20`).

---

## 12. Known Limitations

1. **Keyboard Focus Navigation:** HYDRA's portable editor does not currently implement Tab-cycle keyboard focus across knobs/toggles (to avoid conflicting with DAW host shortcuts); contextual help triggers on mouse hover (`600 ms`). Keyboard-focus tooltip surfacing can be wired into `HydraTooltipState` if full keyboard-focus traversal is added in a future milestone.
2. **Echo Only / Kill Dry Routing:** Intentionally out of scope for M3.3.2 to preserve DSP and state stability; recorded as a candidate future milestone in `docs/warehouse-ui/ROADMAP.md`.
3. **Windows & WASM Builds:** Executed locally on Linux x64; Windows x64 (`clang-cl /MT`) and Emscripten WASM integration suites rely on GitHub Actions CI verification on this PR.

---

## 13. Pending Items for Manual DAW Testing

The following items remain **NOT TESTED** until signed off in real desktop DAWs on Windows and Linux:
- [ ] Hover tooltip timing (`~600 ms`), legibility, and immediate drag/wheel/double-click dismissal inside REAPER, Ableton Live, Cubase, FL Studio, and Studio One (at `75%`, `100%`, `125%`, `150%` and HiDPI displays).
- [ ] Confirming hover tooltips never steal focus, block DAW transport spacebar, or inject spurious automation points in Touch/Latch/Write modes.
- [ ] Verifying `CONTEXTUAL HELP` (`ON`/`OFF`) persists across DAW restarts via `preferences.json` and that toggling `OFF` immediately hides tooltips without affecting audio.
- [ ] Confirming existing DAW sessions with `Texture Mix` and `Echo Level` automation lanes reload identically with the new `TAPE MIX` visual label.
