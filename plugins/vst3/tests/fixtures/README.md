# HYDRA VST3 — Historical Cross-Version Compatibility Fixtures

These fixtures were generated directly from prior git revisions of the HYDRA VST3 codec (`plugins/vst3/source/HydraStateCodec.cpp`, `HydraPreferencesStore.cpp`) to verify true **cross-version backward compatibility** (not merely same-version round-trips).

## Provenance Table

| Fixture | Source Revision | Product Version at Source | Description | SHA-256 |
| :--- | :--- | :--- | :--- | :--- |
| `m301_4ce8d23_state.hyd3` | `4ce8d23` (PR #77 — M3.0.1) | `0.3.0-alpha` | Authentic pre-M3.1 binary `HYD3` v1 state chunk (no `"ab"` slot block; custom non-default Echo/Reverse/Spring/Ping-Pong params, `tempoSource=1`) | `a996b79bfb86622d8e4a54a4c8f850be2743cd51d80069fbe4b73f2f11e99c8c` |
| `m321_7ce2a8c_ab_state.hyd3` | `7ce2a8c` (PR #79 — M3.2.1) | `0.3.0-alpha` | Authentic post-M3.1 binary `HYD3` v1 state chunk with full A/B comparison slots (Slot A factory, Slot B custom user Warp state, `activeSlot=1`, `bypass=true`) | `113232f814a782e8f8ffbc602c5365d451bb5e743eda3d58daa973b64a4619c2` |
| `m321_7ce2a8c_user_preset_v2.json` | `7ce2a8c` (PR #79 — M3.2.1) | `0.3.0-alpha` | Authentic portable JSON v2 user sound preset emitted by `serializeSoundPresetJson()` | `46550e3da2a833724758083bb8545bec98fec0c8dde65bc1c27718fe52186ad3` |
| `m321_7ce2a8c_preferences_v1.json` | `7ce2a8c` (PR #79 — M3.2.1) | `0.3.0-alpha` | Authentic `preferences.json` v1 emitted by `HydraPreferencesStore::save()` (`uiScalePercent=125`, `mixLock=true`, `tempoLock=true`) | `c5ae082e444d74e21a971860f9fee85e96c7c3c5ec426eb5f9c7f0c4afbee158` |
| `legacy_web_v1_preset.json` | Legacy Web schema v1 | Web v1 (`head1/2/3`) | Handcrafted legacy v1 preset validating boolean `head1`/`head2`/`head3` -> `activeHeads` bitmask migration | Verified by `HydraVst3CompatibilityTest` |

## Generation Method

`m301_4ce8d23_state.hyd3` and `m321_7ce2a8c_*` were produced on `2026-12-26` by extracting `include/`, `dsp/core/`, and `plugins/vst3/source/` from `git archive 4ce8d23` and `git archive 7ce2a8c` and compiling directly with `g++ 13.3.0 -std=c++20 -O2`.

Do **not** regenerate these fixtures with newer versions of HYDRA; they must remain frozen historical references so regressions in state or preset deserialization are caught immediately by `HydraVst3CompatibilityTest`.
