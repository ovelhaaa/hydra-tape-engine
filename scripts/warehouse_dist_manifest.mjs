#!/usr/bin/env node
/**
 * Warehouse Plugins — Reusable Distribution Manifest, Checksum & Package Auditor
 *
 * Metadata-driven utility designed for reuse across Warehouse Plugins products
 * (HYDRA, Duna, Morse, Apollo, LumniVibe) using each plugin's `product.json`.
 *
 * Commands:
 *   node scripts/warehouse_dist_manifest.mjs print-vars --product <product.json> [--format sh|json]
 *   node scripts/warehouse_dist_manifest.mjs write-build-info --product <product.json> --out <BUILD_INFO.json> [options]
 *   node scripts/warehouse_dist_manifest.mjs write-checksums --dir <stageDir> --out <CHECKSUMS.sha256>
 *   node scripts/warehouse_dist_manifest.mjs audit-stage --product <product.json> --dir <stageDir> --platform <Windows-x64|Linux-x64>
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');

function parseCli(argv) {
  const cmd = argv[2];
  const opts = {};
  for (let i = 3; i < argv.length; i++) {
    const arg = argv[i];
    if (arg.startsWith('--')) {
      const key = arg.slice(2);
      const next = argv[i + 1];
      if (next !== undefined && !next.startsWith('--')) {
        opts[key] = next;
        i++;
      } else {
        opts[key] = true;
      }
    }
  }
  return { cmd, opts };
}

function loadProduct(productPath) {
  const full = path.resolve(productPath || path.join(REPO_ROOT, 'plugins/vst3/product.json'));
  return JSON.parse(fs.readFileSync(full, 'utf8'));
}

function getGitSha() {
  try {
    return execFileSync('git', ['-C', REPO_ROOT, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  } catch {
    return 'unknown';
  }
}

function getGeaStackVersion() {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'package.json'), 'utf8'));
    return pkg.devDependencies?.['@geastack/compiler'] || 'unknown';
  } catch {
    return 'unknown';
  }
}

function sha256File(filePath) {
  const h = crypto.createHash('sha256');
  h.update(fs.readFileSync(filePath));
  return h.digest('hex');
}

function walkFilesSorted(rootDir, currentDir = rootDir, out = []) {
  const entries = fs.readdirSync(currentDir, { withFileTypes: true });
  entries.sort((a, b) => a.name.localeCompare(b.name));
  for (const e of entries) {
    const full = path.join(currentDir, e.name);
    if (e.isDirectory()) {
      walkFilesSorted(rootDir, full, out);
    } else if (e.isFile()) {
      out.push(path.relative(rootDir, full).replace(/\\/g, '/'));
    }
  }
  return out;
}

function cmdPrintVars(opts) {
  const meta = loadProduct(opts.product);
  const baseName = `${meta.vendorSlug}-${meta.productName}-${meta.productVersion}`;
  const payload = {
    PRODUCT_ID: meta.productId,
    PRODUCT_NAME: meta.productName,
    PRODUCT_FULL_NAME: meta.productFullName,
    SUBTITLE: meta.subtitle,
    VENDOR: meta.vendor,
    VENDOR_SLUG: meta.vendorSlug,
    PRODUCT_VERSION: meta.productVersion,
    VERSION_NUMERIC: `${meta.versionMajor}.${meta.versionMinor}.${meta.versionPatch}.${meta.buildNumber}`,
    RELEASE_CHANNEL: meta.releaseChannel,
    BUILD_NUMBER: String(meta.buildNumber),
    PLUGIN_FORMAT: meta.pluginFormat,
    BUNDLE_NAME: meta.bundleName,
    VST3_SDK_TAG: meta.vst3SdkTag,
    GEASTACK_VERSION: getGeaStackVersion(),
    STATE_FORMAT_VERSION: String(meta.stateFormatVersion),
    PRESET_FORMAT_VERSION: String(meta.presetFormatVersion),
    PACKAGE_BASE_NAME: baseName,
    WINDOWS_ZIP_NAME: `${baseName}-Windows-x64.zip`,
    WINDOWS_SETUP_BASE: `${baseName}-Windows-x64-Setup`,
    WINDOWS_SETUP_NAME: `${baseName}-Windows-x64-Setup.exe`,
    LINUX_TAR_NAME: `${baseName}-Linux-x64.tar.gz`,
    WINDOWS_APP_ID: meta.windowsInstaller?.appId || '',
    WINDOWS_DISPLAY_NAME: meta.windowsInstaller?.displayName || `${meta.vendor} ${meta.productName}`,
  };

  if (opts.format === 'json') {
    console.log(JSON.stringify(payload, null, 2));
    return;
  }

  for (const [k, v] of Object.entries(payload)) {
    const escaped = String(v).replace(/'/g, "'\\''");
    console.log(`${k}='${escaped}'`);
  }
}

function cmdWriteBuildInfo(opts) {
  const meta = loadProduct(opts.product);
  const outPath = path.resolve(opts.out);
  const gitCommit = opts['git-commit'] || getGitSha();
  const buildDateUtc = opts['date-utc'] || new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
  const platform = opts.platform || process.platform;
  const architecture = opts.arch || 'x64';
  const compiler = opts.compiler || 'unknown';
  const sdkVersion = opts['sdk-version'] || meta.vst3SdkTag;
  const geaStackVersion = opts['geastack-version'] || getGeaStackVersion();
  const buildConfig = opts.config || 'Release';

  const info = {
    product: meta.productName,
    productFullName: meta.productFullName,
    subtitle: meta.subtitle,
    vendor: meta.vendor,
    version: meta.productVersion,
    versionNumeric: `${meta.versionMajor}.${meta.versionMinor}.${meta.versionPatch}.${meta.buildNumber}`,
    releaseChannel: meta.releaseChannel,
    buildNumber: meta.buildNumber,
    pluginFormat: meta.pluginFormat,
    bundleName: meta.bundleName,
    stateFormatVersion: meta.stateFormatVersion,
    presetFormatVersion: meta.presetFormatVersion,
    gitCommit,
    buildDateUtc,
    platform,
    architecture,
    compiler,
    vst3SdkVersion: sdkVersion,
    geaStackVersion,
    buildConfiguration: buildConfig,
  };

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(info, null, 2) + '\n', 'utf8');
  console.log(`[warehouse_dist_manifest] Wrote ${outPath}`);
}

function cmdWriteChecksums(opts) {
  const stageDir = path.resolve(opts.dir);
  const outPath = path.resolve(opts.out || path.join(stageDir, 'CHECKSUMS.sha256'));
  const outRel = path.relative(stageDir, outPath).replace(/\\/g, '/');

  const files = walkFilesSorted(stageDir).filter((rel) => rel !== outRel);
  const lines = files.map((rel) => `${sha256File(path.join(stageDir, rel))}  ${rel}`);
  fs.writeFileSync(outPath, lines.join('\n') + '\n', 'utf8');
  console.log(`[warehouse_dist_manifest] Wrote ${lines.length} SHA-256 checksums to ${outPath}`);
}

function cmdAuditStage(opts) {
  const meta = loadProduct(opts.product);
  const stageDir = path.resolve(opts.dir);
  const platform = opts.platform || 'Linux-x64';
  const failures = [];

  const requiredFiles = [
    'README.txt',
    'QUICK_START.md',
    'USER_MANUAL.md',
    'INSTALL.md',
    'TROUBLESHOOTING.md',
    'CHANGELOG.md',
    'KNOWN_ISSUES.md',
    'THIRD_PARTY_NOTICES.md',
    'LICENSE_NOTICE.txt',
    'BUILD_INFO.json',
    'CHECKSUMS.sha256',
    'images/hydra_default_editor.png',
  ];

  for (const rel of requiredFiles) {
    if (!fs.existsSync(path.join(stageDir, rel))) {
      failures.push(`Missing required distribution file: ${rel}`);
    }
  }

  // Verify all 5 third-party license texts in BOTH top-level licenses/ AND inside HYDRA.vst3/Contents/Resources/licenses/
  const requiredLicenses = [
    { name: 'OFL-Barlow.txt', repoRel: 'ui/native/resources/fonts/OFL-Barlow.txt' },
    { name: 'OFL-IBMPlex.txt', repoRel: 'ui/native/resources/fonts/OFL-IBMPlex.txt' },
    { name: 'VSTGUI-LICENSE.txt', repoRel: 'ui/native/resources/licenses/VSTGUI-LICENSE.txt' },
    { name: 'VST3-SDK-MIT-LICENSE.txt', repoRel: 'ui/native/resources/licenses/VST3-SDK-MIT-LICENSE.txt' },
    { name: 'GEASTACK-APACHE-2.0.txt', repoRel: 'ui/native/resources/licenses/GEASTACK-APACHE-2.0.txt' },
  ];

  const bundleDir = path.join(stageDir, meta.bundleName);
  if (!fs.existsSync(bundleDir) || !fs.statSync(bundleDir).isDirectory()) {
    failures.push(`Missing VST3 bundle directory: ${meta.bundleName}`);
  } else {
    const binRel =
      platform === 'Windows-x64'
        ? path.join('Contents', 'x86_64-win', meta.bundleName)
        : path.join('Contents', 'x86_64-linux', `${meta.productName}.so`);
    if (!fs.existsSync(path.join(bundleDir, binRel))) {
      failures.push(`Missing platform plugin binary inside bundle: ${meta.bundleName}/${binRel}`);
    }

    for (const lic of requiredLicenses) {
      const topLicPath = path.join(stageDir, 'licenses', lic.name);
      const bundleLicPath = path.join(bundleDir, 'Contents', 'Resources', 'licenses', lic.name);
      const repoLicPath = path.join(REPO_ROOT, lic.repoRel);
      const expectedHash = fs.existsSync(repoLicPath) ? sha256File(repoLicPath) : null;

      for (const [locLabel, p] of [
        [`licenses/${lic.name}`, topLicPath],
        [`${meta.bundleName}/Contents/Resources/licenses/${lic.name}`, bundleLicPath],
      ]) {
        if (!fs.existsSync(p) || !fs.statSync(p).isFile()) {
          failures.push(`Missing required license text: ${locLabel}`);
        } else if (fs.statSync(p).size === 0) {
          failures.push(`License text is empty: ${locLabel}`);
        } else if (expectedHash && sha256File(p) !== expectedHash) {
          failures.push(`License text content mismatch vs canonical repo file: ${locLabel}`);
        }
      }
    }
  }

  if (platform === 'Linux-x64') {
    for (const script of ['install.sh', 'uninstall.sh']) {
      if (!fs.existsSync(path.join(stageDir, script))) {
        failures.push(`Missing Linux helper script: ${script}`);
      }
    }
  }

  // Verify zero broken local relative links inside packaged Markdown documentation
  const allFiles = walkFilesSorted(stageDir);
  const mdLinkRe = /!?\[[^\]]*\]\(([^)]+)\)/g;
  for (const rel of allFiles) {
    if (!rel.toLowerCase().endsWith('.md')) continue;
    const absMd = path.join(stageDir, rel);
    const mdContent = fs.readFileSync(absMd, 'utf8');
    let m;
    while ((m = mdLinkRe.exec(mdContent)) !== null) {
      let target = m[1].trim();
      // Strip optional markdown link title
      target = target.replace(/\s+["'][^"']*["']$/, '').replace(/^<|>$/g, '');
      if (
        !target ||
        target.startsWith('#') ||
        /^https?:\/\//i.test(target) ||
        /^mailto:/i.test(target)
      ) {
        continue;
      }
      const withoutHash = target.split('#')[0];
      if (!withoutHash) continue;
      const resolved = path.resolve(path.dirname(absMd), withoutHash);
      const relFromStage = path.relative(stageDir, resolved);
      if (relFromStage.startsWith('..') || path.isAbsolute(relFromStage)) {
        failures.push(`Broken external-escape Markdown link in ${rel}: '${target}'`);
      } else if (!fs.existsSync(resolved)) {
        failures.push(`Broken local Markdown link in ${rel}: '${target}' (resolved target not found in package)`);
      }
    }
  }

  // Scan all files for forbidden dev/debug/user artifacts
  const forbiddenExt = ['.pdb', '.debug', '.dbg', '.ilk', '.exp', '.lib', '.obj', '.o', '.a', '.pyc'];
  const forbiddenSegments = ['node_modules', '.git', 'CMakeFiles', 'CMakeCache.txt', '.DS_Store', 'preferences.json'];

  for (const rel of allFiles) {
    const lower = rel.toLowerCase();
    for (const ext of forbiddenExt) {
      if (lower.endsWith(ext)) {
        failures.push(`Forbidden debug/build file found in public package: ${rel}`);
      }
    }
    for (const seg of forbiddenSegments) {
      if (rel.split('/').includes(seg)) {
        failures.push(`Forbidden dev/user artifact found in public package: ${rel}`);
      }
    }
  }

  // Verify BUILD_INFO.json fields & absence of build-machine absolute paths
  const buildInfoPath = path.join(stageDir, 'BUILD_INFO.json');
  if (fs.existsSync(buildInfoPath)) {
    const raw = fs.readFileSync(buildInfoPath, 'utf8');
    const info = JSON.parse(raw);
    const mustHave = [
      'product',
      'vendor',
      'version',
      'releaseChannel',
      'gitCommit',
      'buildDateUtc',
      'platform',
      'architecture',
      'compiler',
      'vst3SdkVersion',
      'geaStackVersion',
      'buildConfiguration',
    ];
    for (const k of mustHave) {
      if (!info[k] || String(info[k]).trim().length === 0) {
        failures.push(`BUILD_INFO.json missing mandatory field: ${k}`);
      }
    }
    if (info.version !== meta.productVersion) {
      failures.push(`BUILD_INFO.json version '${info.version}' != product.json '${meta.productVersion}'`);
    }
    if (info.vendor !== meta.vendor) {
      failures.push(`BUILD_INFO.json vendor '${info.vendor}' != product.json '${meta.vendor}'`);
    }
    if (/\/home\/|\/Users\/|C:\\Users\\|D:\\a\\/i.test(raw)) {
      failures.push('BUILD_INFO.json leaks a build-machine absolute path');
    }
  }

  // Verify CHECKSUMS.sha256 matches every file
  const checksumPath = path.join(stageDir, 'CHECKSUMS.sha256');
  if (fs.existsSync(checksumPath)) {
    const lines = fs
      .readFileSync(checksumPath, 'utf8')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const listed = new Set();
    for (const line of lines) {
      const m = line.match(/^([0-9a-f]{64})  (.+)$/);
      if (!m) {
        failures.push(`Malformed line in CHECKSUMS.sha256: ${line}`);
        continue;
      }
      const [, expectedHash, rel] = m;
      if (path.isAbsolute(rel) || rel.includes('..')) {
        failures.push(`Unsafe path in CHECKSUMS.sha256: ${rel}`);
        continue;
      }
      listed.add(rel);
      const target = path.join(stageDir, rel);
      if (!fs.existsSync(target)) {
        failures.push(`Checksum references missing file: ${rel}`);
      } else {
        const actual = sha256File(target);
        if (actual !== expectedHash) {
          failures.push(`SHA-256 mismatch for ${rel}: expected ${expectedHash}, got ${actual}`);
        }
      }
    }
    for (const rel of allFiles) {
      if (rel !== 'CHECKSUMS.sha256' && !listed.has(rel)) {
        failures.push(`Packaged file missing from CHECKSUMS.sha256: ${rel}`);
      }
    }
  }

  if (failures.length > 0) {
    console.error(`[warehouse_dist_manifest] STAGE AUDIT FAILED (${failures.length} error(s)):`);
    for (const f of failures) console.error(`  - ${f}`);
    process.exit(1);
  }

  console.log(
    `[warehouse_dist_manifest] STAGE AUDIT PASSED: ${meta.vendor} ${meta.productName} v${meta.productVersion} (${platform}, ${allFiles.length} files verified)`
  );
}

const { cmd, opts } = parseCli(process.argv);
if (cmd === 'print-vars') {
  cmdPrintVars(opts);
} else if (cmd === 'write-build-info') {
  cmdWriteBuildInfo(opts);
} else if (cmd === 'write-checksums') {
  cmdWriteChecksums(opts);
} else if (cmd === 'audit-stage') {
  cmdAuditStage(opts);
} else {
  console.error('Usage: warehouse_dist_manifest.mjs <print-vars|write-build-info|write-checksums|audit-stage> [options]');
  process.exit(2);
}
