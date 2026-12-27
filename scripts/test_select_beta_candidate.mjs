#!/usr/bin/env node
/**
 * Unit tests for scripts/select_beta_candidate.mjs.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const SCRIPT = path.join(REPO_ROOT, 'scripts/select_beta_candidate.mjs');

function runTool(args) {
  return spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8', cwd: REPO_ROOT });
}

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hydra-cand-test-'));
try {
  const fakeWin = path.join(tmpDir, 'Warehouse-HYDRA-0.3.0-beta.1-Windows-x64-Setup.exe');
  const fakeLin = path.join(tmpDir, 'Warehouse-HYDRA-0.3.0-beta.1-Linux-x64.tar.gz');
  fs.writeFileSync(fakeWin, 'fake-win-setup');
  fs.writeFileSync(fakeLin, 'fake-lin-tar');

  const sha = '0123456789abcdef0123456789abcdef01234567';

  // 1. Unapproved PR verification build succeeds with UNAPPROVED_CI_VERIFICATION_BUILD
  const outUnapproved = path.join(tmpDir, 'unapproved.json');
  const r1 = runTool([
    '--candidate-id', 'pr-81-verify',
    '--commit', sha,
    '--run-id', '999999',
    '--artifact', `Windows-x64:${fakeWin}`,
    '--check', 'linux-dist=PASS',
    '--check', 'windows-dist=PASS',
    '--out-json', outUnapproved,
  ]);
  assert.equal(r1.status, 0, r1.stderr);
  const m1 = JSON.parse(fs.readFileSync(outUnapproved, 'utf8'));
  assert.equal(m1.approvalStatus, 'UNAPPROVED_CI_VERIFICATION_BUILD');
  assert.equal(m1.approvedBy, null);

  // 2. Maintainer approval MUST be refused when any mandatory check is not PASS
  const outRefused = path.join(tmpDir, 'refused.json');
  const r2 = runTool([
    '--candidate-id', 'hydra-0.3.0-beta.1-c1',
    '--commit', sha,
    '--run-id', '999999',
    '--artifact', `Windows-x64:${fakeWin}`,
    '--check', 'linux-dist=PASS',
    '--check', 'windows-dist=FAIL',
    '--approve-by', 'ovelhaaa',
    '--out-json', outRefused,
  ]);
  assert.notEqual(r2.status, 0, 'Must refuse maintainer approval when a mandatory check failed');
  assert.equal(fs.existsSync(outRefused), false);

  // 3. Explicit maintainer approval with all mandatory checks PASS succeeds & emits JSON + MD
  const evidence = path.join(tmpDir, 'beta-evidence.json');
  fs.writeFileSync(path.join(tmpDir, 'portable.zip'), 'portable');
  const recorded = spawnSync(process.execPath, ['scripts/record_beta_evidence.mjs', tmpDir, tmpDir, evidence], {
    cwd: REPO_ROOT, env: { ...process.env, TARGET_SHA: sha, GITHUB_RUN_ID: '999999' },
  });
  assert.equal(recorded.status, 0, recorded.stderr.toString());
  const outApproved = path.join(tmpDir, 'approved.json');
  const outMd = path.join(tmpDir, 'approved.md');
  const r3 = runTool([
    '--candidate-id', 'hydra-0.3.0-beta.1-c1',
    '--commit', sha,
    '--run-id', '999999',
    '--evidence', evidence,
    '--artifact', `Windows-x64:${fakeWin}`,
    '--artifact', `Linux-x64:${fakeLin}`,
    '--check', 'linux-dist=PASS',
    '--check', 'windows-dist=PASS',
    '--approve-by', 'ovelhaaa',
    '--out-json', outApproved,
    '--out-md', outMd,
  ]);
  assert.equal(r3.status, 0, r3.stderr);
  const m3 = JSON.parse(fs.readFileSync(outApproved, 'utf8'));
  assert.equal(m3.approvalStatus, 'MAINTAINER_APPROVED_BETA_CANDIDATE');
  assert.equal(m3.approvedBy, 'ovelhaaa');
  assert.equal(m3.artifacts.length, 2);
  assert.equal(m3.codeSigned, false);
  const md = fs.readFileSync(outMd, 'utf8');
  assert.match(md, /MAINTAINER_APPROVED_BETA_CANDIDATE/);
  assert.match(md, /do \*\*not\*\* override Windows SmartScreen/i);

  // 4. Short/invalid commit SHA rejected
  const r4 = runTool([
    '--candidate-id', 'bad-sha',
    '--commit', '1234567',
    '--run-id', '999999',
    '--artifact', `Linux-x64:${fakeLin}`,
    '--check', 'linux-dist=PASS',
    '--out-json', path.join(tmpDir, 'bad.json'),
  ]);
  assert.notEqual(r4.status, 0);

  const args = ['--candidate-id', 'test', '--commit', sha, '--run-id', '999999',
    '--artifact', 'Windows-x64:' + fakeWin, '--approve-by', 'tester', '--evidence', evidence,
    '--out-json', path.join(tmpDir, 'negative.json'), '--check', 'linux-dist=PASS'];
  assert.notEqual(runTool(args).status, 0);
  args.push('--check', 'windows-dist=PASS');
  assert.equal(runTool(args).status, 0);
  assert.notEqual(runTool([...args, '--check', 'linux-dist=PASS']).status, 0);
  assert.notEqual(runTool(args.map(v => v === '999999' ? '888888' : v)).status, 0);
  const invalid = path.join(tmpDir, 'invalid.json');
  fs.writeFileSync(invalid, '{}');
  assert.notEqual(runTool([...args, '--product', invalid]).status, 0);
  fs.appendFileSync(fakeWin, 'different bytes');
  assert.notEqual(runTool(args).status, 0);
  console.log('[test_select_beta_candidate] PASS');
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
