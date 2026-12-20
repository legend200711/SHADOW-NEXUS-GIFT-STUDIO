// Built-in 3D gift models (hearts, flowers, royalty, music…), modelled procedurally like the creatures:
// each is a hierarchy of named parts (pivoted where they move) so they animate on their own, and
// accent geometry is drawn in the material's accent colour so a model can be two-tone.
// Models stand on y = 0, are about 2 units tall and face +z.
import * as THREE from 'three';
import { loft, prof, blob, horn, place, feather, lathe } from './geometry.js';
import { rig, sym, setRot } from './creatures.js';

const T = THREE;
const TAU = Math.PI * 2;
export const cyl = (rt, rb, h, pos = [0, 0, 0], rot = [0, 0, 0], seg = 24) => place(new T.CylinderGeometry(rt, rb, h, seg), { pos, rot });
export const box = (w, h, d, pos = [0, 0, 0], rot = [0, 0, 0]) => place(new T.BoxGeometry(w, h, d), { pos, rot });
export const sph = (r, pos = [0, 0, 0], scale = [1, 1, 1], w = 24, h = 16) => place(new T.SphereGeometry(r, w, h), { pos, scale });
export const tor = (R, r, pos = [0, 0, 0], rot = [0, 0, 0], arc = TAU, ts = 48) => place(new T.TorusGeometry(R, r, 10, ts, arc), { pos, rot });
export const cone = (r, h, pos = [0, 0, 0], rot = [0, 0, 0], seg = 16) => place(new T.ConeGeometry(r, h, seg), { pos, rot });
/** Faceted look: drop shared normals so every face is lit on its own (gems, crystals, rocks). */
export const flat = (g) => { const n = g.index ? g.toNonIndexed() : g; n.deleteAttribute('normal'); return n; };
export const tube = (pts, r, { closed = false, seg = 64, rad = 8 } = {}) => new T.TubeGeometry(new T.CatmullRomCurve3(pts.map((p) => new T.Vector3(...p)), closed, 'centripetal'), seg, r, rad, closed);
export function extrude(shape, depth, { bevel = 0.04, segs = 3, curve = 24, pos, rot, scale } = {}) {
  const g = new T.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel * 0.8, bevelSegments: segs, curveSegments: curve });
  g.translate(0, 0, -depth / 2);
  return place(g, { pos, rot, scale });
}
export const ring = (n, f) => Array.from({ length: n }, (_, i) => f(i, (i / n) * TAU));
export function heartShape() {
  const s = new T.Shape();
  s.moveTo(0, -0.55);
  s.bezierCurveTo(0.12, -0.36, 0.6, -0.18, 0.6, 0.16);
  s.bezierCurveTo(0.6, 0.46, 0.3, 0.6, 0, 0.34);
  s.bezierCurveTo(-0.3, 0.6, -0.6, 0.46, -0.6, 0.16);
  s.bezierCurveTo(-0.6, -0.18, -0.12, -0.36, 0, -0.55);
  return s;
}
export const heart = (size = 1, { depth = 0.22, bevel = 0.16, curve = 28, segs = 6, pos = [0, 1.1, 0], rot = [0, 0, 0] } = {}) => extrude(heartShape(), depth, { bevel, segs, curve, pos, rot, scale: [size, size, size] });
export function starShape(n = 5, r1 = 0.5, r2 = 0.22) {
  const s = new T.Shape();
  for (let i = 0; i <= n * 2; i++) { const a = Math.PI / 2 + (i / (n * 2)) * TAU, r = i % 2 ? r2 : r1; i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
  return s;
}
export const star = (r1, r2, depth, o = {}) => extrude(starShape(5, r1, r2), depth, { bevel: depth * 0.4, segs: 2, curve: 4, ...o });
const heartOutline = (k, cy, n = 90) => heartShape().getSpacedPoints(n).slice(0, -1).map((p) => [p.x * k, cy + p.y * k]);
const leaf = (len, wid, pos, rot) => place(feather(len, wid, { curl: 0.12, tipCurve: 0.05, thick: 0.02 }), { pos, rot });
/** Rose bloom: layers of cupped petals (spherical shell pieces) that curl inward at the centre and open outward. */
function roseBloom(cx, cy, cz, { size = 1, open = 0.5, layers = 4 } = {}) {
  const out = [blob([cx, cy + 0.06 * size, cz], [0.07 * size, 0.1 * size, 0.07 * size])];
  for (let l = 0; l < layers; l++) {
    const n = 3 + l, r = (0.09 + l * 0.055) * size, th0 = Math.PI * (0.12 + (l / layers) * 0.38 * (0.5 + open));
    for (let i = 0; i < n; i++) {
      const g = new T.SphereGeometry(r, 10, 8, (i / n) * TAU + l * 1.1, (TAU / n) * 1.45, th0, Math.PI * 0.92 - th0);
      g.scale(1 + l * 0.08 * open, 1.05, 1 + l * 0.08 * open);
      g.translate(cx, cy + r * 0.45, cz);
      out.push(g);
    }
  }
  // outer sepals / guard petals bent outward
  for (let i = 0; i < 5; i++) out.push(place(feather(0.26 * size, 0.13 * size, { curl: -0.12, thick: 0.012 }), { pos: [cx, cy - 0.02 * size, cz], rot: [1.25, (i / 5) * TAU, 0] }));
  return out;
}

// ── Hearts ───────────────────────────────────────────────────────────────────────────────
function heartGreen() {
  const R = rig('heartGreen');
  const h = R.part('heart', [0, 1.1, 0]);
  R.add(h, heart(1.25));
  const v = R.part('vines', [0, 1.1, 0], h);
  const ol = heartOutline(1.42, 1.1);
  R.accent(v, tube(ol.map(([x, y], i) => [x, y, 0.2 * Math.sin(i * 0.42)]), 0.028, { closed: true, seg: 160 }));
  R.accent(v, tube(ol.map(([x, y], i) => [x * 0.98, y, -0.2 * Math.sin(i * 0.42 + 1.2)]), 0.02, { closed: true, seg: 160 }));
  for (let i = 0; i < ol.length; i += 7) { const [x, y] = ol[i]; R.accent(v, leaf(0.22, 0.1, [x, y, 0.18 * Math.sin(i * 0.42)], [0.4, 0, Math.atan2(y - 1.1, x) - Math.PI / 2 + 0.8])); }
  R.accent(v, ...[[-0.4, 1.62], [0.45, 1.58], [0, 0.42]].map(([x, y]) => sph(0.05, [x, y, 0.25])));
  return R.finish();
}
function heartBlue() {
  const R = rig('heartBlue');
  const h = R.part('heart', [0, 1.1, 0]);
  R.add(h, heart(1.2));
  // an electric crack running across the face
  R.accent(h, tube([[-0.52, 1.3, 0.24], [-0.2, 1.18, 0.29], [-0.08, 1.32, 0.3], [0.16, 1.02, 0.29], [0.06, 0.92, 0.28], [0.36, 0.72, 0.22]], 0.022, { seg: 40 }));
  const a = R.part('ringA', [0, 1.1, 0], h), b = R.part('ringB', [0, 1.1, 0], h);
  R.accent(a, tor(0.95, 0.02, [0, 1.1, 0], [Math.PI / 2.3, 0.3, 0], TAU, 96), sph(0.06, [0.95, 1.1, 0]));
  R.accent(b, tor(1.05, 0.016, [0, 1.1, 0], [Math.PI / 1.7, -0.5, 0.4], TAU, 96), sph(0.05, [-1.0, 1.15, 0.2]));
  return R.finish();
}
function heartPurple() {
  const R = rig('heartPurple');
  const h = R.part('heart', [0, 1.1, 0]);
  R.add(h, heart(1.18, { depth: 0.3, bevel: 0.2 }));
  const r = R.part('ribbon', [0, 1.1, 0], h);
  const pts = []; for (let i = 0; i <= 80; i++) { const u = i / 80, a = u * TAU * 1.5; pts.push([Math.cos(a) * 0.82, 0.45 + u * 1.3, Math.sin(a) * 0.5]); }
  R.accent(r, tube(pts, 0.035, { seg: 160 }));
  R.accent(r, ...[[0.1, 1.98, 0], [-0.22, 2.08, 0.1], [0.3, 2.12, -0.05]].map((p, i) => star(0.09 - i * 0.015, 0.035, 0.03, { pos: p })));
  return R.finish();
}
function heartGolden() {
  const R = rig('heartGolden');
  const h = R.part('heart', [0, 1.05, 0]);
  R.add(h, heart(1.05, { pos: [0, 1.05, 0], depth: 0.26 }));
  // keyhole
  R.accent(h, sph(0.07, [0, 1.13, 0.3]), cone(0.07, 0.18, [0, 0.99, 0.3], [0, 0, Math.PI]));
  const f = R.part('frame', [0, 1.05, 0], h);
  const ol = heartOutline(1.32, 1.05);
  R.accent(f, tube(ol.map(([x, y]) => [x, y, 0]), 0.05, { closed: true, seg: 140 }));
  for (let i = 0; i < ol.length; i += 9) { const [x, y] = ol[i]; R.accent(f, tor(0.07, 0.016, [x * 1.08, 1.05 + (y - 1.05) * 1.08, 0], [0, 0, i])); }
  const c = R.part('crown', [0, 1.72, 0], h);
  R.add(c, cyl(0.18, 0.2, 0.08, [0, 1.74, 0], [0, 0, 0], 20), ...ring(5, (i, a) => cone(0.035, 0.14, [Math.cos(a) * 0.18, 1.84, Math.sin(a) * 0.18])));
  return R.finish();
}
function heartCrystal() {
  const R = rig('heartCrystal');
  const h = R.part('heart', [0, 1.1, 0]);
  R.add(h, flat(extrude(heartShape(), 0.3, { bevel: 0.22, segs: 1, curve: 4, pos: [0, 1.1, 0], scale: [1.25, 1.25, 1.25] })));
  const s = R.part('shards', [0, 1.1, 0], h);
  R.accent(s, ...ring(6, (i, a) => flat(place(new T.OctahedronGeometry(0.08 + (i % 3) * 0.03, 0), { pos: [Math.cos(a) * 1.05, 1.1 + Math.sin(a * 2) * 0.35, Math.sin(a) * 0.5], scale: [1, 1.8, 1], rot: [i, i * 2, 0] }))));
  return R.finish();
}
function angelWing() {
  const out = [];
  for (let i = 0; i < 7; i++) out.push(place(feather(0.7 - i * 0.05, 0.13, { curl: 0.08 }), { pos: [0.55, 1.2, -0.12], rot: [0, 0, -0.35 - i * 0.2] }));
  for (let i = 0; i < 5; i++) out.push(place(feather(0.4, 0.1, { curl: 0.06 }), { pos: [0.55, 1.2, -0.1], rot: [0, 0, -0.45 - i * 0.22] }));
  return out;
}
function heartAngel() {
  const R = rig('heartAngel');
  const h = R.part('heart', [0, 1.05, 0]);
  R.add(h, heart(1.05, { pos: [0, 1.05, 0] }));
  const wl = R.part('wingL', [0.5, 1.2, -0.12], h), wr = R.part('wingR', [-0.5, 1.2, -0.12], h);
  const w = angelWing();
  R.add(wl, w); R.add(wr, w.map((g) => { const c = g.clone(); c.scale(-1, 1, 1); return c; }));
  const halo = R.part('halo', [0, 1.85, 0], h);
  R.accent(halo, tor(0.32, 0.035, [0, 1.85, 0], [Math.PI / 2, 0, 0], TAU, 64));
  return R.finish();
}
const beat = (p, t, k, base = 1) => p && p.scale.setScalar(base + 0.05 * k * Math.pow(Math.max(0, Math.sin(t * 3.2)), 6));
const heartMotion = (P, t, k) => { beat(P.heart, t, k); setRot(P.heart, 0, 0.25 * k * Math.sin(t * 0.6)); };

// ── Flowers and nature ───────────────────────────────────────────────────────────────────
function stemWithLeaves(R, part, top, { lean = 0.08 } = {}) {
  R.accent(part, loft([[0, 0, 0], [lean, top * 0.4, 0.04], [-lean * 0.5, top * 0.75, 0], [0, top, 0]], () => 0.035, { seg: 24, radial: 8 }));
  R.accent(part, leaf(0.4, 0.17, [0.02, top * 0.35, 0], [0.3, 0.4, -1.0]), leaf(0.36, 0.15, [-0.02, top * 0.55, 0], [0.3, -0.5, 1.1]));
  R.accent(part, ...[0.25, 0.48, 0.66].map((y, i) => horn([0, top * y, 0], [i % 2 ? 0.06 : -0.06, top * y + 0.02, 0.03], 0.012)));
}
function blueRose() {
  const R = rig('blueRose');
  const stem = R.part('stem', [0, 0, 0]);
  stemWithLeaves(R, stem, 1.45);
  const b = R.part('bloom', [0, 1.45, 0], stem);
  R.accent(b, ...ring(5, (i, a) => horn([0, 1.42, 0], [Math.cos(a) * 0.2, 1.36, Math.sin(a) * 0.2], 0.03)));
  R.add(b, roseBloom(0, 1.58, 0, { size: 1.5, open: 0.55 }));
  return R.finish();
}
function emeraldRose() {
  const R = rig('emeraldRose');
  const base = R.part('base', [0, 0, 0]);
  R.accent(base, lathe([[0, 0], [0.62, 0], [0.64, 0.06], [0.56, 0.12], [0.58, 0.18], [0, 0.18]], { segments: 48 }));
  const dome = R.part('dome', [0, 0.18, 0], base);
  R.accent(dome, lathe([[0.52, 0.18], [0.53, 1.2], [0.48, 1.6], [0.3, 1.86], [0.1, 1.93], [0.05, 2.02], [0, 2.04]], { segments: 48 }));
  const rose = R.part('rose', [0, 0.18, 0], base);
  R.add(rose, loft([[0, 0.18, 0], [0.05, 0.6, 0], [0, 1.05, 0]], () => 0.03, { seg: 16, radial: 8 }), leaf(0.3, 0.13, [0, 0.55, 0], [0.3, 0.3, -1.1]));
  R.add(rose, roseBloom(0, 1.15, 0, { size: 1.15, open: 0.9 }));
  R.add(rose, ...[[0.22, 0.24, 0.1], [-0.18, 0.22, -0.12]].map((p, i) => place(lathe([[0, 0], [0.08, 0.02], [0.12, 0.04]], { segments: 6, phiLength: 1.6 }), { pos: p, rot: [0.2, i * 2, 0] })));
  return R.finish();
}
function butterflyWing() {
  const up = new T.Shape(); up.moveTo(0, 0); up.bezierCurveTo(0.25, 0.55, 0.85, 0.85, 0.95, 0.45); up.bezierCurveTo(1.0, 0.15, 0.55, 0.02, 0, 0);
  const lo = new T.Shape(); lo.moveTo(0, 0); lo.bezierCurveTo(0.55, -0.05, 0.78, -0.35, 0.62, -0.62); lo.bezierCurveTo(0.45, -0.8, 0.15, -0.45, 0, 0);
  return [extrude(up, 0.012, { bevel: 0.006, segs: 1 }), extrude(lo, 0.012, { bevel: 0.006, segs: 1 })];
}
function butterfly() {
  const R = rig('butterfly');
  const body = R.part('body', [0, 1.15, 0]);
  R.add(body, loft([[0, 0.7, 0], [0, 1.0, 0.02], [0, 1.3, 0], [0, 1.45, 0]], prof([[0, 0.025], [0.3, 0.06], [0.75, 0.05], [1, 0.07]]), { ref: [0, 0, 1] }), blob([0, 1.5, 0.01], [0.07, 0.07, 0.07]));
  R.accent(body, ...sym(tube([[0.02, 1.55, 0.02], [0.12, 1.75, 0.06], [0.2, 1.88, 0.02]], 0.008, { seg: 16 })), ...sym(sph(0.025, [0.2, 1.88, 0.02])));
  const wl = R.part('wingL', [0.03, 1.18, 0], body), wr = R.part('wingR', [-0.03, 1.18, 0], body);
  const [u, l] = butterflyWing();
  const place2 = (g, flip) => { g.translate(0.03, 1.18, 0); if (flip) g.scale(-1, 1, 1); return g; };
  R.add(wl, place2(u.clone(), false), place2(l.clone(), false)); R.add(wr, place2(u.clone(), true), place2(l.clone(), true));
  // wing spots
  R.accent(wl, sph(0.08, [0.62, 1.68, 0.02], [1, 1, 0.2]), sph(0.06, [0.42, 0.75, 0.02], [1, 1, 0.2]));
  R.accent(wr, sph(0.08, [-0.62, 1.68, 0.02], [1, 1, 0.2]), sph(0.06, [-0.42, 0.75, 0.02], [1, 1, 0.2]));
  wl.rotation.y = -0.35; wr.rotation.y = 0.35;
  return R.finish();
}
const butterflyMotion = (P, t, k) => { const f = Math.sin(t * 6) * 0.55 * k; setRot(P.wingL, 0, -f); setRot(P.wingR, 0, f); setRot(P.body, 0.1 * k * Math.sin(t), 0.3 * k * Math.sin(t * 0.4)); };
function treeOfLife() {
  const R = rig('treeOfLife');
  const trunk = R.part('trunk', [0, 0, 0]);
  R.add(trunk, loft([[0, 0, 0], [0.05, 0.4, 0], [-0.04, 0.8, 0.02], [0, 1.1, 0]], prof([[0, 0.2], [0.3, 0.12], [1, 0.1]]), { twist: (u) => u * 4, bump: (u, a) => 1 + 0.15 * Math.sin(a * 5 + u * 8) }));
  for (const [x, y, z] of [[0.55, 1.5, 0.1], [-0.5, 1.55, -0.1], [0.1, 1.75, -0.4], [-0.15, 1.7, 0.45], [0.3, 1.85, 0.3]]) R.add(trunk, loft([[0, 1.0, 0], [x * 0.5, y - 0.3, z * 0.5], [x, y, z]], prof([[0, 0.07], [1, 0.02]]), { seg: 12, radial: 8 }));
  for (const a of [0, 1.3, 2.6, 3.9, 5.2]) R.add(trunk, loft([[0, 0.1, 0], [Math.cos(a) * 0.3, 0.02, Math.sin(a) * 0.3], [Math.cos(a) * 0.6, 0, Math.sin(a) * 0.6]], prof([[0, 0.07], [1, 0.015]]), { seg: 12, radial: 8 }));
  const c = R.part('canopy', [0, 1.4, 0], trunk);
  const pts = [[0, 1.75, 0, 0.55], [0.5, 1.55, 0.1, 0.38], [-0.48, 1.6, -0.1, 0.4], [0.1, 1.85, -0.4, 0.36], [-0.15, 1.8, 0.42, 0.36], [0.3, 2.05, 0.25, 0.3], [-0.3, 2.0, -0.2, 0.3]];
  R.accent(c, ...pts.map(([x, y, z, r], i) => flat(place(new T.IcosahedronGeometry(r, 1), { pos: [x, y, z], rot: [i, i * 0.7, 0] }))));
  R.add(c, ...ring(12, (i, a) => sph(0.035, [Math.cos(a) * 0.62, 1.55 + Math.sin(i * 1.7) * 0.35, Math.sin(a) * 0.62])));
  return R.finish();
}
const swayMotion = (name, amt = 0.06, sp = 0.8) => (P, t, k) => setRot(P[name], amt * k * Math.sin(t * sp), 0, amt * k * Math.sin(t * sp * 0.7 + 1));
function lotus() {
  const R = rig('lotus');
  const pad = R.part('pad', [0, 0, 0]);
  R.accent(pad, lathe([[0, 0.04], [0.85, 0.02], [0.9, 0.06], [0, 0.07]], { segments: 40, phiStart: 0.3, phiLength: TAU - 0.5 }));
  const pet = R.part('petals', [0, 0.1, 0], pad);
  const petal = (len, wid) => feather(len, wid, { curl: 0.25, tipCurve: 0.15, thick: 0.02 });
  for (const [n, len, tilt, off] of [[9, 0.95, 0.95, 0], [8, 0.85, 0.55, 0.4], [6, 0.65, 0.22, 0.2]]) for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + off;
    const g = place(petal(len, 0.3), { rot: [tilt, 0, 0] }); g.rotateY(a); g.translate(0, 0.1, 0); R.add(pet, g);
  }
  const core = R.part('core', [0, 0.25, 0], pet);
  R.accent(core, lathe([[0, 0.2], [0.14, 0.24], [0.15, 0.34], [0, 0.36]], { segments: 24 }), ...ring(10, (i, a) => cyl(0.006, 0.006, 0.16, [Math.cos(a) * 0.17, 0.32, Math.sin(a) * 0.17], [0, 0, 0.3])));
  return R.finish();
}
const lotusMotion = (P, t, k) => { setRot(P.petals, 0, t * 0.2 * k); P.petals && P.petals.scale.setScalar(1 + 0.03 * k * Math.sin(t * 1.4)); };
function moonlight() {
  const R = rig('moonlight');
  const m = R.part('moon', [0, 1.15, 0]);
  const cres = new T.Shape(); cres.absarc(0, 0, 0.75, 0, TAU, false);
  const hole = new T.Path(); hole.absarc(0.32, 0.12, 0.62, 0, TAU, true); cres.holes.push(hole);
  R.add(m, extrude(cres, 0.22, { bevel: 0.08, segs: 4, curve: 64, pos: [0, 1.15, 0], rot: [0, 0, -0.35] }));
  R.add(m, ...[[-0.42, 1.0, 0.16, 0.06], [-0.3, 1.5, 0.15, 0.04], [-0.5, 1.3, 0.16, 0.035]].map(([x, y, z, r]) => sph(r, [x, y, z], [1, 1, 0.3])));
  const st = R.part('stars', [0, 1.15, 0], m);
  R.accent(st, ...[[0.5, 1.75, 0.1, 0.12], [0.75, 1.2, -0.1, 0.08], [0.35, 0.55, 0.15, 0.07], [0.62, 0.85, 0.1, 0.05]].map(([x, y, z, r]) => star(r, r * 0.42, 0.04, { pos: [x, y, z] })));
  const cl = R.part('cloud', [0, 0.45, 0], m);
  R.add(cl, ...[[-0.2, 0.42, 0.25, 0.22], [0.12, 0.38, 0.28, 0.26], [0.42, 0.42, 0.2, 0.18], [-0.45, 0.38, 0.18, 0.16]].map(([x, y, z, r]) => sph(r, [x, y, z], [1.2, 0.8, 0.8])));
  return R.finish();
}
const moonMotion = (P, t, k) => { setRot(P.moon, 0, 0, 0.06 * k * Math.sin(t * 0.6)); setRot(P.stars, 0, 0, 0.12 * k * Math.sin(t * 0.9)); setRot(P.cloud, 0, 0.1 * k * Math.sin(t * 0.5)); };

// ── Royalty and luxury ───────────────────────────────────────────────────────────────────
function crown() {
  const R = rig('crown');
  const c = R.part('crown', [0, 0.9, 0]);
  R.add(c, lathe([[0.62, 0.55], [0.64, 0.6], [0.6, 0.85], [0.56, 0.86], [0.58, 0.6], [0.6, 0.55]], { segments: 64 }));
  R.add(c, ...ring(8, (i, a) => { const g = new T.Shape(); g.moveTo(-0.14, 0); g.lineTo(0, 0.5 + (i % 2) * 0.12); g.lineTo(0.14, 0); g.lineTo(-0.14, 0); const e = extrude(g, 0.03, { bevel: 0.015, segs: 1, curve: 2 }); e.translate(0, 0.83, 0.6); e.rotateY(a); return e; }));
  R.add(c, blob([0, 0.95, 0], [0.55, 0.32, 0.55]));
  const gems = R.part('gems', [0, 0.9, 0], c);
  R.accent(gems, ...ring(8, (i, a) => flat(place(new T.OctahedronGeometry(0.055, 0), { pos: [Math.sin(a) * 0.62, 0.7, Math.cos(a) * 0.62], scale: [1, 1.3, 0.6], rot: [0, a, 0] }))));
  R.accent(gems, ...ring(8, (i, a) => sph(0.04, [Math.sin(a) * 0.6, 1.36 + (i % 2) * 0.12, Math.cos(a) * 0.6])));
  R.accent(gems, flat(place(new T.OctahedronGeometry(0.12, 0), { pos: [0, 1.42, 0], scale: [1, 1.5, 1] })), cyl(0.02, 0.02, 0.2, [0, 1.25, 0]));
  return R.finish();
}
const spinMotion = (name, sp = 0.5, bob = 0) => (P, t, k) => { setRot(P[name], 0, t * sp * k); if (bob && P[name]) P[name].position.y = (P[name].userData.y0 ??= P[name].position.y) + bob * k * Math.sin(t * 1.3); };
function blueDiamond() {
  const R = rig('blueDiamond');
  const d = R.part('diamond', [0, 1.1, 0]);
  R.add(d, flat(lathe([[0, 0.38], [0.7, 1.12], [0.48, 1.38], [0, 1.4]], { segments: 8 })), flat(lathe([[0.48, 1.38], [0.7, 1.12], [0.7, 1.14], [0.5, 1.39]], { segments: 16, phiStart: TAU / 32 })));
  const sp = R.part('sparkles', [0, 1.1, 0], d);
  R.accent(sp, ...[[0.55, 1.6, 0.3, 0.09], [-0.6, 0.9, 0.2, 0.07], [0.3, 0.55, -0.4, 0.06]].map(([x, y, z, r]) => star(r, r * 0.25, 0.02, { pos: [x, y, z] })));
  return R.finish();
}
function treasureChest() {
  const R = rig('treasureChest');
  const c = R.part('chest', [0, 0, 0]);
  R.add(c, box(1.3, 0.7, 0.8, [0, 0.35, 0]));
  R.accent(c, ...[-0.45, 0, 0.45].map((x) => box(0.08, 0.72, 0.82, [x, 0.35, 0])), box(0.16, 0.2, 0.06, [0, 0.62, 0.42]));
  const coins = R.part('coins', [0, 0.7, 0], c);
  R.accent(coins, ...Array.from({ length: 26 }, (_, i) => cyl(0.08, 0.08, 0.02, [Math.sin(i * 2.4) * 0.5, 0.72 + (i % 5) * 0.035, Math.cos(i * 1.7) * 0.25], [Math.sin(i) * 0.6, 0, Math.cos(i) * 0.6], 16)));
  R.add(coins, flat(place(new T.OctahedronGeometry(0.1, 0), { pos: [0.15, 0.9, 0.05], scale: [1, 1.4, 1] })), sph(0.08, [-0.25, 0.86, 0.05]));
  const lid = R.part('lid', [0, 0.7, -0.4], c);
  R.add(lid, place(new T.CylinderGeometry(0.4, 0.4, 1.3, 24, 1, false, 0, Math.PI), { pos: [0, 0.7, 0], rot: [0, 0, Math.PI / 2] }));
  R.accent(lid, ...[-0.45, 0, 0.45].map((x) => place(new T.TorusGeometry(0.41, 0.035, 6, 24, Math.PI), { pos: [x, 0.7, 0], rot: [0, Math.PI / 2, 0] })));
  lid.rotation.x = -0.95;
  return R.finish();
}
const chestMotion = (P, t, k) => { setRot(P.lid, -0.12 * k * (0.5 + 0.5 * Math.sin(t * 1.2))); P.coins && (P.coins.position.y += 0.02 * k * Math.sin(t * 2)); };
function trophy() {
  const R = rig('trophy');
  const base = R.part('base', [0, 0, 0]);
  R.accent(base, box(0.9, 0.18, 0.9, [0, 0.09, 0]), box(0.7, 0.16, 0.7, [0, 0.26, 0]));
  const cup = R.part('cup', [0, 0.34, 0], base);
  R.add(cup, lathe([[0, 0.34], [0.22, 0.36], [0.06, 0.48], [0.05, 0.75], [0.09, 0.82], [0.12, 0.85], [0.4, 1.05], [0.52, 1.45], [0.55, 1.72], [0.5, 1.74], [0.47, 1.5], [0.36, 1.12], [0, 1.0]], { segments: 48 }));
  R.add(cup, ...sym(place(new T.TorusGeometry(0.22, 0.04, 10, 24, Math.PI * 1.2), { pos: [0.5, 1.4, 0], rot: [0, 0, -Math.PI * 0.6] })));
  R.accent(cup, star(0.22, 0.09, 0.05, { pos: [0, 2.0, 0] }), tor(0.52, 0.025, [0, 1.6, 0], [Math.PI / 2, 0, 0], TAU, 64));
  return R.finish();
}
function emerald() {
  const R = rig('emerald');
  const g = R.part('gem', [0, 1.1, 0]);
  R.add(g, flat(lathe([[0, 0.45], [0.34, 0.55], [0.46, 0.75], [0.5, 1.4], [0.42, 1.62], [0.3, 1.7], [0, 1.7]], { segments: 8, phiStart: TAU / 16 })));
  const o = R.part('orbit', [0, 1.1, 0], g);
  R.accent(o, tor(0.85, 0.012, [0, 1.1, 0], [Math.PI / 2.2, 0, 0], TAU, 96), ...ring(5, (i, a) => flat(place(new T.OctahedronGeometry(0.06, 0), { pos: [Math.cos(a) * 0.85, 1.1 + Math.sin(a) * 0.1, Math.sin(a) * 0.85] }))));
  return R.finish();
}
const gemMotion = (P, t, k) => { setRot(P.gem ?? P.diamond, 0, t * 0.5 * k); setRot(P.orbit ?? P.sparkles, 0, -t * 0.7 * k); };
function throne() {
  const R = rig('throne');
  const th = R.part('throne', [0, 0, 0]);
  const back = new T.Shape(); back.moveTo(-0.5, 0); back.lineTo(-0.5, 1.2); back.quadraticCurveTo(-0.5, 1.6, 0, 1.85); back.quadraticCurveTo(0.5, 1.6, 0.5, 1.2); back.lineTo(0.5, 0); back.lineTo(-0.5, 0);
  R.add(th, extrude(back, 0.14, { bevel: 0.04, pos: [0, 0.55, -0.38] }), box(1.1, 0.16, 0.9, [0, 0.55, 0]));
  R.add(th, ...[[-0.45, 0.32], [0.45, 0.32], [-0.45, -0.32], [0.45, -0.32]].map(([x, z]) => lathe([[0.07, 0], [0.05, 0.2], [0.07, 0.4], [0.06, 0.48]], { segments: 12 }).translate(x, 0, z)));
  R.add(th, ...sym(box(0.12, 0.08, 0.8, [0.56, 0.86, 0.02])), ...sym(cyl(0.05, 0.05, 0.3, [0.56, 0.72, 0.38])), ...sym(sph(0.08, [0.56, 0.9, 0.42])));
  R.accent(th, box(0.9, 0.1, 0.75, [0, 0.68, 0.03]), box(0.75, 1.0, 0.06, [0, 1.25, -0.3]));
  R.accent(th, flat(place(new T.OctahedronGeometry(0.1, 0), { pos: [0, 2.3, -0.3], scale: [1, 1.4, 0.6] })), ...sym(sph(0.06, [0.5, 1.8, -0.38])));
  return R.finish();
}
const throneMotion = (P, t, k) => setRot(P.throne, 0, 0.3 * k * Math.sin(t * 0.4));

export const PROP_BUILDERS_A = {
  heartGreen: [heartGreen, heartMotion], heartBlue: [heartBlue, (P, t, k) => { heartMotion(P, t, k); setRot(P.ringA, 0, 0, t * 0.9 * k); setRot(P.ringB, 0, 0, -t * 0.7 * k); }],
  heartPurple: [heartPurple, (P, t, k) => { heartMotion(P, t, k); setRot(P.ribbon, 0, t * 0.6 * k); }], heartGolden: [heartGolden, (P, t, k) => { heartMotion(P, t, k); setRot(P.frame, 0, 0, 0.05 * k * Math.sin(t)); }],
  heartCrystal: [heartCrystal, (P, t, k) => { setRot(P.heart, 0, t * 0.4 * k); setRot(P.shards, 0, -t * 0.8 * k); }],
  heartAngel: [heartAngel, (P, t, k) => { beat(P.heart, t, k); const f = Math.sin(t * 2.2) * 0.3 * k; setRot(P.wingL, 0, -f * 0.6, f * 0.3); setRot(P.wingR, 0, f * 0.6, -f * 0.3); setRot(P.halo, 0, t * k); }],
  blueRose: [blueRose, (P, t, k) => { setRot(P.stem, 0.04 * k * Math.sin(t * 0.8), 0.2 * k * Math.sin(t * 0.3), 0.04 * k * Math.sin(t * 0.6)); setRot(P.bloom, 0, t * 0.15 * k); }],
  emeraldRose: [emeraldRose, (P, t, k) => setRot(P.rose, 0, t * 0.3 * k)],
  butterfly: [butterfly, butterflyMotion], treeOfLife: [treeOfLife, (P, t, k) => { swayMotion('canopy', 0.05, 0.7)(P, t, k); P.canopy && P.canopy.scale.setScalar(1 + 0.02 * k * Math.sin(t * 1.1)); }],
  lotus: [lotus, lotusMotion], moonlight: [moonlight, moonMotion],
  crown: [crown, (P, t, k) => { setRot(P.crown, 0.06 * k * Math.sin(t * 0.8), t * 0.4 * k); }], blueDiamond: [blueDiamond, gemMotion],
  treasureChest: [treasureChest, chestMotion], trophy: [trophy, (P, t, k) => setRot(P.cup, 0, t * 0.5 * k)], emerald: [emerald, gemMotion], throne: [throne, throneMotion],
};
export { setRot, sym, rig, spinMotion, swayMotion, leaf, roseBloom, heartOutline, TAU };
