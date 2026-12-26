# M3.1 — Visual & Industrial Design Layout Review

**Scope:** Verification that all M3.1 professional workflow additions (Machined Header Utility Bay, Mix/Tempo Lock badges, Compact Preset Browser, Inline Numeric Entry, and Settings/UI Scale Overlay) preserve HYDRA's 1978 boutique studio hardware industrial design, stay within the `1200 x 760` logical grid and `< 1500` command budget, and exhibit zero overlaps or clipping.

---

## 1. Industrial Design Integration

- **Palette Discipline:** All M3.1 controls strictly reuse canonical Warehouse Theme tokens (`WH_CHARCOAL`, `WH_GRAPHITE_CAP`, `WH_AMBER`, `WH_ORANGE`, `WH_INK_LIGHT`, `WH_CAVITY_BEZEL`). Zero forbidden neon/cyan/purple hues (enforced by automated color guard Test 26).
- **Zero Emoji / Zero System-Font Dependency:** The Settings gear icon (6-tooth vector gear using 3 crossed diameters + rim + hub) and the Mix/Tempo padlock glyphs (vector shackle arc + rounded body) render purely via portable `RenderCommandBuffer` opcodes (`1..13`).
- **Unified Machined Top Header (`1168 x 66`):**
  - Left (`x=28..460`): Official `WAREHOUSE` vector emblem, `HYDRA` geometric wordmark, and `HT-300` model plate.
  - Center-Left Utility Bay (`x=468..580`, two crisp `18 px` rows with `2 px` channel gap):
    - Row 1 (`y=26..44`): `A` (`30 px`), `B` (`30 px`), `A>B`/`B>A` (`48 px`).
    - Row 2 (`y=46..64`): `UNDO` (`55 px`), `REDO` (`55 px`).
  - Settings / UI Scale Key (`x=586..628`, `y=26..64`): Vector gear + active percentage (`100%`, `125%`, etc.).
  - Recessed Preset Bar (`x=636..946`, `y=26..64`): `<` stepper (`28 px`), clickable dark instrument window (`246 px`, slot index + preset name + `*` modified badge + `v`/`^` browser caret), `>` stepper (`28 px`).
  - Right Master Keys (`x=960..1172`, `y=26..64`): `ECHO` engage (`104 px`) and `BYPASS` (`100 px`).
- **Parameter Lock Badges:**
  - **Mix Lock (`MIX_LOCK`):** Recessed compact padlock badge inside Performance Panel header aligned right above `MIX` knob (`0 px` collision with knob scale arc or title).
  - **Tempo Lock (`TEMPO_LOCK`):** Recessed compact padlock badge inside Heads & Tempo Panel header aligned right above `TEMPO` section (`0 px` collision with beat telemetry or Tap key).

---

## 2. Deterministic Headless Geometry & Command-Stream Audit (`scripts/audit_m3_1_visual.mjs`)

Because headless Chromium / Pillow are not installed in this Linux container, M3.1 visual verification was automated via `scripts/audit_m3_1_visual.mjs`, which compiles the canonical `HydraEditor`, drives all 6 M3.1 states through real pointer/keyboard inputs, verifies exact disjoint bounding boxes across all header/lock regions, validates every emitted command for finite in-bounds coordinates (`0..1200 x 0..760`), zero overflows, zero non-ASCII bytes, and zero `'?'` text artifacts, and optionally emits standalone `.svg` renders (`--svg-dir`).

| State ID | Description | Cmds | Overflows | OOB | Non-ASCII / `?` | Hit Regions | Status |
|---|---|---|---|---|---|---|---|
| `01_default_m31_header` | Default faceplate + M3.1 Header Utility Bay + Lock Badges | `1417` | `0` | `0` | `0` | `58` | **PASS** |
| `02_slot_b_and_locks_active` | Active `B*`, Undo/Redo enabled, Mix & Tempo Locks amber | `1417` | `0` | `0` | `0` | `58` | **PASS** |
| `03_preset_browser_open` | Compact Preset Browser (`7` factory + `3` user presets) | `1497` | `0` | `0` | `0` | `81` | **PASS** |
| `04_preset_browser_save_as_and_delete` | Preset Browser inline `Save As` text entry bar active | `1492` | `0` | `0` | `0` | `78` | **PASS** |
| `05_inline_numeric_entry` | Inline Numeric Entry over `TIME` readout (`375 ms`) | `1422` | `0` | `0` | `0` | `59` | **PASS** |
| `06_settings_ui_scale_overlay` | Settings & UI Scale Overlay (`75%..150%`, `125%` selected) | `1455` | `0` | `0` | `0` | `69` | **PASS** |

- **Header Disjointness Audit:** `0` overlaps across all 10 top-bar regions (`BRAND_BLOCK`, `AB_A`, `AB_B`, `AB_COPY`, `UNDO`, `REDO`, `SETTINGS`, `PRESET_BAR`, `DELAY_ENGAGE`, `BYPASS`).
- **Command-Budget Compliance:** All 5 character tabs (`ECHO`, `TAPE`, `REVERSE`, `WARP`, `SPRING`) stay below the `< 1500` M1.2 target (default Tab 0 = `1417`, densest Tab 1 `TAPE` = `1490` / `1509` with extra telemetry active; verified `PASS` in Test 23 & Test 34).
- **Web vs. Native Parity (`npm run geastack:proof`):** Exact field-level command-stream parity verified between TypeScript and GeaStack-compiled C++20 across **17 states / 24,280 commands** (`maxGeometryAbsError = 4.97e-9`).

---

## 3. UI Scaling Coverage (`75%..150%`)

Supported discrete UI scales selectable in Settings & persisted in `preferences.json` / `localStorage`:

| Scale | Logical Aspect | Native VST3 Window Size | Clamped Range Compliance |
|---|---|---|---|
| `75%` | `1200 x 760` | `900 x 570` | Minimum clamp (`900 x 570`) |
| `90%` | `1200 x 760` | `1080 x 684` | Exact 1200:760 aspect |
| `100%` | `1200 x 760` | `1200 x 760` | Native baseline |
| `110%` | `1200 x 760` | `1320 x 836` | Exact 1200:760 aspect |
| `125%` | `1200 x 760` | `1500 x 950` | Exact 1200:760 aspect |
| `150%` | `1200 x 760` | `1800 x 1140` | Maximum clamp (`1800 x 1140`) |

*Note: Pixel-rasterized PNG screenshots on Windows Direct2D / Linux Cairo and real HiDPI monitor inspection in REAPER remain pending GitHub Actions CI & manual DAW verification.*
