# M1.2.1 Performance

## Buffer utilisation (measured, headless Node, preset 0)
| Tab | Commands (/3072) | Poly vertices (/4096) | Text chars (/24576) | Overflows |
|---|---|---|---|---|
| Echo | 1398 (45.5%) | 316 | 552 | 0 |
| Tape | 1475 (48.0%) | 316 | 590 | 0 |
| Reverse | 1354 (44.1%) | 316 | 547 | 0 |
| Warp | 1421 (46.3%) | 316 | 555 | 0 |
| Spring | 1362 (44.3%) | 316 | 512 | 0 |

M1.2 baseline: 1016–1161 commands. Increase ≈ +30% (detail in reels, buttons, knobs). Still under the 1536 guard but only by 61 commands on the Tape tab; further decoration should not be added without trimming. Capacities unchanged.

## Browser (Chrome headless, this VM, 1281×811 backing store; software rendering, indicative only)
| Metric | mean | p95 | max |
|---|---|---|---|
| A. TS command generation (200 samples) | 0.204 ms | 0.5 ms | 1.2 ms |
| B. Canvas 2D submission (120) | pending | pending | pending |
| C. Tick, generation and submission (120) | pending | pending | pending |

The previous resize-based B/C measurements included samples with no repaint and have been withdrawn. Run the capture script with `--phase after` to regenerate them. Each sample now calls the Canvas renderer directly at a fixed backing size. These CPU timings exclude asynchronous GPU completion and display refresh.

Idle with reels paused showed 0 extra paints in 350 ms with rAF inactive in the original run.

## Native C++ (GeaStack-compiled, `geastack:proof` 500-frame stress)
Mean 89.43 µs/frame (44.7 ms / 500), 1403–1405 commands/frame. p95/max were not recorded by the harness — not measured. Desktop x86 figure; no ESP32 or plugin-host measurement.
