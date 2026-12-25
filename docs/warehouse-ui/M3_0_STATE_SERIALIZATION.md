# Milestone M3.0 — VST3 State & Preset Serialization

**Implementation:** `plugins/vst3/source/HydraStateCodec.{h,cpp}`  
**Compatibility Reference:** `host/web/presetSerialization.js` (Web Preset Schema v2 + v1 migration)

---

## 1. Binary Envelope Format (`HYD3`)

`HydraProcessor::getState()` and `HydraProcessor::setState()` store plugin chunks inside a versioned, checksum-verified 16-byte little-endian binary header followed by a canonical UTF-8 JSON payload:

```
Offset  Size  Field        Description
------  ----  -----------  ------------------------------------------------------
0       4     magic        ASCII "HYD3" (0x48, 0x59, 0x44, 0x33)
4       4     version      uint32_t LE = 1 (kStateEnvelopeVersion)
8       4     payloadLen   uint32_t LE byte length of UTF-8 JSON payload
12      4     crc32        uint32_t LE IEEE 802.3 CRC-32 over the JSON payload
16      N     payload      UTF-8 JSON document (HYDRA Preset Schema v2)
```

### Defensive Limits & Integrity Checks
- **Max payload size:** `1 MiB` (`1,048,576` bytes) to reject malformed or hostile host chunks safely without excessive allocation.
- **Exact length check:** Rejects truncated headers (`< 16` bytes), truncated payloads (`bytes.size() < 16 + payloadLen`), or unsupported future envelope versions (`version != 1`).
- **CRC-32 verification:** Recomputes IEEE CRC-32 over the payload before parsing; single-bit corruption is detected and rejected cleanly.
- **Fallback on corruption:** `HydraProcessor::setState()` returns `kResultFalse` on corrupted chunks without overwriting valid state with NaNs or partial fields; standalone `HydraStateCodec::deserializeStateBinary()` leaves state sanitized to defaults and reports an error message.

---

## 2. Canonical UTF-8 JSON Payload (Web v2 Compatibility)

The payload inside `HYD3` follows the exact same `schemaVersion: 2` structure used by `host/web/presetSerialization.js`, enabling direct preset exchange between the HYDRA Web App and the native VST3 plugin:

```json
{
  "schemaVersion": 2,
  "product": "HYDRA",
  "manufacturer": "Warehouse Plugins",
  "pluginVersion": "0.3.0-alpha",
  "presetName": "Dub Tri-Head Echo",
  "presetIndex": 1,
  "presetModified": false,
  "host": {
    "bypass": false,
    "tempoSource": 0
  },
  "params": {
    "flutterDepth": 18,
    "wowDepth": 14,
    "...": "...",
    "reverseDivision": 0
  }
}
```

### Compatibility & Migration Rules
1. **Direct Web v2 JSON import:** `deserializeStateJson()` accepts raw Web v2 JSON directly (including presets exported from `?view=warehouse` that omit `host` or `presetIndex`).
2. **Legacy Web v1 JSON migration:** If `schemaVersion` is `1` (or omitted) and legacy boolean keys `head1`, `head2`, `head3` are present without `activeHeads`, the codec reconstructs `activeHeads = (head1 ? 1 : 0) | (head2 ? 2 : 0) | (head3 ? 4 : 0)` (clamped to `1..7`).
3. **Unknown-field tolerance:** Unrecognized top-level or `params` keys (for example future M4+ metadata) are skipped safely without failing deserialization.
4. **Range & NaN clamping:** Every restored parameter passes through `sanitizePlainValue()`, ensuring finite values inside canonical C ABI bounds.

---

## 3. Explicitly Excluded From Persisted State

The following transient runtime states are **never** written to or restored from VST3 state chunks:
- **`reset` (ID 29):** Momentary destructive buffer-clear command. Even if a hand-edited JSON file includes `"reset": 1`, the codec ignores it.
- **Audio delay line / spring / feedback buffers:** Tape audio history is runtime state, not project preset data.
- **Active GUI drag gestures, hover state, or window pointers:** Strictly transient view state.
- **Host transport playback position:** Derived live from DAW `ProcessContext` on every block.

---

## 4. Verification Coverage (`HydraVst3StateCodecTest.cpp`)

Automated unit tests verify:
- Binary `HYD3` round-trip of all 37 persisted canonical DSP parameters + `bypass` + `tempoSource` + preset metadata.
- Rejection of bad magic, unsupported version, truncated header/payload, oversized payload length, and 1-bit CRC-32 corruption.
- Non-serialization and non-restoration of `reset` (ID 29).
- Web v2 JSON import, Web v1 `head1/head2/head3` bitmask migration, and tolerance of unknown future fields.
- Out-of-range and `NaN` value sanitization.
- Bit-exact DSP audio identity before save vs. after reload on a fresh `HydraDspAdapter` instance.
