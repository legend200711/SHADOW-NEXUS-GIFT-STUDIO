// Built-in 3D gift models, part 2: music, dark fantasy, celebrations, elements.
import * as THREE from 'three';
import { loft, prof, blob, horn, place, lathe } from './geometry.js';
import { rig, sym, setRot, cyl, box, sph, tor, cone, flat, tube, extrude, ring, heart, star, TAU } from './props.js';

const T = THREE;
const shapeFrom = (pts) => { const s = new T.Shape(); pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); return s; };
/** A licking flame tongue (surface of revolution with a wavy, twisted outline). */
const flameTongue = (h, r, seed = 0, pos = [0, 0, 0]) => place(lathe([[0, 0], [r, h * 0.12], [r * 0.85, h * 0.4], [r * 0.45, h * 0.75], [0.005, h]], {
  segments: 14, displace: (v) => { const k = v.y / h; v.x += Math.sin(k * 7 + seed) * r * 0.25 * k; v.z += Math.cos(k * 6 + seed * 2) * r * 0.25 * k; },
}), { pos });

// ── Music and entertainment ──────────────────────────────────────────────────────────────
function guitar() {
  const R = rig('guitar');
  const g = R.part('guitar', [0, 0.2, 0]);
  const body = new T.Shape();
  body.moveTo(0, -0.62); body.bezierCurveTo(0.5, -0.62, 0.55, -0.2, 0.38, 0.0); body.bezierCurveTo(0.3, 0.12, 0.42, 0.25, 0.36, 0.42); body.lineTo(0.22, 0.55); body.lineTo(0.18, 0.3);
  body.bezierCurveTo(0.1, 0.24, -0.1, 0.24, -0.16, 0.32); body.lineTo(-0.3, 0.48); body.bezierCurveTo(-0.45, 0.35, -0.32, 0.1, -0.4, 0.0); body.bezierCurveTo(-0.58, -0.25, -0.45, -0.62, 0, -0.62);
  R.add(g, extrude(body, 0.12, { bevel: 0.03, pos: [0, 0.85, 0] }), box(0.1, 1.0, 0.05, [0, 1.6, 0.03]));
  const head = shapeFrom([[-0.07, 0], [0.09, 0], [0.13, 0.26], [-0.02, 0.3], [-0.07, 0]]);
  R.add(g, extrude(head, 0.04, { bevel: 0.01, pos: [0, 2.1, 0.03] }), ...[0, 1, 2].map((i) => cyl(0.012, 0.012, 0.06, [0.12, 2.15 + i * 0.07, 0.03], [0, 0, Math.PI / 2], 8)));
  R.accent(g, box(0.24, 0.06, 0.02, [0, 0.9, 0.09]), box(0.24, 0.06, 0.02, [0, 0.72, 0.09]), box(0.2, 0.05, 0.02, [0, 0.45, 0.09]), ...[0, 1, 2].map((i) => cyl(0.025, 0.025, 0.03, [0.22, 0.45 - i * 0.08, 0.09], [Math.PI / 2, 0, 0], 12)));
  R.accent(g, ...[-0.03, -0.01, 0.01, 0.03].map((x) => cyl(0.003, 0.003, 1.72, [x, 1.3, 0.065], [0, 0, 0], 4)));
  g.rotation.z = -0.35;
  return R.finish();
}
function headphones() {
  const R = rig('headphones');
  const band = R.part('band', [0, 1.1, 0]);
  R.add(band, tor(0.6, 0.045, [0, 1.1, 0], [0, 0, 0], Math.PI, 48));
  R.accent(band, place(new T.TorusGeometry(0.6, 0.07, 10, 32, Math.PI * 0.5), { pos: [0, 1.1, 0], rot: [0, 0, Math.PI * 0.25] }));
  for (const [nm, s] of [['cupL', 1], ['cupR', -1]]) {
    const c = R.part(nm, [0.6 * s, 1.1, 0], band);
    R.add(c, cyl(0.24, 0.26, 0.16, [0.66 * s, 0.98, 0], [0, 0, Math.PI / 2], 32), cyl(0.06, 0.06, 0.24, [0.6 * s, 1.18, 0], [0, 0, 0], 12));
    R.accent(c, place(new T.TorusGeometry(0.19, 0.07, 12, 32), { pos: [0.56 * s, 0.98, 0], rot: [0, Math.PI / 2, 0] }), cyl(0.13, 0.13, 0.02, [0.75 * s, 0.98, 0], [0, 0, Math.PI / 2], 24));
  }
  return R.finish();
}
function musicNote() {
  const R = rig('musicNote');
  const n = R.part('notes', [0, 1.1, 0]);
  R.add(n, blob([-0.38, 0.62, 0], [0.2, 0.14, 0.12], { rot: [0, 0, 0.4] }), blob([0.32, 0.82, 0], [0.2, 0.14, 0.12], { rot: [0, 0, 0.4] }));
  R.add(n, cyl(0.025, 0.025, 1.0, [-0.21, 1.15, 0]), cyl(0.025, 0.025, 1.0, [0.49, 1.35, 0]), box(0.78, 0.12, 0.06, [0.14, 1.72, 0], [0, 0, 0.29]), box(0.74, 0.1, 0.06, [0.14, 1.52, 0], [0, 0, 0.29]));
  const s = R.part('small', [0.72, 1.5, 0.3], n);
  R.accent(s, blob([0.72, 1.9, 0.3], [0.1, 0.07, 0.06], { rot: [0, 0, 0.4] }), cyl(0.014, 0.014, 0.42, [0.8, 2.1, 0.3]), tube([[0.8, 2.3, 0.3], [0.92, 2.22, 0.3], [0.94, 2.08, 0.3]], 0.016, { seg: 12 }));
  R.accent(n, ...[[-0.7, 1.4, 0.1], [0.0, 2.0, -0.2], [-0.5, 1.9, 0.2]].map((p) => star(0.06, 0.025, 0.02, { pos: p })));
  return R.finish();
}
function microphone() {
  const R = rig('microphone');
  const st = R.part('stand', [0, 0, 0]);
  R.add(st, lathe([[0, 0.02], [0.45, 0.02], [0.45, 0.06], [0.1, 0.1], [0, 0.1]], { segments: 40 }), cyl(0.025, 0.025, 1.1, [0, 0.65, 0], [0, 0, 0], 12), tor(0.07, 0.02, [0, 1.25, 0], [Math.PI / 2, 0, 0], TAU, 24));
  const mic = R.part('mic', [0, 1.25, 0], st);
  R.add(mic, lathe([[0, 0.9], [0.07, 0.95], [0.1, 1.2], [0.13, 1.38], [0, 1.38]], { segments: 32 }).translate(0, 0.12, 0));
  R.accent(mic, sph(0.2, [0, 1.68, 0], [1, 1, 1], 18, 12), ...[0, 1, 2, 3].map((i) => tor(0.205, 0.008, [0, 1.6 + i * 0.05, 0], [Math.PI / 2, 0, 0], TAU, 32)), tor(0.14, 0.02, [0, 1.51, 0], [Math.PI / 2, 0, 0], TAU, 24));
  mic.rotation.x = 0.25;
  return R.finish();
}
function discoBall() {
  const R = rig('discoBall');
  const ch = R.part('chain', [0, 2.3, 0]);
  R.accent(ch, ...Array.from({ length: 7 }, (_, i) => tor(0.03, 0.008, [0, 2.3 - i * 0.05, 0], [0, i % 2 ? Math.PI / 2 : 0, 0], TAU, 12)), cyl(0.07, 0.09, 0.08, [0, 1.94, 0]));
  const b = R.part('ball', [0, 1.4, 0], ch);
  R.add(b, flat(place(new T.SphereGeometry(0.55, 18, 12), { pos: [0, 1.4, 0] })));
  R.accent(b, ...ring(8, (i, a) => star(0.05, 0.012, 0.01, { pos: [Math.cos(a) * 0.95, 1.4 + Math.sin(i * 2.1) * 0.5, Math.sin(a) * 0.95] })));
  return R.finish();
}
function record() {
  const R = rig('record');
  const base = R.part('base', [0, 0, 0]);
  R.add(base, box(1.5, 0.18, 1.2, [0, 0.09, 0]), cyl(0.6, 0.6, 0.04, [0, 0.2, 0], [0, 0, 0], 48));
  const d = R.part('disc', [0, 0.24, 0], base);
  R.add(d, lathe([[0.06, 0.22], ...Array.from({ length: 12 }, (_, i) => [0.2 + i * 0.033, 0.225 + (i % 2) * 0.004]), [0.6, 0.22], [0.6, 0.24], [0.06, 0.24]], { segments: 64 }));
  R.accent(d, cyl(0.17, 0.17, 0.03, [0, 0.245, 0], [0, 0, 0], 32), cyl(0.02, 0.02, 0.08, [0, 0.26, 0], [0, 0, 0], 8));
  const arm = R.part('arm', [0.62, 0.35, -0.38], base);
  R.add(arm, cyl(0.07, 0.08, 0.2, [0.62, 0.28, -0.38]), loft([[0.62, 0.38, -0.38], [0.6, 0.36, 0.0], [0.38, 0.32, 0.25]], () => 0.016, { seg: 14, radial: 6 }));
  R.accent(arm, box(0.07, 0.04, 0.12, [0.36, 0.3, 0.28], [0, 0.6, 0]));
  return R.finish();
}

// ── Dark fantasy and supernatural ───────────────────────────────────────────────────────
function flamingSkull() {
  const R = rig('flamingSkull');
  const sk = R.part('skull', [0, 0.95, 0]);
  R.add(sk, blob([0, 1.15, -0.02], [0.42, 0.42, 0.48]), loft([[0, 0.95, 0.05], [0, 0.85, 0.26], [0, 0.8, 0.36]], prof([[0, [0.32, 0.26]], [1, [0.24, 0.12]]]), { ref: [0, 1, 0] }));
  R.add(sk, ...sym(blob([0.26, 0.95, 0.24], [0.12, 0.08, 0.12])), ...[-0.12, -0.04, 0.04, 0.12].map((x) => box(0.06, 0.07, 0.04, [x, 0.76, 0.38])));
  R.accent(sk, ...sym(sph(0.1, [0.15, 1.04, 0.38], [1, 0.9, 0.5])), cone(0.05, 0.1, [0, 0.9, 0.44], [0, 0, Math.PI]));
  const jaw = R.part('jaw', [0, 0.82, 0.05], sk);
  R.add(jaw, loft([[0.25, 0.75, 0.02], [0.2, 0.6, 0.2], [0, 0.58, 0.34], [-0.2, 0.6, 0.2], [-0.25, 0.75, 0.02]], () => 0.05, { seg: 20, radial: 8 }), ...[-0.12, -0.04, 0.04, 0.12].map((x) => box(0.06, 0.06, 0.04, [x, 0.66, 0.36])));
  const fl = R.part('flames', [0, 1.5, 0], sk);
  R.accent(fl, ...[[0, 1.3, -0.05, 0.95, 0.34], [0.22, 1.25, -0.1, 0.65, 0.2], [-0.24, 1.25, -0.08, 0.7, 0.2], [0.05, 1.3, -0.3, 0.7, 0.25], [-0.1, 1.3, 0.15, 0.5, 0.16]].map(([x, y, z, h, r], i) => flameTongue(h, r, i * 1.7, [x, y, z])));
  return R.finish();
}
function phantom() {
  const R = rig('phantom');
  const b = R.part('body', [0, 1.0, 0]);
  R.add(b, lathe([[0.62, 0.2], [0.5, 0.6], [0.36, 1.1], [0.3, 1.45], [0.32, 1.7], [0.24, 1.95], [0, 2.05]], { segments: 40, displace: (v) => { if (v.y < 0.5) v.y += Math.sin(Math.atan2(v.z, v.x) * 7) * 0.09; } }));
  R.accent(b, ...sym(blob([0.11, 1.72, 0.26], [0.06, 0.09, 0.03])), blob([0, 1.5, 0.29], [0.07, 0.1, 0.03]));
  for (const [nm, s] of [['armL', 1], ['armR', -1]]) {
    const a = R.part(nm, [0.3 * s, 1.35, 0], b);
    R.add(a, loft([[0.28 * s, 1.35, 0], [0.55 * s, 1.25, 0.15], [0.75 * s, 1.35, 0.3], [0.82 * s, 1.5, 0.38]], prof([[0, 0.13], [0.6, 0.09], [1, 0.03]]), { seg: 16, radial: 10, bump: (u, ang) => 1 + 0.2 * u * Math.sin(ang * 3) }));
  }
  return R.finish();
}
const phantomMotion = (P, t, k) => { if (P.body) { P.body.position.y += 0.08 * k * Math.sin(t * 1.4); } setRot(P.body, 0, 0.25 * k * Math.sin(t * 0.5)); setRot(P.armL, 0, 0, 0.2 * k * Math.sin(t * 1.4)); setRot(P.armR, 0, 0, -0.2 * k * Math.sin(t * 1.4 + 0.5)); };
function shadowPortal() {
  const R = rig('shadowPortal');
  const g = R.part('gate', [0, 0, 0]);
  R.add(g, box(1.9, 0.14, 0.7, [0, 0.07, 0]), box(1.6, 0.12, 0.6, [0, 0.2, 0]));
  R.add(g, ...ring(14, (i, a) => flat(place(new T.BoxGeometry(0.24, 0.3, 0.28), { pos: [Math.cos(a) * 0.86, 1.18 + Math.sin(a) * 0.86, 0], rot: [0, 0, a + Math.PI / 2] }))));
  R.accent(g, ...ring(14, (i, a) => box(0.05, 0.12, 0.02, [Math.cos(a + 0.22) * 0.86, 1.18 + Math.sin(a + 0.22) * 0.86, 0.15], [0, 0, a])));
  const sw = R.part('swirl', [0, 1.18, 0], g);
  const pts = []; for (let i = 0; i <= 120; i++) { const u = i / 120, a = u * TAU * 3; pts.push([Math.cos(a) * u * 0.68, 1.18 + Math.sin(a) * u * 0.68, -0.02 + u * 0.02]); }
  R.accent(sw, tube(pts, 0.03, { seg: 240 }), sph(0.1, [0, 1.18, 0], [1, 1, 0.4]));
  return R.finish();
}
function soulScythe() {
  const R = rig('soulScythe');
  const s = R.part('scythe', [0, 1.0, 0]);
  R.add(s, loft([[0.1, 0.05, 0], [0.05, 0.8, 0.02], [-0.02, 1.6, 0], [-0.06, 2.15, 0]], () => 0.035, { seg: 24, radial: 8, bump: (u) => 1 + 0.25 * Math.max(0, Math.sin(u * 30)) * (u < 0.3 ? 1 : 0) }));
  const blade = new T.Shape(); blade.moveTo(0, 0); blade.bezierCurveTo(0.4, 0.2, 0.9, 0.05, 1.25, -0.42); blade.bezierCurveTo(0.85, -0.12, 0.42, -0.04, 0.02, -0.16); blade.lineTo(0, 0);
  R.add(s, extrude(blade, 0.02, { bevel: 0.012, segs: 1, pos: [-0.06, 2.1, 0], scale: [-1, 1, 1] }));
  R.add(s, blob([-0.06, 2.12, 0.0], [0.11, 0.11, 0.12]), ...sym(sph(0.03, [0.04, 2.13, 0.1])));
  R.accent(s, ...[0.9, 1.2].map((y) => tor(0.05, 0.016, [0.02, y, 0], [Math.PI / 2, 0, 0], TAU, 16)), tube([[-0.5, 2.0, 0.02], [-0.8, 1.9, 0.02], [-1.0, 1.75, 0.02]], 0.01, { seg: 12 }));
  s.rotation.z = 0.18;
  return R.finish();
}
function mysticOrb() {
  const R = rig('mysticOrb');
  const st = R.part('stand', [0, 0, 0]);
  R.add(st, lathe([[0, 0], [0.42, 0], [0.4, 0.1], [0.2, 0.2], [0.13, 0.55], [0.22, 0.72], [0, 0.72]], { segments: 32 }));
  R.add(st, ...ring(4, (i, a) => horn([Math.cos(a) * 0.18, 0.7, Math.sin(a) * 0.18], [Math.cos(a) * 0.2, 1.35, Math.sin(a) * 0.2], 0.05, { bend: [Math.cos(a) * 0.32, 0, Math.sin(a) * 0.32] })));
  const orb = R.part('orb', [0, 1.12, 0], st);
  R.add(orb, sph(0.42, [0, 1.12, 0], [1, 1, 1], 32, 24));
  R.accent(orb, flat(place(new T.IcosahedronGeometry(0.16, 0), { pos: [0, 1.12, 0] })), ...ring(3, (i, a) => tor(0.25, 0.008, [0, 1.12, 0], [a, a * 0.7, 0], TAU, 40)));
  return R.finish();
}

// ── Celebrations and everyday gifts ──────────────────────────────────────────────────────
function birthdayCake() {
  const R = rig('birthdayCake');
  const c = R.part('cake', [0, 0, 0]);
  R.add(c, lathe([[0, 0], [0.75, 0], [0.75, 0.45], [0, 0.45]], { segments: 48 }), lathe([[0, 0.45], [0.55, 0.45], [0.55, 0.85], [0, 0.85]], { segments: 48 }), lathe([[0, 0.85], [0.36, 0.85], [0.36, 1.15], [0, 1.15]], { segments: 40 }));
  R.accent(c, ...[[0.75, 0.43], [0.55, 0.83], [0.36, 1.13]].map(([r, y]) => place(new T.TorusGeometry(r, 0.05, 8, 48), { pos: [0, y, 0], rot: [Math.PI / 2, 0, 0] })));
  R.accent(c, ...ring(12, (i, a) => blob([Math.cos(a) * 0.76, 0.36, Math.sin(a) * 0.76], [0.04, 0.09, 0.04])), ...ring(8, (i, a) => sph(0.045, [Math.cos(a) * 0.56, 0.88, Math.sin(a) * 0.56])));
  R.accent(c, ...ring(5, (i, a) => cyl(0.025, 0.025, 0.28, [Math.cos(a) * 0.2, 1.29, Math.sin(a) * 0.2], [0, 0, 0], 10)));
  const fl = R.part('flames', [0, 1.45, 0], c);
  R.add(fl, ...ring(5, (i, a) => blob([Math.cos(a) * 0.2, 1.5, Math.sin(a) * 0.2], [0.03, 0.065, 0.03])));
  return R.finish();
}
function mysteryBox() {
  const R = rig('mysteryBox');
  const b = R.part('box', [0, 0, 0]);
  R.add(b, box(1.0, 0.8, 1.0, [0, 0.4, 0]));
  R.accent(b, box(0.2, 0.82, 1.02, [0, 0.4, 0]), box(1.02, 0.82, 0.2, [0, 0.4, 0]));
  const lid = R.part('lid', [0, 0.85, 0], b);
  R.add(lid, box(1.1, 0.18, 1.1, [0, 0.89, 0]));
  R.accent(lid, box(0.21, 0.19, 1.12, [0, 0.89, 0]), box(1.12, 0.19, 0.21, [0, 0.89, 0]), ...sym(place(new T.TorusGeometry(0.17, 0.05, 8, 24), { pos: [0.16, 1.08, 0], rot: [0, 0, 0.5], scale: [1, 0.6, 1] })), sph(0.07, [0, 1.02, 0]));
  const m = R.part('mark', [0, 1.75, 0], b);
  R.accent(m, tube([[-0.18, 1.86, 0], [-0.15, 2.04, 0], [0.05, 2.1, 0], [0.2, 1.98, 0], [0.12, 1.8, 0], [0, 1.7, 0], [0, 1.58, 0]], 0.05, { seg: 40 }), sph(0.065, [0, 1.42, 0]));
  return R.finish();
}
const boxMotion = (P, t, k) => { const j = Math.pow(Math.max(0, Math.sin(t * 2.4)), 8); if (P.lid) P.lid.position.y += 0.08 * k * j; setRot(P.box, 0, 0.04 * k * Math.sin(t * 9) * j); setRot(P.mark, 0, t * 0.8 * k); };
function balloons() {
  const R = rig('balloons');
  const root = R.part('knot', [0, 0.25, 0]);
  R.add(root, sph(0.06, [0, 0.25, 0]));
  const prof3 = (r) => [[0, -r * 1.2], [r * 0.12, -r * 1.12], [r * 0.85, -r * 0.5], [r, r * 0.1], [r * 0.8, r * 0.75], [0, r * 1.05]];
  [['b1', [-0.42, 1.55, 0.05], 0.36], ['b2', [0.38, 1.75, -0.1], 0.4], ['b3', [0.02, 2.05, 0.15], 0.34]].forEach(([nm, [x, y, z], r]) => {
    const p = R.part(nm, [0, 0.25, 0], root);
    R.add(p, lathe(prof3(r), { segments: 32 }).translate(x, y, z), cone(0.04, 0.06, [x, y - r * 1.22, z]));
    R.accent(p, tube([[x, y - r * 1.25, z], [x * 0.6, (y + 0.25) * 0.45, z * 0.5 + 0.04], [0, 0.27, 0]], 0.006, { seg: 24 }));
  });
  return R.finish();
}
const balloonMotion = (P, t, k) => { setRot(P.b1, 0, 0, 0.08 * k * Math.sin(t * 1.1)); setRot(P.b2, 0, 0, -0.07 * k * Math.sin(t * 0.9 + 1)); setRot(P.b3, 0.06 * k * Math.sin(t * 0.8), 0, 0.05 * k * Math.sin(t * 1.3 + 2)); };
function luckyClover() {
  const R = rig('luckyClover');
  const c = R.part('clover', [0, 1.25, 0]);
  R.add(c, ...ring(4, (i, a) => { const g = heart(0.5, { depth: 0.04, bevel: 0.03, segs: 2, pos: [0, 0, 0] }); g.translate(0, 0.28, 0); g.rotateZ(a + Math.PI / 4); g.translate(0, 1.25, 0); return g; }));
  R.add(c, ...ring(4, (i, a) => tube([[0, 1.25, 0.04], [Math.cos(a + Math.PI * 0.75) * 0.3, 1.25 + Math.sin(a + Math.PI * 0.75) * 0.3, 0.05]], 0.008, { seg: 6 })));
  R.accent(c, tube([[0, 1.25, -0.02], [0.05, 0.9, -0.02], [-0.06, 0.5, 0.02], [0.08, 0.1, 0]], 0.03, { seg: 30 }), sph(0.05, [0, 1.25, 0.04]));
  return R.finish();
}
function shootingStar() {
  const R = rig('shootingStar');
  const s = R.part('star', [0.25, 1.35, 0]);
  R.add(s, star(0.48, 0.2, 0.18, { pos: [0.25, 1.35, 0] }));
  const tr = R.part('trail', [0.25, 1.35, 0], s);
  R.accent(tr, ...[[0, 0.06, 1.6], [0.12, 0.05, 1.3], [-0.12, 0.04, 1.2]].map(([dy, r, len]) => loft([[0.05, 1.35 + dy, -0.02], [-len * 0.5, 1.35 + dy - len * 0.3, -0.05], [-len, 1.35 + dy - len * 0.6, -0.08]], prof([[0, r * 2], [1, 0.004]]), { seg: 16, radial: 8 })));
  R.accent(tr, ...[[-0.9, 0.8, 0.1], [-0.6, 1.25, -0.1], [-1.1, 0.5, 0]].map((p) => star(0.05, 0.02, 0.02, { pos: p })));
  return R.finish();
}
function burst(cy, r, n, seed) {
  return Array.from({ length: n }, (_, i) => { const a = i * 2.39996 + seed, z = 1 - (2 * (i + 0.5)) / n, rr = Math.sqrt(1 - z * z), d = [Math.cos(a) * rr, z, Math.sin(a) * rr]; return loft([[d[0] * r * 0.25, cy + d[1] * r * 0.25, d[2] * r * 0.25], [d[0] * r, cy + d[1] * r, d[2] * r]], prof([[0, 0.004], [1, 0.02]]), { seg: 2, radial: 5, capStart: false }); });
}
function fireworks() {
  const R = rig('fireworks');
  const b = R.part('base', [0, 0, 0]);
  R.accent(b, box(0.9, 0.16, 0.6, [0, 0.08, 0]), ...[-0.28, 0, 0.28].map((x, i) => cyl(0.08, 0.09, 0.42 + i * 0.05, [x, 0.36 + i * 0.025, 0], [0, 0, (i - 1) * 0.15], 16)));
  const a = R.part('burstA', [-0.35, 1.55, 0], b), c = R.part('burstB', [0.45, 1.95, -0.1], b);
  R.add(a, burst(1.55, 0.55, 26, 0).map((g) => g.translate(-0.35, 0, 0)), sph(0.06, [-0.35, 1.55, 0]));
  R.add(c, burst(1.95, 0.42, 20, 1).map((g) => g.translate(0.45, 0, -0.1)), sph(0.05, [0.45, 1.95, -0.1]));
  R.accent(b, tube([[0, 0.6, 0], [-0.2, 1.1, 0], [-0.35, 1.5, 0]], 0.012, { seg: 16 }), tube([[0.28, 0.6, 0], [0.4, 1.3, -0.05], [0.45, 1.9, -0.1]], 0.012, { seg: 16 }));
  return R.finish();
}
const fireworksMotion = (P, t, k) => { for (const [n, o] of [['burstA', 0], ['burstB', 1.4]]) { const p = P[n]; if (!p) continue; const u = ((t * 0.6 + o) % 2) / 2; p.scale.setScalar(k > 0 ? 0.35 + 0.65 * Math.min(1, u * 2.5) : 1); setRot(p, 0, t * 0.4 * k); } };

// ── Elements and energy ──────────────────────────────────────────────────────────────────
function lightning() {
  const R = rig('lightning');
  const cl = R.part('cloud', [0, 1.85, 0]);
  R.accent(cl, ...[[-0.45, 1.85, 0, 0.32], [0, 1.95, 0.05, 0.42], [0.45, 1.85, -0.05, 0.32], [0.2, 2.15, -0.1, 0.3], [-0.25, 2.1, 0.0, 0.28]].map(([x, y, z, r]) => sph(r, [x, y, z], [1.1, 0.75, 0.8])));
  const b = R.part('bolt', [0, 1.6, 0], cl);
  R.add(b, extrude(shapeFrom([[0.12, 1.65], [-0.22, 0.95], [0.0, 0.95], [-0.2, 0.3], [0.32, 1.08], [0.08, 1.08], [0.3, 1.65], [0.12, 1.65]]), 0.1, { bevel: 0.03, segs: 2, curve: 2 }));
  return R.finish();
}
const lightningMotion = (P, t, k) => { const f = Math.max(0, Math.sin(t * 7)) * Math.max(0, Math.sin(t * 2.3)); if (P.bolt) P.bolt.scale.setScalar(1 + 0.06 * k * f); setRot(P.cloud, 0, 0.2 * k * Math.sin(t * 0.4)); };
function greenFlame() {
  const R = rig('greenFlame');
  const br = R.part('brazier', [0, 0, 0]);
  R.accent(br, lathe([[0, 0.7], [0.45, 0.72], [0.55, 0.95], [0.5, 0.97], [0.38, 0.8], [0, 0.78]], { segments: 40 }), ...ring(3, (i, a) => loft([[Math.cos(a) * 0.3, 0.75, Math.sin(a) * 0.3], [Math.cos(a) * 0.45, 0.35, Math.sin(a) * 0.45], [Math.cos(a) * 0.52, 0, Math.sin(a) * 0.52]], () => 0.035, { seg: 10, radial: 6 })));
  const f = R.part('flame', [0, 0.85, 0], br);
  R.add(f, flameTongue(1.3, 0.36, 0, [0, 0.82, 0]), ...ring(5, (i, a) => flameTongue(0.6 + (i % 3) * 0.2, 0.15, i * 1.3, [Math.cos(a) * 0.25, 0.85, Math.sin(a) * 0.25])));
  return R.finish();
}
const flameMotion = (name) => (P, t, k) => { const p = P[name]; if (!p) return; p.scale.set(1 + 0.05 * k * Math.sin(t * 5), 1 + 0.12 * k * Math.sin(t * 3.7), 1 + 0.05 * k * Math.cos(t * 4.3)); setRot(p, 0, t * 0.6 * k); };
function waterSpirit() {
  const R = rig('waterSpirit');
  const c = R.part('column', [0, 0, 0]);
  const helix = (r0, r1, turns, ph) => { const pts = []; for (let i = 0; i <= 90; i++) { const u = i / 90, a = u * TAU * turns + ph; pts.push([Math.cos(a) * (r0 + (r1 - r0) * u), 0.1 + u * 1.9, Math.sin(a) * (r0 + (r1 - r0) * u)]); } return pts; };
  R.add(c, loft(helix(0.5, 0.12, 2.2, 0), prof([[0, 0.12], [0.6, 0.08], [1, 0.02]]), { seg: 90, radial: 10 }), loft(helix(0.42, 0.1, 2.0, Math.PI), prof([[0, 0.08], [1, 0.015]]), { seg: 90, radial: 8 }));
  R.accent(c, lathe([[0, 0], [0.7, 0.02], [0.62, 0.12], [0.3, 0.08], [0, 0.1]], { segments: 40, displace: (v) => { v.y += Math.max(0, Math.sin(Math.atan2(v.z, v.x) * 8)) * 0.12 * (Math.hypot(v.x, v.z) / 0.7); } }));
  const d = R.part('drops', [0, 1.2, 0], c);
  R.add(d, ...ring(9, (i, a) => lathe([[0, 0], [0.05, 0.04], [0.035, 0.1], [0, 0.15]], { segments: 12 }).translate(Math.cos(a) * 0.75, 0.6 + (i % 4) * 0.4, Math.sin(a) * 0.75)), sph(0.16, [0, 2.1, 0]));
  return R.finish();
}
function iceCrystal() {
  const R = rig('iceCrystal');
  const c = R.part('crystals', [0, 0, 0]);
  const prism = (h, r, pos, rot) => flat(place(lathe([[0, 0], [r, 0.05], [r, h], [0, h + r * 1.4]], { segments: 6 }), { pos, rot }));
  R.add(c, prism(1.6, 0.22, [0, 0.1, 0], [0, 0, 0]), prism(1.1, 0.16, [0.22, 0.1, 0.1], [0.2, 0, -0.4]), prism(1.0, 0.15, [-0.22, 0.1, -0.05], [-0.1, 0.3, 0.45]), prism(0.8, 0.12, [0.05, 0.1, -0.25], [-0.5, 0, 0.1]), prism(0.7, 0.11, [-0.1, 0.1, 0.25], [0.5, 0, -0.15]));
  R.accent(c, flat(place(new T.DodecahedronGeometry(0.42, 0), { pos: [0, 0.12, 0], scale: [1.4, 0.45, 1.2] })));
  return R.finish();
}
function galaxyOrb() {
  const R = rig('galaxyOrb');
  const o = R.part('orb', [0, 1.15, 0]);
  R.add(o, sph(0.62, [0, 1.15, 0], [1, 1, 1], 36, 24), lathe([[0, 0.25], [0.32, 0.25], [0.24, 0.42], [0.12, 0.5], [0, 0.5]], { segments: 32 }));
  const arms = R.part('arms', [0, 1.15, 0], o);
  const dots = [];
  for (let arm = 0; arm < 3; arm++) for (let i = 0; i < 26; i++) { const u = i / 26, a = arm * (TAU / 3) + u * 4.2, r = 0.06 + u * 0.48; dots.push(sph(0.028 * (1.2 - u * 0.7), [Math.cos(a) * r, 1.15 + Math.sin(i * 3.1) * 0.03, Math.sin(a) * r], [1, 1, 1], 6, 4)); }
  R.accent(arms, ...dots, sph(0.09, [0, 1.15, 0]), tor(0.82, 0.015, [0, 1.15, 0], [Math.PI / 2 - 0.35, 0, 0.2], TAU, 96));
  return R.finish();
}
const edgeFrame = (s, r, pos) => { const out = []; const h = s / 2; for (const a of [-h, h]) for (const b of [-h, h]) { out.push(box(s, r, r, [pos[0], pos[1] + a, pos[2] + b]), box(r, s, r, [pos[0] + a, pos[1], pos[2] + b]), box(r, r, s, [pos[0] + a, pos[1] + b, pos[2]])); } return out; };
function nexusEnergy() {
  const R = rig('nexusEnergy');
  const o = R.part('outer', [0, 1.15, 0]);
  R.add(o, ...edgeFrame(1.1, 0.05, [0, 1.15, 0]), ...[-0.55, 0.55].flatMap((x) => [-0.55, 0.55].flatMap((y) => [-0.55, 0.55].map((z) => sph(0.06, [x, 1.15 + y, z])))));
  const i = R.part('inner', [0, 1.15, 0], o);
  R.accent(i, ...edgeFrame(0.6, 0.035, [0, 1.15, 0]));
  const c = R.part('core', [0, 1.15, 0], i);
  R.add(c, flat(place(new T.OctahedronGeometry(0.2, 0), { pos: [0, 1.15, 0] })));
  return R.finish();
}
const nexusMotion = (P, t, k) => { setRot(P.outer, t * 0.25 * k, t * 0.35 * k); setRot(P.inner, -t * 0.6 * k, -t * 0.4 * k, t * 0.3 * k); setRot(P.core, 0, t * 1.5 * k); };

export const PROP_BUILDERS_B = {
  guitar: [guitar, (P, t, k) => setRot(P.guitar, 0, 0.35 * k * Math.sin(t * 0.6), 0.05 * k * Math.sin(t * 1.2))],
  headphones: [headphones, (P, t, k) => { setRot(P.band, 0, 0.4 * k * Math.sin(t * 0.5)); const b = 0.06 * k * Math.max(0, Math.sin(t * 6)); setRot(P.cupL, 0, 0, b); setRot(P.cupR, 0, 0, -b); }],
  musicNote: [musicNote, (P, t, k) => { setRot(P.notes, 0, 0.3 * k * Math.sin(t * 0.8), 0.08 * k * Math.sin(t * 2)); setRot(P.small, 0, 0, 0.2 * k * Math.sin(t * 2.5)); }],
  microphone: [microphone, (P, t, k) => setRot(P.mic, 0.06 * k * Math.sin(t * 1.4), 0.3 * k * Math.sin(t * 0.5))],
  discoBall: [discoBall, (P, t, k) => { setRot(P.ball, 0, t * 0.9 * k); setRot(P.chain, 0.03 * k * Math.sin(t), 0, 0.03 * k * Math.cos(t * 0.8)); }],
  record: [record, (P, t, k) => { setRot(P.disc, 0, t * 3.5 * k); setRot(P.arm, 0, 0.04 * k * Math.sin(t * 0.3)); }],
  flamingSkull: [flamingSkull, (P, t, k) => { setRot(P.skull, 0, 0.3 * k * Math.sin(t * 0.6)); setRot(P.jaw, 0.25 * k * Math.pow(Math.max(0, Math.sin(t * 1.8)), 3)); flameMotion('flames')(P, t, k); }],
  phantom: [phantom, phantomMotion],
  shadowPortal: [shadowPortal, (P, t, k) => setRot(P.swirl, 0, 0, -t * 1.6 * k)],
  soulScythe: [soulScythe, (P, t, k) => setRot(P.scythe, 0, t * 0.4 * k, 0.05 * k * Math.sin(t))],
  mysticOrb: [mysticOrb, (P, t, k) => { setRot(P.orb, t * 0.3 * k, t * 0.6 * k); if (P.orb) P.orb.scale.setScalar(1 + 0.03 * k * Math.sin(t * 2)); }],
  birthdayCake: [birthdayCake, (P, t, k) => { setRot(P.cake, 0, t * 0.3 * k); if (P.flames) P.flames.scale.set(1, 1 + 0.15 * k * Math.sin(t * 9), 1); }],
  mysteryBox: [mysteryBox, boxMotion], balloons: [balloons, balloonMotion],
  luckyClover: [luckyClover, (P, t, k) => setRot(P.clover, 0, 0.55 * k * Math.sin(t * 0.7), t * 0.4 * k)],
  shootingStar: [shootingStar, (P, t, k) => { setRot(P.star, 0, 0, t * 1.2 * k); setRot(P.trail, 0, 0, -t * 1.2 * k); }],
  fireworks: [fireworks, fireworksMotion],
  lightning: [lightning, lightningMotion], greenFlame: [greenFlame, flameMotion('flame')],
  waterSpirit: [waterSpirit, (P, t, k) => { setRot(P.column, 0, t * 0.8 * k); setRot(P.drops, 0, -t * 1.1 * k); }],
  iceCrystal: [iceCrystal, (P, t, k) => setRot(P.crystals, 0, t * 0.3 * k)],
  galaxyOrb: [galaxyOrb, (P, t, k) => { setRot(P.orb, 0, t * 0.2 * k); setRot(P.arms, 0, t * 0.9 * k); }],
  nexusEnergy: [nexusEnergy, nexusMotion],
};
export { flameTongue, shapeFrom, burst };
