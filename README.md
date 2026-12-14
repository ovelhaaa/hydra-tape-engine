# HYDRA / Tape Engine

**Three heads. Unstable tape. Endless ways to bend time.**

Hydra is a stereo, tape-inspired delay and experimental time-manipulation engine for embedded audio and the web. It combines the musical vocabulary of classic multi-head tape echoes with reverse playback, pitch-shifting feedback and controlled magnetic and mechanical imperfections.

Built around a shared C++17 DSP core, Hydra runs on the ESP32-S3, on native desktop hosts and in the browser through WebAssembly. The aim is to develop a playable musical instrument, not merely a digital replica of a vintage tape machine.

[![Core validation](https://github.com/ovelhaaa/hydra-tape-engine/actions/workflows/core-equivalence.yml/badge.svg)](https://github.com/ovelhaaa/hydra-tape-engine/actions/workflows/core-equivalence.yml)
[![Web demo](https://github.com/ovelhaaa/hydra-tape-engine/actions/workflows/web-pages.yml/badge.svg)](https://github.com/ovelhaaa/hydra-tape-engine/actions/workflows/web-pages.yml)
![C++17](https://img.shields.io/badge/C%2B%2B-17-555555)
![ESP32--S3](https://img.shields.io/badge/target-ESP32--S3-e87524)
![WebAssembly](https://img.shields.io/badge/audio-WebAssembly-654ff0)

**[Try Hydra in your browser](https://ovelhaaa.github.io/hydra-tape-engine/)** ·
[Hardware guide](docs/hardware_esp32.md) ·
[DSP architecture](docs/DSP_ARCHITECTURE_AUDIT.md) ·
[Product vision](docs/HYDRA_2_PRODUCT_VISION.md)

> **Development status:** active DSP research and embedded prototype. The shared engine, web host and ESP32-S3 firmware are implemented; physical qualification is tracked separately for each DSP revision. This is not a finished commercial pedal.

---

## Three ways to play with time

| Mode | Musical character |
| --- | --- |
| **Classic / Multi-Head** | Three selectable virtual playback heads create slapback, rhythmic echoes, dotted patterns and dense, overlapping repeats. Feedback progressively changes the character of the sound. |
| **Reverse / Reverse V2** | Windowed reverse playback, with free-running or tempo-synchronized timing, turns notes and chords into swelling, backward textures. |
| **Accidental Warp** | A deliberately unconventional dual-tap time and pitch manipulation engine. Pitch-up cascades, shifting rhythms and feedback artifacts are part of its identity, rather than imperfections to be eliminated. |

Hydra can move from restrained, warm echoes to unstable loops and evolving ambient textures. It is designed for guitar, synthesizers and other audio sources.

### The tape is part of the instrument

- **Magnetic coloration:** nonlinear saturation, magnetic-bias processing, tape age and speed, head bump, azimuth and frequency-dependent coloration.
- **Mechanical instability:** independently adjustable wow and flutter, hiss and dropouts.
- **Stereo feedback:** multi-head routing, ping-pong echoes, freeze and controlled feedback behavior.
- **Musical timing:** a shared transport clock, tap tempo, rhythmic subdivisions and external MIDI clock support in the core and web host.
- **Experimental voicings:** alternative Classic feedback and saturation paths, developed through controlled comparisons and listening tests rather than by replacing the reference sound indiscriminately.

The model is tape-inspired, not a claim of exact physical reproduction of a specific machine.

## Try it without hardware

Open the [WebAssembly demo](https://ovelhaaa.github.io/hydra-tape-engine/) in a modern browser. Start the audio context, load a local audio file or select an available source, connect the DSP chain and explore the controls.

The web control center includes transport and tap tempo controls, preset JSON import/export, offline rendering and runtime diagnostics. Audio processing uses the actual C++ TapeCore compiled to WASM, hosted by an AudioWorklet — not a separately written JavaScript approximation.

The demo is also buildable locally (see below). Browser audio and MIDI availability depend on the browser and its permissions.

## Engineering

### One DSP core, three targets

```mermaid
flowchart TB
    CORE["TapeCore · C++17"]
    API["Versioned C API · hydra_dsp.h"]
    CORE --- API
    API --> EMB["ESP32-S3 adapter"]
    API --> NAT["Native host / render tools"]
    API --> WASM["WebAssembly / AudioWorklet"]
    EMB --> I2S["I2S audio · PSRAM"]
    NAT --> TEST["Regression / A-B renders"]
    WASM --> UI["Browser control center"]
```

| Target | Implementation |
| --- | --- |
| **Embedded** | ESP32-S3 N16R8, dual-core at 240 MHz, I2S audio, 8 MB PSRAM, PlatformIO / Arduino |
| **Native** | C++17 core, CMake, command-line rendering and automated tests |
| **Web** | Emscripten, WebAssembly and Web Audio / AudioWorklet |

The embedded firmware runs at **44.1 kHz with 128-frame audio blocks**; native/WASM equivalence tests use 48 kHz, and the browser follows its AudioContext sample rate. The ESP32 audio task runs on core 1, while control and UI tasks are separated from it.

The DSP has no dependency on the web UI or embedded application. Delay storage, parameter handling and audio processing are shared; platform-specific I/O belongs to the host. The firmware also retains separate Fripp, Bubbles and Freeverb engines outside the shared TapeCore.

### Signal-flow concept

```mermaid
flowchart LR
    IN["Stereo input"] --> REC["Input / record coloration"]
    REC --> BUF[("Circular tape history")]
    BUF --> HEAD["Multi-head / Reverse / Warp"]
    HEAD --> PLAY["Playback coloration"]
    PLAY --> MIX["Dry / wet mix"]
    IN --> MIX
    MIX --> OUT["Stereo output"]
    PLAY --> FB["Feedback conditioning"]
    FB --> REC
```

This is a conceptual view of the main tape-processing paths, not a literal execution graph for every mode or experimental routing.

See [TapeCore](dsp/core/tape_core.cpp), [public API](include/hydra_dsp.h) and the [architecture audit](docs/DSP_ARCHITECTURE_AUDIT.md).

## Measured, not just modeled

Hydra's development combines numerical regression, instrumented embedded benchmarks and human listening. The repository preserves measurements, source identities, build configurations, comparison scripts and acceptance decisions.

| Evidence | Documented result |
| --- | --- |
| **Native / WASM parity** | Five controlled regression scenarios reached zero sample difference after resolving floating-point contraction differences. See [numerical verification](docs/PHASE6_NUMERICAL_EQUIVALENCE.md). |
| **ESP32-S3 real-time optimization** | An opt-in Classic C revision recorded zero DSP/full-work overruns and I2S TX failures across seven test scenarios, an automation run and two five-minute sustained tests. See [physical evidence](docs/evidence/phase72e-realtime/decision.md). |
| **Sound-preserving optimization** | Ten original-vs-optimized Classic C render scenarios were bit-exact, including a long feedback tail. See [comparison](docs/evidence/phase72e-realtime/numerical-equivalence.json). |
| **Musical acceptance** | Ten scenarios in a documented Phase 6.6 listening package received human approval. See [listening sign-off](docs/PHASE66_FINAL_MUSICAL_ACCEPTANCE.md). |
| **Saturation research** | In the F3 audition, all 26 comparisons were judged equivalent; no alternative was promoted over the Vintage reference. See [F3 evidence](docs/evidence/dsp-reform-f3/README.md). |

For context, the measured Classic C configuration used a **2,902.49 µs block budget** at 44.1 kHz / 128 frames. Its sustained multi-head test recorded a maximum full-work time of 2,644 µs, leaving approximately 258 µs of observed margin.

These are results for the specific revisions and workloads identified in the linked reports, not a blanket real-time guarantee, a full analog round-trip latency measurement or a new test of the current HEAD. The F3 experimental saturation paths still require their own physical qualification. The default firmware and opt-in Classic C variants are separate configurations.

### Reproducible listening and validation

The project includes golden audio regression fixtures, ABI checks, reverse and feedback stress tests, transport tests, browser integration tests, and A/B listening utilities.

- [Listening Lab](tools/listening-lab/README.md) — audition and review tools.
- [Tape delay musical audit](docs/TAPE_DELAY_DSP_MUSICAL_AUDIT_2026-11-23.md) — musical and technical findings.
- [Feedback spectral analysis](docs/evidence/dsp-reform-f1/FEEDBACK_SPECTRAL_ANALYSIS.md) — investigation of feedback coloration.
- [ESP32-S3 performance audit](docs/ESP32_S3_PERFORMANCE_AUDIT.md) — embedded timing and profiling.
- [Release checklist](docs/RELEASE_CHECKLIST.md) — acceptance criteria and historical qualification.

The goal is to preserve musical decisions alongside the data that supports them.

## Build and experiment

```bash
git clone https://github.com/ovelhaaa/hydra-tape-engine.git
cd hydra-tape-engine
```

### 1. Native — CMake and CTest

Requires a C++17 compiler, CMake and Python 3 for the relevant test tools.

```bash
cmake -S . -B build -DBUILD_TESTING=ON -DCMAKE_BUILD_TYPE=Release
cmake --build build -j
ctest --test-dir build --output-on-failure
```

### 2. Web — Emscripten

Activate the Emscripten SDK first. For native/WASM comparison, build the native runner above before configuring the web target.

```bash
emcmake cmake -S . -B build-web -DBUILD_WEB=ON -DBUILD_TESTING=ON -DCMAKE_BUILD_TYPE=Release \
  -DHYDRA_NATIVE_TRACE_RUNNER="$PWD/build/hydra_render_trace_native"
cmake --build build-web -j
ctest --test-dir build-web --output-on-failure
python3 -m http.server 8080 --directory build-web/web
```

Open `http://localhost:8080`. On Windows, supply the full path to the native runner including its `.exe` extension. Without `HYDRA_NATIVE_TRACE_RUNNER`, CTest runs the WASM backend tests without the native comparison.

Generated web artifacts include `hydra_dsp.js`, `hydra_dsp.wasm`, `index.html`, `main.js` and `hydra-processor.js` in `build-web/web/`. The web source is in [host/web](host/web).

### 3. ESP32-S3 — PlatformIO

The reference environment targets an ESP32-S3 N16R8 with 16 MB flash and 8 MB octal PSRAM.

```bash
pio run -e esp32-s3-devkitc-1
pio run -e esp32-s3-devkitc-1 --target upload
pio device monitor -b 115200
```

The firmware supports I2S input/output and serial control. Consult the [hardware integration guide](docs/hardware_esp32.md) for wiring, CLI commands and operation. The documented default pins are:

| I2S signal | GPIO |
| --- | ---: |
| BCLK | 15 |
| LRCK | 16 |
| DOUT | 17 |
| DIN | 18 |

A PCM5102-compatible DAC and suitable I2S ADC or other audio front end are needed for external analog signals. Use appropriate guitar input conditioning.

The `esp32-s3-classic-c` environment selects the opt-in Classic C feedback route. The `esp32-s3-f3-a/b/c` environments are experimental builds, not qualified replacements for the default firmware. See [platformio.ini](platformio.ini) for the available targets.

## Integrating the engine

The [public C header](include/hydra_dsp.h) defines the host contract (API version **1.7.0**):

- Opaque DSP handles, version discovery and exported C functions.
- Explicit, stable parameter IDs and a parameter metadata table with ranges, defaults and smoothing semantics (`NONE`, `BLOCK_EDGE`, `PER_SAMPLE_INTERNAL`).
- Per-instance parameter ranges through `hydra_dsp_get_param_spec_for_handle()`, including delay limits.
- Hosts should integrate against the C API rather than internal TapeCore implementation details.

Internal DSP changes should not require changes in native or web hosts. ABI changes require explicit versioning and updated compatibility tests. The numerical acceptance limits for native/WASM comparison are `max_abs <= 1e-5` and `RMSE <= 1e-6`; bit-exact equality in controlled tests is evidence for those tests, not a universal cross-platform promise. Host block sizes, scheduling and buffering can differ.

### Generate listening renders

With both builds available:

```bash
python3 tests/core/listening_review.py \
  --native build/hydra_listen_native \
  --wasm-js build-web/wasm-tests/hydra_listen.js \
  --output-dir artifacts/listening
```

This produces 12-second dry, native and WASM WAVs with common input and a transition-metrics report. For short comparisons, see [compare_native_wasm.py](tests/core/compare_native_wasm.py) and [build_ab_review_package.py](tests/core/build_ab_review_package.py).

Golden changes must be intentional: start from a clean, passing branch, run `scripts/update_golden.sh --overwrite`, rerun native and applicable WASM tests, review the fixture diffs and document the sonic reason in the PR. See the [release notes template](RELEASE_NOTES_TEMPLATE.md).

## Repository map

| Directory | Purpose |
| --- | --- |
| [dsp/core](dsp/core) | Shared tape DSP, feedback, transport and reverse algorithms |
| [include](include) | Public C API and shared helpers |
| [host/native/esp32](host/native/esp32) | Embedded adapter |
| [host/web](host/web) | Browser UI and AudioWorklet |
| [src](src) / [lib](lib) | ESP32-S3 application, UI and additional embedded engines |
| [tests](tests) | Regression, numerical and ABI validation |
| [tools](tools) / [scripts](scripts) | Listening, profiling and reproducibility tooling |
| [docs](docs) | Design notes, measurements, experiments and roadmap |

## What's next

- Further physical qualification of experimental feedback and saturation paths.
- Instrument-level listening and refinement of the embedded controls and audio front end.
- Exploration of additional embedded targets and desktop plugin integration using the shared DSP API.

See the [development roadmap](docs/HYDRA_2_ROADMAP.md) for the broader research direction. These are development goals, not claims of already shipped features.

---

**Hydra Tape Engine** is an independent audio DSP project by [Alexandre Lunelli da Silva](https://github.com/ovelhaaa), Brazil.

Built for the joy of experimenting with sound, time and affordable embedded hardware. Feedback, technical discussion and collaboration are welcome through [GitHub Issues](https://github.com/ovelhaaa/hydra-tape-engine/issues).
