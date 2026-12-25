# Native VSTGUI Renderer Requirements (preparation only — not implemented)

Source of truth: `ui/backends/canvas/Canvas2DRenderer.ts` and `ui/warehouse/rendering/RenderCommandBuffer.ts`. Values below are read from code, not measured on a native backend.

## Global semantics
- Logical space 1200×760; backend applies a uniform scale (canvas: DPR × fit scale). Origin top-left, +y down.
- Colors: `0xRRGGBBAA` (uint32). Alpha straight, composited source-over.
- Stroke: round lineJoin and lineCap. Angles in radians; arcs run clockwise in screen space (`ctx.arc(..., false)`).
- Antialiasing is browser-dependent; no pixel equivalence is claimed or required.
- Per-frame capacities: 3072 commands, 4096 polygon vertices, 24576 text chars. Opcodes 1..13 are the stable ABI; the progress-bar opcode is unused.

## Per-opcode notes
Rounded rects use quadratic corners with radius clamped to min(w,h)/2 (not true arcs). Fill and stroke use `color` / `color2` as in the renderer; stroke width in `p0`. Polylines are open; polygons are closed and filled with the command colour; winding is not relied upon. Text: alphabetic baseline; `p0` font size; `p1 ≥ 0.5` → weight 700 else 500; `p2 ≥ 0.5` → monospace; alignment 0 left / 1 center / 2 right; stacks are Barlow (UI) and IBM Plex Mono (readouts) with system fallbacks. Native backend must bundle equivalent fonts or accept metric drift. Consult the renderer source for each opcode’s exact field mapping before implementing.

## Dependencies
Portable code has no DOM/browser dependency (enforced by a test scan). The Warehouse logo is vector-reconstructed polygons; `host/web/assets/warehouse-logo.jpg` is only used by the web host and is not required.

## Backend checklist
- [ ] Implement all opcodes 1..13 with the semantics above
- [ ] Round joins/caps, clockwise arcs, radians
- [ ] uint32 RGBA unpack, source-over blending
- [ ] Rounded-rect quadratic corners
- [ ] Fonts bundled; compare metrics against Canvas
- [ ] Scale/DPI handling; hit testing stays in logical coordinates
- [ ] Run the TS↔C++ parity harness and add a native-vs-canvas visual diff review
- [ ] Measure frame cost on target hosts (not yet done)
