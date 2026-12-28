#!/usr/bin/env node
/**
 * HYDRA — Reproducible GeaStack Native C++20 UI Code & Binding Generator (M2)
 *
 * Compiles the canonical TypeScript editor (`ui/hydra/editor/hydra_geastack_entry.ts`)
 * using `@geastack/compiler@1.0.101` in STRICT mode (NO `--dynamic-fallback`),
 * verifies reachability of all 42 exported functions, and emits
 * `hydra_ui_generated_binding.hpp` isolating generated C++ symbol names so
 * handwritten native code never hardcodes fragile GeaStack identifiers.
 *
 * Usage:
 *   node scripts/generate_hydra_native_ui.mjs --out-dir <dir> [--if-stale] [--force]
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
const GEATSC_CLI = path.join(ROOT, 'node_modules/@geastack/compiler/dist/cli.js');
const PKG_JSON_PATH = path.join(ROOT, 'node_modules/@geastack/compiler/package.json');

const REQUIRED_EXPORT_METHODS = [
  'hydra_ui_create',
  'hydra_ui_destroy',
  'hydra_ui_tick',
  'hydra_ui_pointer_down',
  'hydra_ui_pointer_move',
  'hydra_ui_pointer_up',
  'hydra_ui_pointer_leave',
  'hydra_ui_wheel',
  'hydra_ui_key_down',
  'hydra_ui_focus_lost',
  'hydra_ui_sync_param',
  'hydra_ui_get_param',
  'hydra_ui_sync_bypass',
  'hydra_ui_sync_telemetry',
  'hydra_ui_sync_prefs',
  'hydra_ui_set_contextual_help',
  'hydra_ui_dismiss_tooltip',
  'hydra_ui_get_slot_param',
  'hydra_ui_set_slot_param',
  'hydra_ui_sync_ab_meta',
  'hydra_ui_get_workflow_int',
  'hydra_ui_set_user_preset_count',
  'hydra_ui_text_buf_clear',
  'hydra_ui_text_buf_push',
  'hydra_ui_text_buf_commit',
  'hydra_ui_pending_text_len',
  'hydra_ui_pending_text_char',
  'hydra_ui_stage_user_param',
  'hydra_ui_commit_user_preset',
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
  'hydra_ui_event_id_b',
  'hydra_ui_event_val_a',
  'hydra_ui_event_clear',
];

function parseArgs(argv) {
  let outDir = path.join(ROOT, 'build-native-ui', 'generated');
  let ifStale = false;
  let force = false;
  for (let i = 2; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--out-dir' && i + 1 < argv.length) {
      outDir = path.resolve(argv[++i]);
    } else if (arg === '--if-stale') {
      ifStale = true;
    } else if (arg === '--force') {
      force = true;
    }
  }
  return { outDir, ifStale, force };
}

function newestMtimeMs(dirOrFile) {
  if (!fs.existsSync(dirOrFile)) return 0;
  const st = fs.statSync(dirOrFile);
  if (st.isFile()) return st.mtimeMs;
  let newest = st.mtimeMs;
  for (const entry of fs.readdirSync(dirOrFile, { withFileTypes: true })) {
    const full = path.join(dirOrFile, entry.name);
    if (entry.isDirectory()) {
      const sub = newestMtimeMs(full);
      if (sub > newest) newest = sub;
    } else if (entry.name.endsWith('.ts') || entry.name.endsWith('.json')) {
      const fm = fs.statSync(full).mtimeMs;
      if (fm > newest) newest = fm;
    }
  }
  return newest;
}

function writeIfChanged(filePath, content) {
  if (fs.existsSync(filePath)) {
    const existing = fs.readFileSync(filePath, 'utf8');
    if (existing === content) return false;
  }
  fs.writeFileSync(filePath, content, 'utf8');
  return true;
}

function main() {
  const { outDir, ifStale, force } = parseArgs(process.argv);

  if (!fs.existsSync(GEATSC_CLI) || !fs.existsSync(PKG_JSON_PATH)) {
    console.error('[hydra-native-ui] FATAL: @geastack/compiler not installed. Run `npm ci` first.');
    process.exit(1);
  }

  const pkgJson = JSON.parse(fs.readFileSync(PKG_JSON_PATH, 'utf8'));
  const genCppPath = path.join(outDir, 'hydra_geastack_entry.cpp');
  const builtinsPath = path.join(outDir, 'gea_runtime_builtins.cpp');
  const bindingHppPath = path.join(outDir, 'hydra_ui_generated_binding.hpp');
  const reportPath = path.join(outDir, 'generation_report.json');
  const stampPath = path.join(outDir, '.hydra_ui_gen.stamp');

  if (
    ifStale &&
    !force &&
    fs.existsSync(genCppPath) &&
    fs.existsSync(builtinsPath) &&
    fs.existsSync(bindingHppPath) &&
    fs.existsSync(stampPath)
  ) {
    const stampMtime = fs.statSync(stampPath).mtimeMs;
    const srcMtime = Math.max(
      newestMtimeMs(path.join(ROOT, 'ui/hydra')),
      newestMtimeMs(path.join(ROOT, 'ui/warehouse')),
      newestMtimeMs(TSCONFIG),
      newestMtimeMs(PKG_JSON_PATH),
      newestMtimeMs(__filename)
    );
    if (stampMtime >= srcMtime) {
      console.log(`[hydra-native-ui] Generated C++20 output in ${outDir} is up to date.`);
      return;
    }
  }

  fs.mkdirSync(outDir, { recursive: true });

  const tscBin = path.join(ROOT, 'node_modules/typescript/bin/tsc');
  console.log(`[hydra-native-ui] Step 1/3: DOM-free TypeScript check (${path.relative(ROOT, TSCONFIG)})`);
  execFileSync(process.execPath, [tscBin, '-p', TSCONFIG, '--noEmit'], {
    cwd: ROOT,
    stdio: 'inherit',
  });

  console.log(
    `[hydra-native-ui] Step 2/3: @geastack/compiler@${pkgJson.version} strict compile (NO --dynamic-fallback)`
  );
  const t0 = Date.now();
  const compileRes = spawnSync(
    process.execPath,
    [GEATSC_CLI, 'compile', ENTRY_TS, '--out-dir', outDir, '--project', TSCONFIG],
    { cwd: ROOT, encoding: 'utf8' }
  );
  if (compileRes.stdout) process.stdout.write(compileRes.stdout);
  if (compileRes.stderr) process.stderr.write(compileRes.stderr);
  if (compileRes.status !== 0) {
    console.error(`[hydra-native-ui] GeaStack compile FAILED (exit ${compileRes.status})`);
    process.exit(compileRes.status || 1);
  }
  const elapsedMs = Date.now() - t0;

  if (!fs.existsSync(genCppPath) || !fs.existsSync(builtinsPath)) {
    console.error('[hydra-native-ui] FATAL: Expected GeaStack generated files missing.');
    process.exit(1);
  }

  console.log('[hydra-native-ui] Step 3/3: Resolving generated symbols & emitting binding header');
  // GeaStack 1.0.101's char32_t traits delegate classification to wchar_t.
  // MSVC STL also reads the traits' _Ch_alpha and _Ch_upper constants.
  // Inherit those masks from the same STL, only in the Windows build copy.
  if (process.platform === 'win32') {
    const header = path.join(outDir, 'gea_runtime.h');
    const runtime = fs.readFileSync(header, 'utf8');
    const original = 'struct RegexUnitTraits {';
    const compatible = 'struct RegexUnitTraits : std::regex_traits<wchar_t> {';
    if (runtime.includes(original)) {
      fs.writeFileSync(header + '.tmp', runtime.replace(original, compatible));
      fs.renameSync(header + '.tmp', header);
    } else if (!runtime.includes(compatible)) {
      throw new Error('Unexpected GeaStack regex traits layout. Review the Windows compatibility shim.');
    }
  }
  const cppText = fs.readFileSync(genCppPath, 'utf8');
  const cppLines = cppText.split('\n').length;

  // 1. Discover HYDRA_UI_EXPORTS record struct & global variable
  const structMatch = cppText.match(
    /struct\s+(gea_record_type_\d+)\s+final\s*\{((?:(?!\n\};)[\s\S])*?hydra_ui_create;(?:(?!\n\};)[\s\S])*?hydra_ui_event_count;(?:(?!\n\};)[\s\S])*?)\n\};/
  );
  if (!structMatch) {
    console.error('[hydra-native-ui] FATAL: HYDRA_UI_EXPORTS struct not found in generated C++20.');
    process.exit(1);
  }
  const exportsStruct = structMatch[1];
  const structBody = structMatch[2];
  const missingExports = REQUIRED_EXPORT_METHODS.filter(
    (name) => !new RegExp(`\\b${name}\\s*;`).test(structBody)
  );
  if (missingExports.length > 0) {
    console.error(
      `[hydra-native-ui] FATAL: Missing exported methods in ${exportsStruct}: ${missingExports.join(', ')}`
    );
    process.exit(1);
  }

  const exportsDeclMatch = cppText.match(
    new RegExp(`gea::Ref<${exportsStruct}>\\s+(gea_global_decl_[A-Za-z0-9_]+)\\s*;`)
  );
  if (!exportsDeclMatch) {
    console.error(`[hydra-native-ui] FATAL: Global symbol for ${exportsStruct} not found.`);
    process.exit(1);
  }
  const exportsGlobal = exportsDeclMatch[1];

  // 2. Discover optional zero-copy direct storage path: gApi (HydraUiNativeApi) -> editors -> commands
  let directViewAvailable = false;
  let apiClass = '';
  let apiGlobal = '';
  const apiClassMatch = cppText.match(
    /struct\s+(gea_class_decl_[A-Za-z0-9_]+)\s+final\s*\{(?:(?!\n\};)[\s\S])*?gea::Ref<gea::ArrayObject<gea::Ref<gea_class_decl_[A-Za-z0-9_]+>>>\s+editors;/
  );
  if (apiClassMatch) {
    apiClass = apiClassMatch[1];
    const apiGlobalMatch = cppText.match(
      new RegExp(`gea::Ref<${apiClass}>\\s+(gea_global_decl_[A-Za-z0-9_]+)\\s*;`)
    );
    if (apiGlobalMatch) {
      apiGlobal = apiGlobalMatch[1];
      directViewAvailable = true;
    }
  }

  const bindingContent =
    `/* AUTO-GENERATED BY scripts/generate_hydra_native_ui.mjs — DO NOT EDIT */\n` +
    `#ifndef HYDRA_UI_GENERATED_BINDING_HPP\n` +
    `#define HYDRA_UI_GENERATED_BINDING_HPP\n\n` +
    `using HydraUiExportsStruct = ${exportsStruct};\n` +
    `inline auto& hydraUiExportsGlobal() { return ${exportsGlobal}; }\n\n` +
    (directViewAvailable
      ? `#define HYDRA_UI_HAS_DIRECT_COMMAND_STORAGE 1\n` +
        `using HydraUiApiClass = ${apiClass};\n` +
        `inline auto& hydraUiApiGlobal() { return ${apiGlobal}; }\n`
      : `#define HYDRA_UI_HAS_DIRECT_COMMAND_STORAGE 0\n`) +
    `\n#endif /* HYDRA_UI_GENERATED_BINDING_HPP */\n`;

  writeIfChanged(bindingHppPath, bindingContent);
  if (!ifStale) {
    // Ensure all CMake-declared OUTPUT files carry mtimes >= modified DEPENDS inputs
    // so Ninja/Make does not re-trigger codegen on the next unchanged incremental build.
    const now = new Date();
    for (const outPath of [genCppPath, builtinsPath, bindingHppPath]) {
      if (fs.existsSync(outPath)) {
        fs.utimesSync(outPath, now, now);
      }
    }
  }

  const report = {
    compilerVersion: pkgJson.version,
    dynamicFallback: false,
    entry: path.relative(ROOT, ENTRY_TS),
    tsconfig: path.relative(ROOT, TSCONFIG),
    elapsedMs,
    cppLines,
    exportsStruct,
    exportsGlobal,
    verifiedExportMethods: REQUIRED_EXPORT_METHODS.length,
    directCommandStorageAvailable: directViewAvailable,
    apiClass: apiClass || null,
    apiGlobal: apiGlobal || null,
  };
  writeIfChanged(reportPath, JSON.stringify(report, null, 2) + '\n');
  fs.writeFileSync(
      stampPath,
      `${pkgJson.version} ${exportsStruct} ${exportsGlobal} ${Date.now()}\n`,
      'utf8');

  console.log(
    `[hydra-native-ui] Success in ${elapsedMs}ms | lines=${cppLines} | exports=${REQUIRED_EXPORT_METHODS.length}/${REQUIRED_EXPORT_METHODS.length} | directStorage=${directViewAvailable}`
  );
}

main();
