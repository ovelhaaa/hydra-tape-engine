# M3.1 — Cross-Platform User Preset Management & Inline Numeric Entry

**Implementation Files:**
- Shared UI: `ui/hydra/components/HydraWorkflowOverlays.ts`, `ui/hydra/model/HydraNumericParser.ts`, `ui/hydra/editor/HydraEditor.ts`
- Native VST3: `plugins/vst3/source/HydraUserPresetStore.{h,cpp}`, `plugins/vst3/source/HydraPreferencesStore.{h,cpp}`, `plugins/vst3/source/HydraStateCodec.{h,cpp}`, `plugins/vst3/source/HydraVst3Editor.cpp`
- Web Host: `host/web/presetSerialization.js`, `host/web/warehouse/WebPresetStore.ts`, `host/web/warehouse/HydraWebBridge.ts`, `host/web/warehouse/WarehousePreview.ts`

---

## 1. Compact Preset Browser Overlay

Clicking the center recessed Preset Display window (`PRESET_BAR`) toggles a compact anodized overlay (`430 x 436` logical px) anchored cleanly below the header inside the `1200 x 760` faceplate:

- **Combined Bank List:** Displays the **7 read-only Factory Presets** (tagged `FACTORY` with musical category) followed by all **User Presets** (tagged `USER`).
- **Live Incremental Search:** Click the search field and type to filter across preset names and categories (case-insensitive, pure ASCII, zero regex).
- **Single-Click Recall:** Clicking any preset row recalls it immediately (respecting Mix Lock and Tempo Lock) and pushes a single Undo entry.
- **Full CRUD Action Bar (Zero Native Dialogs):**
  - **Save:** Overwrites the currently loaded user preset, or opens inline **Save As** if on a read-only factory preset.
  - **Save As:** Opens an inline text entry row (`Enter` commits, `Esc` cancels) to save the current active slot as a new user preset.
  - **Rename:** Available only for User Presets; opens an inline text entry row pre-populated with the preset's current name.
  - **Delete:** Available only for User Presets; requires explicit **inline confirmation (`CONFIRM DELETE` / `CANCEL`)** — never uses `window.confirm` or OS modal popups.
  - **Import / Export:** Triggers native `VSTGUI::CNewFileSelector` (VST3) or hidden `<input type="file">` / Blob download (Web) for Schema v2/v1 JSON files.
- **Modified Badge (`*`):** Displayed whenever the active slot's parameters diverge from its saved baseline snapshot; clears cleanly when returned to baseline or saved.

---

## 2. Preset JSON Format & Web/Native Interoperability

User presets serialize using **HYDRA Sound Preset Schema v2** (`HydraStateCodec::serializeSoundPresetJson` and `host/web/presetSerialization.js`):

```json
{
  "schema": "hydra.tape.preset",
  "version": 2,
  "name": "Warm Vocal Slap",
  "category": "User",
  "params": {
    "delayTime": 145,
    "feedback": 24,
    "dryWet": 38,
    "...": "all 37 persistent canonical DSP params"
  }
}
```

### Strict Compatibility & Security Rules
- **Sound-Only Isolation:** Sound preset JSON **never** writes or preserves `"ab"`, `"vst3"`, or momentary `"reset"` fields.
- **Web v1 & v2 Interop:** Both `HydraUserPresetStore` (C++20) and `WebPresetStore` (TS) import HYDRA Web Schema v2 and legacy Schema v1 JSON files, sanitizing unknown keys, clamping out-of-range values, and rejecting `NaN` / `Infinity` / malformed JSON / oversized files (`> 256 KiB`).
- **Read-Only Factory Protection:** The 7 factory presets (`Init Studio Tape` through `Spring Chamber Tails`) cannot be overwritten, renamed, or deleted.

---

## 3. Platform Storage & Filesystem Hardening (Native VST3)

### Directories
- **Windows:** `%APPDATA%\Warehouse Plugins\HYDRA\Presets\` (presets) and `%APPDATA%\Warehouse Plugins\HYDRA\preferences.json` (preferences).
- **Linux:** `$XDG_DATA_HOME/Warehouse Plugins/HYDRA/Presets` (fallback `~/.local/share/Warehouse Plugins/HYDRA/Presets`) and `$XDG_CONFIG_HOME/Warehouse Plugins/HYDRA/preferences.json` (fallback `~/.config/Warehouse Plugins/HYDRA/preferences.json`).
- **Web:** Separate `localStorage` keys (`hydra.warehouse.userPresets.v1` and `hydra.warehouse.preferences.v1`).

### Hardening Rules (`HydraUserPresetStore.cpp`)
- **Path Traversal Prevention:** Strips `/`, `\`, `..`, null bytes, and control characters from preset names before generating filenames.
- **Windows Reserved Device Name Guard:** Prefixes reserved names (`CON`, `PRN`, `AUX`, `NUL`, `COM1..COM9`, `LPT1..LPT9`) so saving never fails or collides with OS devices.
- **Duplicate Collision Handling:** Saving a preset whose name already exists automatically appends ` (2)`, ` (3)`, etc. unless explicitly overwriting.
- **Atomic Writes:** Writes to a temporary sibling file (`*.tmp`) and atomically renames into place, preventing half-written preset or preference files on crash/power loss.
- **Corrupt File Resilience:** Unreadable or malformed `.json` files in the preset directory are skipped safely during scan without crashing or dropping valid presets.
- **Zero Audio-Thread I/O:** All disk scans, reads, and writes happen strictly on the UI/host thread.

---

## 4. Inline Numeric Parameter Entry (`HydraNumericParser.ts`)

Clicking the value readout beneath any rotary knob (or double-clicking the value pill) opens a compact vector numeric input box anchored directly over that readout:

- **Decimal Formats:** Supports both `.` and `,` decimal separators (`0.75s`, `1,25 s`, `128,5 bpm`).
- **Unit Awareness:**
  - Time (`delayTime`, `warpGrainMs`): `ms`, `s`, `sec` (`s`/`sec` multiplies by `1000` with exact integer-numerator fraction math so `0.75s` -> `750.0` exact).
  - Percentage controls: `%`
  - Tempo: `bpm`
  - Modulation rates (`wowRate`, `flutterRate`): `hz`
  - Warp ratio (`warpSpeed`): `x`
- **Validation & Safety:** Rejects empty text, `NaN`, `Infinity`, multiple decimal points, or unknown trailing text (retaining the previous parameter value). Valid out-of-range numbers clamp cleanly to the canonical parameter descriptor range.
- **Lifecycle:** `Enter` commits (emitting a single Undo step + balanced host automation gesture); `Escape` or focus loss (`onFocusLost()`) cancels cleanly without altering the parameter.
