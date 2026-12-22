// Frame-accurate renderer for the flythrough.
//
// Usage (after `npm i playwright three@0.169.0` and serving the repo root over HTTP):
//   THREE_DIR=/path/to/node_modules/three BASE=http://localhost:8765 \
//     node tools/flythrough/render.cjs /path/to/frames 30 1920 1080
//
// Set STILLS="2,5,8" to render only those times (in seconds) for a quick check.
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const [, , outDir, fpsArg = '30', wArg = '1920', hArg = '1080'] = process.argv;
const FPS = +fpsArg, W = +wArg, H = +hArg;
const THREE_DIR = process.env.THREE_DIR;
const BASE = process.env.BASE || 'http://localhost:8765';
if (!outDir || !THREE_DIR) {
  console.error('usage: THREE_DIR=... node render.cjs <outDir> [fps] [w] [h]');
  process.exit(1);
}
fs.mkdirSync(outDir, { recursive: true });

(async () => {
  const browser = await chromium.launch({
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'],
  });
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.error('pageerror:', e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.error('console:', m.text()); });

  // Serve the three.js CDN imports from the local npm copy.
  await page.route(/unpkg\.com\/three@0\.169\.0\//, async (route) => {
    const u = new URL(route.request().url());
    const rel = u.pathname.replace(/^\/three@0\.169\.0\//, '');
    await route.fulfill({
      path: path.join(THREE_DIR, rel),
      contentType: 'application/javascript',
      headers: { 'Access-Control-Allow-Origin': '*' },
    });
  });
  // Google Fonts are not reachable from the render box; fall back to the system sans.
  await page.route(/fonts\.googleapis\.com|fonts\.gstatic\.com/, (r) => r.abort());

  await page.goto(`${BASE}/tools/flythrough/index.html?render=1`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.READY === true, null, { timeout: 120000 });

  let times;
  if (process.env.STILLS) {
    times = process.env.STILLS.split(',').map(Number);
  } else {
    const total = await page.evaluate(() => window.DUR);
    const n = Math.round(total * FPS);
    times = Array.from({ length: n }, (_, i) => i / FPS);
  }

  const t0 = Date.now();
  for (let i = 0; i < times.length; i++) {
    const t = times[i];
    await page.evaluate((tt) => window.setTime(tt), t);
    const name = process.env.STILLS
      ? `still-${String(t).replace('.', '_')}s.png`
      : `f${String(i).padStart(4, '0')}.png`;
    await page.screenshot({ path: path.join(outDir, name), type: 'png' });
    if (i % 30 === 0) console.error(`frame ${i + 1}/${times.length} t=${t.toFixed(2)}s (${((Date.now() - t0) / 1000).toFixed(0)}s)`);
  }
  console.error(`done ${times.length} frames in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
