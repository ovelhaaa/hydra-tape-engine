#!/usr/bin/env node
/**
 * Warehouse Plugins — Automated Markdown Performance Report Generator
 *
 * Converts one or two `report.json` outputs from `warehouse-plugin-test-bench`
 * (Linux and/or Windows) into a clean, honest Markdown performance report with
 * explicit methodological disclaimers (shared CI runners vs production audio
 * machines, OS RSS vs real-time heap allocation tracing).
 *
 * Usage:
 *   node scripts/generate_perf_report.mjs --out docs/release/HYDRA_PERFORMANCE_REPORT.md \
 *     [--linux path/to/linux/report.json] [--windows path/to/windows/report.json]
 */

import fs from 'node:fs';
import path from 'node:path';

function parseArgs(argv) {
  const opts = {};
  for (let i = 2; i < argv.length; i++) {
    if (argv[i].startsWith('--') && i + 1 < argv.length) {
      opts[argv[i].slice(2)] = argv[i + 1];
      i++;
    }
  }
  return opts;
}

function fmt(n, digits = 2) {
  return Number.isFinite(n) ? Number(n).toFixed(digits) : 'N/A';
}

function renderPlatformSection(label, report) {
  const env = report.environment || {};
  const lines = [];
  lines.push(`## ${label}`);
  lines.push('');
  lines.push(`- **Product:** ${env.pluginName || 'HYDRA'} (\`${env.pluginVersion || 'unknown'}\`)`);
  lines.push(`- **Platform / Compiler:** ${env.platform || label} / ${env.compiler || 'unknown'}`);
  lines.push(`- **Commit SHA:** \`${env.gitCommit || 'unknown'}\``);
  lines.push(`- **VST3 SDK:** \`${env.sdkVersion || 'unknown'}\``);
  lines.push(`- **Timestamp (UTC):** \`${env.timestampUtc || 'unknown'}\``);
  lines.push(`- **Overall Test Bench Status:** **${report.overallStatus || 'UNKNOWN'}**`);

  const perfRes = (report.results || []).find((r) => r.id === 'perf.cpu_and_multi_instance');
  const nanCount = perfRes?.metrics?.perf_nan_inf_samples ?? 0;
  lines.push(`- **Numerical Stability (NaN / Inf during benchmarks):** \`${nanCount}\` observed`);
  lines.push('');

  lines.push('### Audio Processing Latency & Real-Time Budget');
  lines.push('');
  lines.push('| Scenario | SR (Hz) | Block | GUI | Inst | Mean (µs) | P95 (µs) | P99 (µs) | Max (µs) | Budget % | RSS (MB) |');
  lines.push('| :--- | ---: | ---: | :---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');

  for (const b of report.benchmarks || []) {
    const gui = b.editorOpen ? 'Open' : 'Closed';
    const inst = b.parallel ? `${b.instanceCount}p` : `${b.instanceCount}`;
    lines.push(
      `| ${b.modeName} | ${Math.round(b.sampleRate)} | ${b.blockSize} | ${gui} | ${inst} | ${fmt(b.meanUs)} | ${fmt(b.p95Us)} | ${fmt(b.p99Us)} | ${fmt(b.maxUs)} | ${fmt(b.budgetPct)}% | ${fmt(b.rssMb, 1)} |`
    );
  }
  lines.push('');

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

function main() {
  const opts = parseArgs(process.argv);
  if (!opts.out || (!opts.linux && !opts.windows)) {
    console.error('Usage: generate_perf_report.mjs --out <file.md> [--linux <report.json>] [--windows <report.json>]');
    process.exit(2);
  }

  const out = [];
  out.push('# HYDRA Magnetic Tape Echo — Performance & Diagnostic Report (M3.3)');
  out.push('');
  out.push('> **Methodological Notice:**');
  out.push('> - Measurements captured on virtualized/shared runners (local Linux VM or GitHub Actions runners) provide comparative profiling and regression detection, **not guaranteed worst-case real-time performance on end-user production DAW machines**.');
  out.push('> - Memory numbers reflect OS process Resident Set Size (`os-rss`). OS RSS alone does **not** prove the absence of real-time heap allocations; allocation-free verification requires dedicated RT-allocator hook or sanitizer instrumentation.');
  out.push('');

  if (opts.linux && fs.existsSync(opts.linux)) {
    const linuxReport = JSON.parse(fs.readFileSync(opts.linux, 'utf8'));
    out.push(renderPlatformSection('Linux x64 (Measured Binary Bundle)', linuxReport));
  } else {
    out.push('## Linux x64\n\n*Not included in this run.*\n');
  }

  if (opts.windows && fs.existsSync(opts.windows)) {
    const winReport = JSON.parse(fs.readFileSync(opts.windows, 'utf8'));
    out.push(renderPlatformSection('Windows x64 (Measured Binary Bundle)', winReport));
  } else {
    out.push('## Windows x64\n\n*Pending Windows CI artifact download (executed automatically in `.github/workflows/hydra-beta-distribution.yml`).*\n');
  }

  fs.mkdirSync(path.dirname(path.resolve(opts.out)), { recursive: true });
  fs.writeFileSync(opts.out, out.join('\n'), 'utf8');
  console.log(`[generate_perf_report] Wrote ${opts.out}`);
}

main();
