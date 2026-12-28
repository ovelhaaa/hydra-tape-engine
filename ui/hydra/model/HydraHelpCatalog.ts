/**
 * HYDRA — Centralized DSP-Verified Contextual Help Catalog (M3.3.2)
 *
 * Single source of truth for all parameter and control tooltip copy across
 * Web Canvas and Native VST3 VSTGUI. Every description is audited directly
 * against `dsp/core/tape_core.cpp`, `HydraEditorState.ts`, and
 * `plugins/vst3/source/HydraDspAdapter.cpp`.
 *
 * Strict invariants:
 * - Pure TypeScript, zero DOM/browser APIs, strict GeaStack-compilable.
 * - Pure 7-bit printable ASCII (codes 32..126, zero '?' artifacts).
 * - Zero DSP mutations or duplicated DSP math; reads live UI state only.
 */

import {
  HIT_AB_COPY,
  HIT_AB_SLOT,
  HIT_ANIM_TOGGLE,
  HIT_BYPASS_TOGGLE,
  HIT_ENUM_OPTION,
  HIT_HEAD_BIT,
  HIT_KNOB,
  HIT_KNOB_VALUE,
  HIT_LOCK_MIX,
  HIT_LOCK_TEMPO,
  HIT_PRESET_ACTION,
  HIT_PRESET_DISPLAY,
  HIT_PRESET_NEXT,
  HIT_PRESET_PREV,
  HIT_PRESET_ROW,
  HIT_PRESET_SEARCH,
  HIT_REDO,
  HIT_SCALE_OPTION,
  HIT_SETTINGS_BTN,
  HIT_SETTINGS_TOGGLE,
  HIT_TAB_SELECT,
  HIT_TAP_BUTTON,
  HIT_TOGGLE,
  HIT_UNDO,
  PRESET_ACT_CANCEL_DEL,
  PRESET_ACT_CANCEL_TEXT,
  PRESET_ACT_CLOSE,
  PRESET_ACT_COMMIT_TEXT,
  PRESET_ACT_CONFIRM_DEL,
  PRESET_ACT_DELETE,
  PRESET_ACT_EXPORT,
  PRESET_ACT_IMPORT,
  PRESET_ACT_RENAME,
  PRESET_ACT_SAVE,
  PRESET_ACT_SAVE_AS,
  PRESET_ACT_SCROLL_DOWN,
  PRESET_ACT_SCROLL_UP,
} from '../editor/HydraLayout';
import { HydraEditorState } from './HydraEditorState';
import {
  HYDRA_HEAD_BIT_1,
  HYDRA_HEAD_BIT_2,
  HYDRA_HEAD_BIT_3,
  HYDRA_PARAM_ACTIVE_HEADS,
  HYDRA_PARAM_AZIMUTH,
  HYDRA_PARAM_BPM,
  HYDRA_PARAM_COUNT,
  HYDRA_PARAM_DELAY_ACTIVE,
  HYDRA_PARAM_DELAY_MS,
  HYDRA_PARAM_DELAY_WET,
  HYDRA_PARAM_DRIVE,
  HYDRA_PARAM_DROPOUT,
  HYDRA_PARAM_DRY_WET,
  HYDRA_PARAM_FEEDBACK,
  HYDRA_PARAM_FLUTTER_DEPTH,
  HYDRA_PARAM_FLUTTER_RATE,
  HYDRA_PARAM_FREEZE,
  HYDRA_PARAM_GUITAR_FOCUS,
  HYDRA_PARAM_HEAD_BUMP,
  HYDRA_PARAM_HEADS_MUSICAL,
  HYDRA_PARAM_NOISE,
  HYDRA_PARAM_PING_PONG,
  HYDRA_PARAM_RESET,
  HYDRA_PARAM_REVERSE,
  HYDRA_PARAM_REVERSE_DIVISION,
  HYDRA_PARAM_REVERSE_MODE,
  HYDRA_PARAM_REVERSE_SMEAR,
  HYDRA_PARAM_SPRING,
  HYDRA_PARAM_SPRING_DAMPING,
  HYDRA_PARAM_SPRING_DECAY,
  HYDRA_PARAM_SPRING_MIX,
  HYDRA_PARAM_TAPE_AGE,
  HYDRA_PARAM_TAPE_SPEED,
  HYDRA_PARAM_TONE,
  HYDRA_PARAM_WARP_ACTIVE,
  HYDRA_PARAM_WARP_FEEDBACK,
  HYDRA_PARAM_WARP_GRAIN_MS,
  HYDRA_PARAM_WARP_MODE,
  HYDRA_PARAM_WARP_SPEED,
  HYDRA_PARAM_WARP_STEREO,
  HYDRA_PARAM_WOW_DEPTH,
  HYDRA_PARAM_WOW_RATE,
  HYDRA_TAB_ECHO,
  HYDRA_TAB_REVERSE,
  HYDRA_TAB_SPRING,
  HYDRA_TAB_TAPE,
  HYDRA_TAB_WARP,
} from './HydraParamIds';

export class HydraHelpEntry {
  public id: string = '';
  public title: string = '';
  public body: string = '';
  public hasHelp: number = 0;
}

export class HydraParamHelpDescriptor {
  public readonly paramId: number;
  public readonly stableId: string;
  public readonly title: string;
  public readonly defaultBody: string;

  constructor(paramId: number, stableId: string, title: string, defaultBody: string) {
    this.paramId = paramId;
    this.stableId = stableId;
    this.title = title;
    this.defaultBody = defaultBody;
  }
}

function buildHydraParamHelpCatalog(): HydraParamHelpDescriptor[] {
  const list: HydraParamHelpDescriptor[] = [
    new HydraParamHelpDescriptor(
      HYDRA_PARAM_FLUTTER_DEPTH,
      'param.flutterDepth',
      'FLUTTER',
      'Adds fast pitch shimmer simulating high-frequency tape transport vibration.'
    ),
    new HydraParamHelpDescriptor(
      HYDRA_PARAM_WOW_DEPTH,
      'param.wowDepth',
      'WOW',
      'Adds slow pitch drift simulating uneven capstan and reel motion.'
    ),
    new HydraParamHelpDescriptor(
      HYDRA_PARAM_DROPOUT,
      'param.dropoutSeverity',
      'DROPOUT',
      'Simulates brief random tape-contact losses with momentary level dips and high-frequency dulling.'
    ),
    new HydraParamHelpDescriptor(
      HYDRA_PARAM_DRIVE,
      'param.drive',
      'DRIVE',
      'Sets the tape record level and pushes magnetic saturation for harmonic warmth and compression.'
    ),
    new HydraParamHelpDescriptor(
      HYDRA_PARAM_NOISE,
      'param.noise',
      'HISS',
      'Controls simulated analog tape noise, subtly ducked by incoming audio.'
    ),
    new HydraParamHelpDescriptor(
      HYDRA_PARAM_TAPE_SPEED,
      'param.tapeSpeed',
      'SPEED',
      'Adjusts virtual tape speed, shifting high-frequency bandwidth, head-bump frequency, and reel speed.'
    ),
    new HydraParamHelpDescriptor(
      HYDRA_PARAM_TAPE_AGE,
      'param.tapeAge',
      'AGE',
      'Increases oxide wear, high-frequency rolloff, magnetic hysteresis, and feedback dispersion.'
    ),
    new HydraParamHelpDescriptor(
      HYDRA_PARAM_HEAD_BUMP,
      'param.headBumpAmount',
      'HEAD BUMP',
      'Boosts the low-frequency playback head resonance (60-200 Hz, shifting with Tape Speed).'
    ),
    new HydraParamHelpDescriptor(
      HYDRA_PARAM_AZIMUTH,
      'param.azimuthError',
      'AZIMUTH',
      'Adds slowly drifting phase shift simulating tape head azimuth misalignment.'
    ),
    new HydraParamHelpDescriptor(
      HYDRA_PARAM_FLUTTER_RATE,
      'param.flutterRate',
      'FLUT RATE',
      'Sets the speed (0.1-20.0 Hz) of the fast flutter modulation.'
    ),
    new HydraParamHelpDescriptor(
      HYDRA_PARAM_WOW_RATE,
      'param.wowRate',
      'WOW RATE',
      'Sets the speed (0.1-5.0 Hz) of the slow wow pitch drift.'
    ),
    new HydraParamHelpDescriptor(
      HYDRA_PARAM_DELAY_ACTIVE,
      'param.delayActive',
      'ECHO RELAY',
      'Switches the echo path on or off while keeping short tape coloration available when Warp is off.'
    ),
    new HydraParamHelpDescriptor(
      HYDRA_PARAM_DELAY_MS,
      'param.delayTimeMs',
      'TIME',
      'Sets the base delay time (10-2000 ms) between the input sound and its echoes.'
    ),
    new HydraParamHelpDescriptor(
      HYDRA_PARAM_FEEDBACK,
      'param.feedback',
      'FEEDBACK',
      'Feeds echoes back into the tape, controlling how long they repeat.'
    ),
    new HydraParamHelpDescriptor(
      HYDRA_PARAM_DRY_WET,
      'param.dryWet',
      'TAPE MIX',
      'Blends the dry signal with magnetic tape texture. Echo level is controlled separately.'
    ),
    new HydraParamHelpDescriptor(
      HYDRA_PARAM_DELAY_WET,
      'param.delayWet',
      'ECHO LVL',
      'Sets the volume of the echoes independently of Tape Mix.'
    ),
    new HydraParamHelpDescriptor(
      HYDRA_PARAM_ACTIVE_HEADS,
      'param.activeHeads',
      'PLAYBACK HEADS',
      'Selects any combination of the three playback heads (H1, H2, H3). At least one head stays active.'
    ),
    new HydraParamHelpDescriptor(
      HYDRA_PARAM_BPM,
      'param.bpm',
      'BPM',
      'Sets the tempo reference (30-300 BPM) for Musical Grid Sync and Rhythmic Reverse.'
    ),
    new HydraParamHelpDescriptor(
      HYDRA_PARAM_HEADS_MUSICAL,
      'param.headsMusical',
      'MUSICAL GRID SYNC',
      'Switches playback heads from TIME ratios (33%/66%/100%) to BPM divisions (1/8T, 1/8., 1/4).'
    ),
    new HydraParamHelpDescriptor(
      HYDRA_PARAM_GUITAR_FOCUS,
      'param.guitarFocus',
      'GUITAR FOCUS',
      'Band-limits the tape input (150 Hz-5 kHz) so echoes sit cleanly behind guitar and midrange sources.'
    ),
    new HydraParamHelpDescriptor(
      HYDRA_PARAM_TONE,
      'param.tone',
      'TONE',
      'Shapes the high-frequency playback response of the tape, from warm and dark to open.'
    ),
    new HydraParamHelpDescriptor(
      HYDRA_PARAM_PING_PONG,
      'param.pingPong',
      'PING-PONG',
      'Cross-feeds left and right feedback channels so echoes alternate across the stereo field.'
    ),
    new HydraParamHelpDescriptor(
      HYDRA_PARAM_FREEZE,
      'param.freeze',
      'FREEZE',
      'Halts recording into the tape buffer so captured audio loops continuously while dry input plays.'
    ),
    new HydraParamHelpDescriptor(
      HYDRA_PARAM_REVERSE,
      'param.reverse',
      'REVERSE',
      'Plays delayed echoes backwards in crossfaded reverse windows.'
    ),
    new HydraParamHelpDescriptor(
      HYDRA_PARAM_REVERSE_SMEAR,
      'param.reverseSmear',
      'PITCH SMEAR',
      'Adds allpass diffusion during Reverse playback to soften slice transitions into smooth swells.'
    ),
    new HydraParamHelpDescriptor(
      HYDRA_PARAM_SPRING,
      'param.spring',
      'SPRING REVERB',
      'Engages the post-tape metallic spring reverb tank.'
    ),
    new HydraParamHelpDescriptor(
      HYDRA_PARAM_SPRING_DECAY,
      'param.springDecay',
      'DECAY',
      'Controls spring reverb tail length and active tank diffusion stages.'
    ),
    new HydraParamHelpDescriptor(
      HYDRA_PARAM_SPRING_DAMPING,
      'param.springDamping',
      'DAMPING',
      'Shapes the spring tank high-frequency cutoff (1.5-4.5 kHz) from dark and damped to bright.'
    ),
    new HydraParamHelpDescriptor(
      HYDRA_PARAM_SPRING_MIX,
      'param.springMix',
      'SPG MIX',
      'Blends the post-tape signal with the spring reverb output.'
    ),
    new HydraParamHelpDescriptor(
      HYDRA_PARAM_RESET,
      'param.reset',
      'CLEAR TAPE BUFFER',
      'Clears the tape delay line and spring reverb buffers to silence lingering repeats.'
    ),
    new HydraParamHelpDescriptor(
      HYDRA_PARAM_WARP_ACTIVE,
      'param.warpActive',
      'WARP',
      'Engages granular pitch/time-scanning playback. Overrides Reverse and suppresses short Tape Mix texture.'
    ),
    new HydraParamHelpDescriptor(
      HYDRA_PARAM_WARP_SPEED,
      'param.warpSpeed',
      'WRP SPD',
      'Sets the Warp grain scanning rate (0.00x-2.00x), shifting pitch and playback motion.'
    ),
    new HydraParamHelpDescriptor(
      HYDRA_PARAM_WARP_GRAIN_MS,
      'param.warpGrainMs',
      'GRAIN',
      'Sets the Warp grain size (20-400 ms), from tight granular texture to smooth washes.'
    ),
    new HydraParamHelpDescriptor(
      HYDRA_PARAM_WARP_STEREO,
      'param.warpStereo',
      'STEREO',
      'Offsets left and right Warp grain phases (0-100%) to widen the stereo image.'
    ),
    new HydraParamHelpDescriptor(
      HYDRA_PARAM_WARP_FEEDBACK,
      'param.warpFeedback',
      'WRP FB',
      'Feeds band-limited Warp output back into the loop for cascading pitch trails.'
    ),
    new HydraParamHelpDescriptor(
      HYDRA_PARAM_WARP_MODE,
      'param.warpMode',
      'WARP MODE',
      'Selects single or dual Warp taps with smooth interpolation or stepped raw reads.'
    ),
    new HydraParamHelpDescriptor(
      HYDRA_PARAM_REVERSE_MODE,
      'param.reverseMode',
      'TIMING MODE',
      'Selects Rhythmic (BPM-synced), Free Time (TIME knob), or Legacy single-head Reverse timing.'
    ),
    new HydraParamHelpDescriptor(
      HYDRA_PARAM_REVERSE_DIVISION,
      'param.reverseDivision',
      'DIVISION',
      'Sets the musical note division for Reverse windows when Timing Mode is Rhythmic.'
    ),
  ];
  return list;
}

export const HYDRA_PARAM_HELP_CATALOG: HydraParamHelpDescriptor[] = buildHydraParamHelpCatalog();

export function getHydraParamHelpDescriptor(paramId: number): HydraParamHelpDescriptor | null {
  const id = paramId | 0;
  if (id < 0 || id >= HYDRA_PARAM_COUNT) return null;
  return HYDRA_PARAM_HELP_CATALOG[id];
}

function setHelp(out: HydraHelpEntry, id: string, title: string, body: string): number {
  out.id = id;
  out.title = title;
  out.body = body;
  out.hasHelp = 1;
  return 1;
}

function clearHelp(out: HydraHelpEntry): number {
  out.id = '';
  out.title = '';
  out.body = '';
  out.hasHelp = 0;
  return 0;
}

function resolveParamHelp(state: HydraEditorState, paramId: number, out: HydraHelpEntry): number {
  const desc = getHydraParamHelpDescriptor(paramId);
  if (!desc) return clearHelp(out);

  const delayOn = state.getParam(HYDRA_PARAM_DELAY_ACTIVE) >= 0.5;
  const warpOn = state.getParam(HYDRA_PARAM_WARP_ACTIVE) >= 0.5;
  const reverseOn = state.getParam(HYDRA_PARAM_REVERSE) >= 0.5;
  const reverseMode = Math.round(state.getParam(HYDRA_PARAM_REVERSE_MODE));
  const gridSyncOn = state.getParam(HYDRA_PARAM_HEADS_MUSICAL) >= 0.5;
  const freezeOn = state.getParam(HYDRA_PARAM_FREEZE) >= 0.5;
  const springOn = state.getParam(HYDRA_PARAM_SPRING) >= 0.5;

  if (paramId === HYDRA_PARAM_DRY_WET) {
    if (warpOn) {
      return setHelp(
        out,
        desc.stableId,
        desc.title,
        'Controls the dry signal level. Warp suppresses the short tape texture path.'
      );
    }
    return setHelp(out, desc.stableId, desc.title, desc.defaultBody);
  }

  if (paramId === HYDRA_PARAM_DELAY_WET) {
    if (!delayOn) {
      return setHelp(
        out,
        desc.stableId,
        desc.title,
        'Sets the echo output level. Enable Echo Relay to hear the repeats.'
      );
    }
    return setHelp(out, desc.stableId, desc.title, desc.defaultBody);
  }

  if (paramId === HYDRA_PARAM_DELAY_MS) {
    if (!delayOn) {
      return setHelp(
        out,
        desc.stableId,
        desc.title,
        'Sets the base delay time (10-2000 ms). Enable Echo Relay to hear echoes.'
      );
    }
    if (warpOn) {
      return setHelp(
        out,
        desc.stableId,
        desc.title,
        'Warp is active: Grain and Warp Speed control timing instead of standard delay Time.'
      );
    }
    if (reverseOn && reverseMode === 0) {
      return setHelp(
        out,
        desc.stableId,
        desc.title,
        'Reverse Rhythmic mode follows BPM and Division instead of delay Time.'
      );
    }
    if (reverseOn && reverseMode === 1) {
      return setHelp(
        out,
        desc.stableId,
        desc.title,
        'Sets the free-running Reverse slice length (10-2000 ms).'
      );
    }
    if (gridSyncOn) {
      return setHelp(
        out,
        desc.stableId,
        desc.title,
        'Musical Grid Sync is active: playback heads follow BPM divisions instead of Time.'
      );
    }
    return setHelp(out, desc.stableId, desc.title, desc.defaultBody);
  }

  if (paramId === HYDRA_PARAM_FEEDBACK) {
    if (warpOn && freezeOn) {
      return setHelp(
        out,
        desc.stableId,
        desc.title,
        'Freeze pauses tape writes, and Warp uses Warp Feedback (WRP FB) instead of standard Feedback.'
      );
    }
    if (warpOn && !delayOn) {
      return setHelp(
        out,
        desc.stableId,
        desc.title,
        'Warp uses Warp Feedback (WRP FB) instead of standard Feedback. Turn on Echo Relay to hear Warp.'
      );
    }
    if (warpOn) {
      return setHelp(
        out,
        desc.stableId,
        desc.title,
        'Warp is active: use Warp Feedback (WRP FB) to control repeats in Warp mode.'
      );
    }
    if (freezeOn && !delayOn) {
      return setHelp(
        out,
        desc.stableId,
        desc.title,
        'Freeze pauses tape writes, and Echo Relay is off. Turn on Echo Relay to hear frozen audio.'
      );
    }
    if (freezeOn) {
      return setHelp(
        out,
        desc.stableId,
        desc.title,
        'Freeze is active: tape buffer recording and feedback writes are paused until Freeze is turned off.'
      );
    }
    if (!delayOn) {
      return setHelp(
        out,
        desc.stableId,
        desc.title,
        'Controls echo regeneration. Turn on Echo Relay to engage the feedback loop.'
      );
    }
    return setHelp(out, desc.stableId, desc.title, desc.defaultBody);
  }

  if (paramId === HYDRA_PARAM_BPM) {
    if (state.tapStatus === 2) {
      return setHelp(
        out,
        desc.stableId,
        desc.title,
        'Tempo is locked to Tap Tempo (30-300 BPM). Adjust BPM or tap again to update.'
      );
    }
    if (state.transportPlaying !== 0) {
      return setHelp(
        out,
        desc.stableId,
        desc.title,
        'Following host DAW tempo during playback. Manual edits apply until host tempo changes.'
      );
    }
    if (gridSyncOn || (reverseOn && reverseMode === 0)) {
      return setHelp(
        out,
        desc.stableId,
        desc.title,
        'Manual tempo (30-300 BPM) driving active sync while host DAW transport is stopped.'
      );
    }
    return setHelp(out, desc.stableId, desc.title, desc.defaultBody);
  }

  if (paramId === HYDRA_PARAM_FREEZE) {
    if (freezeOn && !delayOn) {
      return setHelp(
        out,
        desc.stableId,
        desc.title,
        'Active: tape recording is paused. Turn on Echo Relay to hear the frozen loop.'
      );
    }
    if (freezeOn) {
      return setHelp(
        out,
        desc.stableId,
        desc.title,
        'Active: recording and feedback writes are paused while captured tape audio loops.'
      );
    }
    if (!delayOn) {
      return setHelp(
        out,
        desc.stableId,
        desc.title,
        'Holds the captured tape buffer in a loop. Turn on Echo Relay to hear frozen repeats.'
      );
    }
    return setHelp(out, desc.stableId, desc.title, desc.defaultBody);
  }

  if (paramId === HYDRA_PARAM_PING_PONG) {
    if (freezeOn) {
      return setHelp(
        out,
        desc.stableId,
        desc.title,
        'Alternates feedback left and right. Tape recording is paused while Freeze is active.'
      );
    }
    if (!delayOn) {
      return setHelp(
        out,
        desc.stableId,
        desc.title,
        'Alternates echoes between left and right channels when Echo Relay is enabled.'
      );
    }
    return setHelp(out, desc.stableId, desc.title, desc.defaultBody);
  }

  if (paramId === HYDRA_PARAM_REVERSE) {
    if (warpOn) {
      return setHelp(
        out,
        desc.stableId,
        desc.title,
        'Overridden while Warp is active. Turn off Warp to hear Reverse playback.'
      );
    }
    if (reverseOn && !delayOn) {
      return setHelp(
        out,
        desc.stableId,
        desc.title,
        'Reverse is enabled. Turn on Echo Relay to hear the reversed echoes.'
      );
    }
    if (!delayOn) {
      return setHelp(
        out,
        desc.stableId,
        desc.title,
        'Plays delayed echoes backwards. Turn on Echo Relay to hear Reverse echoes.'
      );
    }
    return setHelp(out, desc.stableId, desc.title, desc.defaultBody);
  }

  if (paramId === HYDRA_PARAM_REVERSE_SMEAR) {
    if (warpOn) {
      return setHelp(
        out,
        desc.stableId,
        desc.title,
        'Reverse is overridden while Warp is active. Turn off Warp to hear Pitch Smear.'
      );
    }
    if (reverseOn && !delayOn) {
      return setHelp(
        out,
        desc.stableId,
        desc.title,
        'Reverse is enabled. Turn on Echo Relay to hear Pitch Smear.'
      );
    }
    if (!reverseOn && !delayOn) {
      return setHelp(
        out,
        desc.stableId,
        desc.title,
        'Adds allpass diffusion during Reverse playback. Enable Reverse and Echo Relay to hear it.'
      );
    }
    if (!reverseOn) {
      return setHelp(
        out,
        desc.stableId,
        desc.title,
        'Adds allpass diffusion during Reverse playback. Enable Reverse to hear it.'
      );
    }
    return setHelp(out, desc.stableId, desc.title, desc.defaultBody);
  }

  if (paramId === HYDRA_PARAM_WARP_ACTIVE) {
    if (warpOn && !delayOn) {
      return setHelp(
        out,
        desc.stableId,
        desc.title,
        'Warp is enabled and suppresses short Tape Mix texture. Turn on Echo Relay to hear the warped echoes.'
      );
    }
    if (!delayOn) {
      return setHelp(
        out,
        desc.stableId,
        desc.title,
        'Engages granular Warp playback and suppresses Tape Mix texture. Turn on Echo Relay to hear warped echoes.'
      );
    }
    return setHelp(out, desc.stableId, desc.title, desc.defaultBody);
  }

  if (paramId === HYDRA_PARAM_WARP_FEEDBACK) {
    if (freezeOn && warpOn && !delayOn) {
      return setHelp(
        out,
        desc.stableId,
        desc.title,
        'Freeze pauses Warp feedback writes, and Echo Relay is off. Turn on Echo Relay to hear frozen audio.'
      );
    }
    if (freezeOn) {
      return setHelp(
        out,
        desc.stableId,
        desc.title,
        'Freeze is active: Warp feedback writes are paused until Freeze is turned off.'
      );
    }
    if (warpOn && !delayOn) {
      return setHelp(
        out,
        desc.stableId,
        desc.title,
        'Warp is enabled. Turn on Echo Relay to hear Warp feedback trails.'
      );
    }
    if (!warpOn && !delayOn) {
      return setHelp(
        out,
        desc.stableId,
        desc.title,
        'Controls Warp loop feedback for cascading pitch trails. Enable Warp and Echo Relay to hear it.'
      );
    }
    if (!warpOn) {
      return setHelp(
        out,
        desc.stableId,
        desc.title,
        'Controls Warp loop feedback for cascading pitch trails. Enable Warp to hear it.'
      );
    }
    return setHelp(out, desc.stableId, desc.title, desc.defaultBody);
  }

  if (
    paramId === HYDRA_PARAM_WARP_SPEED ||
    paramId === HYDRA_PARAM_WARP_GRAIN_MS ||
    paramId === HYDRA_PARAM_WARP_STEREO
  ) {
    if (warpOn && !delayOn) {
      return setHelp(
        out,
        desc.stableId,
        desc.title,
        desc.defaultBody + ' Warp is enabled. Turn on Echo Relay to hear this control.'
      );
    }
    if (!warpOn && !delayOn) {
      return setHelp(
        out,
        desc.stableId,
        desc.title,
        desc.defaultBody + ' Enable Warp and Echo Relay to hear this control.'
      );
    }
    if (!warpOn) {
      return setHelp(
        out,
        desc.stableId,
        desc.title,
        desc.defaultBody + ' Enable Warp to hear this control.'
      );
    }
    return setHelp(out, desc.stableId, desc.title, desc.defaultBody);
  }

  if (
    (paramId === HYDRA_PARAM_SPRING_DECAY ||
      paramId === HYDRA_PARAM_SPRING_DAMPING ||
      paramId === HYDRA_PARAM_SPRING_MIX) &&
    !springOn
  ) {
    return setHelp(
      out,
      desc.stableId,
      desc.title,
      desc.defaultBody + ' Enable Spring Reverb to hear it.'
    );
  }

  return setHelp(out, desc.stableId, desc.title, desc.defaultBody);
}

/**
 * Resolves the active contextual help entry for any interactive hit region.
 * Returns 1 when a help entry exists for the target, 0 otherwise.
 */
export function resolveHydraHelp(
  state: HydraEditorState,
  kind: number,
  targetId: number,
  aux: number,
  out: HydraHelpEntry
): number {
  if (kind === HIT_KNOB || kind === HIT_KNOB_VALUE || kind === HIT_TOGGLE) {
    return resolveParamHelp(state, targetId, out);
  }

  if (kind === HIT_HEAD_BIT) {
    const warpOn = state.getParam(HYDRA_PARAM_WARP_ACTIVE) >= 0.5;
    const gridSyncOn = state.getParam(HYDRA_PARAM_HEADS_MUSICAL) >= 0.5;
    const delayOn = state.getParam(HYDRA_PARAM_DELAY_ACTIVE) >= 0.5;
    let headLabel = 'HEAD 1';
    let freeRatio = '33% of Time';
    let gridDiv = '1/8T triplet';
    let stable = 'head.1';
    if (aux === HYDRA_HEAD_BIT_2) {
      headLabel = 'HEAD 2';
      freeRatio = '66% of Time';
      gridDiv = '1/8. dotted eighth';
      stable = 'head.2';
    } else if (aux === HYDRA_HEAD_BIT_3) {
      headLabel = 'HEAD 3';
      freeRatio = '100% of Time';
      gridDiv = '1/4 quarter note';
      stable = 'head.3';
    } else if (aux !== HYDRA_HEAD_BIT_1) {
      return clearHelp(out);
    }

    if (warpOn) {
      return setHelp(
        out,
        stable,
        headLabel,
        'Standard playback heads are bypassed while Warp is active.'
      );
    }
    if (!delayOn) {
      return setHelp(
        out,
        stable,
        headLabel,
        'Toggles playback ' + headLabel + '. Enable Echo Relay to hear the multi-head echoes.'
      );
    }
    if (gridSyncOn) {
      return setHelp(
        out,
        stable,
        headLabel,
        'Toggles ' + headLabel + ' (' + gridDiv + ' in Grid Sync). At least one head stays active.'
      );
    }
    return setHelp(
      out,
      stable,
      headLabel,
      'Toggles ' + headLabel + ' (' + freeRatio + '). Combine heads for rhythmic multi-tap echoes.'
    );
  }

  if (kind === HIT_ENUM_OPTION) {
    const delayOn = state.getParam(HYDRA_PARAM_DELAY_ACTIVE) >= 0.5;
    const warpOn = state.getParam(HYDRA_PARAM_WARP_ACTIVE) >= 0.5;
    const reverseOn = state.getParam(HYDRA_PARAM_REVERSE) >= 0.5;

    if (targetId === HYDRA_PARAM_REVERSE_MODE) {
      let id = 'enum.reverseMode.2';
      let title = 'LEGACY REVERSE';
      let body = 'Uses classic single-head reverse playback following Head 3 timing.';
      if (aux === 0) {
        id = 'enum.reverseMode.0';
        title = 'RHYTHMIC REVERSE';
        body = 'Locks Reverse slice length to BPM and the selected musical Division.';
      } else if (aux === 1) {
        id = 'enum.reverseMode.1';
        title = 'FREE TIME REVERSE';
        body = 'Sets Reverse slice length directly from the TIME knob (10-2000 ms).';
      }
      if (warpOn) {
        body = body + ' Reverse is overridden while Warp is active.';
      } else if (reverseOn && !delayOn) {
        body = body + ' Turn on Echo Relay to hear Reverse.';
      }
      return setHelp(out, id, title, body);
    }
    if (targetId === HYDRA_PARAM_REVERSE_DIVISION) {
      const reverseMode = Math.round(state.getParam(HYDRA_PARAM_REVERSE_MODE));
      let body =
        reverseMode !== 0
          ? 'Selects the musical note division used when Reverse Timing Mode is set to Rhythmic.'
          : 'Sets the musical note division for Reverse windows synced to BPM.';
      if (warpOn) {
        body = body + ' Reverse is overridden while Warp is active.';
      } else if (reverseOn && !delayOn) {
        body = body + ' Turn on Echo Relay to hear Reverse.';
      }
      return setHelp(out, 'param.reverseDivision', 'REVERSE DIVISION', body);
    }
    if (targetId === HYDRA_PARAM_WARP_MODE) {
      let id = 'enum.warpMode.3';
      let title = '2-TAP RAW';
      let body = 'Dual Warp taps with stepped integer reads for coarse granular shimmer.';
      if (aux === 0) {
        id = 'enum.warpMode.0';
        title = '2-TAP SMOOTH';
        body = 'Dual crossfaded Warp taps with smooth interpolation for lush pitch textures.';
      } else if (aux === 1) {
        id = 'enum.warpMode.1';
        title = '1-TAP SMOOTH';
        body = 'Single de-clicked Warp tap with smooth interpolation and rhythmic grain stepping.';
      } else if (aux === 2) {
        id = 'enum.warpMode.2';
        title = '1-TAP RAW';
        body = 'Single Warp tap with stepped integer reads for gritty lo-fi artifacts.';
      }
      if (warpOn && !delayOn) {
        body = body + ' Warp is enabled. Turn on Echo Relay to hear it.';
      } else if (!warpOn && !delayOn) {
        body = body + ' Enable Warp and Echo Relay to hear it.';
      } else if (!warpOn) {
        body = body + ' Enable Warp to hear it.';
      }
      return setHelp(out, id, title, body);
    }
    return resolveParamHelp(state, targetId, out);
  }

  if (kind === HIT_TAP_BUTTON) {
    return setHelp(
      out,
      'ui.tapTempo',
      'TAP TEMPO',
      'Tap repeatedly to set the delay tempo (30-300 BPM).'
    );
  }

  if (kind === HIT_BYPASS_TOGGLE) {
    return setHelp(
      out,
      'ui.bypass',
      'BYPASS',
      'Engages a clickless 10 ms global bypass routing the dry input straight to the output.'
    );
  }

  if (kind === HIT_ANIM_TOGGLE) {
    return setHelp(
      out,
      'ui.reelsToggle',
      'TAPE ANIMATION',
      'Pauses or resumes visual tape reel movement without affecting audio processing.'
    );
  }

  if (kind === HIT_LOCK_MIX) {
    if (state.mixLock !== 0) {
      return setHelp(
        out,
        'ui.mixLock',
        'TAPE MIX LOCK',
        'Locked: Tape Mix stays unchanged when switching presets. Click to unlock.'
      );
    }
    return setHelp(
      out,
      'ui.mixLock',
      'TAPE MIX LOCK',
      'Preserves your Tape Mix setting when switching Factory or User presets.'
    );
  }

  if (kind === HIT_LOCK_TEMPO) {
    if (state.tempoLock !== 0) {
      return setHelp(
        out,
        'ui.tempoLock',
        'TEMPO LOCK',
        'Locked: BPM, Grid Sync, and Reverse Division stay unchanged on preset recall.'
      );
    }
    return setHelp(
      out,
      'ui.tempoLock',
      'TEMPO LOCK',
      'Preserves BPM, Musical Grid Sync, and Reverse Division when switching presets.'
    );
  }

  if (kind === HIT_AB_SLOT) {
    if (targetId === 0) {
      return setHelp(
        out,
        'ui.abSlotA',
        'SLOT A',
        'Switches to comparison snapshot A for instant A/B auditioning.'
      );
    }
    return setHelp(
      out,
      'ui.abSlotB',
      'SLOT B',
      'Switches to comparison snapshot B for instant A/B auditioning.'
    );
  }

  if (kind === HIT_AB_COPY) {
    return setHelp(
      out,
      'ui.abCopy',
      state.activeSlot === 0 ? 'COPY A TO B' : 'COPY B TO A',
      'Copies all current settings from the active slot into the inactive comparison slot.'
    );
  }

  if (kind === HIT_UNDO) {
    return setHelp(
      out,
      'ui.undo',
      'UNDO',
      'Reverts the last parameter, preset, or A/B edit (Ctrl+Z).'
    );
  }

  if (kind === HIT_REDO) {
    return setHelp(
      out,
      'ui.redo',
      'REDO',
      'Re-applies the last undone edit (Ctrl+Y or Ctrl+Shift+Z).'
    );
  }

  if (kind === HIT_SETTINGS_BTN) {
    return setHelp(
      out,
      'ui.settings',
      'PREFERENCES & SCALE',
      'Opens UI zoom (75%-150%), preset recall locks, tape animation, and contextual help.'
    );
  }

  if (kind === HIT_PRESET_PREV) {
    return setHelp(
      out,
      'ui.presetPrev',
      'PREVIOUS PRESET',
      'Loads the previous Factory or User preset.'
    );
  }

  if (kind === HIT_PRESET_NEXT) {
    return setHelp(
      out,
      'ui.presetNext',
      'NEXT PRESET',
      'Loads the next Factory or User preset.'
    );
  }

  if (kind === HIT_PRESET_DISPLAY) {
    return setHelp(
      out,
      'ui.presetBrowser',
      'PRESET LIBRARY',
      'Opens the preset browser to search, save, rename, delete, import, or export presets.'
    );
  }

  if (kind === HIT_TAB_SELECT) {
    if (aux === HYDRA_TAB_ECHO) {
      return setHelp(
        out,
        'ui.tab.echo',
        'ECHO SECTION',
        'Shows Echo Relay, Guitar Focus, and head alignment controls. Tabs never disable other stages.'
      );
    }
    if (aux === HYDRA_TAB_TAPE) {
      return setHelp(
        out,
        'ui.tab.tape',
        'TAPE SECTION',
        'Shows Wow, Flutter, Dropout, Head Bump, and Azimuth mechanical tape controls.'
      );
    }
    if (aux === HYDRA_TAB_REVERSE) {
      return setHelp(
        out,
        'ui.tab.reverse',
        'REVERSE SECTION',
        'Shows Reverse playback, Pitch Smear, timing mode, and rhythmic division controls.'
      );
    }
    if (aux === HYDRA_TAB_WARP) {
      return setHelp(
        out,
        'ui.tab.warp',
        'WARP SECTION',
        'Shows granular Warp mode, scan speed, grain size, stereo spread, and Warp feedback.'
      );
    }
    if (aux === HYDRA_TAB_SPRING) {
      return setHelp(
        out,
        'ui.tab.spring',
        'SPRING SECTION',
        'Shows the post-tape Spring Reverb toggle, Decay, Damping, and Spring Mix controls.'
      );
    }
  }

  if (kind === HIT_SCALE_OPTION) {
    return setHelp(
      out,
      'ui.scale',
      'UI SCALE ' + String(targetId) + '%',
      'Resizes the editor interface to ' + String(targetId) + '% and saves your preference.'
    );
  }

  if (kind === HIT_SETTINGS_TOGGLE) {
    if (targetId === 0) {
      return setHelp(
        out,
        'ui.pref.mixLock',
        'TAPE MIX LOCK',
        'Preserves Tape Mix when recalling presets. Saved as a global user preference.'
      );
    }
    if (targetId === 1) {
      return setHelp(
        out,
        'ui.pref.tempoLock',
        'TEMPO LOCK',
        'Preserves BPM, Musical Grid Sync, and Reverse Division when recalling presets.'
      );
    }
    if (targetId === 2) {
      return setHelp(
        out,
        'ui.pref.animation',
        'TAPE ANIMATION',
        'Enables or pauses visual reel and tape transport motion without affecting audio.'
      );
    }
    if (targetId === 3) {
      return setHelp(
        out,
        'ui.pref.contextualHelp',
        'CONTEXTUAL HELP',
        'Shows or hides hover help tooltips across the interface. Saved in user preferences.'
      );
    }
  }

  if (kind === HIT_PRESET_SEARCH) {
    return setHelp(
      out,
      'ui.browser.search',
      'FILTER PRESETS',
      'Type to filter Factory and User presets by name or category.'
    );
  }

  if (kind === HIT_PRESET_ROW) {
    if (aux === 0) {
      return setHelp(
        out,
        'ui.browser.factoryRow',
        'FACTORY PRESET',
        'Loads this factory preset while respecting active parameter locks.'
      );
    }
    if (aux === 1) {
      return setHelp(
        out,
        'ui.browser.userRow',
        'USER PRESET',
        'Loads this saved user preset while respecting active parameter locks.'
      );
    }
    return clearHelp(out);
  }

  if (kind === HIT_PRESET_ACTION) {
    if (aux === PRESET_ACT_SAVE) {
      return setHelp(
        out,
        'ui.browser.save',
        'SAVE PRESET',
        'Overwrites the active User preset, or prompts Save As when editing a Factory preset.'
      );
    }
    if (aux === PRESET_ACT_SAVE_AS) {
      return setHelp(
        out,
        'ui.browser.saveAs',
        'SAVE AS',
        'Saves current sound settings as a new portable User preset.'
      );
    }
    if (aux === PRESET_ACT_IMPORT) {
      return setHelp(
        out,
        'ui.browser.import',
        'IMPORT PRESET',
        'Imports a portable HYDRA JSON preset file into your User bank.'
      );
    }
    if (aux === PRESET_ACT_EXPORT) {
      return setHelp(
        out,
        'ui.browser.export',
        'EXPORT PRESET',
        'Exports current sound settings to a portable JSON preset file.'
      );
    }
    if (aux === PRESET_ACT_RENAME) {
      return setHelp(
        out,
        'ui.browser.rename',
        'RENAME PRESET',
        'Renames this User preset in your library.'
      );
    }
    if (aux === PRESET_ACT_DELETE) {
      return setHelp(
        out,
        'ui.browser.delete',
        'DELETE PRESET',
        'Removes this User preset from your library after confirmation.'
      );
    }
    if (aux === PRESET_ACT_CONFIRM_DEL) {
      return setHelp(
        out,
        'ui.browser.confirmDelete',
        'CONFIRM DELETE',
        'Permanently removes this user preset from your library.'
      );
    }
    if (aux === PRESET_ACT_CANCEL_DEL) {
      return setHelp(
        out,
        'ui.browser.cancelDelete',
        'KEEP PRESET',
        'Cancels deletion and keeps this user preset unchanged.'
      );
    }
    if (aux === PRESET_ACT_COMMIT_TEXT) {
      return setHelp(
        out,
        'ui.browser.confirmName',
        'CONFIRM NAME',
        'Saves the entered preset name and closes the prompt.'
      );
    }
    if (aux === PRESET_ACT_CANCEL_TEXT) {
      return setHelp(
        out,
        'ui.browser.cancelEdit',
        'CANCEL EDIT',
        'Cancels preset naming without modifying your library.'
      );
    }
    if (aux === PRESET_ACT_SCROLL_UP) {
      return setHelp(
        out,
        'ui.browser.scrollUp',
        'SCROLL UP',
        'Scrolls the preset list upward.'
      );
    }
    if (aux === PRESET_ACT_SCROLL_DOWN) {
      return setHelp(
        out,
        'ui.browser.scrollDown',
        'SCROLL DOWN',
        'Scrolls the preset list downward.'
      );
    }
    if (aux === PRESET_ACT_CLOSE) {
      return setHelp(
        out,
        'ui.browser.close',
        'CLOSE LIBRARY',
        'Closes the Preset Library overlay (Esc).'
      );
    }
  }

  return clearHelp(out);
}
