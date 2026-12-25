# Milestone M3.0 — Automated & Manual Validation Matrix

This document records every automated test suite, build gate, and manual verification step for HYDRA VST3 `0.3.0-alpha`, strictly separating checks **already executed locally** from checks **configured for GitHub Actions CI** and **pending manual DAW verification**.

---

## 1. Locally Executed & Verified Checks (Linux Sandbox — GCC 12.2.0, Node 22.24.0)

> **Environment note:** This development container provides `g++ 12.2.0`, `node 22.24.0`, `npm`, `python3`, and `bash`, and does **not** include `cmake`, `ninja`, `clang-cl`, official Steinberg `vst3sdk`, or Windows OS. Therefore, pure C++20 VST3 domain/DSP/state suites and all existing repo regressions were compiled and executed locally under both `-O2` and UBSan; full `HYDRA.vst3` SDK compilation, `HydraVst3HostLifecycleTest`, Steinberg `validator`, and Windows packaging are verified via `.github/workflows/hydra-vst3.yml`.

| Check | Command / Build Flags | Result | Evidence |
|---|---|---|---|
| VST3 Parameter Contract (`HydraVst3ParamContractTest`) | `g++ -std=c++20 -O2 -Wall -Wextra -Wpedantic` & `-O1 -fsanitize=undefined -fno-sanitize-recover=all` | **PASS** | All 40 catalog entries (`0..37`, `1000`, `1001`), 39 exposed host params, momentary `reset` exclusion, 7 factory presets, C ABI v1.7 `hydra_dsp_get_param_specs()` 1:1 parity, string format/parse round-trip, JSON report export |
| VST3 State Codec (`HydraVst3StateCodecTest`) | `g++ -std=c++20 -O2 -Wall -Wextra -Wpedantic` & `-O1 -fsanitize=undefined -fno-sanitize-recover=all` | **PASS** | `HYD3` envelope round-trip, CRC-32/magic/version/truncation/size rejection, Web v2 & v1 (`head1/head2/head3`) import, unknown-field tolerance, `reset` exclusion, bit-exact DSP audio restore |
| VST3 DSP Equivalence & RT Safety (`HydraVst3DspEquivalenceTest`) | `g++ -std=c++20 -O2 -Wall -Wextra -Wpedantic` & `-O1 -fsanitize=undefined -fno-sanitize-recover=all` | **PASS** | Bit-exact equivalence vs direct canonical `hydra_dsp_create_v1_4` + `hydra_dsp_process` at `44.1 kHz`, `48 kHz`, `96 kHz` across variable block sizes `1..2048` and in-place buffers (**`maxAbsErr = 0`, `rmsErr = 0`**); **`0` heap allocations** under instrumented `operator new` during steady-state, sub-block automation, bypass ramp, transport sync, oversized blocks, and telemetry; impulse delay, ping-pong, silence tails, ResetBuffer param preservation, clickless 10 ms bypass, Reverse/Warp/Spring, multi-instance isolation, and sample-rate switching all PASS |
| GeaStack Codegen + Native Editor Lifecycle (`NativeEditorLifecycleTest`) | `node scripts/generate_hydra_native_ui.mjs` + `g++ -std=c++20 -O2` | **PASS** | `lines=14832 \| exports=42/42 \| directStorage=true`; `58 passed, 0 failed \| cmds=1398 \| zeroCopy=true \| 54.16 us/frame` |
| Canonical DSP 38-Param Audio Validation | `npm run test:audio-params` | **PASS** | `38/38` canonical DSP parameter audio checks PASS (zero DSP regressions) |
| Web Parameter ID Parity | `python3 tests/core/web_param_ids_check.py` | **PASS** | All 38 canonical IDs match across C ABI & Web host |
| Web Unit & Host Suite | `npm run test:web` | **PASS** | `33/33` PASS (`7` WASM-integrated tests skipped cleanly because Emscripten is not installed in container) |
| Warehouse UI Lint & Bundle | `npm run lint` + `npm run build:warehouse-ui` | **PASS** | Zero errors; bundle `161.7 KB` |

---

## 2. CI-Executed Checks (`.github/workflows/hydra-vst3.yml` — Pending GitHub Actions Run)

Every check below is wired with **zero `continue-on-error`** flags in `.github/workflows/hydra-vst3.yml` against pinned Steinberg `vst3sdk v3.8.1_build_84`:

| Job | Target | Checks Executed in CI | Status |
|---|---|---|---|
| `linux-vst3` (`ubuntu-24.04`) | `HYDRA.vst3` (Linux x64) | CMake + Ninja + Clang build (`-fsized-deallocation`, `-ffp-contract=off`), `ctest` (all 4 suites including `HydraVst3HostLifecycleTest`), `readelf`/`ldd` dependency audit, `xvfb-run validator` on `HYDRA.vst3`, `package_linux_vst3.sh` (`tar.gz` + `.sha256`), clean-directory accented/spaces `validator` smoke test | **Pending CI** |
| `windows-vst3` (`windows-2022`) | `HYDRA.vst3` (Windows x64) | `scripts/windows/build_vst3.ps1` (`clang-cl` + Ninja + static `/MT`), `ctest` (all 4 suites including `HydraVst3HostLifecycleTest`), `dumpbin /HEADERS /DEPENDENTS` x64 & static CRT check, official Steinberg `validator.exe` on `HYDRA.vst3`, `scripts/windows/package_windows_vst3.ps1` (`zip` + `.sha256`), clean-directory `HYDRA VST3 Teste Ação` `validator.exe` smoke test | **Pending CI** |

### CI Downloadable Artifacts
1. `Warehouse-HYDRA-VST3-Windows-x64` (`Warehouse-HYDRA-VST3-Windows-x64.zip` + `.sha256` + `HYDRA.vst3` bundle)
2. `Warehouse-HYDRA-VST3-Linux-x64` (`Warehouse-HYDRA-VST3-Linux-x64.tar.gz` + `.sha256`)
3. `Warehouse-HYDRA-VST3-Validation` (JSON parameter contract report, `validator` logs, `dumpbin`/`ldd` dependency reports)

---

## 3. Manual DAW Verification Checklist (Pending User Testing in REAPER)

Follow `docs/warehouse-ui/HYDRA_VST3_TESTE_REAPER_PT_BR.md` after downloading `Warehouse-HYDRA-VST3-Windows-x64.zip` from GitHub Actions:

- [ ] Clean scan & discovery as `VST3: HYDRA (Warehouse Plugins)` in REAPER Windows x64
- [ ] Real-time stereo guitar / synth / drum audio processing across all tabs (Echo, Tape, Reverse, Warp, Spring)
- [ ] Clickless host & GUI Bypass toggle
- [ ] Host BPM sync & Tap Tempo responsiveness
- [ ] Parameter automation recording, playback, and mid-drag window close safety
- [ ] Save & reload `.rpp` project restoring all parameters and active preset state
- [ ] Two+ simultaneous HYDRA instances side-by-side (independent audio + intact bundled fonts after closing one window)
- [ ] GUI resize & HiDPI scaling legibility
- [ ] Optional secondary DAW checks (Cubase, Ableton Live, Bitwig / Linux REAPER)
