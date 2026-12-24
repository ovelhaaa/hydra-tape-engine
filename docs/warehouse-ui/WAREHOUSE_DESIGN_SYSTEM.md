# Warehouse Plugins — Industrial Design System (M1 Foundation)

## 1. Visual Identity & Material Philosophy

HYDRA is designed as an independent studio hardware unit manufactured by **Warehouse Plugins** — bridging brutalist industrial ergonomics (precision anodized aluminum, machined charcoal mechanical bays, silkscreened ink typography, calibrated industrial-orange indicators) with tactile magnetic-tape warmth.

- **No generic dark SaaS gradients, glassmorphism, neon cyberpunk glows, or soft pill buttons.**
- **Strict corner radius discipline:** `2px` architectural chamfers (`WH_RADIUS_CHASSIS`, `WH_RADIUS_PANEL`, `WH_RADIUS_CONTROL`, `WH_RADIUS_BAY`).
- **Zero technical implementation labels on the faceplate:** No WASM, C++, TypeScript, GeaStack, or AudioWorklet wording appears inside the 1200×760 instrument panel.

## 2. Color Palette (`ui/warehouse/theme/WarehouseTheme.ts`)

| Token | Hex | Role |
| --- | --- | --- |
| `WH_CHASSIS_BG` | `#E8E4DA` | Primary warm anodized aluminum chassis |
| `WH_PANEL_LIGHT` | `#F3F0E8` | Elevated faceplate surface & header plate |
| `WH_PANEL_SUB` | `#DDD8CC` | Recessed aluminum sub-plate |
| `WH_BORDER_HAIRLINE` | `#C9C3B6` | Silkscreen divider line |
| `WH_BORDER_STRONG` | `#A8A397` | Structural panel outline |
| `WH_GRAPHITE` | `#252523` | Machined rotary knob body & dark controls |
| `WH_CHARCOAL` | `#171816` | Deep recessed tape transport mechanical bay |
| `WH_INK_BLACK` | `#20211F` | Screen-printed primary faceplate typography |
| `WH_INK_MUTED` | `#5D5B54` | Secondary labels & section headings |
| `WH_WARM_GRAY` | `#858278` | Calibration ticks & scale graduations |
| `WH_ORANGE` | `#E9531C` | Primary functional accent (active arcs, engaged switches, LEDs) |
| `WH_LOGO_RED` | `#E61C14` | Official Warehouse Plugins doorway-O mark |
| `WH_AMBER` | `#E8A441` | Secondary warning/reverse/bypass indicator lamp |
| `WH_OLIVE` | `#73745C` | Subtle military-industrial hardware trim |
| `WH_TAPE_OXIDE` | `#38281E` | Ferric oxide magnetic tape ribbon |

## 3. Typography

- **Faceplate & Product Titles:** Geometric condensed/humanist sans (`Barlow` / `Space Grotesk` / system geometric sans fallback) — uppercase, bold, high-contrast silkscreen legibility.
- **Numeric Readouts, Calibration Scales, Status:** Tabular monospace (`IBM Plex Mono` / `JetBrains Mono` / `Consolas` fallback) selected via `RenderCommandBuffer.drawText(..., mono = 1)`.

## 4. Branding & Hierarchy

1. **Manufacturer Mark (`WAREHOUSE PLUGINS`):** Portable vector reproduction of the official Warehouse logo (`host/web/assets/warehouse-logo.jpg`: condensed black lettering with red-orange open doorway `O`) in the top-left header, plus the official JPEG emblem inside the collapsible external host drawer.
2. **Reserved HYDRA Emblem Bay:** Dedicated `38×38` framed bay beside the product title currently showing a minimalist three-headed tape ribbon placeholder for the future final HYDRA emblem.
3. **Dominant Product Title:** `HYDRA` (`25px` bold) with `MAGNETIC TAPE ECHO` subtitle in industrial orange and `MULTI-HEAD DELAY & TIME MANIPULATION` / `MODEL HT-300` secondary spec print.

## 5. Layout Proportions (1200×760 Logical Canvas)

- **Top Header (`1168×64`):** Brand block + Reserved Emblem Bay + HYDRA Title | Preset Stepper (`<` / `>`) | `ECHO ON/OFF` relay + `ACTIVE/BYPASSED` switch.
- **Upper Left (`762×268`):** Recessed charcoal **Tape Transport Bay** with dual rotating NAB 3-slot reels, continuous ferric oxide tape ribbon, stainless rollers, 3 interactive playback heads (`H1`, `H2`, `H3`) with orange status LEDs, direction indicator (`FWD` / `REV` / `FROZEN` / `WARP`), and visual motion pause button.
- **Upper Right (`390×268`):** **Playback Heads & Tempo Console** (`H1`/`H2`/`H3` switches, `GRID SYNC` toggle, `BPM` rotary dial, `TAP` tempo trigger, and live sync/clamping readout).
- **Lower Left (`578×376`):** **Primary Performance Panel** (6 oversized rotary dials: `TIME`, `FEEDBACK`, `MIX`, `ECHO LVL`, `TONE`, `DRIVE`).
- **Lower Right (`574×376`):** **Character & Modes Panel** with 5 combinable tabs (`ECHO`, `TAPE`, `REVERSE`, `WARP`, `SPRING`) showing live dot indicators whenever a mode is engaged.
