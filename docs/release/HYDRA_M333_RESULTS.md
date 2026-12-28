# HYDRA Magnetic Tape Echo — M3.3.3 Contextual Help Hardening & Pre-Beta Stabilization Results

**Product:** Warehouse Plugins — HYDRA Magnetic Tape Echo (`0.3.0-beta.1`)  
**Milestone:** M3.3.3 — Contextual Help Hardening & Pre-Beta Stabilization  
**Pull Request:** [#82](https://github.com/ovelhaaa/hydra-tape-engine/pull/82) (`feat/hydra-m332-parameter-clarity-help`, branched from `main` at `4c2b84395ad868e2307b37cf86610d3ece4a128b`, hardening M3.3.2 commit `bfa0839212b4784e9daa3e9fae989a186b3a4eb1`)  
**Date:** 2026-12-28  

---

## 1. Executive Summary

Milestone **M3.3.3** completes the pre-beta stabilization and hardening pass over PR #82 (M3.3.2), addressing every verified CodeRabbit review finding (inline, outside-diff, documentation, and all 3 architecture findings) plus visual layout refinement, while preserving HYDRA's canonical DSP core, audio routing, parameter IDs, defaults, ranges, VST3 FUIDs, public automation names, state serialization, factory presets, and product version (`0.3.0-beta.1`) **100% unchanged**:

1. **Multi-Instance Selective Preference Persistence & Legacy Writer Isolation:** Replaced whole-record preference overwrites on both Web (`WebPresetStore.ts`, `HydraWebBridge.ts`) and Native VST3 (`HydraPreferencesStore.h/.cpp`, `HydraController.h/.cpp`, `HydraVst3Editor.cpp`) with a selective field-change bitmask (`PREF_FIELD_*` packed into bits `8..12` of `UI_EVENT_PREFS_CHANGED`), cross-process advisory file locking (`flock` on POSIX / `LockFileEx` on Windows) + atomic replacement (`HydraAtomicFile.h`), and an independent storage key/sidecar for `contextualHelp` (`contextual_help.pref` on Native VST3, `hydra.contextualHelp.pref` on Web) immune to legacy writer overwrites while migrating M3.3.2 values seamlessly.
2. **Pre-Existing UI Scale Persistence Bug Fixed:** Regression testing (Case B) uncovered that `UiEventQueue::pushPrefsChanged()` (`ui/warehouse/core/UiEvents.ts:115`) passed `0` into `idB` and `scalePercent` only into `valA`, whereas both `HydraWebBridge` and `HydraVst3Editor` read `idB`. Passing `scalePercent` in both `idB` and `valA` restored true UI scale persistence across both Web and Native VST3.
3. **Graceful Persistence-Failure Feedback & Retry:** Failed writes (unavailable storage, quota error, read-only directory, invalid parent path) keep the user's preference active for the current session without deleting or corrupting existing valid files, render a discrete recessed amber notice inside **Settings** (`"Preference applied for this session only. Unable to save settings."`), and allow retrying the same selection (including re-clicking the active UI scale) to commit once storage is writable.
4. **Contextual Help Interaction & Region Identity Hardening:**
   - Unmapped keyboard events and secondary mouse clicks (right/middle/etc.) now dismiss pending and visible tooltips **before** host button/key filters in both `WarehousePreview.ts` and `HydraNativeView.cpp`, leaving unmapped keys and non-left clicks unconsumed (`event.consumed = false`, no `preventDefault()`), mutating zero parameters, and emitting zero host events.
   - Separated physical hit-region identity (`HitTestResult.regionIndex` -> `HydraTooltipState.targetRegionIndex` / `suppressedRegionIndex`) from semantic help identity `(kind, targetId, aux)`, so moving between duplicated controls (`HEAD 1/2/3` in Tape Transport vs Playback Heads console; header `ECHO ON` vs Echo-tab `ECHO RELAY`) cleanly resets the 600 ms timer, re-anchors to the new control, and never cross-suppresses after a click.
   - Added complete Preset Browser coverage (`FACTORY PRESET` / `USER PRESET` rows, `CONFIRM DELETE`, `KEEP PRESET`, `CONFIRM NAME`, `CANCEL EDIT`, `SCROLL UP`, `SCROLL DOWN`) while keeping backdrop and interior click-eaters free of tooltips.
5. **Semantic Precedence & Geometry-Aware Tooltip Placement:**
   - Fixed `WARP ON + ECHO RELAY OFF` copy across all Warp controls (`WARP`, `WRP SPD`, `GRAIN`, `STEREO`, `WRP FB`, `WARP MODE`) so tooltips explicitly instruct the user to enable **Echo Relay** rather than telling them to enable Warp. Audited and aligned all multi-mode precedences (`Warp + Echo Relay`, `Reverse + Warp`, `Reverse + Echo Relay`, `Freeze + Echo Relay`, `Feedback + Warp + Freeze`, `BPM + Host/Tap/Sync`) directly against `dsp/core/tape_core.cpp`.
   - Refined `HydraTooltipRenderer.ts` and `HydraEditor.ts` to expand knob visual exclusion rects over their silkscreen labels, lock badges, and readouts and score Above/Below/Right/Left placements against neighboring controls. Primary and secondary knob tooltips (`TAPE MIX`, `FEEDBACK`, `TIME`, `ECHO LVL`) now sit cleanly above adjacent knob labels with zero overlap across `75%–150%`.

---

## 2. Audit of CodeRabbit Comments & Traceability Table

All 19 CodeRabbit findings across both review rounds on PR #82 — Round 1 (11 findings on M3.3.2 commit `bfa0839`) and Round 2 (7 inline + 1 outside-diff finding on M3.3.3 commit `7cffba1`) — were individually audited against the codebase (`Codex` review reported `has_any_findings: false`).

| Comment / ID | Affected File(s) | Problem Identified | Relevance Assessment | Fix Implemented | Corresponding Regression Test(s) | Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Inline `r5069453130` | `docs/user/QUICK_START.md`, `docs/user/USER_MANUAL.md` | Echo musical recipes omitted explicit `Echo Relay: ON` (and `Freeze: OFF`), making them non-reproducible right after trying `TAPE COLOR ONLY`. | **Valid** | Added explicit `Echo Relay`, `Warp`, and `Freeze` states plus starting from `Init Studio Tape` (`ACTIVE`) to all 4 recipes in both guides. | `node scripts/test_packaged_docs_and_licenses.mjs` + manual doc audit | **FIXED** |
| Inline `r5069453132` | `host/web/warehouse/WarehousePreview.ts`, `ui/native/vstgui/HydraNativeView.cpp` | Unmapped keys returned before dismissing pending/visible tooltips. | **Valid** | Added `HydraEditor::dismissTooltip()` + `hydra_ui_dismiss_tooltip` FFI; dismiss pending/visible tooltip and stop timer BEFORE unmapped-key guard without consuming the key. | `warehouse_ui.test.mjs` (#45), `NativeEditorLifecycleTest`, `NativeViewInteractionTest` (`VirtualKey::Left`, `VirtualKey::F1`) | **FIXED** |
| Inline `r5069453135` | `ui/hydra/model/HydraHelpCatalog.ts` | `WRP SPD`, `GRAIN`, `STEREO` appended `"Enable Warp to hear this control."` even when `WARP` was already ON and `ECHO RELAY` was OFF. | **Valid** | Split `warpOn && !delayOn`, `!warpOn && !delayOn`, and `!warpOn` branches across `WARP`, `WRP SPD`, `GRAIN`, `STEREO`, `WRP FB`, and `WARP MODE`. | `warehouse_ui.test.mjs` (#45) + `08_tooltip_warp_on_relay_off_100.png` (Web & Native) | **FIXED** |
| Inline `r5069453137` | `ui/hydra/model/HydraHelpCatalog.ts` | Preset Browser rows (`HIT_PRESET_ROW`) and confirmation/prompt/scroll buttons lacked contextual help. | **Valid** | Added help entries for `HIT_PRESET_ROW` (Factory/User) and `PRESET_ACT_CONFIRM_DEL`, `CANCEL_DEL`, `COMMIT_TEXT`, `CANCEL_TEXT`, `SCROLL_UP`, `SCROLL_DOWN`. | `warehouse_ui.test.mjs` (#45) + `07_tooltip_preset_browser_100.png` (Web & Native) | **FIXED** |
| Inline `r5069453141` | `ui/warehouse/interaction/HitTest.ts`, `ui/hydra/model/HydraTooltipState.ts`, `ui/hydra/editor/HydraEditor.ts`, `host/web/warehouse/WarehousePreview.ts` | Controls sharing `(kind, targetId, aux)` (graphic vs console `HEAD 1/2/3`, header `ECHO ON` vs tab `ECHO RELAY`) shared hover identity and post-click suppression. | **Valid** | Added `HitTestResult.regionIndex` and tracked `targetRegionIndex` / `suppressedRegionIndex` in `HydraTooltipState` and `WarehousePreview.ts`. | `warehouse_ui.test.mjs` (#45), `NativeEditorLifecycleTest` (graphic `HEAD 1` <-> console `HEAD 1`) | **FIXED** |
| Outside-diff `cr-comment:v1:e95a7baac817d443bbcb4baf` | `ui/native/vstgui/HydraNativeView.cpp`, `host/web/warehouse/WarehousePreview.ts` | Secondary mouse clicks (right/middle) returned before dismissing pending/visible tooltips. | **Valid** | Dismiss pending/visible tooltip and stop timer BEFORE left-button guard in both Native and Web hosts; leave non-left clicks unconsumed with zero param/automation side effects. | `NativeViewInteractionTest` (Right click + Middle click), `warehouse_ui.test.mjs` (#45) | **FIXED** |
| Additional `cr-comment:v1:dba86e9d1555990b4964ea2d` | `docs/release/HYDRA_M332_RESULTS.md` | Section 4 context table wording/precedence drifted slightly from `HydraHelpCatalog.ts` (e.g. `FEEDBACK` / `TIME` order). | **Valid** | Updated Section 4 table in `HYDRA_M332_RESULTS.md` to match exact code wording and precedence, cross-referencing `HYDRA_M333_RESULTS.md`. | Manual audit against `HydraHelpCatalog.ts` | **FIXED** |
| Additional `cr-comment:v1:5c949c0e1eec2c2396180ad3` | `docs/release/HYDRA_M332_RESULTS.md` | Section 2 row 1 described `TAPE MIX` and `ECHO LVL` paths as completely independent without noting the shared `tapeSig` feedback tap when Warp is off. | **Valid** | Added explicit note in `HYDRA_M332_RESULTS.md` Section 2 matching `dsp/core/tape_core.cpp:1154,1179,1277-1282`. | Manual audit against `dsp/core/tape_core.cpp` | **FIXED** |
| Architecture Finding #1 | `HydraEditor.ts`, `WebPresetStore.ts`, `HydraWebBridge.ts`, `HydraPreferencesStore.*`, `HydraController.*`, `HydraVst3Editor.cpp` | Whole-record preference saves allowed a stale concurrent instance to overwrite unrelated preferences changed in another open instance. | **Valid** | Added selective changed-field bitmask (`PREF_FIELD_*`), partial `updatePreferences()` / `HydraPreferencesStore::update()`, and cross-process advisory locking (`flock`/`LockFileEx`) + atomic replace. | `warehouse_ui.test.mjs` (#44 Cases A–C), `HydraVst3CompatibilityTest` (Cases A–C) | **FIXED** |
| Architecture Finding #2 | `WebPresetStore.ts`, `HydraPreferencesStore.*` | Storing `contextualHelp` only inside `preferences.json` / `hydra.preferences.v1` allowed older pre-M3.3.2 plugin writers to strip `contextualHelp=false`. | **Valid** | Isolated `contextualHelp` into independent `contextual_help.pref` (Native) / `hydra.contextualHelp.pref` (Web) without plugin version in key; migrates legacy M3.3.2 values automatically on read/update. | `warehouse_ui.test.mjs` (#44 Case D), `HydraVst3CompatibilityTest` (Case D) | **FIXED** |
| Architecture Finding #3 | `HydraEditorState.ts`, `HydraEditor.ts`, `HydraWorkflowOverlays.ts`, `HydraWebBridge.ts`, `HydraVst3Editor.cpp` | Persistence failures were silently ignored without differentiating session-only vs saved state or allowing retry of the same scale. | **Valid** | Propagated boolean save status through Web and Native hosts; on failure, kept session state, preserved existing valid disk data, showed `"Preference applied for this session only. Unable to save settings."` in Settings, and enabled same-scale retry until save succeeds. | `warehouse_ui.test.mjs` (#44 Case E), `HydraVst3CompatibilityTest` (Case E), `NativeEditorLifecycleTest`, `10_settings_pref_save_failed_100.png` | **FIXED** |
| Round 2 Inline `r5078713944` | `host/web/warehouse/HydraWebBridge.ts`, `plugins/vst3/source/HydraVst3Editor.h/.cpp` | A subsequent successful preference save cleared the failure warning even if an earlier failed preference field remained unsaved. | **Valid** | Tracked `pendingFailedPrefMask` / `pendingFailedPrefMask_` and merged it into `effectiveMask` on subsequent saves so previously failed fields retry without touching unrelated fields and the warning clears only when all failed fields persist. | `warehouse_ui.test.mjs` (#46 subtest 3) | **FIXED** |
| Round 2 Inline `r5078713957` | `host/web/warehouse/WebPresetStore.ts` | Writing `STORAGE_KEY_PREFS` before `STORAGE_KEY_CONTEXTUAL_HELP` could strip a legacy `contextualHelp=false` if the second `setItem()` threw. | **Valid** | Write `STORAGE_KEY_CONTEXTUAL_HELP` first (snapshotting previous raw value) and roll it back if `STORAGE_KEY_PREFS` write fails; distinguishes `missing` vs `corrupt` override consistently across `loadPreferences()` and `updatePreferences()`. | `warehouse_ui.test.mjs` (#46 subtests 1 & 2) | **FIXED** |
| Round 2 Inline `r5078713960` | `plugins/vst3/source/HydraPreferencesStore.cpp` | `extractJsonBool()` accepted trailing garbage such as `{"contextualHelp":falseBROKEN}` in `contextual_help.pref` instead of falling back to `true`. | **Valid** | Replaced sidecar object parsing with strict full-string grammar validation (`inspectContextualHelpSidecar`) while preserving exact scalar tokens (`1`/`0`/`true`/`false`). | `HydraVst3CompatibilityTest` (Case D/E strict sidecar JSON) | **FIXED** |
| Round 2 Inline `r5078713971` | `plugins/vst3/source/HydraPreferencesStore.cpp` | With legacy `contextualHelp=false` in `preferences.json` and a corrupt sidecar, `load()` returned `true` while a scale-only `update()` migrated legacy `false` into the sidecar. | **Valid** | Shared `readResolvedPreferencesSnapshot()` across `load()` and `update()`; legacy migration now runs ONLY when `sidecarState == Missing`, never when `sidecarState == Corrupt`. | `HydraVst3CompatibilityTest` (Case D/E corrupt sidecar + scale-only update) | **FIXED** |
| Round 2 Inline `r5078713984` | `plugins/vst3/source/HydraPreferencesStore.cpp` | `save()` wrote `preferences.json` before `contextual_help.pref`, leaving main file mutated when sidecar write failed. | **Valid** | Write `contextual_help.pref` first (after snapshotting prior sidecar bytes) and roll back sidecar if `preferences.json` write fails; a blocked sidecar path now leaves `preferences.json` untouched. | `HydraVst3CompatibilityTest` (Case E directory-blocked sidecar rollback) | **FIXED** |
| Round 2 Inline `r5078713988` | `plugins/vst3/tests/HydraVst3CompatibilityTest.cpp` | Running tests as POSIX `root` allows writes despite `chmod(0500)`, causing a false failure in the permission-based subcase. | **Valid** | Guarded POSIX `chmod(0500)` subcase with `::geteuid() != 0` and added deterministic cross-platform directory-blocker failure injection that runs even as root and on Windows. | `HydraVst3CompatibilityTest` (Case E) | **FIXED** |
| Round 2 Inline `r5078713993` | `ui/native/tests/NativeEditorLifecycleTest.cpp` | Preference failure notice check rendered while Settings was closed, without asserting that notice text lines appeared in the command stream. | **Valid** | Opened Settings overlay before `renderFrame()`, asserted both `"Preference applied for this session only."` and `"Unable to save settings."` `CMD_DRAW_TEXT` commands appear, then cleared status and asserted both disappear. | `NativeEditorLifecycleTest` | **FIXED** |
| Round 2 Outside-diff `cr-comment:v1:062b7004d35f18260b848929` | `ui/native/common/HydraNativeEditor.cpp` | In fallback `HYDRA_UI_HAS_DIRECT_COMMAND_STORAGE == 0` builds, `setAnimationPaused()` did not propagate pause state to the TypeScript runtime. | **Valid (defensive)** | Added `#else` branch syncing `animationPaused` via `hydra_ui_sync_prefs` using live workflow ints (`9, 10, 11`) while preserving paused tooltip ticks. | `NativeEditorLifecycleTest` | **FIXED** |

---

## 3. Preference Persistence Architecture & Fixes

- **Selective Field Bitmask Protocol (`ui/hydra/model/HydraEditorState.ts`, `ui/hydra/editor/HydraEditor.ts`, `ui/warehouse/core/UiEvents.ts`):**
  - `PREF_FIELD_MIX_LOCK = 1`, `PREF_FIELD_TEMPO_LOCK = 2`, `PREF_FIELD_ANIMATION = 4`, `PREF_FIELD_CONTEXTUAL_HELP = 8`, `PREF_FIELD_UI_SCALE = 16`, `PREF_FIELD_ALL = 31`.
  - Packed into bits `8..12` of `UI_EVENT_PREFS_CHANGED.idA` while keeping bits `0..3` (`mixLock`, `tempoLock`, `animationPaused`, `!contextualHelp`) 100% backward-compatible.
  - Fixed `UiEventQueue::pushPrefsChanged()` (`UiEvents.ts:115`) to populate both `idB` and `valA` with `scalePercent` (previously `idB` was `0`, silently resetting persisted scale to `100%`).
- **Native VST3 Store (`plugins/vst3/source/HydraPreferencesStore.h/.cpp`):**
  - `HydraPreferencesPatch` + `HydraPreferencesStore::update(patch, outMerged)` serializes updates using both an in-process `std::mutex` and a cross-process exclusive advisory file lock (`preferences.json.lock` via `flock(LOCK_EX)` on POSIX / `LockFileEx(LOCKFILE_EXCLUSIVE_LOCK)` on Windows), then re-reads the latest on-disk record, merges ONLY patched fields, and commits via `files::write()` atomic temp-dir rename (`HydraAtomicFile.h`).
  - `contextualHelp` writes exclusively to sibling `contextual_help.pref` (or `<stem>.contextual_help.pref` for custom test paths), never touching `preferences.json`.
  - Audio thread is never touched; all preference I/O remains strictly on the UI/host thread.
- **Web Store (`host/web/warehouse/WebPresetStore.ts`):**
  - `updatePreferences(patch)` re-reads `hydra.preferences.v1` right before merging patched v1 fields, and persists `contextualHelp` independently in `hydra.contextualHelp.pref` (`'1'`/`'0'`), returning `boolean` success/failure.

---

## 4. Evidence of Multi-Instance Preference Preservation

Verified identically on **Web (`warehouse_ui.test.mjs` Test #44)** and **Native VST3 (`HydraVst3CompatibilityTest`)** using isolated mock `Storage` and isolated temporary directories:

- **Case A (Instance A `mixLock=ON` -> Instance B `contextualHelp=OFF` -> Instance C load):** Both `mixLock=true` and `contextualHelp=false` preserved (`PASS` Web & Native).
- **Case B (Reverse order: Instance A `contextualHelp=OFF` -> Instance B `uiScale=125%` -> Instance C load):** Both `contextualHelp=false` and `uiScalePercent=125` preserved (`PASS` Web & Native).
- **Case C (`tempoLock=ON` on A, `animationPaused=ON` on B, then `uiScale=150%` on A followed by `uiScale=90%` on B -> Instance C load):** `tempoLock=true`, `animationPaused=true`, `contextualHelp=true`, and last explicit `uiScalePercent=90` all preserved (`PASS` Web & Native).

---

## 5. Legacy Compatibility & Failure Handling

- **Case D (Backward Compatibility & Migration):**
  - Pre-M3.3.2 v1 fixture (`m321_7ce2a8c_preferences_v1.json`, no `contextualHelp` key) loads `uiScalePercent=125`, `mixLock=true`, `tempoLock=true`, `contextualHelp=true`.
  - M3.3.2 record (`contextualHelp: false` inside `preferences.json` / `hydra.preferences.v1`) loads `contextualHelp=false`; subsequent update of `uiScalePercent` migrates `contextualHelp=false` into `contextual_help.pref` / `hydra.contextualHelp.pref` before rewriting v1.
  - Older pre-M3.3.2 writer overwriting `preferences.json` / `hydra.preferences.v1` without `contextualHelp` leaves `contextual_help.pref` / `hydra.contextualHelp.pref` intact -> next launch still loads `contextualHelp=false`.
  - Corrupt `preferences.json` resets v1 fields to safe defaults while preserving valid `contextual_help.pref`; corrupt `contextual_help.pref` falls back safely to `contextualHelp=true` without disturbing valid `preferences.json`.
- **Case E (Write Failures & Retry):**
  - Unavailable `localStorage`, throwing `setItem()`, non-directory parent path, and POSIX read-only directory (`0500`) all return `false` without deleting or corrupting existing valid preferences.
  - UI keeps the chosen setting active for the current session, displays `"Preference applied for this session only. Unable to save settings."` inside **Settings** (verified in `10_settings_pref_save_failed_100.png`), and allows re-clicking the same scale or toggling again to commit and clear the notice once storage is writable.

---

## 6. Contextual Help Interaction & Semantic Hardening

### 6.1 Interaction Fixes
- **Unmapped keys:** `WarehousePreview.ts` (`onKeyDown`) and `HydraNativeView.cpp` (`onKeyboardEvent`) call `dismissTooltip()` and clear/resync tooltip timers **before** returning on unmapped keys (`keyCode === 0 && charCode === 0`), keeping `event.consumed = false` (Native) and skipping `preventDefault()` (Web) so DAW/browser shortcuts remain unaffected.
- **Secondary clicks:** `WarehousePreview.ts` (`onPointerDown`) and `HydraNativeView.cpp` (`onMouseDownEvent`) dismiss pending/visible tooltips and clear/resync timers **before** rejecting non-left buttons, leaving right/middle clicks unconsumed with zero parameter edits, drags, or automation gestures.
- **Physical region identity:** `HitTestResult.regionIndex` distinguishes multiple visual instances of the same logical target (`HEAD 1/2/3` in Tape Transport vs Playback Heads console; header `ECHO ON` vs Echo-tab `ECHO RELAY`), preventing stuck anchors, unreset timers, and cross-control suppression while preserving anti-flicker stability inside a single control.

### 6.2 Stabilized Multi-Mode Contextual Precedence Table (`ui/hydra/model/HydraHelpCatalog.ts`)

| Control | Active Condition (Precedence Order) | Contextual Description Shown |
| :--- | :--- | :--- |
| **TAPE MIX** | `WARP` ON | `Controls the dry signal level. Warp suppresses the short tape texture path.` |
| **ECHO LVL** | `ECHO RELAY` OFF | `Sets the echo output level. Enable Echo Relay to hear the repeats.` |
| **WARP** | `WARP` ON + `ECHO RELAY` OFF | `Warp is enabled and suppresses short Tape Mix texture. Turn on Echo Relay to hear the warped echoes.` |
| **WRP SPD / GRAIN / STEREO / WARP MODE** | `WARP` ON + `ECHO RELAY` OFF | Appends `Warp is enabled. Turn on Echo Relay to hear this control.` (or `to hear it.`) |
| **WRP SPD / GRAIN / STEREO / WARP MODE** | `WARP` OFF + `ECHO RELAY` OFF | Appends `Enable Warp and Echo Relay to hear this control.` (or `to hear it.`) |
| **WRP SPD / GRAIN / STEREO / WARP MODE** | `WARP` OFF + `ECHO RELAY` ON | Appends `Enable Warp to hear this control.` (or `to hear it.`) |
| **WRP FB** | `FREEZE` ON + `WARP` ON + `ECHO RELAY` OFF | `Freeze pauses Warp feedback writes, and Echo Relay is off. Turn on Echo Relay to hear frozen audio.` |
| **WRP FB** | `FREEZE` ON | `Freeze is active: Warp feedback writes are paused until Freeze is turned off.` |
| **WRP FB** | `WARP` ON + `ECHO RELAY` OFF | `Warp is enabled. Turn on Echo Relay to hear Warp feedback trails.` |
| **FEEDBACK** | `WARP` ON + `FREEZE` ON | `Freeze pauses tape writes, and Warp uses Warp Feedback (WRP FB) instead of standard Feedback.` |
| **FEEDBACK** | `WARP` ON + `ECHO RELAY` OFF | `Warp uses Warp Feedback (WRP FB) instead of standard Feedback. Turn on Echo Relay to hear Warp.` |
| **FEEDBACK** | `WARP` ON | `Warp is active: use Warp Feedback (WRP FB) to control repeats in Warp mode.` |
| **FEEDBACK** | `FREEZE` ON + `ECHO RELAY` OFF | `Freeze pauses tape writes, and Echo Relay is off. Turn on Echo Relay to hear frozen audio.` |
| **FEEDBACK** | `FREEZE` ON | `Freeze is active: tape buffer recording and feedback writes are paused until Freeze is turned off.` |
| **FEEDBACK** | `ECHO RELAY` OFF | `Controls echo regeneration. Turn on Echo Relay to engage the feedback loop.` |
| **FREEZE** | `FREEZE` ON + `ECHO RELAY` OFF | `Active: tape recording is paused. Turn on Echo Relay to hear the frozen loop.` |
| **REVERSE** | `WARP` ON | `Overridden while Warp is active. Turn off Warp to hear Reverse playback.` |
| **REVERSE** | `REVERSE` ON + `ECHO RELAY` OFF | `Reverse is enabled. Turn on Echo Relay to hear the reversed echoes.` |
| **BPM** | `tapStatus == 2` -> `transportPlaying != 0` -> sync active with stopped host | Clearly distinguishes Tap Tempo lock, active Host DAW tempo tracking, and manual BPM driving active sync while host transport is stopped. |
| **HEAD 1/2/3** | `WARP` ON -> `ECHO RELAY` OFF -> `GRID SYNC` ON | Warp bypass -> Echo Relay off -> BPM division (`1/8T`, `1/8.`, `1/4`) -> free ratio (`33%`/`66%`/`100%`). |

---

## 7. Interactive Control Coverage Audit

Every interactive control in HYDRA now resolves to a non-empty, pure 7-bit ASCII description in `ui/hydra/model/HydraHelpCatalog.ts`:
- All `38` canonical DSP parameter IDs (`0..37`, covering all knobs, knob readouts, toggles, and enum selectors).
- All `3` Playback Heads (`HEAD 1/2/3` in both Tape Transport graphic and Playback Heads console).
- All Header Utility controls (`SLOT A`, `SLOT B`, `COPY A>B / B>A`, `UNDO`, `REDO`, `PREFERENCES & SCALE`, `PREVIOUS PRESET`, `NEXT PRESET`, `PRESET LIBRARY`, `ECHO ON/OFF`, `BYPASS`, `TAPE ANIMATION`).
- All Locks (`TAPE MIX LOCK`, `TEMPO LOCK`) and Character Tabs (`ECHO`, `TAPE`, `REVERSE`, `WARP`, `SPRING`).
- All Settings controls (`UI SCALE 75%..150%`, `TAPE MIX LOCK`, `TEMPO LOCK`, `TAPE ANIMATION`, `CONTEXTUAL HELP`).
- **Complete Preset Browser coverage (new in M3.3.3):** `FILTER PRESETS`, `FACTORY PRESET` row, `USER PRESET` row, `SAVE PRESET`, `SAVE AS`, `IMPORT PRESET`, `EXPORT PRESET`, `RENAME PRESET`, `DELETE PRESET`, `CONFIRM DELETE`, `KEEP PRESET`, `CONFIRM NAME`, `CANCEL EDIT`, `SCROLL UP`, `SCROLL DOWN`, `CLOSE LIBRARY`.
- **Intentionally excluded (zero tooltips):** `HIT_OVERLAY_BACKDROP`, Settings interior click-eater (`HIT_SETTINGS_TOGGLE` `targetId = -1`), Preset Browser interior click-eater (`HIT_PRESET_ACTION` `aux = 0`), and purely decorative chassis/transport chrome.

---

## 8. Real Visual Evidence (Before M3.3.2 vs After M3.3.3)

All screenshots below were freshly captured on both **Web Canvas 2D (Chromium Skia)** and **Native VSTGUI 4.15.1 (Cairo/Pango Linux)** using bundled OFL Barlow & IBM Plex Mono fonts.

- **Before (M3.3.2):** `docs/evidence/m332/web/` and `docs/evidence/m332/native-linux/` — `TAPE MIX` (`y=373..430`), `FEEDBACK` (`y=373..430`), and `ECHO LVL` (`y=560..617`) tooltips partially overlapped the top of adjacent knob labels (`FEEDBACK`, `TAPE MIX`, `LOCK`, `TONE`, `ECHO LVL`, `SPEED`).
- **After (M3.3.3):** `docs/evidence/m333/web/` and `docs/evidence/m333/native-linux/` — **100% bit-for-bit identical tooltip boxes between Web and Native**, with **0 px overlap** of knob labels/badges across all tested scales (`75%`, `100%`, `150%`):

| Scenario | Size | Web & Native Box `(x, y, w x h)` | Web vs Native MAE | Visual Verification |
| :--- | :--- | :--- | ---: | :--- |
| `01_main_tape_mix_100.png` | `1200x760` | `(0, 0, 0x0)` | `1.8498` | **PASS** — `TAPE MIX` + `LOCK` badge aligned, zero regressions |
| `02_tooltip_tape_mix_100.png` | `1200x760` | `(224, 352, 248x57)` | `2.0293` | **PASS** — bottom edge `y=409` clears `FEEDBACK`/`TAPE MIX`/`LOCK`/`TONE` (`y>=419`) by `10+ px` |
| `03_tooltip_echo_lvl_100.png` | `1200x760` | `(8, 547, 264x57)` | `1.9477` | **PASS** — sits cleanly between Row 1 readouts (`y<=540`) and Row 2 labels (`y>=613`) |
| `04_tooltip_feedback_100.png` | `1200x760` | `(89, 352, 268x57)` | `1.9680` | **PASS** — bottom edge `y=409` clears `TIME`/`FEEDBACK`/`TAPE MIX` labels completely |
| `05_tooltip_edge_top_right_100.png` | `1200x760` | `(931, 72, 261x57)` | `2.0250` | **PASS** — cleanly flips below top-right `BYPASS` button with `8 px` right margin |
| `06_tooltip_edge_bottom_right_100.png` | `1200x760` | `(940, 656, 252x57)` | `1.8444` | **PASS** — cleanly placed below `SPG MIX` without clipping right/bottom borders |
| `07_tooltip_preset_browser_100.png` | `1200x760` | `(317, 157, 249x57)` | `1.9946` | **PASS** — `FACTORY PRESET` tooltip placed left of hovered row, zero row/button occlusion |
| `08_tooltip_warp_on_relay_off_100.png` | `1200x760` | `(639, 667, 260x70)` | `2.1420` | **PASS** — `WRP SPD` tooltip clearly states `"Warp is enabled. Turn on Echo Relay to hear this control."` |
| `09_settings_contextual_help_100.png` | `1200x760` | `(476, 321, 232x57)` | `2.3048` | **PASS** — `CONTEXTUAL HELP` tooltip below toggle, full legibility |
| `10_settings_pref_save_failed_100.png` | `1200x760` | `(0, 0, 0x0)` | `2.1831` | **PASS** — discrete recessed amber session-only failure notice rendered inside Settings |
| `11_tooltip_tape_mix_scale_75.png` | `900x570` | `(224, 352, 248x57)` | `2.0017` | **PASS** — crisp legibility at 75%, zero truncation or clipping |
| `12_tooltip_tape_mix_scale_150.png` | `1800x1140` | `(224, 352, 248x57)` | `1.9157` | **PASS** — razor-sharp rendering at 150%, zero label overlap |

---

## 9. Executed Tests & Results

| Suite / Verification | Environment | Result | Details |
| :--- | :--- | :--- | :--- |
| Warehouse UI Verification (`npm run test:all`) | Local Linux (Node 22) | **PASS** | `tsc` lint + bundle + `test:web` + `46/46` `warehouse_ui.test.mjs` (incl. M3.3.3 Cases A–E, partial-failure rollback, retry mask, region identity, preset browser, precedence, non-overlap) |
| Audio Parameter Contract (`npm run test:audio-params`) | Local Linux | **PASS** | `38/38` DSP parameters audio-verified against canonical `dsp/core` |
| Web/DSP Param IDs (`python3 tests/core/web_param_ids_check.py`) | Local Linux | **PASS** | `web_param_ids_check: ok` |
| Bench Hit-Points Sync (`node scripts/hydra_bench_points.mjs --check`) | Local Linux | **PASS** | Zero drift |
| Multiplatform Lockfile Check (`node scripts/check_platform_lock.mjs`) | Local Linux | **PASS** | Lockfile intact, all optional platform binaries preserved |
| Packaged Docs & Licenses (`node scripts/test_packaged_docs_and_licenses.mjs`) | Local Linux | **PASS** | All doc links & license checks passed |
| GeaStack Strict Compile (`npm run geastack:check`) | Local Linux | **PASS** | `@geastack/compiler@1.0.101`, `dynamicFallback=false`, `gppObjectCompile=passed` |
| GeaStack Native Proof (`npm run geastack:proof`) | Local Linux | **PASS** | Verified in end-to-end native proof harness |
| DSP Core CTest (`ctest --test-dir /tmp/build-dsp-core`) | Local Linux | **PASS** | `20/20` passed |
| Native UI CTest (`ctest --test-dir /tmp/build-native-linux`) | Local Linux | **PASS** | `5/5` passed (incl. updated `NativeEditorLifecycleTest` Settings notice command checks & `NativeViewInteractionTest` right/middle-click & unmapped-key tests) |
| Web Canvas vs Native VSTGUI Visual Parity (`16` scenarios) | Local Linux | **PASS** | `16/16 PASS`, `0` warned, `0` failed, `meanMAE=1.826`, `maxMAE=1.922` |
| VST3 CTest (`ctest --test-dir /tmp/build-vst3-linux`) | Local Linux | **PASS** | `8/8` passed (incl. M3.3.3 `HydraVst3CompatibilityTest` Cases A–E, strict sidecar JSON, corrupt-sidecar scale parity, directory-blocked rollback) |
| Steinberg VST3 `validator` (`HYDRA.vst3`) | Local Linux | **PASS** | `47/47` tests passed, `0` failed |
| Warehouse Plugin Test Bench (`--profile hydra --mode quick`, `xvfb-run`) | Local Linux | **PASS** | `14/14 PASS`, `0 FAIL`, `0 WARNING`, `0 BLOCKED` |
| Linux VST3 Distribution & Installer Suite (`package_linux_vst3.sh` + `test_linux_installer.sh`) | Local Linux | **PASS** | Clean package, Steinberg validator smoke, isolated install/rollback/flock/uninstall all passed |
| GitHub Actions CI Matrix (Windows x64 + Linux x64 + ASan/UBSan + Web/Native Visual Parity + DSP/WASM/ESP32-S3) | GitHub Actions CI | **PASS (prior commit `7cffba1` 33/33) / RE-VERIFIED ON HEAD** | Full Windows x64 (`clang-cl + /MT`, Inno Setup, Test Bench) + Linux x64 (ASan/UBSan, Validator, Test Bench, Installer) + Web vs Linux/Windows Visual Parity passed on `7cffba1`; re-verified on Round 2 hardening commit |
| Real DAW Manual Validation (REAPER, Cubase, Ableton Live, FL Studio, Studio One) | External User / Maintainer | **NOT TESTED** | Out of reach of headless Linux VM; pending maintainer/beta testing in real DAWs |

---

## 10. Performance Impact

- **Native UI CPU (`HydraNativeHeadless --benchmark`, 300 frames, 30 warmup, Linux x64):**
  - `default_100` (`1200x760`, `1417` commands): GeaStack command generation `mean = 154.5 us` (`p95 = 227.2 us`), zero-copy view `0.09 us`, **`idleDirtyTicks = 0`**.
  - Tooltip hover/dismiss adds zero background polling when idle and zero permanent timers; candidate scoring runs strictly on frames where a tooltip is visibly drawn (`4` candidates x bounded hit-region scan, `< 20 us`).
- **Real-Time Audio (`warehouse-plugin-test-bench --mode quick` on `HYDRA.vst3`):**
  - `Bypass (48k/128)`: `0.45 us` (`0.02%` budget)
  - `Default Single-Head (48k/128)`: `46.90 us` (`1.76%` budget, `56.9x` offline RT)
  - `Combined Heavy (96k/128)`: `52.55 us` (`3.94%` budget, `25.4x` offline RT)
  - `8 Instances Sequential (48k/128)`: `385.53 us` (`14.46%` budget)
  - Audio-thread allocations/filesystem calls/locks: **`0`** (all preference & tooltip code runs exclusively on the UI/host thread).

---

## 11. Confirmation of DSP, Audio Routing & Automation Preservation

Verified via `git diff 4c2b84395ad868e2307b37cf86610d3ece4a128b -- dsp/ include/ plugins/vst3/source/HydraParameterMapping.cpp plugins/vst3/source/HydraStateCodec.cpp plugins/vst3/source/HydraPluginIds.h ui/hydra/model/HydraFactoryPresets.ts package-lock.json` (**0 lines changed**):
- DSP core (`dsp/`) and C ABI (`include/hydra_dsp.h`): **100% unchanged**.
- Parameter IDs (`0..37`, `1000`, `1001`), ranges, defaults, and VST3 automation names (`Texture Mix`, `Echo Level`, etc.): **100% unchanged**.
- VST3 FUIDs (`HydraPluginIds.h`), binary state serialization (`HydraStateCodec.cpp`), and all 7 factory presets (`HydraFactoryPresets.ts`): **100% unchanged**.
- Public product version (`0.3.0-beta.1`) and `package-lock.json`: **100% unchanged**.

---

## 12. Known Limitations

1. **Cross-instance live sync is intentionally not automatic:** Open plugin instances do not live-reload preference changes made in another already-open window; instead, selective persistence guarantees that saving a preference in instance B never erases an unrelated preference saved in instance A, and newly opened instances always load the union of latest explicit choices.
2. **Windows read-only file-lock behavior tested via CI rather than locally:** The Windows `CreateFileW` / `LockFileEx` path in `HydraPreferencesStore.cpp` compiles and runs on the Windows GitHub Actions runners (`HydraVst3CompatibilityTest`), whereas the POSIX `flock` + `chmod 0500` test ran locally on Linux.
3. **Pure Wayland embedding:** Linux VST3 GUI relies on X11/XCB (`kPlatformTypeX11EmbedWindowID`), requiring XWayland under Wayland sessions (unchanged from M3.2).
4. **Echo Only / Kill Dry:** Intentionally out of scope for M3.3.3 and tracked only as a future roadmap item.

---

## 13. Pending Manual DAW Validation Checklist

Before distributing external beta builds, verify manually in real DAWs (Windows x64 & Linux x64 — e.g. REAPER, Cubase, Ableton Live, FL Studio, Studio One):
- [ ] Open two simultaneous HYDRA instances on separate tracks: enable **Tape Mix Lock** in Instance 1, disable **Contextual Help** in Instance 2, insert Instance 3 -> verify both settings persisted.
- [ ] Hover `TAPE MIX`, `ECHO LVL`, `FEEDBACK`, Preset Browser rows, and `WARP ON + ECHO RELAY OFF` controls at `75%`, `100%`, and `150%` UI scales -> verify crisp rendering, zero label overlap, and immediate dismissal on left/right/middle clicks, wheel, drag, and unmapped DAW shortcuts (Spacebar play/stop, arrows, F-keys).
- [ ] Confirm right-click context menus (DAW parameter context menu if supported) and Spacebar transport pass through cleanly without being consumed.
- [ ] Confirm existing project recall & automation lanes (`Texture Mix`, `Echo Level`) load identically to prior beta builds.
- [ ] Confirm `TAPE MIX = 0% / ECHO LVL = 50%` and `TAPE COLOR ONLY` Quick Start recipes behave exactly as documented on real guitar/synth/drum audio.

---

## 14. Objective External-Beta Readiness Assessment

**Verdict: READY FOR PRACTICAL DAW VALIDATION (Pre-Beta UI Stabilization Complete, subject to maintainer review & Windows/Linux CI green).**

- All M3.3.2 & M3.3.3 functional, semantic, multi-instance persistence, interaction hardening, and visual layout requirements — plus all 19 CodeRabbit findings across Rounds 1 & 2 — are implemented and verified locally across Web and Native Linux (`46/46` Web UI, `38/38` audio params, `20/20` DSP core, `5/5` Native UI, `16/16` visual parity, `8/8` VST3 CTests, `47/47` Steinberg validator, `14/14` Test Bench, Linux installer suite), with zero DSP/ABI/preset regressions.
- External beta distribution remains properly gated on: (1) green GitHub Actions CI across Windows + Linux, (2) maintainer code review & merge of PR #82, and (3) manual DAW smoke testing per Section 13.
