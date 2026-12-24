#!/usr/bin/env node
/**
 * HYDRA — Real Native C++ Audio-Level Parameter Validation Runner
 *
 * Compiles `tests/core/warehouse_param_audio_validation.cpp` directly against
 * the canonical unmodified `dsp/core/tape_core.cpp` + `dsp/core/hydra_dsp_c_api.cpp`
 * using `-std=c++17 -O2 -ffp-contract=off`, executes the binary, verifies that
 * every single parameter produces finite, measurable audio change under its
 * documented signal/mode conditions, and writes a JSON audit report.
 */

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const OUT_DIR = path.join(ROOT, 'build-audio-param-validation');
const BIN = path.join(OUT_DIR, 'warehouse_param_audio_validation');
const REPORT = path.join(OUT_DIR, 'audio_param_report.json');

fs.mkdirSync(OUT_DIR, { recursive: true });

console.log('[audio-params] Compiling native C++17 validation binary against canonical dsp/core...');
const compileRes = spawnSync(
  'g++',
  [
    '-std=c++17',
    '-O2',
    '-ffp-contract=off',
    `-I${path.join(ROOT, 'include')}`,
    `-I${path.join(ROOT, 'dsp/core')}`,
    path.join(ROOT, 'tests/core/warehouse_param_audio_validation.cpp'),
    path.join(ROOT, 'dsp/core/tape_core.cpp'),
    path.join(ROOT, 'dsp/core/hydra_dsp_c_api.cpp'),
    '-o',
    BIN,
  ],
  { cwd: ROOT, encoding: 'utf8' }
);

if (compileRes.status !== 0) {
  console.error('[audio-params] Compile failed:\n', compileRes.stderr);
  process.exit(compileRes.status || 1);
}

console.log('[audio-params] Running deterministic audio-level validation across all 38 DSP param IDs...');
const t0 = Date.now();
const runRes = spawnSync(BIN, [], { cwd: ROOT, encoding: 'utf8' });
const elapsedMs = Date.now() - t0;

if (runRes.stderr) process.stderr.write(runRes.stderr);
if (runRes.status !== 0) {
  console.error(`[audio-params] Validation FAILED (exit ${runRes.status}):\n${runRes.stdout}`);
  process.exit(runRes.status || 1);
}

const data = JSON.parse(runRes.stdout);
data.elapsedMs = elapsedMs;
fs.writeFileSync(REPORT, JSON.stringify(data, null, 2), 'utf8');

console.log(
  `[audio-params] PASS — ${data.passedCount}/${data.totalParamsTested} params audio-verified ` +
    `(${data.directAudioVerified} direct AUDIO_VERIFIED, ${data.conditionalAudioVerified} CONDITIONAL audio-verified) in ${elapsedMs}ms`
);
