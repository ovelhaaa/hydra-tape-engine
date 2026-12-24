#!/usr/bin/env node
/**
 * HYDRA — GeaStack Native C++20 Compilation, Execution & TS↔C++ Parity Proof
 *
 * 1. Validates strict DOM-free TypeScript isolation (`tsconfig.geastack-hydra.json`).
 * 2. Compiles `ui/hydra/editor/hydra_geastack_entry.ts` using `@geastack/compiler`
 *    in STRICT mode (NO `--dynamic-fallback`).
 * 3. Discovers the emitted `HYDRA_UI_EXPORTS` C++20 struct & global symbol and
 *    generates `hydra_ui_generated_binding.hpp`.
 * 4. Compiles & links `ui/native/hydra_geastack_native_proof.cpp` +
 *    `gea_runtime_builtins.cpp` with `g++ -std=c++20 -O2` into a real native
 *    headless Linux executable.
 * 5. Executes the native binary and compares its RenderCommandBuffer metrics,
 *    hashes, parameter transitions, tab switches, head toggles, pointer drag,
 *    and event outputs directly against the canonical TypeScript `HydraEditor`!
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
    textArenaUsed: cmd.textArenaUsed,
    polyUsed: cmd.polyUsed,
    questionMarkCount,
    nonAsciiCount,
    opcodeHash,
    textHash,
    textBlob,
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

  ed.renderFrame();
  const defaultFrame = inspectTsFrame(ed);

  ed.syncHostParameter(12, 825.0);
  const delayAfterSync = ed.getParameterValue(12);
  ed.renderFrame();
  const afterContFrame = inspectTsFrame(ed);

  ed.syncHostParameter(21, 1.0);
  const pingPongAfterSync = ed.getParameterValue(21);
  ed.renderFrame();
  const afterDiscFrame = inspectTsFrame(ed);

  ed.events.clear();
  ed.onPointerDown(840.0, 150.0, 0, 100.0);
  ed.onPointerUp();
  const headsAfterClick = ed.getParameterValue(16);
  const headEventCount = ed.events.count;
  const headEventType1 = headEventCount >= 2 ? ed.events.types[1] : -1;
  const headEventId1 = headEventCount >= 2 ? ed.events.idA[1] : -1;
  const headEventVal1 = headEventCount >= 2 ? ed.events.valA[1] : -1;
  ed.events.clear();

  const tabFrames = new Array(5);
  const observedTabs = new Array(5);
  const tabOrder = [1, 2, 3, 4, 0];
  for (let i = 0; i < 5; i++) {
    const t = tabOrder[i];
    const clickX = 712.0 + (t + 0.5) * (454.0 / 5.0);
    ed.onPointerDown(clickX, 426.0, 0, 200.0 + i * 50.0);
    ed.onPointerUp();
    observedTabs[t] = ed.state.activeTab;
    ed.renderFrame();
    tabFrames[t] = inspectTsFrame(ed);
  }

  ed.events.clear();
  const delayBeforeDrag = ed.getParameterValue(12);
  ed.onPointerDown(98.4, 484.0, 0, 600.0);
  for (let step = 1; step <= 5; step++) {
    ed.onPointerMove(98.4, 484.0 - step * 8.0, 0);
  }
  ed.onPointerUp();
  const delayAfterDrag = ed.getParameterValue(12);
  const dragEventCount = ed.events.count;
  const presetModifiedAfterDrag = ed.state.presetModified;
  ed.events.clear();

  ed.onPointerDown(1117.0, 41.0, 0, 900.0);
  ed.onPointerUp();
  const bypassAfterClick = ed.state.bypassed;
  ed.renderFrame();
  const bypassFrame = inspectTsFrame(ed);

  return {
    defaultFrame,
    continuousParam: {
      delayAfterSync,
      cmdCount: afterContFrame.cmdCount,
      overflowCount: afterContFrame.overflowCount,
      has825msText: afterContFrame.textBlob.includes('825 ms'),
    },
    discreteParam: {
      pingPongAfterSync,
      cmdCount: afterDiscFrame.cmdCount,
      overflowCount: afterDiscFrame.overflowCount,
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
      hasBypassedText: bypassFrame.textBlob.includes('BYPASSED'),
      overflowCount: bypassFrame.overflowCount,
    },
  };
}

function compareField(mismatches, name, a, b, eps = 1e-4) {
  if (typeof a === 'number' && typeof b === 'number') {
    if (Math.abs(a - b) > eps) {
      mismatches.push(`${name}: native=${a} vs ts=${b}`);
    }
  } else if (a !== b) {
    mismatches.push(`${name}: native=${JSON.stringify(a)} vs ts=${JSON.stringify(b)}`);
  }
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
    /struct\s+(gea_record_type_\d+)\s+final\s*\{(?:(?!\n\};)[\s\S])*?hydra_ui_create;(?:(?!\n\};)[\s\S])*?hydra_ui_event_count;/
  );
  if (!structMatch) {
    console.error('[geastack:proof] FATAL: HYDRA_UI_EXPORTS record struct not found in generated C++20');
    process.exit(1);
  }
  const structName = structMatch[1];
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
    `[geastack:proof] 3/5 Linking real native C++20 executable (struct=${structName}, global=${globalName}, lines=${cppLines})`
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

  console.log('[geastack:proof] 4/5 Executing real GeaStack-compiled native C++20 binary...');
  const execRes = spawnSync(binPath, [], { cwd: ROOT, encoding: 'utf8' });
  if (execRes.stderr) process.stderr.write(execRes.stderr);
  if (execRes.status !== 0) {
    console.error(`[geastack:proof] Native binary failed (exit ${execRes.status}):\n${execRes.stdout}`);
    process.exit(execRes.status || 1);
  }
  const nativeData = JSON.parse(execRes.stdout);

  console.log('[geastack:proof] 5/5 Verifying bit-for-bit behavioral parity against TypeScript HydraEditor...');
  const tsData = await runTsReferenceSequence();

  const mismatches = [];
  compareField(mismatches, 'defaultFrame.cmdCount', nativeData.defaultFrame.cmdCount, tsData.defaultFrame.cmdCount);
  compareField(mismatches, 'defaultFrame.overflowCount', nativeData.defaultFrame.overflowCount, tsData.defaultFrame.overflowCount);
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

  const summary = {
    compilerVersion: PKG_JSON.version,
    dynamicFallback: false,
    geastackCompileMs: geastackMs,
    cppLines,
    exportsStruct: structName,
    exportsGlobal: globalName,
    gppLinkMs: linkMs,
    nativeBinaryKb: Number(binSizeKb),
    nativeExecution: nativeData,
    tsParityStatus: mismatches.length === 0 ? 'EXACT_MATCH' : 'MISMATCH',
    mismatches,
  };

  fs.writeFileSync(path.join(OUT_DIR, 'native_proof_report.json'), JSON.stringify(summary, null, 2));
  console.log('[geastack:proof] Summary:', JSON.stringify(summary, null, 2));

  if (mismatches.length > 0) {
    console.error('[geastack:proof] PARITY MISMATCHES:', mismatches);
    process.exit(1);
  }
  console.log('[geastack:proof] PASS — Native C++20 GeaStack binary executed and matched TypeScript 100%!');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
