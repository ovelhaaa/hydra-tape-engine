# Warehouse Plugin Test Bench

Reusable, standalone C++20 native **Steinberg VST3 SDK (`v3.8.1_build_84`)** plugin validation host for **Warehouse Plugins**.

## Architecture

- **`src/` (100% Product-Agnostic):** Dynamic `.vst3` binary loader (`VST3::Hosting::Module`), realistic `IHostApplication` + `IComponentHandler`/`IComponentHandler2` + `ConnectionProxy` lifecycle, real OS GUI editor hosting (Win32 `HWND` on Windows x64, X11 + `Steinberg::Linux::IRunLoop` on Linux x64 / `Xvfb`), client-area PNG capture, unnormalized float32 stereo WAV export, performance percentiles & OS RSS monitoring, and JSON/Markdown/self-contained offline HTML report generation.
- **`profiles/<product>/` (Product-Specific Expectations):** Class IDs (FUIDs), expected parameters, forbidden IDs, factory preset audio scenarios, logical UI coordinates, Warehouse palette checks, and deterministic screenshot scenarios. Currently includes `profiles/hydra/` for **HYDRA Magnetic Tape Echo**.

## Building

```bash
cmake -S tools/warehouse-plugin-test-bench -B build-test-bench -G Ninja \
  -DCMAKE_BUILD_TYPE=Release \
  -DWAREHOUSE_VST3_SDK_DIR=/path/to/vst3sdk
cmake --build build-test-bench
```

Optional sanitizers on Linux:
```bash
-DWAREHOUSE_TEST_BENCH_SANITIZER=ASAN_UBSAN   # or TSAN
```

## Running Against a Compiled VST3 Bundle

```bash
# Linux (with Xvfb for real X11 VSTGUI rendering & screenshots)
xvfb-run -a -s "-screen 0 1920x1200x24" \
  ./build-test-bench/warehouse-plugin-test-bench \
  --plugin /path/to/HYDRA.vst3 \
  --profile hydra \
  --mode quick \
  --out ./test-bench-output

# Windows
.\build-test-bench\warehouse-plugin-test-bench.exe ^
  --plugin C:\path\to\HYDRA.vst3 ^
  --profile hydra ^
  --mode extended ^
  --out C:\temp\hydra-bench-out
```

### Run Profiles
- `quick`: Profile A — Fast PR/push CI validation (representative screenshots, core matrix, 10 editor cycles).
- `extended`: Profile B — Full validation (all 19 screenshots, 16 block sizes, 44.1–192 kHz, 100 editor cycles, up to 32 instances).
- `soak`: Profile C — Manual long-duration soak (500 editor cycles, 250 state recall cycles, extended iterations).

### Outputs
- `report.json` — Machine-readable summary, test cases, metrics, screenshots, benchmarks, RSS samples, WAV records.
- `report.md` — GitHub-friendly Markdown report.
- `report.html` — Self-contained offline Warehouse-styled visual report with inline SVG charts, inline waveform previews, and screenshot gallery.
- `screenshots/*.png` — Real client-area captures of the hosted VST3 editor.
- `audio/*.wav` — Unnormalized 32-bit IEEE float stereo WAV captures.
