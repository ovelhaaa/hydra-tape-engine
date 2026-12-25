/**
 * Warehouse UI Kit — Official Industrial Material & Design System Tokens (M1.2.1)
 *
 * 1978 boutique hardware aesthetic: warm painted/anodized chassis aluminum,
 * satin-finished machined aluminum reels, brushed steel assemblies, vintage
 * black Bakelite rotary knobs, vulcanized rubber rollers, layered iron-oxide
 * magnetic recording tape, molded cream/graphite/orange mechanical switches,
 * recessed mounting cavities, translucent amber indicator lenses, and crisp
 * screen-printed legends.
 *
 * All tokens are flat compile-time `0xRRGGBBAA` integers for zero-allocation
 * Canvas 2D, GeaStack C++20, and future native VSTGUI CDrawContext parity.
 * Virtual studio illumination arrives consistently from the upper-left.
 */

// ============================================================================
// 1. Painted & Anodized Chassis Aluminum
// ============================================================================
export const WH_CHASSIS_BG = 0xe7e3d8ff;          // #E7E3D8 Warm industrial painted aluminum
export const WH_CHASSIS_RIM = 0x222320ff;         // #222320 Outer dark-anodized enclosure lip
export const WH_CHASSIS_INNER_LIP = 0x343530ff;   // #343530 Inner machined enclosure bevel
export const WH_PANEL_LIGHT = 0xebe7dcff;         // #EBE7DC Flush-milled aluminum control plate
export const WH_PANEL_HEADER = 0xdfd9ccff;        // #DFD9CC Machined top header fascia plate
export const WH_PANEL_SUB = 0xd6d1c4ff;           // #D6D1C4 Recessed calibration sub-plate
export const WH_PANEL_RAIL = 0xcac5b7ff;          // #CAC5B7 Recessed selector mounting rail
export const WH_PANEL_HOVER = 0xe3ded2ff;         // #E3DED2 Subtle aluminum hover tone
export const WH_BEVEL_LIGHT = 0xf6f2e8ff;         // #F6F2E8 Upper-left aluminum highlight
export const WH_ALUMINUM_SHADOW = 0xb5b0a4ff;     // #B5B0A4 Lower-right aluminum chamfer shade
export const WH_BORDER_HAIRLINE = 0xc2bdb0ff;     // #C2BDB0 Fine screen-printed/milled divider
export const WH_BORDER_STRONG = 0x8f8a7eff;       // #8F8A7E Mechanical bezel outline

// ============================================================================
// 2. Recessed Mechanical Cavities & Dark Housings
// ============================================================================
export const WH_CAVITY_INNER = 0x161715ff;        // #161715 Recessed switch mounting cavity
export const WH_CAVITY_BEZEL = 0x5c584fff;        // #5C584F Thin mechanical cavity bezel
export const WH_CAVITY_LIP_SHADE = 0x878276ff;    // #878276 Upper-left cavity cut shadow
export const WH_CAVITY_LIP_HI = 0xf4f0e6ff;       // #F4F0E6 Lower-right cavity cut highlight
export const WH_CAVITY_CONTACT = 0x0b0c0a88;      // Dark inner contact shadow under switch cap
export const WH_GRAPHITE = 0x2a2a27ff;            // #2A2A27 Graphite housing
export const WH_GRAPHITE_LIGHT = 0x3a3a35ff;      // #3A3A35 Graphite bevel / hover
export const WH_CHARCOAL = 0x181917ff;            // #181917 Recessed transport chamber / display
export const WH_CHARCOAL_DEEP = 0x0f100eff;       // #0F100E Deep mechanical chamber shadow
export const WH_DARK_BORDER = 0x3c3c37ff;         // #3C3C37 Dark mechanical rim
export const WH_DARK_RING = 0x50504aff;           // #50504A Subtle dark concentric ring

// ============================================================================
// 3. Molded Industrial Switch Families (Cream, Graphite Latching, Orange)
// ============================================================================
// A. Cream Molded Plastic (secondary controls & inactive head selectors)
export const WH_CREAM_CAP = 0xeeeae0ff;           // #EEEAE0 Warm ivory molded upper surface
export const WH_CREAM_CAP_HOVER = 0xf4f0e7ff;     // #F4F0E7 Hovered ivory cap surface
export const WH_CREAM_CAP_PRESSED = 0xe1dcd0ff;   // #E1DCD0 Depressed ivory cap surface
export const WH_CREAM_CAP_DISABLED = 0xdad5c9ff;  // #DAD5C9 Disabled ivory cap
export const WH_CREAM_SIDEWALL = 0xb5b0a2ff;      // #B5B0A2 Visible lower molded side wall
export const WH_CREAM_SIDEWALL_DARK = 0x999487ff; // #999487 Lower-right side wall corner shade
export const WH_CREAM_CAP_HI = 0xfbf8f1ff;        // #FBF8F1 Upper-left cap edge highlight
export const WH_CREAM_CAP_SHADE = 0xc8c3b6ff;     // #C8C3B6 Lower-right cap edge shading

// B. Graphite Latching Plastic (engaged processing states)
export const WH_GRAPHITE_CAP = 0x2a2b27ff;        // #2A2B27 Engaged dark graphite upper surface
export const WH_GRAPHITE_CAP_HOVER = 0x333430ff;  // #333430 Hovered latched graphite cap
export const WH_GRAPHITE_CAP_PRESSED = 0x21221fff;// #21221F Physically pressed graphite cap
export const WH_GRAPHITE_SIDEWALL = 0x151614ff;   // #151614 Lower graphite side wall
export const WH_GRAPHITE_CAP_HI = 0x484942ff;     // #484942 Upper-left graphite cap highlight
export const WH_GRAPHITE_CAP_SHADE = 0x1a1b18ff;  // #1A1B18 Lower-right graphite cap shading

// C. Industrial Orange Plastic (TAP TEMPO & functional accents)
export const WH_ORANGE = 0xea541bff;              // #EA541B Saturated industrial orange cap
export const WH_ORANGE_HOVER = 0xf36027ff;        // #F36027 Hovered orange cap
export const WH_ORANGE_LIT = 0xff7038ff;          // #FF7038 Active adjustment / high accent
export const WH_ORANGE_MUTED = 0xc23f12ff;        // #C23F12 Depressed orange cap surface
export const WH_ORANGE_SIDEWALL = 0x962e0bff;     // #962E0B Burnt-orange lower side wall
export const WH_ORANGE_CAP_HI = 0xff9266ff;       // #FF9266 Restrained warm upper-left highlight
export const WH_ORANGE_CAP_SHADE = 0xb8380dff;    // #B8380D Lower-right orange edge shading
export const WH_ORANGE_TINT = 0xea541b26;         // Restrained orange emission (~15%)
export const WH_LOGO_RED = 0xe61c14ff;            // #E61C14 Official Warehouse doorway-O red

// ============================================================================
// 4. Vintage Black Bakelite (Rotary Knobs)
// ============================================================================
export const WH_BAKELITE_WASHER = 0x131412ff;     // #131412 Dark mounting washer / escutcheon
export const WH_BAKELITE_SKIRT = 0x181917ff;      // #181917 Lower cylindrical Bakelite skirt
export const WH_BAKELITE = 0x242421ff;            // #242421 Raised Bakelite upper body
export const WH_BAKELITE_HOVER = 0x2c2c28ff;      // #2C2C28 Subtle tactile hover Bakelite tone
export const WH_BAKELITE_DISH = 0x1d1e1bff;       // #1D1E1B Slightly recessed central cap dish
export const WH_BAKELITE_HI = 0x4c4c45ff;         // #4C4C45 Upper-left Bakelite rim highlight
export const WH_BAKELITE_FLUTE = 0x33332eff;      // #33332E Neutral knurled grip rib
export const WH_BAKELITE_SHADE = 0x141513ff;      // #141513 Lower-right Bakelite rim shade

// ============================================================================
// 5. Satin Aluminum, Brushed Steel & Vulcanized Rubber (Transport & Caps)
// ============================================================================
export const WH_SATIN_ALUM_POLISHED = 0xe2e0d5ff; // #E2E0D5 Thin outer polished aluminum rim
export const WH_SATIN_ALUM_STEP = 0x69675fff;     // #69675F Narrow recessed inner rim step
export const WH_REEL_METAL = 0xa4a196ff;          // #A4A196 Satin-finished aluminum flange base
export const WH_SATIN_ALUM_MID = 0x99968bff;      // #99968B Controlled radial mid-band tone
export const WH_SATIN_ALUM_INNER = 0xaea99eff;    // #AEA99E Inner hub-collar satin band
export const WH_SATIN_ALUM_SHEEN = 0xf8f5eb26;    // Stationary upper-left satin illumination
export const WH_SATIN_ALUM_SHADE = 0x1213112e;    // Stationary lower-right satin falloff
export const WH_SATIN_ALUM_RING_HI = 0xe4e2d740;  // Fine concentric lathe ring highlight
export const WH_SATIN_ALUM_RING_LO = 0x48474148;  // Fine concentric lathe ring groove
export const WH_SATIN_ALUM_CUT_HI = 0xcbc9beff;   // #CBC9BE Cutout edge catching upper-left light
export const WH_REEL_LOWER = 0x3e3d38ff;          // #3E3D38 Lower flange thickness & cutout wall
export const WH_REEL_RIM = 0xdedcd0ff;            // #DEDCD0 Stationary specular rim arc
export const WH_REEL_SHADOW = 0x262623ff;         // #262623 Shaded cutout wall & lower-right rim

export const WH_STEEL = 0xa3a198ff;               // #A3A198 Brushed steel case / roller / cap
export const WH_STEEL_MID = 0x7b7971ff;           // #7B7971 Machined steel collar / retaining ring
export const WH_STEEL_HI = 0xe0ded3ff;            // #E0DED3 Polished contact surface / highlight
export const WH_STEEL_DARK = 0x4f4e48ff;          // #4F4E48 Dark steel core / inactive shield
export const WH_STEEL_BORE = 0x1b1c19ff;          // #1B1C19 Recessed central spindle bearing

export const WH_RUBBER = 0x212220ff;              // #212220 Matte vulcanized pinch-roller tire
export const WH_RUBBER_CORE = 0x171816ff;         // #171816 Pinch-roller inner sidewall
export const WH_RUBBER_HI = 0x3f403bff;           // #3F403B Stationary upper-left rubber sheen

// ============================================================================
// 6. Iron-Oxide Magnetic Recording Tape Palette
// ============================================================================
export const WH_TAPE_DEEP_OXIDE = 0x39251cff;     // #39251C Deep oxide brown (edge & inner wind)
export const WH_TAPE_MID_OXIDE = 0x57392aff;      // #57392A Mid oxide brown (primary pack & path)
export const WH_TAPE_WARM_SURFACE = 0x72503aff;   // #72503A Warm iron-oxide surface band
export const WH_TAPE_CONTROLLED_HI = 0x916a4cff;  // #916A4C Controlled upper tape highlight
export const WH_TAPE_FLANGE_SHADOW = 0x120c097a;  // Fine shadow cast by aluminum flange onto pack

// Canonical aliases preserved for existing components & tests
export const WH_TAPE_EDGE = WH_TAPE_DEEP_OXIDE;
export const WH_TAPE_OXIDE = WH_TAPE_MID_OXIDE;
export const WH_TAPE_HI = WH_TAPE_CONTROLLED_HI;
export const WH_TAPE_PACK_GROOVE = WH_TAPE_DEEP_OXIDE;

// ============================================================================
// 7. Translucent Amber Indicator Lenses & Instrument Readouts
// ============================================================================
export const WH_LENS_SOCKET = 0x0f100eff;         // #0F100E Dark cylindrical mounting socket
export const WH_LENS_RING = 0x5e5d55ff;           // #5E5D55 Thin metallic retaining ring
export const WH_LENS_RING_DARK = 0x3b3b36ff;      // #3B3B36 Dark retaining collar on light caps
export const WH_AMBER = 0xffb044ff;               // #FFB044 Warm amber readout & lens illumination
export const WH_AMBER_DIM = 0x4f3819ff;           // #4F3819 Unlit translucent amber glass body
export const WH_LENS_OFF_SHADE = 0x2f200dff;      // #2F200D Unlit lower lens shade crescent
export const WH_LENS_OFF_SPEC = 0x9e8767ff;       // #9E8767 Unlit upper-left glass specular dot
export const WH_LENS_ON_BODY = 0xf09524ff;        // #F09524 Illuminated amber lens body
export const WH_LENS_ON_SHADE = 0xb56110ff;       // #B56110 Darker lower illuminated lens crescent
export const WH_LENS_ON_CORE = 0xffd98aff;        // #FFD98A Bright inner filament core
export const WH_LENS_ON_SPEC = 0xfff7e2ff;        // #FFF7E2 Crisp upper-left glass pinpoint
export const WH_AMBER_TINT = 0xffb04426;          // Restrained tight amber halo (~15%)
export const WH_OLIVE = 0x73745cff;               // #73745C Muted hardware olive status trim
export const WH_OLIVE_DARK = 0x3a3b2eff;          // #3A3B2E Unlit meter segment

// ============================================================================
// 8. Screen-Printed Legends & Silkscreen Inks
// ============================================================================
export const WH_INK_BLACK = 0x232320ff;           // #232320 Primary screen-printed graphite ink
export const WH_INK_MUTED = 0x55534dff;           // #55534D Secondary silkscreen legend ink
export const WH_WARM_GRAY = 0x7c7970ff;           // #7C7970 Minor scale divisions & subtle marks
export const WH_INK_DISABLED = 0x8e8a80ff;        // #8E8A80 Disabled control legend ink
export const WH_INK_LIGHT = 0xf0ece0ff;           // #F0ECE0 High-contrast warm cream legend
export const WH_INK_LIGHT_MUTED = 0xa8a498ff;     // #A8A498 Secondary cream legend on dark bays

// ============================================================================
// 9. Directional Contact Shadows (Upper-Left Studio Light -> Lower-Right Shade)
// ============================================================================
export const WH_SHADOW_SOFT = 0x16171522;         // Subtle ambient contact shadow
export const WH_SHADOW_MED = 0x1415133d;          // Grounded component drop shadow
export const WH_SHADOW_DEEP = 0x0b0c0a75;         // Deep mechanical recess shadow

// ============================================================================
// 10. Molded & Machined Geometry Constants
// ============================================================================
export const WH_RADIUS_CHASSIS = 2;
export const WH_RADIUS_PANEL = 2;
export const WH_RADIUS_CONTROL = 2.2;
export const WH_RADIUS_BAY = 2;

export const WH_KNOB_HERO_R = 31;                 // TIME, FEEDBACK, MIX
export const WH_KNOB_PRIMARY_R = 28;              // TONE, DRIVE
export const WH_KNOB_SECONDARY_R = 20;            // Secondary tape/character controls
export const WH_KNOB_MINI_R = 16;                 // Compact modulation controls
