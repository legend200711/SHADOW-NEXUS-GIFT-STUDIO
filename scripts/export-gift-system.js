// Export the finished gift system as a self-contained, framework-free bundle for integration elsewhere.
//   npm run export                         -> dist/gift-system-export/
//   npm run export -- --out ./my-export    -> custom folder
//   npm run export -- --include-disabled   -> also export disabled/draft gifts
//   npm run export -- --fresh              -> export the pristine seeded catalog (in-memory DB, ignores local edits)
// Reads the local studio database (so gifts created in the Gift Laboratory are included). No network access.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { parseArgs } from 'node:util';
import { ROOT, loadConfig } from '../server/src/config.js';
import { createContext } from '../server/src/app.js';
import { seedIfEmpty } from '../server/src/db/seed.js';
import { runMigrations } from '../server/src/db/migrations.js';
import { renderGiftSVG } from '../shared/gift-art.js';
import { RARITIES, RARITY_META } from '../shared/rarity.js';
import { EFFECTS, COMMON_PARAMS, PRESETS } from '../shared/animation-schema.js';

const { values: a } = parseArgs({ options: { out: { type: 'string' }, 'include-disabled': { type: 'boolean' }, fresh: { type: 'boolean' } } });
const OUT = path.resolve(a.out ?? path.join(ROOT, 'dist/gift-system-export'));
const config = loadConfig(a.fresh ? { dbPath: ':memory:' } : {});
const ctx = createContext(config);
seedIfEmpty(ctx);
await runMigrations(ctx);

fs.rmSync(OUT, { recursive: true, force: true });
const write = (rel, data) => { const f = path.join(OUT, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, data); };
const copyDir = (from, to) => fs.cpSync(path.join(ROOT, from), path.join(OUT, to), { recursive: true });

// 1) Catalog ---------------------------------------------------------------
const categories = ctx.catalog.categories({ includeInactive: !!a['include-disabled'] });
const gifts = ctx.catalog.list({ includeAll: true })
  .filter((g) => a['include-disabled'] || g.status === 'published')
  .map((g) => {
    let artwork = `artwork/${g.sku}.svg`;
    if (g.hasCustomArtwork && g.artworkUrl.startsWith('/uploads/')) {
      const src = path.join(config.uploadDir, g.artworkUrl.slice('/uploads/'.length).split('?')[0]);
      if (fs.existsSync(src)) { artwork = `artwork/custom/${path.basename(src)}`; write(artwork, fs.readFileSync(src)); }
      else write(artwork, renderGiftSVG(g.art, { rarity: g.rarity, size: 512 }));
    } else if (g.artworkUrl.startsWith('/img/') && fs.existsSync(path.join(ROOT, 'client', g.artworkUrl.split('?')[0]))) {
      // bundled poster frames (Founder's Hologram Series)
      artwork = `artwork/${path.basename(g.artworkUrl.split('?')[0])}`;
      write(artwork, fs.readFileSync(path.join(ROOT, 'client', g.artworkUrl.split('?')[0])));
    } else {
      write(artwork, renderGiftSVG(g.art, { rarity: g.rarity, size: 512 }));
    }
    return {
      id: g.id, sku: g.sku, name: g.name, description: g.description, price: g.price, rarity: g.rarity,
      categoryId: g.category?.id ?? null, status: g.status, availability: g.availability, stock: g.stock,
      availableFrom: g.availableFrom, availableUntil: g.availableUntil, isMystery: g.isMystery,
      mysteryPool: g.mysteryPool ?? [], artwork, art: g.art, animation: g.animation,
    };
  });
const catalog = {
  format: 'shadow-nexus-gift-catalog', version: 1, generatedAt: new Date().toISOString(),
  currency: { name: 'Shadow Coins', simulated: true, note: 'Prices are in simulated coins. No real-money pricing is defined.' },
  rarities: RARITIES.map((id) => ({ id, ...RARITY_META[id] })),
  categories: categories.map((c) => ({ id: c.id, name: c.name, description: c.description, accent: c.accent, icon: c.icon, active: c.active ?? true })),
  gifts,
};
write('catalog.json', JSON.stringify(catalog, null, 2));
write('animation-schema.json', JSON.stringify({ commonParams: COMMON_PARAMS, effects: EFFECTS, presets: PRESETS }, null, 2));

// 2) Animation engine + shared modules (browser ESM, no build step) --------
copyDir('client/engine', 'engine');
copyDir('client/css/engine.css', 'engine/engine.css');
for (const f of ['rarity.js', 'animation-schema.js', 'gift-art.js']) copyDir(`shared/${f}`, `shared/${f}`);
copyDir('client/assets/fonts', 'assets/fonts');
copyDir('client/assets/fonts.css', 'assets/fonts.css');

// 3) Database schema for the gifting subsystem ----------------------------
const GIFT_TABLES = ['gift_categories', 'gifts', 'wallets', 'coin_transactions', 'promo_codes', 'promo_redemptions', 'gift_transactions', 'inventory_items', 'user_achievements'];
const statements = fs.readFileSync(path.join(ROOT, 'server/src/db/schema.sql'), 'utf8').split(/;\s*\n/).map((s) => s.trim()).filter(Boolean);
const pick = statements.filter((s) => GIFT_TABLES.some((t) => new RegExp(`(TABLE IF NOT EXISTS|ON) ${t}\\b`).test(s.replace(/^(--.*\n)+/, ''))));
write('schema/gifting.sql', `-- Gifting subsystem schema (SQLite dialect) exported from Shadow Nexus Gift Studio.\n-- Foreign keys reference a host "users(id)" table, which you map to your own user table.\n\n${pick.map((s) => s + ';').join('\n\n')}\n`);

// 4) Standalone demo page --------------------------------------------------
write('demo.html', `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Gift System Export — Demo</title>
<link rel="stylesheet" href="assets/fonts.css"><link rel="stylesheet" href="engine/engine.css">
<style>body{margin:0;background:#05070d;color:#eaf3ff;font:14px Inter,system-ui,sans-serif;padding:24px}h1{font-family:Orbitron,sans-serif;font-size:20px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px}button{all:unset;cursor:pointer;background:#0d1426;border:1px solid #1d2a48;border-radius:14px;padding:10px;text-align:center}
button:hover{border-color:#2ee6ff}img{width:100%;aspect-ratio:1}small{color:#8da0bf;display:block}label{display:inline-flex;gap:6px;margin:0 16px 16px 0}</style></head>
<body><h1>Gift System Export — animation demo</h1>
<p>Serve this folder over HTTP (e.g. <code>npx serve</code> or <code>python3 -m http.server</code>) — ES modules do not load from <code>file://</code>.</p>
<label><input type="checkbox" id="rm"> Reduced motion</label><label>Intensity <select id="int"><option>low</option><option selected>normal</option><option>high</option></select></label>
<div class="grid" id="grid"></div>
<script type="module">
import { NexusGiftEngine } from './engine/nexus-gift-engine.js';
const engine = new NexusGiftEngine({ reducedMotion: 'auto' });
const { gifts } = await (await fetch('catalog.json')).json();
const grid = document.getElementById('grid');
for (const g of gifts) {
  const b = document.createElement('button');
  b.innerHTML = '<img alt="" src="' + g.artwork + '"><strong></strong><small></small>';
  b.querySelector('strong').textContent = g.name;
  b.querySelector('small').textContent = g.rarity + ' · ' + g.price + ' coins';
  b.onclick = () => {
    engine.setOptions({ reducedMotion: document.getElementById('rm').checked ? true : 'auto', intensity: document.getElementById('int').value });
    engine.play({ preview: true, gift: { name: g.name, rarity: g.rarity, artworkUrl: g.artwork, animation: g.animation }, sender: { displayName: 'Demo Sender' }, message: 'Exported gift preview' });
  };
  grid.append(b);
}
</script></body></html>
`);

// 5) Integration guide + manifest -------------------------------------------
copyDir('docs/INTEGRATION.md', 'INTEGRATION.md');
const files = [];
const walk = (dir) => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory()) walk(p); else files.push(p); } };
walk(OUT);
write('manifest.json', JSON.stringify({
  name: 'shadow-nexus-gift-system', generatedAt: catalog.generatedAt, gifts: gifts.length, categories: categories.length,
  files: files.map((f) => ({ path: path.relative(OUT, f).split(path.sep).join('/'), sha256: crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex') })),
}, null, 2));

ctx.db.close();
console.log(`Exported ${gifts.length} gifts in ${categories.length} categories to ${path.relative(process.cwd(), OUT) || OUT}`);
console.log('  catalog.json · artwork/ · engine/ · shared/ · schema/gifting.sql · animation-schema.json · demo.html · INTEGRATION.md · manifest.json');
