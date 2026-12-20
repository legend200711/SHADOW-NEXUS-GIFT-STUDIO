// More built-in 3D models, for the original catalog gifts that had only flat 2D badge art:
// a star, twin flame hearts, a tulip, fox, owl, void mask, the Eye of the Nexus, a shield, a chalice,
// a scepter and a lion. Same conventions as props.js: named parts pivoted where they move, accent
// geometry in the material's accent colour, standing on y = 0, about 2 units tall, facing +z.
import * as THREE from 'three';
import { loft, prof, blob, horn, place, feather, lathe } from './geometry.js';
import { rig, sym, setRot } from './creatures.js';
import { cyl, box, sph, tor, cone, flat, tube, extrude, ring, heart, star, starShape } from './props.js';
import { flameTongue } from './props2.js';

const T = THREE;
const TAU = Math.PI * 2;

// ── Gratitude star: a faceted five-point star on a little cloud of sparkles ─────────────
function gratitudeStar() {
  const R = rig('gratitudeStar');
  const s = R.part('star', [0, 1.15, 0]);
  R.add(s, star(0.72, 0.32, 0.26, { pos: [0, 1.15, 0] }));
  R.accent(s, star(0.34, 0.15, 0.36, { pos: [0, 1.15, 0.04] }));
  const sp = R.part('sparkles', [0, 1.15, 0], s);
  R.accent(sp, ...ring(5, (i, a) => star(0.1, 0.04, 0.05, { pos: [Math.cos(a + 0.6) * 1.02, 1.15 + Math.sin(a + 0.6) * 1.02, 0] })));
  return R.finish();
}
const gratitudeStarMotion = (P, t, k) => { setRot(P.star, 0, 0.3 * k * Math.sin(t * 0.7), 0.08 * k * Math.sin(t * 0.9)); setRot(P.sparkles, 0, 0, t * 0.5 * k); };

// ── Twin flame hearts: two hearts leaning together, crowned by one shared flame ─────────
function twinHearts() {
  const R = rig('twinHearts');
  const l = R.part('heartL', [-0.32, 0.95, 0]), r = R.part('heartR', [0.32, 0.95, 0]);
  R.add(l, heart(0.8, { pos: [-0.32, 0.95, -0.05], rot: [0, 0.25, 0.25] }));
  R.add(r, heart(0.8, { pos: [0.32, 0.95, 0.05], rot: [0, -0.25, -0.25] }));
  const f = R.part('flame', [0, 1.45, 0]);
  R.accent(f, flameTongue(0.46, 0.18, 0, [0, 1.42, 0]), flameTongue(0.3, 0.12, 0.6, [-0.16, 1.4, 0.05]), flameTongue(0.3, 0.12, -0.6, [0.16, 1.4, -0.05]));
  return R.finish();
}
const twinHeartsMotion = (P, t, k) => {
  const beat = Math.pow(Math.max(0, Math.sin(t * 3)), 8) * 0.06 * k;
  P.heartL?.scale.setScalar(1 + beat); P.heartR?.scale.setScalar(1 + beat);
  setRot(P.heartL, 0, 0, 0.06 * k * Math.sin(t * 0.8)); setRot(P.heartR, 0, 0, -0.06 * k * Math.sin(t * 0.8));
  P.flame?.scale.set(1, 1 + 0.15 * k * Math.sin(t * 5), 1);
};

// ── Tulip: a cupped bloom of six pointed petals on a curved stem with two long leaves ───
function tulip() {
  const R = rig('tulip');
  const stem = R.part('stem', [0, 0, 0]);
  R.accent(stem, tube([[0, 0, 0], [0.05, 0.5, 0.02], [-0.02, 1.0, 0], [0, 1.28, 0]], 0.035, { seg: 40 }));
  R.accent(stem, place(feather(0.95, 0.22, { curl: 0.2, thick: 0.02 }), { pos: [0.02, 0.1, 0], rot: [0.2, 0.5, -0.35] }), place(feather(0.8, 0.2, { curl: 0.2, thick: 0.02 }), { pos: [-0.02, 0.15, 0], rot: [-0.2, -2.4, -0.3] }));
  const b = R.part('bloom', [0, 1.28, 0], stem);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU, inner = i % 2;
    const g = new T.SphereGeometry(0.3 - inner * 0.03, 12, 10, a - 0.62, 1.24, 0.05, Math.PI * 0.62);
    g.scale(1, -1.65, 1); // cup opening upward, petals pointed at the top
    g.translate(0, 1.72, 0);
    R.add(b, g);
  }
  R.add(b, blob([0, 1.36, 0], [0.16, 0.1, 0.16]));
  return R.finish();
}
const tulipMotion = (P, t, k) => { setRot(P.stem, 0.05 * k * Math.sin(t * 0.9), 0.3 * k * Math.sin(t * 0.4), 0.06 * k * Math.sin(t * 0.7)); setRot(P.bloom, 0.06 * k * Math.sin(t * 1.3)); };

// ── Ember fox: sitting, pointed muzzle and tall ears, a huge brush tail curled round ────
function fox() {
  const R = rig('fox');
  const body = R.part('body');
  R.add(body,
    loft([[0, 0.22, -0.18], [0, 0.45, -0.1], [0, 0.72, 0.02], [0, 0.9, 0.1]], prof([[0, [0.22, 0.2]], [0.3, [0.26, 0.24]], [0.7, [0.17, 0.18]], [1, [0.12, 0.13]]]), { ref: [0, 0, 1] }),
    ...sym(blob([0.17, 0.22, -0.12], [0.11, 0.2, 0.22], { rot: [-0.2, 0, 0.05] })),
    ...sym(loft([[0.08, 0.72, 0.12], [0.09, 0.4, 0.2], [0.08, 0.06, 0.24]], prof([[0, 0.06], [1, 0.035]]), { ref: [0, 0, 1] })),
    ...sym(blob([0.08, 0.03, 0.28], [0.045, 0.03, 0.07])),
  );
  R.accent(body, blob([0, 0.66, 0.17], [0.11, 0.2, 0.06])); // white chest
  const head = R.part('head', [0, 0.95, 0.12], body);
  R.add(head, blob([0, 1.05, 0.14], [0.15, 0.13, 0.14]), loft([[0, 1.02, 0.22], [0, 0.99, 0.36], [0, 0.97, 0.47]], prof([[0, [0.1, 0.08]], [1, [0.025, 0.02]]]), { ref: [0, 1, 0] }), blob([0, 0.98, 0.48], [0.022, 0.018, 0.018]));
  R.add(head, ...sym(cone(0.075, 0.26, [0.09, 1.25, 0.1], [0.05, 0, -0.18], 4)));
  R.accent(head, ...sym(cone(0.04, 0.16, [0.09, 1.24, 0.13], [0.05, 0, -0.18], 4)), ...sym(blob([0.08, 0.98, 0.3], [0.06, 0.05, 0.08])));
  R.eye(head, [0.06, 1.08, 0.25], 0.022); R.eye(head, [-0.06, 1.08, 0.25], 0.022);
  const tail = R.part('tail', [0, 0.16, -0.28], body);
  R.add(tail, loft([[0, 0.16, -0.28], [-0.28, 0.12, -0.32], [-0.48, 0.14, -0.05], [-0.42, 0.18, 0.28], [-0.2, 0.22, 0.42]], prof([[0, 0.07], [0.4, 0.17], [0.8, 0.13], [1, 0.03]]), { seg: 30, radial: 14 }));
  R.accent(tail, blob([-0.2, 0.22, 0.42], [0.08, 0.07, 0.09])); // white tip
  return R.finish();
}
const foxMotion = (P, t, k) => { setRot(P.head, 0.06 * k * Math.sin(t * 0.8), 0.22 * k * Math.sin(t * 0.45), 0.08 * k * Math.sin(t * 0.6)); setRot(P.tail, 0, 0.12 * k * Math.sin(t * 1.4), 0.05 * k * Math.sin(t * 1.1)); };

// ── Starlight owl: perched on a branch, big disc face, ear tufts, folded wings ──────────
function owl() {
  const R = rig('owl');
  const br = R.part('branch', [0, 0.25, 0]);
  R.accent(br, loft([[-0.7, 0.22, 0.05], [0, 0.26, 0.02], [0.7, 0.2, 0.08]], prof([[0, 0.06], [0.5, 0.075], [1, 0.05]]), { ref: [0, 1, 0] }), ...ring(3, (i) => cone(0.02, 0.08, [-0.1 + i * 0.1, 0.24, 0.16], [Math.PI / 2, 0, 0], 6)));
  const body = R.part('body', [0, 0.8, 0], br);
  R.add(body, blob([0, 0.78, 0], [0.33, 0.48, 0.3]));
  R.accent(body, blob([0, 0.7, 0.16], [0.22, 0.32, 0.16])); // speckled belly
  const wL = R.part('wingL', [0.3, 0.95, 0], body), wR = R.part('wingR', [-0.3, 0.95, 0], body);
  R.add(wL, blob([0.31, 0.72, -0.02], [0.08, 0.36, 0.22], { rot: [0, 0, -0.12] })); R.add(wR, blob([-0.31, 0.72, -0.02], [0.08, 0.36, 0.22], { rot: [0, 0, 0.12] }));
  const head = R.part('head', [0, 1.25, 0], body);
  R.add(head, blob([0, 1.4, 0.02], [0.3, 0.26, 0.26]), ...sym(cone(0.06, 0.2, [0.19, 1.66, 0], [0, 0, -0.35], 5)));
  R.accent(head, ...sym(place(new T.CircleGeometry(0.13, 24), { pos: [0.12, 1.42, 0.25], rot: [0, 0.2, 0] })), cone(0.035, 0.1, [0, 1.33, 0.29], [Math.PI * 0.6, 0, 0], 6));
  R.eye(head, [0.12, 1.43, 0.28], 0.05); R.eye(head, [-0.12, 1.43, 0.28], 0.05);
  return R.finish();
}
const owlMotion = (P, t, k) => {
  const turn = Math.sin(t * 0.35); // owls turn the head a long way, then hold
  setRot(P.head, 0.04 * k * Math.sin(t), 0.9 * k * Math.sign(turn) * Math.pow(Math.abs(turn), 0.4), 0);
  const flap = Math.pow(Math.max(0, Math.sin(t * 0.8)), 10) * 0.4 * k;
  setRot(P.wingL, 0, 0, -flap); setRot(P.wingR, 0, 0, flap);
};

// ── Void mask: a masquerade mask with sweeping horns, on a stand ───────────────────────
function voidMask() {
  const R = rig('voidMask');
  const st = R.part('stand', [0, 0, 0]);
  R.accent(st, cyl(0.22, 0.28, 0.06, [0, 0.03, 0], [0, 0, 0], 6), cyl(0.025, 0.025, 0.9, [0, 0.5, -0.05], [0, 0, 0], 8));
  const m = R.part('mask', [0, 1.15, 0]);
  const s = new T.Shape();
  s.moveTo(0, 0.12); s.bezierCurveTo(0.2, 0.3, 0.55, 0.32, 0.62, 0.08); s.bezierCurveTo(0.66, -0.12, 0.45, -0.28, 0.2, -0.2); s.bezierCurveTo(0.1, -0.17, 0.05, -0.1, 0, -0.12);
  s.bezierCurveTo(-0.05, -0.1, -0.1, -0.17, -0.2, -0.2); s.bezierCurveTo(-0.45, -0.28, -0.66, -0.12, -0.62, 0.08); s.bezierCurveTo(-0.55, 0.32, -0.2, 0.3, 0, 0.12);
  for (const sx of [1, -1]) { const h = new T.Path(); h.absellipse(0.3 * sx, 0.04, 0.13, 0.07, 0, TAU, false, -0.15 * sx); s.holes.push(h); }
  const face = extrude(s, 0.05, { bevel: 0.03, curve: 32, pos: [0, 1.15, 0.02] });
  face.computeBoundingBox();
  const pos = face.attributes.position; for (let i = 0; i < pos.count; i++) { const x = pos.getX(i); pos.setZ(i, pos.getZ(i) - x * x * 0.5); } // curve around the face
  face.computeVertexNormals();
  R.add(m, face);
  R.accent(m, ...sym(horn([0.5, 1.3, -0.08], [0.78, 1.95, -0.22], 0.07, { bend: [0.15, 0, 0] })), place(starShapeGem(), { pos: [0, 1.36, 0.06] }));
  R.eye(m, [0.3, 1.19, 0.0], 0.04); R.eye(m, [-0.3, 1.19, 0.0], 0.04);
  return R.finish();
}
const starShapeGem = () => flat(new T.OctahedronGeometry(0.07, 0));
const voidMaskMotion = (P, t, k) => { setRot(P.mask, 0.06 * k * Math.sin(t * 0.7), 0.4 * k * Math.sin(t * 0.45), 0.05 * k * Math.sin(t * 0.9)); if (P.mask) P.mask.position.y += 0.04 * k * Math.sin(t * 1.1); };

// ── Eye of the Nexus: a great eye with iris and slit pupil inside turning orbit rings ───
function nexusEye() {
  const R = rig('nexusEye');
  const base = R.part('base', [0, 0, 0]);
  R.accent(base, cyl(0.3, 0.4, 0.12, [0, 0.06, 0], [0, 0, 0], 8), cone(0.12, 0.4, [0, 0.32, 0], [Math.PI, 0, 0], 8));
  const eye = R.part('eye', [0, 1.15, 0]);
  R.add(eye, sph(0.46, [0, 1.15, 0], [1, 1, 1], 40, 28));
  R.accent(eye, place(new T.CylinderGeometry(0.24, 0.24, 0.06, 40), { pos: [0, 1.15, 0.43], rot: [Math.PI / 2, 0, 0] }), place(new T.CylinderGeometry(0.04, 0.04, 0.08, 16), { pos: [0, 1.15, 0.46], rot: [Math.PI / 2, 0, 0], scale: [1, 1, 3.2] }));
  // eyelids: two spherical caps, half closed over the top and bottom
  R.add(eye, place(new T.SphereGeometry(0.5, 32, 10, 0, TAU, 0, Math.PI * 0.32), { pos: [0, 1.15, 0], rot: [-0.35, 0, 0] }), place(new T.SphereGeometry(0.5, 32, 10, 0, TAU, 0, Math.PI * 0.3), { pos: [0, 1.15, 0], rot: [Math.PI + 0.35, 0, 0] }));
  const ra = R.part('ringA', [0, 1.15, 0]), rb = R.part('ringB', [0, 1.15, 0]);
  R.accent(ra, tor(0.78, 0.022, [0, 1.15, 0], [Math.PI / 2.4, 0, 0.3], TAU, 96), ...ring(3, (i, a) => sph(0.05, [Math.cos(a) * 0.78, 1.15, Math.sin(a) * 0.78 * 0.4])));
  R.accent(rb, tor(0.92, 0.015, [0, 1.15, 0], [Math.PI / 1.7, 0.4, -0.5], TAU, 96));
  return R.finish();
}
const nexusEyeMotion = (P, t, k) => {
  setRot(P.eye, 0.15 * k * Math.sin(t * 0.6), 0.35 * k * Math.sin(t * 0.37), 0);
  setRot(P.ringA, 0, t * 0.6 * k, 0); setRot(P.ringB, t * 0.4 * k, 0, t * 0.25 * k);
};

// ── Thunder aegis: a kite shield with a raised rim and a lightning bolt emblem ──────────
function aegis() {
  const R = rig('aegis');
  const sh = R.part('shield', [0, 1.05, 0]);
  const s = new T.Shape();
  s.moveTo(0, 0.72); s.quadraticCurveTo(0.4, 0.72, 0.62, 0.58); s.quadraticCurveTo(0.62, -0.1, 0, -0.78); s.quadraticCurveTo(-0.62, -0.1, -0.62, 0.58); s.quadraticCurveTo(-0.4, 0.72, 0, 0.72);
  R.add(sh, extrude(s, 0.08, { bevel: 0.05, curve: 28, pos: [0, 1.05, 0] }));
  R.accent(sh, tube(s.getSpacedPoints(80).map((p) => [p.x * 0.92, 1.05 + p.y * 0.92, 0.09]), 0.03, { closed: true, seg: 120 }));
  const bolt = new T.Shape();
  [[0.12, 0.48], [-0.16, 0.02], [0.02, 0.02], [-0.12, -0.5], [0.2, 0.08], [0.02, 0.08], [0.12, 0.48]].forEach(([x, y], i) => (i ? bolt.lineTo(x, y) : bolt.moveTo(x, y)));
  R.accent(sh, extrude(bolt, 0.06, { bevel: 0.02, pos: [0, 1.05, 0.12] }));
  R.accent(sh, ...[[0.42, 0.45], [-0.42, 0.45], [0, -0.55]].map(([x, y]) => sph(0.04, [x, 1.05 + y, 0.12])));
  return R.finish();
}
const aegisMotion = (P, t, k) => setRot(P.shield, 0.05 * k * Math.sin(t * 0.8), 0.45 * k * Math.sin(t * 0.5), 0.03 * k * Math.sin(t * 1.1));

// ── Golden chalice: a lathe-turned goblet with a gem-studded band and a little wine ─────
function chalice() {
  const R = rig('chalice');
  const c = R.part('cup', [0, 0, 0]);
  R.add(c, lathe([[0, 0], [0.36, 0.02], [0.38, 0.06], [0.22, 0.12], [0.08, 0.2], [0.06, 0.5], [0.11, 0.6], [0.06, 0.7], [0.1, 0.78], [0.3, 0.88], [0.44, 1.1], [0.48, 1.42], [0.46, 1.5], [0.44, 1.46], [0.4, 1.12], [0.28, 0.94], [0, 0.9]], { segments: 48 }));
  R.accent(c, tor(0.465, 0.025, [0, 1.25, 0], [Math.PI / 2, 0, 0], TAU, 64), ...ring(6, (i, a) => flat(place(new T.OctahedronGeometry(0.045, 0), { pos: [Math.cos(a) * 0.475, 1.25, Math.sin(a) * 0.475] }))), tor(0.12, 0.03, [0, 0.6, 0], [Math.PI / 2, 0, 0], TAU, 24));
  R.accent(c, place(new T.CircleGeometry(0.43, 40), { pos: [0, 1.36, 0], rot: [-Math.PI / 2, 0, 0] }));
  return R.finish();
}
const chaliceMotion = (P, t, k) => setRot(P.cup, 0.04 * k * Math.sin(t * 0.9), t * 0.35 * k, 0.04 * k * Math.cos(t * 0.9));

// ── Scepter of light: a jewelled staff with a winged crown head and a floating orb ──────
function scepter() {
  const R = rig('scepter');
  const st = R.part('staff', [0, 1.0, 0]);
  R.add(st, cyl(0.04, 0.05, 1.7, [0, 0.95, 0], [0, 0, 0], 16), ...[0.3, 0.75, 1.2].map((y) => tor(0.06, 0.02, [0, y, 0], [Math.PI / 2, 0, 0], TAU, 20)), sph(0.07, [0, 0.08, 0]));
  R.add(st, lathe([[0, 1.75], [0.12, 1.8], [0.17, 1.9], [0.12, 1.98], [0, 2.0]], { segments: 24 }));
  R.accent(st, ...sym(place(feather(0.36, 0.12, { curl: -0.15, thick: 0.015 }), { pos: [0.08, 1.88, 0], rot: [0, 0, -0.9] })), ...ring(5, (i, a) => cone(0.025, 0.12, [Math.cos(a) * 0.14, 2.02, Math.sin(a) * 0.14], [0, 0, 0], 6)));
  const orb = R.part('orb', [0, 2.2, 0], st);
  R.accent(orb, flat(place(new T.OctahedronGeometry(0.13, 0), { pos: [0, 2.2, 0], scale: [1, 1.4, 1] })));
  return R.finish();
}
const scepterMotion = (P, t, k) => { setRot(P.staff, 0, 0.4 * k * Math.sin(t * 0.5), 0.12 * k * Math.sin(t * 0.7)); setRot(P.orb, 0, t * 1.5 * k); if (P.orb) P.orb.position.y += 0.05 * k * Math.sin(t * 1.6); };

// ── Celestial lion: standing proud, a great flared mane of solar flames ────────────────
function lion() {
  const R = rig('lion');
  const body = R.part('body', [0, 0.75, 0]);
  R.add(body, loft([[0, 0.75, -0.7], [0, 0.8, -0.3], [0, 0.86, 0.15], [0, 0.92, 0.48]], prof([[0, [0.27, 0.28]], [0.5, [0.29, 0.3]], [1, [0.33, 0.37]]]), { ref: [0, 1, 0] }));
  const leg = (x, z, lift = 0) => loft([[x, 0.8, z], [x, 0.45, z + lift * 0.08], [x, 0.06, z + lift * 0.18]], prof([[0, 0.12], [0.6, 0.085], [1, 0.08]]), { ref: [0, 0, 1] });
  R.add(body, leg(0.19, 0.42, 1), leg(-0.19, 0.45), leg(0.2, -0.55), leg(-0.2, -0.55), ...[[0.19, 0.6], [-0.19, 0.5], [0.2, -0.52], [-0.2, -0.52]].map(([x, z]) => blob([x, 0.04, z + 0.06], [0.09, 0.05, 0.12])));
  const head = R.part('head', [0, 1.12, 0.6], body);
  R.add(head, blob([0, 1.15, 0.7], [0.22, 0.22, 0.22]), loft([[0, 1.08, 0.8], [0, 1.05, 0.96]], prof([[0, [0.13, 0.1]], [1, [0.1, 0.07]]]), { ref: [0, 1, 0] }), blob([0, 1.08, 0.98], [0.045, 0.03, 0.025]), ...sym(blob([0.15, 1.33, 0.66], [0.06, 0.06, 0.03])));
  R.eye(head, [0.08, 1.2, 0.9], 0.026); R.eye(head, [-0.08, 1.2, 0.9], 0.026);
  const mane = R.part('mane', [0, 1.15, 0.6], head);
  for (let l = 0; l < 2; l++) for (let i = 0; i < 14; i++) {
    const a = (i / 14) * TAU + l * 0.22, r = 0.27 + l * 0.08;
    R.accent(mane, place(flameTongue(0.3 + l * 0.1, 0.08, 0, [0, 0, 0]), { pos: [Math.cos(a) * r, 1.15 + Math.sin(a) * r, 0.6 - l * 0.08], rot: [0, 0, a - Math.PI / 2] }));
  }
  const tail = R.part('tail', [0, 0.85, -0.78], body);
  R.add(tail, loft([[0, 0.85, -0.76], [0.1, 0.55, -1.0], [0.05, 0.35, -1.12], [0.15, 0.4, -1.3]], prof([[0, 0.05], [1, 0.03]]), { seg: 24, radial: 8 }));
  R.accent(tail, flameTongue(0.2, 0.07, 0.8, [0.17, 0.42, -1.33]));
  return R.finish();
}
const lionMotion = (P, t, k) => {
  setRot(P.head, 0.05 * k * Math.sin(t * 0.6), 0.22 * k * Math.sin(t * 0.35));
  P.mane?.scale.setScalar(1 + 0.05 * k * Math.sin(t * 2.2));
  setRot(P.mane, 0, 0, 0.1 * k * Math.sin(t * 0.5));
  setRot(P.tail, 0, 0.3 * k * Math.sin(t * 1.2), 0.1 * k * Math.sin(t * 0.8));
};

export const PROP_BUILDERS_D = {
  gratitudeStar: [gratitudeStar, gratitudeStarMotion],
  twinHearts: [twinHearts, twinHeartsMotion],
  tulip: [tulip, tulipMotion],
  fox: [fox, foxMotion],
  owl: [owl, owlMotion],
  voidMask: [voidMask, voidMaskMotion],
  nexusEye: [nexusEye, nexusEyeMotion],
  aegis: [aegis, aegisMotion],
  chalice: [chalice, chaliceMotion],
  scepter: [scepter, scepterMotion],
  lion: [lion, lionMotion],
};
// keep the named helpers referenced for tree-shaking clarity
export const _unused = [box, starShape];
