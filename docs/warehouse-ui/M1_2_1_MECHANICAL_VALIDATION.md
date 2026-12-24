# M1.2.1 Mechanical Validation

Model (cosmetic, not DSP): linear tape speed v = (30 + speed·1.16)·motorScale·dir px/s; each part: dθ/dt = ∓v/r, wrapped to [0, 2π) independently. Reels/steel rollers −v/r; rubber pinch roller +v/r (opposes capstan). Parked (v=0) on pause, bypass, freeze, disconnected routing; clock is reset so resume never catches up; dt ≤ 0 or > 500 ms is ignored.

Automated tests in `ui/tests/warehouse_ui.test.mjs` (all executed, passing):
1. Per-step angle delta equals ∓v/r·dt (1e-9) for all 7 components; capstan/pinch opposite.
2. 20,000 frames at max speed: every shortest-angle step ≤ ω·dt (no wrap jumps), angles stay in [0, 2π), >10 wraps exercised.
3. Frame-rate equivalence 24/30/60/120 FPS over 4 s: drift < 1e-6 rad.
4. Pause/resume and >500 ms visibility gaps: no jump; two runs are bit-identical.
5. Reverse flips every component; low/mid/high speed monotonic; 300,000-frame run stays finite and bounded.

Limitation: the button hit-region/press test is a structural check (command count non-empty, hit regions unchanged via editor API where available); the strongest evidence for button state is visual (screenshots) and the browser interaction suite (12/12).
