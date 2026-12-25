#!/usr/bin/env node
/**
 * HYDRA M2.1 — Automated CMake Incremental GeaStack Codegen Regression Test
 *
 * Verifies the PR #75 P0 fix in an isolated temporary workspace:
 *   1. Configure once (must NOT generate C++ files during cmake configure).
 *   2. Build target `NativeEditorLifecycleTest` (triggers build-time GeaStack codegen).
 *   3. Record generated C++ timestamp & stamp file content.
 *   4. Re-run build WITHOUT modifying any TypeScript files -> verify NO unnecessary regeneration.
 *   5. Modify a canonical TypeScript UI source -> verify `cmake --build` regenerates C++ AND
 *      recompiles `HydraNativeEditor.cpp` WITHOUT re-running `cmake` configure!
 *   6. Run rebuilt `NativeEditorLifecycleTest` and verify clean restore + post-restore no-op rebuild.
 */

import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

let buildDir = '';
let vstguiDir = '';
let generator = 'Ninja';
let extraCmakeArgs = [];

for (let i = 2; i < process.argv.length; i++) {
  const arg = process.argv[i];
  if (arg === '--build-dir' && process.argv[i + 1]) buildDir = path.resolve(process.argv[++i]);
  else if (arg === '--vstgui-dir' && process.argv[i + 1]) vstguiDir = path.resolve(process.argv[++i]);
  else if (arg === '--generator' && process.argv[i + 1]) generator = process.argv[++i];
  else if (arg === '--cmake-arg' && process.argv[i + 1]) extraCmakeArgs.push(process.argv[++i]);
}

function fail(msg) {
  console.error(`[incremental-build-test] FAIL: ${msg}`);
  process.exit(1);
}

function run(cmd, args, opts = {}) {
  console.log(`[incremental-build-test] $ ${cmd} ${args.join(' ')}`);
  const res = spawnSync(cmd, args, {
    cwd: opts.cwd || ROOT,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  if (res.stdout) process.stdout.write(res.stdout);
  if (res.stderr) process.stderr.write(res.stderr);
  if (res.status !== 0) {
    fail(`Command failed (exit ${res.status}): ${cmd} ${args.join(' ')}`);
  }
  return (res.stdout || '') + '\n' + (res.stderr || '');
}

const ownedTempDir = !buildDir;
if (!buildDir) {
  buildDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hydra-inc-build-'));
}

const targetTsFile = path.join(ROOT, 'ui/hydra/editor/HydraLayout.ts');
const originalTsContent = fs.readFileSync(targetTsFile, 'utf8');
let restored = false;

function restoreTs() {
  if (!restored) {
    fs.writeFileSync(targetTsFile, originalTsContent, 'utf8');
    restored = true;
  }
}

process.on('exit', restoreTs);
process.on('SIGINT', () => {
  restoreTs();
  process.exit(130);
});
process.on('SIGTERM', () => {
  restoreTs();
  process.exit(143);
});

try {
  const configureArgs = [
    '-S',
    path.join(ROOT, 'ui/native/preview'),
    '-B',
    buildDir,
    '-G',
    generator,
    '-DCMAKE_BUILD_TYPE=Release',
    '-DHYDRA_BUILD_NATIVE_PREVIEW=OFF',
    '-DHYDRA_BUILD_NATIVE_HEADLESS=OFF',
    '-DHYDRA_BUILD_NATIVE_TESTS=ON',
    '-DHYDRA_GENERATE_GEASTACK_UI=ON',
    ...extraCmakeArgs,
  ];
  if (vstguiDir) {
    configureArgs.push(`-DHYDRA_VSTGUI_DIR=${vstguiDir}`);
  }
  run('cmake', configureArgs);

  const genDir = path.join(buildDir, 'generated-geastack-ui');
  const entryCpp = path.join(genDir, 'hydra_geastack_entry.cpp');
  const stampFile = path.join(genDir, '.hydra_ui_gen.stamp');

  if (fs.existsSync(entryCpp) || fs.existsSync(stampFile)) {
    fail('GeaStack codegen ran during cmake configure! It must run strictly at build time.');
  }
  console.log('[incremental-build-test] PASS 1/6: cmake configure did NOT run GeaStack codegen.');

  const initialBuildLog = run('cmake', ['--build', buildDir, '--target', 'NativeEditorLifecycleTest', '-j']);
  if (!fs.existsSync(entryCpp) || !fs.existsSync(stampFile)) {
    fail('Expected generated C++20 files after initial build.');
  }
  if (!initialBuildLog.includes('Generating GeaStack C++20 editor')) {
    fail('Initial build log did not show GeaStack codegen custom command.');
  }
  const stampAfterBuild1 = fs.readFileSync(stampFile, 'utf8');
  const mtimeAfterBuild1 = fs.statSync(entryCpp).mtimeMs;
  console.log('[incremental-build-test] PASS 2/6: initial build generated C++20 and compiled editor.');

  const noopBuildLog = run('cmake', ['--build', buildDir, '--target', 'NativeEditorLifecycleTest', '-j']);
  const stampAfterNoop = fs.readFileSync(stampFile, 'utf8');
  if (stampAfterNoop !== stampAfterBuild1) {
    fail('Stamp file changed during unchanged incremental rebuild!');
  }
  if (noopBuildLog.includes('Generating GeaStack C++20 editor') || noopBuildLog.includes('[hydra-native-ui]')) {
    fail('Unchanged incremental rebuild unexpectedly re-ran GeaStack codegen!');
  }
  console.log('[incremental-build-test] PASS 3/6: unchanged rebuild skipped codegen cleanly.');

  await new Promise((r) => setTimeout(r, 1100));
  const markerConst = '\nexport const HYDRA_INCREMENTAL_BUILD_PROBE_M2_1 = 2026021;\n';
  fs.writeFileSync(targetTsFile, originalTsContent + markerConst, 'utf8');

  const editBuildLog = run('cmake', ['--build', buildDir, '--target', 'NativeEditorLifecycleTest', '-j']);
  const stampAfterEdit = fs.readFileSync(stampFile, 'utf8');
  const mtimeAfterEdit = fs.statSync(entryCpp).mtimeMs;
  if (stampAfterEdit === stampAfterBuild1 || mtimeAfterEdit <= mtimeAfterBuild1) {
    fail('TypeScript edit did NOT trigger GeaStack C++20 regeneration on incremental build!');
  }
  if (!editBuildLog.includes('HydraNativeEditor.cpp')) {
    fail('Incremental build regenerated C++20 but did NOT recompile HydraNativeEditor.cpp!');
  }
  console.log('[incremental-build-test] PASS 4/6: TS edit triggered codegen + HydraNativeEditor.cpp recompile without cmake reconfigure.');

  const exeName = process.platform === 'win32' ? 'NativeEditorLifecycleTest.exe' : 'NativeEditorLifecycleTest';
  const testExe = path.join(buildDir, 'bin', exeName);
  if (!fs.existsSync(testExe)) {
    fail(`Missing compiled test binary: ${testExe}`);
  }
  execFileSync(testExe, [], { stdio: 'inherit' });
  console.log('[incremental-build-test] PASS 5/6: Rebuilt NativeEditorLifecycleTest passed.');

  await new Promise((r) => setTimeout(r, 1100));
  restoreTs();
  run('cmake', ['--build', buildDir, '--target', 'NativeEditorLifecycleTest', '-j']);
  const stampAfterRestore = fs.readFileSync(stampFile, 'utf8');
  const finalNoopLog = run('cmake', ['--build', buildDir, '--target', 'NativeEditorLifecycleTest', '-j']);
  if (fs.readFileSync(stampFile, 'utf8') !== stampAfterRestore || finalNoopLog.includes('[hydra-native-ui]')) {
    fail('Post-restore unchanged rebuild unexpectedly re-ran GeaStack codegen!');
  }
  console.log('[incremental-build-test] PASS 6/6: Post-restore rebuild and no-op verification passed.');
  console.log('[incremental-build-test] ALL INCREMENTAL BUILD CHECKS PASSED.');
} finally {
  restoreTs();
  if (ownedTempDir && fs.existsSync(buildDir)) {
    fs.rmSync(buildDir, { recursive: true, force: true });
  }
}
