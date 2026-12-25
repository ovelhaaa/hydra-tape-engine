# Warehouse Plugins — Industrial Design System (M1.2)

## 1. Visual Identity & Material Philosophy

**Warehouse Plugins** instruments combine 1978 independent studio engineering, brutalist architectural discipline, precision mechanical instrumentation, and restrained physical realism across reusable cross-platform vector components (HYDRA, MORSE, DUNA, APOLLO).

- **No generic SaaS cards, glassmorphism, neon cyan/purple glows, wood side panels, or fake textures.**
- **Consistent studio lighting:** Soft upper-left light producing crisp upper-left edge highlights (`#F5F1E7`, `#464640`, `#D8D7CC`) and grounded lower-right contact shadows (`#B9B5AA`, `#10110F`).
- **Stationary lighting on rotating mechanics:** Specular rim highlights, flute light bias, and spindle glints stay fixed while knobs, reels, and rollers rotate.
- **Strict architectural corner discipline:** `2 px` chamfers (`WH_RADIUS_CHASSIS`, `WH_RADIUS_PANEL`, `WH_RADIUS_CONTROL`, `WH_RADIUS_BAY`).
- **Zero remote font dependencies or developer prose on the faceplate.**

## 2. Official Material & Color Tokens (`ui/warehouse/theme/WarehouseTheme.ts`)

| Token | Hex | Material / Role |
| --- | --- | --- |
| `WH_CHASSIS_RIM` | `#222320` | Outer dark-anodized enclosure lip |
| `WH_CHASSIS_BG` | `#E7E3D8` | Warm industrial aluminum faceplate |
| `WH_PANEL_HEADER` | `#DFD9CC` | Flush machined top fascia strip |
| `WH_PANEL_LIGHT` | `#EBE7DC` | Flush-milled aluminum control plate |
| `WH_PANEL_SUB` | `#D6D1C4` | Recessed aluminum calibration sub-plate |
| `WH_BEVEL_LIGHT` | `#F5F1E7` | Upper-left aluminum highlight |
| `WH_ALUMINUM_SHADOW` | `#B9B5AA` | Lower-right aluminum shadow |
| `WH_GRAPHITE` | `#2A2A27` | Machined graphite housing |
| `WH_BAKELITE` | `#242421` | Black Bakelite control body |
| `WH_BAKELITE_HI` | `#464640` | Bakelite upper-left highlight |
| `WH_CHARCOAL` | `#191A18` | Recessed mechanical bay / instrument display |
| `WH_CHARCOAL_DEEP` | `#10110F` | Deep recessed shadow |
| `WH_STEEL` | `#A09F96` | Brushed steel rollers, caps, head shields |
| `WH_STEEL_HI` | `#D8D7CC` | Polished metal pole faces / highlights |
| `WH_RUBBER` | `#222220` | Rubber pinch roller tire |
| `WH_TAPE_OXIDE` | `#583B2C` | Magnetic ferric-oxide tape surface |
| `WH_TAPE_EDGE` | `#30221B` | Dark lower tape edge |
| `WH_TAPE_HI` | `#7A5642` | Fine upper tape specular |
| `WH_ORANGE` | `#EA541B` | Warehouse industrial orange accent |
| `WH_LOGO_RED` | `#E61C14` | Official Warehouse open doorway-`O` red |
| `WH_AMBER` | `#FFB044` | Warm amber LED lens & instrument readout |
| `WH_INK_BLACK` | `#242421` | Primary screen-printed graphite ink |
| `WH_INK_LIGHT` | `#EDE8D9` | Warm cream lettering on dark bays |

## 3. Reusable Warehouse UI Kit (`ui/warehouse/`)

- **Structural Hardware (`primitives/Panel.ts`):** `drawChassisFrame`, `drawHeaderFascia`, `drawPanel`, `drawRecessedBay`, `drawMetalBezel`, `drawMountingScrew`, `drawEngravedDivider`, `drawSectionHeader`.
- **Indicators & Windows (`primitives/Indicators.ts`):** `drawLEDIndicator` (domed translucent lens + restrained halo), `drawNumericDisplay` (recessed instrument window), `drawValueReadout`, `drawMeter`.
- **Bakelite Rotary Knob Family (`controls/RotaryKnob.ts`):** Four coherent sizes (`WH_KNOB_HERO_R = 31` with brushed-metal cap insert, `WH_KNOB_PRIMARY_R = 28`, `WH_KNOB_SECONDARY_R = 20`, `WH_KNOB_MINI_R = 16`), light-aware fluted grip ribs, stationary specular arcs, calibrated scale ticks, optional bipolar detent, and local dark value micro-window during active drag.
- **Switches & Selectors (`controls/ToggleButton.ts`, `controls/SegmentedSelector.ts`, `controls/PresetHeader.ts`):** Recessed button wells, raised/depressed bevels, integrated domed LEDs, equipment selector strip, and recessed dark preset instrument window.

## 4. Manufacturer & Product Branding (`ui/hydra/components/HydraBrandMark.ts`)

1. **Official WAREHOUSE Wordmark:** Faithful portable vector polygon reconstruction (`drawOfficialWarehouseLogoVectors`) of `host/web/assets/warehouse-logo.jpg` — monolithic sharp-notched condensed block letters with the signature red open perspective doorway `O`, with genuine open counters integrated directly onto the aluminum fascia.
2. **Reserved HYDRA Emblem Bay (`38×38`):** Dark recessed machined badge depicting a continuous magnetic-tape ribbon rising into three stylized playback-head crests.
3. **Custom Geometric HYDRA Wordmark + HT-300 Spec Plate:** Portable vector geometric wordmark paired with `MAGNETIC TAPE ECHO` and a dark recessed `MODEL HT-300 / 3-HEAD TAPE UNIT` technical plaque.

## M1.2.1 additions
- Material tokens in `WarehouseTheme.ts` are grouped by material (painted aluminum, cream/graphite/orange switch plastics, Bakelite, satin aluminum/steel/rubber, tape oxide, lenses, inks). Tape palette: `#39251C`, `#57392A`, `#72503A`, `#916A4C`. Legacy token names remain as aliases.
- Button family: cream (released), graphite latching (active, lens + tally), orange performance (primary), segmented selector on a shared rail. Press travel 0.9–1.8 px; hit regions stationary.
- Indicator lens: socket, ring, body, shade, core, specular; active adds depth/tally cues.
- Tape transport rotation: per-component ω = v/r with independent wrapping (see M1_2_1_MECHANICAL_VALIDATION.md).
