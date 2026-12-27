#!/usr/bin/env node
/**
 * Automated test suite for scripts/generate_perf_report.mjs.
 * Covers valid, omitted, missing-file, missing-operand, invalid-JSON,
 * missing-perf-section, missing/invalid stability metrics, FAIL metrics,
 * and incompatible commit/version refusal.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT = path.resolve(__dirname, 'generate_perf_report.mjs');

function runGen(args) {
  return spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' });
}

function makeValidReport(platform, overrides = {}) {
  return {
    overallStatus: 'PASS',
    environment: {
      pluginName: 'HYDRA',
      pluginVersion: '0.3.0-beta.1',
      platform,
      compiler: platform === 'Linux x64' ? 'GCC 13.3.0' : 'clang-cl 19.1.5',
      gitCommit: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      sdkVersion: 'v3.8.1_build_84',
      runProfile: 'quick',
      timestampUtc: '2026-12-26T22:00:00Z',
      ...(overrides.environment || {}),
    },
    results: overrides.results ?? [
      {
        id: 'perf.cpu_and_multi_instance',
        status: 'PASS',
        summary: 'OK',
        metrics: {
          perf_checked_blocks: 12000,
          perf_failed_blocks: 0,
          perf_nan_inf_samples: 0,
          perf_nan_inf_left_samples: 0,
          perf_nan_inf_right_samples: 0,
          perf_nan_inf_affected_frames: 0,
        },
      },
    ],
    benchmarks: overrides.benchmarks ?? [
      {
        modeName: 'Init Preset (48k/128)',
        sampleRate: 48000,
        blockSize: 128,
        editorOpen: false,
        instanceCount: 1,
        parallel: false,
        meanUs: 28.5,
        p95Us: 30.1,
        p99Us: 35.0,
        maxUs: 44.0,
        budgetPct: 1.07,
        rssMb: 48.2,
      },
    ],
    memorySamples: [
      { phase: '01_startup', rssMb: 5.0, deltaKb: 0, measurementKind: 'os-rss' },
    ],
  };
}

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hydra-perf-report-test-'));
try {
  const linuxOk = path.join(tmpDir, 'linux_ok.json');
  const winOk = path.join(tmpDir, 'win_ok.json');
  fs.writeFileSync(linuxOk, JSON.stringify(makeValidReport('Linux x64')));
  fs.writeFileSync(winOk, JSON.stringify(makeValidReport('Windows x64')));

  // 1. Missing operand on recognized flag (--windows with no argument) -> exit 2
  const out1 = path.join(tmpDir, 'out1.md');
  const r1 = runGen(['--out', out1, '--linux', linuxOk, '--windows']);
  assert.notEqual(r1.status, 0, 'Missing operand for --windows must fail');
  assert.equal(fs.existsSync(out1), false, 'Output file must not be created on CLI error');

  // 2. Explicitly supplied missing file -> exit non-zero and do not write output
  const out2 = path.join(tmpDir, 'out2.md');
  const r2 = runGen(['--out', out2, '--linux', path.join(tmpDir, 'does_not_exist.json')]);
  assert.notEqual(r2.status, 0, 'Missing supplied report file must fail');
  assert.equal(fs.existsSync(out2), false, 'Output file must not be created when input file is missing');

  // 3. Invalid JSON -> exit non-zero
  const badJson = path.join(tmpDir, 'bad.json');
  fs.writeFileSync(badJson, '{ invalid json');
  const out3 = path.join(tmpDir, 'out3.md');
  const r3 = runGen(['--out', out3, '--linux', badJson]);
  assert.notEqual(r3.status, 0, 'Invalid JSON must fail');
  assert.equal(fs.existsSync(out3), false);

  // 4. Valid two-platform report -> PASS with exact measured metrics
  const out4 = path.join(tmpDir, 'out4.md');
  const r4 = runGen(['--out', out4, '--linux', linuxOk, '--windows', winOk, '--run-id', '12345']);
  assert.equal(r4.status, 0, `Valid two-platform report failed: ${r4.stderr}`);
  const md4 = fs.readFileSync(out4, 'utf8');
  assert.match(md4, /Consolidated Status:\*\* \*\*PASS\*\*/);
  assert.match(md4, /`12000`/);
  assert.match(md4, /Left: `0`, Right: `0`, Affected Frames: `0`/);
  assert.match(md4, /12345/);

  // 5. Intentionally single-platform report -> succeeds, omitted platform marked NOT TESTED
  const out5 = path.join(tmpDir, 'out5.md');
  const r5 = runGen(['--out', out5, '--linux', linuxOk]);
  assert.equal(r5.status, 0, `Single-platform report failed: ${r5.stderr}`);
  const md5 = fs.readFileSync(out5, 'utf8');
  assert.match(md5, /\| Windows x64 \| \*\*NOT TESTED\*\*/);
  assert.match(md5, /Consolidated Status:\*\* \*\*INCOMPLETE\*\*/);

  // 6. Missing perf section (--no-perf) -> NOT TESTED, NEVER "0 observed"
  const noPerfPath = path.join(tmpDir, 'no_perf.json');
  fs.writeFileSync(noPerfPath, JSON.stringify(makeValidReport('Linux x64', { results: [], benchmarks: [] })));
  const out6 = path.join(tmpDir, 'out6.md');
  const r6 = runGen(['--out', out6, '--linux', noPerfPath]);
  assert.equal(r6.status, 0);
  const md6 = fs.readFileSync(out6, 'utf8');
  assert.match(md6, /Performance & Stability Classification:\*\* \*\*NOT TESTED\*\*/);
  assert.doesNotMatch(md6, /`0` observed/);

  // 7. Missing perf_nan_inf_samples / perf_checked_blocks / perf_failed_blocks -> INCOMPLETE
  for (const dropKey of ['perf_nan_inf_samples', 'perf_checked_blocks', 'perf_failed_blocks']) {
    const rep = makeValidReport('Linux x64');
    delete rep.results[0].metrics[dropKey];
    const p = path.join(tmpDir, `drop_${dropKey}.json`);
    const outP = path.join(tmpDir, `out_${dropKey}.md`);
    fs.writeFileSync(p, JSON.stringify(rep));
    const r = runGen(['--out', outP, '--linux', p]);
    assert.equal(r.status, 0);
    const md = fs.readFileSync(outP, 'utf8');
    assert.match(md, /Performance & Stability Classification:\*\* \*\*INCOMPLETE\*\*/, `Dropping ${dropKey} must yield INCOMPLETE`);
    assert.match(md, /\*\*NOT MEASURED\*\*/);
  }

  // 8. Invalid/non-numeric metric -> INCOMPLETE
  const nonNumRep = makeValidReport('Linux x64');
  nonNumRep.results[0].metrics.perf_nan_inf_samples = 'none';
  const nonNumPath = path.join(tmpDir, 'non_num.json');
  const out8 = path.join(tmpDir, 'out8.md');
  fs.writeFileSync(nonNumPath, JSON.stringify(nonNumRep));
  assert.equal(runGen(['--out', out8, '--linux', nonNumPath]).status, 0);
  const md8 = fs.readFileSync(out8, 'utf8');
  assert.match(md8, /Performance & Stability Classification:\*\* \*\*INCOMPLETE\*\*/);
  assert.match(md8, /\*\*INVALID\*\*/);

  // 9. Non-zero NaN/Inf -> FAIL
  const failRep = makeValidReport('Linux x64');
  failRep.results[0].status = 'FAIL';
  failRep.results[0].metrics.perf_nan_inf_samples = 4;
  const failPath = path.join(tmpDir, 'fail_nan.json');
  const out9 = path.join(tmpDir, 'out9.md');
  fs.writeFileSync(failPath, JSON.stringify(failRep));
  assert.equal(runGen(['--out', out9, '--linux', failPath]).status, 0);
  assert.match(fs.readFileSync(out9, 'utf8'), /Performance & Stability Classification:\*\* \*\*FAIL\*\*/);

  // 10. Incompatible commit SHAs across Linux & Windows -> rejected with non-zero exit
  const winDiffCommit = path.join(tmpDir, 'win_diff_commit.json');
  fs.writeFileSync(
    winDiffCommit,
    JSON.stringify(makeValidReport('Windows x64', { environment: { gitCommit: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb' } }))
  );
  const out10 = path.join(tmpDir, 'out10.md');
  const r10 = runGen(['--out', out10, '--linux', linuxOk, '--windows', winDiffCommit]);
  assert.notEqual(r10.status, 0, 'Incompatible commit SHAs across platforms must be rejected');
  assert.equal(fs.existsSync(out10), false);

  // 11. Incompatible versions across Linux & Windows -> rejected with non-zero exit
  const winDiffVer = path.join(tmpDir, 'win_diff_ver.json');
  fs.writeFileSync(
    winDiffVer,
    JSON.stringify(makeValidReport('Windows x64', { environment: { pluginVersion: '0.3.0-beta.2' } }))
  );
  const out11 = path.join(tmpDir, 'out11.md');
  const r11 = runGen(['--out', out11, '--linux', linuxOk, '--windows', winDiffVer]);
  assert.notEqual(r11.status, 0, 'Incompatible plugin versions across platforms must be rejected');
  assert.equal(fs.existsSync(out11), false);

  for (const field of [null, 'p95Us', 'p99Us', 'budgetPct', 'rssMb']) {
    const report = makeValidReport('Linux x64');
    if (field) report.benchmarks[0][field] = -1;
    else report.benchmarks = [];
    fs.writeFileSync(linuxOk, JSON.stringify(report));
    const result = runGen(['--out', out11, '--linux', linuxOk, '--windows', winOk]);
    assert.equal(result.status, 0, result.stderr);
    assert.match(fs.readFileSync(out11, 'utf8'), /Linux x64 \| \*\*INCOMPLETE/);
  }
  console.log('[test_generate_perf_report] PASS');
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
