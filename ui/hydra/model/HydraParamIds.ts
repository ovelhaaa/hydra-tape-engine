/**
 * HYDRA — Canonical Numeric Parameter IDs
 *
 * Exact 1:1 match with `enum hydra_dsp_param_id` in `include/hydra_dsp.h` (API v1.7, 38 IDs).
 * Never renumber these IDs; they bind directly to both Web AudioWorklet (`p_<id>`)
 * and native C++ / future VST3 processor parameter routing.
 */

export const HYDRA_PARAM_FLUTTER_DEPTH = 0;
export const HYDRA_PARAM_WOW_DEPTH = 1;
export const HYDRA_PARAM_DROPOUT = 2;
export const HYDRA_PARAM_DRIVE = 3;
export const HYDRA_PARAM_NOISE = 4;
export const HYDRA_PARAM_TAPE_SPEED = 5;
export const HYDRA_PARAM_TAPE_AGE = 6;
export const HYDRA_PARAM_HEAD_BUMP = 7;
export const HYDRA_PARAM_AZIMUTH = 8;
export const HYDRA_PARAM_FLUTTER_RATE = 9;
export const HYDRA_PARAM_WOW_RATE = 10;
export const HYDRA_PARAM_DELAY_ACTIVE = 11;
export const HYDRA_PARAM_DELAY_MS = 12;
export const HYDRA_PARAM_FEEDBACK = 13;
export const HYDRA_PARAM_DRY_WET = 14;
export const HYDRA_PARAM_DELAY_WET = 15;
export const HYDRA_PARAM_ACTIVE_HEADS = 16;
export const HYDRA_PARAM_BPM = 17;
export const HYDRA_PARAM_HEADS_MUSICAL = 18;
export const HYDRA_PARAM_GUITAR_FOCUS = 19;
export const HYDRA_PARAM_TONE = 20;
export const HYDRA_PARAM_PING_PONG = 21;
export const HYDRA_PARAM_FREEZE = 22;
export const HYDRA_PARAM_REVERSE = 23;
export const HYDRA_PARAM_REVERSE_SMEAR = 24;
export const HYDRA_PARAM_SPRING = 25;
export const HYDRA_PARAM_SPRING_DECAY = 26;
export const HYDRA_PARAM_SPRING_DAMPING = 27;
export const HYDRA_PARAM_SPRING_MIX = 28;
export const HYDRA_PARAM_RESET = 29;
export const HYDRA_PARAM_WARP_ACTIVE = 30;
export const HYDRA_PARAM_WARP_SPEED = 31;
export const HYDRA_PARAM_WARP_GRAIN_MS = 32;
export const HYDRA_PARAM_WARP_STEREO = 33;
export const HYDRA_PARAM_WARP_FEEDBACK = 34;
export const HYDRA_PARAM_WARP_MODE = 35;
export const HYDRA_PARAM_REVERSE_MODE = 36;
export const HYDRA_PARAM_REVERSE_DIVISION = 37;

export const HYDRA_PARAM_COUNT = 38;

export const HYDRA_HEAD_BIT_1 = 1;
export const HYDRA_HEAD_BIT_2 = 2;
export const HYDRA_HEAD_BIT_3 = 4;

export const HYDRA_TAB_ECHO = 0;
export const HYDRA_TAB_TAPE = 1;
export const HYDRA_TAB_REVERSE = 2;
export const HYDRA_TAB_WARP = 3;
export const HYDRA_TAB_SPRING = 4;
export const HYDRA_TAB_COUNT = 5;
