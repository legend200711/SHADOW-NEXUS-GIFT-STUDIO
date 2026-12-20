// Built-in 3D gift models, part 3: seasonal collections, legendary & exclusive gifts, scenery
// accessories, and three more creatures (tiger, unicorn, kraken).
import * as THREE from 'three';
import { loft, prof, blob, horn, place, feather, lathe, mirrorX } from './geometry.js';
import { rig, sym, setRot, cyl, box, sph, tor, cone, flat, tube, extrude, ring, heart, heartShape, star, leaf, TAU } from './props.js';
import { flameTongue, shapeFrom } from './props2.js';

const T = THREE;

// ── Seasonal: Halloween, Christmas, Valentine's Day, Birthday, Winter, Summer ────────────
function jackOLantern() {
  const R = rig('jackOLantern');
  const p = R.part('pumpkin', [0, 0.6, 0]);
  R.add(p, lathe([[0.02, 0.02], [0.4, 0.06], [0.68, 0.3], [0.72, 0.62], [0.6, 0.98], [0.3, 1.12], [0.02, 1.08]], { segments: 64, displace: (v) => { const a = Math.atan2(v.z, v.x), k = 1 - 0.07 * Math.pow(Math.abs(Math.cos(a * 5)), 0.6); v.x *= k; v.z *= k; } }));
  R.accent(p, loft([[0, 1.05, 0], [0.04, 1.22, 0], [0.12, 1.32, 0.02]], prof([[0, 0.07], [1, 0.04]]), { seg: 10, radial: 8 }), leaf(0.26, 0.14, [0.05, 1.12, 0], [0.9, 0, -0.9]));
  // carved face (glowing insets on the front)
  R.accent(p, ...sym(extrude(shapeFrom([[0, 0], [0.16, 0], [0.08, 0.16], [0, 0]]), 0.06, { bevel: 0, pos: [0.2, 0.7, 0.66], rot: [-0.2, 0.3, 0] })), extrude(shapeFrom([[-0.07, 0], [0.07, 0], [0, 0.1], [-0.07, 0]]), 0.06, { bevel: 0, pos: [-0.03, 0.55, 0.72] }));
  R.accent(p, extrude(shapeFrom([[-0.36, 0.08], [-0.24, 0], [-0.14, 0.06], [-0.06, -0.02], [0.06, 0.06], [0.14, -0.02], [0.24, 0.06], [0.36, 0.08], [0.22, -0.12], [-0.22, -0.12], [-0.36, 0.08]]), 0.06, { bevel: 0, pos: [0, 0.36, 0.64], rot: [-0.35, 0, 0] }));
  return R.finish();
}
function witchHat() {
  const R = rig('witchHat');
  const h = R.part('hat', [0, 0.3, 0]);
  R.add(h, lathe([[0, 0.28], [0.95, 0.26], [1.0, 0.3], [0.9, 0.34], [0, 0.36]], { segments: 64, displace: (v) => { v.y += 0.06 * Math.sin(Math.atan2(v.z, v.x) * 2) * (Math.hypot(v.x, v.z)); } }));
  R.add(h, loft([[0, 0.32, 0], [0, 0.9, 0], [0.05, 1.45, -0.05], [0.3, 1.85, -0.2], [0.55, 1.9, -0.25]], prof([[0, 0.46], [0.3, 0.3], [0.7, 0.12], [1, 0.02]]), { seg: 40, radial: 24, capStart: false }));
  R.accent(h, place(new T.TorusGeometry(0.44, 0.05, 8, 48), { pos: [0, 0.42, 0], rot: [Math.PI / 2, 0, 0], scale: [1, 1, 1.6] }), box(0.18, 0.16, 0.04, [0, 0.43, 0.46]));
  R.accent(h, ...[[0.4, 1.0, 0.2], [-0.3, 1.3, 0.1], [0.1, 1.6, 0.25]].map((pp) => star(0.06, 0.025, 0.02, { pos: pp })));
  return R.finish();
}
function christmasTree() {
  const R = rig('christmasTree');
  const tr = R.part('tree', [0, 0, 0]);
  R.add(tr, cyl(0.1, 0.12, 0.3, [0, 0.15, 0], [0, 0, 0], 12));
  for (const [y, r, h] of [[0.28, 0.78, 0.6], [0.7, 0.62, 0.55], [1.08, 0.46, 0.5], [1.42, 0.3, 0.45]]) R.add(tr, lathe([[0, y], [r, y + 0.02], [r * 0.85, y + 0.08], [0.02, y + h]], { segments: 40, displace: (v) => { const a = Math.atan2(v.z, v.x); if (v.y < y + 0.1) v.y -= 0.05 * Math.max(0, Math.cos(a * 9)); } }));
  R.accent(tr, ...Array.from({ length: 18 }, (_, i) => { const u = i / 18, y = 0.4 + u * 1.3, r = 0.7 * (1 - u * 0.75), a = i * 2.4; return sph(0.045, [Math.cos(a) * r, y, Math.sin(a) * r]); }));
  const pts = []; for (let i = 0; i <= 120; i++) { const u = i / 120, a = u * TAU * 3.5; pts.push([Math.cos(a) * (0.72 - u * 0.6), 0.36 + u * 1.38, Math.sin(a) * (0.72 - u * 0.6)]); }
  R.accent(tr, tube(pts, 0.012, { seg: 240 }));
  const st = R.part('star', [0, 1.95, 0], tr);
  R.accent(st, star(0.18, 0.08, 0.06, { pos: [0, 1.98, 0] }));
  return R.finish();
}
function ornament() {
  const R = rig('ornament');
  const hook = R.part('hook', [0, 2.15, 0]);
  R.accent(hook, tor(0.08, 0.012, [0, 2.12, 0], [0, 0, 0], TAU, 20), cyl(0.11, 0.12, 0.12, [0, 1.98, 0], [0, 0, 0], 20));
  const b = R.part('bauble', [0, 2.1, 0], hook);
  R.add(b, lathe([[0.02, 0.62], [0.35, 0.7], [0.55, 1.0], [0.58, 1.3], [0.45, 1.65], [0.12, 1.9], [0.02, 1.92]], { segments: 48, displace: (v) => { const a = Math.atan2(v.z, v.x), k = 1 + 0.03 * Math.cos(a * 12); v.x *= k; v.z *= k; } }));
  R.accent(b, ...[1.05, 1.5].map((y) => place(new T.TorusGeometry(y === 1.05 ? 0.56 : 0.49, 0.02, 8, 64), { pos: [0, y, 0], rot: [Math.PI / 2, 0, 0] })), ...ring(8, (i, a) => star(0.05, 0.02, 0.02, { pos: [Math.cos(a) * 0.58, 1.27, Math.sin(a) * 0.58], rot: [0, -a + Math.PI / 2, 0] })));
  return R.finish();
}
function cupidArrow() {
  const R = rig('cupidArrow');
  const h = R.part('heart', [0, 1.1, 0]);
  R.add(h, heart(1.0, { pos: [0, 1.1, 0] }));
  const a = R.part('arrow', [0, 1.1, 0], h);
  R.accent(a, cyl(0.025, 0.025, 2.0, [0, 1.1, 0], [0, 0, Math.PI / 2 - 0.4], 10), cone(0.07, 0.2, [0.95, 1.5, 0], [0, 0, -Math.PI / 2 - 0.4], 4));
  R.accent(a, ...[[0.04, 0], [-0.04, 0], [0, 0.04]].map(([dz, dy], i) => place(feather(0.28, 0.08, { curl: 0.02 }), { pos: [-0.82, 0.74 + dy, dz], rot: [i * 0.9, 0, -0.4 - Math.PI / 2 + 0.6] })));
  return R.finish();
}
function loveLetter() {
  const R = rig('loveLetter');
  const e = R.part('envelope', [0, 1.05, 0]);
  R.add(e, box(1.3, 0.85, 0.05, [0, 1.05, 0]));
  R.add(e, extrude(shapeFrom([[-0.65, 0.42], [0, -0.05], [0.65, 0.42]]), 0.01, { bevel: 0.005, segs: 1, pos: [0, 1.05, 0.03] }));
  const f = R.part('flap', [0, 1.47, 0.03], e);
  R.add(f, extrude(shapeFrom([[-0.65, 0], [0, -0.5], [0.65, 0]]), 0.012, { bevel: 0.005, segs: 1, pos: [0, 1.47, 0.035] }));
  const s = R.part('seal', [0, 1.0, 0.08], f);
  R.accent(s, heart(0.26, { pos: [0, 1.0, 0.07], depth: 0.04, bevel: 0.03 }));
  R.accent(e, ...[[-0.5, 1.75, 0.1, 0.18], [0.45, 1.85, -0.05, 0.14], [0.1, 2.05, 0.05, 0.11]].map(([x, y, z, k]) => heart(k, { pos: [x, y, z], depth: 0.05, bevel: 0.04 })));
  return R.finish();
}
function partyHat() {
  const R = rig('partyHat');
  const h = R.part('hat', [0, 0.2, 0]);
  R.add(h, lathe([[0.02, 0.2], [0.55, 0.22], [0.05, 1.75], [0.0, 1.76]], { segments: 48 }));
  const pts = []; for (let i = 0; i <= 140; i++) { const u = i / 140, a = u * TAU * 4; pts.push([Math.cos(a) * (0.56 - u * 0.52), 0.22 + u * 1.53, Math.sin(a) * (0.56 - u * 0.52)]); }
  R.accent(h, tube(pts, 0.03, { seg: 280 }), place(new T.TorusGeometry(0.56, 0.06, 8, 48), { pos: [0, 0.22, 0], rot: [Math.PI / 2, 0, 0] }));
  R.accent(h, place(new T.IcosahedronGeometry(0.17, 2), { pos: [0, 1.85, 0] }));
  return R.finish();
}
function partyPopper() {
  const R = rig('partyPopper');
  const p = R.part('popper', [0, 0.2, 0]);
  R.add(p, place(lathe([[0.02, 0], [0.12, 0.05], [0.36, 0.95], [0.34, 1.0], [0, 1.0]], { segments: 32 }), { pos: [0, 0.15, 0], rot: [0, 0, 0.5] }));
  const s = R.part('streamers', [-0.45, 1.05, 0], p);
  const curl = (ph, len, hgt) => { const pts = []; for (let i = 0; i <= 60; i++) { const u = i / 60; pts.push([-0.45 - u * len + Math.cos(u * 14 + ph) * 0.08, 1.05 + u * hgt + Math.sin(u * 14 + ph) * 0.08, Math.sin(ph) * u * 0.4]); } return tube(pts, 0.014, { seg: 120 }); };
  R.accent(s, curl(0, 0.4, 0.9), curl(1.6, 0.7, 0.6), curl(3.2, 0.2, 1.1), curl(4.6, 0.6, 0.95));
  R.add(s, ...Array.from({ length: 24 }, (_, i) => box(0.05, 0.05, 0.008, [-0.4 - Math.sin(i * 1.7) * 0.5, 1.3 + Math.cos(i * 2.3) * 0.5, Math.sin(i * 3.1) * 0.3], [i, i * 0.5, i * 0.3])));
  return R.finish();
}
function snowflakeGeo() {
  const out = [flat(place(new T.CylinderGeometry(0.14, 0.14, 0.05, 6), { pos: [0, 1.2, 0], rot: [Math.PI / 2, 0, 0] }))];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU, arm = [box(0.06, 0.8, 0.04, [0, 0.4, 0])];
    for (const [y, l] of [[0.32, 0.22], [0.55, 0.16]]) arm.push(...sym(box(0.04, l, 0.035, [0.07, y + 0.07, 0], [0, 0, -0.9])));
    arm.push(flat(place(new T.OctahedronGeometry(0.06, 0), { pos: [0, 0.83, 0], scale: [0.8, 1.3, 0.5] })));
    for (const g of arm) { g.rotateZ(a); g.translate(0, 1.2, 0); out.push(g); }
  }
  return out;
}
function snowflake() {
  const R = rig('snowflake');
  const f = R.part('flake', [0, 1.2, 0]);
  R.add(f, snowflakeGeo());
  R.accent(f, tor(0.3, 0.012, [0, 1.2, 0], [0, 0, 0], TAU, 48));
  return R.finish();
}
function snowGlobe() {
  const R = rig('snowGlobe');
  const b = R.part('base', [0, 0, 0]);
  R.accent(b, lathe([[0, 0], [0.62, 0], [0.66, 0.08], [0.54, 0.35], [0.46, 0.38], [0, 0.38]], { segments: 48 }));
  const g = R.part('globe', [0, 0.95, 0], b);
  R.add(g, sph(0.62, [0, 0.95, 0], [1, 1, 1], 40, 28));
  // a tiny snowy village inside
  R.add(g, lathe([[0, 0.4], [0.45, 0.42], [0, 0.48]], { segments: 32 }), box(0.22, 0.18, 0.2, [-0.12, 0.57, 0]), cone(0.17, 0.16, [-0.12, 0.74, 0], [0, Math.PI / 4, 0], 4), ...[[0.2, 0.1, 0.42], [0.3, -0.15, 0.3]].map(([x, z, h]) => cone(0.1, h, [x, 0.45 + h / 2, z], [0, 0, 0], 10)));
  R.accent(g, ...Array.from({ length: 22 }, (_, i) => sph(0.018, [Math.sin(i * 2.1) * 0.42, 0.65 + ((i * 0.37) % 0.7), Math.cos(i * 1.3) * 0.38], [1, 1, 1], 6, 4)));
  return R.finish();
}
function sun() {
  const R = rig('sun');
  const c = R.part('core', [0, 1.2, 0]);
  R.add(c, sph(0.5, [0, 1.2, 0], [1, 1, 1], 36, 24));
  R.accent(c, ...sym(lathe([[0, 0], [0.13, 0.01], [0.13, 0.04], [0, 0.05]], { segments: 24 }).rotateX(Math.PI / 2).translate(0.16, 1.28, 0.48)), box(0.12, 0.03, 0.03, [0, 1.3, 0.52]));
  const r = R.part('rays', [0, 1.2, 0], c);
  R.add(r, ...ring(12, (i, a) => cone(i % 2 ? 0.07 : 0.1, i % 2 ? 0.28 : 0.42, [Math.cos(a) * (i % 2 ? 0.68 : 0.76), 1.2 + Math.sin(a) * (i % 2 ? 0.68 : 0.76), 0], [0, 0, a - Math.PI / 2], 8)));
  return R.finish();
}
function seashell() {
  const R = rig('seashell');
  const s = R.part('shell', [0, 0.5, 0]);
  const pts = []; for (let i = 0; i <= 40; i++) { const u = i / 40, a = u * TAU * 2.6, r = 0.08 + u * 0.5; pts.push([Math.cos(a) * r * 0.9, 0.35 + (1 - u) * 1.0 + Math.sin(u * 3) * 0.02, Math.sin(a) * r * 0.7]); }
  R.add(s, loft(pts.reverse(), prof([[0, 0.36], [0.5, 0.18], [1, 0.02]]), { seg: 60, radial: 18, bump: (u, a) => 1 + 0.08 * Math.max(0, Math.sin(a * 6)) }));
  const p = R.part('pearl', [0.25, 0.35, 0.45], s);
  R.accent(p, sph(0.14, [0.3, 0.3, 0.5], [1, 1, 1], 24, 16), lathe([[0, 0.1], [0.3, 0.12], [0.35, 0.2], [0, 0.18]], { segments: 24 }).translate(0.3, 0, 0.5));
  return R.finish();
}

// ── Legendary and exclusive ──────────────────────────────────────────────────────────────
function vipPass() {
  const R = rig('vipPass');
  const c = R.part('card', [0, 1.15, 0]);
  const card = new T.Shape(); const w = 0.75, h = 0.48, r = 0.08;
  card.moveTo(-w + r, -h); card.lineTo(w - r, -h); card.quadraticCurveTo(w, -h, w, -h + r); card.lineTo(w, h - r); card.quadraticCurveTo(w, h, w - r, h); card.lineTo(-w + r, h); card.quadraticCurveTo(-w, h, -w, h - r); card.lineTo(-w, -h + r); card.quadraticCurveTo(-w, -h, -w + r, -h);
  R.add(c, extrude(card, 0.04, { bevel: 0.02, segs: 2, pos: [0, 1.15, 0] }));
  // raised V I P letters and a chip
  R.accent(c, ...[[-0.38, 0.12], [-0.3, -0.12]].map(([x, rz]) => box(0.05, 0.3, 0.03, [x + (rz > 0 ? 0 : 0.08), 1.08, 0.05], [0, 0, rz * 3])), box(0.05, 0.3, 0.03, [-0.08, 1.08, 0.05]));
  R.accent(c, box(0.05, 0.3, 0.03, [0.1, 1.08, 0.05]), tor(0.07, 0.025, [0.18, 1.16, 0.05], [0, 0, 0], Math.PI * 1.2, 16), box(0.2, 0.15, 0.02, [0.5, 1.3, 0.05]));
  const g = R.part('gem', [0.5, 0.9, 0.1], c);
  R.accent(g, flat(place(new T.OctahedronGeometry(0.1, 0), { pos: [0.5, 0.92, 0.08], scale: [1, 1.3, 0.6] })));
  c.rotation.x = -0.2;
  return R.finish();
}
function excalibur() {
  const R = rig('excalibur');
  const st = R.part('stone', [0, 0, 0]);
  R.add(st, flat(place(new T.DodecahedronGeometry(0.62, 1), { pos: [0, 0.32, 0], scale: [1.25, 0.6, 1.0] })), flat(place(new T.DodecahedronGeometry(0.3, 0), { pos: [0.55, 0.2, 0.3], scale: [1, 0.6, 1] })));
  const sw = R.part('sword', [0, 0.6, 0], st);
  R.add(sw, extrude(shapeFrom([[-0.07, 0], [0.07, 0], [0.06, 1.1], [0, 1.22], [-0.06, 1.1], [-0.07, 0]]), 0.03, { bevel: 0.012, segs: 1, curve: 2, pos: [0, 0.45, 0] }).rotateZ(Math.PI).translate(0, 2.27, 0));
  R.accent(sw, box(0.62, 0.07, 0.08, [0, 1.85, 0]), ...sym(sph(0.05, [0.32, 1.85, 0])), cyl(0.04, 0.045, 0.36, [0, 2.06, 0], [0, 0, 0], 10), flat(place(new T.OctahedronGeometry(0.07, 0), { pos: [0, 2.3, 0] })));
  return R.finish();
}
function greenHeartBouquet() {
  const R = rig('greenHeartBouquet');
  const v = R.part('vase', [0, 0, 0]);
  R.accent(v, lathe([[0, 0], [0.22, 0], [0.32, 0.25], [0.2, 0.6], [0.24, 0.72], [0.2, 0.74], [0, 0.6]], { segments: 40 }));
  const hs = R.part('hearts', [0, 0.7, 0], v);
  const ends = [[0, 1.9, 0], [-0.45, 1.65, 0.1], [0.45, 1.7, -0.05], [-0.25, 1.35, 0.25], [0.28, 1.4, 0.25], [0.1, 1.55, -0.3], [-0.2, 1.75, -0.2]];
  ends.forEach(([x, y, z], i) => { R.add(hs, loft([[0, 0.6, 0], [x * 0.4, (0.6 + y) / 2, z * 0.4], [x, y - 0.12, z]], () => 0.014, { seg: 10, radial: 6 })); R.add(hs, heart(0.32 - (i % 3) * 0.04, { pos: [x, y, z], depth: 0.06, bevel: 0.05, rot: [0, x * 0.8, x * -0.4] })); });
  R.add(hs, leaf(0.3, 0.12, [0, 0.72, 0], [0.5, 0, 0.9]), leaf(0.3, 0.12, [0, 0.72, 0], [0.5, 0, -0.9]));
  return R.finish();
}
function gratitudeMedal() {
  const R = rig('gratitudeMedal');
  const rb = R.part('ribbon', [0, 2.1, 0]);
  R.accent(rb, extrude(shapeFrom([[-0.32, 0.9], [-0.12, 0.9], [0.05, 0], [-0.12, -0.02]]), 0.015, { bevel: 0.005, segs: 1, pos: [0, 1.2, 0] }), extrude(shapeFrom([[0.32, 0.9], [0.12, 0.9], [-0.05, 0], [0.12, -0.02]]), 0.015, { bevel: 0.005, segs: 1, pos: [0, 1.2, -0.01] }));
  const m = R.part('medal', [0, 1.2, 0], rb);
  R.add(m, cyl(0.46, 0.46, 0.08, [0, 0.82, 0], [Math.PI / 2, 0, 0], 48), place(new T.TorusGeometry(0.46, 0.04, 8, 48), { pos: [0, 0.82, 0] }), tor(0.06, 0.02, [0, 1.3, 0], [0, Math.PI / 2, 0], TAU, 16));
  R.accent(m, heart(0.42, { pos: [0, 0.82, 0.05], depth: 0.04, bevel: 0.04 }), ...ring(16, (i, a) => sph(0.018, [Math.cos(a) * 0.38, 0.82 + Math.sin(a) * 0.38, 0.05])));
  return R.finish();
}

// ── Scenery accessories (used with the creatures to give each gift its own scene) ──────
function cliff() {
  const R = rig('cliff');
  const c = R.part('rock', [0, 0, 0]);
  R.add(c, ...[[0, 0.3, 0, 0.7, [1.4, 0.55, 1.0]], [0.55, 0.18, 0.25, 0.4, [1, 0.6, 1]], [-0.6, 0.15, -0.1, 0.42, [1.1, 0.55, 1]], [0.1, 0.55, -0.3, 0.4, [1.2, 0.5, 0.8]]].map(([x, y, z, r, s], i) => flat(place(new T.DodecahedronGeometry(r, 1), { pos: [x, y, z], scale: s, rot: [i, i * 1.3, 0] }))));
  R.accent(c, ...ring(5, (i, a) => leaf(0.18, 0.06, [Math.cos(a) * 0.7, 0.42, Math.sin(a) * 0.45], [0.2, a, 0.3])));
  return R.finish();
}
function nest() {
  const R = rig('nest');
  const n = R.part('nest', [0, 0, 0]);
  R.add(n, ...Array.from({ length: 34 }, (_, i) => { const a = (i / 34) * TAU, r = 0.55 + Math.sin(i * 3.3) * 0.06; return cyl(0.018, 0.018, 0.75, [Math.cos(a) * r, 0.16 + Math.sin(i * 1.7) * 0.05, Math.sin(a) * r], [Math.sin(i) * 0.4, -a, Math.PI / 2 - 0.25 + Math.cos(i * 2.1) * 0.2], 5); }));
  R.accent(n, ...ring(7, (i, a) => flameTongue(0.22 + (i % 3) * 0.06, 0.08, i, [Math.cos(a) * 0.28, 0.1, Math.sin(a) * 0.28])));
  return R.finish();
}
function lantern() {
  const R = rig('lantern');
  const l = R.part('lantern', [0, 1.4, 0]);
  R.add(l, tor(0.08, 0.015, [0, 1.55, 0], [0, 0, 0], TAU, 16), cone(0.22, 0.18, [0, 1.38, 0], [0, 0, 0], 6), cyl(0.2, 0.22, 0.05, [0, 0.82, 0], [0, 0, 0], 6));
  R.add(l, ...ring(6, (i, a) => cyl(0.012, 0.012, 0.5, [Math.cos(a) * 0.2, 1.05, Math.sin(a) * 0.2], [0, 0, 0], 4)));
  R.accent(l, flameTongue(0.22, 0.07, 0, [0, 0.9, 0]), cyl(0.18, 0.18, 0.48, [0, 1.06, 0], [0, 0, 0], 6));
  return R.finish();
}
function crystalCluster() {
  const R = rig('crystalCluster');
  const c = R.part('crystals', [0, 0, 0]);
  const pr = (h, r, pos, rot) => flat(place(lathe([[0, 0], [r, 0.04], [r * 0.9, h], [0, h + r * 1.6]], { segments: 5 }), { pos, rot }));
  R.add(c, pr(0.9, 0.16, [0.6, 0, 0.1], [0, 0, -0.3]), pr(0.6, 0.12, [0.78, 0, -0.2], [0.3, 0, -0.6]), pr(0.7, 0.13, [-0.65, 0, 0], [0, 0, 0.35]), pr(0.5, 0.1, [-0.5, 0, 0.3], [-0.4, 0, 0.5]));
  R.accent(c, flat(place(new T.DodecahedronGeometry(0.3, 0), { pos: [0.65, 0.05, 0], scale: [1.4, 0.35, 1] })), flat(place(new T.DodecahedronGeometry(0.26, 0), { pos: [-0.6, 0.05, 0.1], scale: [1.4, 0.35, 1] })));
  return R.finish();
}

// ── More creatures ───────────────────────────────────────────────────────────────────────
function tiger() {
  const R = rig('tiger');
  const body = R.part('body', [0, 0.7, 0]);
  R.add(body, loft([[0, 0.72, -0.75], [0, 0.78, -0.35], [0, 0.82, 0.1], [0, 0.86, 0.5]], prof([[0, [0.3, 0.3]], [0.4, [0.32, 0.31]], [0.8, [0.34, 0.36]], [1, [0.3, 0.32]]]), { ref: [0, 1, 0] }));
  // legs: front planted, hind crouched
  R.add(body, ...sym(loft([[0.2, 0.75, 0.5], [0.22, 0.4, 0.6], [0.21, 0.08, 0.66]], prof([[0, 0.13], [0.6, 0.09], [1, 0.085]]), { ref: [0, 0, 1] })), ...sym(blob([0.21, 0.05, 0.74], [0.1, 0.05, 0.13])));
  R.add(body, ...sym(blob([0.24, 0.6, -0.6], [0.17, 0.3, 0.3], { rot: [-0.2, 0, 0] })), ...sym(loft([[0.25, 0.45, -0.7], [0.27, 0.2, -0.55], [0.25, 0.06, -0.38]], prof([[0, 0.1], [1, 0.08]]))), ...sym(blob([0.25, 0.04, -0.3], [0.09, 0.05, 0.12])));
  // stripes (accent bands wrapping the back)
  R.accent(body, ...[-0.6, -0.42, -0.24, -0.06, 0.12, 0.3].map((z, i) => place(new T.TorusGeometry(0.34 + (i > 3 ? 0.02 : 0), 0.028, 4, 20, Math.PI * 0.9), { pos: [0, 0.8, z], rot: [0, 0, Math.PI * 0.05] })));
  const head = R.part('head', [0, 1.02, 0.62], body);
  R.add(head, blob([0, 1.05, 0.72], [0.27, 0.25, 0.26]), loft([[0, 0.98, 0.82], [0, 0.95, 1.0]], prof([[0, [0.16, 0.12]], [1, [0.12, 0.08]]]), { ref: [0, 1, 0] }), blob([0, 0.98, 1.02], [0.05, 0.035, 0.03]));
  R.add(head, ...sym(blob([0.19, 1.27, 0.62], [0.07, 0.08, 0.04])), ...sym(blob([0.2, 0.98, 0.8], [0.1, 0.08, 0.08])));
  R.accent(head, ...[-0.1, 0, 0.1].map((x) => box(0.025, 0.12, 0.02, [x, 1.22, 0.92], [0.4, 0, x * 2])));
  R.eye(head, [0.1, 1.1, 0.95], 0.028); R.eye(head, [-0.1, 1.1, 0.95], 0.028);
  const jaw = R.part('jaw', [0, 0.92, 0.82], head);
  R.add(jaw, loft([[0, 0.9, 0.8], [0, 0.88, 0.98]], prof([[0, [0.12, 0.05]], [1, [0.08, 0.035]]]), { ref: [0, 1, 0] }), ...sym(cone(0.015, 0.06, [0.06, 0.95, 0.98], [Math.PI, 0, 0], 6)));
  const tail = R.part('tail', [0, 0.78, -0.82], body);
  R.add(tail, loft([[0, 0.78, -0.8], [0.15, 0.6, -1.15], [0.45, 0.5, -1.3], [0.7, 0.75, -1.25]], prof([[0, 0.07], [1, 0.045]]), { seg: 24, radial: 10 }));
  R.accent(tail, ...[0.25, 0.5, 0.75].map((u) => sph(0.06, [u * 0.7, 0.62 - Math.sin(u * 3) * 0.06, -0.9 - u * 0.35], [1, 0.5, 1])));
  return R.finish();
}
const tigerMotion = (P, t, k) => { setRot(P.head, 0.05 * k * Math.sin(t * 0.7), 0.25 * k * Math.sin(t * 0.4)); setRot(P.jaw, 0.3 * k * Math.pow(Math.max(0, Math.sin(t * 0.9)), 6)); setRot(P.tail, 0, 0.3 * k * Math.sin(t * 1.3), 0.1 * k * Math.sin(t * 0.9)); if (P.body) P.body.scale.set(1, 1 + 0.015 * k * Math.sin(t * 2), 1); };
function unicorn() {
  const R = rig('unicorn');
  const body = R.part('body', [0, 1.0, 0]);
  R.add(body, loft([[0, 1.0, -0.6], [0, 1.05, -0.2], [0, 1.08, 0.25], [0, 1.12, 0.55]], prof([[0, [0.26, 0.3]], [0.5, [0.27, 0.31]], [1, [0.26, 0.33]]]), { ref: [0, 1, 0] }));
  const leg = (x, z, lift) => loft([[x, 0.95, z], [x, 0.55, z + lift * 0.1], [x, 0.28, z + lift * 0.25], [x, 0.04, z + lift * 0.2]], prof([[0, 0.11], [0.4, 0.06], [1, 0.05]]), { ref: [0, 0, 1] });
  R.add(body, leg(0.15, 0.48, 1.2), leg(-0.15, 0.42, 0), leg(0.15, -0.5, 0), leg(-0.15, -0.5, 0));
  R.accent(body, ...[[0.15, 0.73], [-0.15, 0.42], [0.15, -0.5], [-0.15, -0.5]].map(([x, z], i) => cyl(0.065, 0.07, 0.07, [x, i === 0 ? 0.22 : 0.035, z + (i === 0 ? 0.0 : 0)], [0, 0, 0], 12)));
  const neck = R.part('neck', [0, 1.2, 0.5], body);
  R.add(neck, loft([[0, 1.15, 0.5], [0, 1.45, 0.62], [0, 1.72, 0.7]], prof([[0, [0.16, 0.22]], [1, [0.11, 0.14]]]), { ref: [0, 0, 1], capStart: false }));
  R.accent(neck, ...Array.from({ length: 7 }, (_, i) => blob([0, 1.3 + i * 0.07, 0.48 + i * 0.03], [0.05, 0.1, 0.07], { rot: [-0.6, 0, 0] })));
  const head = R.part('head', [0, 1.75, 0.72], neck);
  R.add(head, loft([[0, 1.8, 0.66], [0, 1.74, 0.85], [0, 1.64, 1.02]], prof([[0, [0.12, 0.13]], [1, [0.08, 0.09]]]), { ref: [0, 1, 0] }), ...sym(horn([0.06, 1.86, 0.66], [0.08, 2.0, 0.62], 0.03)));
  R.accent(head, place(lathe([[0.04, 0], [0.005, 0.42]], { segments: 10, displace: (v) => { const a = v.y * 30; v.x += Math.cos(a) * 0.006; v.z += Math.sin(a) * 0.006; } }), { pos: [0, 1.88, 0.8], rot: [0.55, 0, 0] }));
  R.eye(head, [0.08, 1.8, 0.86], 0.022); R.eye(head, [-0.08, 1.8, 0.86], 0.022);
  const tail = R.part('tail', [0, 1.05, -0.62], body);
  R.accent(tail, ...[0, 0.6, -0.6].map((dx) => loft([[dx * 0.05, 1.05, -0.62], [dx * 0.1, 0.85, -0.82], [dx * 0.15, 0.5, -0.86]], prof([[0, 0.06], [0.5, 0.07], [1, 0.01]]), { seg: 16, radial: 8 })));
  return R.finish();
}
const unicornMotion = (P, t, k) => { setRot(P.neck, -0.08 * k * Math.sin(t * 0.8), 0.06 * k * Math.sin(t * 0.5)); setRot(P.head, 0.1 * k * Math.sin(t * 0.8 + 1)); setRot(P.tail, 0.1 * k * Math.sin(t * 1.2), 0.2 * k * Math.sin(t * 0.9)); };
function kraken() {
  const R = rig('kraken');
  const head = R.part('head', [0, 1.0, 0]);
  R.add(head, lathe([[0, 0.7], [0.4, 0.78], [0.5, 1.1], [0.42, 1.6], [0.25, 1.95], [0, 2.05]], { segments: 40, displace: (v) => { v.z *= 0.9; } }), ...sym(blob([0.3, 0.95, 0.28], [0.1, 0.12, 0.08])));
  R.eye(head, [0.3, 0.96, 0.36], 0.05); R.eye(head, [-0.3, 0.96, 0.36], 0.05);
  const arm = (a, curl, reach) => { const pts = []; for (let i = 0; i <= 8; i++) { const u = i / 8, r = 0.3 + u * reach, ang = a + u * curl; pts.push([Math.cos(ang) * r, 0.75 - u * 0.55 + Math.sin(u * Math.PI) * 0.35 + (u > 0.8 ? (u - 0.8) * 2 : 0), Math.sin(ang) * r]); } return loft(pts, prof([[0, 0.1], [0.6, 0.05], [1, 0.012]]), { seg: 28, radial: 10 }); };
  const suckers = (a, curl, reach) => Array.from({ length: 6 }, (_, i) => { const u = 0.15 + i * 0.12, r = 0.3 + u * reach, ang = a + u * curl; return sph(0.025, [Math.cos(ang) * r, 0.7 - u * 0.55 + Math.sin(u * Math.PI) * 0.35, Math.sin(ang) * r], [1, 0.5, 1], 8, 6); });
  const front = R.part('armsFront', [0, 0.75, 0], head), back = R.part('armsBack', [0, 0.75, 0], head);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + 0.2, curl = (i % 2 ? 1 : -1) * 1.6, reach = 0.8 + (i % 3) * 0.12, p = Math.sin(a) > 0 ? front : back;
    R.add(p, arm(a, curl, reach)); R.accent(p, suckers(a, curl, reach));
  }
  return R.finish();
}
const krakenMotion = (P, t, k) => { setRot(P.head, 0.05 * k * Math.sin(t * 0.6), 0.2 * k * Math.sin(t * 0.3)); setRot(P.armsFront, 0, 0.18 * k * Math.sin(t * 1.1)); setRot(P.armsBack, 0, -0.18 * k * Math.sin(t * 0.9 + 1)); if (P.head) P.head.scale.set(1 + 0.03 * k * Math.sin(t * 1.5), 1, 1 + 0.03 * k * Math.sin(t * 1.5)); };

export const PROP_BUILDERS_C = {
  jackOLantern: [jackOLantern, (P, t, k) => setRot(P.pumpkin, 0, 0.3 * k * Math.sin(t * 0.6), 0.04 * k * Math.sin(t * 1.5))],
  witchHat: [witchHat, (P, t, k) => setRot(P.hat, 0.04 * k * Math.sin(t), t * 0.3 * k)],
  christmasTree: [christmasTree, (P, t, k) => { setRot(P.tree, 0, t * 0.25 * k); setRot(P.star, 0, t * 1.2 * k); }],
  ornament: [ornament, (P, t, k) => { setRot(P.hook, 0, 0, 0.12 * k * Math.sin(t * 1.3)); setRot(P.bauble, 0, t * 0.6 * k); }],
  cupidArrow: [cupidArrow, (P, t, k) => { P.heart && P.heart.scale.setScalar(1 + 0.05 * k * Math.pow(Math.max(0, Math.sin(t * 3.2)), 6)); setRot(P.heart, 0, 0.3 * k * Math.sin(t * 0.6)); }],
  loveLetter: [loveLetter, (P, t, k) => { setRot(P.envelope, 0.05 * k * Math.sin(t), 0.3 * k * Math.sin(t * 0.5)); setRot(P.flap, -1.4 * k * (0.5 + 0.5 * Math.sin(t * 0.9))); }],
  partyHat: [partyHat, (P, t, k) => setRot(P.hat, 0.06 * k * Math.sin(t * 2), t * 0.4 * k, 0.06 * k * Math.cos(t * 2))],
  partyPopper: [partyPopper, (P, t, k) => { setRot(P.popper, 0, 0.3 * k * Math.sin(t * 0.6)); P.streamers && P.streamers.scale.setScalar(0.85 + 0.15 * Math.sin(t * 2.5) * k); }],
  snowflake: [snowflake, (P, t, k) => setRot(P.flake, 0, Math.sin(t * 0.8) * 0.45 * k, t * 0.35 * k)], // turns in its own plane, so it always faces you
  snowGlobe: [snowGlobe, (P, t, k) => setRot(P.globe, 0, t * 0.4 * k)],
  sun: [sun, (P, t, k) => { setRot(P.rays, 0, 0, t * 0.4 * k); P.core && P.core.scale.setScalar(1 + 0.03 * k * Math.sin(t * 1.5)); }],
  seashell: [seashell, (P, t, k) => { setRot(P.shell, 0, 0.3 * k * Math.sin(t * 0.5)); setRot(P.pearl, 0, t * k); }],
  vipPass: [vipPass, (P, t, k) => { setRot(P.card, 0, 0.5 * k * Math.sin(t * 0.7)); setRot(P.gem, 0, t * 1.4 * k); }],
  excalibur: [excalibur, (P, t, k) => { if (P.sword) P.sword.position.y += 0.04 * k * Math.max(0, Math.sin(t * 0.8)); }],
  greenHeartBouquet: [greenHeartBouquet, (P, t, k) => setRot(P.hearts, 0.04 * k * Math.sin(t), 0.3 * k * Math.sin(t * 0.5), 0.03 * k * Math.sin(t * 1.3))],
  gratitudeMedal: [gratitudeMedal, (P, t, k) => { setRot(P.ribbon, 0, 0.3 * k * Math.sin(t * 0.6)); setRot(P.medal, 0, 0.6 * k * Math.sin(t * 0.9)); }],
  cliff: [cliff, () => {}], nest: [nest, (P, t, k) => setRot(P.nest, 0, t * 0.15 * k)], lantern: [lantern, (P, t, k) => setRot(P.lantern, 0, 0, 0.08 * k * Math.sin(t * 1.4))],
  crystalCluster: [crystalCluster, () => {}],
  tiger: [tiger, tigerMotion], unicorn: [unicorn, unicornMotion], kraken: [kraken, krakenMotion],
};
