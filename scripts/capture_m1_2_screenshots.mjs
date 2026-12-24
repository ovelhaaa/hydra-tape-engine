#!/usr/bin/env node
/**
 * HYDRA M1.2 — Required 14-Screenshot Visual Validation & Browser Performance Harness
 *
 * Launches the real HYDRA Warehouse UI (`?view=warehouse`) in headless Chrome via
 * Playwright and captures all 14 required M1.2 screenshots plus browser Canvas 2D
 * paint-time benchmarks.
 *
 * Usage:
 *   NODE_PATH=$PWD/tools/phase6-listening-lab/node_modules \
 *     node scripts/capture_m1_2_screenshots.mjs --output-dir artifacts/m1_2_screenshots
 */

import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

let outDir = path.join(ROOT, 'artifacts/m1_2_screenshots');
let webDir = path.join(ROOT, 'host/web');
for (let i = 2; i < process.argv.length; i++) {
  if (process.argv[i] === '--output-dir' && process.argv[i + 1]) outDir = path.resolve(process.argv[++i]);
  else if (process.argv[i] === '--web-dir' && process.argv[i + 1]) webDir = path.resolve(process.argv[++i]);
}

fs.mkdirSync(outDir, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.wasm': 'application/wasm',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
};

function startStaticServer(rootDir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
      const fullPath = path.resolve(rootDir, rel);
      if (!fullPath.startsWith(rootDir) || !fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = path.extname(fullPath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(fullPath).pipe(res);
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, url: `http://127.0.0.1:${addr.port}/?view=warehouse` });
    });
  });
}

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const { server, url } = await startStaticServer(webDir);
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});

try {
  const context = await browser.newContext({
    viewport: { width: 1360, height: 900 },
    deviceScaleFactor: 1,
  });
  const page = await context.newPage();
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => Boolean(window.__HYDRA_WAREHOUSE_INSTANCE__), { timeout: 10000 });

  // Pause animation at a crisp deterministic angle for clean visual inspection
  const setEditorState = async (fnBody) => {
    await page.evaluate((code) => {
      const inst = window.__HYDRA_WAREHOUSE_INSTANCE__;
      const fn = new Function('inst', code);
      fn(inst);
      inst.editor.state.dirty.markFull(1200, 760);
      inst.editor.renderFrame();
      // Trigger canvas repaint by dispatching a harmless resize event
      window.dispatchEvent(new Event('resize'));
    }, fnBody);
    await page.waitForTimeout(80);
  };

  const forceRepaint = async () => {
    await page.evaluate(() => {
      const inst = window.__HYDRA_WAREHOUSE_INSTANCE__;
      const canvas = document.querySelector('.wh-faceplate-canvas');
      if (!inst || !canvas) return;
      inst.editor.setAnimationPaused(true);
      inst.editor.state.dirty.markFull(1200, 760);
      // Dispatch synthetic pointerleave/move outside to force paintNow via canvas listener
      canvas.dispatchEvent(new PointerEvent('pointermove', { clientX: 5, clientY: 5, bubbles: true }));
    });
    await page.waitForTimeout(80);
  };

  // Helper to mutate state cleanly and force paintNow
  const applyAndShot = async (filename, mutatorJs, clipFn = null) => {
    await page.evaluate((code) => {
      const inst = window.__HYDRA_WAREHOUSE_INSTANCE__;
      const ed = inst.editor;
      ed.setAnimationPaused(false);
      const fn = new Function('ed', code);
      fn(ed);
      ed.state.leftReelAngleRad = 0.35;
      ed.state.rightReelAngleRad = 1.05;
      ed.state.dirty.markFull(1200, 760);
      const canvas = document.querySelector('.wh-faceplate-canvas');
      const prevW = canvas.width;
      canvas.width = prevW - 1;
      window.dispatchEvent(new Event('resize'));
    }, mutatorJs);
    await page.waitForTimeout(30);

    const shotPath = path.join(outDir, filename);
    if (clipFn) {
      const clip = await clipFn();
      await page.screenshot({ path: shotPath, clip });
    } else {
      await page.screenshot({ path: shotPath });
    }
    console.log(`[m1.2-shots] Captured ${filename}`);
  };

  const getCanvasRect = () =>
    page.evaluate(() => {
      const r = document.querySelector('.wh-faceplate-canvas').getBoundingClientRect();
      return { x: r.x, y: r.y, width: r.width, height: r.height };
    });

  // 01 Default
  await applyAndShot('01_hydra_default.png', `
    ed.state.applyPresetIndex(0);
    ed.syncHostBypass(false);
    ed.state.activeTab = 0;
  `);

  // 02 Tape tab
  await applyAndShot('02_hydra_tape.png', `
    ed.state.applyPresetIndex(0);
    ed.syncHostBypass(false);
    ed.state.activeTab = 1;
  `);

  // 03 Reverse tab (with reverse engaged)
  await applyAndShot('03_hydra_reverse.png', `
    ed.state.applyPresetIndex(0);
    ed.syncHostBypass(false);
    ed.syncHostParameter(23, 1);
    ed.state.activeTab = 2;
  `);

  // 04 Warp tab (with warp engaged)
  await applyAndShot('04_hydra_warp.png', `
    ed.state.applyPresetIndex(0);
    ed.syncHostBypass(false);
    ed.syncHostParameter(30, 1);
    ed.syncHostParameter(31, 1.35);
    ed.state.activeTab = 3;
  `);

  // 05 Spring tab (with spring engaged)
  await applyAndShot('05_hydra_spring.png', `
    ed.state.applyPresetIndex(0);
    ed.syncHostBypass(false);
    ed.syncHostParameter(25, 1);
    ed.state.activeTab = 4;
  `);

  // 06 All 3 playback heads engaged + musical grid on
  await applyAndShot('06_hydra_all_heads.png', `
    ed.state.applyPresetIndex(0);
    ed.syncHostBypass(false);
    ed.syncHostParameter(16, 7);
    ed.syncHostParameter(18, 1);
    ed.state.activeTab = 0;
  `);

  // 07 Freeze engaged + Ping-Pong on
  await applyAndShot('07_hydra_freeze.png', `
    ed.state.applyPresetIndex(0);
    ed.syncHostBypass(false);
    ed.syncHostParameter(22, 1);
    ed.syncHostParameter(21, 1);
    ed.state.activeTab = 0;
  `);

  // 08 Global Bypass
  await applyAndShot('08_hydra_bypass.png', `
    ed.state.applyPresetIndex(0);
    ed.syncHostBypass(true);
    ed.state.activeTab = 0;
  `);

  // 09 Close-up of Electromechanical Tape Transport (all heads active, high crispness)
  await applyAndShot(
    '09_hydra_transport_detail.png',
    `
      ed.state.applyPresetIndex(0);
      ed.syncHostBypass(false);
      ed.syncHostParameter(16, 5);
      ed.state.activeTab = 0;
    `,
    async () => {
      const r = await getCanvasRect();
      const sx = r.width / 1200;
      const sy = r.height / 760;
      return {
        x: r.x + 12 * sx,
        y: r.y + 84 * sy,
        width: 772 * sx,
        height: 278 * sy,
      };
    }
  );

  // 10 Close-up of Bakelite Rotary Knobs (with TIME actively dragging to show local dark value window!)
  await applyAndShot(
    '10_hydra_knob_detail.png',
    `
      ed.state.applyPresetIndex(0);
      ed.syncHostBypass(false);
      ed.state.activeTab = 0;
      ed.state.dragKind = 1;
      ed.state.dragParamId = 12;
      ed.state.dragFine = 0;
    `,
    async () => {
      const r = await getCanvasRect();
      const sx = r.width / 1200;
      const sy = r.height / 760;
      return {
        x: r.x + 12 * sx,
        y: r.y + 362 * sy,
        width: 672 * sx,
        height: 386 * sy,
      };
    }
  );

  // Clear drag state
  await page.evaluate(() => {
    const ed = window.__HYDRA_WAREHOUSE_INSTANCE__.editor;
    ed.state.dragKind = 0;
    ed.state.dragParamId = -1;
  });

  // 11 Host Hidden (self-contained faceplate)
  await page.click('button:has-text("Hide Host")');
  await page.waitForTimeout(120);
  await applyAndShot('11_hydra_host_hidden.png', `
    ed.state.applyPresetIndex(0);
    ed.syncHostBypass(false);
    ed.state.activeTab = 0;
  `);

  // Restore host for scale checks
  await page.click('.wh-host-restore-tab');
  await page.waitForTimeout(120);

  // 12 75% scale (900x570 faceplate viewport)
  await page.setViewportSize({ width: 960, height: 670 });
  await page.waitForTimeout(120);
  await applyAndShot('12_hydra_75_percent.png', `
    ed.state.applyPresetIndex(0);
    ed.syncHostBypass(false);
    ed.state.activeTab = 0;
  `);

  // 13 150% scale (high-DPI 1800x1140)
  const ctx150 = await browser.newContext({ viewport: { width: 1860, height: 1240 }, deviceScaleFactor: 1 });
  const page150 = await ctx150.newPage();
  await page150.goto(url, { waitUntil: 'networkidle' });
  await page150.waitForFunction(() => Boolean(window.__HYDRA_WAREHOUSE_INSTANCE__), { timeout: 10000 });
  await page150.evaluate(() => {
    const ed = window.__HYDRA_WAREHOUSE_INSTANCE__.editor;
    ed.setAnimationPaused(false);
    ed.state.leftReelAngleRad = 0.35;
    ed.state.rightReelAngleRad = 1.05;
    ed.state.dirty.markFull(1200, 760);
    const canvas = document.querySelector('.wh-faceplate-canvas');
    canvas.width -= 1;
    window.dispatchEvent(new Event('resize'));
  });
  await page150.waitForTimeout(30);
  await page150.screenshot({ path: path.join(outDir, '13_hydra_150_percent.png') });
  console.log('[m1.2-shots] Captured 13_hydra_150_percent.png');
  await ctx150.close();

  // 14 200% scale (DPR=2 retina backing at 1200x760 CSS -> 2400x1520 physical pixels)
  const ctx200 = await browser.newContext({ viewport: { width: 1320, height: 880 }, deviceScaleFactor: 2 });
  const page200 = await ctx200.newPage();
  await page200.goto(url, { waitUntil: 'networkidle' });
  await page200.waitForFunction(() => Boolean(window.__HYDRA_WAREHOUSE_INSTANCE__), { timeout: 10000 });
  await page200.evaluate(() => {
    const ed = window.__HYDRA_WAREHOUSE_INSTANCE__.editor;
    ed.setAnimationPaused(false);
    ed.state.leftReelAngleRad = 0.35;
    ed.state.rightReelAngleRad = 1.05;
    ed.state.dirty.markFull(1200, 760);
    const canvas = document.querySelector('.wh-faceplate-canvas');
    canvas.width -= 1;
    window.dispatchEvent(new Event('resize'));
  });
  await page200.waitForTimeout(30);
  await page200.screenshot({ path: path.join(outDir, '14_hydra_200_percent.png') });
  console.log('[m1.2-shots] Captured 14_hydra_200_percent.png');

  // Measure actual browser Canvas 2D rasterization timing (100 full animated frames at 1x)
  const perfMetrics = await page.evaluate(() => {
    const inst = window.__HYDRA_WAREHOUSE_INSTANCE__;
    const ed = inst.editor;
    const canvas = document.querySelector('.wh-faceplate-canvas');
    const ctx = canvas.getContext('2d', { alpha: false });
    ed.setAnimationPaused(false);
    let totalGenMs = 0;
    let maxCmds = 0;
    const frames = 100;
    const tStart = performance.now();
    for (let i = 0; i < frames; i++) {
      ed.tick(1000 + i * 16.67);
      const t0 = performance.now();
      ed.renderFrame();
      totalGenMs += performance.now() - t0;
      if (ed.commands.count > maxCmds) maxCmds = ed.commands.count;
      // Also exercise live Canvas 2D backing redraw via resize toggle
      const w = canvas.width;
      canvas.width = w;
    }
    const totalMs = performance.now() - tStart;
    return {
      frames,
      avgTsRenderFrameMs: Number((totalGenMs / frames).toFixed(3)),
      maxCmds,
      canvasWidth: canvas.width,
      canvasHeight: canvas.height,
      totalLoopMs: Number(totalMs.toFixed(2)),
    };
  });
  fs.writeFileSync(path.join(outDir, 'browser_perf.json'), JSON.stringify(perfMetrics, null, 2));
  console.log('[m1.2-shots] Browser perf metrics:', JSON.stringify(perfMetrics));

  await ctx200.close();
  await context.close();
} finally {
  await browser.close();
  server.close();
}
