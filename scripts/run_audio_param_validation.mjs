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

// Cross-check report integrity against canonical 38-parameter inventory
const inventory = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'ui/hydra/model/hydra_param_inventory.json'), 'utf8')
);
const expectedById = new Map(inventory.parameters.map((p) => [p.id, p]));
const seenIds = new Set();
const violations = [];

if (!Array.isArray(data.results)) {
  violations.push('Report results field is missing or not an array');
} else {
  for (const row of data.results) {
    if (!Number.isInteger(row.id) || row.id < 0 || row.id >= inventory.dspParamCount) {
      violations.push(`Invalid parameter id: ${row.id}`);
      continue;
    }
    if (seenIds.has(row.id)) {
      violations.push(`Duplicate parameter id in report: ${row.id}`);
    }
    seenIds.add(row.id);

    const expected = expectedById.get(row.id);
    if (!expected) {
      violations.push(`Unexpected parameter id not in inventory: ${row.id}`);
    } else if (row.key !== expected.key) {
      violations.push(`Key mismatch for id ${row.id}: report=${row.key} vs inventory=${expected.key}`);
    }

    for (const numField of ['baselineVal', 'testVal', 'diffRms', 'diffPeak', 'stereoDiffDelta', 'testPeak']) {
      if (typeof row[numField] !== 'number' || !Number.isFinite(row[numField])) {
        violations.push(`Non-finite ${numField} for id ${row.id} (${row.key}): ${row[numField]}`);
      }
    }
    if (row.allFinite !== true) {
      violations.push(`allFinite !== true for id ${row.id} (${row.key})`);
    }
    if (row.passed !== true) {
      violations.push(`passed !== true for id ${row.id} (${row.key})`);
    }
  }

  for (const [id, entry] of expectedById.entries()) {
    if (!seenIds.has(id)) {
      violations.push(`Missing supported DSP parameter id ${id} (${entry.key})`);
    }
  }
}

const persistentCount = inventory.parameters.filter((p) => p.id !== 29).length;
const momentaryCommandCount = inventory.parameters.filter((p) => p.id === 29).length;

if (data.totalParamsTested !== inventory.dspParamCount) {
  violations.push(`totalParamsTested=${data.totalParamsTested}, expected ${inventory.dspParamCount}`);
}
if (data.passedCount !== inventory.dspParamCount) {
  violations.push(`passedCount=${data.passedCount}, expected ${inventory.dspParamCount}`);
}
if (data.directAudioVerified + data.conditionalAudioVerified !== inventory.dspParamCount) {
  violations.push(
    `direct (${data.directAudioVerified}) + conditional (${data.conditionalAudioVerified}) != ${inventory.dspParamCount}`
  );
}
if (persistentCount !== 37 || momentaryCommandCount !== 1) {
  violations.push(
    `Expected 37 persistent fields + 1 momentary reset command, got ${persistentCount} + ${momentaryCommandCount}`
  );
}

data.verification = {
  scope: 'native_cpp_dsp_parameter_level',
  note: 'Native C++ DSP parameter-level validation (distinct from browser-to-DSP audio verification).',
  persistentControlFields: persistentCount,
  momentaryResetCommands: momentaryCommandCount,
  uniqueIdsVerified: seenIds.size,
  violations,
  passed: violations.length === 0,
};

fs.writeFileSync(REPORT, JSON.stringify(data, null, 2), 'utf8');

if (violations.length > 0) {
  console.error('[audio-params] Report verification FAILED:\n  - ' + violations.join('\n  - '));
  process.exit(1);
}

console.log(
  `[audio-params] PASS — ${data.passedCount}/${data.totalParamsTested} params audio-verified ` +
    `(${data.directAudioVerified} direct AUDIO_VERIFIED, ${data.conditionalAudioVerified} CONDITIONAL audio-verified; ` +
    `${persistentCount} persistent fields + ${momentaryCommandCount} momentary reset command) in ${elapsedMs}ms`
);
