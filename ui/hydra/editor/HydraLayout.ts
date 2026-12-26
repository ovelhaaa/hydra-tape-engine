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

// M3.1 Workflow & Overlay Hit Kinds (11..25)
export const HIT_KNOB_VALUE = 11;
export const HIT_AB_SLOT = 12;
export const HIT_AB_COPY = 13;
export const HIT_UNDO = 14;
export const HIT_REDO = 15;
export const HIT_LOCK_MIX = 16;
export const HIT_LOCK_TEMPO = 17;
export const HIT_PRESET_DISPLAY = 18;
export const HIT_SETTINGS_BTN = 19;
export const HIT_OVERLAY_BACKDROP = 20;
export const HIT_PRESET_ROW = 21;
export const HIT_PRESET_ACTION = 22;
export const HIT_PRESET_SEARCH = 23;
export const HIT_SCALE_OPTION = 24;
export const HIT_SETTINGS_TOGGLE = 25;
export const HIT_NUMERIC_FIELD = 26;

// Preset Browser action sub-codes (aux)
export const PRESET_ACT_SAVE = 1;
export const PRESET_ACT_SAVE_AS = 2;
export const PRESET_ACT_IMPORT = 3;
export const PRESET_ACT_EXPORT = 4;
export const PRESET_ACT_RENAME = 5;
export const PRESET_ACT_DELETE = 6;
export const PRESET_ACT_CONFIRM_DEL = 7;
export const PRESET_ACT_CANCEL_DEL = 8;
export const PRESET_ACT_COMMIT_TEXT = 9;
export const PRESET_ACT_CANCEL_TEXT = 10;
export const PRESET_ACT_CLOSE = 11;
export const PRESET_ACT_SCROLL_UP = 12;
export const PRESET_ACT_SCROLL_DOWN = 13;

// Top Header Bar
export const HEADER_X = 16;
export const HEADER_Y = 12;
export const HEADER_W = 1168;
export const HEADER_H = 66;

// M3.1 Machined Header Utility Bay (between Model HT-300 plate and Preset Bar)
export const UTIL_BAY_X = 468;
export const UTIL_BAY_Y = 26;
export const AB_A_X = 468;
export const AB_A_Y = 26;
export const AB_A_W = 30;
export const AB_A_H = 18;
export const AB_B_X = 500;
export const AB_B_Y = 26;
export const AB_B_W = 30;
export const AB_B_H = 18;
export const AB_COPY_X = 532;
export const AB_COPY_Y = 26;
export const AB_COPY_W = 48;
export const AB_COPY_H = 18;
export const UNDO_BTN_X = 468;
export const UNDO_BTN_Y = 46;
export const UNDO_BTN_W = 55;
export const UNDO_BTN_H = 18;
export const REDO_BTN_X = 525;
export const REDO_BTN_Y = 46;
export const REDO_BTN_W = 55;
export const REDO_BTN_H = 18;
export const SETTINGS_BTN_X = 586;
export const SETTINGS_BTN_Y = 26;
export const SETTINGS_BTN_W = 42;
export const SETTINGS_BTN_H = 38;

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

// Compact Preset Browser Overlay (inside 1200x760, anchored below Preset Bar)
export const BROWSER_X = 562;
export const BROWSER_Y = 70;
export const BROWSER_W = 430;
export const BROWSER_H = 466;

// Compact Settings & UI Scale Overlay (anchored below Settings key)
export const SETTINGS_MENU_X = 468;
export const SETTINGS_MENU_Y = 70;
export const SETTINGS_MENU_W = 248;
export const SETTINGS_MENU_H = 228;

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
