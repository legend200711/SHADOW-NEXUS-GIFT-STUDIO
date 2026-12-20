// Procedurally generated artwork: gifts, avatars and cover images (all local SVG).
import { Router } from 'express';
import { renderGiftSVG, normalizeArt } from '../../../../shared/gift-art.js';
import { RARITIES } from '../../../../shared/rarity.js';

const PALETTES = [
  ['#2ee6ff', '#1f6bff'], ['#39ff88', '#0fa968'], ['#b45cff', '#4b1fff'], ['#ff4d8d', '#8b2bff'],
  ['#ffb02e', '#ff4d1f'], ['#4cc9ff', '#39ff88'], ['#ff7ad9', '#2ee6ff'], ['#8fe8ff', '#5a3dff'],
];
const hash = (s) => [...String(s)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function artRoutes(ctx) {
  const r = Router();
  const send = (res, svg) => res.type('image/svg+xml').set('Cache-Control', 'public, max-age=3600').send(svg);

  r.get('/gift/:id.svg', (req, res) => {
    const g = ctx.catalog.row(req.params.id);
    if (!g) return res.status(404).end();
    send(res, renderGiftSVG(JSON.parse(g.art_json), { rarity: g.rarity, size: Number(req.query.size) || 256 }));
  });

  // Live preview of an unsaved art spec (used by the Gift Laboratory).
  r.get('/preview.svg', (req, res) => {
    let spec = {};
    try { spec = JSON.parse(req.query.spec || '{}'); } catch { /* ignore */ }
    const rarity = RARITIES.includes(req.query.rarity) ? req.query.rarity : 'common';
    send(res, renderGiftSVG(normalizeArt(spec), { rarity }));
  });

  r.get('/avatar.svg', (req, res) => {
    const seed = String(req.query.seed || 'nexus');
    const name = String(req.query.name || seed);
    const h = hash(seed);
    const [a, b] = PALETTES[h % PALETTES.length];
    const initials = name.split(/[\s_]+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || '?';
    const angle = h % 360;
    const shapes = Array.from({ length: 5 }, (_, i) => {
      const x = (h >>> (i * 3)) % 100, y = (h >>> (i * 4 + 1)) % 100, rr = 8 + ((h >>> i) % 22);
      return `<circle cx="${x}" cy="${y}" r="${rr}" fill="#fff" opacity="${0.04 + (i % 3) * 0.03}"/>`;
    }).join('');
    send(res, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="200" height="200">
<defs><linearGradient id="a" gradientTransform="rotate(${angle} .5 .5)"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>
<radialGradient id="v" cx="50%" cy="40%" r="70%"><stop offset=".5" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".55"/></radialGradient></defs>
<rect width="100" height="100" fill="#060912"/><rect width="100" height="100" fill="url(#a)" opacity=".85"/>${shapes}<rect width="100" height="100" fill="url(#v)"/>
<text x="50" y="50" dy=".35em" text-anchor="middle" font-family="Segoe UI,Roboto,Helvetica,Arial,sans-serif" font-weight="700" font-size="38" fill="#fff" fill-opacity=".95">${esc(initials)}</text></svg>`);
  });

  r.get('/cover.svg', (req, res) => {
    const h = hash(req.query.seed || 'nexus');
    const [a, b] = PALETTES[h % PALETTES.length];
    const bolts = Array.from({ length: 3 }, (_, i) => {
      let x = 150 + ((h >>> (i * 5)) % 900), y = 0, d = `M${x} 0`;
      while (y < 300) { y += 20 + ((h >>> (y % 13)) % 30); x += ((h >>> ((y + i) % 17)) % 60) - 30; d += ` L${x} ${y}`; }
      return `<path d="${d}" stroke="${i % 2 ? b : a}" stroke-width="${1 + (i % 2)}" fill="none" opacity=".5" filter="url(#g)"/>`;
    }).join('');
    send(res, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 300" preserveAspectRatio="xMidYMid slice" width="1200" height="300">
<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#05070f"/><stop offset=".6" stop-color="#0a1230"/><stop offset="1" stop-color="#03040a"/></linearGradient>
<radialGradient id="o1" cx="${20 + (h % 30)}%" cy="30%" r="45%"><stop offset="0" stop-color="${a}" stop-opacity=".45"/><stop offset="1" stop-color="${a}" stop-opacity="0"/></radialGradient>
<radialGradient id="o2" cx="${60 + (h % 30)}%" cy="80%" r="50%"><stop offset="0" stop-color="${b}" stop-opacity=".4"/><stop offset="1" stop-color="${b}" stop-opacity="0"/></radialGradient>
<filter id="g"><feGaussianBlur stdDeviation="2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
<pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M40 0H0V40" fill="none" stroke="#fff" stroke-opacity=".04"/></pattern></defs>
<rect width="1200" height="300" fill="url(#bg)"/><rect width="1200" height="300" fill="url(#grid)"/><rect width="1200" height="300" fill="url(#o1)"/><rect width="1200" height="300" fill="url(#o2)"/>${bolts}</svg>`);
  });
  return r;
}
