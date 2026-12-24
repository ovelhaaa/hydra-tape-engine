#!/usr/bin/env node
/**
 * HYDRA — Real GeaStack Strict-Mode Compilation Probe
 *
 * Compiles `ui/hydra/editor/hydra_geastack_entry.ts` using the real
 * `@geastack/compiler` package in STRICT mode (NO `--dynamic-fallback`),
 * validates DOM-free TypeScript isolation (`tsconfig.geastack-hydra.json`),
 * and verifies that the emitted C++20 translation unit compiles with `g++ -std=c++20`.
 */

import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const ENTRY_TS = path.join(ROOT, 'ui/hydra/editor/hydra_geastack_entry.ts');
const TSCONFIG = path.join(ROOT, 'tsconfig.geastack-hydra.json');
const OUT_DIR = path.join(ROOT, 'build-geastack-check');
const GEATSC_CLI = path.join(ROOT, 'node_modules/@geastack/compiler/dist/cli.js');
const PKG_JSON = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'node_modules/@geastack/compiler/package.json'), 'utf8')
);

fs.rmSync(OUT_DIR, { recursive: true, force: true });
fs.mkdirSync(OUT_DIR, { recursive: true });

console.log(`[geastack:check] Step 1: Strict DOM-free TypeScript check (${path.relative(ROOT, TSCONFIG)})`);
execFileSync(
  path.join(ROOT, 'node_modules/.bin/tsc'),
  ['-p', TSCONFIG, '--noEmit'],
  { cwd: ROOT, stdio: 'inherit' }
);

console.log(`[geastack:check] Step 2: @geastack/compiler@${PKG_JSON.version} strict compile (NO --dynamic-fallback)`);
const t0 = Date.now();
const compileRes = spawnSync(
  process.execPath,
  [GEATSC_CLI, 'compile', ENTRY_TS, '--out-dir', OUT_DIR, '--project', TSCONFIG],
  { cwd: ROOT, encoding: 'utf8' }
);

if (compileRes.stdout) process.stdout.write(compileRes.stdout);
if (compileRes.stderr) process.stderr.write(compileRes.stderr);

const elapsedMs = Date.now() - t0;
const report = {
  compilerVersion: PKG_JSON.version,
  dynamicFallback: false,
  entry: path.relative(ROOT, ENTRY_TS),
  tsconfig: path.relative(ROOT, TSCONFIG),
  elapsedMs,
  geastackExitCode: compileRes.status,
  emittedFiles: fs.existsSync(OUT_DIR) ? fs.readdirSync(OUT_DIR).sort() : [],
  exportsStruct: null,
  exportsGlobal: null,
  cppLines: 0,
  gppSyntaxCheck: 'skipped',
};

if (compileRes.status !== 0) {
  fs.writeFileSync(path.join(OUT_DIR, 'report.json'), JSON.stringify(report, null, 2));
  console.error(`[geastack:check] FAILED with exit code ${compileRes.status}`);
  process.exit(compileRes.status || 1);
}

const REQUIRED_EXPORT_METHODS = [
  'hydra_ui_create',
  'hydra_ui_destroy',
  'hydra_ui_tick',
  'hydra_ui_pointer_down',
  'hydra_ui_pointer_move',
  'hydra_ui_pointer_up',
  'hydra_ui_pointer_leave',
  'hydra_ui_wheel',
  'hydra_ui_sync_param',
  'hydra_ui_get_param',
  'hydra_ui_sync_bypass',
  'hydra_ui_render',
  'hydra_ui_cmd_count',
  'hydra_ui_cmd_overflow',
  'hydra_ui_text_overflow',
  'hydra_ui_poly_overflow',
  'hydra_ui_cmd_opcode',
  'hydra_ui_cmd_x',
  'hydra_ui_cmd_y',
  'hydra_ui_cmd_w',
  'hydra_ui_cmd_h',
  'hydra_ui_cmd_p0',
  'hydra_ui_cmd_p1',
  'hydra_ui_cmd_p2',
  'hydra_ui_cmd_color',
  'hydra_ui_cmd_color2',
  'hydra_ui_cmd_text_offset',
  'hydra_ui_cmd_text_length',
  'hydra_ui_text_arena_used',
  'hydra_ui_text_arena_char',
  'hydra_ui_poly_used',
  'hydra_ui_poly_x',
  'hydra_ui_poly_y',
  'hydra_ui_get_active_tab',
  'hydra_ui_get_bypass',
  'hydra_ui_get_preset_index',
  'hydra_ui_get_preset_modified',
  'hydra_ui_event_count',
  'hydra_ui_event_type',
  'hydra_ui_event_id_a',
  'hydra_ui_event_val_a',
  'hydra_ui_event_clear',
];

const genCpp = path.join(OUT_DIR, 'hydra_geastack_entry.cpp');
if (fs.existsSync(genCpp)) {
  const cppText = fs.readFileSync(genCpp, 'utf8');
  report.cppLines = cppText.split('\n').length;
  const classMatches = cppText.match(/struct\s+gea_class_decl_[A-Za-z0-9_]+\s+final\s*\{/g) || [];
  report.emittedClasses = classMatches.length;

  const structMatch = cppText.match(
    /struct\s+(gea_record_type_\d+)\s+final\s*\{((?:(?!\n\};)[\s\S])*?hydra_ui_create;(?:(?!\n\};)[\s\S])*?)\n\};/
  );
  if (structMatch) {
    report.exportsStruct = structMatch[1];
    const structBody = structMatch[2];
    const missingMethods = REQUIRED_EXPORT_METHODS.filter(
      (name) => !new RegExp(`\\b${name}\\s*;`).test(structBody)
    );
    report.requiredExportMethodsCount = REQUIRED_EXPORT_METHODS.length;
    report.missingExportMethods = missingMethods;

    const declMatch = cppText.match(
      new RegExp(`gea::Ref<${structMatch[1]}>\\s+(gea_global_decl_[A-Za-z0-9_]+)\\s*;`)
    );
    if (declMatch) {
      report.exportsGlobal = declMatch[1];
    }
  }

  const gppCheck = spawnSync('g++', ['--version'], { encoding: 'utf8' });
  if (gppCheck.status === 0) {
    const objOut = path.join(OUT_DIR, 'hydra_geastack_entry.o');
    const args = ['-std=c++20', '-O1', `-I${OUT_DIR}`, '-c', genCpp, '-o', objOut];
    const res = spawnSync('g++', args, { cwd: ROOT, encoding: 'utf8' });
    if (res.status === 0 && fs.existsSync(objOut)) {
      report.gppObjectCompile = `passed (${(fs.statSync(objOut).size / 1024).toFixed(1)} KB .o)`;
    } else {
      report.gppObjectCompile = `failed (exit ${res.status}): ${(res.stderr || '').slice(0, 600)}`;
      fs.writeFileSync(path.join(OUT_DIR, 'report.json'), JSON.stringify(report, null, 2));
      console.error('[geastack:check] g++ compile FAILED:', report.gppObjectCompile);
      process.exit(1);
    }
  }
}

fs.writeFileSync(path.join(OUT_DIR, 'report.json'), JSON.stringify(report, null, 2));
console.log('[geastack:check] Report:', JSON.stringify(report, null, 2));
if (!report.exportsStruct || !report.exportsGlobal) {
  console.error('[geastack:check] FAILED: HYDRA_UI_EXPORTS struct/global missing (tree-shaken?)');
  process.exit(1);
}
if (Array.isArray(report.missingExportMethods) && report.missingExportMethods.length > 0) {
  console.error(
    `[geastack:check] FAILED: Missing required exported methods in ${report.exportsStruct}: ${report.missingExportMethods.join(', ')}`
  );
  process.exit(1);
}
