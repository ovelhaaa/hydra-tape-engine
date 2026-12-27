#!/usr/bin/env node
/**
 * Warehouse Plugins — Explicit Maintainer Beta Candidate Selection & Handoff Manifest Tool
 *
 * Separates ordinary PR CI verification builds from explicitly maintainer-approved
 * external beta testing candidates. A companion .sha256 file produced alongside an
 * unsigned installer NEVER proves maintainer approval by itself; testers must verify
 * the exact candidate ID, full commit SHA, GitHub Actions Run ID, version, and
 * artifact SHA-256 published by the maintainer through a trusted channel.
 *
 * Does NOT create tags, publish GitHub Releases, sign binaries, or distribute externally.
 *
 * Usage:
 *   node scripts/select_beta_candidate.mjs \
 *     --product plugins/vst3/product.json \
 *     --candidate-id hydra-0.3.0-beta.1-c1 \
 *     --commit <40-char-sha> \
 *     --run-id <github-actions-run-id> \
 *     --artifact <platform>:<path/to/file> [--artifact ...] \
 *     --check <name>=<PASS|FAIL|NOT_TESTED|BLOCKED|INCOMPLETE> [--check ...] \
 *     [--approve-by <maintainer-handle> --evidence beta-evidence.json] \
 *     --out-json <BETA_CANDIDATE_MANIFEST.json> \
 *     [--out-md <BETA_CANDIDATE_HANDOFF.md>]
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const ALLOWED_CHECK_STATUSES = new Set(['PASS', 'FAIL', 'NOT_TESTED', 'BLOCKED', 'INCOMPLETE']);

function parseArgs(argv) {
  const opts = {
    artifacts: [],
    checks: Object.create(null),
    product: 'plugins/vst3/product.json',
  };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === '-h' || a === '--help') {
      opts.help = true;
      continue;
    }
    if (!a.startsWith('--')) {
      throw new Error(`Unexpected positional argument: ${a}`);
    }
    const key = a.slice(2);
    if (i + 1 >= argv.length || argv[i + 1].startsWith('--')) {
      throw new Error(`Option --${key} requires a value`);
    }
    const val = argv[++i];
    if (key === 'artifact') {
      const idx = val.indexOf(':');
      if (idx <= 0 || idx === val.length - 1) {
        throw new Error(`--artifact must be formatted as '<platform>:<filePath>' (got '${val}')`);
      }
      opts.artifacts.push({ platform: val.slice(0, idx), filePath: val.slice(idx + 1) });
    } else if (key === 'check') {
      const idx = val.indexOf('=');
      if (idx <= 0 || idx === val.length - 1) {
        throw new Error(`--check must be formatted as '<name>=<STATUS>' (got '${val}')`);
      }
      const name = val.slice(0, idx).trim();
      if (!name || Object.hasOwn(opts.checks, name)) throw Error('Empty or repeated check: ' + name);
      const status = val.slice(idx + 1).toUpperCase();
      if (!ALLOWED_CHECK_STATUSES.has(status)) {
        throw new Error(`Invalid check status '${status}' for '${name}' (allowed: ${Array.from(ALLOWED_CHECK_STATUSES).join(', ')})`);
      }
      opts.checks[name] = status;
    } else if (['evidence', 'product', 'candidate-id', 'commit', 'run-id', 'approve-by', 'out-json', 'out-md'].includes(key)) {
      opts[key] = val;
    } else {
      throw new Error(`Unknown option: --${key}`);
    }
  }
  return opts;
}

function sha256File(filePath) {
  const h = crypto.createHash('sha256');
  h.update(fs.readFileSync(filePath));
  return h.digest('hex');
}

function main() {
  let opts;
  try {
    opts = parseArgs(process.argv);
  } catch (err) {
    console.error(`[select_beta_candidate] ERROR: ${err.message}`);
    process.exit(2);
  }

  if (opts.help) {
    console.log('Usage: select_beta_candidate.mjs --candidate-id <id> --commit <40-hex> --run-id <num> --artifact <platform>:<path> --check <name>=<STATUS> --out-json <file> [--approve-by <maintainer> --evidence beta-evidence.json] [--out-md <file>]');
    process.exit(0);
  }

  if (!opts['candidate-id'] || !opts.commit || !opts['run-id'] || !opts['out-json'] || opts.artifacts.length === 0) {
    console.error('[select_beta_candidate] ERROR: --candidate-id, --commit, --run-id, --out-json, and at least one --artifact are required.');
    process.exit(2);
  }
  if (!/^[0-9a-fA-F]{40}$/.test(opts.commit)) {
    console.error(`[select_beta_candidate] ERROR: --commit must be a full 40-character hexadecimal SHA (got '${opts.commit}').`);
    process.exit(2);
  }
  if (!/^[0-9]+$/.test(opts['run-id'])) {
    console.error(`[select_beta_candidate] ERROR: --run-id must be a numeric GitHub Actions Run ID (got '${opts['run-id']}').`);
    process.exit(2);
  }
  if (!fs.existsSync(opts.product)) {
    console.error(`[select_beta_candidate] ERROR: Missing product metadata file: ${opts.product}`);
    process.exit(1);
  }

  const meta = JSON.parse(fs.readFileSync(opts.product, 'utf8'));
  const fields = ['vendor', 'productName', 'productVersion', 'releaseChannel'];
  for (const key of fields) {
    if (typeof meta?.[key] !== 'string' || !meta[key].trim()) throw Error('Invalid product metadata: ' + key);
  }
  const checkEntries = Object.entries(opts.checks);
  if (checkEntries.length === 0) {
    console.error('[select_beta_candidate] ERROR: At least one mandatory --check <name>=<STATUS> must be recorded.');
    process.exit(2);
  }

  const missing = ['linux-dist', 'windows-dist'].filter(key => !Object.hasOwn(opts.checks, key));
  const allChecksPass = !missing.length && checkEntries.every(([, st]) => st === 'PASS');
  const isApproved = Boolean(opts['approve-by']);
  if (isApproved && !allChecksPass) {
    const failing = checkEntries.filter(([, st]) => st !== 'PASS').map(([n, s]) => `${n}=${s}`);
    failing.push(...missing.map(name => name + '=MISSING'));
    console.error(
      `[select_beta_candidate] ERROR: Refusing --approve-by '${opts['approve-by']}' because mandatory checks are not all PASS: ${failing.join(', ')}`
    );
    process.exit(1);
  }

  let evidence;
  if (isApproved) {
    if (!opts['approve-by'].trim() || !opts.evidence) throw Error('Approval requires a maintainer and --evidence beta-evidence.json');
    evidence = JSON.parse(fs.readFileSync(opts.evidence, 'utf8'));
    if (evidence.commit !== opts.commit.toLowerCase() || evidence.runId !== opts['run-id'] ||
        fields.some(k => evidence.product?.[k] !== meta[k]) || !Array.isArray(evidence.artifacts)) {
      throw Error('CI evidence does not match commit, run or product');
    }
  }
  const artifactRecords = [];
  const platformsSet = new Set();
  for (const a of opts.artifacts) {
    if (!fs.existsSync(a.filePath) || !fs.statSync(a.filePath).isFile()) {
      console.error(`[select_beta_candidate] ERROR: Artifact file not found: ${a.filePath}`);
      process.exit(1);
    }
    const stat = fs.statSync(a.filePath);
    platformsSet.add(a.platform);
    const sha256 = sha256File(a.filePath);
    if (isApproved && !evidence.artifacts.some(row => row.platform === a.platform &&
        row.filename === path.basename(a.filePath) && row.sha256 === sha256)) {
      throw Error('Artifact does not match the selected CI run: ' + a.filePath);
    }
    artifactRecords.push({
      platform: a.platform,
      filename: path.basename(a.filePath),
      sizeBytes: stat.size,
      sha256,
    });
  }

  const manifest = {
    schemaVersion: 1,
    candidateId: opts['candidate-id'],
    approvalStatus: isApproved ? 'MAINTAINER_APPROVED_BETA_CANDIDATE' : 'UNAPPROVED_CI_VERIFICATION_BUILD',
    approvedBy: isApproved ? opts['approve-by'] : null,
    generatedAtUtc: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'),
    product: meta.productName,
    vendor: meta.vendor,
    version: meta.productVersion,
    releaseChannel: meta.releaseChannel,
    commitSha: opts.commit.toLowerCase(),
    githubActionsRunId: opts['run-id'],
    platforms: Array.from(platformsSet),
    codeSigned: false,
    mandatoryChecks: opts.checks,
    allMandatoryChecksPassed: allChecksPass,
    artifacts: artifactRecords,
    verificationRule:
      'Companion .sha256 files generated alongside an installer do NOT prove maintainer approval. Testers must verify candidateId, full commitSha, githubActionsRunId, and artifact sha256 against this maintainer-published manifest via a trusted channel before running any unsigned installer.',
  };

  fs.mkdirSync(path.dirname(path.resolve(opts['out-json'])), { recursive: true });
  fs.writeFileSync(opts['out-json'], JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  console.log(`[select_beta_candidate] Wrote ${opts['out-json']} (${manifest.approvalStatus})`);

  if (opts['out-md']) {
    const md = [
      `# ${meta.vendor} ${meta.productName} ${meta.productVersion} — Beta Candidate Verification Manifest`,
      '',
      `- **Candidate ID:** \`${manifest.candidateId}\``,
      `- **Approval Status:** **${manifest.approvalStatus}**${isApproved ? ` (approved by \`${manifest.approvedBy}\`)` : ' (NOT approved for external testing)'}`,
      `- **Full Commit SHA:** \`${manifest.commitSha}\``,
      `- **GitHub Actions Run ID:** \`${manifest.githubActionsRunId}\``,
      `- **Platforms:** ${manifest.platforms.join(', ')}`,
      `- **Digital Code Signature:** Unsigned internal beta candidate (\`codeSigned: false\`)`,
      '',
      '## Mandatory Automated Checks',
      '',
      '| Check | Status |',
      '| :--- | :---: |',
      ...checkEntries.map(([name, status]) => `| \`${name}\` | **${status}** |`),
      '',
      '## Verified Artifact SHA-256 Digests',
      '',
      '| Platform | Filename | Size (bytes) | SHA-256 |',
      '| :--- | :--- | ---: | :--- |',
      ...artifactRecords.map((r) => `| ${r.platform} | \`${r.filename}\` | ${r.sizeBytes} | \`${r.sha256}\` |`),
      '',
      '## Tester Provenance Verification Requirement',
      '',
      '> **Security Notice:** Do **not** override Windows SmartScreen or run an unsigned installer based solely on a `.sha256` file downloaded alongside the installer.',
      '> First confirm that the **Candidate ID**, **Commit SHA**, **GitHub Actions Run ID**, and **SHA-256** of your downloaded file match the exact values published by the maintainer through a trusted channel.',
      '',
    ];
    fs.mkdirSync(path.dirname(path.resolve(opts['out-md'])), { recursive: true });
    fs.writeFileSync(opts['out-md'], md.join('\n'), 'utf8');
    console.log(`[select_beta_candidate] Wrote ${opts['out-md']}`);
  }
}

main();
