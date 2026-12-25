# HYDRA M2.1 — Native Rendering & GeaStack Performance Benchmark

## 1. Benchmark Architecture (`HydraNativeHeadless --benchmark`)

`ui/native/preview/NativeHeadlessRendererMain.cpp` implements a deterministic native CPU benchmark harness (`--benchmark --frames 300 --warmup 30 --out-json <path>`).

For each of **8 representative scenarios**, it executes 30 warm-up frames followed by 300 measured frames and computes `mean`, `median`, `p95`, `p99`, and `max` (in µs and ms) separately for 4 pipeline stages:

1. **`geastackCommandGen`**: `HydraNativeEditor::renderFrame()` executing the GeaStack-compiled C++20 UI layout & draw emitter.
2. **`commandViewAccess`**: Zero-copy `WarehouseRenderCommandReader` view validation (`safeCommandCount`).
3. **`vstguiDrawSubmission`**: Synchronous `COffscreenContext::beginDraw()` -> `WarehouseVstguiRenderer::render()` -> `endDraw()` draw submission (Cairo on Linux, Direct2D/DirectWrite on Windows).
4. **`fullCpuFrame`**: End-to-end CPU frame time (`tick` + command generation + view access + VSTGUI draw submission).

*Note: Like all headless CPU benchmarks, these timings measure synchronous CPU work and explicitly do **not** include OS compositor presentation, GPU flush completion, or display vsync.*

### Benchmarked Scenarios
- `default_100` (1200×760, default tab, running reels)
- `tape_tab_100` (1200×760, TAPE tab)
- `warp_tab_100` (1200×760, WARP tab)
- `all_heads_100` (1200×760, all 3 heads + Ping-Pong)
- `knob_drag_100` (1200×760, continuous TIME knob parameter sweep per frame)
- `scale_150` (1800×1140, all heads active at 1.5×)
- `scale_200` (2400×1520, all heads active at 2.0×)
- `paused_idle_100` (1200×760, animation paused — also verifies `idleDirtyTicks == 0`)

---

## 2. Locally Measured Native C++20 Numbers (Linux Container, `g++ 12.2.0`)

Measured directly in this workspace via `NativeEditorLifecycleTest` against the real `@geastack/compiler@1.0.101` C++20 output (`14,832` lines, `1,398` render commands per frame):

| Build Configuration | Command Count | Zero-Copy View | `renderFrame` + Direct View | Legacy Accessor Copy Only | Speedup (Zero-Copy vs Copy) |
|---|---|---|---|---|---|
| `g++ -std=c++20 -O2 -fno-fast-math` | `1,398` | `true` | **`51.48 µs`** (`0.051 ms`) | `246.10 µs` (`0.246 ms`) | **4.78× faster** (eliminates ~195 µs copy overhead) |
| `g++ -std=c++20 -O1 -g1 -fsanitize=undefined` | `1,398` | `true` | `389.85 µs` (`0.390 ms`) | `1,477.93 µs` (`1.478 ms`) | **3.79× faster** (0 UBSan errors) |

At `51.48 µs` per frame on `-O2`, GeaStack command generation consumes **~0.31% of a 16.67 ms (60 FPS) frame budget**, leaving >99.6% of CPU headroom for VSTGUI vector rasterization and audio DSP.

---

## 3. Sanitizer Build Engineering Note (Clang ASan vs. GCC ASan)

During local M2.1 testing, compiling the single 14,832-line GeaStack-generated translation unit with GCC's `-O1 -fsanitize=address` triggered GCC's well-known superlinear stack-lifetime ASan instrumentation pass (exceeding 15 minutes).

To ensure fast, reliable sanitizer coverage in CI without weakening checks:
- `.github/workflows/native-preview.yml` builds the Linux sanitizer job (`NativeEditorLifecycleTest`, `NativeRendererCommandTest`, `NativeRenderingSmokeTest`, `NativeViewInteractionTest`) using **`clang++ -O1 -g1 -fsanitize=address,undefined -fno-omit-frame-pointer`**, where LLVM ASan compiles large generated C++20 translation units rapidly.

---

## 4. Pending Cross-Platform VSTGUI Draw Measurements (CI Artifact)

Full VSTGUI offscreen draw submission benchmarks (`linux_native_performance.json` on Ubuntu 24.04 Cairo and `windows_native_performance.json` on Windows 2022 Direct2D/DirectWrite) are **IMPLEMENTED / UNVERIFIED locally** and will be generated automatically and uploaded in artifact **`Warehouse-HYDRA-Native-Performance`** upon GitHub Actions execution.
