#!/usr/bin/env node
/**
 * HYDRA — GeaStack Native C++20 Compilation, Execution & Field-Level TS↔C++ Parity Proof
 *
 * 1. Validates strict DOM-free TypeScript isolation (`tsconfig.geastack-hydra.json`).
 * 2. Compiles `ui/hydra/editor/hydra_geastack_entry.ts` using `@geastack/compiler`
 *    in STRICT mode (NO `--dynamic-fallback`).
 * 3. Verifies reachability of ALL required exported methods in `HYDRA_UI_EXPORTS`
 *    and generates `hydra_ui_generated_binding.hpp`.
 * 4. Compiles & links `ui/native/hydra_geastack_native_proof.cpp` +
 *    `gea_runtime_builtins.cpp` with `g++ -std=c++20 -O2` into a real native
 *    headless Linux executable.
 * 5. Executes the native binary across 17 representative deterministic states
 *    (default, continuous/discrete sync, multi-head combinations, all 5 character
 *    tabs, knob drag, bypass, freeze, factory presets 1 & 3, and animated reel
 *    positions at fixed timestamps) plus a 500-frame stress test.
 * 6. Performs field-level RenderCommandBuffer parity verification against the
 *    canonical TypeScript `HydraEditor` across 5 distinct categories:
 *      - STATE_PARITY
 *      - COMMAND_STRUCTURE_PARITY
 *      - COMMAND_GEOMETRY_PARITY (with max absolute error & command index)
 *      - COMMAND_COLOR_PARITY
 *      - TEXT_PARITY
 */

import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const ENTRY_TS = path.join(ROOT, 'ui/hydra/editor/hydra_geastack_entry.ts');
const TSCONFIG = path.join(ROOT, 'tsconfig.geastack-hydra.json');
const PROOF_CPP = path.join(ROOT, 'ui/native/hydra_geastack_native_proof.cpp');
const OUT_DIR = path.join(ROOT, 'build-geastack-proof');
const GEATSC_CLI = path.join(ROOT, 'node_modules/@geastack/compiler/dist/cli.js');
const PKG_JSON = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'node_modules/@geastack/compiler/package.json'), 'utf8')
);

const GEOMETRY_ABS_TOL = 1e-5;
const STATE_FLOAT_ABS_TOL = 1e-4;

const CMD_CLEAR = 1;
const CMD_FILL_RECT = 2;
const CMD_STROKE_RECT = 3;
const CMD_FILL_ROUNDED_RECT = 4;
const CMD_STROKE_ROUNDED_RECT = 5;
const CMD_FILL_CIRCLE = 6;
const CMD_STROKE_CIRCLE = 7;
const CMD_DRAW_ARC = 8;
const CMD_DRAW_LINE = 9;
const CMD_DRAW_TEXT = 10;
const CMD_DRAW_PROGRESS_BAR = 11;
const CMD_STROKE_POLYLINE = 12;
const CMD_FILL_POLYGON = 13;

const REQUIRED_EXPORT_METHODS = [
  'hydra_ui_create',
  'hydra_ui_destroy',
  'hydra_ui_tick',
  'hydra_ui_pointer_down',
  'hydra_ui_pointer_move',
  'hydra_ui_pointer_up',
  'hydra_ui_pointer_leave',
  'hydra_ui_wheel',
  'hydra_ui_sync_param',
  'hydra_ui_get_param',
  'hydra_ui_sync_bypass',
  'hydra_ui_render',
  'hydra_ui_cmd_count',
  'hydra_ui_cmd_overflow',
  'hydra_ui_text_overflow',
  'hydra_ui_poly_overflow',
  'hydra_ui_cmd_opcode',
  'hydra_ui_cmd_x',
  'hydra_ui_cmd_y',
  'hydra_ui_cmd_w',
  'hydra_ui_cmd_h',
  'hydra_ui_cmd_p0',
  'hydra_ui_cmd_p1',
  'hydra_ui_cmd_p2',
  'hydra_ui_cmd_color',
  'hydra_ui_cmd_color2',
  'hydra_ui_cmd_text_offset',
  'hydra_ui_cmd_text_length',
  'hydra_ui_text_arena_used',
  'hydra_ui_text_arena_char',
  'hydra_ui_poly_used',
  'hydra_ui_poly_x',
  'hydra_ui_poly_y',
  'hydra_ui_get_active_tab',
  'hydra_ui_get_bypass',
  'hydra_ui_get_preset_index',
  'hydra_ui_get_preset_modified',
  'hydra_ui_event_count',
  'hydra_ui_event_type',
  'hydra_ui_event_id_a',
  'hydra_ui_event_val_a',
  'hydra_ui_event_clear',
];

// Authoritative coordinates matching HydraLayout.ts & hydra_geastack_native_proof.cpp
const PRESET_NEXT_X = 636.0 + 310.0 - 28.0 * 0.5; // 932.0
const PRESET_NEXT_Y = 26.0 + 38.0 * 0.5;          // 45.0
const BYPASS_BTN_X = 1072.0 + 100.0 * 0.5;        // 1122.0
const BYPASS_BTN_Y = 26.0 + 38.0 * 0.5;           // 45.0
const HEAD1_BTN_X = 806.0 + (346.0 / 3.0) * 0.5;
const HEAD2_BTN_X = 806.0 + (346.0 / 3.0) + 8.0 + (346.0 / 3.0) * 0.5;
const HEAD_BTN_Y = 90.0 + 40.0 + 19.0;            // 149.0
const FREEZE_BTN_X = 806.0 + 176.0 + 10.0 + 88.0; // 1080.0
const FREEZE_BTN_Y = 90.0 + 158.0 + 44.0 + 10.0 + 19.0; // 321.0
const TIME_KNOB_X = 36.0 + (624.0 / 5.0) * 0.5;   // 98.4
const TIME_KNOB_Y = 368.0 + 114.0;                // 482.0
const TAB_BAR_Y = 368.0 + 40.0 + 16.0;            // 424.0

function fnv1aUpdate(h, b) {
  h = (h ^ (b & 0xff)) >>> 0;
  return Math.imul(h, 16777619) >>> 0;
}

function inspectTsFrame(ed) {
  const cmd = ed.commands;
  let opcodeHash = 2166136261 >>> 0;
  let textHash = 2166136261 >>> 0;
  let questionMarkCount = 0;
  let nonAsciiCount = 0;
  let textBlob = '';
  for (let i = 0; i < cmd.count; i++) {
    opcodeHash = fnv1aUpdate(opcodeHash, cmd.opcodes[i]);
  }
  for (let i = 0; i < cmd.textArenaUsed; i++) {
    const ch = cmd.textArena[i];
    if (ch === 63) questionMarkCount++;
    if (ch < 32 || ch > 126) nonAsciiCount++;
    textHash = fnv1aUpdate(textHash, ch);
    textBlob += String.fromCharCode(ch);
  }
  return {
    cmdCount: cmd.count,
    overflowCount: cmd.overflowCount,
    textOverflowCount: cmd.textOverflowCount,
    polyOverflowCount: cmd.polyOverflowCount,
    textArenaUsed: cmd.textArenaUsed,
    polyUsed: cmd.polyUsed,
    questionMarkCount,
    nonAsciiCount,
    opcodeHash,
    textHash,
    textBlob,
  };
}

function captureTsStructuredFrame(ed, stateName) {
  const metrics = inspectTsFrame(ed);
  const cmd = ed.commands;
  const commands = [];

  for (let i = 0; i < cmd.count; i++) {
    const op = cmd.opcodes[i];
    const x = cmd.x[i];
    const y = cmd.y[i];
    const w = cmd.w[i];
    const h = cmd.h[i];
    const p0 = cmd.p0[i];
    const p1 = cmd.p1[i];
    const p2 = cmd.p2[i];
    const color = cmd.color[i] >>> 0;
    const color2 = cmd.color2[i] >>> 0;

    const entry = { op, color };
    switch (op) {
      case CMD_CLEAR:
        entry.w = w;
        entry.h = h;
        break;
      case CMD_FILL_RECT:
        entry.x = x;
        entry.y = y;
        entry.w = w;
        entry.h = h;
        break;
      case CMD_STROKE_RECT:
        entry.x = x;
        entry.y = y;
        entry.w = w;
        entry.h = h;
        entry.strokeWidth = p0;
        break;
      case CMD_FILL_ROUNDED_RECT:
        entry.x = x;
        entry.y = y;
        entry.w = w;
        entry.h = h;
        entry.radius = p0;
        break;
      case CMD_STROKE_ROUNDED_RECT:
        entry.x = x;
        entry.y = y;
        entry.w = w;
        entry.h = h;
        entry.radius = p0;
        entry.strokeWidth = p1;
        break;
      case CMD_FILL_CIRCLE:
        entry.x = x;
        entry.y = y;
        entry.radius = p0;
        break;
      case CMD_STROKE_CIRCLE:
        entry.x = x;
        entry.y = y;
        entry.radius = p0;
        entry.strokeWidth = p1;
        break;
      case CMD_DRAW_ARC:
        entry.x = x;
        entry.y = y;
        entry.radius = w;
        entry.strokeWidth = h;
        entry.startRad = p0;
        entry.endRad = p1;
        break;
      case CMD_DRAW_LINE:
        entry.x = x;
        entry.y = y;
        entry.x2 = w;
        entry.y2 = h;
        entry.strokeWidth = p0;
        break;
      case CMD_DRAW_PROGRESS_BAR:
        entry.x = x;
        entry.y = y;
        entry.w = w;
        entry.h = h;
        entry.fraction = p0;
        entry.radius = p1;
        entry.color2 = color2;
        break;
      case CMD_DRAW_TEXT: {
        const tOff = cmd.textOffset[i];
        const tLen = cmd.textLength[i];
        entry.x = x;
        entry.y = y;
        entry.fontSize = w;
        entry.align = p0 | 0;
        entry.bold = p1 | 0;
        entry.mono = p2 | 0;
        entry.textOffset = tOff;
        entry.textLength = tLen;
        entry.text = metrics.textBlob.slice(tOff, tOff + tLen);
        break;
      }
      case CMD_STROKE_POLYLINE:
      case CMD_FILL_POLYGON: {
        const startIdx = x | 0;
        const pointCount = y | 0;
        entry.startIdx = startIdx;
        entry.pointCount = pointCount;
        if (op === CMD_STROKE_POLYLINE) {
          entry.strokeWidth = w;
        }
        const points = [];
        for (let k = 0; k < pointCount; k++) {
          points.push([cmd.polyX[startIdx + k], cmd.polyY[startIdx + k]]);
        }
        entry.points = points;
        break;
      }
      default:
        break;
    }
    commands.push(entry);
  }

  return {
    name: stateName,
    state: {
      activeTab: ed.state.activeTab,
      bypassed: ed.state.bypassed,
      presetIndex: ed.state.presetIndex,
      presetModified: ed.state.presetModified,
      delayActive: ed.getParameterValue(11),
      delayTimeMs: ed.getParameterValue(12),
      feedback: ed.getParameterValue(13),
      activeHeads: ed.getParameterValue(16),
      bpm: ed.getParameterValue(17),
      pingPong: ed.getParameterValue(21),
      freeze: ed.getParameterValue(22),
      reverse: ed.getParameterValue(23),
      spring: ed.getParameterValue(25),
      warpActive: ed.getParameterValue(30),
    },
    buffer: {
      cmdCount: metrics.cmdCount,
      overflowCount: metrics.overflowCount,
      textOverflowCount: metrics.textOverflowCount,
      polyOverflowCount: metrics.polyOverflowCount,
      textArenaUsed: metrics.textArenaUsed,
      polyUsed: metrics.polyUsed,
      questionMarkCount: metrics.questionMarkCount,
      nonAsciiCount: metrics.nonAsciiCount,
    },
    metrics,
    commands,
  };
}

async function runTsReferenceSequence() {
  const bundlePath = path.join(OUT_DIR, 'ts_ref_editor.mjs');
  await esbuild.build({
    entryPoints: [path.join(ROOT, 'ui/hydra/editor/HydraEditor.ts')],
    bundle: true,
    format: 'esm',
    platform: 'neutral',
    outfile: bundlePath,
  });
  const { HydraEditor } = await import(`file://${bundlePath}?t=${Date.now()}`);
  const ed = new HydraEditor();
  const frames = [];

  ed.renderFrame();
  const defaultCap = captureTsStructuredFrame(ed, 'default_editor');
  frames.push(defaultCap);

  ed.syncHostParameter(12, 825.0);
  const delayAfterSync = ed.getParameterValue(12);
  ed.renderFrame();
  const contCap = captureTsStructuredFrame(ed, 'sync_continuous_825ms');
  frames.push(contCap);

  ed.syncHostParameter(21, 1.0);
  const pingPongAfterSync = ed.getParameterValue(21);
  ed.renderFrame();
  const discCap = captureTsStructuredFrame(ed, 'sync_discrete_pingpong');
  frames.push(discCap);

  ed.events.clear();
  ed.onPointerDown(HEAD1_BTN_X, HEAD_BTN_Y, 0, 100.0);
  ed.onPointerUp();
  const headsAfterClick = ed.getParameterValue(16);
  const headEventCount = ed.events.count;
  const headEventType1 = headEventCount >= 2 ? ed.events.types[1] : -1;
  const headEventId1 = headEventCount >= 2 ? ed.events.idA[1] : -1;
  const headEventVal1 = headEventCount >= 2 ? ed.events.valA[1] : -1;
  ed.events.clear();
  ed.renderFrame();
  frames.push(captureTsStructuredFrame(ed, 'multi_head_h1_h3'));

  ed.onPointerDown(HEAD2_BTN_X, HEAD_BTN_Y, 0, 150.0);
  ed.onPointerUp();
  ed.events.clear();
  ed.renderFrame();
  frames.push(captureTsStructuredFrame(ed, 'multi_head_all_three'));

  const tabFrames = new Array(5);
  const observedTabs = new Array(5);
  const tabOrder = [1, 2, 3, 4, 0];
  const tabNames = ['tab_0_echo', 'tab_1_tape', 'tab_2_reverse', 'tab_3_warp', 'tab_4_spring'];
  for (let i = 0; i < 5; i++) {
    const t = tabOrder[i];
    const clickX = 712.0 + (t + 0.5) * (454.0 / 5.0);
    ed.onPointerDown(clickX, TAB_BAR_Y, 0, 200.0 + i * 50.0);
    ed.onPointerUp();
    observedTabs[t] = ed.state.activeTab;
    ed.renderFrame();
    const cap = captureTsStructuredFrame(ed, tabNames[t]);
    frames.push(cap);
    tabFrames[t] = cap.metrics;
  }

  ed.events.clear();
  const delayBeforeDrag = ed.getParameterValue(12);
  ed.onPointerDown(TIME_KNOB_X, TIME_KNOB_Y, 0, 600.0);
  for (let step = 1; step <= 5; step++) {
    ed.onPointerMove(TIME_KNOB_X, TIME_KNOB_Y - step * 8.0, 0);
  }
  ed.onPointerUp();
  const delayAfterDrag = ed.getParameterValue(12);
  const dragEventCount = ed.events.count;
  const presetModifiedAfterDrag = ed.state.presetModified;
  ed.events.clear();
  ed.renderFrame();
  frames.push(captureTsStructuredFrame(ed, 'edited_knob_state'));

  ed.onPointerDown(BYPASS_BTN_X, BYPASS_BTN_Y, 0, 700.0);
  ed.onPointerUp();
  const bypassAfterClick = ed.state.bypassed;
  ed.renderFrame();
  const bypassCap = captureTsStructuredFrame(ed, 'bypass_active');
  frames.push(bypassCap);
  ed.events.clear();
  ed.syncHostBypass(false);

  ed.onPointerDown(FREEZE_BTN_X, FREEZE_BTN_Y, 0, 800.0);
  ed.onPointerUp();
  ed.events.clear();
  ed.renderFrame();
  frames.push(captureTsStructuredFrame(ed, 'freeze_active'));
  ed.onPointerDown(FREEZE_BTN_X, FREEZE_BTN_Y, 0, 850.0);
  ed.onPointerUp();
  ed.events.clear();

  ed.onPointerDown(PRESET_NEXT_X, PRESET_NEXT_Y, 0, 900.0);
  ed.onPointerUp();
  ed.events.clear();
  ed.renderFrame();
  frames.push(captureTsStructuredFrame(ed, 'preset_1_dub_tri_head'));

  ed.onPointerDown(PRESET_NEXT_X, PRESET_NEXT_Y, 0, 950.0);
  ed.onPointerUp();
  ed.onPointerDown(PRESET_NEXT_X, PRESET_NEXT_Y, 0, 1000.0);
  ed.onPointerUp();
  ed.events.clear();
  ed.renderFrame();
  frames.push(captureTsStructuredFrame(ed, 'preset_3_worn_oxide'));

  ed.tick(1000.0);
  ed.tick(1050.0);
  ed.renderFrame();
  frames.push(captureTsStructuredFrame(ed, 'animated_reels_t1050'));

  ed.tick(1100.0);
  ed.tick(1150.0);
  ed.tick(1200.0);
  ed.renderFrame();
  frames.push(captureTsStructuredFrame(ed, 'animated_reels_t1200'));

  return {
    summary: {
      defaultFrame: defaultCap.metrics,
      continuousParam: {
        delayAfterSync,
        cmdCount: contCap.metrics.cmdCount,
        overflowCount: contCap.metrics.overflowCount,
        has825msText: contCap.metrics.textBlob.includes('825 ms'),
      },
      discreteParam: {
        pingPongAfterSync,
        cmdCount: discCap.metrics.cmdCount,
        overflowCount: discCap.metrics.overflowCount,
      },
      headToggle: {
        activeHeadsAfterClick: headsAfterClick,
        eventCount: headEventCount,
        eventType1: headEventType1,
        eventId1: headEventId1,
        eventVal1: headEventVal1,
      },
      tabs: tabFrames.map((f, t) => ({
        tab: t,
        observedTab: observedTabs[t],
        cmdCount: f.cmdCount,
        overflowCount: f.overflowCount,
        textArenaUsed: f.textArenaUsed,
        polyUsed: f.polyUsed,
        questionMarkCount: f.questionMarkCount,
        nonAsciiCount: f.nonAsciiCount,
        opcodeHash: f.opcodeHash,
        textHash: f.textHash,
      })),
      pointerDrag: {
        delayBefore: delayBeforeDrag,
        delayAfter: delayAfterDrag,
        eventCount: dragEventCount,
        presetModified: presetModifiedAfterDrag,
      },
      bypassToggle: {
        bypassed: bypassAfterClick,
        hasBypassedText: bypassCap.metrics.textBlob.includes('BYPASSED'),
        overflowCount: bypassCap.metrics.overflowCount,
      },
    },
    frames,
  };
}

function compareField(mismatches, name, a, b, eps = STATE_FLOAT_ABS_TOL) {
  if (typeof a === 'number' && typeof b === 'number') {
    if (Math.abs(a - b) > eps) {
      mismatches.push(`${name}: native=${a} vs ts=${b}`);
    }
  } else if (a !== b) {
    mismatches.push(`${name}: native=${JSON.stringify(a)} vs ts=${JSON.stringify(b)}`);
  }
}

function compareFrameStreams(nativeFrames, tsFrames) {
  const categories = {
    STATE_PARITY: { status: 'PASS', checks: 0, mismatches: [] },
    COMMAND_STRUCTURE_PARITY: { status: 'PASS', checks: 0, mismatches: [] },
    COMMAND_GEOMETRY_PARITY: {
      status: 'PASS',
      tolerance: GEOMETRY_ABS_TOL,
      floatFieldsCompared: 0,
      polyVerticesCompared: 0,
      maxAbsError: 0,
      maxErrorContext: null,
      mismatches: [],
    },
    COMMAND_COLOR_PARITY: { status: 'PASS', checks: 0, mismatches: [] },
    TEXT_PARITY: { status: 'PASS', commandsCompared: 0, mismatches: [] },
  };

  if (nativeFrames.length !== tsFrames.length) {
    categories.STATE_PARITY.mismatches.push(
      `Frame count mismatch: native=${nativeFrames.length} vs ts=${tsFrames.length}`
    );
  }

  const perStateSummary = [];
  const count = Math.min(nativeFrames.length, tsFrames.length);
  let totalCommandsCompared = 0;

  const recordGeomFloat = (stateName, cmdIndex, field, nv, tv) => {
    categories.COMMAND_GEOMETRY_PARITY.floatFieldsCompared += 1;
    const err = Math.abs(nv - tv);
    if (!Number.isFinite(err) || err > categories.COMMAND_GEOMETRY_PARITY.maxAbsError) {
      categories.COMMAND_GEOMETRY_PARITY.maxAbsError = Number.isFinite(err) ? err : Infinity;
      categories.COMMAND_GEOMETRY_PARITY.maxErrorContext = {
        state: stateName,
        cmdIndex,
        field,
        native: nv,
        ts: tv,
        absError: err,
      };
    }
    if (!Number.isFinite(err) || err > GEOMETRY_ABS_TOL) {
      categories.COMMAND_GEOMETRY_PARITY.mismatches.push(
        `${stateName}[cmd ${cmdIndex}].${field}: native=${nv} vs ts=${tv} (absErr=${err})`
      );
    }
  };

  for (let fi = 0; fi < count; fi++) {
    const nf = nativeFrames[fi];
    const tf = tsFrames[fi];
    const sName = tf.name;
    let stateMaxGeomErr = 0;
    let stateMaxGeomCmd = -1;
    let stateMaxGeomField = null;

    if (nf.name !== tf.name) {
      categories.STATE_PARITY.mismatches.push(`frame[${fi}].name: native=${nf.name} vs ts=${tf.name}`);
    }

    // 1. STATE_PARITY (active states, parameter values, overflow flags)
    const intStateKeys = ['activeTab', 'bypassed', 'presetIndex', 'presetModified'];
    for (const k of intStateKeys) {
      categories.STATE_PARITY.checks += 1;
      if (nf.state[k] !== tf.state[k]) {
        categories.STATE_PARITY.mismatches.push(
          `${sName}.state.${k}: native=${nf.state[k]} vs ts=${tf.state[k]}`
        );
      }
    }
    const floatStateKeys = [
      'delayActive',
      'delayTimeMs',
      'feedback',
      'activeHeads',
      'bpm',
      'pingPong',
      'freeze',
      'reverse',
      'spring',
      'warpActive',
    ];
    for (const k of floatStateKeys) {
      categories.STATE_PARITY.checks += 1;
      if (Math.abs(nf.state[k] - tf.state[k]) > STATE_FLOAT_ABS_TOL) {
        categories.STATE_PARITY.mismatches.push(
          `${sName}.state.${k}: native=${nf.state[k]} vs ts=${tf.state[k]}`
        );
      }
    }
    for (const ovKey of ['overflowCount', 'textOverflowCount', 'polyOverflowCount']) {
      categories.STATE_PARITY.checks += 1;
      if (nf.buffer[ovKey] !== 0 || tf.buffer[ovKey] !== 0 || nf.buffer[ovKey] !== tf.buffer[ovKey]) {
        categories.STATE_PARITY.mismatches.push(
          `${sName}.buffer.${ovKey}: native=${nf.buffer[ovKey]} vs ts=${tf.buffer[ovKey]}`
        );
      }
    }

    // 2. COMMAND_STRUCTURE_PARITY (buffer counts + command order/opcodes)
    for (const bKey of ['cmdCount', 'textArenaUsed', 'polyUsed']) {
      categories.COMMAND_STRUCTURE_PARITY.checks += 1;
      if (nf.buffer[bKey] !== tf.buffer[bKey]) {
        categories.COMMAND_STRUCTURE_PARITY.mismatches.push(
          `${sName}.buffer.${bKey}: native=${nf.buffer[bKey]} vs ts=${tf.buffer[bKey]}`
        );
      }
    }

    const cmdLen = Math.min(nf.commands.length, tf.commands.length);
    for (let ci = 0; ci < cmdLen; ci++) {
      totalCommandsCompared += 1;
      const nc = nf.commands[ci];
      const tc = tf.commands[ci];

      categories.COMMAND_STRUCTURE_PARITY.checks += 1;
      if (nc.op !== tc.op) {
        categories.COMMAND_STRUCTURE_PARITY.mismatches.push(
          `${sName}[cmd ${ci}].op: native=${nc.op} vs ts=${tc.op}`
        );
        continue;
      }

      // 4. COMMAND_COLOR_PARITY (packed uint32)
      categories.COMMAND_COLOR_PARITY.checks += 1;
      if ((nc.color >>> 0) !== (tc.color >>> 0)) {
        categories.COMMAND_COLOR_PARITY.mismatches.push(
          `${sName}[cmd ${ci}].color: native=0x${(nc.color >>> 0).toString(16)} vs ts=0x${(tc.color >>> 0).toString(16)}`
        );
      }
      if (nc.op === CMD_DRAW_PROGRESS_BAR) {
        categories.COMMAND_COLOR_PARITY.checks += 1;
        if ((nc.color2 >>> 0) !== (tc.color2 >>> 0)) {
          categories.COMMAND_COLOR_PARITY.mismatches.push(
            `${sName}[cmd ${ci}].color2: native=0x${(nc.color2 >>> 0).toString(16)} vs ts=0x${(tc.color2 >>> 0).toString(16)}`
          );
        }
      }

      // 3. COMMAND_GEOMETRY_PARITY + opcode-specific structure & text fields
      const checkGeomFields = (fields) => {
        for (const f of fields) {
          const err = Math.abs(nc[f] - tc[f]);
          if (err > stateMaxGeomErr) {
            stateMaxGeomErr = err;
            stateMaxGeomCmd = ci;
            stateMaxGeomField = f;
          }
          recordGeomFloat(sName, ci, f, nc[f], tc[f]);
        }
      };

      switch (nc.op) {
        case CMD_CLEAR:
          checkGeomFields(['w', 'h']);
          break;
        case CMD_FILL_RECT:
          checkGeomFields(['x', 'y', 'w', 'h']);
          break;
        case CMD_STROKE_RECT:
          checkGeomFields(['x', 'y', 'w', 'h', 'strokeWidth']);
          break;
        case CMD_FILL_ROUNDED_RECT:
          checkGeomFields(['x', 'y', 'w', 'h', 'radius']);
          break;
        case CMD_STROKE_ROUNDED_RECT:
          checkGeomFields(['x', 'y', 'w', 'h', 'radius', 'strokeWidth']);
          break;
        case CMD_FILL_CIRCLE:
          checkGeomFields(['x', 'y', 'radius']);
          break;
        case CMD_STROKE_CIRCLE:
          checkGeomFields(['x', 'y', 'radius', 'strokeWidth']);
          break;
        case CMD_DRAW_ARC:
          checkGeomFields(['x', 'y', 'radius', 'strokeWidth', 'startRad', 'endRad']);
          break;
        case CMD_DRAW_LINE:
          checkGeomFields(['x', 'y', 'x2', 'y2', 'strokeWidth']);
          break;
        case CMD_DRAW_PROGRESS_BAR:
          checkGeomFields(['x', 'y', 'w', 'h', 'fraction', 'radius']);
          break;
        case CMD_DRAW_TEXT:
          checkGeomFields(['x', 'y', 'fontSize']);
          for (const tk of ['align', 'bold', 'mono', 'textOffset', 'textLength']) {
            categories.COMMAND_STRUCTURE_PARITY.checks += 1;
            if (nc[tk] !== tc[tk]) {
              categories.COMMAND_STRUCTURE_PARITY.mismatches.push(
                `${sName}[cmd ${ci}].${tk}: native=${nc[tk]} vs ts=${tc[tk]}`
              );
            }
          }
          categories.TEXT_PARITY.commandsCompared += 1;
          if (nc.text !== tc.text) {
            categories.TEXT_PARITY.mismatches.push(
              `${sName}[cmd ${ci}].text: native=${JSON.stringify(nc.text)} vs ts=${JSON.stringify(tc.text)}`
            );
          }
          break;
        case CMD_STROKE_POLYLINE:
        case CMD_FILL_POLYGON:
          categories.COMMAND_STRUCTURE_PARITY.checks += 2;
          if (nc.startIdx !== tc.startIdx) {
            categories.COMMAND_STRUCTURE_PARITY.mismatches.push(
              `${sName}[cmd ${ci}].startIdx: native=${nc.startIdx} vs ts=${tc.startIdx}`
            );
          }
          if (nc.pointCount !== tc.pointCount) {
            categories.COMMAND_STRUCTURE_PARITY.mismatches.push(
              `${sName}[cmd ${ci}].pointCount: native=${nc.pointCount} vs ts=${tc.pointCount}`
            );
          }
          if (nc.op === CMD_STROKE_POLYLINE) {
            checkGeomFields(['strokeWidth']);
          }
          {
            const pLen = Math.min(nc.points.length, tc.points.length);
            for (let k = 0; k < pLen; k++) {
              categories.COMMAND_GEOMETRY_PARITY.polyVerticesCompared += 1;
              const ex = Math.abs(nc.points[k][0] - tc.points[k][0]);
              const ey = Math.abs(nc.points[k][1] - tc.points[k][1]);
              if (ex > stateMaxGeomErr) {
                stateMaxGeomErr = ex;
                stateMaxGeomCmd = ci;
                stateMaxGeomField = `points[${k}].x`;
              }
              if (ey > stateMaxGeomErr) {
                stateMaxGeomErr = ey;
                stateMaxGeomCmd = ci;
                stateMaxGeomField = `points[${k}].y`;
              }
              recordGeomFloat(sName, ci, `points[${k}].x`, nc.points[k][0], tc.points[k][0]);
              recordGeomFloat(sName, ci, `points[${k}].y`, nc.points[k][1], tc.points[k][1]);
            }
          }
          break;
        default:
          break;
      }
    }

    if (nf.buffer.questionMarkCount !== 0 || nf.buffer.nonAsciiCount !== 0) {
      categories.TEXT_PARITY.mismatches.push(
        `${sName}: text encoding artifacts questionMarks=${nf.buffer.questionMarkCount}, nonAscii=${nf.buffer.nonAsciiCount}`
      );
    }

    perStateSummary.push({
      state: sName,
      cmdCount: nf.buffer.cmdCount,
      textArenaUsed: nf.buffer.textArenaUsed,
      polyUsed: nf.buffer.polyUsed,
      overflowCount: nf.buffer.overflowCount,
      textOverflowCount: nf.buffer.textOverflowCount,
      polyOverflowCount: nf.buffer.polyOverflowCount,
      maxGeometryAbsError: stateMaxGeomErr,
      maxGeometryCmdIndex: stateMaxGeomCmd,
      maxGeometryField: stateMaxGeomField,
    });
  }

  for (const cat of Object.values(categories)) {
    cat.status = cat.mismatches.length === 0 ? 'PASS' : 'FAIL';
  }

  const allPassed = Object.values(categories).every((c) => c.status === 'PASS');

  return {
    scope: 'render_command_buffer_parity',
    note: 'Verifies deterministic state, command structure, geometry, packed color, and ASCII text equivalence. Does not claim rasterized pixel-level native rendering equivalence (native graphics backend is outside M1.1.1).',
    overallStatus: allPassed ? 'PASS' : 'FAIL',
    statesCompared: count,
    totalCommandsCompared,
    categories,
    perState: perStateSummary,
  };
}

async function main() {
  fs.rmSync(OUT_DIR, { recursive: true, force: true });
  fs.mkdirSync(OUT_DIR, { recursive: true });

  console.log(`[geastack:proof] 1/5 Strict DOM-free TypeScript check (${path.relative(ROOT, TSCONFIG)})`);
  execFileSync(path.join(ROOT, 'node_modules/.bin/tsc'), ['-p', TSCONFIG, '--noEmit'], {
    cwd: ROOT,
    stdio: 'inherit',
  });

  console.log(`[geastack:proof] 2/5 @geastack/compiler@${PKG_JSON.version} strict compile (NO --dynamic-fallback)`);
  const tCompile0 = Date.now();
  const compileRes = spawnSync(
    process.execPath,
    [GEATSC_CLI, 'compile', ENTRY_TS, '--out-dir', OUT_DIR, '--project', TSCONFIG],
    { cwd: ROOT, encoding: 'utf8' }
  );
  if (compileRes.stdout) process.stdout.write(compileRes.stdout);
  if (compileRes.stderr) process.stderr.write(compileRes.stderr);
  if (compileRes.status !== 0) {
    console.error(`[geastack:proof] GeaStack compile failed (exit ${compileRes.status})`);
    process.exit(compileRes.status || 1);
  }
  const geastackMs = Date.now() - tCompile0;

  const genCppPath = path.join(OUT_DIR, 'hydra_geastack_entry.cpp');
  const cppText = fs.readFileSync(genCppPath, 'utf8');
  const cppLines = cppText.split('\n').length;

  const structMatch = cppText.match(
    /struct\s+(gea_record_type_\d+)\s+final\s*\{((?:(?!\n\};)[\s\S])*?hydra_ui_create;(?:(?!\n\};)[\s\S])*?hydra_ui_event_count;(?:(?!\n\};)[\s\S])*?)\n\};/
  );
  if (!structMatch) {
    console.error('[geastack:proof] FATAL: HYDRA_UI_EXPORTS record struct not found in generated C++20');
    process.exit(1);
  }
  const structName = structMatch[1];
  const structBody = structMatch[2];
  const missingExports = REQUIRED_EXPORT_METHODS.filter(
    (name) => !new RegExp(`\\b${name}\\s*;`).test(structBody)
  );
  if (missingExports.length > 0) {
    console.error(
      `[geastack:proof] FATAL: Required exported methods missing from ${structName} (tree-shaken?): ${missingExports.join(', ')}`
    );
    process.exit(1);
  }

  const declMatch = cppText.match(
    new RegExp(`gea::Ref<${structName}>\\s+(gea_global_decl_[A-Za-z0-9_]+)\\s*;`)
  );
  if (!declMatch) {
    console.error(`[geastack:proof] FATAL: Global symbol for ${structName} not found`);
    process.exit(1);
  }
  const globalName = declMatch[1];

  const bindingHpp = path.join(OUT_DIR, 'hydra_ui_generated_binding.hpp');
  fs.writeFileSync(
    bindingHpp,
    `/* AUTO-GENERATED BY scripts/geastack_native_proof.mjs */\n` +
      `#ifndef HYDRA_UI_GENERATED_BINDING_HPP\n` +
      `#define HYDRA_UI_GENERATED_BINDING_HPP\n` +
      `using HydraUiExportsStruct = ${structName};\n` +
      `inline auto& hydraUiExportsGlobal() { return ${globalName}; }\n` +
      `#endif\n`,
    'utf8'
  );

  console.log(
    `[geastack:proof] 3/5 Linking real native C++20 executable (struct=${structName}, global=${globalName}, exports=${REQUIRED_EXPORT_METHODS.length}/${REQUIRED_EXPORT_METHODS.length}, lines=${cppLines})`
  );
  const binPath = path.join(OUT_DIR, 'hydra_geastack_native_proof');
  const builtinsCpp = path.join(OUT_DIR, 'gea_runtime_builtins.cpp');
  const tLink0 = Date.now();
  const linkRes = spawnSync(
    'g++',
    [
      '-std=c++20',
      '-O2',
      '-DGEA_CPP_SHARED_RUNTIME_BUILTINS',
      '-DGEA_RUNTIME_COMPACT_ALLOCATION=1',
      `-I${OUT_DIR}`,
      PROOF_CPP,
      builtinsCpp,
      '-o',
      binPath,
      '-lpthread',
    ],
    { cwd: ROOT, encoding: 'utf8' }
  );
  const linkMs = Date.now() - tLink0;
  if (linkRes.status !== 0) {
    console.error('[geastack:proof] g++ link failed:\n', linkRes.stderr);
    process.exit(linkRes.status || 1);
  }
  const binSizeKb = (fs.statSync(binPath).size / 1024).toFixed(1);
  console.log(`[geastack:proof] Linked ${path.relative(ROOT, binPath)} (${binSizeKb} KB) in ${linkMs}ms`);

  console.log('[geastack:proof] 4/5 Executing real GeaStack-compiled native C++20 binary (17 states + 500-frame stress)...');
  const nativeFramesPath = path.join(OUT_DIR, 'native_frames.json');
  const execRes = spawnSync(binPath, ['--dump-frames', nativeFramesPath], { cwd: ROOT, encoding: 'utf8' });
  if (execRes.stderr) process.stderr.write(execRes.stderr);
  if (execRes.status !== 0) {
    console.error(`[geastack:proof] Native binary failed (exit ${execRes.status}):\n${execRes.stdout}`);
    process.exit(execRes.status || 1);
  }
  const nativeData = JSON.parse(execRes.stdout);
  const nativeFrames = JSON.parse(fs.readFileSync(nativeFramesPath, 'utf8'));

  console.log('[geastack:proof] 5/5 Verifying field-level RenderCommandBuffer parity against TypeScript HydraEditor...');
  const { summary: tsData, frames: tsFrames } = await runTsReferenceSequence();

  const mismatches = [];
  compareField(mismatches, 'defaultFrame.cmdCount', nativeData.defaultFrame.cmdCount, tsData.defaultFrame.cmdCount);
  compareField(mismatches, 'defaultFrame.overflowCount', nativeData.defaultFrame.overflowCount, tsData.defaultFrame.overflowCount);
  compareField(mismatches, 'defaultFrame.textOverflowCount', nativeData.defaultFrame.textOverflowCount, 0);
  compareField(mismatches, 'defaultFrame.polyOverflowCount', nativeData.defaultFrame.polyOverflowCount, 0);
  compareField(mismatches, 'defaultFrame.textArenaUsed', nativeData.defaultFrame.textArenaUsed, tsData.defaultFrame.textArenaUsed);
  compareField(mismatches, 'defaultFrame.polyUsed', nativeData.defaultFrame.polyUsed, tsData.defaultFrame.polyUsed);
  compareField(mismatches, 'defaultFrame.opcodeHash', nativeData.defaultFrame.opcodeHash, tsData.defaultFrame.opcodeHash);
  compareField(mismatches, 'defaultFrame.textHash', nativeData.defaultFrame.textHash, tsData.defaultFrame.textHash);
  compareField(mismatches, 'defaultFrame.questionMarkCount', nativeData.defaultFrame.questionMarkCount, 0);

  compareField(mismatches, 'continuousParam.delayAfterSync', nativeData.continuousParam.delayAfterSync, tsData.continuousParam.delayAfterSync);
  compareField(mismatches, 'continuousParam.cmdCount', nativeData.continuousParam.cmdCount, tsData.continuousParam.cmdCount);
  compareField(mismatches, 'continuousParam.has825msText', nativeData.continuousParam.has825msText, tsData.continuousParam.has825msText);

  compareField(mismatches, 'discreteParam.pingPongAfterSync', nativeData.discreteParam.pingPongAfterSync, tsData.discreteParam.pingPongAfterSync);
  compareField(mismatches, 'discreteParam.cmdCount', nativeData.discreteParam.cmdCount, tsData.discreteParam.cmdCount);

  compareField(mismatches, 'headToggle.activeHeadsAfterClick', nativeData.headToggle.activeHeadsAfterClick, tsData.headToggle.activeHeadsAfterClick);
  compareField(mismatches, 'headToggle.eventCount', nativeData.headToggle.eventCount, tsData.headToggle.eventCount);
  compareField(mismatches, 'headToggle.eventType1', nativeData.headToggle.eventType1, tsData.headToggle.eventType1);
  compareField(mismatches, 'headToggle.eventId1', nativeData.headToggle.eventId1, tsData.headToggle.eventId1);
  compareField(mismatches, 'headToggle.eventVal1', nativeData.headToggle.eventVal1, tsData.headToggle.eventVal1);

  for (let t = 0; t < 5; t++) {
    const nt = nativeData.tabs[t];
    const tt = tsData.tabs[t];
    compareField(mismatches, `tabs[${t}].observedTab`, nt.observedTab, tt.observedTab);
    compareField(mismatches, `tabs[${t}].cmdCount`, nt.cmdCount, tt.cmdCount);
    compareField(mismatches, `tabs[${t}].overflowCount`, nt.overflowCount, 0);
    compareField(mismatches, `tabs[${t}].textArenaUsed`, nt.textArenaUsed, tt.textArenaUsed);
    compareField(mismatches, `tabs[${t}].polyUsed`, nt.polyUsed, tt.polyUsed);
    compareField(mismatches, `tabs[${t}].opcodeHash`, nt.opcodeHash, tt.opcodeHash);
    compareField(mismatches, `tabs[${t}].textHash`, nt.textHash, tt.textHash);
    compareField(mismatches, `tabs[${t}].questionMarkCount`, nt.questionMarkCount, 0);
  }

  compareField(mismatches, 'pointerDrag.delayBefore', nativeData.pointerDrag.delayBefore, tsData.pointerDrag.delayBefore);
  compareField(mismatches, 'pointerDrag.delayAfter', nativeData.pointerDrag.delayAfter, tsData.pointerDrag.delayAfter);
  compareField(mismatches, 'pointerDrag.eventCount', nativeData.pointerDrag.eventCount, tsData.pointerDrag.eventCount);
  compareField(mismatches, 'pointerDrag.presetModified', nativeData.pointerDrag.presetModified, tsData.pointerDrag.presetModified);

  compareField(mismatches, 'bypassToggle.bypassed', nativeData.bypassToggle.bypassed, tsData.bypassToggle.bypassed);
  compareField(mismatches, 'bypassToggle.hasBypassedText', nativeData.bypassToggle.hasBypassedText, tsData.bypassToggle.hasBypassedText);

  const commandParityReport = compareFrameStreams(nativeFrames, tsFrames);

  const summary = {
    compilerVersion: PKG_JSON.version,
    dynamicFallback: false,
    geastackCompileMs: geastackMs,
    cppLines,
    exportsStruct: structName,
    exportsGlobal: globalName,
    verifiedExportMethods: REQUIRED_EXPORT_METHODS.length,
    gppLinkMs: linkMs,
    nativeBinaryKb: Number(binSizeKb),
    nativeExecution: nativeData,
    commandParitySummary: {
      overallStatus: commandParityReport.overallStatus,
      statesCompared: commandParityReport.statesCompared,
      totalCommandsCompared: commandParityReport.totalCommandsCompared,
      STATE_PARITY: commandParityReport.categories.STATE_PARITY.status,
      COMMAND_STRUCTURE_PARITY: commandParityReport.categories.COMMAND_STRUCTURE_PARITY.status,
      COMMAND_GEOMETRY_PARITY: commandParityReport.categories.COMMAND_GEOMETRY_PARITY.status,
      COMMAND_COLOR_PARITY: commandParityReport.categories.COMMAND_COLOR_PARITY.status,
      TEXT_PARITY: commandParityReport.categories.TEXT_PARITY.status,
      maxGeometryAbsError: commandParityReport.categories.COMMAND_GEOMETRY_PARITY.maxAbsError,
      maxGeometryContext: commandParityReport.categories.COMMAND_GEOMETRY_PARITY.maxErrorContext,
    },
    tsParityStatus:
      mismatches.length === 0 && commandParityReport.overallStatus === 'PASS'
        ? 'EXACT_MATCH'
        : 'MISMATCH',
    mismatches,
  };

  fs.writeFileSync(path.join(OUT_DIR, 'native_proof_report.json'), JSON.stringify(summary, null, 2));
  fs.writeFileSync(
    path.join(OUT_DIR, 'command_parity_report.json'),
    JSON.stringify(commandParityReport, null, 2)
  );
  // Remove bulky intermediate native frame dump after analysis to keep artifacts lean
  fs.rmSync(nativeFramesPath, { force: true });

  console.log('[geastack:proof] Summary:', JSON.stringify(summary, null, 2));

  if (mismatches.length > 0 || commandParityReport.overallStatus !== 'PASS') {
    console.error('[geastack:proof] PARITY MISMATCHES:', {
      summaryMismatches: mismatches,
      commandParityCategories: Object.fromEntries(
        Object.entries(commandParityReport.categories).map(([k, v]) => [
          k,
          { status: v.status, mismatchCount: v.mismatches.length, sample: v.mismatches.slice(0, 5) },
        ])
      ),
    });
    process.exit(1);
  }
  console.log(
    `[geastack:proof] PASS — Native C++20 GeaStack binary executed and matched TypeScript across ` +
      `${commandParityReport.statesCompared} states / ${commandParityReport.totalCommandsCompared} commands ` +
      `(maxGeomAbsErr=${commandParityReport.categories.COMMAND_GEOMETRY_PARITY.maxAbsError})!`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
