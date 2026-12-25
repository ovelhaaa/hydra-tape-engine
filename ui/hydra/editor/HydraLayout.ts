/**
 * HYDRA — Deterministic 1200x760 Faceplate Layout & Hit-Region Constants
 *
 * Pure geometric layout math with zero DOM/CSS dependencies.
 * All coordinates live in logical 1200x760 space and scale proportionally
 * via the Canvas 2D or future native VSTGUI renderer transform.
 */

export const HYDRA_LOGICAL_WIDTH = 1200;
export const HYDRA_LOGICAL_HEIGHT = 760;

// Hit region kinds
export const HIT_NONE = 0;
export const HIT_KNOB = 1;
export const HIT_TOGGLE = 2;
export const HIT_HEAD_BIT = 3;
export const HIT_TAP_BUTTON = 4;
export const HIT_PRESET_PREV = 5;
export const HIT_PRESET_NEXT = 6;
export const HIT_BYPASS_TOGGLE = 7;
export const HIT_TAB_SELECT = 8;
export const HIT_ENUM_OPTION = 9;
export const HIT_ANIM_TOGGLE = 10;

// Top Header Bar
export const HEADER_X = 16;
export const HEADER_Y = 12;
export const HEADER_W = 1168;
export const HEADER_H = 66;

export const PRESET_BAR_X = 636;
export const PRESET_BAR_Y = 26;
export const PRESET_BAR_W = 310;
export const PRESET_BAR_H = 38;
export const PRESET_STEP_W = 28;

export const DELAY_ENGAGE_X = 960;
export const DELAY_ENGAGE_Y = 26;
export const DELAY_ENGAGE_W = 104;
export const DELAY_ENGAGE_H = 38;

export const BYPASS_BTN_X = 1072;
export const BYPASS_BTN_Y = 26;
export const BYPASS_BTN_W = 100;
export const BYPASS_BTN_H = 38;

// Upper Mechanical Deck
export const TRANSPORT_X = 16;
export const TRANSPORT_Y = 90;
export const TRANSPORT_W = 760;
export const TRANSPORT_H = 266;

export const HEAD_CONSOLE_X = 790;
export const HEAD_CONSOLE_Y = 90;
export const HEAD_CONSOLE_W = 394;
export const HEAD_CONSOLE_H = 266;

// Lower Performance & Character Deck
export const PERF_PANEL_X = 16;
export const PERF_PANEL_Y = 368;
export const PERF_PANEL_W = 664;
export const PERF_PANEL_H = 376;

export const CHAR_PANEL_X = 694;
export const CHAR_PANEL_Y = 368;
export const CHAR_PANEL_W = 490;
export const CHAR_PANEL_H = 376;

// Tape Transport Reel, Roller & Head Geometry (authoritative working radii in logical px)
export const LEFT_REEL_CX = 166;
export const LEFT_REEL_CY = 198;
export const RIGHT_REEL_CX = 626;
export const RIGHT_REEL_CY = 198;
export const REEL_OUTER_R = 72;

export const SUPPLY_PACK_R = 56;
export const TAKEUP_PACK_R = 50;
export const LEFT_TENSION_ROLLER_R = 9.5;
export const RIGHT_TENSION_ROLLER_R = 9.5;
export const GUIDE_ROLLER_R = 5.5;
export const CAPSTAN_R = 5.5;
export const PINCH_ROLLER_R = 10.5;

export const PLAYHEAD_Y = 294;
export const PLAYHEAD_1_X = 356;
export const PLAYHEAD_2_X = 416;
export const PLAYHEAD_3_X = 476;
export const PLAYHEAD_HIT_W = 50;
export const PLAYHEAD_HIT_H = 54;
