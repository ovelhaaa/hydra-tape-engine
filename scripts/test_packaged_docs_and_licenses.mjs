#!/usr/bin/env node
/**
 * Automated test verifying:
 *   1. License text integrity (all 5 third-party license texts exist, non-empty,
 *      and contain expected license headers/markers).
 *   2. Packaged documentation link integrity in simulated extracted Linux & Windows
 *      packages (valid stage passes; broken relative link fails; corrupted or
 *      missing bundle license fails).
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const MANIFEST_SCRIPT = path.join(REPO_ROOT, 'scripts/warehouse_dist_manifest.mjs');
const PRODUCT_JSON = path.join(REPO_ROOT, 'plugins/vst3/product.json');

const EXPECTED_LICENSES = [
  { name: 'OFL-Barlow.txt', repoRel: 'ui/native/resources/fonts/OFL-Barlow.txt', marker: /SIL OPEN FONT LICENSE/i },
  { name: 'OFL-IBMPlex.txt', repoRel: 'ui/native/resources/fonts/OFL-IBMPlex.txt', marker: /SIL OPEN FONT LICENSE/i },
  { name: 'VSTGUI-LICENSE.txt', repoRel: 'ui/native/resources/licenses/VSTGUI-LICENSE.txt', marker: /Steinberg|Redistribution and use/i },
  { name: 'VST3-SDK-MIT-LICENSE.txt', repoRel: 'ui/native/resources/licenses/VST3-SDK-MIT-LICENSE.txt', marker: /MIT License|Permission is hereby granted/i },
  { name: 'GEASTACK-APACHE-2.0.txt', repoRel: 'ui/native/resources/licenses/GEASTACK-APACHE-2.0.txt', marker: /Apache License/i },
];

// 1. Canonical repo license text integrity
for (const lic of EXPECTED_LICENSES) {
  const full = path.join(REPO_ROOT, lic.repoRel);
  assert.equal(fs.existsSync(full), true, `Missing canonical license file: ${lic.repoRel}`);
  const txt = fs.readFileSync(full, 'utf8');
  assert.ok(txt.length > 200, `License text unexpectedly short: ${lic.repoRel}`);
  assert.match(txt, lic.marker, `License text missing expected header/terms: ${lic.repoRel}`);
}

function runManifest(args) {
  return spawnSync(process.execPath, [MANIFEST_SCRIPT, ...args], { encoding: 'utf8', cwd: REPO_ROOT });
}

function populateStage(stageDir, platform) {
  fs.mkdirSync(path.join(stageDir, 'licenses'), { recursive: true });
  fs.mkdirSync(path.join(stageDir, 'images'), { recursive: true });
  const bundleDir = path.join(stageDir, 'HYDRA.vst3');
  const binDir =
    platform === 'Windows-x64'
      ? path.join(bundleDir, 'Contents', 'x86_64-win')
      : path.join(bundleDir, 'Contents', 'x86_64-linux');
  const bundleLicDir = path.join(bundleDir, 'Contents', 'Resources', 'licenses');
  fs.mkdirSync(binDir, { recursive: true });
  fs.mkdirSync(bundleLicDir, { recursive: true });
  fs.writeFileSync(path.join(binDir, platform === 'Windows-x64' ? 'HYDRA.vst3' : 'HYDRA.so'), 'dummy-bin');

  for (const lic of EXPECTED_LICENSES) {
    const src = path.join(REPO_ROOT, lic.repoRel);
    fs.copyFileSync(src, path.join(stageDir, 'licenses', lic.name));
    fs.copyFileSync(src, path.join(bundleLicDir, lic.name));
  }

  fs.writeFileSync(path.join(stageDir, 'README.txt'), 'HYDRA README');
  fs.copyFileSync(path.join(REPO_ROOT, 'docs/user/QUICK_START.md'), path.join(stageDir, 'QUICK_START.md'));
  fs.copyFileSync(path.join(REPO_ROOT, 'docs/user/USER_MANUAL.md'), path.join(stageDir, 'USER_MANUAL.md'));
  fs.copyFileSync(
    path.join(REPO_ROOT, platform === 'Windows-x64' ? 'docs/user/INSTALL_WINDOWS.md' : 'docs/user/INSTALL_LINUX.md'),
    path.join(stageDir, 'INSTALL.md')
  );
  fs.copyFileSync(path.join(REPO_ROOT, 'docs/user/TROUBLESHOOTING.md'), path.join(stageDir, 'TROUBLESHOOTING.md'));
  fs.copyFileSync(path.join(REPO_ROOT, 'CHANGELOG.md'), path.join(stageDir, 'CHANGELOG.md'));
  fs.copyFileSync(path.join(REPO_ROOT, 'docs/user/KNOWN_ISSUES.md'), path.join(stageDir, 'KNOWN_ISSUES.md'));
  fs.copyFileSync(path.join(REPO_ROOT, 'THIRD_PARTY_NOTICES.md'), path.join(stageDir, 'THIRD_PARTY_NOTICES.md'));
  fs.copyFileSync(
    path.join(REPO_ROOT, 'ui/native/resources/licenses/LICENSE_NOTICE.txt'),
    path.join(stageDir, 'LICENSE_NOTICE.txt')
  );
  fs.copyFileSync(
    path.join(REPO_ROOT, 'docs/user/images/hydra_default_editor.png'),
    path.join(stageDir, 'images/hydra_default_editor.png')
  );

  if (platform === 'Linux-x64') {
    fs.copyFileSync(path.join(REPO_ROOT, 'installer/linux/install.sh'), path.join(stageDir, 'install.sh'));
    fs.copyFileSync(path.join(REPO_ROOT, 'installer/linux/uninstall.sh'), path.join(stageDir, 'uninstall.sh'));
  }

  const wbi = runManifest([
    'write-build-info',
    '--product', PRODUCT_JSON,
    '--out', path.join(stageDir, 'BUILD_INFO.json'),
    '--platform', platform === 'Windows-x64' ? 'Windows' : 'Linux',
    '--arch', 'x64',
    '--compiler', 'test-compiler',
    '--config', 'Release',
  ]);
  assert.equal(wbi.status, 0, wbi.stderr);

  const wc = runManifest([
    'write-checksums',
    '--dir', stageDir,
    '--out', path.join(stageDir, 'CHECKSUMS.sha256'),
  ]);
  assert.equal(wc.status, 0, wc.stderr);
}

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hydra-docs-lic-test-'));
try {
  // 2. Both Linux & Windows staged packages must pass audit-stage with zero broken links & intact licenses
  for (const plat of ['Linux-x64', 'Windows-x64']) {
    const sDir = path.join(tmpDir, `valid_${plat}`);
    populateStage(sDir, plat);
    const res = runManifest(['audit-stage', '--product', PRODUCT_JSON, '--dir', sDir, '--platform', plat]);
    assert.equal(res.status, 0, `Valid ${plat} stage failed audit:\n${res.stderr}\n${res.stdout}`);
  }

  // 3. Broken local link inside packaged Markdown MUST fail audit-stage
  const brokenLinkDir = path.join(tmpDir, 'broken_link');
  populateStage(brokenLinkDir, 'Linux-x64');
  fs.appendFileSync(path.join(brokenLinkDir, 'QUICK_START.md'), '\nSee [Missing Guide](NON_EXISTENT_GUIDE.md).\n');
  runManifest(['write-checksums', '--dir', brokenLinkDir, '--out', path.join(brokenLinkDir, 'CHECKSUMS.sha256')]);
  const rBroken = runManifest(['audit-stage', '--product', PRODUCT_JSON, '--dir', brokenLinkDir, '--platform', 'Linux-x64']);
  assert.notEqual(rBroken.status, 0, 'Broken local relative link must fail audit-stage');
  assert.match(rBroken.stderr, /Broken local Markdown link/);

  // 4. Missing bundle license (e.g. VST3-SDK-MIT-LICENSE.txt) MUST fail audit-stage
  const missingLicDir = path.join(tmpDir, 'missing_bundle_lic');
  populateStage(missingLicDir, 'Linux-x64');
  fs.unlinkSync(path.join(missingLicDir, 'HYDRA.vst3/Contents/Resources/licenses/VST3-SDK-MIT-LICENSE.txt'));
  runManifest(['write-checksums', '--dir', missingLicDir, '--out', path.join(missingLicDir, 'CHECKSUMS.sha256')]);
  const rMissingLic = runManifest(['audit-stage', '--product', PRODUCT_JSON, '--dir', missingLicDir, '--platform', 'Linux-x64']);
  assert.notEqual(rMissingLic.status, 0, 'Missing bundle license must fail audit-stage');
  assert.match(rMissingLic.stderr, /Missing required license text/);

  // 5. Tampered license content inside bundle MUST fail audit-stage
  const tamperedLicDir = path.join(tmpDir, 'tampered_lic');
  populateStage(tamperedLicDir, 'Windows-x64');
  fs.writeFileSync(path.join(tamperedLicDir, 'HYDRA.vst3/Contents/Resources/licenses/GEASTACK-APACHE-2.0.txt'), 'corrupted');
  runManifest(['write-checksums', '--dir', tamperedLicDir, '--out', path.join(tamperedLicDir, 'CHECKSUMS.sha256')]);
  const rTampered = runManifest(['audit-stage', '--product', PRODUCT_JSON, '--dir', tamperedLicDir, '--platform', 'Windows-x64']);
  assert.notEqual(rTampered.status, 0, 'Tampered license text must fail audit-stage');
  assert.match(rTampered.stderr, /License text content mismatch/);

  console.log('[test_packaged_docs_and_licenses] PASS (all license integrity & packaged link tests passed)');
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
