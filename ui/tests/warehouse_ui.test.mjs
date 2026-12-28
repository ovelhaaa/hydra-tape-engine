/**
 * HYDRA Warehouse UI — Comprehensive Automated Test Suite (Milestone M1)
 *
 * Covers:
 * - Parameter ranges, defaults, normalization/denormalization, formatting
 * - Active playback heads bitmask (1..7) invariant
 * - Host <-> UI state synchronization with zero feedback loops
 * - Preset compatibility & round-trip with `host/web/presetSerialization.js` (v1 & v2)
 * - Pointer interaction (drag, Shift fine drag, wheel, double-click reset, pointer leave during drag)
 * - Hit testing & scaled coordinate transformation
 * - RenderCommandBuffer bounds & overflow counters
 * - Invalid numerical inputs (NaN, Infinity, -Infinity)
 * - Tape transport animation timing (speed, reverse, freeze, bypass, pause, invalid dt)
 * - Legacy web app preservation, `?view=warehouse` bootstrap & single audio engine check
 * - GitHub Pages relative path compatibility
 * - Strict DOM-free isolation in `ui/warehouse/` and `ui/hydra/`
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

import {
  DEFAULT_CONTROL_STATE,
  deserializePresetFromText,
  serializePreset,
} from '../../host/web/presetSerialization.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '../..');

// Bundle the portable TypeScript modules into an in-memory ESM module for Node testing
async function loadPortableModules() {
  const entryCode = `
    export * from './ui/warehouse/core/Color.ts';
    export * from './ui/warehouse/core/Geometry.ts';
    export * from './ui/warehouse/core/UiEvents.ts';
    export * from './ui/warehouse/core/ParameterModel.ts';
    export * from './ui/warehouse/rendering/RenderCommandBuffer.ts';
    export * from './ui/warehouse/interaction/PointerState.ts';
    export * from './ui/warehouse/interaction/HitTest.ts';
    export * from './ui/hydra/model/HydraParamIds.ts';
    export * from './ui/hydra/model/HydraParamCatalog.ts';
    export * from './ui/hydra/model/HydraFactoryPresets.ts';
    export * from './ui/hydra/model/HydraNumericParser.ts';
    export * from './ui/hydra/model/HydraWorkflowHistory.ts';
    export * from './ui/hydra/model/HydraTooltipState.ts';
    export * from './ui/hydra/model/HydraEditorState.ts';
    export * from './ui/hydra/model/HydraHelpCatalog.ts';
    export * from './ui/hydra/components/HydraTooltipRenderer.ts';
    export * from './ui/hydra/editor/HydraLayout.ts';
    export * from './ui/warehouse/theme/WarehouseTheme.ts';
    export * from './ui/hydra/editor/HydraEditor.ts';
    export * from './host/web/warehouse/HydraWebBridge.ts';
    export * from './host/web/warehouse/WebPresetStore.ts';
  `;
  const built = await esbuild.build({
    stdin: {
      contents: entryCode,
      resolveDir: ROOT,
      loader: 'ts',
    },
    bundle: true,
    format: 'esm',
    platform: 'neutral',
    write: false,
  });
  const code = built.outputFiles[0].text;
  const dataUrl = `data:text/javascript;base64,${Buffer.from(code, 'utf8').toString('base64')}`;
  return import(dataUrl);
}

const M = await loadPortableModules();

// ============================================================================
// 1. Parameter Catalog, Defaults, Ranges, Normalization & Formatting
// ============================================================================
test('Parameter catalog matches all 38 canonical DSP IDs and DEFAULT_CONTROL_STATE', () => {
  assert.equal(M.HYDRA_PARAM_CATALOG.length, M.HYDRA_PARAM_COUNT);
  assert.equal(M.HYDRA_PARAM_COUNT, 38);

  for (let id = 0; id < M.HYDRA_PARAM_COUNT; id++) {
    const desc = M.getHydraParamDescriptor(id);
    assert.ok(desc, `Missing descriptor for ID ${id}`);
    assert.equal(desc.id, id);
    if (id === M.HYDRA_PARAM_RESET) continue;
    assert.ok(
      Object.prototype.hasOwnProperty.call(DEFAULT_CONTROL_STATE, desc.key),
      `Missing DEFAULT_CONTROL_STATE entry for ${desc.key}`
    );
    assert.equal(
      desc.defaultValue,
      DEFAULT_CONTROL_STATE[desc.key],
      `Default mismatch for ${desc.key} (id=${id})`
    );
  }
});

test('Parameter normalization/denormalization round-trip and clamping', () => {
  const timeDesc = M.getHydraParamDescriptor(M.HYDRA_PARAM_DELAY_MS);
  assert.equal(timeDesc.sanitize(-50), 10);
  assert.equal(timeDesc.sanitize(9999), 2000);
  assert.equal(timeDesc.sanitize(Number.NaN), 500);
  assert.equal(timeDesc.sanitize(Number.POSITIVE_INFINITY), 500);

  const normMid = timeDesc.normalize(1005);
  assert.ok(Math.abs(normMid - 0.5) < 0.01);
  assert.equal(timeDesc.denormalize(0), 10);
  assert.equal(timeDesc.denormalize(1), 2000);

  // Distinct dryWet vs delayWet ranges and formatting
  assert.equal(M.formatHydraParamValue(M.HYDRA_PARAM_DRY_WET, 65), '65%');
  assert.equal(M.formatHydraParamValue(M.HYDRA_PARAM_DELAY_WET, 80), '80%');
  assert.equal(M.formatHydraParamValue(M.HYDRA_PARAM_DELAY_MS, 420), '420 ms');
  assert.equal(M.formatHydraParamValue(M.HYDRA_PARAM_WARP_SPEED, 1.25), '1.25x');
  assert.equal(M.formatHydraParamValue(M.HYDRA_PARAM_WARP_STEREO, 0.5), '50%');
  assert.equal(M.formatHydraParamValue(M.HYDRA_PARAM_REVERSE_DIVISION, 5), '1/4.');
});

// ============================================================================
// 2. Active Heads Bitmask (1..7) Contract
// ============================================================================
test('activeHeads bitmask toggles cleanly and never becomes 0', () => {
  assert.equal(M.sanitizeHeadBitmask(0), 1);
  assert.equal(M.sanitizeHeadBitmask(Number.NaN), 4);
  assert.equal(M.sanitizeHeadBitmask(7), 7);

  // Start at H3 (4) -> add H1 (1) -> 5 (H1+H3)
  let mask = M.toggleHeadBitInMask(4, M.HYDRA_HEAD_BIT_1);
  assert.equal(mask, 5);
  assert.equal(M.formatHeadMaskLabel(mask), 'H1+H3');

  // Remove H3 (4) -> 1 (H1)
  mask = M.toggleHeadBitInMask(mask, M.HYDRA_HEAD_BIT_3);
  assert.equal(mask, 1);
  assert.equal(M.formatHeadMaskLabel(mask), 'H1');

  // Attempting to turn off the last active head keeps mask at 1
  mask = M.toggleHeadBitInMask(mask, M.HYDRA_HEAD_BIT_1);
  assert.equal(mask, 1);
});

// ============================================================================
// 3. UI <-> Host State Synchronization & Zero Feedback Loop
// ============================================================================
test('syncHostParameter updates editor state without emitting UI events', () => {
  const editor = new M.HydraEditor();
  editor.events.clear();

  const changed = editor.syncHostParameter(M.HYDRA_PARAM_FEEDBACK, 77.5);
  assert.equal(changed, 1);
  assert.equal(editor.getParameterValue(M.HYDRA_PARAM_FEEDBACK), 77.5);
  assert.equal(editor.events.count, 0, 'Host sync must never push outgoing UI events');
});

test('HydraWebBridge forwards user gestures and breaks feedback loops', () => {
  const editor = new M.HydraEditor();
  const sentParams = [];
  let tapCount = 0;
  let bypassValue = false;
  const listeners = new Set();

  const mockRuntime = {
    getSnapshot: () => ({
      audioStarted: false,
      connected: false,
      bypassed: false,
      playing: false,
      repeatEnabled: false,
      micActive: false,
      recording: false,
      lowPowerMode: false,
      loadedFileName: '',
      statusMessage: '',
      statusState: 'info',
      actionFeedback: '',
      latencyReport: '',
      tempoSource: 0,
      midiInputs: [],
      selectedMidiInputId: '',
      controlState: { ...DEFAULT_CONTROL_STATE },
    }),
    setParamByKey: (key, value) => {
      sentParams.push({ key, value });
      // Simulate host echoing back parameter notification (must not loop)
      listeners.forEach((l) => l.onParamChange?.(key, value));
    },
    applyControlState: () => {},
    triggerTapTempo: () => {
      tapCount += 1;
    },
    setBypass: (enabled) => {
      bypassValue = enabled;
      listeners.forEach((l) => l.onBypassChange?.(enabled));
    },
    subscribe: (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
  };

  const bridge = new M.HydraWebBridge(editor, mockRuntime);
  assert.equal(editor.events.count, 0);

  editor.beginParameterGesture(M.HYDRA_PARAM_DRIVE);
  editor.setParameterValue(M.HYDRA_PARAM_DRIVE, 68);
  editor.endParameterGesture(M.HYDRA_PARAM_DRIVE);
  const flushed = bridge.flushEditorEvents();
  assert.ok(flushed >= 3);
  assert.equal(editor.events.count, 0);
  assert.deepEqual(sentParams, [{ key: 'drive', value: 68 }]);

  // Host external parameter change updates editor with 0 outgoing events
  listeners.forEach((l) => l.onParamChange?.('tone', 82));
  assert.equal(editor.getParameterValue(M.HYDRA_PARAM_TONE), 82);
  assert.equal(editor.events.count, 0);

  // Tap tempo + bypass events
  editor.events.pushTapTempo();
  editor.events.pushToggleBypass(1);
  bridge.flushEditorEvents();
  assert.equal(tapCount, 1);
  assert.equal(bypassValue, true);

  bridge.dispose();
});

// ============================================================================
// 4. Preset Round-Trip Compatibility with legacy v1 & v2 JSON schemas
// ============================================================================
test('Factory presets serialize and deserialize cleanly with legacy presetSerialization.js (v2 & v1 migration)', () => {
  const editor = new M.HydraEditor();

  for (let i = 0; i < M.HYDRA_FACTORY_PRESETS.length; i++) {
    editor.state.applyPresetIndex(i);
    const exportedObj = {};
    for (let id = 0; id < M.HYDRA_PARAM_COUNT; id++) {
      if (id === M.HYDRA_PARAM_RESET) continue;
      const desc = M.getHydraParamDescriptor(id);
      exportedObj[desc.key] = editor.getParameterValue(id);
    }

    const json = serializePreset(exportedObj, { name: editor.state.presetName });
    const parsed = deserializePresetFromText(json);
    assert.equal(parsed.migratedFromVersion, null);
    for (const [key, val] of Object.entries(exportedObj)) {
      assert.ok(
        Math.abs(parsed.controlState[key] - val) < 1e-4,
        `Preset ${i} (${editor.state.presetName}) key ${key} mismatch: ${parsed.controlState[key]} vs ${val}`
      );
    }
  }

  // Verify v1 legacy JSON migration works into HydraEditor via HydraWebBridge
  const v1Json = JSON.stringify({
    version: 1,
    name: 'Legacy V1 Echo',
    engineParams: {
      drive: 50,
      flutterDepth: 20,
      wowDepth: 12,
    },
    fxChain: [
      {
        type: 'tapeDelay',
        enabled: true,
        params: {
          delayTimeMs: 360,
          feedback: 62,
          dryWet: 55,
        },
      },
    ],
  });
  const migrated = deserializePresetFromText(v1Json);
  assert.equal(migrated.migratedFromVersion, 1);
  const arr = new Float64Array(M.HYDRA_PARAM_COUNT);
  for (let id = 0; id < M.HYDRA_PARAM_COUNT; id++) {
    const desc = M.getHydraParamDescriptor(id);
    arr[id] = migrated.controlState[desc.key] ?? desc.defaultValue;
  }
  editor.applyParameterSnapshot(arr, 'Legacy V1 Echo');
  assert.equal(editor.getParameterValue(M.HYDRA_PARAM_DELAY_MS), 360);
  assert.equal(editor.getParameterValue(M.HYDRA_PARAM_FEEDBACK), 62);
  assert.equal(editor.getParameterValue(M.HYDRA_PARAM_DRIVE), 50);
});

// ============================================================================
// 5. Pointer Interaction: Drag, Shift Fine Drag, Wheel, Double-Click, Leave
// ============================================================================
test('Knob vertical drag, Shift fine drag, pointer leave during drag, wheel, and double-click reset', () => {
  const editor = new M.HydraEditor();
  editor.renderFrame();

  // Locate TIME knob hit region dynamically from hits table
  let timeRegionIdx = -1;
  for (let i = 0; i < editor.hits.count; i++) {
    if (
      editor.hits.kind[i] === M.HIT_KNOB &&
      editor.hits.targetId[i] === M.HYDRA_PARAM_DELAY_MS
    ) {
      timeRegionIdx = i;
      break;
    }
  }
  assert.ok(timeRegionIdx >= 0, 'TIME knob hit region must be registered');
  const isCircle = editor.hits.shape[timeRegionIdx] === M.HIT_SHAPE_CIRCLE;
  const kx = isCircle
    ? editor.hits.x[timeRegionIdx]
    : editor.hits.x[timeRegionIdx] + editor.hits.w[timeRegionIdx] * 0.5;
  const ky = isCircle
    ? editor.hits.y[timeRegionIdx]
    : editor.hits.y[timeRegionIdx] + editor.hits.h[timeRegionIdx] * 0.5;

  const startVal = editor.getParameterValue(M.HYDRA_PARAM_DELAY_MS);
  assert.equal(startVal, 500);

  // Normal upward drag increases delayTimeMs and emits BEGIN -> CHANGE -> END
  editor.events.clear();
  editor.onPointerDown(kx, ky, M.POINTER_MOD_NONE, 100);
  editor.onPointerMove(kx, ky - 40, M.POINTER_MOD_NONE);
  const afterNormalDrag = editor.getParameterValue(M.HYDRA_PARAM_DELAY_MS);
  assert.ok(afterNormalDrag > startVal + 200, `Expected significant increase, got ${afterNormalDrag}`);

  // Pointer leave during active drag must NOT cancel drag
  editor.onPointerLeave();
  assert.equal(editor.state.dragKind, M.HIT_KNOB);

  // Shift fine drag moves 4x slower than normal drag
  editor.onPointerMove(kx, ky - 80, M.POINTER_MOD_SHIFT);
  const afterFineDrag = editor.getParameterValue(M.HYDRA_PARAM_DELAY_MS);
  const normalStep = afterNormalDrag - startVal;
  const fineStep = afterFineDrag - afterNormalDrag;
  assert.ok(fineStep > 0 && fineStep < normalStep * 0.4, `Fine step ${fineStep} should be ~0.25x of ${normalStep}`);

  editor.onPointerUp();
  assert.equal(editor.state.dragKind, M.HIT_NONE);
  assert.equal(editor.events.types[0], M.UI_EVENT_BEGIN_PARAM_EDIT);
  assert.equal(editor.events.types[editor.events.count - 1], M.UI_EVENT_END_PARAM_EDIT);

  // Mouse wheel adjusts value
  editor.events.clear();
  editor.onWheel(kx, ky, -120, M.POINTER_MOD_NONE);
  assert.ok(editor.getParameterValue(M.HYDRA_PARAM_DELAY_MS) > afterFineDrag);

  // Double-click resets knob to default (500 ms)
  editor.events.clear();
  editor.onPointerDown(kx, ky, M.POINTER_MOD_DOUBLE_CLICK, 500);
  editor.onPointerUp();
  assert.equal(editor.getParameterValue(M.HYDRA_PARAM_DELAY_MS), 500);
});

// ============================================================================
// 6. Hit Testing & Coordinate Scaling
// ============================================================================
test('HitTestRegistry respects top-most z-order and clientToLogicalCoord maps accurately', () => {
  const reg = new M.HitRegionRegistry();
  reg.addRect(1, 10, 0, 0, 0, 100, 100);
  reg.addRect(2, 20, 3, 20, 20, 40, 40);

  const out = new M.HitTestResult();
  assert.equal(reg.hitTest(30, 30, out), 1);
  assert.equal(out.kind, 2);
  assert.equal(out.targetId, 20);
  assert.equal(out.aux, 3);

  assert.equal(reg.hitTest(5, 5, out), 1);
  assert.equal(out.kind, 1);
  assert.equal(out.targetId, 10);

  assert.equal(reg.hitTest(500, 500, out), 0);

  // Coordinate scaling across 50% and 150% viewports
  assert.equal(M.clientToLogicalCoord(350, 50, 600, 1200), 600);
  assert.equal(M.clientToLogicalCoord(100, 100, 0, 1200), -10000);
  assert.equal(M.clientToLogicalCoord(Number.NaN, 0, 1200, 1200), -10000);
});

// ============================================================================
// 7. RenderCommandBuffer Bounds & Overflow Counters
// ============================================================================
test('Full HYDRA renderFrame fits well inside RenderCommandBuffer with 0 overflows across all 5 tabs', () => {
  const editor = new M.HydraEditor();

  for (let tab = 0; tab < M.HYDRA_TAB_COUNT; tab++) {
    editor.state.activeTab = tab;
    const count = editor.renderFrame();
    assert.ok(count > 100 && count < M.MAX_RENDER_COMMANDS, `Tab ${tab} cmd count=${count}`);
    assert.equal(editor.commands.overflowCount, 0, `Command overflow on tab ${tab}`);
    assert.equal(editor.commands.textOverflowCount, 0, `Text overflow on tab ${tab}`);
    assert.equal(editor.commands.polyOverflowCount, 0, `Poly overflow on tab ${tab}`);
  }
});

test('RenderCommandBuffer safely tracks overflow counts without crashing when saturated', () => {
  const buf = new M.RenderCommandBuffer();
  for (let i = 0; i < M.MAX_RENDER_COMMANDS + 15; i++) {
    buf.fillRect(0, 0, 1, 1, 0xffffffff);
  }
  assert.equal(buf.count, M.MAX_RENDER_COMMANDS);
  assert.equal(buf.overflowCount, 15);

  buf.reset();
  assert.equal(buf.count, 0);
  assert.equal(buf.overflowCount, 0);
});

// ============================================================================
// 8. Invalid Numerical Inputs (NaN, Infinity, Out-of-Range)
// ============================================================================
test('Editor safely rejects NaN/Infinity pointer coords and parameter values', () => {
  const editor = new M.HydraEditor();
  editor.renderFrame();

  assert.equal(editor.onPointerDown(Number.NaN, 100, 0, 10), 0);
  assert.equal(editor.onPointerDown(Number.POSITIVE_INFINITY, 100, 0, 10), 0);
  assert.equal(editor.onPointerMove(100, Number.NEGATIVE_INFINITY, 0), 0);
  assert.equal(editor.onWheel(Number.NaN, Number.NaN, 120, 0), 0);

  editor.syncHostParameter(M.HYDRA_PARAM_FEEDBACK, Number.NaN);
  assert.equal(editor.getParameterValue(M.HYDRA_PARAM_FEEDBACK), 40);
  editor.syncHostParameter(M.HYDRA_PARAM_DELAY_MS, Number.POSITIVE_INFINITY);
  assert.equal(editor.getParameterValue(M.HYDRA_PARAM_DELAY_MS), 500);
});

// ============================================================================
// 9. Animation Timing (Speed, Reverse, Freeze, Bypass, Pause, Invalid dt)
// ============================================================================
test('Tape transport animation advances with speed/reverse and halts on freeze, bypass, pause, or bad dt', () => {
  const editor = new M.HydraEditor();

  // First tick initializes timestamp
  assert.equal(editor.tick(1000), 0);
  const angle0 = editor.state.leftReelAngleRad;

  // Normal forward tick (+50ms) advances angle positively
  assert.equal(editor.tick(1050), 1);
  const angle1 = editor.state.leftReelAngleRad;
  const sd = (x, y) => { let d = (x - y) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; return d; };
  const fwdDelta = sd(angle1, angle0);
  assert.notEqual(fwdDelta, 0);

  // Reverse flips reel direction
  editor.syncHostParameter(M.HYDRA_PARAM_REVERSE, 1);
  assert.equal(editor.tick(1100), 1);
  assert.ok(sd(editor.state.leftReelAngleRad, angle1) * fwdDelta < 0, 'reverse flips reel direction');

  // Freeze stops reels
  editor.syncHostParameter(M.HYDRA_PARAM_FREEZE, 1);
  assert.equal(editor.tick(1150), 0);
  editor.syncHostParameter(M.HYDRA_PARAM_FREEZE, 0);

  // Bypass stops reels
  editor.syncHostBypass(true);
  assert.equal(editor.tick(1200), 0);
  editor.syncHostBypass(false);

  // Animation pause toggle stops reels
  editor.setAnimationPaused(true);
  assert.equal(editor.tick(1250), 0);
  editor.setAnimationPaused(false);

  // Huge dt (> 500ms after tab sleep) or NaN safely ignored
  assert.equal(editor.tick(Number.NaN), 0);
  assert.equal(editor.tick(5000), 0);
});

// ============================================================================
// 10. Legacy Preservation, Single Audio Engine, Relative Paths & DOM Isolation
// ============================================================================
test('Web host preserves legacy default, single AudioContext, and GitHub Pages relative paths', () => {
  const indexHtml = fs.readFileSync(path.join(ROOT, 'host/web/index.html'), 'utf8');
  const mainJs = fs.readFileSync(path.join(ROOT, 'host/web/main.js'), 'utf8');
  const bridgeTs = fs.readFileSync(path.join(ROOT, 'host/web/warehouse/HydraWebBridge.ts'), 'utf8');
  const previewTs = fs.readFileSync(path.join(ROOT, 'host/web/warehouse/WarehousePreview.ts'), 'utf8');

  // Relative paths only (GitHub Pages subpath safe)
  assert.ok(indexHtml.includes('href="./warehouse/warehouse.css"'));
  assert.ok(indexHtml.includes('href="?view=warehouse"'));
  assert.ok(mainJs.includes("import('./warehouse/hydra-warehouse.bundle.js')"));
  assert.ok(!indexHtml.includes('href="/warehouse/'));
  assert.ok(!mainJs.includes("import('/warehouse/"));

  // Single audio engine: neither WarehousePreview nor HydraWebBridge creates an AudioContext or AudioWorkletNode
  assert.ok(!bridgeTs.includes('new AudioContext'));
  assert.ok(!bridgeTs.includes('new AudioWorkletNode'));
  assert.ok(!previewTs.includes('new AudioContext'));
  assert.ok(!previewTs.includes('new AudioWorkletNode'));

  // Official logo asset copied cleanly
  assert.ok(fs.existsSync(path.join(ROOT, 'host/web/assets/warehouse-logo.jpg')));
});

test('Portable shared UI directories (`ui/warehouse/`, `ui/hydra/`) contain ZERO DOM/Web Audio APIs', () => {
  const forbiddenPatterns = [
    /\bwindow\b/,
    /\bdocument\b/,
    /\blocalStorage\b/,
    /\bAudioContext\b/,
    /\bAudioWorkletNode\b/,
    /\bHTMLCanvasElement\b/,
    /\brequestAnimationFrame\b/,
  ];

  const scanDir = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        scanDir(full);
      } else if (entry.name.endsWith('.ts')) {
        const src = fs.readFileSync(full, 'utf8');
        // Strip comments before checking
        const stripped = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
        for (const pat of forbiddenPatterns) {
          assert.ok(
            !pat.test(stripped),
            `Forbidden browser API ${pat} found in portable file ${path.relative(ROOT, full)}`
          );
        }
      }
    }
  };

  scanDir(path.join(ROOT, 'ui/warehouse'));
  scanDir(path.join(ROOT, 'ui/hydra'));
});

// ============================================================================
// 11. M1.1 Preset Edge Cases, Dirty Indicator Reset & No Browser-Only Keys
// ============================================================================
test('Preset dirty indicator resets when parameter returns to saved value and rejects invalid payloads', () => {
  const editor = new M.HydraEditor();
  editor.state.applyPresetIndex(0);
  assert.equal(editor.state.presetModified, 0);

  const origTime = editor.getParameterValue(M.HYDRA_PARAM_DELAY_MS);
  editor.setParameterValue(M.HYDRA_PARAM_DELAY_MS, 920);
  assert.equal(editor.state.presetModified, 1, 'Modifying a parameter must mark preset dirty');

  editor.setParameterValue(M.HYDRA_PARAM_DELAY_MS, origTime);
  assert.equal(editor.state.presetModified, 0, 'Returning parameter to saved preset value must clear dirty flag');

  // Serialized preset must NEVER contain browser-only or editor-only state
  const exportedObj = {};
  for (let id = 0; id < M.HYDRA_PARAM_COUNT; id++) {
    if (id === M.HYDRA_PARAM_RESET) continue;
    exportedObj[M.getHydraParamDescriptor(id).key] = editor.getParameterValue(id);
  }
  const serialized = JSON.parse(serializePreset(exportedObj, { name: 'Clean Check' }));
  const forbiddenKeys = ['lowPowerMode', 'animationPaused', 'hostRoutingState', 'activeTab', 'fpsCap', 'micActive', 'recording'];
  for (const k of forbiddenKeys) {
    assert.equal(Object.prototype.hasOwnProperty.call(serialized.engineParams, k), false, `Forbidden non-DSP key ${k} leaked into preset`);
  }

  // Invalid JSON & unsupported versions must throw cleanly
  assert.throws(() => deserializePresetFromText('{not-valid-json'));
  assert.throws(() => deserializePresetFromText(JSON.stringify({ version: 99, name: 'Bad', engineParams: {} })));

  // Missing optional fields + unknown extra fields + NaN/out-of-range values sanitize cleanly
  const edgePayload = JSON.stringify({
    version: 2,
    name: 'Edge Preset',
    engineParams: {
      delayTimeMs: 99999,
      feedback: -20,
      warpMode: 99,
      activeHeads: 0,
      drive: 'not-a-number',
      unknownFutureKey: 1234,
    },
  });
  const parsedEdge = deserializePresetFromText(edgePayload);
  assert.equal(parsedEdge.preset.name, 'Edge Preset');
  assert.equal(parsedEdge.controlState.delayTimeMs, 2000);
  assert.equal(parsedEdge.controlState.feedback, 0);
  assert.equal(parsedEdge.controlState.warpMode, 3);
  assert.equal(parsedEdge.controlState.activeHeads, 1);
  assert.equal(parsedEdge.controlState.drive, DEFAULT_CONTROL_STATE.drive);
  assert.equal(Object.prototype.hasOwnProperty.call(parsedEdge.controlState, 'unknownFutureKey'), false);
});

// ============================================================================
// 12. M1.1 Text Encoding Purity (Zero '?' / Non-ASCII) & No Invented IPS
// ============================================================================
test('Rendered text arena has zero ? encoding artifacts, zero non-ASCII bytes, and zero invented IPS across all tabs/states', () => {
  const editor = new M.HydraEditor();

  const inspectTextArena = (label) => {
    const used = editor.commands.textArenaUsed;
    assert.ok(used > 100, `Expected populated textArena for ${label}, got ${used}`);
    let combined = '';
    for (let i = 0; i < used; i++) {
      const code = editor.commands.textArena[i];
      assert.notEqual(code, 63, `Found '?' (0x3F) text encoding artifact in state: ${label}`);
      assert.ok(code >= 32 && code <= 126, `Found non-printable/non-ASCII byte ${code} in state: ${label}`);
      combined += String.fromCharCode(code);
    }
    assert.equal(combined.includes('IPS'), false, `Found invented IPS unit in tape transport (${label}): ${combined}`);
  };

  for (let tab = 0; tab < M.HYDRA_TAB_COUNT; tab++) {
    editor.state.activeTab = tab;
    editor.renderFrame();
    inspectTextArena(`tab-${tab}`);
  }

  // Test all operational display modes: Bypass, Disconnected, Standby, Freeze, Reverse, Warp, Tape-Only
  editor.state.activeTab = 0;
  editor.syncHostBypass(true);
  editor.renderFrame();
  inspectTextArena('bypass');
  editor.syncHostBypass(false);

  editor.syncHostRoutingState(2);
  editor.renderFrame();
  inspectTextArena('disconnected');

  editor.syncHostRoutingState(1);
  editor.renderFrame();
  inspectTextArena('standby');

  editor.syncHostRoutingState(0);
  editor.syncHostParameter(M.HYDRA_PARAM_FREEZE, 1);
  editor.renderFrame();
  inspectTextArena('freeze');
  editor.syncHostParameter(M.HYDRA_PARAM_FREEZE, 0);

  editor.syncHostParameter(M.HYDRA_PARAM_REVERSE, 1);
  editor.renderFrame();
  inspectTextArena('reverse');
  editor.syncHostParameter(M.HYDRA_PARAM_REVERSE, 0);

  editor.syncHostParameter(M.HYDRA_PARAM_WARP_ACTIVE, 1);
  editor.renderFrame();
  inspectTextArena('warp');
  editor.syncHostParameter(M.HYDRA_PARAM_WARP_ACTIVE, 0);

  editor.syncHostParameter(M.HYDRA_PARAM_DELAY_ACTIVE, 0);
  editor.renderFrame();
  inspectTextArena('tape-only');
});

// ============================================================================
// 13. M1.1 CommonJS / ESM Compatibility Regression Guard
// ============================================================================
test('Root package.json and CMakeLists.txt preserve CommonJS execution for legacy scripts & Emscripten Node tests', async () => {
  const { execFileSync } = await import('node:child_process');
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  assert.notEqual(pkg.type, 'module', 'Root package.json must NOT set "type":"module" (breaks CommonJS scripts & Emscripten Node outputs)');

  const cmake = fs.readFileSync(path.join(ROOT, 'CMakeLists.txt'), 'utf8');
  assert.ok(
    cmake.includes('wasm-tests/package.json') && cmake.includes('commonjs'),
    'CMakeLists.txt must write build-wasm/wasm-tests/package.json with {"type":"commonjs"}'
  );

  // Execute legacy CommonJS script scripts/run_simulator_worklet.js without arguments:
  // expected exit code 1 with Usage message (NOT ReferenceError: require is not defined).
  let output = '';
  try {
    execFileSync(process.execPath, [path.join(ROOT, 'scripts/run_simulator_worklet.js')], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch (err) {
    output = `${err.stdout || ''}${err.stderr || ''}`;
  }
  assert.ok(output.includes('Usage: node run_simulator_worklet.js'), `Unexpected CJS script output: ${output}`);
  assert.equal(output.includes('require is not defined'), false);
  assert.equal(output.includes('ERR_REQUIRE_ESM'), false);
});

// ============================================================================
// 14. M1.1 Cross-Layer 38-Parameter Inventory & Host Consistency Audit
// ============================================================================
test('All 38 canonical DSP IDs align across hydra_dsp.h, main.js, hydra-processor.js, presetSerialization.js, HydraParamCatalog, and inventory JSON', () => {
  const inventory = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'ui/hydra/model/hydra_param_inventory.json'), 'utf8')
  );
  const headerSrc = fs.readFileSync(path.join(ROOT, 'include/hydra_dsp.h'), 'utf8');
  const mainSrc = fs.readFileSync(path.join(ROOT, 'host/web/main.js'), 'utf8');
  const workletSrc = fs.readFileSync(path.join(ROOT, 'host/web/hydra-processor.js'), 'utf8');

  assert.equal(inventory.dspParamCount, 38);
  assert.equal(inventory.parameters.length, 38);

  for (const entry of inventory.parameters) {
    const desc = M.getHydraParamDescriptor(entry.id);
    assert.ok(desc, `Missing catalog descriptor for id ${entry.id}`);
    assert.equal(desc.key, entry.key);
    assert.equal(desc.minValue, entry.min, `Min mismatch for ${entry.key}`);
    assert.equal(desc.maxValue, entry.max, `Max mismatch for ${entry.key}`);
    assert.equal(desc.defaultValue, entry.webDefault, `Default mismatch for ${entry.key}`);
    assert.ok(
      headerSrc.includes(`${entry.enum} = ${entry.id}`),
      `C header missing ${entry.enum} = ${entry.id}`
    );
    assert.ok(
      mainSrc.includes(`${entry.key}: ${entry.id}`),
      `host/web/main.js PARAM missing ${entry.key}: ${entry.id}`
    );
    if (entry.kind === 'continuous') {
      assert.ok(
        workletSrc.includes(`name: 'p_${entry.id}'`),
        `AudioWorklet CONTINUOUS_PARAM_SPECS missing p_${entry.id} (${entry.key})`
      );
    }
    if (entry.id !== M.HYDRA_PARAM_RESET) {
      assert.equal(
        DEFAULT_CONTROL_STATE[entry.key],
        entry.webDefault,
        `DEFAULT_CONTROL_STATE mismatch for ${entry.key}`
      );
    }
  }
});

// ============================================================================
// 15. M1.1 Idle Animation Parking & Render Buffer Utilization Metrics
// ============================================================================
test('Tape reels park cleanly when disconnected and all 5 tabs stay well below RenderCommandBuffer ceilings', () => {
  const editor = new M.HydraEditor();
  assert.equal(editor.tick(1000), 0);
  editor.syncHostRoutingState(2); // DSP Disconnected
  assert.equal(editor.tick(1050), 0, 'Reels must not animate when host DSP is disconnected');
  editor.syncHostRoutingState(0);

  let maxCmds = 0;
  let maxText = 0;
  let maxPoly = 0;
  for (let tab = 0; tab < M.HYDRA_TAB_COUNT; tab++) {
    editor.state.activeTab = tab;
    editor.renderFrame();
    maxCmds = Math.max(maxCmds, editor.commands.count);
    maxText = Math.max(maxText, editor.commands.textArenaUsed);
    maxPoly = Math.max(maxPoly, editor.commands.polyUsed);
    assert.equal(editor.commands.overflowCount, 0);
    assert.equal(editor.commands.textOverflowCount, 0);
    assert.equal(editor.commands.polyOverflowCount, 0);
  }
  assert.ok(maxCmds < M.MAX_RENDER_COMMANDS * 0.5, `Peak command count ${maxCmds} exceeds 50% headroom`);
  assert.ok(maxText > 100 && maxText < M.MAX_TEXT_ARENA_CHARS * 0.25, `Peak text bytes ${maxText} out of expected range`);
  assert.ok(maxPoly > 10 && maxPoly < M.MAX_POLY_POINTS * 0.25, `Peak poly points ${maxPoly} out of expected range`);
});

// ============================================================================
// 16. M1.1.1 Regression Guards: Preset Stepper Coordinates, Drag After DblClick, Lockfile Authority
// ============================================================================
test('Preset prev/next stepper coordinates derive cleanly from HydraLayout and step across all 7 presets', () => {
  const editor = new M.HydraEditor();
  editor.renderFrame();

  const prevX = M.PRESET_BAR_X + M.PRESET_STEP_W * 0.5;
  const nextX = M.PRESET_BAR_X + M.PRESET_BAR_W - M.PRESET_STEP_W * 0.5;
  const presetY = M.PRESET_BAR_Y + M.PRESET_BAR_H * 0.5;

  // Confirm historical buggy coordinate (892, 41) does NOT hit HIT_PRESET_NEXT
  // (In M3.1 the center Preset Display is clickable to open the Preset Browser -> HIT_PRESET_DISPLAY)
  const out = new M.HitTestResult();
  assert.equal(editor.hits.hitTest(892, 41, out), 1);
  assert.notEqual(out.kind, M.HIT_PRESET_NEXT, 'Historical buggy coordinate (892, 41) must not hit preset next');
  assert.equal(out.kind, M.HIT_PRESET_DISPLAY, 'Center preset display must open Preset Browser');
  assert.equal(editor.hits.hitTest(nextX, presetY, out), 1);
  assert.equal(out.kind, M.HIT_PRESET_NEXT);
  assert.equal(editor.hits.hitTest(prevX, presetY, out), 1);
  assert.equal(out.kind, M.HIT_PRESET_PREV);

  // Step forward 0 -> 1 -> 2, then backward 2 -> 1 -> 0 -> 6 (wrap)
  editor.onPointerDown(nextX, presetY, 0, 100);
  editor.onPointerUp();
  assert.equal(editor.state.presetIndex, 1);

  editor.onPointerDown(nextX, presetY, 0, 200);
  editor.onPointerUp();
  assert.equal(editor.state.presetIndex, 2);

  editor.onPointerDown(prevX, presetY, 0, 300);
  editor.onPointerUp();
  assert.equal(editor.state.presetIndex, 1);

  editor.onPointerDown(prevX, presetY, 0, 400);
  editor.onPointerUp();
  assert.equal(editor.state.presetIndex, 0);

  editor.onPointerDown(prevX, presetY, 0, 500);
  editor.onPointerUp();
  assert.equal(editor.state.presetIndex, M.HYDRA_FACTORY_PRESETS.length - 1);
});

test('Immediate knob drag right after double-click reset is not misclassified as a second double-click', () => {
  const editor = new M.HydraEditor();
  editor.renderFrame();

  const kx = M.PERF_PANEL_X + 20 + ((M.PERF_PANEL_W - 40) / 5) * 0.5;
  const ky = M.PERF_PANEL_Y + 114;

  editor.setParameterValue(M.HYDRA_PARAM_DELAY_MS, 900);
  editor.onPointerDown(kx, ky, M.POINTER_MOD_DOUBLE_CLICK, 100);
  editor.onPointerUp();
  assert.equal(editor.getParameterValue(M.HYDRA_PARAM_DELAY_MS), 500);

  // Immediately start dragging 10ms later (well inside DOUBLE_CLICK_WINDOW_MS)
  editor.onPointerDown(kx, ky, M.POINTER_MOD_NONE, 110);
  editor.onPointerMove(kx, ky - 40, M.POINTER_MOD_NONE);
  editor.onPointerUp();
  assert.ok(
    editor.getParameterValue(M.HYDRA_PARAM_DELAY_MS) > 700,
    'Drag immediately following double-click reset must adjust parameter normally'
  );
});

test('Root dependency management is standardized on npm package-lock.json with pinned @geastack/compiler@1.0.101', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  assert.equal(pkg.devDependencies['@geastack/compiler'], '1.0.101');
  assert.equal(fs.existsSync(path.join(ROOT, 'package-lock.json')), true, 'Root package-lock.json must exist');
  assert.equal(fs.existsSync(path.join(ROOT, 'bun.lock')), false, 'Conflicting root bun.lock must not exist');
  assert.equal(
    fs.existsSync(path.join(ROOT, 'tools/phase6-listening-lab/package-lock.json')),
    true,
    'Listening-lab independent package-lock.json must be preserved'
  );
});

// ============================================================================
// 17. M1.2 Graphical Regression Tests (Opcodes, Reels, Tape Path, Indicators, Colors)
// ============================================================================
test('M1.2: Only supported portable opcodes (1..13) are emitted with finite geometry and zero overflows', () => {
  const editor = new M.HydraEditor();
  for (let tab = 0; tab < M.HYDRA_TAB_COUNT; tab++) {
    editor.state.activeTab = tab;
    const count = editor.renderFrame();
    assert.ok(count < 1500, `Tab ${tab} command count ${count} exceeds 1500 M1.2 target`);
    assert.equal(editor.commands.overflowCount, 0);
    assert.equal(editor.commands.textOverflowCount, 0);
    assert.equal(editor.commands.polyOverflowCount, 0);
    for (let i = 0; i < count; i++) {
      const op = editor.commands.opcodes[i];
      assert.ok(op >= 1 && op <= 13, `Unsupported opcode ${op} at index ${i} on tab ${tab}`);
      assert.ok(Number.isFinite(editor.commands.x[i]));
      assert.ok(Number.isFinite(editor.commands.y[i]));
      assert.ok(Number.isFinite(editor.commands.w[i]));
      assert.ok(Number.isFinite(editor.commands.h[i]));
    }
  }
});

test('M1.2: Deterministic reel animation produces bit-identical command streams and proportional reel velocities', () => {
  const a = new M.HydraEditor();
  const b = new M.HydraEditor();
  for (const t of [1000, 1016, 1032, 1064, 1120]) {
    a.tick(t);
    b.tick(t);
  }
  assert.equal(a.state.leftReelAngleRad, b.state.leftReelAngleRad);
  assert.equal(a.state.rightReelAngleRad, b.state.rightReelAngleRad);
  assert.equal(a.state.tapeDashOffset, b.state.tapeDashOffset);

  // Smaller take-up pack (r=50) must rotate slightly faster than larger supply pack (r=56)
  const deltaLeft = Math.abs(a.state.leftReelAngleRad - 0.2);
  const deltaRight = Math.abs(a.state.rightReelAngleRad - 0.85);
  assert.ok(deltaRight > deltaLeft, `Expected take-up angular delta (${deltaRight}) > supply (${deltaLeft})`);

  a.renderFrame();
  b.renderFrame();
  assert.equal(a.commands.count, b.commands.count);
  for (let i = 0; i < a.commands.count; i++) {
    assert.equal(a.commands.opcodes[i], b.commands.opcodes[i]);
    assert.equal(a.commands.x[i], b.commands.x[i]);
    assert.equal(a.commands.y[i], b.commands.y[i]);
    assert.equal(a.commands.color[i], b.commands.color[i]);
  }
});

test('M1.2: Tape path polyline is continuous across transport bay and reel cutouts stay within transport bounds', () => {
  const editor = new M.HydraEditor();
  editor.renderFrame();
  const cmd = editor.commands;
  let foundTapePolyline = false;
  let reelPolyCount = 0;

  for (let i = 0; i < cmd.count; i++) {
    const op = cmd.opcodes[i];
    if (op === M.CMD_STROKE_POLYLINE) {
      const start = cmd.x[i] | 0;
      const pts = cmd.y[i] | 0;
      if (pts === 6) {
        // Verify monotonic horizontal continuity from supply reel rim through rollers to take-up reel rim
        let prevX = -Infinity;
        for (let k = 0; k < pts; k++) {
          const px = cmd.polyX[start + k];
          const py = cmd.polyY[start + k];
          assert.ok(px > prevX, `Tape path x must advance monotonically (${px} <= ${prevX})`);
          assert.ok(py >= M.TRANSPORT_Y && py <= M.TRANSPORT_Y + M.TRANSPORT_H);
          prevX = px;
        }
        foundTapePolyline = true;
      }
    } else if (op === M.CMD_FILL_POLYGON) {
      const start = cmd.x[i] | 0;
      const pts = cmd.y[i] | 0;
      if (pts >= 10) {
        let insideTransport = true;
        for (let k = 0; k < pts; k++) {
          const px = cmd.polyX[start + k];
          const py = cmd.polyY[start + k];
          if (
            px < M.TRANSPORT_X ||
            px > M.TRANSPORT_X + M.TRANSPORT_W ||
            py < M.TRANSPORT_Y ||
            py > M.TRANSPORT_Y + M.TRANSPORT_H
          ) {
            insideTransport = false;
            break;
          }
        }
        if (insideTransport) reelPolyCount += 1;
      }
    }
  }
  assert.equal(foundTapePolyline, true, 'Continuous 6-point magnetic tape path polyline must be rendered');
  assert.ok(reelPolyCount >= 6, `Expected >= 6 curved reel cutout/tape-pack polygons, found ${reelPolyCount}`);
});

test('M1.2: Playback head hit regions, active/inactive indicator deltas, and forbidden-hue color guard', () => {
  const editor = new M.HydraEditor();
  editor.renderFrame();

  // Verify authoritative hit centers for H1, H2, H3
  const out = new M.HitTestResult();
  const headXs = [M.PLAYHEAD_1_X, M.PLAYHEAD_2_X, M.PLAYHEAD_3_X];
  const headBits = [M.HYDRA_HEAD_BIT_1, M.HYDRA_HEAD_BIT_2, M.HYDRA_HEAD_BIT_3];
  const hitY = M.PLAYHEAD_Y - 26 + M.PLAYHEAD_HIT_H * 0.5;
  for (let i = 0; i < 3; i++) {
    assert.equal(editor.hits.hitTest(headXs[i], hitY, out), 1, `Head ${i + 1} hit region missed`);
    assert.equal(out.kind, M.HIT_HEAD_BIT);
    assert.equal(out.aux, headBits[i]);
  }

  // Active vs inactive indicator state produces measurable render command delta
  const countDefault = editor.commands.count;
  editor.syncHostParameter(M.HYDRA_PARAM_ACTIVE_HEADS, 7); // All 3 heads active
  editor.renderFrame();
  assert.ok(editor.commands.count > countDefault, 'Engaging all 3 heads must emit additional active indicator commands');

  // Cross-platform color consistency: no forbidden neon cyan or purple hues emitted
  for (let i = 0; i < editor.commands.count; i++) {
    const rgba = editor.commands.color[i] >>> 0;
    const r = (rgba >>> 24) & 0xff;
    const g = (rgba >>> 16) & 0xff;
    const b = (rgba >>> 8) & 0xff;
    const isNeonCyan = b > 180 && g > 180 && r < 80;
    const isNeonPurple = b > 170 && r > 140 && g < 80;
    assert.equal(isNeonCyan, false, `Forbidden cyan hue detected: 0x${rgba.toString(16)}`);
    assert.equal(isNeonPurple, false, `Forbidden purple hue detected: 0x${rgba.toString(16)}`);
  }
});





// ============================================================================
// M1.2.1 — Mechanical continuity, material tokens, buttons, capacity
// ============================================================================
const TWO_PI = 2 * Math.PI;
const shortest = (x, y) => { let d = (x - y) % TWO_PI; if (d > Math.PI) d -= TWO_PI; if (d < -Math.PI) d += TWO_PI; return d; };
const ANGLES = ['leftReelAngleRad', 'rightReelAngleRad', 'leftTensionRollerAngleRad', 'rightTensionRollerAngleRad', 'guideRollerAngleRad', 'capstanAngleRad', 'pinchRollerAngleRad'];
const RADII = { leftReelAngleRad: M.SUPPLY_PACK_R, rightReelAngleRad: M.TAKEUP_PACK_R, leftTensionRollerAngleRad: M.LEFT_TENSION_ROLLER_R, rightTensionRollerAngleRad: M.RIGHT_TENSION_ROLLER_R, guideRollerAngleRad: M.GUIDE_ROLLER_R, capstanAngleRad: M.CAPSTAN_R, pinchRollerAngleRad: M.PINCH_ROLLER_R };

function runClock(editor, fps, seconds, t0 = 1000) {
  const step = 1000 / fps;
  const n = Math.round(seconds * fps);
  editor.tick(t0);
  for (let i = 1; i <= n; i++) editor.tick(t0 + i * step);
}

test('M1.2.1: each roller integrates v/r independently; angular rates scale with 1/radius and directions are correct', () => {
  const e = new M.HydraEditor();
  e.tick(1000);
  const before = {}; for (const k of ANGLES) before[k] = e.state[k];
  e.tick(1016);
  const v = e.state.lastLinearTapeVelPxPerSec;
  assert.ok(v > 0);
  for (const k of ANGLES) {
    const d = shortest(e.state[k], before[k]);
    const expected = (k === 'pinchRollerAngleRad' ? 1 : -1) * (v / RADII[k]) * 0.016;
    assert.ok(Math.abs(d - expected) < 1e-9, `${k}: ${d} vs ${expected}`);
  }
  assert.ok(shortest(e.state.capstanAngleRad, before.capstanAngleRad) * shortest(e.state.pinchRollerAngleRad, before.pinchRollerAngleRad) < 0, 'capstan and pinch counter-rotate');
});

test('M1.2.1: rollers never jump when reels wrap (long run, shortest-angle step bounded by omega*dt)', () => {
  const e = new M.HydraEditor();
  e.syncHostParameter(M.HYDRA_PARAM_TAPE_SPEED, 100);
  e.tick(0);
  let prev = {}; for (const k of ANGLES) prev[k] = e.state[k];
  const dt = 16;
  let wraps = 0;
  for (let i = 1; i <= 20000; i++) {
    e.tick(i * dt);
    const v = Math.abs(e.state.lastLinearTapeVelPxPerSec);
    for (const k of ANGLES) {
      const a = e.state[k];
      assert.ok(Number.isFinite(a) && a >= 0 && a < TWO_PI, `${k} range`);
      const step = Math.abs(shortest(a, prev[k]));
      const bound = (v / RADII[k]) * dt * 0.001 + 1e-9;
      assert.ok(step <= bound, `${k} step ${step} > ${bound} at ${i}`);
      if (a < prev[k] - Math.PI || a > prev[k] + Math.PI) wraps++;
      prev[k] = a;
    }
  }
  assert.ok(wraps > 10, 'multiple wraps exercised');
});

test('M1.2.1: animation is frame-rate equivalent at 24/30/60/120 FPS', () => {
  const results = [];
  for (const fps of [24, 30, 60, 120]) {
    const e = new M.HydraEditor();
    runClock(e, fps, 4);
    results.push(ANGLES.map((k) => e.state[k]));
  }
  for (const r of results) for (let i = 0; i < ANGLES.length; i++) {
    assert.ok(Math.abs(shortest(r[i], results[0][i])) < 1e-6, `${ANGLES[i]} frame-rate drift`);
  }
});

test('M1.2.1: pause/resume and visibility gaps cause no angle jump; determinism holds', () => {
  const e = new M.HydraEditor();
  runClock(e, 60, 1);
  e.setAnimationPaused(true);
  const frozen = ANGLES.map((k) => e.state[k]);
  e.tick(5000); e.tick(9000);
  assert.deepEqual(ANGLES.map((k) => e.state[k]), frozen);
  e.setAnimationPaused(false);
  e.tick(20000); // first tick after resume: no catch-up
  assert.deepEqual(ANGLES.map((k) => e.state[k]), frozen);
  e.tick(20016);
  for (let i = 0; i < ANGLES.length; i++) assert.ok(Math.abs(shortest(e.state[ANGLES[i]], frozen[i])) < 0.5);
  // visibility: a hidden-tab gap > 500 ms is ignored
  const before = ANGLES.map((k) => e.state[k]);
  e.tick(40000);
  assert.deepEqual(ANGLES.map((k) => e.state[k]), before);
  const a = new M.HydraEditor(); const b = new M.HydraEditor();
  runClock(a, 60, 3); runClock(b, 60, 3);
  assert.deepEqual(ANGLES.map((k) => a.state[k]), ANGLES.map((k) => b.state[k]));
});

test('M1.2.1: reverse flips every component; low/mid/high tape speed scale velocity monotonically; no NaN/Inf', () => {
  const vels = [];
  for (const sp of [0, 50, 100]) {
    const e = new M.HydraEditor();
    e.syncHostParameter(M.HYDRA_PARAM_TAPE_SPEED, sp);
    e.tick(1000); e.tick(1016);
    vels.push(e.state.lastLinearTapeVelPxPerSec);
  }
  assert.ok(vels[0] > 0 && vels[0] < vels[1] && vels[1] < vels[2]);
  const f = new M.HydraEditor(); const r = new M.HydraEditor();
  r.syncHostParameter(M.HYDRA_PARAM_REVERSE, 1);
  f.tick(1000); f.tick(1016); r.tick(1000); r.tick(1016);
  for (const k of ANGLES) {
    const df = shortest(f.state[k], 0 + (new M.HydraEditor().state[k]));
    const dr = shortest(r.state[k], new M.HydraEditor().state[k]);
    assert.ok(df * dr < 0, `${k} reverse direction`);
  }
  // long-run stability
  const e = new M.HydraEditor();
  e.tick(0);
  for (let i = 1; i <= 300000; i++) e.tick(i * 16.6667);
  for (const k of ANGLES) assert.ok(Number.isFinite(e.state[k]) && e.state[k] >= 0 && e.state[k] < TWO_PI);
  assert.ok(Number.isFinite(e.state.tapeDashOffset));
});

test('M1.2.1: material tokens — tape palette, alias consistency, valid RGBA', () => {
  assert.equal(M.WH_TAPE_DEEP_OXIDE >>> 0, 0x39251cff);
  assert.equal(M.WH_TAPE_MID_OXIDE >>> 0, 0x57392aff);
  assert.equal(M.WH_TAPE_WARM_SURFACE >>> 0, 0x72503aff);
  assert.equal(M.WH_TAPE_CONTROLLED_HI >>> 0, 0x916a4cff);
  assert.equal(M.WH_TAPE_EDGE, M.WH_TAPE_DEEP_OXIDE);
  assert.equal(M.WH_TAPE_OXIDE, M.WH_TAPE_MID_OXIDE);
  assert.equal(M.WH_TAPE_HI, M.WH_TAPE_CONTROLLED_HI);
  let n = 0;
  for (const [k, v] of Object.entries(M)) {
    if (!/^WH_/.test(k) || typeof v !== 'number' || /RADIUS|FONT|STROKE|SIZE/.test(k)) continue;
    assert.ok(Number.isInteger(v) && v >= 0 && v <= 0xffffffff, `${k} not 32-bit RGBA`);
    n++;
  }
  assert.ok(n > 40);
});

test('M1.2.1: HEAD 1 travels while pressed without moving the hit regions', () => {
  const e = new M.HydraEditor();
  e.renderFrame();
  const hitsBefore = structuredClone({ ...e.hits });
  const headLabelY = () => {
    const c = e.commands;
    for (let i = 0; i < c.count; i++) {
      if (c.textLength[i] !== 6) continue;
      const start = c.textOffset[i];
      if (String.fromCharCode(...c.textArena.subarray(start, start + 6)) === 'HEAD 1') return c.y[i];
    }
    assert.fail('HEAD 1 legend not rendered');
  };

  const initialY = headLabelY();
  assert.equal(e.onPointerDown(863.67, 149, M.POINTER_MOD_NONE, 1000), 1);
  e.renderFrame();
  assert.equal(e.state.pressKind, M.HIT_HEAD_BIT);
  assert.equal(e.state.pressAux, 1);
  const pressedY = headLabelY();
  assert.ok(pressedY > initialY, 'Button cap must move down on press');
  assert.deepEqual({ ...e.hits }, hitsBefore);

  // The head remains latched. Release must lift the cap without changing the mask.
  const mask = e.getParameterValue(M.HYDRA_PARAM_ACTIVE_HEADS);
  assert.equal(e.onPointerUp(), 1);
  e.renderFrame();
  assert.equal(e.getParameterValue(M.HYDRA_PARAM_ACTIVE_HEADS), mask);
  assert.ok(headLabelY() < pressedY, 'Button cap must rise on release');
  assert.deepEqual({ ...e.hits }, hitsBefore);
});

test('M1.2.1: rendering stays below the command guard on every tab', () => {
  const e = new M.HydraEditor();
  for (let tab = 0; tab < M.HYDRA_TAB_COUNT; tab++) {
    e.state.activeTab = tab;
    e.renderFrame();
    assert.ok(e.commands.count > 0 && e.commands.count < 1536, `tab ${tab}: ${e.commands.count} commands`);
    assert.equal(e.commands.overflowCount, 0);
    assert.equal(e.commands.textOverflowCount, 0);
    assert.equal(e.commands.polyOverflowCount, 0);
  }
});

// ============================================================================
// M3.1 Professional Workflow: A/B, Undo/Redo, Mix/Tempo Locks, Numeric Entry,
// Preset Browser, UI Scaling & WebPresetStore
// ============================================================================
test('M3.1: A/B comparison slots switch, copy, preserve modified badges, and undo losslessly', () => {
  const e = new M.HydraEditor();
  e.events.clear();

  // Edit Slot A
  e.setParameterValue(M.HYDRA_PARAM_DELAY_MS, 310);
  e.setParameterValue(M.HYDRA_PARAM_FEEDBACK, 33);
  assert.equal(e.state.activeSlot, 0);
  assert.equal(e.state.presetModified, 1);

  // Switch to Slot B (seeded initially from default -> unmodified)
  assert.equal(e.switchAbSlot(1), 1);
  assert.equal(e.state.activeSlot, 1);
  assert.equal(e.getParameterValue(M.HYDRA_PARAM_DELAY_MS), 500);

  // Edit Slot B independently
  e.setParameterValue(M.HYDRA_PARAM_DELAY_MS, 860);
  e.setParameterValue(M.HYDRA_PARAM_FEEDBACK, 79);

  // Switch back to A -> exact Slot A values restored without losing Slot B
  assert.equal(e.switchAbSlot(0), 1);
  assert.equal(e.getParameterValue(M.HYDRA_PARAM_DELAY_MS), 310);
  assert.equal(e.getParameterValue(M.HYDRA_PARAM_FEEDBACK), 33);

  // Copy A -> B -> Slot B receives Slot A values
  assert.equal(e.copyAbSlot(), 1);
  assert.equal(e.switchAbSlot(1), 1);
  assert.equal(e.getParameterValue(M.HYDRA_PARAM_DELAY_MS), 310);
  assert.equal(e.getParameterValue(M.HYDRA_PARAM_FEEDBACK), 33);

  // Undo switch + undo copy restores Slot B's 860ms / 79%
  assert.equal(e.performUndo(), 1); // back to slot A
  assert.equal(e.performUndo(), 1); // undo copy A->B
  assert.equal(e.switchAbSlot(1), 1);
  assert.equal(e.getParameterValue(M.HYDRA_PARAM_DELAY_MS), 860);
  assert.equal(e.getParameterValue(M.HYDRA_PARAM_FEEDBACK), 79);
});

test('M3.1: Undo/Redo ring buffer coalesces drags/wheels, suppresses no-ops, clears redo, evicts at 64, and ignores host sync', () => {
  const e = new M.HydraEditor();
  e.renderFrame();

  // Host sync must NOT pollute Undo stack
  e.syncHostParameter(M.HYDRA_PARAM_DRIVE, 75);
  assert.equal(e.state.history.canUndo(), 0);

  // Drag gesture with 10 pointerMove steps produces a SINGLE Undo step
  const knobX = M.PERF_PANEL_X + (M.PERF_PANEL_W / 5) * 0.5;
  const knobY = M.PERF_PANEL_Y + 114;
  const startTime = e.getParameterValue(M.HYDRA_PARAM_DELAY_MS);
  e.onPointerDown(knobX, knobY, M.POINTER_MOD_NONE, 100);
  for (let i = 1; i <= 10; i++) {
    e.onPointerMove(knobX, knobY - i * 4, M.POINTER_MOD_NONE);
  }
  e.onPointerUp();
  const afterDrag = e.getParameterValue(M.HYDRA_PARAM_DELAY_MS);
  assert.ok(afterDrag > startTime + 50);
  assert.equal(e.state.history.getUndoCount(), 1, 'Multi-move drag must coalesce into 1 Undo entry');

  // Wheel ticks within 650ms on same param coalesce into 1 Undo entry
  e.state.hostTimeMs = 1000;
  e.onWheel(knobX, knobY, -1, M.POINTER_MOD_NONE);
  e.state.hostTimeMs = 1100;
  e.onWheel(knobX, knobY, -1, M.POINTER_MOD_NONE);
  assert.equal(e.state.history.getUndoCount(), 2, 'Rapid wheel ticks must coalesce into 1 Undo entry');

  // Undo & Redo round-trip
  assert.equal(e.performUndo(), 1);
  assert.ok(Math.abs(e.getParameterValue(M.HYDRA_PARAM_DELAY_MS) - afterDrag) < 1e-4);
  assert.equal(e.state.history.canRedo(), 1);

  // New user edit (inline numeric entry) invalidates redo stack
  e.openNumericEntry(M.HYDRA_PARAM_TONE, 100, 100);
  e.state.numericText = '22';
  e.onKeyDown(M.KEY_ENTER, 0, M.KEY_MOD_NONE);
  assert.equal(e.getParameterValue(M.HYDRA_PARAM_TONE), 22);
  assert.equal(e.state.history.canRedo(), 0, 'New user edit must invalidate redo stack');

  // No-op user edit does not push duplicate entry
  const countBeforeNoop = e.state.history.getUndoCount();
  e.openNumericEntry(M.HYDRA_PARAM_TONE, 100, 100);
  e.state.numericText = '22';
  e.onKeyDown(M.KEY_ENTER, 0, M.KEY_MOD_NONE);
  assert.equal(e.state.history.getUndoCount(), countBeforeNoop, 'No-op edit must not record Undo entry');

  // Push 80 distinct user edits -> fixed 64-op ring buffer bounds history cleanly
  for (let i = 0; i < 80; i++) {
    e.openNumericEntry(M.HYDRA_PARAM_DELAY_MS, 100, 100);
    e.state.numericText = String(100 + i * 10);
    e.onKeyDown(M.KEY_ENTER, 0, M.KEY_MOD_NONE);
  }
  assert.equal(e.state.history.getUndoCount(), M.HYDRA_HISTORY_CAPACITY);
  let steps = 0;
  while (e.performUndo() !== 0) steps++;
  assert.equal(steps, M.HYDRA_HISTORY_CAPACITY);
});

test('M3.1: Mix Lock & Tempo Lock protect ONLY canonical locked params during preset recall while allowing manual edits', () => {
  const e = new M.HydraEditor();
  e.setParameterValue(M.HYDRA_PARAM_DRY_WET, 83);
  e.setParameterValue(M.HYDRA_PARAM_BPM, 142);
  e.setParameterValue(M.HYDRA_PARAM_HEADS_MUSICAL, 1);
  e.setParameterValue(M.HYDRA_PARAM_REVERSE_DIVISION, 6);

  e.toggleMixLock();
  e.toggleTempoLock();
  assert.equal(e.state.mixLock, 1);
  assert.equal(e.state.tempoLock, 1);

  // Recall Dub Tri-Head Echo (index 1) -> locked params preserved, unlocked params change
  e.recallFactoryPreset(1);
  assert.equal(e.getParameterValue(M.HYDRA_PARAM_DRY_WET), 83, 'Mix Lock must preserve dryWet on recall');
  assert.equal(e.getParameterValue(M.HYDRA_PARAM_BPM), 142, 'Tempo Lock must preserve bpm on recall');
  assert.equal(e.getParameterValue(M.HYDRA_PARAM_HEADS_MUSICAL), 1, 'Tempo Lock must preserve headsMusical');
  assert.equal(e.getParameterValue(M.HYDRA_PARAM_REVERSE_DIVISION), 6, 'Tempo Lock must preserve reverseDivision');
  assert.equal(e.getParameterValue(M.HYDRA_PARAM_DELAY_MS), 460, 'Unlocked delayTimeMs must recall normally');

  // Direct manual edits remain fully allowed while locked
  e.setParameterValue(M.HYDRA_PARAM_DRY_WET, 27);
  e.setParameterValue(M.HYDRA_PARAM_BPM, 95);
  assert.equal(e.getParameterValue(M.HYDRA_PARAM_DRY_WET), 27);
  assert.equal(e.getParameterValue(M.HYDRA_PARAM_BPM), 95);
});

test('M3.1: Inline Numeric Parser & Editor Keyboard Entry handle units, commas, clamping, NaN rejection, Escape, and focus loss', () => {
  // Parser unit tests using canonical GeaStack-compatible NumericParseResult
  const parse = (paramId, raw) => {
    const res = new M.NumericParseResult();
    const ok = M.parseHydraNumericInput(paramId, raw, res);
    return ok === 1 ? res.value : Number.NaN;
  };
  assert.equal(parse(M.HYDRA_PARAM_DELAY_MS, '375 ms'), 375);
  assert.equal(parse(M.HYDRA_PARAM_DELAY_MS, '0.75s'), 750);
  assert.equal(parse(M.HYDRA_PARAM_DELAY_MS, '1,25 s'), 1250);
  assert.equal(parse(M.HYDRA_PARAM_DELAY_MS, '99999'), 2000);
  assert.equal(parse(M.HYDRA_PARAM_DELAY_MS, '-10'), 10);
  assert.equal(parse(M.HYDRA_PARAM_DRY_WET, '62.5%'), 62.5);
  assert.equal(parse(M.HYDRA_PARAM_BPM, '128,5 bpm'), 128.5);
  assert.equal(parse(M.HYDRA_PARAM_WARP_SPEED, '1,5x'), 1.5);
  assert.ok(Number.isNaN(parse(M.HYDRA_PARAM_DELAY_MS, 'abc')));
  assert.ok(Number.isNaN(parse(M.HYDRA_PARAM_DELAY_MS, '')));
  assert.ok(Number.isNaN(parse(M.HYDRA_PARAM_DELAY_MS, 'NaN')));
  assert.ok(Number.isNaN(parse(M.HYDRA_PARAM_DELAY_MS, 'Infinity')));

  // Interactive numeric entry in HydraEditor
  const e = new M.HydraEditor();
  e.openNumericEntry(M.HYDRA_PARAM_DELAY_MS, 100, 500);
  assert.equal(e.state.numericParamId, M.HYDRA_PARAM_DELAY_MS);
  // Clear prefilled text and type "750" + Enter
  e.state.numericText = '';
  e.onKeyDown(55, 55, M.KEY_MOD_NONE); // '7'
  e.onKeyDown(53, 53, M.KEY_MOD_NONE); // '5'
  e.onKeyDown(48, 48, M.KEY_MOD_NONE); // '0'
  assert.equal(e.onKeyDown(M.KEY_ENTER, 0, M.KEY_MOD_NONE), 1);
  assert.equal(e.state.numericParamId, -1);
  assert.equal(e.getParameterValue(M.HYDRA_PARAM_DELAY_MS), 750);

  // Spacebar when NO text input is active must return 0 (never steal DAW transport!)
  assert.equal(e.onKeyDown(32, 32, M.KEY_MOD_NONE), 0, 'Spacebar must not be consumed when not typing');

  // Focus loss safely cancels active numeric entry without modifying parameter
  e.openNumericEntry(M.HYDRA_PARAM_DELAY_MS, 100, 500);
  e.state.numericText = '123';
  assert.equal(e.onFocusLost(), 1);
  assert.equal(e.state.numericParamId, -1);
  assert.equal(e.getParameterValue(M.HYDRA_PARAM_DELAY_MS), 750);
});

test('M3.1: Preset Browser overlay, Settings/Scale overlay, and WebPresetStore CRUD + JSON v2/v1 interop', () => {
  // In-memory Storage shim for deterministic Node test
  const mem = new Map();
  const fakeStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
    clear: () => mem.clear(),
    key: (i) => Array.from(mem.keys())[i] ?? null,
    get length() {
      return mem.size;
    },
  };

  const store = new M.WebPresetStore(fakeStorage);
  store.savePreferences({ uiScalePercent: 125, mixLock: true, tempoLock: false, animationPaused: true });
  const reloadedPrefs = store.loadPreferences();
  assert.deepEqual(reloadedPrefs, {
    uiScalePercent: 125,
    mixLock: true,
    tempoLock: false,
    animationPaused: true,
    contextualHelp: true,
  });

  // Save, duplicate collision, rename, export, import, delete
  const s1 = store.savePreset('Warm Plate', { ...DEFAULT_CONTROL_STATE, delayTimeMs: 410 }, -1);
  assert.equal(s1.index, 0);
  const s2 = store.savePreset('Warm Plate', { ...DEFAULT_CONTROL_STATE, delayTimeMs: 620 }, -1);
  assert.equal(s2.record.name, 'Warm Plate (2)');

  const earlier = store.savePreset('Alpha', DEFAULT_CONTROL_STATE, -1);
  assert.equal(earlier.index, 0);
  const updated = store.savePreset('Warm Plate', DEFAULT_CONTROL_STATE, s1.index);
  assert.equal(updated.index, 1);
  assert.equal(store.getPreset(0).name, 'Alpha');
  assert.equal(store.savePreset('Missing', DEFAULT_CONTROL_STATE, 0).index, -1);

  const json = M.serializePortablePresetJson(s1.record);
  assert.ok(!json.includes('"ab"') && !json.includes('"vst3"') && !json.includes('"reset"'));

  const imp = store.importJsonText(json);
  assert.ok(imp.index >= 0);
  assert.equal(imp.record.name, 'Warm Plate (3)');

  const badImp = store.importJsonText('{"version": 99, "engineParams": {"delayTimeMs": 500}}');
  assert.equal(badImp.index, -1);

  // Verify overlays render within RenderCommandBuffer ceiling with zero overflows
  const e = new M.HydraEditor();
  e.state.browserOpen = 1;
  e.renderFrame();
  assert.equal(e.commands.overflowCount, 0);
  assert.equal(e.commands.textOverflowCount, 0);
  assert.ok(e.commands.count < 2200, `Browser overlay command count ${e.commands.count} below safe cap`);

  e.closeAllOverlays();
  e.state.settingsOpen = 1;
  e.renderFrame();
  assert.equal(e.commands.overflowCount, 0);
  assert.equal(e.commands.textOverflowCount, 0);
});

// ============================================================================
// M3.3.2 Parameter Clarity (TAPE MIX) & Shared Contextual Help System
// ============================================================================
test('M3.3.2: Semantic integrity — TAPE MIX visual rename, independent ECHO LVL, preserved IDs/keys, and complete pure-ASCII help catalog', () => {
  // 1. Visual rename MIX -> TAPE MIX while preserving dryWet/delayWet keys and IDs
  const dryWetDesc = M.getHydraParamDescriptor(M.HYDRA_PARAM_DRY_WET);
  const delayWetDesc = M.getHydraParamDescriptor(M.HYDRA_PARAM_DELAY_WET);
  const feedbackDesc = M.getHydraParamDescriptor(M.HYDRA_PARAM_FEEDBACK);
  assert.equal(dryWetDesc.id, 14);
  assert.equal(dryWetDesc.key, 'dryWet');
  assert.equal(dryWetDesc.label, 'TAPE MIX');
  assert.equal(delayWetDesc.id, 15);
  assert.equal(delayWetDesc.key, 'delayWet');
  assert.equal(delayWetDesc.label, 'ECHO LVL');
  assert.equal(feedbackDesc.id, 13);
  assert.equal(feedbackDesc.label, 'FEEDBACK');

  // 2. Inventory JSON aligns with TAPE MIX visual label & contextualHelp nonDspState
  const inv = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'ui/hydra/model/hydra_param_inventory.json'), 'utf8')
  );
  const invDryWet = inv.parameters.find((p) => p.id === 14);
  assert.equal(invDryWet.key, 'dryWet');
  assert.equal(invDryWet.label, 'TAPE MIX');
  assert.ok(inv.nonDspState.some((entry) => entry.key === 'contextualHelp'));

  // 3. VST3 public automation titles preserved in HydraParameterMapping.cpp
  const vstMappingSrc = fs.readFileSync(
    path.join(ROOT, 'plugins/vst3/source/HydraParameterMapping.cpp'),
    'utf8'
  );
  assert.match(vstMappingSrc, /HYDRA_DSP_PARAM_DRY_WET,\s*"dryWet",\s*"Texture Mix"/);
  assert.match(vstMappingSrc, /HYDRA_DSP_PARAM_DELAY_WET,\s*"delayWet",\s*"Echo Level"/);

  // 4. All 38 canonical parameters exist in HYDRA_PARAM_HELP_CATALOG with unique stableIds & pure ASCII
  assert.equal(M.HYDRA_PARAM_HELP_CATALOG.length, M.HYDRA_PARAM_COUNT);
  const seenIds = new Set();
  const seenParamIds = new Set();
  for (const item of M.HYDRA_PARAM_HELP_CATALOG) {
    assert.ok(!seenParamIds.has(item.paramId), `Duplicate paramId in help catalog: ${item.paramId}`);
    assert.ok(!seenIds.has(item.stableId), `Duplicate stableId in help catalog: ${item.stableId}`);
    seenParamIds.add(item.paramId);
    seenIds.add(item.stableId);
    assert.ok(item.title.trim().length > 0, `Empty title for param ${item.paramId}`);
    assert.ok(item.defaultBody.trim().length > 0, `Empty body for param ${item.paramId}`);
    for (const str of [item.title, item.defaultBody]) {
      for (let i = 0; i < str.length; i++) {
        const code = str.charCodeAt(i);
        assert.ok(code >= 32 && code <= 126 && code !== 63, `Non-ASCII or '?' in help copy: ${str}`);
      }
    }
  }
  for (let id = 0; id < M.HYDRA_PARAM_COUNT; id++) {
    assert.ok(seenParamIds.has(id), `Missing param ID ${id} in HYDRA_PARAM_HELP_CATALOG`);
  }

  // 5. Render default frame and confirm TAPE MIX appears and standalone MIX label does NOT
  const ed = new M.HydraEditor();
  ed.renderFrame();
  const texts = [];
  for (let i = 0; i < ed.commands.count; i++) {
    const len = ed.commands.textLength[i];
    if (len > 0) {
      const off = ed.commands.textOffset[i];
      texts.push(String.fromCharCode(...ed.commands.textArena.subarray(off, off + len)));
    }
  }
  assert.ok(texts.includes('TAPE MIX'), 'Default frame must render TAPE MIX label');
  assert.ok(texts.includes('ECHO LVL'), 'Default frame must render ECHO LVL label');
  assert.ok(texts.includes('FEEDBACK'), 'Default frame must render FEEDBACK label');
  assert.ok(!texts.includes('MIX'), 'Default frame must no longer render ambiguous standalone MIX label');

  // 6. Every interactive hit region across all 5 tabs + Settings + Preset Browser resolves non-empty pure-ASCII help
  const resolveCheck = (editor, label) => {
    editor.renderFrame();
    const entry = new M.HydraHelpEntry();
    const skipKinds = new Set([M.HIT_OVERLAY_BACKDROP, M.HIT_PRESET_ROW]);
    for (let i = 0; i < editor.hits.count; i++) {
      const kind = editor.hits.kind[i];
      if (skipKinds.has(kind)) continue;
      const targetId = editor.hits.targetId[i];
      const aux = editor.hits.aux[i];
      // Skip non-interactive interior click-eater panels in Settings & Browser overlays
      if (kind === M.HIT_SETTINGS_TOGGLE && targetId === -1) continue;
      if (kind === M.HIT_PRESET_ACTION && aux === 0) continue;
      const has = M.resolveHydraHelp(editor.state, kind, targetId, aux, entry);
      assert.equal(has, 1, `Missing contextual help for hit kind=${kind} id=${targetId} aux=${aux} (${label})`);
      assert.ok(entry.id.length > 0 && entry.title.length > 0 && entry.body.length > 0);
      for (const s of [entry.title, entry.body]) {
        for (let k = 0; k < s.length; k++) {
          const code = s.charCodeAt(k);
          assert.ok(code >= 32 && code <= 126 && code !== 63, `Invalid char in ${entry.id}: ${s}`);
        }
      }
    }
  };
  for (let tab = 0; tab < M.HYDRA_TAB_COUNT; tab++) {
    ed.state.activeTab = tab;
    resolveCheck(ed, `tab=${tab}`);
  }
  ed.state.settingsOpen = 1;
  resolveCheck(ed, 'settings');
  ed.closeAllOverlays();
  ed.state.browserOpen = 1;
  resolveCheck(ed, 'browser');
});

test('M3.3.2: Context-sensitive descriptions adapt accurately to WARP, ECHO RELAY, GRID SYNC, REVERSE, FREEZE, BPM, and Locks', () => {
  const ed = new M.HydraEditor();
  const out = new M.HydraHelpEntry();

  // TAPE MIX: WARP OFF vs WARP ON
  M.resolveHydraHelp(ed.state, M.HIT_KNOB, M.HYDRA_PARAM_DRY_WET, 0, out);
  assert.equal(out.title, 'TAPE MIX');
  assert.match(out.body, /Echo level is controlled separately/i);

  ed.syncHostParameter(M.HYDRA_PARAM_WARP_ACTIVE, 1);
  M.resolveHydraHelp(ed.state, M.HIT_KNOB, M.HYDRA_PARAM_DRY_WET, 0, out);
  assert.match(out.body, /Warp suppresses the short tape texture path/i);
  ed.syncHostParameter(M.HYDRA_PARAM_WARP_ACTIVE, 0);

  // ECHO LVL: ECHO RELAY ON vs OFF
  M.resolveHydraHelp(ed.state, M.HIT_KNOB, M.HYDRA_PARAM_DELAY_WET, 0, out);
  assert.equal(out.title, 'ECHO LVL');
  assert.match(out.body, /independently of Tape Mix/i);

  ed.syncHostParameter(M.HYDRA_PARAM_DELAY_ACTIVE, 0);
  M.resolveHydraHelp(ed.state, M.HIT_KNOB, M.HYDRA_PARAM_DELAY_WET, 0, out);
  assert.match(out.body, /Enable Echo Relay to hear the repeats/i);
  ed.syncHostParameter(M.HYDRA_PARAM_DELAY_ACTIVE, 1);

  // TIME: GRID SYNC ON, WARP ON, REVERSE RHYTHM, REVERSE FREE
  ed.syncHostParameter(M.HYDRA_PARAM_HEADS_MUSICAL, 1);
  M.resolveHydraHelp(ed.state, M.HIT_KNOB, M.HYDRA_PARAM_DELAY_MS, 0, out);
  assert.match(out.body, /Grid Sync is active/i);
  ed.syncHostParameter(M.HYDRA_PARAM_HEADS_MUSICAL, 0);

  ed.syncHostParameter(M.HYDRA_PARAM_REVERSE, 1);
  ed.syncHostParameter(M.HYDRA_PARAM_REVERSE_MODE, 0); // RHYTHM
  M.resolveHydraHelp(ed.state, M.HIT_KNOB, M.HYDRA_PARAM_DELAY_MS, 0, out);
  assert.match(out.body, /Reverse Rhythmic/i);

  ed.syncHostParameter(M.HYDRA_PARAM_REVERSE_MODE, 1); // FREE
  M.resolveHydraHelp(ed.state, M.HIT_KNOB, M.HYDRA_PARAM_DELAY_MS, 0, out);
  assert.match(out.body, /Reverse/i);
  ed.syncHostParameter(M.HYDRA_PARAM_REVERSE, 0);

  // BPM: Host transport vs Tap lock
  ed.syncTransportTelemetry(128, true, 0, 0, false, 0, 0);
  M.resolveHydraHelp(ed.state, M.HIT_KNOB, M.HYDRA_PARAM_BPM, 0, out);
  assert.match(out.body, /host DAW/i);

  ed.syncTransportTelemetry(112, true, 0, 2, false, 0, 0);
  M.resolveHydraHelp(ed.state, M.HIT_KNOB, M.HYDRA_PARAM_BPM, 0, out);
  assert.match(out.body, /Tap Tempo/i);

  // FEEDBACK & FREEZE when FREEZE is active
  ed.syncHostParameter(M.HYDRA_PARAM_FREEZE, 1);
  M.resolveHydraHelp(ed.state, M.HIT_KNOB, M.HYDRA_PARAM_FEEDBACK, 0, out);
  assert.match(out.body, /Freeze is active/i);
  M.resolveHydraHelp(ed.state, M.HIT_TOGGLE, M.HYDRA_PARAM_FREEZE, 0, out);
  assert.match(out.body, /Active:/i);
  ed.syncHostParameter(M.HYDRA_PARAM_FREEZE, 0);

  // Locks: TAPE MIX LOCK & TEMPO LOCK accurately describe preserved params
  M.resolveHydraHelp(ed.state, M.HIT_LOCK_MIX, -1, 0, out);
  assert.equal(out.title, 'TAPE MIX LOCK');
  assert.match(out.body, /TAPE MIX/i);

  M.resolveHydraHelp(ed.state, M.HIT_LOCK_TEMPO, -1, 0, out);
  assert.equal(out.title, 'TEMPO LOCK');
  assert.match(out.body, /BPM.*Grid Sync.*Reverse Division/i);
});

test('M3.3.2: Deterministic tooltip state machine — timing, anti-flicker, switch, leave, drag, fine drag, wheel, double-click, overlays, focus, scale, edge clamping, and toggle', () => {
  const ed = new M.HydraEditor();
  ed.renderFrame();
  ed.events.clear();

  const findHitCenter = (kind, targetId, aux = undefined) => {
    for (let i = ed.hits.count - 1; i >= 0; i--) {
      if (
        ed.hits.kind[i] === kind &&
        (targetId === undefined || ed.hits.targetId[i] === targetId) &&
        (aux === undefined || ed.hits.aux[i] === aux)
      ) {
        if (ed.hits.shape[i] === M.HIT_SHAPE_CIRCLE) {
          return { x: ed.hits.x[i], y: ed.hits.y[i] };
        }
        return {
          x: ed.hits.x[i] + ed.hits.w[i] * 0.5,
          y: ed.hits.y[i] + ed.hits.h[i] * 0.5,
        };
      }
    }
    assert.fail(`Hit region not found: kind=${kind} id=${targetId} aux=${aux}`);
  };

  const tapeMix = findHitCenter(M.HIT_KNOB, M.HYDRA_PARAM_DRY_WET);
  const echoLvl = findHitCenter(M.HIT_KNOB, M.HYDRA_PARAM_DELAY_WET);
  const timeKnob = findHitCenter(M.HIT_KNOB, M.HYDRA_PARAM_DELAY_MS);
  const timeVal = findHitCenter(M.HIT_KNOB_VALUE, M.HYDRA_PARAM_DELAY_MS);
  const settingsBtn = findHitCenter(M.HIT_SETTINGS_BTN, undefined);

  // 1. Hover < 600ms stays hidden; >= 600ms shows on exact transition tick with zero UI events
  ed.onPointerMove(tapeMix.x, tapeMix.y, M.POINTER_MOD_NONE, 1000);
  assert.equal(ed.state.tooltip.pending, 1);
  assert.equal(ed.state.tooltip.visible, 0);
  assert.equal(ed.tick(1599), 0);
  assert.equal(ed.state.tooltip.visible, 0);
  // Small movement within same control must NOT reset timer or flicker
  ed.onPointerMove(tapeMix.x + 2, tapeMix.y - 2, M.POINTER_MOD_NONE, 1599);
  assert.equal(ed.state.tooltip.hoverStartMs, 1000);
  assert.equal(ed.tick(1600), 1);
  assert.equal(ed.state.tooltip.visible, 1);
  assert.equal(ed.state.tooltip.pending, 0);
  assert.equal(ed.events.count, 0, 'Tooltip reveal must emit zero host/automation events');

  // Subsequent ticks do not cause redundant repaints when animation is paused
  ed.setAnimationPaused(true);
  assert.equal(ed.tick(1650), 0, 'Steady visible tooltip must not trigger continuous repaints');

  // 2. Rapid switch to another control hides immediately and resets timer cleanly
  ed.onPointerMove(echoLvl.x, echoLvl.y, M.POINTER_MOD_NONE, 1700);
  assert.equal(ed.state.tooltip.visible, 0);
  assert.equal(ed.state.tooltip.pending, 1);
  assert.equal(ed.state.tooltip.targetId, M.HYDRA_PARAM_DELAY_WET);
  assert.equal(ed.tick(2299), 0);
  assert.equal(ed.state.tooltip.visible, 0);
  assert.equal(ed.tick(2300), 1);
  assert.equal(ed.state.tooltip.visible, 1);

  // 3. Pointer leave cancels/hides immediately
  ed.onPointerLeave();
  assert.equal(ed.state.tooltip.visible, 0);
  assert.equal(ed.state.tooltip.pending, 0);

  // 4. Drag & Shift fine drag dismiss tooltip immediately without interfering
  ed.onPointerMove(timeKnob.x, timeKnob.y, M.POINTER_MOD_NONE, 3000);
  ed.tick(3600);
  assert.equal(ed.state.tooltip.visible, 1);
  const startTime = ed.getParameterValue(M.HYDRA_PARAM_DELAY_MS);
  ed.onPointerDown(timeKnob.x, timeKnob.y, M.POINTER_MOD_SHIFT, 3650);
  assert.equal(ed.state.tooltip.visible, 0);
  assert.equal(ed.state.tooltip.pending, 0);
  ed.onPointerMove(timeKnob.x, timeKnob.y - 20, M.POINTER_MOD_SHIFT, 3700);
  ed.onPointerUp();
  assert.ok(ed.getParameterValue(M.HYDRA_PARAM_DELAY_MS) > startTime, 'Shift fine drag unaffected by tooltip');

  // 5. Wheel scroll dismisses immediately without interfering with parameter update
  ed.onPointerMove(tapeMix.x, tapeMix.y, M.POINTER_MOD_NONE, 4000);
  ed.tick(4600);
  assert.equal(ed.state.tooltip.visible, 1);
  const beforeWheel = ed.getParameterValue(M.HYDRA_PARAM_DRY_WET);
  ed.onWheel(tapeMix.x, tapeMix.y, -1, M.POINTER_MOD_NONE);
  assert.equal(ed.state.tooltip.visible, 0);
  assert.ok(ed.getParameterValue(M.HYDRA_PARAM_DRY_WET) > beforeWheel, 'Wheel adjustment unaffected by tooltip');

  // 6. Double-click reset & numeric entry dismiss immediately and work normally
  ed.onPointerMove(timeKnob.x, timeKnob.y, M.POINTER_MOD_NONE, 5000);
  ed.tick(5600);
  assert.equal(ed.state.tooltip.visible, 1);
  ed.onPointerDown(timeKnob.x, timeKnob.y, M.POINTER_MOD_DOUBLE_CLICK, 5650);
  ed.onPointerUp();
  assert.equal(ed.state.tooltip.visible, 0);
  assert.equal(ed.getParameterValue(M.HYDRA_PARAM_DELAY_MS), 500, 'Double-click reset unaffected by tooltip');

  ed.onPointerMove(timeVal.x, timeVal.y, M.POINTER_MOD_NONE, 6000);
  ed.tick(6600);
  assert.equal(ed.state.tooltip.visible, 1);
  ed.onPointerDown(timeVal.x, timeVal.y, M.POINTER_MOD_DOUBLE_CLICK, 6650);
  ed.onPointerUp();
  assert.equal(ed.state.tooltip.visible, 0);
  assert.equal(ed.state.numericParamId, M.HYDRA_PARAM_DELAY_MS);
  ed.onKeyDown(M.KEY_ESCAPE, 0, M.KEY_MOD_NONE);

  // 7. Opening Settings overlay hides tooltip and blocks underlying main panel controls
  ed.onPointerMove(settingsBtn.x, settingsBtn.y, M.POINTER_MOD_NONE, 7000);
  ed.tick(7600);
  assert.equal(ed.state.tooltip.visible, 1);
  ed.onPointerDown(settingsBtn.x, settingsBtn.y, M.POINTER_MOD_NONE, 7650);
  ed.onPointerUp();
  assert.equal(ed.state.settingsOpen, 1);
  assert.equal(ed.state.tooltip.visible, 0);
  ed.renderFrame();
  // Hovering underlying TIME knob hits overlay backdrop -> no tooltip!
  ed.onPointerMove(timeKnob.x, timeKnob.y, M.POINTER_MOD_NONE, 7700);
  assert.equal(ed.state.tooltip.pending, 0);
  ed.tick(8500);
  assert.equal(ed.state.tooltip.visible, 0);

  // Hovering CONTEXTUAL HELP toggle inside Settings shows Settings tooltip
  const helpToggle = findHitCenter(M.HIT_SETTINGS_TOGGLE, 3);
  ed.onPointerMove(helpToggle.x, helpToggle.y, M.POINTER_MOD_NONE, 9000);
  ed.tick(9600);
  assert.equal(ed.state.tooltip.visible, 1);

  // Clicking CONTEXTUAL HELP toggle disables tooltips immediately and emits prefs event (bit 8)
  ed.events.clear();
  ed.onPointerDown(helpToggle.x, helpToggle.y, M.POINTER_MOD_NONE, 9650);
  ed.onPointerUp();
  assert.equal(ed.state.contextualHelp, 0);
  assert.equal(ed.state.tooltip.visible, 0);
  assert.equal(ed.state.tooltip.pending, 0);
  const lastEvIdx = ed.events.count - 1;
  assert.equal(ed.events.types[lastEvIdx], M.UI_EVENT_PREFS_CHANGED);
  assert.equal((ed.events.idA[lastEvIdx] & 8) !== 0, true, 'Bit 8 signals contextualHelp disabled');

  // Re-enable contextual help and close overlay
  ed.toggleContextualHelp();
  assert.equal(ed.state.contextualHelp, 1);
  ed.closeAllOverlays();
  ed.renderFrame();

  // 8. Focus loss & scale change clear visible tooltip cleanly
  ed.onPointerMove(tapeMix.x, tapeMix.y, M.POINTER_MOD_NONE, 10000);
  ed.tick(10600);
  assert.equal(ed.state.tooltip.visible, 1);
  ed.onFocusLost();
  assert.equal(ed.state.tooltip.visible, 0);

  ed.onPointerMove(tapeMix.x, tapeMix.y, M.POINTER_MOD_NONE, 11000);
  ed.tick(11600);
  assert.equal(ed.state.tooltip.visible, 1);
  ed.setUiScalePercent(150);
  assert.equal(ed.state.tooltip.visible, 0);
  ed.setUiScalePercent(100);

  // 9. Edge clamping near all 4 borders of 1200x760 editor (top-left, top-right, bottom-left, bottom-right)
  const edgeTargets = [
    { label: 'top-left A slot', kind: M.HIT_AB_SLOT, id: undefined, aux: 0, tab: M.HYDRA_TAB_ECHO },
    { label: 'top-right BYPASS', kind: M.HIT_BYPASS_TOGGLE, id: undefined, aux: undefined, tab: M.HYDRA_TAB_ECHO },
    { label: 'bottom-left ECHO LVL', kind: M.HIT_KNOB, id: M.HYDRA_PARAM_DELAY_WET, aux: undefined, tab: M.HYDRA_TAB_ECHO },
    { label: 'bottom-right SPG MIX', kind: M.HIT_KNOB, id: M.HYDRA_PARAM_SPRING_MIX, aux: undefined, tab: M.HYDRA_TAB_SPRING },
    { label: 'bottom-right WRP FB', kind: M.HIT_KNOB, id: M.HYDRA_PARAM_WARP_FEEDBACK, aux: undefined, tab: M.HYDRA_TAB_WARP },
  ];
  let ts = 20000;
  for (const t of edgeTargets) {
    ed.state.activeTab = t.tab;
    ed.renderFrame();
    const pt = findHitCenter(t.kind, t.id, t.aux);
    ed.onPointerMove(pt.x, pt.y, M.POINTER_MOD_NONE, ts);
    ed.tick(ts + M.TOOLTIP_HOVER_DELAY_MS);
    ts += 1000;
    assert.equal(ed.state.tooltip.visible, 1, `Tooltip should show for ${t.label}`);
    ed.renderFrame();
    assert.equal(ed.commands.overflowCount, 0);
    assert.equal(ed.commands.textOverflowCount, 0);
    const bx = ed.state.tooltip.lastBoxX;
    const by = ed.state.tooltip.lastBoxY;
    const bw = ed.state.tooltip.lastBoxW;
    const bh = ed.state.tooltip.lastBoxH;
    assert.ok(bw >= 140 && bh >= 36, `Non-degenerate tooltip box for ${t.label}: ${bw}x${bh}`);
    assert.ok(
      bx >= 8 && by >= 8 && bx + bw <= M.HYDRA_LOGICAL_WIDTH - 8 && by + bh <= M.HYDRA_LOGICAL_HEIGHT - 8,
      `Tooltip clipped outside editor bounds for ${t.label}: (${bx}, ${by}, ${bw}x${bh})`
    );
    // Confirm tooltip does not overlap its own anchor rect
    const ax = ed.state.tooltip.anchorX;
    const ay = ed.state.tooltip.anchorY;
    const aw = ed.state.tooltip.anchorW;
    const ah = ed.state.tooltip.anchorH;
    const overlaps = !(bx + bw <= ax || ax + aw <= bx || by + bh <= ay || ay + ah <= by);
    assert.equal(overlaps, false, `Tooltip overlapped anchor control for ${t.label}`);
  }
});

test('M3.3.2: WebPresetStore persists contextualHelp preference independently and remains backward-compatible with v1 preferences', () => {
  const mem = new Map();
  const fakeStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
    clear: () => mem.clear(),
    key: (i) => Array.from(mem.keys())[i] ?? null,
    get length() {
      return mem.size;
    },
  };
  const store = new M.WebPresetStore(fakeStorage);

  // Legacy preferences JSON without contextualHelp key -> defaults to true
  fakeStorage.setItem(
    'hydra.preferences.v1',
    JSON.stringify({ uiScalePercent: 90, mixLock: true, tempoLock: false, animationPaused: false })
  );
  assert.deepEqual(store.loadPreferences(), {
    uiScalePercent: 90,
    mixLock: true,
    tempoLock: false,
    animationPaused: false,
    contextualHelp: true,
  });

  // Saving contextualHelp: false persists cleanly
  store.savePreferences({
    uiScalePercent: 90,
    mixLock: true,
    tempoLock: false,
    animationPaused: false,
    contextualHelp: false,
  });
  assert.equal(store.loadPreferences().contextualHelp, false);
});

// ============================================================================
// M3.3.3 Contextual Help Hardening & Multi-Instance Preference Stabilization
// ============================================================================

test('M3.3.3: Web multi-instance selective preferences, legacy overwrite safety, and write-failure fallback/retry (Cases A-E)', () => {
  function makeMockStorage() {
    const mem = new Map();
    let throwOnSet = false;
    return {
      mem,
      setThrowOnSet(v) {
        throwOnSet = v;
      },
      getItem: (k) => (mem.has(k) ? mem.get(k) : null),
      setItem: (k, v) => {
        if (throwOnSet) throw new Error('QuotaExceededError');
        mem.set(k, String(v));
      },
      removeItem: (k) => mem.delete(k),
      clear: () => mem.clear(),
      key: (i) => Array.from(mem.keys())[i] ?? null,
      get length() {
        return mem.size;
      },
    };
  }

  function makeStubRuntime() {
    const controlState = { ...DEFAULT_CONTROL_STATE };
    return {
      getSnapshot: () => ({
        audioStarted: true,
        connected: true,
        bypassed: false,
        playing: false,
        repeatEnabled: false,
        micActive: false,
        recording: false,
        lowPowerMode: false,
        loadedFileName: '',
        statusMessage: '',
        statusState: '',
        actionFeedback: '',
        latencyReport: '',
        tempoSource: 0,
        midiInputs: [],
        selectedMidiInputId: '',
        controlState,
      }),
      setParamByKey: (k, v) => { controlState[k] = v; },
      applyControlState: (s) => { Object.assign(controlState, s); },
      setBypass: () => {},
      triggerTapTempo: () => {},
      subscribe: () => () => {},
    };
  }

  // Case A: Multi-instance A enables Tape Mix Lock, B disables Contextual Help -> C sees BOTH
  {
    const storage = makeMockStorage();
    const storeA = new M.WebPresetStore(storage);
    const storeB = new M.WebPresetStore(storage);
    const edA = new M.HydraEditor();
    const edB = new M.HydraEditor();
    const bridgeA = new M.HydraWebBridge(edA, makeStubRuntime(), { presetStore: storeA });
    const bridgeB = new M.HydraWebBridge(edB, makeStubRuntime(), { presetStore: storeB });

    assert.equal(edA.state.mixLock, 0);
    assert.equal(edB.state.contextualHelp, 1);

    edA.toggleMixLock();
    bridgeA.flushEditorEvents();
    edB.toggleContextualHelp();
    bridgeB.flushEditorEvents();

    const storeC = new M.WebPresetStore(storage);
    const loadedC = storeC.loadPreferences();
    assert.equal(loadedC.mixLock, true, 'Case A: Tape Mix Lock from Editor A must survive Editor B update');
    assert.equal(loadedC.contextualHelp, false, 'Case A: Contextual Help OFF from Editor B must persist');
    bridgeA.dispose();
    bridgeB.dispose();
  }

  // Case B: Reverse order — A disables Contextual Help, B changes UI Scale to 125% -> C sees BOTH
  {
    const storage = makeMockStorage();
    const edA = new M.HydraEditor();
    const edB = new M.HydraEditor();
    const bridgeA = new M.HydraWebBridge(edA, makeStubRuntime(), { presetStore: new M.WebPresetStore(storage) });
    const bridgeB = new M.HydraWebBridge(edB, makeStubRuntime(), { presetStore: new M.WebPresetStore(storage) });

    edA.toggleContextualHelp();
    bridgeA.flushEditorEvents();
    edB.setUiScalePercent(125);
    bridgeB.flushEditorEvents();

    const loadedC = new M.WebPresetStore(storage).loadPreferences();
    assert.equal(loadedC.contextualHelp, false, 'Case B: Contextual Help OFF must survive scale write');
    assert.equal(loadedC.uiScalePercent, 125, 'Case B: UI Scale 125% must persist');
    bridgeA.dispose();
    bridgeB.dispose();
  }

  // Case C: Tempo Lock + Tape Animation across instances + last-write-wins on same field
  {
    const storage = makeMockStorage();
    const edA = new M.HydraEditor();
    const edB = new M.HydraEditor();
    const bridgeA = new M.HydraWebBridge(edA, makeStubRuntime(), { presetStore: new M.WebPresetStore(storage) });
    const bridgeB = new M.HydraWebBridge(edB, makeStubRuntime(), { presetStore: new M.WebPresetStore(storage) });

    edA.toggleTempoLock();
    bridgeA.flushEditorEvents();
    edB.toggleAnimationPaused();
    bridgeB.flushEditorEvents();
    edA.setUiScalePercent(110);
    bridgeA.flushEditorEvents();
    edB.setUiScalePercent(90);
    bridgeB.flushEditorEvents();

    const loadedC = new M.WebPresetStore(storage).loadPreferences();
    assert.equal(loadedC.tempoLock, true, 'Case C: Tempo Lock preserved');
    assert.equal(loadedC.animationPaused, true, 'Case C: Tape Animation paused preserved');
    assert.equal(loadedC.uiScalePercent, 90, 'Case C: Latest explicit scale update wins');
    bridgeA.dispose();
    bridgeB.dispose();
  }

  // Case D: Legacy writer compatibility & M3.3.2 migration
  {
    const storage = makeMockStorage();
    // M3.3.2 stored contextualHelp=false inside hydra.preferences.v1 only
    storage.setItem(
      'hydra.preferences.v1',
      JSON.stringify({ uiScalePercent: 110, mixLock: true, tempoLock: false, animationPaused: false, contextualHelp: false })
    );
    const store = new M.WebPresetStore(storage);
    assert.equal(store.loadPreferences().contextualHelp, false, 'Case D: M3.3.2 contextualHelp=false loads');

    // Updating only uiScalePercent migrates contextualHelp=false into independent key
    assert.equal(store.updatePreferences({ uiScalePercent: 125 }), true);
    assert.equal(store.loadPreferences().uiScalePercent, 125);
    assert.equal(store.loadPreferences().contextualHelp, false, 'Case D: M3.3.2 contextualHelp=false preserved on scale update');

    // Simulate older pre-M3.3.2 writer overwriting hydra.preferences.v1 without contextualHelp
    storage.setItem(
      'hydra.preferences.v1',
      JSON.stringify({ uiScalePercent: 150, mixLock: false, tempoLock: true, animationPaused: false })
    );
    const afterLegacyOverwrite = store.loadPreferences();
    assert.equal(afterLegacyOverwrite.uiScalePercent, 150);
    assert.equal(afterLegacyOverwrite.tempoLock, true);
    assert.equal(afterLegacyOverwrite.contextualHelp, false, 'Case D: Independent key survives legacy writer overwrite');

    // Corrupt main JSON falls back safely without losing independent contextualHelp
    storage.setItem('hydra.preferences.v1', '{bad json');
    const afterCorrupt = store.loadPreferences();
    assert.equal(afterCorrupt.uiScalePercent, 100);
    assert.equal(afterCorrupt.contextualHelp, false);
  }

  // Case E: Storage unavailable / write failure -> session-only status notice + valid data preserved + retry recovery
  {
    const noStorageStore = new M.WebPresetStore(null);
    assert.equal(noStorageStore.updatePreferences({ mixLock: true }), false);

    const storage = makeMockStorage();
    const store = new M.WebPresetStore(storage);
    assert.equal(store.updatePreferences({ uiScalePercent: 125, mixLock: true }), true);
    const beforeFailureRaw = storage.getItem('hydra.preferences.v1');

    const ed = new M.HydraEditor();
    const bridge = new M.HydraWebBridge(ed, makeStubRuntime(), { presetStore: store });
    storage.setThrowOnSet(true);

    // Toggle scale to 150% while storage rejects writes -> applies in-session, flags failure, keeps prior stored value
    ed.setUiScalePercent(150);
    bridge.flushEditorEvents();
    assert.equal(ed.state.uiScalePercent, 150, 'Case E: Preference stays applied in current session');
    assert.equal(ed.state.prefSaveFailed, 1, 'Case E: prefSaveFailed set when storage rejects write');
    assert.equal(
      ed.state.prefStatusMsg,
      'Preference applied for this session only. Unable to save settings.'
    );
    assert.equal(storage.getItem('hydra.preferences.v1'), beforeFailureRaw, 'Case E: Existing valid storage untouched');

    // Settings overlay renders failure notice without command overflow
    ed.state.settingsOpen = 1;
    ed.renderFrame();
    assert.equal(ed.commands.overflowCount, 0);

    // Re-enable storage and retry clicking the same 150% scale -> persists & clears warning!
    storage.setThrowOnSet(false);
    assert.equal(ed.setUiScalePercent(150), 1, 'Case E: Retrying same scale allowed when prefSaveFailed is active');
    bridge.flushEditorEvents();
    assert.equal(ed.state.prefSaveFailed, 0, 'Case E: Retry success clears prefSaveFailed');
    assert.equal(store.loadPreferences().uiScalePercent, 150, 'Case E: Retried preference persisted');
    bridge.dispose();
  }
});

test('M3.3.3: Tooltip region identity, dismissTooltip, Preset Browser coverage, multi-mode precedence, and knob-label non-overlap', () => {
  const ed = new M.HydraEditor();
  ed.renderFrame();

  const findAllHits = (kind, targetId, aux) => {
    const out = [];
    for (let i = 0; i < ed.hits.count; i++) {
      if (ed.hits.kind[i] !== kind) continue;
      if (targetId !== undefined && ed.hits.targetId[i] !== targetId) continue;
      if (aux !== undefined && ed.hits.aux[i] !== aux) continue;
      const isCircle = ed.hits.shape[i] === M.HIT_SHAPE_CIRCLE;
      out.push({
        index: i,
        x: isCircle ? ed.hits.x[i] : ed.hits.x[i] + ed.hits.w[i] * 0.5,
        y: isCircle ? ed.hits.y[i] : ed.hits.y[i] + ed.hits.h[i] * 0.5,
      });
    }
    return out;
  };

  // 1. Physical region identity: Graphic HEAD 1 vs Console HEAD 1 share semantic target but have distinct hover identities
  const head1Hits = findAllHits(M.HIT_HEAD_BIT, undefined, 1);
  assert.equal(head1Hits.length, 2, 'HEAD 1 exists in both Tape Transport graphic and Playback Heads console');
  const [graphicH1, consoleH1] = head1Hits;
  assert.notEqual(graphicH1.index, consoleH1.index);

  ed.onPointerMove(graphicH1.x, graphicH1.y, M.POINTER_MOD_NONE, 1000);
  ed.tick(1600);
  assert.equal(ed.state.tooltip.visible, 1);
  assert.equal(ed.state.tooltip.targetRegionIndex, graphicH1.index);
  const graphicAnchorX = ed.state.tooltip.anchorX;

  // Moving directly to Console HEAD 1 hides previous tooltip, resets timer, and re-anchors
  ed.onPointerMove(consoleH1.x, consoleH1.y, M.POINTER_MOD_NONE, 1700);
  assert.equal(ed.state.tooltip.visible, 0, 'Moving from graphic HEAD 1 to console HEAD 1 hides previous tooltip');
  assert.equal(ed.state.tooltip.pending, 1, 'Moving to console HEAD 1 re-arms 600ms timer');
  assert.equal(ed.state.tooltip.targetRegionIndex, consoleH1.index);
  assert.notEqual(ed.state.tooltip.anchorX, graphicAnchorX);
  ed.tick(2299);
  assert.equal(ed.state.tooltip.visible, 0);
  ed.tick(2300);
  assert.equal(ed.state.tooltip.visible, 1);

  // Clicking graphic HEAD 1 suppresses ONLY graphic HEAD 1 — moving directly to console HEAD 1 still arms!
  ed.onPointerMove(graphicH1.x, graphicH1.y, M.POINTER_MOD_NONE, 2400);
  ed.onPointerDown(graphicH1.x, graphicH1.y, M.POINTER_MOD_NONE, 2450);
  ed.onPointerUp();
  ed.onPointerMove(graphicH1.x + 1, graphicH1.y + 1, M.POINTER_MOD_NONE, 2500);
  assert.equal(ed.state.tooltip.pending, 0, 'Clicked graphic HEAD 1 remains suppressed while pointer stays inside it');
  ed.onPointerMove(consoleH1.x, consoleH1.y, M.POINTER_MOD_NONE, 2600);
  assert.equal(ed.state.tooltip.pending, 1, 'Moving to console HEAD 1 clears graphic HEAD 1 suppression');

  // 2. dismissTooltip() hides pending & visible tooltip without mutating params or emitting host events
  ed.events.clear();
  const timeBefore = ed.getParameterValue(M.HYDRA_PARAM_DELAY_MS);
  ed.tick(3200);
  assert.equal(ed.state.tooltip.visible, 1);
  assert.equal(ed.dismissTooltip(), 1, 'dismissTooltip returns 1 when hiding visible tooltip');
  assert.equal(ed.state.tooltip.visible, 0);
  assert.equal(ed.state.tooltip.pending, 0);
  assert.equal(ed.getParameterValue(M.HYDRA_PARAM_DELAY_MS), timeBefore);
  assert.equal(ed.events.count, 0, 'dismissTooltip emits zero host/automation events');

  // 3. Preset Browser coverage: Factory row, User row, and all prompt/delete/scroll actions have valid ASCII help
  const entry = new M.HydraHelpEntry();
  const browserCases = [
    [M.HIT_PRESET_ROW, 0, 0, 'FACTORY PRESET'],
    [M.HIT_PRESET_ROW, 0, 1, 'USER PRESET'],
    [M.HIT_PRESET_ACTION, 0, M.PRESET_ACT_CONFIRM_DEL, 'CONFIRM DELETE'],
    [M.HIT_PRESET_ACTION, 0, M.PRESET_ACT_CANCEL_DEL, 'KEEP PRESET'],
    [M.HIT_PRESET_ACTION, 0, M.PRESET_ACT_COMMIT_TEXT, 'CONFIRM NAME'],
    [M.HIT_PRESET_ACTION, 0, M.PRESET_ACT_CANCEL_TEXT, 'CANCEL EDIT'],
    [M.HIT_PRESET_ACTION, 0, M.PRESET_ACT_SCROLL_UP, 'SCROLL UP'],
    [M.HIT_PRESET_ACTION, 0, M.PRESET_ACT_SCROLL_DOWN, 'SCROLL DOWN'],
  ];
  for (const [kind, tid, aux, expectedTitle] of browserCases) {
    assert.equal(M.resolveHydraHelp(ed.state, kind, tid, aux, entry), 1, `Help missing for ${expectedTitle}`);
    assert.equal(entry.title, expectedTitle);
    assert.ok(entry.body.length > 10 && !entry.body.includes('?'));
  }
  // Decorative backdrop & interior click-eaters remain without tooltips
  assert.equal(M.resolveHydraHelp(ed.state, M.HIT_OVERLAY_BACKDROP, 0, 0, entry), 0);
  assert.equal(M.resolveHydraHelp(ed.state, M.HIT_PRESET_ACTION, -1, 0, entry), 0);
  assert.equal(M.resolveHydraHelp(ed.state, M.HIT_SETTINGS_TOGGLE, -1, 0, entry), 0);

  // 4. Semantic precedence matrix: WARP ON + ECHO RELAY OFF never tells user to "Enable Warp"
  ed.syncHostParameter(M.HYDRA_PARAM_WARP_ACTIVE, 1);
  ed.syncHostParameter(M.HYDRA_PARAM_DELAY_ACTIVE, 0);
  ed.syncHostParameter(M.HYDRA_PARAM_FREEZE, 0);
  for (const pid of [
    M.HYDRA_PARAM_WARP_ACTIVE,
    M.HYDRA_PARAM_WARP_SPEED,
    M.HYDRA_PARAM_WARP_GRAIN_MS,
    M.HYDRA_PARAM_WARP_STEREO,
    M.HYDRA_PARAM_WARP_FEEDBACK,
  ]) {
    assert.equal(M.resolveHydraHelp(ed.state, M.HIT_KNOB, pid, 0, entry), 1);
    assert.ok(
      entry.body.includes('Echo Relay'),
      `WARP ON + ECHO RELAY OFF on param ${pid} must mention Echo Relay: ${entry.body}`
    );
    assert.ok(
      !entry.body.includes('Enable Warp'),
      `WARP ON + ECHO RELAY OFF on param ${pid} must NOT say Enable Warp: ${entry.body}`
    );
  }
  // Warp Mode enum also mentions Echo Relay when WARP ON + ECHO RELAY OFF
  assert.equal(M.resolveHydraHelp(ed.state, M.HIT_ENUM_OPTION, M.HYDRA_PARAM_WARP_MODE, 0, entry), 1);
  assert.ok(entry.body.includes('Echo Relay') && !entry.body.includes('Enable Warp'));

  // Freeze ON + Echo Relay OFF
  ed.syncHostParameter(M.HYDRA_PARAM_WARP_ACTIVE, 0);
  ed.syncHostParameter(M.HYDRA_PARAM_FREEZE, 1);
  assert.equal(M.resolveHydraHelp(ed.state, M.HIT_TOGGLE, M.HYDRA_PARAM_FREEZE, 0, entry), 1);
  assert.ok(entry.body.includes('Echo Relay'), `FREEZE ON + ECHO RELAY OFF must mention Echo Relay: ${entry.body}`);

  // Reverse ON + Echo Relay OFF (Warp OFF)
  ed.syncHostParameter(M.HYDRA_PARAM_FREEZE, 0);
  ed.syncHostParameter(M.HYDRA_PARAM_REVERSE, 1);
  assert.equal(M.resolveHydraHelp(ed.state, M.HIT_TOGGLE, M.HYDRA_PARAM_REVERSE, 0, entry), 1);
  assert.ok(entry.body.includes('Echo Relay') && entry.body.includes('Reverse is enabled'));

  // Reverse ON + Warp ON -> Warp override takes precedence
  ed.syncHostParameter(M.HYDRA_PARAM_WARP_ACTIVE, 1);
  assert.equal(M.resolveHydraHelp(ed.state, M.HIT_TOGGLE, M.HYDRA_PARAM_REVERSE, 0, entry), 1);
  assert.ok(entry.body.includes('Warp'));

  // Feedback with Warp ON + Freeze ON -> explains both Freeze pause and WRP FB
  ed.syncHostParameter(M.HYDRA_PARAM_FREEZE, 1);
  ed.syncHostParameter(M.HYDRA_PARAM_DELAY_ACTIVE, 1);
  assert.equal(M.resolveHydraHelp(ed.state, M.HIT_KNOB, M.HYDRA_PARAM_FEEDBACK, 0, entry), 1);
  assert.ok(entry.body.includes('Freeze') && entry.body.includes('WRP FB'));

  // Reset to defaults for geometric placement checks
  ed.state.loadDefaults();
  ed.renderFrame();

  // 5. Geometric non-overlap check: Primary & Secondary knob tooltips stay cleanly ABOVE adjacent knob labels!
  const checkKnobClearOfRowLabels = (paramId, labelBandTopY, name) => {
    const pt = findAllHits(M.HIT_KNOB, paramId)[0];
    assert.ok(pt, `Knob hit missing for ${name}`);
    ed.onPointerMove(pt.x, pt.y, M.POINTER_MOD_NONE, 40000);
    ed.tick(40600);
    assert.equal(ed.state.tooltip.visible, 1, `Tooltip visible for ${name}`);
    ed.renderFrame();
    const bx = ed.state.tooltip.lastBoxX;
    const by = ed.state.tooltip.lastBoxY;
    const bw = ed.state.tooltip.lastBoxW;
    const bh = ed.state.tooltip.lastBoxH;
    assert.ok(bx >= 8 && by >= 8 && bx + bw <= 1192 && by + bh <= 752, `${name} clamped inside editor`);
    assert.ok(
      by + bh <= labelBandTopY,
      `${name} tooltip bottom (${by + bh}) must clear knob label band top (${labelBandTopY})`
    );
    ed.onPointerLeave();
  };

  // Primary row labels sit at y ~ 419..434 (LOCK badge top = 419, label text top ~ 420)
  checkKnobClearOfRowLabels(M.HYDRA_PARAM_DRY_WET, 416, 'TAPE MIX');
  checkKnobClearOfRowLabels(M.HYDRA_PARAM_FEEDBACK, 416, 'FEEDBACK');
  checkKnobClearOfRowLabels(M.HYDRA_PARAM_DELAY_MS, 416, 'TIME');
  // Secondary row labels sit at y ~ 613..623
  checkKnobClearOfRowLabels(M.HYDRA_PARAM_DELAY_WET, 610, 'ECHO LVL');
});

test('M3.3.3: Web preference persistence preserves legacy contextualHelp on partial failure, handles corrupt sidecar consistently, and retains failure warning until all failed fields save', () => {
  // 1. Legacy contextualHelp=false must survive if separate-key setItem throws during full savePreferences()
  {
    const mem = new Map();
    mem.set(
      'hydra.preferences.v1',
      JSON.stringify({ uiScalePercent: 100, mixLock: false, tempoLock: false, animationPaused: false, contextualHelp: false })
    );
    let failHelpKey = true;
    const flakyStorage = {
      getItem: (k) => (mem.has(k) ? mem.get(k) : null),
      setItem: (k, v) => {
        if (failHelpKey && k === 'hydra.contextualHelp.pref') throw new Error('QuotaExceededError');
        mem.set(k, String(v));
      },
      removeItem: (k) => mem.delete(k),
      clear: () => mem.clear(),
      key: (i) => Array.from(mem.keys())[i] ?? null,
      get length() {
        return mem.size;
      },
    };
    const store = new M.WebPresetStore(flakyStorage);
    assert.equal(store.loadPreferences().contextualHelp, false);
    const saved = store.savePreferences({
      uiScalePercent: 125,
      mixLock: true,
      tempoLock: false,
      animationPaused: false,
      contextualHelp: false,
    });
    assert.equal(saved, false, 'savePreferences fails when independent contextualHelp key write throws');
    const afterFail = store.loadPreferences();
    assert.equal(afterFail.contextualHelp, false, 'Legacy contextualHelp=false must remain preserved after failed write');
    assert.equal(afterFail.uiScalePercent, 100, 'Main record must remain unchanged when sidecar write fails');

    // Recover once key is writable again
    failHelpKey = false;
    assert.equal(
      store.savePreferences({
        uiScalePercent: 125,
        mixLock: true,
        tempoLock: false,
        animationPaused: false,
        contextualHelp: false,
      }),
      true
    );
    assert.equal(store.loadPreferences().uiScalePercent, 125);
    assert.equal(store.loadPreferences().contextualHelp, false);
  }

  // Exercise failure of the second write with an existing or missing help key.
  for (const previous of [null, '0']) {
    const helpKey = 'hydra.contextualHelp.pref';
    const mainKey = 'hydra.preferences.v1';
    const mem = new Map([[mainKey, '{"uiScalePercent":125}']]);
    if (previous !== null) mem.set(helpKey, previous);
    let blockRead = false;
    const store = new M.WebPresetStore({
      getItem(k) {
        if (blockRead && k === helpKey) throw new Error('Cannot snapshot');
        return mem.get(k) ?? null;
      },
      setItem(k, value) {
        if (k === mainKey) throw new Error('Second write blocked');
        mem.set(k, value);
      },
      removeItem: k => mem.delete(k),
    });
    const patch = { uiScalePercent: 150, contextualHelp: true };
    assert.equal(store.updatePreferences(patch), false);
    assert.equal(mem.get(helpKey) ?? null, previous);
    blockRead = true;
    assert.equal(store.updatePreferences(patch), false);
    assert.equal(mem.get(helpKey) ?? null, previous);
    assert.equal(mem.get(mainKey), '{"uiScalePercent":125}');
  }

  // 2. Corrupt separate key + legacy contextualHelp=false: scale-only update must NOT flip contextualHelp from true to false
  {
    const mem = new Map();
    mem.set(
      'hydra.preferences.v1',
      JSON.stringify({ uiScalePercent: 100, mixLock: false, tempoLock: false, animationPaused: false, contextualHelp: false })
    );
    mem.set('hydra.contextualHelp.pref', '{corrupt');
    const storage = {
      getItem: (k) => (mem.has(k) ? mem.get(k) : null),
      setItem: (k, v) => mem.set(k, String(v)),
      removeItem: (k) => mem.delete(k),
      clear: () => mem.clear(),
      key: (i) => Array.from(mem.keys())[i] ?? null,
      get length() {
        return mem.size;
      },
    };
    const store = new M.WebPresetStore(storage);
    assert.equal(store.loadPreferences().contextualHelp, true, 'Corrupt override resolves safely to true');
    assert.equal(store.updatePreferences({ uiScalePercent: 125 }), true);
    assert.equal(store.loadPreferences().uiScalePercent, 125);
    assert.equal(
      store.loadPreferences().contextualHelp,
      true,
      'Scale-only update must keep corrupt-override contextualHelp resolution consistent (true)'
    );
  }

  // 3. HydraWebBridge retains failure warning & retries failed fields when another field is updated
  {
    const mem = new Map();
    let failHelpKey = true;
    const flakyStorage = {
      getItem: (k) => (mem.has(k) ? mem.get(k) : null),
      setItem: (k, v) => {
        if (failHelpKey && k === 'hydra.contextualHelp.pref') throw new Error('ReadOnly');
        mem.set(k, String(v));
      },
      removeItem: (k) => mem.delete(k),
      clear: () => mem.clear(),
      key: (i) => Array.from(mem.keys())[i] ?? null,
      get length() {
        return mem.size;
      },
    };
    const makeRuntime = () => {
      const controlState = {};
      for (const d of M.HYDRA_PARAM_CATALOG) controlState[d.key] = d.defaultValue;
      return {
        getSnapshot: () => ({
          audioStarted: true,
          connected: true,
          bypassed: false,
          playing: false,
          repeatEnabled: false,
          micActive: false,
          recording: false,
          lowPowerMode: false,
          loadedFileName: '',
          statusMessage: '',
          statusState: '',
          actionFeedback: '',
          latencyReport: '',
          tempoSource: 0,
          midiInputs: [],
          selectedMidiInputId: '',
          controlState,
        }),
        startAudio: async () => {},
        toggleConnect: async () => true,
        setBypass: () => {},
        resetDsp: async () => {},
        loadAudioFile: async () => {},
        playAudio: async () => {},
        stopAudio: () => {},
        toggleRepeat: () => false,
        toggleMicInput: async () => false,
        toggleLiveRecording: async () => ({ active: false }),
        runOfflineRender: async () => ({}),
        runStressTest: async () => {},
        setParamByKey: () => {},
        applyControlState: () => {},
        exportPresetJson: () => {},
        importPresetFile: async () => {},
        triggerTapTempo: () => {},
        resetTapTempo: () => {},
        setTempoSource: () => {},
        transportCommand: () => {},
        selectMidiInput: () => {},
        resetMidiClock: () => {},
        subscribe: () => () => {},
      };
    };

    const store = new M.WebPresetStore(flakyStorage);
    const ed = new M.HydraEditor();
    const bridge = new M.HydraWebBridge(ed, makeRuntime(), { presetStore: store });

    // Toggle contextual help OFF -> fails to persist help key
    ed.toggleContextualHelp();
    bridge.flushEditorEvents();
    assert.equal(ed.state.contextualHelp, 0);
    assert.equal(ed.state.prefSaveFailed, 1, 'Failed contextualHelp save sets prefSaveFailed');

    // Now change UI Scale while help key is STILL blocked -> must retry help too and KEEP warning!
    ed.setUiScalePercent(125);
    bridge.flushEditorEvents();
    assert.equal(ed.state.prefSaveFailed, 1, 'Warning must remain set while earlier failed field is still unsaved');
    assert.equal(store.loadPreferences().uiScalePercent, 100, 'Atomic rollback prevents partial scale commit while help fails');

    // Unblock help key and retry selecting the same UI Scale (125) -> both scale and help persist and warning clears!
    failHelpKey = false;
    ed.setUiScalePercent(125);
    bridge.flushEditorEvents();
    assert.equal(ed.state.prefSaveFailed, 0, 'Warning clears once all failed fields persist');
    const persisted = store.loadPreferences();
    assert.equal(persisted.uiScalePercent, 125, 'Retried UI Scale persisted');
    assert.equal(persisted.contextualHelp, false, 'Previously failed contextualHelp persisted on retry');
    bridge.dispose();
  }
});




