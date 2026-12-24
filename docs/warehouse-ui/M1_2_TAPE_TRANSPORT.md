# HYDRA M1.2 — Electromechanical Tape Transport

## 1. Architecture (`ui/hydra/components/HydraTapeTransport.ts`)
The central recessed bay (`760 × 266` logical units inside the `1200 × 760` faceplate) houses an exposed 1978 studio magnetic tape echo mechanism constructed strictly from portable `RenderCommandBuffer` opcodes `1..13`.

## 2. Layered Metallic Reels
Each reel separates rotating mechanical geometry from stationary studio illumination:
1. Stationary lower-right contact shadow + dark lower metal flange (`#45443E`).
2. Machined aluminum upper flange (`#9B998F`) with concentric lathe rings.
3. Three rotating curved Nagra/Revox cutouts (`arcSegs = 5`) revealing the dark chamber and wound ferric-oxide tape pack (`#583B2C`) with concentric winding grooves.
4. Restrained orange timing index stripe + opposite cream counterweight dot.
5. Stationary upper-left specular rim highlight (`#D8D7CC`) and lower-right shade (`#2C2C28`).
6. Rotating central Bakelite NAB hub with 3 keyway slots and 3 metallic fastener bolts.
7. Stationary central spindle and retaining nut with fixed upper-left studio highlight.

## 3. Mathematically Tangent 3-Layer Tape Path & Linkage Mechanics
- Tape emerges seamlessly from the outer flange rims along exact tangent lines from the supply pack (`r = 56`, exit `(208.0, 256.1)`) and into the take-up pack (`r = 50`, entry `(586.0, 253.5)`), never clipping over metal flanges or cutting through rollers.
- Wraps beneath pivoted tension-arm rollers (`238, 248, r = 9.5` and `554, 248, r = 9.5`), glides under the left guide post (`272, 251.5, r = 5.5`), travels along `y = 257.5` in visible contact with the polished crowns of `REC (306)`, `H1 (356)`, `H2 (416)`, and `H3 (476)`, and threads cleanly through the nip between the **steel capstan** (`516, 251.5, r = 5.5`) and **opposing rubber pinch roller** (`516, 269.5, r = 10.5`) supported by a machined engagement arm.
- Rendered in 3 layers: dark lower edge (`#30221B`), ferric-oxide body (`#583B2C`), and fine upper specular highlight (`#7A5642`).

## 4. Record/Playback Heads & Honest Telemetry
- Bolted head-bridge mounting rail with slotted end screws and calibration ticks.
- Interactive brushed-metal `H1`/`H2`/`H3` shields with polished contact faces, magnetic gaps, azimuth screws, domed amber LEDs, and active orange bars cleanly seated below each shield.
- `HydraEditorState.advanceAnimation(nowMs)` derives reel angular velocities from a shared virtual linear tape velocity divided by each fixed pack radius (`v / 56`, `v / 50`) — no invented physical IPS measurements.
- Center instrument window truthfully reflects `FWD ECHO`, `REVERSE READ`, `TAPE FREEZE`, `BYPASSED`, `TAPE ONLY`, `DSP DISCONNECTED`, and live Warp telemetry (`WARP: <mode>` + `WARP SPD <x>`).
