#!/usr/bin/env node
/**
 * HYDRA M1.2.1 — Before/After Visual Comparison, Scaling, Transport Continuity & Browser Perf Harness
 *
 * Captures the required 18 M1.2.1 screenshots under deterministic conditions:
 *   --phase before : 01_default_before.png, 03_transport_before.png,
 *                    05_knobs_before.png, 07_buttons_before.png
 *   --phase after  : 02_default_after.png, 04_transport_after.png,
 *                    06_knobs_after.png, 08_buttons_after.png,
 *                    09_all_heads_active.png .. 18_scale_200.png,
 *                    silent transport motion video (.webm), and separated
 *                    browser performance benchmarks (TS cmd gen, Canvas 2D draw,
 *                    complete frame time, and idle parking verification).
 *
 * Usage:
 *   NODE_PATH=$PWD/tools/phase6-listening-lab/node_modules \
 *     node scripts/capture_m1_2_1_screenshots.mjs --phase before --output-dir artifacts/m1_2_1_screenshots
 */

import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

let outDir = path.join(ROOT, 'artifacts/m1_2_1_screenshots');
let webDir = path.join(ROOT, 'host/web');
let phase = 'after';

for (let i = 2; i < process.argv.length; i++) {
  if (process.argv[i] === '--output-dir' && process.argv[i + 1]) outDir = path.resolve(process.argv[++i]);
  else if (process.argv[i] === '--web-dir' && process.argv[i + 1]) webDir = path.resolve(process.argv[++i]);
  else if (process.argv[i] === '--phase' && process.argv[i + 1]) phase = process.argv[++i];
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

async function applyDeterministicStateAndShot(targetPage, filename, mutatorJs, logicalClip = null) {
  await targetPage.evaluate((code) => {
    const inst = window.__HYDRA_WAREHOUSE_INSTANCE__;
    const ed = inst.editor;
    ed.setAnimationPaused(true);
    ed.state.dragKind = 0;
    ed.state.dragParamId = -1;
    ed.state.hoverKind = 0;
    ed.state.hoverTargetId = -1;
    ed.state.pressKind = 0;
    ed.state.pressTargetId = -1;
    const fn = new Function('ed', code);
    fn(ed);
    ed.state.leftReelAngleRad = 0.35;
    ed.state.rightReelAngleRad = 1.05;
    if (typeof ed.state.syncRollersToPose === 'function') {
      ed.state.syncRollersToPose(0.35, 1.05);
    }
    ed.state.dirty.markFull(1200, 760);
    const canvas = document.querySelector('.wh-faceplate-canvas');
    canvas.width -= 1;
    window.dispatchEvent(new Event('resize'));
  }, mutatorJs);
  await targetPage.waitForTimeout(40);

  const shotPath = path.join(outDir, filename);
  if (logicalClip) {
    const clip = await targetPage.evaluate((lc) => {
      const r = document.querySelector('.wh-faceplate-canvas').getBoundingClientRect();
      const sx = r.width / 1200;
      const sy = r.height / 760;
      return {
        x: Math.max(0, r.x + lc.x * sx),
        y: Math.max(0, r.y + lc.y * sy),
        width: lc.width * sx,
        height: lc.height * sy,
      };
    }, logicalClip);
    await targetPage.screenshot({ path: shotPath, clip });
  } else {
    await targetPage.screenshot({ path: shotPath });
  }
  console.log(`[m1.2.1-shots:${phase}] Captured ${filename}`);
}

try {
  // 1x viewport context (1360x900) for full-interface captures
  const ctx1x = await browser.newContext({
    viewport: { width: 1360, height: 900 },
    deviceScaleFactor: 1,
  });
  const page1x = await ctx1x.newPage();
  await page1x.goto(url, { waitUntil: 'networkidle' });
  await page1x.waitForFunction(() => Boolean(window.__HYDRA_WAREHOUSE_INSTANCE__), { timeout: 10000 });

  // 2x DPR viewport context (1360x900) for crisp mechanical/material detail crops
  const ctx2x = await browser.newContext({
    viewport: { width: 1360, height: 900 },
    deviceScaleFactor: 2,
  });
  const page2x = await ctx2x.newPage();
  await page2x.goto(url, { waitUntil: 'networkidle' });
  await page2x.waitForFunction(() => Boolean(window.__HYDRA_WAREHOUSE_INSTANCE__), { timeout: 10000 });

  const TRANSPORT_CLIP = { x: 12, y: 84, width: 772, height: 278 };
  const KNOBS_CLIP = { x: 12, y: 362, width: 672, height: 386 };
  const BUTTONS_CLIP = { x: 686, y: 8, width: 506, height: 472 };

  if (phase === 'before') {
    await applyDeterministicStateAndShot(
      page1x,
      '01_default_before.png',
      `
        ed.state.applyPresetIndex(0);
        ed.syncHostBypass(false);
        ed.state.activeTab = 0;
      `
    );

    await applyDeterministicStateAndShot(
      page2x,
      '03_transport_before.png',
      `
        ed.state.applyPresetIndex(0);
        ed.syncHostBypass(false);
        ed.syncHostParameter(16, 5);
        ed.state.activeTab = 0;
      `,
      TRANSPORT_CLIP
    );

    await applyDeterministicStateAndShot(
      page2x,
      '05_knobs_before.png',
      `
        ed.state.applyPresetIndex(0);
        ed.syncHostBypass(false);
        ed.state.activeTab = 0;
        ed.state.dragKind = 1;
        ed.state.dragParamId = 12;
        ed.state.dragFine = 0;
      `,
      KNOBS_CLIP
    );

    await applyDeterministicStateAndShot(
      page2x,
      '07_buttons_before.png',
      `
        ed.state.applyPresetIndex(0);
        ed.syncHostBypass(false);
        ed.state.activeTab = 0;
      `,
      BUTTONS_CLIP
    );
  } else {
    // 02 Default After
    await applyDeterministicStateAndShot(
      page1x,
      '02_default_after.png',
      `
        ed.state.applyPresetIndex(0);
        ed.syncHostBypass(false);
        ed.state.activeTab = 0;
      `
    );

    // 04 Transport After (identical preset, activeHeads=5, pose, viewport, and clip as 03)
    await applyDeterministicStateAndShot(
      page2x,
      '04_transport_after.png',
      `
        ed.state.applyPresetIndex(0);
        ed.syncHostBypass(false);
        ed.syncHostParameter(16, 5);
        ed.state.activeTab = 0;
      `,
      TRANSPORT_CLIP
    );

    // 06 Knobs After (identical preset, active drag on TIME, viewport, and clip as 05)
    await applyDeterministicStateAndShot(
      page2x,
      '06_knobs_after.png',
      `
        ed.state.applyPresetIndex(0);
        ed.syncHostBypass(false);
        ed.state.activeTab = 0;
        ed.state.dragKind = 1;
        ed.state.dragParamId = 12;
        ed.state.dragFine = 0;
      `,
      KNOBS_CLIP
    );

    // 08 Buttons After (identical preset, tab, viewport, and clip as 07)
    await applyDeterministicStateAndShot(
      page2x,
      '08_buttons_after.png',
      `
        ed.state.applyPresetIndex(0);
        ed.syncHostBypass(false);
        ed.state.activeTab = 0;
      `,
      BUTTONS_CLIP
    );

    // 09 All Heads Active
    await applyDeterministicStateAndShot(
      page1x,
      '09_all_heads_active.png',
      `
        ed.state.applyPresetIndex(0);
        ed.syncHostBypass(false);
        ed.syncHostParameter(16, 7);
        ed.syncHostParameter(18, 1);
        ed.state.activeTab = 0;
      `
    );

    // 10 Freeze Active
    await applyDeterministicStateAndShot(
      page1x,
      '10_freeze_active.png',
      `
        ed.state.applyPresetIndex(0);
        ed.syncHostBypass(false);
        ed.syncHostParameter(22, 1);
        ed.syncHostParameter(21, 1);
        ed.state.activeTab = 0;
      `
    );

    // 11 Bypass Active
    await applyDeterministicStateAndShot(
      page1x,
      '11_bypass_active.png',
      `
        ed.state.applyPresetIndex(0);
        ed.syncHostBypass(true);
        ed.state.activeTab = 0;
      `
    );

    // 12 Tape Section
    await applyDeterministicStateAndShot(
      page1x,
      '12_tape_section.png',
      `
        ed.state.applyPresetIndex(0);
        ed.syncHostBypass(false);
        ed.syncHostParameter(1, 24);
        ed.syncHostParameter(3, 18);
        ed.state.activeTab = 1;
      `
    );

    // 13 Reverse Section
    await applyDeterministicStateAndShot(
      page1x,
      '13_reverse_section.png',
      `
        ed.state.applyPresetIndex(0);
        ed.syncHostBypass(false);
        ed.syncHostParameter(23, 1);
        ed.state.activeTab = 2;
      `
    );

    // 14 Warp Section
    await applyDeterministicStateAndShot(
      page1x,
      '14_warp_section.png',
      `
        ed.state.applyPresetIndex(0);
        ed.syncHostBypass(false);
        ed.syncHostParameter(30, 1);
        ed.syncHostParameter(31, 1.35);
        ed.state.activeTab = 3;
      `
    );

    // 15 Spring Section
    await applyDeterministicStateAndShot(
      page1x,
      '15_spring_section.png',
      `
        ed.state.applyPresetIndex(0);
        ed.syncHostBypass(false);
        ed.syncHostParameter(25, 1);
        ed.state.activeTab = 4;
      `
    );

    // 16 Scale 75% (960x670 viewport -> ~900x570 faceplate)
    const ctx75 = await browser.newContext({ viewport: { width: 960, height: 670 }, deviceScaleFactor: 1 });
    const page75 = await ctx75.newPage();
    await page75.goto(url, { waitUntil: 'networkidle' });
    await page75.waitForFunction(() => Boolean(window.__HYDRA_WAREHOUSE_INSTANCE__), { timeout: 10000 });
    await applyDeterministicStateAndShot(
      page75,
      '16_scale_75.png',
      `
        ed.state.applyPresetIndex(0);
        ed.syncHostBypass(false);
        ed.state.activeTab = 0;
      `
    );
    await ctx75.close();

    // 17 Scale 150% (1860x1240 viewport -> ~1800x1140 faceplate)
    const ctx150 = await browser.newContext({ viewport: { width: 1860, height: 1240 }, deviceScaleFactor: 1 });
    const page150 = await ctx150.newPage();
    await page150.goto(url, { waitUntil: 'networkidle' });
    await page150.waitForFunction(() => Boolean(window.__HYDRA_WAREHOUSE_INSTANCE__), { timeout: 10000 });
    await applyDeterministicStateAndShot(
      page150,
      '17_scale_150.png',
      `
        ed.state.applyPresetIndex(0);
        ed.syncHostBypass(false);
        ed.state.activeTab = 0;
      `
    );
    await ctx150.close();

    // 18 Scale 200% (1320x880 CSS viewport at DPR=2 -> ~2400x1520 backing store)
    const ctx200 = await browser.newContext({ viewport: { width: 1320, height: 880 }, deviceScaleFactor: 2 });
    const page200 = await ctx200.newPage();
    await page200.goto(url, { waitUntil: 'networkidle' });
    await page200.waitForFunction(() => Boolean(window.__HYDRA_WAREHOUSE_INSTANCE__), { timeout: 10000 });
    await applyDeterministicStateAndShot(
      page200,
      '18_scale_200.png',
      `
        ed.state.applyPresetIndex(0);
        ed.syncHostBypass(false);
        ed.state.activeTab = 0;
      `
    );
    await ctx200.close();

    try {
    // Silent short video capture of running tape transport (across >1 full reel revolution)
    const videoTmpDir = path.join(outDir, '_video_tmp');
    fs.mkdirSync(videoTmpDir, { recursive: true });
    const ctxVid = await browser.newContext({
      viewport: { width: 1360, height: 900 },
      deviceScaleFactor: 1,
      recordVideo: { dir: videoTmpDir, size: { width: 1360, height: 900 } },
    });
    const pageVid = await ctxVid.newPage();
    await pageVid.goto(url, { waitUntil: 'networkidle' });
    await pageVid.waitForFunction(() => Boolean(window.__HYDRA_WAREHOUSE_INSTANCE__), { timeout: 10000 });
    await pageVid.evaluate(() => {
      const ed = window.__HYDRA_WAREHOUSE_INSTANCE__.editor;
      ed.state.applyPresetIndex(0);
      ed.syncHostBypass(false);
      ed.syncHostParameter(5, 100); // max tape speed (100%) to sweep >1 full reel revolution smoothly
      ed.syncHostParameter(16, 5);
      ed.setAnimationPaused(false);
    });
    await pageVid.waitForTimeout(3200);
    const vidObj = pageVid.video();
    await ctxVid.close();
    if (vidObj) {
      const recordedPath = await vidObj.path();
      if (recordedPath && fs.existsSync(recordedPath)) {
        const destVid = path.join(outDir, '19_transport_rotation_continuity.webm');
        fs.copyFileSync(recordedPath, destVid);
        console.log('[m1.2.1-shots:after] Captured silent transport video 19_transport_rotation_continuity.webm');
      }
    }

    } catch (err) {
      console.warn('[m1.2.1-shots:after] Video skipped (recorder unavailable): ' + String(err.message).split('\n')[0]);
    }
    fs.rmSync(path.join(outDir, "_video_tmp"), { recursive: true, force: true });

    // Separated Browser Performance Metrics (Section 21: A, B, C + Idle Behavior)
    // Load the production renderer only in the benchmark page. No resize events,
    // editor API changes or duplicate command generation in the timed loop.
    const { build } = await import('esbuild');
    const rendererBundle = await build({
      entryPoints: [path.join(ROOT, 'ui/backends/canvas/Canvas2DRenderer.ts')],
      bundle: true,
      format: 'iife',
      globalName: 'HydraBenchmark',
      write: false,
    });
    await page1x.addScriptTag({ content: rendererBundle.outputFiles[0].text });
    const perfReport = await page1x.evaluate(async () => {
      const percentile = (sorted, p) => {
        if (sorted.length === 0) return 0;
        const idx = Math.min(sorted.length - 1, Math.floor(sorted.length * p));
        return sorted[idx];
      };
      const summarize = (samples) => {
        const sorted = [...samples].sort((a, b) => a - b);
        const sum = sorted.reduce((acc, v) => acc + v, 0);
        return {
          samples: sorted.length,
          meanMs: Number((sum / Math.max(1, sorted.length)).toFixed(4)),
          p95Ms: Number(percentile(sorted, 0.95).toFixed(4)),
          maxMs: Number(sorted[sorted.length - 1].toFixed(4)),
          minMs: Number(sorted[0].toFixed(4)),
        };
      };

      const inst = window.__HYDRA_WAREHOUSE_INSTANCE__;
      const ed = inst.editor;
      ed.state.applyPresetIndex(0);
      ed.syncHostBypass(false);
      ed.syncHostParameter(5, 100);
      ed.syncHostParameter(16, 7);
      ed.setAnimationPaused(false);

      // Warmup
      for (let w = 0; w < 15; w++) {
        ed.tick(1000 + w * 16.6667);
        ed.renderFrame();
      }

      // A. TypeScript command generation time (200 frames cycling across all 5 tabs)
      const tsGenSamples = [];
      for (let i = 0; i < 200; i++) {
        ed.state.activeTab = i % 5;
        ed.tick(2000 + i * 16.6667);
        const t0 = performance.now();
        ed.renderFrame();
        tsGenSamples.push(performance.now() - t0);
      }

      // B measures synchronous Canvas submission. C also includes tick and generation.
      // Neither measures GPU completion or display refresh.
      const canvas = document.querySelector('.wh-faceplate-canvas');
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D context unavailable');
      const renderer = new window.HydraBenchmark.Canvas2DRenderer();
      const options = { logicalWidth: ed.state.width, logicalHeight: ed.state.height, dpr: window.devicePixelRatio || 1 };
      const completeFrameSamples = [];
      const canvas2dOnlySamples = [];
      renderer.render(ctx, ed.commands, options); // Warm the renderer's color cache.
      for (let i = 0; i < 120; i++) {
        ed.state.activeTab = i % 5;
        const tFrame0 = performance.now();
        ed.tick(6000 + i * 16.6667);
        ed.renderFrame();
        const tDraw = performance.now();
        renderer.render(ctx, ed.commands, options);
        const tEnd = performance.now();
        canvas2dOnlySamples.push(tEnd - tDraw);
        completeFrameSamples.push(tEnd - tFrame0);
      }

      // Idle behavior check: pause reels and verify zero repaints and rafActive === false over 350ms
      ed.setAnimationPaused(true);
      ed.state.dirty.clear();
      await new Promise((r) => setTimeout(r, 60));
      const m0 = inst.getRenderMetrics();
      await new Promise((r) => setTimeout(r, 350));
      const m1 = inst.getRenderMetrics();

      return {
        canvasBackingSize: { width: canvas.width, height: canvas.height },
        A_tsCommandGeneration: summarize(tsGenSamples),
        B_canvas2dRendering: summarize(canvas2dOnlySamples),
        C_completeBrowserFrame: summarize(completeFrameSamples),
        idleVerification: {
          paintsBeforeWait: m0.paintCount,
          paintsAfter350ms: m1.paintCount,
          extraIdlePaints: m1.paintCount - m0.paintCount,
          rafActiveWhilePaused: m1.rafActive,
        },
      };
    });

    fs.writeFileSync(path.join(outDir, 'browser_perf_m1_2_1.json'), JSON.stringify(perfReport, null, 2));
    console.log('[m1.2.1-shots:after] Browser performance report:', JSON.stringify(perfReport));
  }

  await ctx2x.close();
  await ctx1x.close();
} finally {
  await browser.close();
  server.close();
}
