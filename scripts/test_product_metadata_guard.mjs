#!/usr/bin/env node
/**
 * Regression tests for scripts/check_product_metadata.mjs.
 * Verifies exact SemVer numeric core checks (rejecting 0.3.1 vs 0.3.10-beta.1),
 * arbitrary valid JSON whitespace/field order, and real product.json passing.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const SCRIPT = path.join(REPO_ROOT, 'scripts/check_product_metadata.mjs');
const REAL_PRODUCT = path.join(REPO_ROOT, 'plugins/vst3/product.json');

function runCheck(productPath) {
  return spawnSync(process.execPath, [SCRIPT, '--product', productPath], { encoding: 'utf8' });
}

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hydra-meta-guard-test-'));
try {
  // 1. Real product.json must pass
  const rReal = runCheck(REAL_PRODUCT);
  assert.equal(rReal.status, 0, `Real product.json failed: ${rReal.stderr}`);

  const base = JSON.parse(fs.readFileSync(REAL_PRODUCT, 'utf8'));

  // 2. Non-hydra product with valid exact numeric SemVer & weird whitespace/tabs/reordered keys must pass
  const okSynthetic = {
    ...base,
    productId: 'duna_test',
    productName: 'DUNA',
    productVersion: '0.3.1-beta.1',
    versionMajor: 0,
    versionMinor: 3,
    versionPatch: 1,
    buildNumber: 1,
  };
  const okPath = path.join(tmpDir, 'ok_reordered.json');
  const reorderedKeys = Object.keys(okSynthetic).reverse();
  const reorderedObj = {};
  for (const k of reorderedKeys) reorderedObj[k] = okSynthetic[k];
  fs.writeFileSync(okPath, JSON.stringify(reorderedObj, null, '\t').replace(/: /g, ':\t  '), 'utf8');
  const rOk = runCheck(okPath);
  assert.equal(rOk.status, 0, `Expected valid formatted JSON to pass: ${rOk.stderr}`);

  // 3. Prefix mismatch: productVersion "0.3.10-beta.1" with versionPatch=1 MUST FAIL
  const badPatchPrefix = { ...okSynthetic, productVersion: '0.3.10-beta.1', versionPatch: 1 };
  const badPatchPath = path.join(tmpDir, 'bad_patch_prefix.json');
  fs.writeFileSync(badPatchPath, JSON.stringify(badPatchPrefix, null, 2), 'utf8');
  const rBadPatch = runCheck(badPatchPath);
  assert.notEqual(rBadPatch.status, 0, 'Expected 0.3.10-beta.1 vs versionPatch=1 to be REJECTED');
  assert.match(rBadPatch.stderr, /numeric core '0\.3\.10' must exactly equal '0\.3\.1'/);

  // 4. Stable version with mismatched patch (0.3.10 vs 0.3.1) MUST FAIL
  const badStable = {
    ...okSynthetic,
    releaseChannel: 'stable',
    isPrerelease: false,
    productVersion: '0.3.10',
    versionPatch: 1,
  };
  const badStablePath = path.join(tmpDir, 'bad_stable.json');
  fs.writeFileSync(badStablePath, JSON.stringify(badStable, null, 2), 'utf8');
  const rBadStable = runCheck(badStablePath);
  assert.notEqual(rBadStable.status, 0, 'Expected 0.3.10 vs 0.3.1 to be REJECTED');

  console.log('[test_product_metadata_guard] PASS (4/4 metadata guard regression tests passed)');
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
