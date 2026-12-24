#!/usr/bin/env node
/**
 * HYDRA — Reproducible Playwright Browser Integration Suite (M1.1.1)
 *
 * Compatible with the repo's pinned Playwright installation
 * (`tools/phase6-listening-lab/node_modules/playwright` or top-level `playwright`)
 * and headless Chrome/Chromium in CI.
 *
 * Derives interaction coordinates directly from `ui/hydra/editor/HydraLayout.ts`
 * so hit-region geometry cannot silently drift from production layout constants.
 *
 * Usage:
 *   node host/web/tests/warehouseBrowser.mjs \
 *     --web-dir build-web/web \
 *     --require-wasm \
 *     --output-dir artifacts/warehouse-browser
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '../../..');

// ---------------------------------------------------------------------------
// Load authoritative logical layout constants directly from HydraLayout.ts
// ---------------------------------------------------------------------------
function loadHydraLayoutConstants() {
  const layoutPath = path.join(ROOT, 'ui/hydra/editor/HydraLayout.ts');
  const src = fs.readFileSync(layoutPath, 'utf8');
  const constants = {};
  const re = /^\s*export\s+const\s+([A-Z0-9_]+)\s*=\s*(-?\d+(?:\.\d+)?)\s*;/gm;
  let match;
  while ((match = re.exec(src)) !== null) {
    constants[match[1]] = Number(match[2]);
  }
  const requiredKeys = [
    'HYDRA_LOGICAL_WIDTH',
    'HYDRA_LOGICAL_HEIGHT',
    'PRESET_BAR_X',
    'PRESET_BAR_Y',
    'PRESET_BAR_W',
    'PRESET_BAR_H',
    'PRESET_STEP_W',
    'DELAY_ENGAGE_X',
    'DELAY_ENGAGE_Y',
    'DELAY_ENGAGE_W',
    'DELAY_ENGAGE_H',
    'BYPASS_BTN_X',
    'BYPASS_BTN_Y',
    'BYPASS_BTN_W',
    'BYPASS_BTN_H',
    'TRANSPORT_X',
    'TRANSPORT_Y',
    'TRANSPORT_W',
    'TRANSPORT_H',
    'HEAD_CONSOLE_X',
    'HEAD_CONSOLE_Y',
    'HEAD_CONSOLE_W',
    'HEAD_CONSOLE_H',
    'PERF_PANEL_X',
    'PERF_PANEL_Y',
    'PERF_PANEL_W',
    'PERF_PANEL_H',
    'CHAR_PANEL_X',
    'CHAR_PANEL_Y',
    'CHAR_PANEL_W',
    'CHAR_PANEL_H',
    'PLAYHEAD_Y',
    'PLAYHEAD_1_X',
    'PLAYHEAD_2_X',
    'PLAYHEAD_3_X',
    'PLAYHEAD_HIT_W',
    'PLAYHEAD_HIT_H',
  ];
  for (const key of requiredKeys) {
    assert.ok(
      Number.isFinite(constants[key]),
      `Missing authoritative layout constant ${key} in ui/hydra/editor/HydraLayout.ts`
    );
  }
  return constants;
}

const L = loadHydraLayoutConstants();

// Derived logical hit-target centers matching HydraEditor + component layout math
const COORDS = (() => {
  // Performance panel (HydraPerformancePanel.ts)
  const perfPad = 20;
  const perfInnerX = L.PERF_PANEL_X + perfPad;
  const perfInnerW = L.PERF_PANEL_W - perfPad * 2;
  const perfColStep = perfInnerW / 5;
  const perfRow1Y = L.PERF_PANEL_Y + 114;
  const perfRow2Y = L.PERF_PANEL_Y + 292;

  // Head console (HydraHeadSelector.ts)
  const headPad = 16;
  const headInnerX = L.HEAD_CONSOLE_X + headPad;
  const headInnerW = L.HEAD_CONSOLE_W - headPad * 2;
  const headRowY = L.HEAD_CONSOLE_Y + 40;
  const headRowH = 38;
  const headGap = 8;
  const headBtnW = (headInnerW - headGap * 2) / 3;
  const syncY = headRowY + headRowH + 8;
  const syncH = 30;
  const tempoRowY = L.HEAD_CONSOLE_Y + 158;
  const tempoRowH = 44;
  const perfSwitchY = tempoRowY + tempoRowH + 10;
  const perfSwitchH = 38;
  const perfSwitchHalfW = (headInnerW - 10) * 0.5;

  // Tape transport (HydraTapeTransport.ts)
  const animBtnW = 74;
  const animBtnH = 19;
  const animBtnX = L.TRANSPORT_X + L.TRANSPORT_W - animBtnW - 22;
  const animBtnY = L.TRANSPORT_Y + 9;
  const playheadHitCenterY = L.PLAYHEAD_Y - 22 + L.PLAYHEAD_HIT_H * 0.5;

  // Character panel (HydraCharacterPanel.ts)
  const charPad = 18;
  const charInnerX = L.CHAR_PANEL_X + charPad;
  const charInnerW = L.CHAR_PANEL_W - charPad * 2;
  const tabY = L.CHAR_PANEL_Y + 40;
  const tabH = 32;
  const tabW = charInnerW / 5;
  const bodyY = tabY + tabH + 14;
  const charHalfW = (charInnerW - 10) * 0.5;

  return {
    presetPrev: {
      x: L.PRESET_BAR_X + L.PRESET_STEP_W * 0.5,
      y: L.PRESET_BAR_Y + L.PRESET_BAR_H * 0.5,
    },
    presetNext: {
      x: L.PRESET_BAR_X + L.PRESET_BAR_W - L.PRESET_STEP_W * 0.5,
      y: L.PRESET_BAR_Y + L.PRESET_BAR_H * 0.5,
    },
    delayEngage: {
      x: L.DELAY_ENGAGE_X + L.DELAY_ENGAGE_W * 0.5,
      y: L.DELAY_ENGAGE_Y + L.DELAY_ENGAGE_H * 0.5,
    },
    bypassBtn: {
      x: L.BYPASS_BTN_X + L.BYPASS_BTN_W * 0.5,
      y: L.BYPASS_BTN_Y + L.BYPASS_BTN_H * 0.5,
    },
    animToggle: {
      x: animBtnX + animBtnW * 0.5,
      y: animBtnY + animBtnH * 0.5,
    },
    headButtons: [0, 1, 2].map((i) => ({
      x: headInnerX + i * (headBtnW + headGap) + headBtnW * 0.5,
      y: headRowY + headRowH * 0.5,
    })),
    transportHeads: [L.PLAYHEAD_1_X, L.PLAYHEAD_2_X, L.PLAYHEAD_3_X].map((cx) => ({
      x: cx,
      y: playheadHitCenterY,
    })),
    musicalGridToggle: {
      x: headInnerX + headInnerW * 0.5,
      y: syncY + syncH * 0.5,
    },
    pingPongToggle: {
      x: headInnerX + perfSwitchHalfW * 0.5,
      y: perfSwitchY + perfSwitchH * 0.5,
    },
    freezeToggle: {
      x: headInnerX + perfSwitchHalfW + 10 + perfSwitchHalfW * 0.5,
      y: perfSwitchY + perfSwitchH * 0.5,
    },
    knobs: {
      time: { x: perfInnerX + perfColStep * 0.5, y: perfRow1Y },
      feedback: { x: perfInnerX + perfColStep * 1.5, y: perfRow1Y },
      mix: { x: perfInnerX + perfColStep * 2.5, y: perfRow1Y },
      tone: { x: perfInnerX + perfColStep * 3.5, y: perfRow1Y },
      drive: { x: perfInnerX + perfColStep * 4.5, y: perfRow1Y },
      delayWet: { x: perfInnerX + perfColStep * 0.5, y: perfRow2Y },
      tapeSpeed: { x: perfInnerX + perfColStep * 1.5, y: perfRow2Y },
      tapeAge: { x: perfInnerX + perfColStep * 2.5, y: perfRow2Y },
      noise: { x: perfInnerX + perfColStep * 3.5, y: perfRow2Y },
      bpm: { x: perfInnerX + perfColStep * 4.5, y: perfRow2Y },
    },
    tabs: [0, 1, 2, 3, 4].map((t) => ({
      x: charInnerX + (t + 0.5) * tabW,
      y: tabY + tabH * 0.5,
    })),
    tabControls: {
      echoGuitarFocus: {
        x: charInnerX + charHalfW + 10 + charHalfW * 0.5,
        y: bodyY + 26 + 19,
      },
      tapeWowDepth: {
        x: charInnerX + charInnerW * 0.125,
        y: bodyY + 66,
      },
      reverseEngage: {
        x: charInnerX + charHalfW * 0.5,
        y: bodyY + 8 + 19,
      },
      reverseModeFree: {
        x: charInnerX + (charInnerW / 3) * 1.5,
        y: bodyY + 74 + 15,
      },
      warpEngage: {
        x: charInnerX + charInnerW * 0.5,
        y: bodyY + 8 + 18,
      },
      warpModeOption2: {
        x: charInnerX + charInnerW * 0.25 * 2.5,
        y: bodyY + 68 + 15,
      },
      springEngage: {
        x: charInnerX + charInnerW * 0.5,
        y: bodyY + 8 + 19,
      },
      springDecayKnob: {
        x: charInnerX + (charInnerW / 3) * 0.5,
        y: bodyY + 148,
      },
    },
  };
})();

const REQUIRED_WEB_ARTIFACTS = [
  'index.html',
  'main.js',
  'hydra-processor.js',
  'transportState.js',
  'transportController.js',
  'presetSerialization.js',
  'runtimeDiagnostics.js',
  'resetController.js',
  'webMidiTime.js',
  'warehouse/hydra-warehouse.bundle.js',
  'warehouse/warehouse.css',
  'assets/warehouse-logo.jpg',
];

const REQUIRED_WASM_ARTIFACTS = ['hydra_dsp.js', 'hydra_dsp.wasm'];

function parseArgs(argv) {
  const opts = {
    webDir: process.env.HYDRA_WEB_BUILD
      ? path.resolve(process.env.HYDRA_WEB_BUILD)
      : path.join(ROOT, 'host/web'),
    outputDir: null,
    screenshotsDir: null,
    requireWasm:
      process.env.HYDRA_REQUIRE_WASM === '1' ||
      process.env.HYDRA_REQUIRE_WASM === 'true',
  };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--web-dir' && argv[i + 1]) {
      opts.webDir = path.resolve(argv[++i]);
    } else if (argv[i] === '--output-dir' && argv[i + 1]) {
      opts.outputDir = path.resolve(argv[++i]);
    } else if (argv[i] === '--screenshots-dir' && argv[i + 1]) {
      opts.screenshotsDir = path.resolve(argv[++i]);
    } else if (argv[i] === '--require-wasm') {
      opts.requireWasm = true;
    }
  }
  if (!opts.outputDir) {
    opts.outputDir = path.join(ROOT, 'artifacts/warehouse-browser');
  }
  if (!opts.screenshotsDir) {
    opts.screenshotsDir = path.join(opts.outputDir, 'screenshots');
  }
  return opts;
}

function loadPlaywright() {
  const req = createRequire(import.meta.url);
  const candidates = [
    'playwright',
    path.join(ROOT, 'tools/phase6-listening-lab/node_modules/playwright'),
  ];
  for (const mod of candidates) {
    try {
      return req(mod);
    } catch {
      // try next
    }
  }
  return null;
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.wasm': 'application/wasm',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};

const GH_PAGES_BASE = '/hydra-tape-engine';

function startStaticServer(rootDir) {
  const resolvedRoot = path.resolve(rootDir);
  const server = http.createServer((req, res) => {
    const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
    let rel = decodeURIComponent(reqUrl.pathname);

    // Support both root (`/`) and GitHub Pages repository subpath (`/hydra-tape-engine/`)
    if (rel === GH_PAGES_BASE || rel.startsWith(`${GH_PAGES_BASE}/`)) {
      rel = rel.slice(GH_PAGES_BASE.length) || '/';
    }
    if (rel === '/') rel = '/index.html';

    const full = path.resolve(resolvedRoot, '.' + rel);
    if (!full.startsWith(resolvedRoot)) {
      res.writeHead(403).end('Forbidden');
      return;
    }
    if (!fs.existsSync(full) || fs.statSync(full).isDirectory()) {
      if (rel === '/favicon.ico') {
        res.writeHead(204).end();
        return;
      }
      res.writeHead(404).end('Not Found');
      return;
    }
    const ext = path.extname(full).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    fs.createReadStream(full).pipe(res);
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, url: `http://127.0.0.1:${addr.port}` });
    });
  });
}

// Test-only browser init script (isolated strictly to Playwright context, never in production)
function installAudioInstrumentationScript() {
  if (window.__HYDRA_TEST_AUDIO_HOOKED__) return;
  window.__HYDRA_TEST_AUDIO_HOOKED__ = true;

  const diag = {
    audioContextCount: 0,
    workletNodeCount: 0,
    contexts: [],
    workletNodes: [],
    unhandledRejections: [],
    windowErrors: [],
    lastTelemetry: null,
    stateAcks: [],
  };

  window.addEventListener('unhandledrejection', (ev) => {
    diag.unhandledRejections.push(String(ev.reason?.message || ev.reason));
  });
  window.addEventListener('error', (ev) => {
    diag.windowErrors.push(String(ev.message || ev.error));
  });

  const OrigAudioContext = window.AudioContext;
  if (OrigAudioContext) {
    window.AudioContext = class TrackedAudioContext extends OrigAudioContext {
      constructor(...args) {
        super(...args);
        diag.audioContextCount += 1;
        diag.contexts.push(this);
      }
    };
  }

  const OrigAudioWorkletNode = window.AudioWorkletNode;
  if (OrigAudioWorkletNode) {
    window.AudioWorkletNode = class TrackedAudioWorkletNode extends OrigAudioWorkletNode {
      constructor(...args) {
        super(...args);
        diag.workletNodeCount += 1;
        diag.workletNodes.push(this);
        this.port.addEventListener('message', (ev) => {
          if (ev.data?.type === 'transportTelemetry') {
            diag.lastTelemetry = ev.data;
          } else if (ev.data?.type === 'stateAck') {
            diag.stateAcks.push({ key: ev.data.key, value: ev.data.value });
          }
        });
      }
    };
  }

  let nextReqId = 1;
  window.__HYDRA_TEST_AUDIO_DIAG__ = {
    getCounts: () => ({
      audioContextCount: diag.audioContextCount,
      workletNodeCount: diag.workletNodeCount,
      contextState: diag.contexts[0]?.state ?? 'none',
      unhandledRejections: [...diag.unhandledRejections],
      windowErrors: [...diag.windowErrors],
      stateAckCount: diag.stateAcks.length,
      hasTelemetry: Boolean(diag.lastTelemetry),
      lastTelemetry: diag.lastTelemetry,
    }),
    suspendPrimaryContext: async () => {
      const ctx = diag.contexts[0];
      if (!ctx) throw new Error('No AudioContext recorded');
      await ctx.suspend();
      return ctx.state;
    },
    queryWorkletDiagnostics: async (timeoutMs = 3000) => {
      const node = diag.workletNodes[0];
      if (!node) throw new Error('No AudioWorkletNode recorded');
      const requestId = nextReqId++;
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          node.port.removeEventListener('message', onMsg);
          reject(new Error('Timeout querying AudioWorklet diagnostics'));
        }, timeoutMs);
        const onMsg = (ev) => {
          if (ev.data?.type === 'diagnostics' && ev.data.requestId === requestId) {
            clearTimeout(timer);
            node.port.removeEventListener('message', onMsg);
            resolve(ev.data);
          }
        };
        node.port.addEventListener('message', onMsg);
        node.port.start();
        node.port.postMessage({ type: 'queryDiagnostics', requestId });
      });
    },
  };
}

function attachPageErrorCollectors(page, allowMissingWasm) {
  const errors = [];
  const networkResponses = [];

  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const txt = msg.text();
      if (allowMissingWasm && txt.includes('hydra_dsp.wasm')) return;
      errors.push(`console.error: ${txt}`);
    }
  });
  page.on('response', (res) => {
    const u = res.url();
    if (u.startsWith('http://127.0.0.1')) {
      networkResponses.push({
        url: u,
        status: res.status(),
        contentType: res.headers()['content-type'] || '',
      });
    }
  });

  return { errors, networkResponses };
}

async function logicalToClient(page, pt) {
  return page.evaluate(
    ({ lx, ly, lw, lh }) => {
      const c = document.querySelector('canvas.wh-faceplate-canvas');
      if (!c) throw new Error('Warehouse faceplate canvas not found');
      const r = c.getBoundingClientRect();
      return {
        x: r.left + (lx / lw) * r.width,
        y: r.top + (ly / lh) * r.height,
      };
    },
    { lx: pt.x, ly: pt.y, lw: L.HYDRA_LOGICAL_WIDTH, lh: L.HYDRA_LOGICAL_HEIGHT }
  );
}

async function clickLogical(page, pt) {
  const client = await logicalToClient(page, pt);
  await page.mouse.click(client.x, client.y);
  return client;
}

async function dragKnobVertical(page, pt, dyClient, { shift = false, steps = 8 } = {}) {
  const start = await logicalToClient(page, pt);
  if (shift) await page.keyboard.down('Shift');
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x, start.y + dyClient, { steps });
  await page.mouse.up();
  if (shift) await page.keyboard.up('Shift');
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  fs.mkdirSync(opts.outputDir, { recursive: true });
  fs.mkdirSync(opts.screenshotsDir, { recursive: true });

  const pw = loadPlaywright();
  if (!pw) {
    console.error('[warehouse-browser] BLOCKED: Playwright package not installed in this environment.');
    process.exit(2);
  }

  // Verify webDir contents & bundle freshness
  const missingWeb = REQUIRED_WEB_ARTIFACTS.filter(
    (rel) => !fs.existsSync(path.join(opts.webDir, rel))
  );
  assert.deepEqual(
    missingWeb,
    [],
    `Missing required web runtime artifacts in ${opts.webDir}: ${missingWeb.join(', ')}`
  );

  const missingWasm = REQUIRED_WASM_ARTIFACTS.filter(
    (rel) => !fs.existsSync(path.join(opts.webDir, rel))
  );
  const hasWasm = missingWasm.length === 0;

  if (opts.requireWasm && !hasWasm) {
    throw new Error(
      `--require-wasm was specified, but WASM artifacts are missing in ${opts.webDir}: ${missingWasm.join(', ')}`
    );
  }

  // Verify webDir bundle matches current committed host/web bundle
  const srcBundle = fs.readFileSync(path.join(ROOT, 'host/web/warehouse/hydra-warehouse.bundle.js'));
  const servedBundle = fs.readFileSync(path.join(opts.webDir, 'warehouse/hydra-warehouse.bundle.js'));
  assert.equal(
    Buffer.compare(srcBundle, servedBundle),
    0,
    `Served bundle in ${opts.webDir}/warehouse/hydra-warehouse.bundle.js is stale compared to host/web/warehouse/hydra-warehouse.bundle.js`
  );

  const executablePath =
    process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ||
    ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find((p) =>
      fs.existsSync(p)
    );

  const launchOpts = {
    headless: true,
    args: ['--autoplay-policy=no-user-gesture-required', '--no-sandbox'],
  };
  if (process.env.HYDRA_BROWSER_CHANNEL) {
    launchOpts.channel = process.env.HYDRA_BROWSER_CHANNEL;
  } else if (executablePath) {
    launchOpts.executablePath = executablePath;
  }

  const { server, url } = await startStaticServer(opts.webDir);
  const testResults = [];
  const diagnostics = {
    timestamp: new Date().toISOString(),
    webDir: path.relative(ROOT, opts.webDir),
    requireWasm: opts.requireWasm,
    hasWasm,
    browserVersion: null,
    layoutConstantsVerified: {
      presetPrev: COORDS.presetPrev,
      presetNext: COORDS.presetNext,
      delayEngage: COORDS.delayEngage,
      bypassBtn: COORDS.bypassBtn,
      timeKnob: COORDS.knobs.time,
      animToggle: COORDS.animToggle,
    },
    wasmHttpCheck: null,
    ghPagesSubpathCheck: null,
    scalingChecks: [],
    audioLifecycle: null,
    screenshots: [],
    tests: testResults,
  };

  async function runCheck(name, fn) {
    const t0 = Date.now();
    try {
      const detail = await fn();
      const durationMs = Date.now() - t0;
      testResults.push({ name, status: 'PASS', durationMs, detail: detail ?? null });
      console.log(`[warehouse-browser] PASS: ${name} (${durationMs}ms)`);
    } catch (err) {
      const durationMs = Date.now() - t0;
      testResults.push({
        name,
        status: 'FAIL',
        durationMs,
        error: err instanceof Error ? err.stack || err.message : String(err),
      });
      console.error(`[warehouse-browser] FAIL: ${name} (${durationMs}ms):`, err);
      throw err;
    }
  }

  let browser;
  const tempFilesToClean = [];

  try {
    browser = await pw.chromium.launch(launchOpts);
    diagnostics.browserVersion = browser.version();

    // =========================================================================
    // Context 1: Legacy route, Warehouse mount, full UI interactions & presets
    // =========================================================================
    const context = await browser.newContext({
      viewport: { width: 1280, height: 860 },
      deviceScaleFactor: 2,
      acceptDownloads: true,
    });
    const page = await context.newPage();
    const { errors } = attachPageErrorCollectors(page, !hasWasm && !opts.requireWasm);

    await runCheck('01_legacy_default_route_preserved', async () => {
      await page.goto(`${url}/`, { waitUntil: 'networkidle' });
      const legacyState = await page.evaluate(() => ({
        hasWarehouseClass: document.body.classList.contains('hydra-warehouse-mode'),
        hostHidden: document.getElementById('warehouseHostRoot')?.hidden === true,
        hasLegacyStart: Boolean(document.getElementById('startBtn')),
        hasWarehouseLink: Boolean(document.querySelector('a[href="?view=warehouse"]')),
      }));
      assert.equal(legacyState.hasWarehouseClass, false);
      assert.equal(legacyState.hostHidden, true);
      assert.equal(legacyState.hasLegacyStart, true);
      assert.equal(legacyState.hasWarehouseLink, true);
      return legacyState;
    });

    await runCheck('02_warehouse_mount_and_hit_coordinates_audit', async () => {
      await page.goto(`${url}/?view=warehouse`, { waitUntil: 'networkidle' });
      await page.waitForSelector('canvas.wh-faceplate-canvas', { timeout: 5000 });

      const mountCheck = await page.evaluate((coords) => {
        const c = document.querySelector('canvas.wh-faceplate-canvas');
        const inst = window.__HYDRA_WAREHOUSE_INSTANCE__;
        const ed = inst.editor;
        const ctx = c.getContext('2d');
        const px = ctx.getImageData(Math.floor(c.width / 2), Math.floor(c.height / 2), 1, 1).data;

        const probe = (pt) => {
          const out = { found: 0, kind: 0, targetId: 0, aux: 0 };
          ed.hits.hitTest(pt.x, pt.y, out);
          return out;
        };

        return {
          width: c.width,
          height: c.height,
          cmdCount: ed.commands.count,
          overflowCount: ed.commands.overflowCount,
          textOverflowCount: ed.commands.textOverflowCount,
          polyOverflowCount: ed.commands.polyOverflowCount,
          centerRgb: [px[0], px[1], px[2]],
          probes: {
            oldBuggyPresetNext: probe({ x: 892, y: 41 }),
            presetPrev: probe(coords.presetPrev),
            presetNext: probe(coords.presetNext),
            delayEngage: probe(coords.delayEngage),
            bypassBtn: probe(coords.bypassBtn),
            animToggle: probe(coords.animToggle),
            timeKnob: probe(coords.knobs.time),
            headBtn1: probe(coords.headButtons[0]),
            headBtn2: probe(coords.headButtons[1]),
            headBtn3: probe(coords.headButtons[2]),
            transportHead1: probe(coords.transportHeads[0]),
            transportHead2: probe(coords.transportHeads[1]),
            transportHead3: probe(coords.transportHeads[2]),
            musicalGrid: probe(coords.musicalGridToggle),
            pingPong: probe(coords.pingPongToggle),
            freeze: probe(coords.freezeToggle),
            tabs: coords.tabs.map((pt) => probe(pt)),
          },
        };
      }, COORDS);

      assert.ok(mountCheck.width > 0 && mountCheck.height > 0);
      assert.ok(mountCheck.cmdCount > 200);
      assert.equal(mountCheck.overflowCount, 0);
      assert.equal(mountCheck.textOverflowCount, 0);
      assert.equal(mountCheck.polyOverflowCount, 0);
      // Confirm old buggy (892, 41) really does not hit preset next, while authoritative (932, 45) hits HIT_PRESET_NEXT (6)
      assert.equal(mountCheck.probes.oldBuggyPresetNext.found, 0);
      assert.equal(mountCheck.probes.presetPrev.kind, L.HIT_PRESET_PREV);
      assert.equal(mountCheck.probes.presetNext.kind, L.HIT_PRESET_NEXT);
      assert.equal(mountCheck.probes.delayEngage.kind, L.HIT_TOGGLE);
      assert.equal(mountCheck.probes.delayEngage.targetId, 11);
      assert.equal(mountCheck.probes.bypassBtn.kind, L.HIT_BYPASS_TOGGLE);
      assert.equal(mountCheck.probes.animToggle.kind, L.HIT_ANIM_TOGGLE);
      assert.equal(mountCheck.probes.timeKnob.kind, L.HIT_KNOB);
      assert.equal(mountCheck.probes.timeKnob.targetId, 12);
      assert.equal(mountCheck.probes.headBtn1.kind, L.HIT_HEAD_BIT);
      assert.equal(mountCheck.probes.headBtn1.aux, 1);
      assert.equal(mountCheck.probes.headBtn2.aux, 2);
      assert.equal(mountCheck.probes.headBtn3.aux, 4);
      assert.equal(mountCheck.probes.transportHead1.aux, 1);
      assert.equal(mountCheck.probes.transportHead2.aux, 2);
      assert.equal(mountCheck.probes.transportHead3.aux, 4);
      assert.equal(mountCheck.probes.musicalGrid.targetId, 18);
      assert.equal(mountCheck.probes.pingPong.targetId, 21);
      assert.equal(mountCheck.probes.freeze.targetId, 22);
      for (let t = 0; t < 5; t++) {
        assert.equal(mountCheck.probes.tabs[t].kind, L.HIT_TAB_SELECT);
        assert.equal(mountCheck.probes.tabs[t].aux, t);
      }

      // Pause reels briefly? Keep default moving for screenshot 01_warehouse_default.png
      const shotPath = path.join(opts.screenshotsDir, '01_warehouse_default.png');
      await page.screenshot({ path: shotPath });
      diagnostics.screenshots.push(path.basename(shotPath));
      return { cmdCount: mountCheck.cmdCount, width: mountCheck.width, height: mountCheck.height };
    });

    await runCheck('03_rotary_knobs_full_interaction_contract', async () => {
      const readTime = () =>
        page.evaluate(() => window.__HYDRA_WAREHOUSE_INSTANCE__.editor.getParameterValue(12));

      // Reset TIME to 500ms first
      const timeClient = await logicalToClient(page, COORDS.knobs.time);
      await page.mouse.dblclick(timeClient.x, timeClient.y);
      assert.equal(await readTime(), 500, 'Initial TIME must be 500ms');

      // 1. Standard vertical drag upward (-40px)
      await dragKnobVertical(page, COORDS.knobs.time, -40, { shift: false, steps: 6 });
      const afterNormal = await readTime();
      const normalDelta = afterNormal - 500;
      assert.ok(normalDelta > 200, `Expected normal drag delta > 200ms, got ${normalDelta}`);

      // Verify NO continued parameter change after pointer release
      await page.mouse.move(timeClient.x, timeClient.y - 100, { steps: 4 });
      assert.equal(await readTime(), afterNormal, 'Parameter must not change after pointer release');

      // 2. Double-click reset back to 500ms
      await page.mouse.dblclick(timeClient.x, timeClient.y);
      assert.equal(await readTime(), 500, 'Double-click must reset TIME to 500ms');

      // 3. Equivalent vertical drag (-40px) with Shift fine adjustment
      await dragKnobVertical(page, COORDS.knobs.time, -40, { shift: true, steps: 6 });
      const afterFine = await readTime();
      const fineDelta = afterFine - 500;
      assert.ok(fineDelta > 10, `Expected positive fine drag delta, got ${fineDelta}`);
      assert.ok(
        fineDelta < normalDelta * 0.4,
        `Shift fine drag (${fineDelta}) must be much smaller than normal drag (${normalDelta})`
      );

      // Reset to 500ms
      await page.mouse.dblclick(timeClient.x, timeClient.y);
      assert.equal(await readTime(), 500);

      // 4. Mouse wheel adjustment up & down
      await page.mouse.move(timeClient.x, timeClient.y);
      await page.mouse.wheel(0, -120);
      const afterWheelUp = await readTime();
      assert.ok(afterWheelUp > 500, `Mouse wheel up must increase TIME, got ${afterWheelUp}`);
      await page.mouse.wheel(0, 120);
      const afterWheelDown = await readTime();
      assert.ok(
        Math.abs(afterWheelDown - 500) < 1e-3,
        `Mouse wheel down must restore TIME, got ${afterWheelDown}`
      );

      // 5. Maximum clamping & pointer release outside original control / outside canvas
      await page.mouse.move(timeClient.x, timeClient.y);
      await page.mouse.down();
      await page.mouse.move(timeClient.x, 2, { steps: 12 });
      await page.mouse.up();
      assert.equal(await readTime(), 2000, 'Large upward drag outside control must clamp at max (2000ms)');

      // 6. Minimum clamping
      await page.mouse.move(timeClient.x, timeClient.y);
      await page.mouse.down();
      await page.mouse.move(timeClient.x, 855, { steps: 14 });
      await page.mouse.up();
      assert.equal(await readTime(), 10, 'Large downward drag must clamp at min (10ms)');

      // 7. Pointer cancellation must terminate drag and prevent continued changes
      await page.mouse.dblclick(timeClient.x, timeClient.y);
      assert.equal(await readTime(), 500);
      await page.mouse.move(timeClient.x, timeClient.y);
      await page.mouse.down();
      await page.mouse.move(timeClient.x, timeClient.y - 24, { steps: 4 });
      const beforeCancel = await readTime();
      assert.ok(beforeCancel > 500);

      const cancelResult = await page.evaluate(() => {
        const c = document.querySelector('canvas.wh-faceplate-canvas');
        c.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true, pointerId: 1 }));
        return window.__HYDRA_WAREHOUSE_INSTANCE__.editor.state.dragKind;
      });
      assert.equal(cancelResult, 0, 'pointercancel must clear dragKind');

      await page.mouse.move(timeClient.x, timeClient.y - 120, { steps: 4 });
      await page.mouse.up();
      assert.equal(await readTime(), beforeCancel, 'Mouse move after pointercancel must not alter parameter');

      // Restore default
      await page.mouse.dblclick(timeClient.x, timeClient.y);
      assert.equal(await readTime(), 500);

      return { normalDelta: Number(normalDelta.toFixed(2)), fineDelta: Number(fineDelta.toFixed(2)) };
    });

    await runCheck('04_head_selection_buttons_transport_and_musical_grid', async () => {
      const readMask = () =>
        page.evaluate(() => ({
          ui: window.__HYDRA_WAREHOUSE_INSTANCE__.editor.getParameterValue(16),
          host: window.__HYDRA_WEB_RUNTIME__.getSnapshot().controlState.activeHeads,
          musicalUi: window.__HYDRA_WAREHOUSE_INSTANCE__.editor.getParameterValue(18),
          musicalHost: window.__HYDRA_WEB_RUNTIME__.getSnapshot().controlState.headsMusical,
        }));

      // Starts at H3 only (4)
      assert.equal((await readMask()).ui, 4);

      // Click Head Console H1 -> 5 (H1+H3)
      await clickLogical(page, COORDS.headButtons[0]);
      let s = await readMask();
      assert.equal(s.ui, 5);
      assert.equal(s.host, 5);

      // Click Head Console H2 -> 7 (H1+H2+H3)
      await clickLogical(page, COORDS.headButtons[1]);
      s = await readMask();
      assert.equal(s.ui, 7);
      assert.equal(s.host, 7);

      // Click Head Console H3 -> 3 (H1+H2)
      await clickLogical(page, COORDS.headButtons[2]);
      s = await readMask();
      assert.equal(s.ui, 3);
      assert.equal(s.host, 3);

      // Now use mechanical transport heads to verify full synchronization across all combinations!
      // Click Transport H2 -> 1 (H1 only)
      await clickLogical(page, COORDS.transportHeads[1]);
      assert.equal((await readMask()).ui, 1);

      // Clicking last active Transport H1 must keep bitmask at 1 (never 0)
      await clickLogical(page, COORDS.transportHeads[0]);
      assert.equal((await readMask()).ui, 1);

      // Click Transport H3 -> 5 (H1+H3)
      await clickLogical(page, COORDS.transportHeads[2]);
      assert.equal((await readMask()).ui, 5);

      // Click Transport H1 -> 4 (H3 only)
      await clickLogical(page, COORDS.transportHeads[0]);
      assert.equal((await readMask()).ui, 4);

      // Click Transport H2 -> 6 (H2+H3), then H3 button -> 2 (H2 only)
      await clickLogical(page, COORDS.transportHeads[1]);
      assert.equal((await readMask()).ui, 6);
      await clickLogical(page, COORDS.headButtons[2]);
      assert.equal((await readMask()).ui, 2);

      // Restore H3 only (4): turn on H3 (6), turn off H2 (4)
      await clickLogical(page, COORDS.headButtons[2]);
      await clickLogical(page, COORDS.headButtons[1]);
      assert.equal((await readMask()).ui, 4);

      // Musical Grid toggle (headsMusical, ID 18)
      await clickLogical(page, COORDS.musicalGridToggle);
      s = await readMask();
      assert.equal(s.musicalUi, 1);
      assert.equal(s.musicalHost, 1);
      const gridTextOn = await page.evaluate(() => {
        const cmd = window.__HYDRA_WAREHOUSE_INSTANCE__.editor.commands;
        return String.fromCharCode(...cmd.textArena.slice(0, cmd.textArenaUsed));
      });
      assert.ok(gridTextOn.includes('MUSICAL GRID'), 'Musical grid label must appear when enabled');

      await clickLogical(page, COORDS.musicalGridToggle);
      s = await readMask();
      assert.equal(s.musicalUi, 0);
      assert.equal(s.musicalHost, 0);

      return { verifiedCombinations: [1, 2, 3, 4, 5, 6, 7], musicalGridSynced: true };
    });

    await runCheck('05_performance_controls_freeze_pingpong_bypass_echo', async () => {
      const readPerf = () =>
        page.evaluate(() => {
          const ed = window.__HYDRA_WAREHOUSE_INSTANCE__.editor;
          const snap = window.__HYDRA_WEB_RUNTIME__.getSnapshot();
          return {
            freezeUi: ed.getParameterValue(22),
            freezeHost: snap.controlState.freeze,
            pingPongUi: ed.getParameterValue(21),
            pingPongHost: snap.controlState.pingPong,
            delayActiveUi: ed.getParameterValue(11),
            delayActiveHost: snap.controlState.delayActive,
            bypassUi: ed.state.bypassed,
            bypassHost: snap.bypassed,
          };
        });

      // Freeze ON -> OFF
      await clickLogical(page, COORDS.freezeToggle);
      let p = await readPerf();
      assert.equal(p.freezeUi, 1);
      assert.equal(p.freezeHost, 1);
      await clickLogical(page, COORDS.freezeToggle);
      p = await readPerf();
      assert.equal(p.freezeUi, 0);
      assert.equal(p.freezeHost, 0);

      // Ping-Pong ON -> OFF
      await clickLogical(page, COORDS.pingPongToggle);
      p = await readPerf();
      assert.equal(p.pingPongUi, 1);
      assert.equal(p.pingPongHost, 1);
      await clickLogical(page, COORDS.pingPongToggle);
      p = await readPerf();
      assert.equal(p.pingPongUi, 0);
      assert.equal(p.pingPongHost, 0);

      // Echo activation OFF must NOT set global bypass ON
      await clickLogical(page, COORDS.delayEngage);
      p = await readPerf();
      assert.equal(p.delayActiveUi, 0);
      assert.equal(p.delayActiveHost, 0);
      assert.equal(p.bypassUi, 0, 'Disabling Echo relay must NOT engage global bypass');
      assert.equal(p.bypassHost, false);

      // Echo activation back ON
      await clickLogical(page, COORDS.delayEngage);
      p = await readPerf();
      assert.equal(p.delayActiveUi, 1);
      assert.equal(p.delayActiveHost, 1);

      // Global bypass ON must NOT disable Echo activation
      await clickLogical(page, COORDS.bypassBtn);
      p = await readPerf();
      assert.equal(p.bypassUi, 1);
      assert.equal(p.bypassHost, true);
      assert.equal(p.delayActiveUi, 1, 'Engaging global bypass must NOT disable delayActive');
      assert.equal(p.delayActiveHost, 1);

      // Capture required bypass screenshot
      const bypassShot = path.join(opts.screenshotsDir, '06_warehouse_bypass.png');
      await page.screenshot({ path: bypassShot });
      diagnostics.screenshots.push(path.basename(bypassShot));

      // Global bypass back OFF
      await clickLogical(page, COORDS.bypassBtn);
      p = await readPerf();
      assert.equal(p.bypassUi, 0);
      assert.equal(p.bypassHost, false);

      return { distinctBypassAndEcho: true };
    });

    await runCheck('06_character_tabs_all_five_and_controls_preserve_unrelated_params', async () => {
      // Set a distinct non-default feedback value via real drag to verify tabs never reset unrelated params
      await dragKnobVertical(page, COORDS.knobs.feedback, -30, { steps: 5 });
      const sentinelFeedback = await page.evaluate(() =>
        window.__HYDRA_WAREHOUSE_INSTANCE__.editor.getParameterValue(13)
      );
      assert.ok(sentinelFeedback > 50, `Expected modified feedback > 50, got ${sentinelFeedback}`);

      const tabScreenshots = [
        null, // tab 0 default already captured
        '02_warehouse_tape.png',
        '03_warehouse_reverse.png',
        '04_warehouse_warp.png',
        '05_warehouse_spring.png',
      ];

      // Tab 0 (ECHO): toggle GUITAR FOCUS (ID 19)
      await clickLogical(page, COORDS.tabs[0]);
      assert.equal(await page.evaluate(() => window.__HYDRA_WAREHOUSE_INSTANCE__.editor.state.activeTab), 0);
      await clickLogical(page, COORDS.tabControls.echoGuitarFocus);
      assert.equal(
        await page.evaluate(() => window.__HYDRA_WAREHOUSE_INSTANCE__.editor.getParameterValue(19)),
        1
      );
      assert.equal(
        await page.evaluate(() => window.__HYDRA_WEB_RUNTIME__.getSnapshot().controlState.guitarFocus),
        1
      );

      // Tab 1 (TAPE): screenshot + drag WOW DEPTH (ID 1)
      await clickLogical(page, COORDS.tabs[1]);
      assert.equal(await page.evaluate(() => window.__HYDRA_WAREHOUSE_INSTANCE__.editor.state.activeTab), 1);
      const tapeShot = path.join(opts.screenshotsDir, tabScreenshots[1]);
      await page.screenshot({ path: tapeShot });
      diagnostics.screenshots.push(path.basename(tapeShot));
      const wowBefore = await page.evaluate(() =>
        window.__HYDRA_WAREHOUSE_INSTANCE__.editor.getParameterValue(1)
      );
      await dragKnobVertical(page, COORDS.tabControls.tapeWowDepth, -36, { steps: 5 });
      const wowAfter = await page.evaluate(() =>
        window.__HYDRA_WAREHOUSE_INSTANCE__.editor.getParameterValue(1)
      );
      assert.ok(wowAfter > wowBefore + 3, `Expected WOW DEPTH increase: ${wowBefore} -> ${wowAfter}`);

      // Tab 2 (REVERSE): screenshot + toggle REVERSE ENGAGE (ID 23) + select FREE mode (ID 36 -> 1)
      await clickLogical(page, COORDS.tabs[2]);
      assert.equal(await page.evaluate(() => window.__HYDRA_WAREHOUSE_INSTANCE__.editor.state.activeTab), 2);
      const revShot = path.join(opts.screenshotsDir, tabScreenshots[2]);
      await page.screenshot({ path: revShot });
      diagnostics.screenshots.push(path.basename(revShot));
      await clickLogical(page, COORDS.tabControls.reverseEngage);
      await clickLogical(page, COORDS.tabControls.reverseModeFree);
      const revState = await page.evaluate(() => ({
        rev: window.__HYDRA_WAREHOUSE_INSTANCE__.editor.getParameterValue(23),
        mode: window.__HYDRA_WAREHOUSE_INSTANCE__.editor.getParameterValue(36),
      }));
      assert.equal(revState.rev, 1);
      assert.equal(revState.mode, 1);

      // Tab 3 (WARP): screenshot + toggle WARP ACTIVE (ID 30) + select WARP MODE 2 (ID 35)
      await clickLogical(page, COORDS.tabs[3]);
      assert.equal(await page.evaluate(() => window.__HYDRA_WAREHOUSE_INSTANCE__.editor.state.activeTab), 3);
      const warpShot = path.join(opts.screenshotsDir, tabScreenshots[3]);
      await page.screenshot({ path: warpShot });
      diagnostics.screenshots.push(path.basename(warpShot));
      await clickLogical(page, COORDS.tabControls.warpEngage);
      await clickLogical(page, COORDS.tabControls.warpModeOption2);
      const warpState = await page.evaluate(() => ({
        active: window.__HYDRA_WAREHOUSE_INSTANCE__.editor.getParameterValue(30),
        mode: window.__HYDRA_WAREHOUSE_INSTANCE__.editor.getParameterValue(35),
      }));
      assert.equal(warpState.active, 1);
      assert.equal(warpState.mode, 2);

      // Tab 4 (SPRING): screenshot + toggle SPRING (ID 25) + drag SPRING DECAY (ID 26)
      await clickLogical(page, COORDS.tabs[4]);
      assert.equal(await page.evaluate(() => window.__HYDRA_WAREHOUSE_INSTANCE__.editor.state.activeTab), 4);
      const springShot = path.join(opts.screenshotsDir, tabScreenshots[4]);
      await page.screenshot({ path: springShot });
      diagnostics.screenshots.push(path.basename(springShot));
      await clickLogical(page, COORDS.tabControls.springEngage);
      const decayBefore = await page.evaluate(() =>
        window.__HYDRA_WAREHOUSE_INSTANCE__.editor.getParameterValue(26)
      );
      await dragKnobVertical(page, COORDS.tabControls.springDecayKnob, -36, { steps: 5 });
      const decayAfter = await page.evaluate(() =>
        window.__HYDRA_WAREHOUSE_INSTANCE__.editor.getParameterValue(26)
      );
      assert.equal(
        await page.evaluate(() => window.__HYDRA_WAREHOUSE_INSTANCE__.editor.getParameterValue(25)),
        1
      );
      assert.ok(decayAfter > decayBefore + 5, `Expected SPRING DECAY increase: ${decayBefore} -> ${decayAfter}`);

      // Verify sentinel unrelated parameter (FEEDBACK) remained completely untouched across all 5 tab switches
      const feedbackAfterAllTabs = await page.evaluate(() =>
        window.__HYDRA_WAREHOUSE_INSTANCE__.editor.getParameterValue(13)
      );
      assert.equal(
        feedbackAfterAllTabs,
        sentinelFeedback,
        'Switching character tabs must never reset unrelated parameters'
      );

      // Return to Tab 0 (ECHO)
      await clickLogical(page, COORDS.tabs[0]);
      return { sentinelFeedback, wowBefore, wowAfter, decayBefore, decayAfter };
    });

    await runCheck('07_factory_presets_all_seven_navigation_boundary_and_modified_indicator', async () => {
      const readPresetState = () =>
        page.evaluate(() => {
          const inst = window.__HYDRA_WAREHOUSE_INSTANCE__;
          const ed = inst.editor;
          const snap = window.__HYDRA_WEB_RUNTIME__.getSnapshot();
          const cmd = ed.commands;
          const text = String.fromCharCode(...cmd.textArena.slice(0, cmd.textArenaUsed));
          return {
            index: ed.state.presetIndex,
            name: ed.state.presetName,
            modified: ed.state.presetModified,
            eventQueueCount: ed.events.count,
            delayUi: ed.getParameterValue(12),
            delayHost: snap.controlState.delayTimeMs,
            feedbackUi: ed.getParameterValue(13),
            feedbackHost: snap.controlState.feedback,
            headsUi: ed.getParameterValue(16),
            headsHost: snap.controlState.activeHeads,
            hasStarIndicator: text.includes(`${ed.state.presetName} *`),
          };
        });

      // Step forward through all 7 presets and wrap around 6 -> 0
      const visitedNames = [];
      for (let expectedIdx = 1; expectedIdx <= 7; expectedIdx++) {
        await clickLogical(page, COORDS.presetNext);
        const st = await readPresetState();
        const wrapped = expectedIdx % 7;
        assert.equal(st.index, wrapped, `Next preset click should land on index ${wrapped}, got ${st.index}`);
        assert.equal(st.modified, 0, 'Freshly loaded preset must not be marked modified');
        assert.equal(st.eventQueueCount, 0, 'Event queue must be flushed cleanly (no feedback loop)');
        assert.equal(st.delayUi, st.delayHost, `Delay sync mismatch on preset ${wrapped}`);
        assert.equal(st.feedbackUi, st.feedbackHost, `Feedback sync mismatch on preset ${wrapped}`);
        assert.equal(st.headsUi, st.headsHost, `activeHeads sync mismatch on preset ${wrapped}`);
        visitedNames.push(st.name);
      }
      assert.equal(new Set(visitedNames).size, 7, 'Must visit all 7 unique factory presets');

      // Boundary wrap backward: 0 -> 6 -> 5 via Previous button
      await clickLogical(page, COORDS.presetPrev);
      let st = await readPresetState();
      assert.equal(st.index, 6, 'Prev preset from 0 must wrap to index 6');
      assert.equal(st.delayUi, st.delayHost);

      await clickLogical(page, COORDS.presetPrev);
      st = await readPresetState();
      assert.equal(st.index, 5, 'Prev preset from 6 must step to index 5');

      // Go back to index 0 (Init Studio Tape) so double-click resets TIME to saved preset value 500ms
      await clickLogical(page, COORDS.presetNext); // 6
      await clickLogical(page, COORDS.presetNext); // 0
      st = await readPresetState();
      assert.equal(st.index, 0);
      assert.equal(st.modified, 0);
      assert.equal(st.hasStarIndicator, false);

      // Edit TIME knob -> modified indicator (*) appears
      await dragKnobVertical(page, COORDS.knobs.time, -32, { steps: 5 });
      st = await readPresetState();
      assert.equal(st.modified, 1, 'Editing knob must set presetModified = 1');
      assert.equal(st.hasStarIndicator, true, 'Modified indicator (*) must render in preset header');

      // Restore TIME via double-click -> modified indicator (*) clears automatically
      const timeClient = await logicalToClient(page, COORDS.knobs.time);
      await page.mouse.dblclick(timeClient.x, timeClient.y);
      st = await readPresetState();
      assert.equal(st.modified, 0, 'Returning parameter to saved preset value must clear presetModified');
      assert.equal(st.hasStarIndicator, false, 'Modified indicator (*) must clear when value matches preset');

      // Edit again and switch preset -> modified clears
      await dragKnobVertical(page, COORDS.knobs.time, -32, { steps: 5 });
      assert.equal((await readPresetState()).modified, 1);
      await clickLogical(page, COORDS.presetNext);
      st = await readPresetState();
      assert.equal(st.index, 1);
      assert.equal(st.modified, 0, 'Switching preset must clear modified indicator');

      // Rapid repeated switching stability check
      for (let i = 0; i < 6; i++) {
        await clickLogical(page, i % 2 === 0 ? COORDS.presetNext : COORDS.presetPrev);
      }
      st = await readPresetState();
      assert.equal(st.eventQueueCount, 0);
      assert.equal(st.delayUi, st.delayHost);

      return { visitedPresets: visitedNames };
    });

    await runCheck('08_preset_json_real_export_import_roundtrip', async () => {
      // Ensure we start from factory preset 1 (Dub Tri-Head Echo), then modify multiple controls
      const curIdx = await page.evaluate(() => window.__HYDRA_WAREHOUSE_INSTANCE__.editor.state.presetIndex);
      if (curIdx !== 1) {
        while (
          (await page.evaluate(() => window.__HYDRA_WAREHOUSE_INSTANCE__.editor.state.presetIndex)) !== 1
        ) {
          await clickLogical(page, COORDS.presetNext);
        }
      }

      // Change multiple parameters through real canvas interactions
      await dragKnobVertical(page, COORDS.knobs.time, -35, { steps: 6 });
      await dragKnobVertical(page, COORDS.knobs.feedback, 22, { steps: 5 });
      await dragKnobVertical(page, COORDS.knobs.bpm, -28, { steps: 5 });
      await clickLogical(page, COORDS.headButtons[0]); // toggle H1
      await clickLogical(page, COORDS.musicalGridToggle); // toggle musical grid

      const expectedState = await page.evaluate(() => ({
        editorState: window.__HYDRA_WAREHOUSE_INSTANCE__.bridge.exportEditorControlState(),
        hostState: window.__HYDRA_WEB_RUNTIME__.getSnapshot().controlState,
      }));
      assert.equal(Object.keys(expectedState.editorState).length, 37, 'Expected 37 persisted fields');

      // Export preset through the real WebHostControls 'Export JSON' button and capture download
      const downloadPromise = page.waitForEvent('download', { timeout: 5000 });
      await page.locator('#warehouseHostRoot button.wh-host-btn', { hasText: 'Export JSON' }).click();
      const download = await downloadPromise;

      const tmpJsonPath = path.join(os.tmpdir(), `hydra-m111-preset-${Date.now()}.json`);
      tempFilesToClean.push(tmpJsonPath);
      await download.saveAs(tmpJsonPath);

      const exportedRaw = fs.readFileSync(tmpJsonPath, 'utf8');
      const parsedJson = JSON.parse(exportedRaw);
      assert.equal(parsedJson.version, 2, 'Exported preset must be v2');
      assert.equal(Object.keys(parsedJson.engineParams).length, 37, 'Exported JSON must include all 37 fields');

      // Mutate editor state by stepping to a completely different preset (index 2: Slapback Console)
      await clickLogical(page, COORDS.presetNext);
      const mutatedDelay = await page.evaluate(() =>
        window.__HYDRA_WAREHOUSE_INSTANCE__.editor.getParameterValue(12)
      );
      assert.notEqual(
        Math.round(mutatedDelay),
        Math.round(expectedState.editorState.delayTimeMs),
        'Editor state must differ before importing exported JSON'
      );

      // Import the previously exported JSON via the real WebHostControls file input
      const fileInput = page.locator(
        '#warehouseHostRoot input[type="file"][accept=".json,application/json"]'
      );
      await fileInput.setInputFiles(tmpJsonPath);
      await page.waitForTimeout(100);

      const restored = await page.evaluate(() => ({
        editorState: window.__HYDRA_WAREHOUSE_INSTANCE__.bridge.exportEditorControlState(),
        hostState: window.__HYDRA_WEB_RUNTIME__.getSnapshot().controlState,
      }));

      for (const [key, expectedVal] of Object.entries(expectedState.editorState)) {
        assert.ok(
          Math.abs(restored.editorState[key] - expectedVal) < 1e-3,
          `Editor field ${key} not restored: got ${restored.editorState[key]}, expected ${expectedVal}`
        );
        assert.ok(
          Math.abs(restored.hostState[key] - expectedVal) < 1e-3,
          `Host field ${key} not restored: got ${restored.hostState[key]}, expected ${expectedVal}`
        );
      }

      return {
        downloadedFileName: download.suggestedFilename(),
        persistedFieldsVerified: Object.keys(expectedState.editorState).length,
      };
    });

    await runCheck('09_reel_animation_toggle_and_zero_idle_redraws', async () => {
      await clickLogical(page, COORDS.animToggle);
      await page.waitForTimeout(80);
      const pausedState = await page.evaluate(
        () => window.__HYDRA_WAREHOUSE_INSTANCE__.editor.state.animationPaused
      );
      assert.equal(pausedState, 1, 'Clicking REELS toggle must pause animation');

      const paintsBefore = await page.evaluate(
        () => window.__HYDRA_WAREHOUSE_INSTANCE__.getRenderMetrics().paintCount
      );
      await page.waitForTimeout(420);
      const afterIdle = await page.evaluate(() =>
        window.__HYDRA_WAREHOUSE_INSTANCE__.getRenderMetrics()
      );
      assert.equal(afterIdle.paintCount, paintsBefore, 'Paused reels must trigger 0 idle redraws');
      assert.equal(afterIdle.rafActive, false, 'Paused idle editor must park RAF loop');

      // Re-enable reels
      await clickLogical(page, COORDS.animToggle);
      assert.equal(
        await page.evaluate(() => window.__HYDRA_WAREHOUSE_INSTANCE__.editor.state.animationPaused),
        0
      );
      return { paintsBefore, paintsAfter: afterIdle.paintCount, rafActive: afterIdle.rafActive };
    });

    await runCheck('10_host_drawer_brand_logo_and_repeated_mount_dispose', async () => {
      // Open MIDI / Diag drawer and verify official warehouse-logo.jpg loads cleanly
      await page.locator('#warehouseHostRoot button.wh-host-btn', { hasText: 'MIDI / Diag' }).click();
      await page.waitForTimeout(80);
      const logoCheck = await page.evaluate(() => {
        const img = document.querySelector('#warehouseHostRoot img.wh-host-brand-logo');
        return {
          exists: Boolean(img),
          complete: Boolean(img?.complete),
          naturalWidth: img?.naturalWidth ?? 0,
          naturalHeight: img?.naturalHeight ?? 0,
        };
      });
      assert.equal(logoCheck.exists, true);
      assert.equal(logoCheck.complete, true);
      assert.ok(logoCheck.naturalWidth > 0 && logoCheck.naturalHeight > 0, 'Official Warehouse logo must load');

      // Close drawer
      await page.locator('#warehouseHostRoot button.wh-host-btn', { hasText: 'MIDI / Diag' }).click();

      // Repeated mount / dispose cleanup
      const disposeOk = await page.evaluate(() => {
        const root = document.getElementById('warehouseHostRoot');
        const runtime = window.__HYDRA_WEB_RUNTIME__;
        const mount = window.__HYDRA_WAREHOUSE_MOUNT__;
        window.__HYDRA_WAREHOUSE_INSTANCE__.dispose();
        const inst2 = mount(runtime, root);
        const ok2 = inst2.editor.commands.count > 200;
        inst2.dispose();
        const inst3 = mount(runtime, root);
        const ok3 = inst3.editor.commands.count > 200;
        return ok2 && ok3;
      });
      assert.equal(disposeOk, true);
      return logoCheck;
    });

    assert.deepEqual(errors, [], `Unexpected errors in Context 1: ${errors.join('; ')}`);
    await context.close();

    // =========================================================================
    // Context 2: Scaling & High-DPI (75%, 100%, 125%, 150%, 200% across DPR 1 & 2)
    // =========================================================================
    await runCheck('11_scaling_and_high_dpi_with_post_resize_interaction', async () => {
      const scales = [
        { label: '75%', width: 960, height: 650, screenshot: '07_warehouse_scaled_75.png' },
        { label: '100%', width: 1240, height: 840, screenshot: null },
        { label: '125%', width: 1540, height: 1030, screenshot: null },
        { label: '150%', width: 1840, height: 1220, screenshot: '08_warehouse_scaled_150.png' },
        { label: '200%', width: 2440, height: 1600, screenshot: null },
      ];

      for (const dpr of [1, 2]) {
        const sCtx = await browser.newContext({
          viewport: { width: 1240, height: 840 },
          deviceScaleFactor: dpr,
        });
        const sPage = await sCtx.newPage();
        const { errors: sErrors } = attachPageErrorCollectors(sPage, !hasWasm && !opts.requireWasm);

        await sPage.goto(`${url}/?view=warehouse`, { waitUntil: 'networkidle' });
        await sPage.waitForSelector('canvas.wh-faceplate-canvas', { timeout: 5000 });

        for (let i = 0; i < scales.length; i++) {
          const sc = scales[i];
          await sPage.setViewportSize({ width: sc.width, height: sc.height });
          await sPage.waitForTimeout(80);

          const metrics = await sPage.evaluate(() => {
            const c = document.querySelector('canvas.wh-faceplate-canvas');
            const r = c.getBoundingClientRect();
            const ctx = c.getContext('2d');
            // Sample 4 quadrants (header, transport, perf panel, char panel) to ensure no missing sections
            const samplePoints = [
              [0.25, 0.05], // header
              [0.32, 0.28], // transport
              [0.28, 0.72], // perf panel
              [0.78, 0.72], // char panel
            ];
            const samples = samplePoints.map(([fx, fy]) => {
              const d = ctx.getImageData(
                Math.floor(c.width * fx),
                Math.floor(c.height * fy),
                1,
                1
              ).data;
              return [d[0], d[1], d[2], d[3]];
            });
            return {
              cssW: r.width,
              cssH: r.height,
              left: r.left,
              top: r.top,
              right: r.right,
              bottom: r.bottom,
              backingW: c.width,
              backingH: c.height,
              dpr: window.devicePixelRatio,
              aspect: r.width / r.height,
              samples,
            };
          });

          const expectedAspect = L.HYDRA_LOGICAL_WIDTH / L.HYDRA_LOGICAL_HEIGHT;
          assert.ok(
            Math.abs(metrics.aspect - expectedAspect) < 0.02,
            `Aspect drift at ${sc.label} DPR=${dpr}: ${metrics.aspect}`
          );
          assert.ok(
            metrics.left >= -0.5 &&
              metrics.top >= -0.5 &&
              metrics.right <= sc.width + 0.5 &&
              metrics.bottom <= sc.height + 0.5,
            `Canvas clipped at ${sc.label} DPR=${dpr}: rect=${JSON.stringify(metrics)}`
          );
          assert.ok(
            Math.abs(metrics.backingW - Math.round(metrics.cssW * dpr)) <= 2,
            `Backing width mismatch at ${sc.label} DPR=${dpr}: ${metrics.backingW} vs ${Math.round(metrics.cssW * dpr)}`
          );
          assert.ok(
            Math.abs(metrics.backingH - Math.round(metrics.cssH * dpr)) <= 2,
            `Backing height mismatch at ${sc.label} DPR=${dpr}: ${metrics.backingH} vs ${Math.round(metrics.cssH * dpr)}`
          );
          for (const rgba of metrics.samples) {
            assert.equal(rgba[3], 255, `Canvas alpha unexpectedly transparent at ${sc.label} DPR=${dpr}`);
          }

          // Exercise REAL pointer hit-testing after resizing: switch to tab (i % 5) and click Head 1
          const targetTab = i % 5;
          await clickLogical(sPage, COORDS.tabs[targetTab]);
          const tabNow = await sPage.evaluate(
            () => window.__HYDRA_WAREHOUSE_INSTANCE__.editor.state.activeTab
          );
          assert.equal(tabNow, targetTab, `Post-resize tab click failed at ${sc.label} DPR=${dpr}`);

          const maskBefore = await sPage.evaluate(() =>
            window.__HYDRA_WAREHOUSE_INSTANCE__.editor.getParameterValue(16)
          );
          await clickLogical(sPage, COORDS.headButtons[0]);
          const maskAfter = await sPage.evaluate(() =>
            window.__HYDRA_WAREHOUSE_INSTANCE__.editor.getParameterValue(16)
          );
          assert.notEqual(
            maskAfter,
            maskBefore,
            `Post-resize Head 1 click failed at ${sc.label} DPR=${dpr}`
          );

          // Capture required 75% and 150% screenshots on DPR=1 (native viewport pixels)
          if (dpr === 1 && sc.screenshot) {
            await clickLogical(sPage, COORDS.tabs[0]);
            const shotPath = path.join(opts.screenshotsDir, sc.screenshot);
            await sPage.screenshot({ path: shotPath });
            diagnostics.screenshots.push(path.basename(shotPath));
          }

          diagnostics.scalingChecks.push({
            scale: sc.label,
            dpr,
            viewport: { width: sc.width, height: sc.height },
            cssW: metrics.cssW,
            cssH: metrics.cssH,
            backingW: metrics.backingW,
            backingH: metrics.backingH,
            aspect: Number(metrics.aspect.toFixed(4)),
            postResizeInteractionOk: true,
          });
        }

        assert.deepEqual(sErrors, [], `Unexpected errors in scaling DPR=${dpr}: ${sErrors.join('; ')}`);
        await sCtx.close();
      }
      return { verifiedCount: diagnostics.scalingChecks.length };
    });

    // =========================================================================
    // Context 3: Real WASM / AudioWorklet Lifecycle & Pre-Init State Sync
    // =========================================================================
    if (hasWasm || opts.requireWasm) {
      await runCheck('12_real_wasm_audio_lifecycle_and_pre_init_state_transfer', async () => {
        const aCtx = await browser.newContext({
          viewport: { width: 1280, height: 860 },
          deviceScaleFactor: 1,
        });
        await aCtx.addInitScript(installAudioInstrumentationScript);
        const aPage = await aCtx.newPage();
        const { errors: aErrors, networkResponses } = attachPageErrorCollectors(aPage, false);

        await aPage.goto(`${url}/?view=warehouse`, { waitUntil: 'networkidle' });
        await aPage.waitForSelector('canvas.wh-faceplate-canvas', { timeout: 5000 });

        // Pre-initialization edits BEFORE Start Audio:
        // 1. Select factory preset 1 (Dub Tri-Head Echo)
        await clickLogical(aPage, COORDS.presetNext);
        // 2. Change delay time
        await dragKnobVertical(aPage, COORDS.knobs.time, -44, { steps: 6 });
        // 3. Change feedback
        await dragKnobVertical(aPage, COORDS.knobs.feedback, 24, { steps: 5 });
        // 4. Change head selection (toggle Head 1)
        await clickLogical(aPage, COORDS.headButtons[0]);
        // 5. Toggle discrete parameter (Freeze ON, and toggle Ping-Pong)
        await clickLogical(aPage, COORDS.freezeToggle);
        await clickLogical(aPage, COORDS.pingPongToggle);
        // 6. Change BPM
        await dragKnobVertical(aPage, COORDS.knobs.bpm, -30, { steps: 5 });
        // 7. Change bypass -> ON
        await clickLogical(aPage, COORDS.bypassBtn);

        const preInit = await aPage.evaluate(() => {
          const ed = window.__HYDRA_WAREHOUSE_INSTANCE__.editor;
          const snap = window.__HYDRA_WEB_RUNTIME__.getSnapshot();
          return {
            presetIndex: ed.state.presetIndex,
            delayTimeMs: ed.getParameterValue(12),
            feedback: ed.getParameterValue(13),
            activeHeads: ed.getParameterValue(16),
            bpm: ed.getParameterValue(17),
            pingPong: ed.getParameterValue(21),
            freeze: ed.getParameterValue(22),
            bypassed: ed.state.bypassed === 1,
            snapAudioStarted: snap.audioStarted,
            snapWorkletReady: snap.workletReady,
          };
        });
        assert.equal(preInit.presetIndex, 1);
        assert.equal(preInit.bypassed, true);
        assert.equal(preInit.snapAudioStarted, false);

        // Concurrent + repeated Start Audio calls must create ONLY 1 AudioContext & 1 AudioWorkletNode
        await aPage.evaluate(async () => {
          const rt = window.__HYDRA_WEB_RUNTIME__;
          await Promise.all([rt.startAudio(), rt.startAudio()]);
          await rt.startAudio();
        });

        // Allow 15ms AudioParam ramp + 4ms worklet block smoothing to settle
        await aPage.waitForTimeout(220);

        // Verify WASM HTTP status 200 and MIME type application/wasm
        const wasmResp = networkResponses.find((r) => r.url.endsWith('/hydra_dsp.wasm'));
        assert.ok(wasmResp, 'hydra_dsp.wasm must have been fetched over HTTP');
        assert.equal(wasmResp.status, 200, `Expected HTTP 200 for hydra_dsp.wasm, got ${wasmResp.status}`);
        assert.ok(
          wasmResp.contentType.includes('application/wasm'),
          `Expected application/wasm MIME type, got "${wasmResp.contentType}"`
        );
        diagnostics.wasmHttpCheck = wasmResp;

        const snapAfterStart = await aPage.evaluate(() => window.__HYDRA_WEB_RUNTIME__.getSnapshot());
        assert.equal(snapAfterStart.audioStarted, true, 'AudioContext must be running');
        assert.equal(snapAfterStart.workletReady, true, 'AudioWorklet must reach ready state');
        assert.equal(snapAfterStart.connected, true, 'Processing graph must be connected');

        const countsAfterStart = await aPage.evaluate(() =>
          window.__HYDRA_TEST_AUDIO_DIAG__.getCounts()
        );
        assert.equal(countsAfterStart.audioContextCount, 1, 'Must instantiate exactly ONE AudioContext');
        assert.equal(countsAfterStart.workletNodeCount, 1, 'Must instantiate exactly ONE AudioWorkletNode');
        assert.equal(countsAfterStart.contextState, 'running');

        // Read ACTUAL C++/WASM DSP engine state directly from inside AudioWorkletProcessor!
        const workletDiag = await aPage.evaluate(() =>
          window.__HYDRA_TEST_AUDIO_DIAG__.queryWorkletDiagnostics()
        );
        assert.equal(workletDiag.ready, true, 'Worklet processor must report ready=true');
        assert.ok(
          workletDiag.totalFramesProcessed > 0,
          `AudioWorklet must have processed real audio frames, got ${workletDiag.totalFramesProcessed}`
        );
        assert.equal(
          workletDiag.bypass,
          preInit.bypassed,
          `Worklet bypass (${workletDiag.bypass}) must match pre-init bypass (${preInit.bypassed})`
        );
        assert.ok(
          Math.abs(workletDiag.params[12] - preInit.delayTimeMs) < 5.0,
          `WASM delayTimeMs (${workletDiag.params[12]}) must match pre-init (${preInit.delayTimeMs})`
        );
        assert.ok(
          Math.abs(workletDiag.params[13] - preInit.feedback) < 1.5,
          `WASM feedback (${workletDiag.params[13]}) must match pre-init (${preInit.feedback})`
        );
        assert.equal(
          Math.round(workletDiag.params[16]),
          Math.round(preInit.activeHeads),
          `WASM activeHeads (${workletDiag.params[16]}) must match pre-init (${preInit.activeHeads})`
        );
        assert.equal(
          Math.round(workletDiag.params[21]),
          Math.round(preInit.pingPong),
          `WASM pingPong (${workletDiag.params[21]}) must match pre-init (${preInit.pingPong})`
        );
        assert.equal(
          Math.round(workletDiag.params[22]),
          Math.round(preInit.freeze),
          `WASM freeze (${workletDiag.params[22]}) must match pre-init (${preInit.freeze})`
        );
        assert.ok(
          Math.abs(workletDiag.params[17] - preInit.bpm) < 1.5,
          `WASM bpm (${workletDiag.params[17]}) must match pre-init (${preInit.bpm})`
        );
        assert.ok(
          Math.abs(workletDiag.transportBpm - preInit.bpm) < 1.5,
          `WASM transportBpm (${workletDiag.transportBpm}) must match pre-init (${preInit.bpm})`
        );

        // DSP Disconnect / Reconnect
        const afterDisconnect = await aPage.evaluate(async () => {
          await window.__HYDRA_WEB_RUNTIME__.toggleConnect();
          return window.__HYDRA_WEB_RUNTIME__.getSnapshot().connected;
        });
        assert.equal(afterDisconnect, false, 'toggleConnect must disconnect DSP chain');

        const afterReconnect = await aPage.evaluate(async () => {
          await window.__HYDRA_WEB_RUNTIME__.toggleConnect();
          return window.__HYDRA_WEB_RUNTIME__.getSnapshot().connected;
        });
        assert.equal(afterReconnect, true, 'toggleConnect must reconnect DSP chain');

        // DSP Reset (suspends, resets buffers, resumes cleanly)
        const resetResult = await aPage.evaluate(async () => {
          await window.__HYDRA_WEB_RUNTIME__.resetDsp();
          return {
            snap: window.__HYDRA_WEB_RUNTIME__.getSnapshot(),
            counts: window.__HYDRA_TEST_AUDIO_DIAG__.getCounts(),
          };
        });
        assert.equal(resetResult.counts.contextState, 'running', 'AudioContext must resume after resetDsp');
        assert.notEqual(resetResult.snap.statusState, 'error', `Reset failed: ${resetResult.snap.statusMessage}`);

        // Explicit Suspend -> Resume recovery check
        const suspendedState = await aPage.evaluate(() =>
          window.__HYDRA_TEST_AUDIO_DIAG__.suspendPrimaryContext()
        );
        assert.equal(suspendedState, 'suspended', 'AudioContext must enter suspended state');

        const framesWhileSuspended = (
          await aPage.evaluate(() => window.__HYDRA_TEST_AUDIO_DIAG__.queryWorkletDiagnostics())
        ).totalFramesProcessed;

        await aPage.evaluate(() => window.__HYDRA_WEB_RUNTIME__.startAudio());
        await aPage.waitForTimeout(150);

        const resumedDiag = await aPage.evaluate(async () => ({
          counts: window.__HYDRA_TEST_AUDIO_DIAG__.getCounts(),
          worklet: await window.__HYDRA_TEST_AUDIO_DIAG__.queryWorkletDiagnostics(),
        }));
        assert.equal(resumedDiag.counts.contextState, 'running', 'Suspended AudioContext must resume cleanly');
        assert.equal(resumedDiag.counts.audioContextCount, 1, 'Resuming must NOT create a second AudioContext');
        assert.equal(resumedDiag.counts.workletNodeCount, 1, 'Resuming must NOT create a second AudioWorkletNode');
        assert.ok(
          resumedDiag.worklet.totalFramesProcessed > framesWhileSuspended,
          'Audio frames must continue advancing after resume'
        );
        assert.deepEqual(resumedDiag.counts.unhandledRejections, []);
        assert.deepEqual(resumedDiag.counts.windowErrors, []);
        assert.deepEqual(aErrors, [], `Unexpected audio lifecycle errors: ${aErrors.join('; ')}`);

        diagnostics.audioLifecycle = {
          preInit,
          counts: resumedDiag.counts,
          workletReadback: {
            ready: workletDiag.ready,
            bypass: workletDiag.bypass,
            sampleRate: workletDiag.sampleRate,
            totalFramesInitial: workletDiag.totalFramesProcessed,
            totalFramesAfterResume: resumedDiag.worklet.totalFramesProcessed,
            delayTimeMs: workletDiag.params[12],
            feedback: workletDiag.params[13],
            activeHeads: workletDiag.params[16],
            bpm: workletDiag.params[17],
            transportBpm: workletDiag.transportBpm,
            pingPong: workletDiag.params[21],
            freeze: workletDiag.params[22],
          },
        };

        await aCtx.close();
        return diagnostics.audioLifecycle.workletReadback;
      });
    }

    // =========================================================================
    // Context 4: GitHub Pages Base Path Verification (`/hydra-tape-engine/`)
    // =========================================================================
    await runCheck('13_github_pages_subpath_runtime_and_wasm_load', async () => {
      const pCtx = await browser.newContext({
        viewport: { width: 1280, height: 860 },
        deviceScaleFactor: 1,
      });
      await pCtx.addInitScript(installAudioInstrumentationScript);
      const pPage = await pCtx.newPage();
      const { errors: pErrors, networkResponses } = attachPageErrorCollectors(
        pPage,
        !hasWasm && !opts.requireWasm
      );

      await pPage.goto(`${url}${GH_PAGES_BASE}/?view=warehouse`, { waitUntil: 'networkidle' });
      await pPage.waitForSelector('canvas.wh-faceplate-canvas', { timeout: 5000 });

      const subpathState = await pPage.evaluate(() => ({
        pathname: window.location.pathname,
        cmdCount: window.__HYDRA_WAREHOUSE_INSTANCE__?.editor.commands.count ?? 0,
        overflowCount: window.__HYDRA_WAREHOUSE_INSTANCE__?.editor.commands.overflowCount ?? -1,
      }));
      assert.ok(subpathState.pathname.startsWith(GH_PAGES_BASE));
      assert.ok(subpathState.cmdCount > 200);
      assert.equal(subpathState.overflowCount, 0);

      let subpathWasmResp = null;
      if (hasWasm || opts.requireWasm) {
        await pPage.evaluate(() => window.__HYDRA_WEB_RUNTIME__.startAudio());
        await pPage.waitForTimeout(150);
        const snap = await pPage.evaluate(() => window.__HYDRA_WEB_RUNTIME__.getSnapshot());
        assert.equal(snap.audioStarted, true);
        assert.equal(snap.workletReady, true);
        assert.equal(snap.connected, true);
        subpathWasmResp = networkResponses.find((r) =>
          r.url.includes(`${GH_PAGES_BASE}/hydra_dsp.wasm`)
        );
        assert.ok(subpathWasmResp, 'Subpath must load WASM from /hydra-tape-engine/hydra_dsp.wasm');
        assert.equal(subpathWasmResp.status, 200);
        assert.ok(subpathWasmResp.contentType.includes('application/wasm'));
      }

      const failedResponses = networkResponses.filter((r) => r.status >= 400);
      assert.deepEqual(
        failedResponses,
        [],
        `Subpath had HTTP >=400 responses: ${JSON.stringify(failedResponses)}`
      );
      assert.deepEqual(pErrors, [], `Subpath errors: ${pErrors.join('; ')}`);

      diagnostics.ghPagesSubpathCheck = {
        basePath: GH_PAGES_BASE,
        cmdCount: subpathState.cmdCount,
        wasmResponse: subpathWasmResp,
      };
      await pCtx.close();
      return diagnostics.ghPagesSubpathCheck;
    });

    // Verify all 8 required screenshots were produced
    const requiredScreenshots = [
      '01_warehouse_default.png',
      '02_warehouse_tape.png',
      '03_warehouse_reverse.png',
      '04_warehouse_warp.png',
      '05_warehouse_spring.png',
      '06_warehouse_bypass.png',
      '07_warehouse_scaled_75.png',
      '08_warehouse_scaled_150.png',
    ];
    for (const file of requiredScreenshots) {
      const full = path.join(opts.screenshotsDir, file);
      assert.ok(fs.existsSync(full) && fs.statSync(full).size > 1000, `Missing or empty screenshot: ${file}`);
    }

    const report = {
      status: 'PASS',
      totalChecks: testResults.length,
      passedChecks: testResults.filter((r) => r.status === 'PASS').length,
      failedChecks: testResults.filter((r) => r.status === 'FAIL').length,
      requireWasm: opts.requireWasm,
      hasWasm,
      browserVersion: diagnostics.browserVersion,
      screenshots: requiredScreenshots,
      checks: testResults,
    };

    fs.writeFileSync(path.join(opts.outputDir, 'report.json'), JSON.stringify(report, null, 2));
    fs.writeFileSync(path.join(opts.outputDir, 'diagnostics.json'), JSON.stringify(diagnostics, null, 2));

    console.log(
      `[warehouse-browser] ALL PASS (${report.passedChecks}/${report.totalChecks}, hasWasm=${hasWasm}, requireWasm=${opts.requireWasm})`
    );
  } catch (err) {
    const report = {
      status: 'FAIL',
      totalChecks: testResults.length,
      passedChecks: testResults.filter((r) => r.status === 'PASS').length,
      failedChecks: testResults.filter((r) => r.status === 'FAIL').length,
      requireWasm: opts.requireWasm,
      hasWasm,
      browserVersion: diagnostics.browserVersion,
      error: err instanceof Error ? err.stack || err.message : String(err),
      checks: testResults,
    };
    fs.writeFileSync(path.join(opts.outputDir, 'report.json'), JSON.stringify(report, null, 2));
    fs.writeFileSync(path.join(opts.outputDir, 'diagnostics.json'), JSON.stringify(diagnostics, null, 2));
    throw err;
  } finally {
    for (const tmp of tempFilesToClean) {
      try {
        if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
      } catch {
        // ignore cleanup error
      }
    }
    if (browser) await browser.close();
    server.close();
  }
}

main().catch((err) => {
  console.error('[warehouse-browser] FAIL:', err);
  process.exit(1);
});
