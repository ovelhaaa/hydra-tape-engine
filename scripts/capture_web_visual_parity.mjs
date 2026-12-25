#!/usr/bin/env node
/**
 * HYDRA M2.1 — Deterministic Faceplate-Only Web Canvas 2D Visual Parity Capture
 *
 * Renders the exact 16 scenarios defined in `ui/tests/visual_parity_scenarios.json`
 * through the canonical TypeScript `HydraEditor` + `Canvas2DRenderer` inside headless
 * Chromium using the EXACT same bundled OFL `.ttf` fonts (`Barlow` and `IBM Plex Mono`)
 * shipped with the native VSTGUI preview.
 *
 * Output PNGs are exported straight from the `<canvas>` backing store at exact
 * target dimensions (900x570 .. 2400x1520) with zero web host chrome.
 *
 * Usage:
 *   NODE_PATH=$PWD/tools/phase6-listening-lab/node_modules \
 *     node scripts/capture_web_visual_parity.mjs --out-dir artifacts/visual-parity/web
 */

import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

let outDir = path.join(ROOT, 'artifacts/visual-parity/web');
let specPath = path.join(ROOT, 'ui/tests/visual_parity_scenarios.json');

for (let i = 2; i < process.argv.length; i++) {
  if (process.argv[i] === '--out-dir' && process.argv[i + 1]) {
    outDir = path.resolve(process.argv[++i]);
  } else if (process.argv[i] === '--spec' && process.argv[i + 1]) {
    specPath = path.resolve(process.argv[++i]);
  }
}

const spec = JSON.parse(fs.readFileSync(specPath, 'utf8'));
const fontsDir = path.resolve(ROOT, spec.fonts.bundledDir);
fs.mkdirSync(outDir, { recursive: true });

for (const fontEntry of spec.fonts.files) {
  const fPath = path.join(fontsDir, fontEntry.file);
  if (!fs.existsSync(fPath)) {
    throw new Error(`Missing required bundled font file: ${fPath}`);
  }
}

// Bundle HydraEditor + Canvas2DRenderer into an in-memory browser IIFE
const bundleResult = await build({
  stdin: {
    contents: `
      export { HydraEditor } from './ui/hydra/editor/HydraEditor.ts';
      export { Canvas2DRenderer } from './ui/backends/canvas/Canvas2DRenderer.ts';
    `,
    resolveDir: ROOT,
    loader: 'ts',
  },
  bundle: true,
  format: 'iife',
  globalName: 'HydraVisualParity',
  write: false,
  target: ['chrome114'],
});
const bundleJs = bundleResult.outputFiles[0].text;

const fontFaceCss = spec.fonts.files
  .map(
    (f) => `@font-face {
      font-family: '${f.family}';
      font-style: normal;
      font-weight: ${f.weight};
      font-display: block;
      src: url('/fonts/${f.file}') format('truetype');
    }`
  )
  .join('\n');

const harnessHtml = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>HYDRA Visual Parity Harness</title>
  <style>
    ${fontFaceCss}
    html, body {
      margin: 0;
      padding: 0;
      background: #000;
      overflow: hidden;
    }
    canvas {
      display: block;
    }
  </style>
</head>
<body>
  <canvas id="faceplate" width="1200" height="760"></canvas>
  <script src="/bundle.js"></script>
</body>
</html>`;

function startServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      if (urlPath === '/' || urlPath === '/index.html') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(harnessHtml);
        return;
      }
      if (urlPath === '/bundle.js') {
        res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8' });
        res.end(bundleJs);
        return;
      }
      if (urlPath.startsWith('/fonts/')) {
        const fontFile = path.basename(urlPath);
        const fullPath = path.join(fontsDir, fontFile);
        if (fullPath.startsWith(fontsDir) && fs.existsSync(fullPath)) {
          res.writeHead(200, { 'Content-Type': 'font/ttf' });
          fs.createReadStream(fullPath).pipe(res);
          return;
        }
      }
      res.writeHead(404);
      res.end('Not found');
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, url: `http://127.0.0.1:${addr.port}/` });
    });
  });
}

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

async function launchBrowser() {
  const preferredChannel = process.env.HYDRA_BROWSER_CHANNEL || 'chrome';
  const args = ['--no-sandbox', '--disable-dev-shm-usage'];
  if (preferredChannel !== 'chromium') {
    try {
      return await chromium.launch({ channel: preferredChannel, headless: true, args });
    } catch {
      // Fall back to Playwright-managed Chromium if system Chrome is unavailable
    }
  }
  return await chromium.launch({ headless: true, args });
}

const { server, url } = await startServer();
const browser = await launchBrowser();

try {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 1,
  });
  const page = await context.newPage();
  await page.goto(url, { waitUntil: 'networkidle' });

  const fontStatus = await page.evaluate(async () => {
    await Promise.all([
      document.fonts.load('500 16px "Barlow"'),
      document.fonts.load('700 16px "Barlow"'),
      document.fonts.load('500 16px "IBM Plex Mono"'),
      document.fonts.load('700 16px "IBM Plex Mono"'),
    ]);
    await document.fonts.ready;
    return {
      barlow500: document.fonts.check('500 16px "Barlow"'),
      barlow700: document.fonts.check('700 16px "Barlow"'),
      mono500: document.fonts.check('500 16px "IBM Plex Mono"'),
      mono700: document.fonts.check('700 16px "IBM Plex Mono"'),
      loadedCount: document.fonts.size,
    };
  });

  if (!fontStatus.barlow500 || !fontStatus.barlow700 || !fontStatus.mono500 || !fontStatus.mono700) {
    throw new Error(`Bundled OFL fonts did not load cleanly in Chromium: ${JSON.stringify(fontStatus)}`);
  }

  const manifestScenarios = [];

  for (const sc of spec.scenarios) {
    const result = await page.evaluate((scenario) => {
      const { HydraEditor, Canvas2DRenderer } = window.HydraVisualParity;
      const ed = new HydraEditor();
      const renderer = new Canvas2DRenderer();

      const tabBarY = 368.0 + 40.0 + 16.0;
      const tabCenterX = (idx) => 712.0 + (idx + 0.5) * (454.0 / 5.0);
      const presetNextX = 636.0 + 310.0 - 14.0;
      const presetY = 26.0 + 19.0;

      if (scenario.presetIndex > 0) {
        for (let i = 0; i < scenario.presetIndex; i++) {
          ed.onPointerDown(presetNextX, presetY, 0, 100.0 + i * 400.0);
          ed.onPointerUp();
        }
      }

      ed.syncHostBypass(Boolean(scenario.bypassed));

      if (scenario.activeTab > 0) {
        ed.onPointerDown(tabCenterX(scenario.activeTab), tabBarY, 0, 100.0);
        ed.onPointerUp();
      }

      for (const [paramId, value] of scenario.paramOverrides || []) {
        ed.syncHostParameter(paramId, value);
      }

      if (scenario.fixedTickMs > 0) {
        ed.setAnimationPaused(false);
        ed.tick(1000.0);
        const steps = Math.round(scenario.fixedTickMs / 20.0);
        for (let s = 1; s <= steps; s++) {
          ed.tick(1000.0 + s * 20.0);
        }
        ed.setAnimationPaused(true);
      } else {
        ed.setAnimationPaused(Boolean(scenario.pauseAnimation));
      }

      ed.renderFrame();

      const canvas = document.getElementById('faceplate');
      canvas.width = scenario.width;
      canvas.height = scenario.height;
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      renderer.render(ctx, ed.commands, {
        logicalWidth: 1200,
        logicalHeight: 760,
        dpr: 1,
      });

      const dataUrl = canvas.toDataURL('image/png');
      return {
        dataUrl,
        width: canvas.width,
        height: canvas.height,
        commands: ed.commands.count,
      };
    }, sc);

    const base64 = result.dataUrl.replace(/^data:image\/png;base64,/, '');
    const pngBuffer = Buffer.from(base64, 'base64');
    const outPath = path.join(outDir, sc.file);
    fs.writeFileSync(outPath, pngBuffer);

    manifestScenarios.push({
      id: sc.id,
      file: sc.file,
      width: result.width,
      height: result.height,
      scale: sc.scale,
      commands: result.commands,
      bytes: pngBuffer.length,
    });
    console.log(
      `[capture_web_visual_parity] ${sc.id} (${result.width}x${result.height}) cmds=${result.commands} bytes=${pngBuffer.length} -> ${sc.file}`
    );
  }

  const manifest = {
    renderer: 'HTML5-Canvas2D-Web',
    browser: browser.version(),
    fontsLoaded: fontStatus,
    scenarios: manifestScenarios,
  };
  fs.writeFileSync(
    path.join(outDir, 'web_visual_parity_manifest.json'),
    JSON.stringify(manifest, null, 2) + '\n'
  );
  console.log(`[capture_web_visual_parity] Wrote ${manifestScenarios.length} Web PNGs into ${outDir}`);
} finally {
  await browser.close();
  server.close();
}
