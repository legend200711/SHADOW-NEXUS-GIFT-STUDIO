// Re-renders the Founder's Hologram Series poster frames into client/img/holograms/*.webp.
// Run it after changing shared/holograms.js, with the studio running:
//   npm start   (in another terminal)
//   node scripts/hologram-thumbnails.cjs [http://localhost:4180]
// Uses the pre-installed Playwright/Chromium if available (dev only; not a runtime dependency).
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

(async () => {
  const base = process.argv[2] || 'http://localhost:4180';
  const outDir = path.join(__dirname, '..', 'client', 'img', 'holograms');
  fs.mkdirSync(outDir, { recursive: true });
  const b = await chromium.launch();
  const p = await b.newPage();
  await p.goto(`${base}/favicon.svg`);
  const out = await p.evaluate(async () => {
    const { HOLOGRAMS } = await import('/shared/holograms.js');
    const { createRenderer, renderToCanvas } = await import('/studio/renderer.js');
    const r = createRenderer({});
    const res = {};
    for (const h of HOLOGRAMS) {
      const d = h.build();
      res[h.sku] = renderToCanvas(r, d, d.animation.duration * d.animation.poster, { width: 384, background: false }).toDataURL('image/webp', 0.9);
    }
    return res;
  });
  for (const [sku, url] of Object.entries(out)) fs.writeFileSync(path.join(outDir, `${sku}.webp`), Buffer.from(url.split(',')[1], 'base64'));
  console.log(`Wrote ${Object.keys(out).length} thumbnails to ${outDir}`);
  await b.close();
})().catch((e) => { console.error(e.message); process.exit(1); });
