#!/usr/bin/env node
/**
 * Warehouse Plugins — Automated Markdown Performance & Integrity Report Generator
 *
 * Converts one or two `report.json` outputs from `warehouse-plugin-test-bench`
 * (Linux and/or Windows) into an honest Markdown performance report with:
 *   - Strict CLI operand validation (rejects missing operands & unknown flags)
 *   - Strict file existence & JSON validation (fails before writing output)
 *   - Cross-platform commit SHA & version compatibility verification
 *   - Explicit status classification: PASS | FAIL | NOT TESTED | BLOCKED | INCOMPLETE
 *   - Zero false "0 observed" claims when performance or stability metrics are absent
 *   - Checked blocks, failed blocks, non-finite sample totals (and per-channel L/R when present)
 *   - Explicit methodological disclaimers
 *
 * Usage:
 *   node scripts/generate_perf_report.mjs --out <file.md> \
 *     [--linux <linux/report.json>] [--windows <windows/report.json>] \
 *     [--expected-commit <sha>] [--expected-version <ver>] \
 *     [--run-id <id>] [--build-classification <label>]
 */

import fs from 'node:fs';
import path from 'node:path';

const OPTIONS_WITH_VALUE = new Set([
  'out',
  'linux',
  'windows',
  'expected-commit',
  'expected-version',
  'run-id',
  'build-classification',
]);

function parseArgs(argv) {
  const opts = {};
  for (let i = 2; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '-h' || arg === '--help') {
      opts.help = true;
      continue;
    }
    if (!arg.startsWith('--')) {
      throw new Error(`Unexpected positional argument: '${arg}'`);
    }
    const key = arg.slice(2);
    if (!OPTIONS_WITH_VALUE.has(key)) {
      throw new Error(`Unknown option: '--${key}'`);
    }
    if (i + 1 >= argv.length) {
      throw new Error(`Option '--${key}' requires an operand`);
    }
    const val = argv[i + 1];
    if (!val || val.startsWith('--')) {
      throw new Error(`Option '--${key}' requires a non-flag operand (got '${val}')`);
    }
    if (Object.prototype.hasOwnProperty.call(opts, key)) {
      throw new Error(`Option '--${key}' was specified more than once`);
    }
    opts[key] = val;
    i++;
  }
  return opts;
}

function fmt(n, digits = 2) {
  return typeof n === 'number' && Number.isFinite(n) ? n.toFixed(digits) : 'N/A';
}

function readMetricNonNegInt(metrics, key) {
  if (!metrics || typeof metrics !== 'object' || !Object.prototype.hasOwnProperty.call(metrics, key)) {
    return { state: 'MISSING', value: null };
  }
  const raw = metrics[key];
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw < 0 || !Number.isInteger(raw)) {
    return { state: 'INVALID', value: raw };
  }
  return { state: 'VALID', value: raw };
}

function loadPlatformReport(platformLabel, filePath) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`Requested ${platformLabel} report file does not exist: ${filePath}`);
  }
  let stat;
  try {
    stat = fs.statSync(filePath);
  } catch (err) {
    throw new Error(`Cannot access ${platformLabel} report file '${filePath}': ${err.message}`);
  }
  if (!stat.isFile()) {
    throw new Error(`Requested ${platformLabel} report path is not a regular file: ${filePath}`);
  }

  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch (err) {
    throw new Error(`Invalid JSON in ${platformLabel} report '${filePath}': ${err.message}`);
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(`${platformLabel} report '${filePath}' must be a JSON object`);
  }
  return parsed;
}

function evaluatePlatformPerf(report) {
  const results = Array.isArray(report.results) ? report.results : null;
  const benchmarks = Array.isArray(report.benchmarks) ? report.benchmarks : [];
  const perfRes = results ? results.find((r) => r && r.id === 'perf.cpu_and_multi_instance') : null;

  if (!perfRes) {
    // Performance suite did not run (e.g., --no-perf) or report lacked results
    return {
      status: benchmarks.length > 0 ? 'INCOMPLETE' : 'NOT TESTED',
      reason:
        benchmarks.length > 0
          ? 'Benchmark rows present without perf.cpu_and_multi_instance result summary'
          : 'Performance suite (perf.cpu_and_multi_instance) was not executed or omitted',
      checkedBlocks: { state: 'MISSING', value: null },
      failedBlocks: { state: 'MISSING', value: null },
      nanTotal: { state: 'MISSING', value: null },
      nanLeft: { state: 'MISSING', value: null },
      nanRight: { state: 'MISSING', value: null },
      nanFrames: { state: 'MISSING', value: null },
    };
  }

  const rawStatus = String(perfRes.status || '').toUpperCase();
  if (rawStatus === 'SKIP' || rawStatus === 'SKIPPED' || rawStatus === 'NOT TESTED') {
    return {
      status: 'NOT TESTED',
      reason: perfRes.summary || 'Performance suite skipped',
      checkedBlocks: readMetricNonNegInt(perfRes.metrics, 'perf_checked_blocks'),
      failedBlocks: readMetricNonNegInt(perfRes.metrics, 'perf_failed_blocks'),
      nanTotal: readMetricNonNegInt(perfRes.metrics, 'perf_nan_inf_samples'),
      nanLeft: readMetricNonNegInt(perfRes.metrics, 'perf_nan_inf_left_samples'),
      nanRight: readMetricNonNegInt(perfRes.metrics, 'perf_nan_inf_right_samples'),
      nanFrames: readMetricNonNegInt(perfRes.metrics, 'perf_nan_inf_affected_frames'),
    };
  }
  if (rawStatus === 'BLOCKED') {
    return {
      status: 'BLOCKED',
      reason: perfRes.summary || 'Performance suite blocked',
      checkedBlocks: readMetricNonNegInt(perfRes.metrics, 'perf_checked_blocks'),
      failedBlocks: readMetricNonNegInt(perfRes.metrics, 'perf_failed_blocks'),
      nanTotal: readMetricNonNegInt(perfRes.metrics, 'perf_nan_inf_samples'),
      nanLeft: readMetricNonNegInt(perfRes.metrics, 'perf_nan_inf_left_samples'),
      nanRight: readMetricNonNegInt(perfRes.metrics, 'perf_nan_inf_right_samples'),
      nanFrames: readMetricNonNegInt(perfRes.metrics, 'perf_nan_inf_affected_frames'),
    };
  }

  const checkedBlocks = readMetricNonNegInt(perfRes.metrics, 'perf_checked_blocks');
  const failedBlocks = readMetricNonNegInt(perfRes.metrics, 'perf_failed_blocks');
  const nanTotal = readMetricNonNegInt(perfRes.metrics, 'perf_nan_inf_samples');
  const nanLeft = readMetricNonNegInt(perfRes.metrics, 'perf_nan_inf_left_samples');
  const nanRight = readMetricNonNegInt(perfRes.metrics, 'perf_nan_inf_right_samples');
  const nanFrames = readMetricNonNegInt(perfRes.metrics, 'perf_nan_inf_affected_frames');

  // If any numeric stability counter explicitly indicates a failure, classify FAIL
  if (
    rawStatus === 'FAIL' ||
    (failedBlocks.state === 'VALID' && failedBlocks.value > 0) ||
    (nanTotal.state === 'VALID' && nanTotal.value > 0)
  ) {
    const reasons = [];
    if (rawStatus === 'FAIL') reasons.push('perf.cpu_and_multi_instance status=FAIL');
    if (failedBlocks.state === 'VALID' && failedBlocks.value > 0) reasons.push(`failedBlocks=${failedBlocks.value}`);
    if (nanTotal.state === 'VALID' && nanTotal.value > 0) reasons.push(`nonFiniteSamples=${nanTotal.value}`);
    return {
      status: 'FAIL',
      reason: reasons.join(', '),
      checkedBlocks,
      failedBlocks,
      nanTotal,
      nanLeft,
      nanRight,
      nanFrames,
    };
  }

  // Mandatory stability metrics must all be present and valid integers
  const missingOrInvalid = [];
  if (checkedBlocks.state !== 'VALID') missingOrInvalid.push(`perf_checked_blocks (${checkedBlocks.state})`);
  if (failedBlocks.state !== 'VALID') missingOrInvalid.push(`perf_failed_blocks (${failedBlocks.state})`);
  if (nanTotal.state !== 'VALID') missingOrInvalid.push(`perf_nan_inf_samples (${nanTotal.state})`);
  if (missingOrInvalid.length > 0) {
    return {
      status: 'INCOMPLETE',
      reason: `Missing or invalid stability metric(s): ${missingOrInvalid.join(', ')}`,
      checkedBlocks,
      failedBlocks,
      nanTotal,
      nanLeft,
      nanRight,
      nanFrames,
    };
  }

  if (checkedBlocks.value === 0) {
    return {
      status: 'INCOMPLETE',
      reason: 'perf_checked_blocks is 0 (no audio blocks verified)',
      checkedBlocks,
      failedBlocks,
      nanTotal,
      nanLeft,
      nanRight,
      nanFrames,
    };
  }

  if (!benchmarks.length) {
    return { status: 'INCOMPLETE', reason: 'No benchmark rows recorded',
      checkedBlocks, failedBlocks, nanTotal, nanLeft, nanRight, nanFrames };
  }
  const fields = ['sampleRate', 'blockSize', 'meanUs', 'maxUs', 'p95Us', 'p99Us', 'budgetPct', 'rssMb'];
  for (const b of benchmarks) {
    if (!b || !fields.every(k => Number.isFinite(b[k]) && b[k] >= 0) ||
        b.sampleRate === 0 || b.blockSize === 0) {
      return {
        status: 'INCOMPLETE',
        reason: `Benchmark row '${b?.modeName || 'unknown'}' contains invalid latency values`,
        checkedBlocks,
        failedBlocks,
        nanTotal,
        nanLeft,
        nanRight,
        nanFrames,
      };
    }
  }

  return {
    status: rawStatus === 'PASS' ? 'PASS' : 'INCOMPLETE',
    reason: rawStatus === 'PASS' ? 'All checked blocks passed with zero failures and zero non-finite samples' : `Unexpected perf status '${perfRes.status}'`,
    checkedBlocks,
    failedBlocks,
    nanTotal,
    nanLeft,
    nanRight,
    nanFrames,
  };
}

function formatMetricCell(metric) {
  if (metric.state === 'VALID') return `\`${metric.value}\``;
  if (metric.state === 'INVALID') return `**INVALID** (\`${String(metric.value)}\`)`;
  return '**NOT MEASURED**';
}

function renderPlatformSection(label, report, evalInfo) {
  const env = report.environment || {};
  const benchmarks = Array.isArray(report.benchmarks) ? report.benchmarks : [];
  const lines = [];
  lines.push(`## ${label}`);
  lines.push('');
  lines.push(`- **Product:** ${env.pluginName || 'HYDRA'} (\`${env.pluginVersion || 'unknown'}\`)`);
  lines.push(`- **Platform / Compiler:** ${env.platform || label} / ${env.compiler || 'unknown'}`);
  lines.push(`- **Commit SHA:** \`${env.gitCommit || 'unknown'}\``);
  lines.push(`- **VST3 SDK:** \`${env.sdkVersion || 'unknown'}\``);
  lines.push(`- **Benchmark Configuration:** profile=\`${env.runProfile || 'unknown'}\`, recordedProfiles=\`${benchmarks.length}\``);
  lines.push(`- **Timestamp (UTC):** \`${env.timestampUtc || 'unknown'}\``);
  lines.push(`- **Overall Test Bench Status:** **${report.overallStatus || 'UNKNOWN'}**`);
  lines.push(`- **Performance & Stability Classification:** **${evalInfo.status}** — ${evalInfo.reason}`);
  lines.push(`- **Checked Audio Blocks (\`perf_checked_blocks\`):** ${formatMetricCell(evalInfo.checkedBlocks)}`);
  lines.push(`- **Failed Audio Blocks (\`perf_failed_blocks\`):** ${formatMetricCell(evalInfo.failedBlocks)}`);

  let nanLine = `- **Non-Finite Samples (\`perf_nan_inf_samples\`):** ${formatMetricCell(evalInfo.nanTotal)}`;
  if (evalInfo.nanLeft.state === 'VALID' && evalInfo.nanRight.state === 'VALID') {
    nanLine += ` (Left: \`${evalInfo.nanLeft.value}\`, Right: \`${evalInfo.nanRight.value}\``;
    if (evalInfo.nanFrames.state === 'VALID') {
      nanLine += `, Affected Frames: \`${evalInfo.nanFrames.value}\``;
    }
    nanLine += ')';
  }
  lines.push(nanLine);
  lines.push('');

  lines.push('### Audio Processing Latency & Real-Time Budget');
  lines.push('');
  if (benchmarks.length === 0) {
    lines.push(`*No benchmark profiles recorded (**${evalInfo.status}**).*`);
    lines.push('');
  } else {
    lines.push('| Scenario | SR (Hz) | Block | GUI | Inst | Mean (µs) | P95 (µs) | P99 (µs) | Max (µs) | Budget % | RSS (MB) |');
    lines.push('| :--- | ---: | ---: | :---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
    for (const b of benchmarks) {
    if (!b) continue;
      const gui = b.editorOpen ? 'Open' : 'Closed';
      const inst = b.parallel ? `${b.instanceCount}p` : `${b.instanceCount}`;
      const srTxt = typeof b.sampleRate === 'number' && Number.isFinite(b.sampleRate) ? String(Math.round(b.sampleRate)) : 'N/A';
      lines.push(
        `| ${b.modeName} | ${srTxt} | ${b.blockSize} | ${gui} | ${inst} | ${fmt(b.meanUs)} | ${fmt(b.p95Us)} | ${fmt(b.p99Us)} | ${fmt(b.maxUs)} | ${fmt(b.budgetPct)}% | ${fmt(b.rssMb, 1)} |`
      );
    }
    lines.push('');
  }

  if (Array.isArray(report.memorySamples) && report.memorySamples.length > 0) {
    lines.push('### Memory Profile (OS Resident Set Size — RSS)');
    lines.push('');
    lines.push('| Lifecycle Phase | RSS (MB) | Delta vs Startup (KB) | Measurement Method |');
    lines.push('| :--- | ---: | ---: | :--- |');
    for (const m of report.memorySamples) {
      lines.push(`| \`${m.phase}\` | ${fmt(m.rssMb, 2)} | ${m.deltaKb} | \`${m.measurementKind}\` |`);
    }
    lines.push('');
  }

  return lines.join('\n');
}

function validateCompatibility(entries, opts) {
  const commits = new Set();
  const versions = new Set();

  for (const { label, report } of entries) {
    const commit = report.environment?.gitCommit;
    const version = report.environment?.pluginVersion;

    if (opts['expected-commit'] && commit && commit !== 'unknown' && commit !== opts['expected-commit']) {
      throw new Error(
        `${label} report commit '${commit}' does not match --expected-commit '${opts['expected-commit']}'`
      );
    }
    if (opts['expected-version'] && version && version !== 'unknown' && version !== opts['expected-version']) {
      throw new Error(
        `${label} report version '${version}' does not match --expected-version '${opts['expected-version']}'`
      );
    }
    if (commit && commit !== 'unknown') commits.add(commit);
    if (version && version !== 'unknown') versions.add(version);
  }

  if (commits.size > 1) {
    throw new Error(
      `Refusing to consolidate incompatible commits across platforms: ${Array.from(commits).join(' vs ')}`
    );
  }
  if (versions.size > 1) {
    throw new Error(
      `Refusing to consolidate incompatible plugin versions across platforms: ${Array.from(versions).join(' vs ')}`
    );
  }
}

function main() {
  let opts;
  try {
    opts = parseArgs(process.argv);
  } catch (err) {
    console.error(`[generate_perf_report] ERROR: ${err.message}`);
    console.error(
      'Usage: generate_perf_report.mjs --out <file.md> [--linux <report.json>] [--windows <report.json>] ' +
        '[--expected-commit <sha>] [--expected-version <ver>] [--run-id <id>] [--build-classification <label>]'
    );
    process.exit(2);
  }

  if (opts.help) {
    console.log(
      'Usage: generate_perf_report.mjs --out <file.md> [--linux <report.json>] [--windows <report.json>] ' +
        '[--expected-commit <sha>] [--expected-version <ver>] [--run-id <id>] [--build-classification <label>]'
    );
    process.exit(0);
  }

  if (!opts.out || (!opts.linux && !opts.windows)) {
    console.error('[generate_perf_report] ERROR: --out and at least one of --linux or --windows are required.');
    process.exit(2);
  }

  let linuxReport = null;
  let winReport = null;
  try {
    if (opts.linux) {
      linuxReport = loadPlatformReport('Linux', opts.linux);
    }
    if (opts.windows) {
      winReport = loadPlatformReport('Windows', opts.windows);
    }
    const loadedEntries = [];
    if (linuxReport) loadedEntries.push({ label: 'Linux', report: linuxReport });
    if (winReport) loadedEntries.push({ label: 'Windows', report: winReport });
    validateCompatibility(loadedEntries, opts);
  } catch (err) {
    console.error(`[generate_perf_report] ERROR: ${err.message}`);
    process.exit(1);
  }

  const linuxEval = linuxReport ? evaluatePlatformPerf(linuxReport) : { status: 'NOT TESTED', reason: 'Platform intentionally omitted from this report generation call' };
  const winEval = winReport ? evaluatePlatformPerf(winReport) : { status: 'NOT TESTED', reason: 'Platform intentionally omitted from this report generation call' };

  const measuredPlatforms = [];
  if (linuxReport) measuredPlatforms.push('Linux x64');
  if (winReport) measuredPlatforms.push('Windows x64');

  const commitSha =
    opts['expected-commit'] ||
    linuxReport?.environment?.gitCommit ||
    winReport?.environment?.gitCommit ||
    'unknown';
  const pluginVersion =
    opts['expected-version'] ||
    linuxReport?.environment?.pluginVersion ||
    winReport?.environment?.pluginVersion ||
    'unknown';

  const statuses = [linuxEval.status, winEval.status];
  let consolidatedStatus = 'PASS';
  if (statuses.includes('FAIL')) {
    consolidatedStatus = 'FAIL';
  } else if (statuses.includes('BLOCKED')) {
    consolidatedStatus = 'BLOCKED';
  } else if (statuses.includes('INCOMPLETE')) {
    consolidatedStatus = 'INCOMPLETE';
  } else if (statuses.every((s) => s === 'NOT TESTED')) {
    consolidatedStatus = 'NOT TESTED';
  } else if (statuses.includes('NOT TESTED')) {
    consolidatedStatus = 'INCOMPLETE';
  }

  const out = [];
  out.push('# HYDRA Magnetic Tape Echo — Performance & Diagnostic Report');
  out.push('');
  out.push('## Report Provenance & Summary');
  out.push('');
  out.push(`- **Product Version:** \`${pluginVersion}\``);
  out.push(`- **Commit SHA:** \`${commitSha}\``);
  if (opts['run-id']) {
    out.push(`- **GitHub Actions Run ID:** \`${opts['run-id']}\``);
  }
  if (opts['build-classification']) {
    out.push(`- **Build Classification:** \`${opts['build-classification']}\``);
  }
  out.push(`- **Measured Platforms Included:** ${measuredPlatforms.join(', ')}`);
  out.push(`- **Consolidated Status:** **${consolidatedStatus}**`);
  out.push('');
  out.push('| Platform | Status | Checked Blocks | Failed Blocks | Non-Finite Samples | Notes |');
  out.push('| :--- | :---: | ---: | ---: | ---: | :--- |');
  out.push(
    `| Linux x64 | **${linuxEval.status}** | ${linuxReport ? formatMetricCell(linuxEval.checkedBlocks) : '—'} | ${linuxReport ? formatMetricCell(linuxEval.failedBlocks) : '—'} | ${linuxReport ? formatMetricCell(linuxEval.nanTotal) : '—'} | ${linuxEval.reason} |`
  );
  out.push(
    `| Windows x64 | **${winEval.status}** | ${winReport ? formatMetricCell(winEval.checkedBlocks) : '—'} | ${winReport ? formatMetricCell(winEval.failedBlocks) : '—'} | ${winReport ? formatMetricCell(winEval.nanTotal) : '—'} | ${winEval.reason} |`
  );
  out.push('');
  out.push('> **Methodological Notice & Limitations:**');
  out.push('> - Measurements captured on virtualized/shared runners (local Linux VM or GitHub Actions runners) provide comparative profiling and regression detection, **not guaranteed worst-case real-time performance on end-user production DAW machines**.');
  out.push('> - Memory numbers reflect OS process Resident Set Size (`os-rss`). OS RSS alone does **not** prove the absence of real-time heap allocations; allocation-free verification requires dedicated RT-allocator hook or sanitizer instrumentation.');
  out.push('> - Missing or omitted stability metrics are NEVER rendered as `0 observed`; they are explicitly classified as `NOT TESTED`, `BLOCKED`, or `INCOMPLETE`.');
  out.push('> - A consolidated report alone does **not** constitute maintainer approval for external beta distribution.');
  out.push('');

  if (linuxReport) {
    out.push(renderPlatformSection('Linux x64 (Measured Binary Bundle)', linuxReport, linuxEval));
  } else {
    out.push('## Linux x64\n\n- **Status:** **NOT TESTED** — Not supplied in this report generation run.\n');
  }

  if (winReport) {
    out.push(renderPlatformSection('Windows x64 (Measured Binary Bundle)', winReport, winEval));
  } else {
    out.push('## Windows x64\n\n- **Status:** **NOT TESTED** — Not supplied in this report generation run.\n');
  }

  fs.mkdirSync(path.dirname(path.resolve(opts.out)), { recursive: true });
  fs.writeFileSync(opts.out, out.join('\n'), 'utf8');
  console.log(`[generate_perf_report] Wrote ${opts.out} (status=${consolidatedStatus})`);
}

main();
