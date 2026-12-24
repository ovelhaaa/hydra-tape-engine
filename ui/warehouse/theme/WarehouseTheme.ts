/**
 * Warehouse UI Kit — Official Industrial Design System Tokens (M1.2)
 *
 * 1978 workshop aesthetic: warm industrial aluminum chassis, machined steel,
 * black Bakelite controls, deep recessed mechanical bays, ferric-oxide
 * magnetic tape, industrial orange functional accents, and warm amber lenses.
 *
 * Packed 0xRRGGBBAA integers for zero-allocation Canvas 2D & native VSTGUI parity.
 * Consistent soft studio lighting originates from the upper-left corner.
 */

// Primary Chassis & Structural Aluminum Surfaces
export const WH_CHASSIS_BG = 0xe7e3d8ff;          // #E7E3D8 Warm industrial aluminum
export const WH_CHASSIS_RIM = 0x222320ff;         // #222320 Outer dark anodized enclosure lip
export const WH_PANEL_LIGHT = 0xebe7dcff;         // #EBE7DC Flush-milled aluminum control plate
export const WH_PANEL_HEADER = 0xdfd9ccff;        // #DFD9CC Machined header fascia plate
export const WH_PANEL_SUB = 0xd6d1c4ff;           // #D6D1C4 Recessed aluminum sub-plate
export const WH_PANEL_HOVER = 0xe3ded2ff;         // #E3DED2 Subtle light control hover
export const WH_BEVEL_LIGHT = 0xf5f1e7ff;         // #F5F1E7 Upper-left aluminum highlight
export const WH_ALUMINUM_SHADOW = 0xb9b5aaff;     // #B9B5AA Lower-right aluminum shadow
export const WH_BORDER_HAIRLINE = 0xc3beb2ff;     // #C3BEB2 Crisp silkscreen divider
export const WH_BORDER_STRONG = 0x938e82ff;       // #938E82 Strong mechanical outline

// Dark Recessed Mechanical Bays & Bakelite Controls
export const WH_GRAPHITE = 0x2a2a27ff;            // #2A2A27 Printed graphite / dark housing
export const WH_GRAPHITE_LIGHT = 0x3a3a35ff;      // #3A3A35 Graphite hover / bevel
export const WH_BAKELITE = 0x242421ff;            // #242421 Bakelite black body
export const WH_BAKELITE_SKIRT = 0x191a18ff;      // #191A18 Bakelite lower skirt
export const WH_BAKELITE_HI = 0x464640ff;         // #464640 Bakelite upper-left highlight
export const WH_BAKELITE_FLUTE = 0x32322eff;      // #32322E Subtle grip flute tone
export const WH_CHARCOAL = 0x191a18ff;            // #191A18 Recessed mechanical bay
export const WH_CHARCOAL_DEEP = 0x10110fff;       // #10110F Deep mechanical shadow
export const WH_DARK_BORDER = 0x3d3d38ff;         // #3D3D38 Dark panel rim
export const WH_DARK_RING = 0x52524cff;           // #52524C Knob metallic chamfer

// Screen-Printed Ink Typography
export const WH_INK_BLACK = 0x242421ff;           // #242421 Primary screen-printed graphite ink
export const WH_INK_MUTED = 0x56544eff;           // #56544E Secondary silkscreen ink
export const WH_WARM_GRAY = 0x7e7b72ff;           // #7E7B72 Warm gray scale ticks / markings
export const WH_INK_LIGHT = 0xede8d9ff;           // #EDE8D9 Warm cream lettering on dark bays
export const WH_INK_LIGHT_MUTED = 0xa8a498ff;     // #A8A498 Secondary cream ink on dark bays

// Industrial Functional Accents
export const WH_ORANGE = 0xea541bff;              // #EA541B Warehouse industrial orange
export const WH_ORANGE_LIT = 0xff7038ff;          // #FF7038 Active drag / lit accent
export const WH_ORANGE_MUTED = 0xb83d13ff;        // #B83D13 Deep / pressed orange
export const WH_ORANGE_TINT = 0xea541b2e;         // Subtle orange halo (~18%)
export const WH_LOGO_RED = 0xe61c14ff;            // #E61C14 Official Warehouse doorway-O red

// Hardware Indicators & Electromechanical Materials
export const WH_AMBER = 0xffb044ff;               // #FFB044 Warm amber indicator lamp
export const WH_AMBER_DIM = 0x5a421cff;           // #5A421C Unlit translucent amber lens
export const WH_AMBER_TINT = 0xffb04433;          // Subtle amber LED halo (~20%)
export const WH_OLIVE = 0x73745cff;               // #73745C Muted olive hardware trim
export const WH_OLIVE_DARK = 0x3a3b2eff;          // #3A3B2E Dark olive unlit housing

// Magnetic Tape & Metallic Transport Materials
export const WH_TAPE_OXIDE = 0x583b2cff;          // #583B2C Magnetic ferric oxide tape
export const WH_TAPE_EDGE = 0x30221bff;           // #30221B Dark tape lower edge
export const WH_TAPE_HI = 0x7a5642ff;             // #7A5642 Subtle tape upper specular
export const WH_TAPE_PACK_GROOVE = 0x3d291eff;    // #3D291E Wound pack concentric groove
export const WH_REEL_METAL = 0x9b998fff;          // #9B998F Brushed aluminum reel flange
export const WH_REEL_LOWER = 0x45443eff;          // #45443E Dark lower reel flange
export const WH_REEL_RIM = 0xd8d7ccff;            // #D8D7CC Machined flange rim highlight
export const WH_REEL_SHADOW = 0x2c2c28ff;         // #2C2C28 Reel lower-right flange shadow
export const WH_STEEL = 0xa09f96ff;               // #A09F96 Brushed steel roller / head block
export const WH_STEEL_HI = 0xd8d7ccff;            // #D8D7CC Polished steel highlight
export const WH_STEEL_DARK = 0x504f49ff;          // #504F49 Steel shadow / core
export const WH_RUBBER = 0x222220ff;              // #222220 Rubber pinch roller tire
export const WH_RUBBER_HI = 0x3e3e39ff;           // #3E3E39 Subtle rubber rim highlight

// Directional Shadows (Soft Upper-Left Studio Light -> Lower-Right Shadows)
export const WH_SHADOW_SOFT = 0x17181624;         // Subtle contact shadow
export const WH_SHADOW_MED = 0x17181640;          // Grounded component shadow
export const WH_SHADOW_DEEP = 0x0b0c0a70;         // Recessed mechanical shadow

// Strict Brutalist Industrial Radius Scale
export const WH_RADIUS_CHASSIS = 2;
export const WH_RADIUS_PANEL = 2;
export const WH_RADIUS_CONTROL = 2;
export const WH_RADIUS_BAY = 2;

// Coherent Bakelite Knob Size Hierarchy
export const WH_KNOB_HERO_R = 31;                 // TIME, FEEDBACK, MIX
export const WH_KNOB_PRIMARY_R = 28;              // TONE, DRIVE
export const WH_KNOB_SECONDARY_R = 20;            // Secondary calibration controls
export const WH_KNOB_MINI_R = 16;                 // Compact modulation controls
