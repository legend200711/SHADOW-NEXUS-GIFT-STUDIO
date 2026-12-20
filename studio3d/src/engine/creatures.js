// The six original Founder's hologram creatures, modelled procedurally in 3D. Each creature is a
// hierarchy of named parts (pivoted at their joints) so wings, tails, heads and jaws animate on their own.
// Every builder is distinct: different anatomy, pose, silhouette and idle motion.
import * as THREE from 'three';
import { loft, prof, blob, horn, place, feather, membrane, lathe, merge, mirrorX } from './geometry.js';

const D2R = Math.PI / 180;

export function rig(kind) {
  const root = new THREE.Group();
  root.name = kind;
  const parts = {};
  const part = (name, pivot = [0, 0, 0], parent = null) => {
    const g = new THREE.Group();
    g.name = name; g.userData.part = name; g.userData.pivot = pivot; g.userData.geos = []; g.userData.geos2 = []; g.userData.eyes = [];
    const pp = parent ? parent.userData.pivot : [0, 0, 0];
    g.position.set(pivot[0] - pp[0], pivot[1] - pp[1], pivot[2] - pp[2]);
    (parent ?? root).add(g);
    parts[name] = g;
    return g;
  };
  const add = (p, ...geos) => { p.userData.geos.push(...geos.flat()); };
  // accent geometry: drawn in the material's accent colour (stems, gems, trims), so props can be two-tone
  const accent = (p, ...geos) => { p.userData.geos2.push(...geos.flat()); };
  const eye = (p, pos, r = 0.035) => p.userData.eyes.push({ pos, r });
  const finish = () => {
    for (const p of Object.values(parts)) {
      const [px, py, pz] = p.userData.pivot;
      if (p.userData.geos.length) {
        const g = merge(p.userData.geos);
        g.translate(-px, -py, -pz);
        g.computeBoundingSphere();
        const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#8fdfff', roughness: 0.4, metalness: 0.1 }));
        m.name = `${p.name}-mesh`;
        p.add(m);
      }
      if (p.userData.geos2.length) {
        const g = merge(p.userData.geos2);
        g.translate(-px, -py, -pz);
        g.computeBoundingSphere();
        const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.3, metalness: 0.4 }));
        m.name = `${p.name}-accent`; m.userData.tint = 'accent';
        p.add(m);
      }
      for (const e of p.userData.eyes) {
        const m = new THREE.Mesh(new THREE.SphereGeometry(e.r, 14, 10), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
        m.position.set(e.pos[0] - px, e.pos[1] - py, e.pos[2] - pz);
        m.userData.holoPass = 'eye';
        m.renderOrder = 5;
        m.name = 'eye';
        p.add(m);
      }
      delete p.userData.geos; delete p.userData.geos2; delete p.userData.eyes;
      p.userData.rest = p.rotation.clone();
    }
    return { root, parts };
  };
  return { root, parts, part, add, accent, eye, finish };
}
export const sym = (g) => [g, mirrorX(g)];
const rest = (p) => p.userData.rest;
export const setRot = (p, x = 0, y = 0, z = 0) => { if (!p) return; const r = rest(p); p.rotation.set(r.x + x, r.y + y, r.z + z); };

// ── Wolf: sitting, head raised in a howl, bushy tail curled at its feet ──────────────────
function wolf() {
  const R = rig('wolf');
  const body = R.part('body', [0, 0, 0]);
  R.add(body,
    loft([[0, 0.46, -0.42], [0, 0.72, -0.3], [0, 1.02, -0.08], [0, 1.3, 0.12], [0, 1.46, 0.22]], prof([[0, [0.2, 0.18]], [0.12, [0.36, 0.34]], [0.45, [0.31, 0.33]], [0.78, [0.29, 0.34]], [1, [0.2, 0.22]]]), { ref: [0, 0, 1], bump: (u, a) => 1 + 0.06 * Math.sin(a * 3) * Math.sin(u * Math.PI) }),
    // chest ruff
    loft([[0, 1.0, 0.18], [0, 1.18, 0.3], [0, 1.36, 0.3]], prof([[0, 0.05], [0.4, 0.2], [1, 0.08]]), { ref: [0, 0, 1], bump: (u, a) => 1 + 0.18 * Math.max(0, Math.sin(a * 9)) * Math.sin(u * Math.PI) }),
    // haunches and folded hind legs
    ...sym(blob([0.26, 0.42, -0.3], [0.17, 0.28, 0.33], { rot: [-0.3, 0, 0.1] })),
    ...sym(loft([[0.3, 0.3, -0.22], [0.31, 0.12, 0.0], [0.28, 0.05, 0.22]], prof([[0, 0.11], [0.6, 0.07], [1, 0.06]]))),
    ...sym(blob([0.28, 0.045, 0.27], [0.08, 0.045, 0.11])),
    // straight front legs with paws
    ...sym(loft([[0.17, 1.02, 0.2], [0.18, 0.62, 0.3], [0.165, 0.2, 0.36], [0.16, 0.05, 0.38]], prof([[0, 0.12], [0.3, 0.095], [0.75, 0.065], [1, 0.06]]), { ref: [0, 0, 1] })),
    ...sym(blob([0.16, 0.04, 0.44], [0.075, 0.045, 0.11])),
  );
  const head = R.part('head', [0, 1.46, 0.24], body);
  R.add(head,
    loft([[0, 1.4, 0.2], [0, 1.6, 0.28], [0, 1.72, 0.33]], prof([[0, 0.2], [1, 0.17]]), { ref: [0, 0, 1], capStart: false }),
    loft([[0, 1.66, 0.18], [0, 1.78, 0.36], [0, 1.9, 0.56], [0, 2.0, 0.74]], prof([[0, [0.19, 0.18]], [0.35, [0.17, 0.16]], [0.7, [0.09, 0.08]], [1, [0.05, 0.04]]]), { ref: [0, 1, 0] }),
    blob([0, 2.0, 0.76], [0.038, 0.03, 0.035]), // nose
    ...sym(blob([0.15, 1.74, 0.22], [0.07, 0.1, 0.08])), // cheek fur
  );
  R.eye(head, [0.09, 1.84, 0.46], 0.03); R.eye(head, [-0.09, 1.84, 0.46], 0.03);
  const jaw = R.part('jaw', [0, 1.74, 0.42], head);
  R.add(jaw, loft([[0, 1.73, 0.4], [0, 1.82, 0.58], [0, 1.9, 0.7]], prof([[0, [0.1, 0.05]], [1, [0.04, 0.025]]]), { ref: [0, 1, 0] }));
  jaw.rotation.x = 0.28;
  const earL = R.part('earL', [0.1, 1.86, 0.2], head), earR = R.part('earR', [-0.1, 1.86, 0.2], head);
  R.add(earL, loft([[0.1, 1.84, 0.2], [0.13, 1.98, 0.14], [0.15, 2.1, 0.08]], prof([[0, [0.07, 0.03]], [1, [0.005, 0.004]]]), { ref: [0, 0, 1] }));
  R.add(earR, mirrorX(loft([[0.1, 1.84, 0.2], [0.13, 1.98, 0.14], [0.15, 2.1, 0.08]], prof([[0, [0.07, 0.03]], [1, [0.005, 0.004]]]), { ref: [0, 0, 1] })));
  const tail = R.part('tail', [0, 0.32, -0.6], body);
  R.add(tail, loft([[0, 0.32, -0.6], [0.22, 0.14, -0.72], [0.48, 0.1, -0.42], [0.55, 0.1, -0.05], [0.45, 0.12, 0.25]], prof([[0, 0.08], [0.35, 0.15], [0.75, 0.13], [1, 0.02]]), { bump: (u, a) => 1 + 0.12 * Math.max(0, Math.sin(a * 7 + u * 20)) }));
  return R.finish();
}
function wolfMotion(P, t, k) {
  const s = Math.sin(t * 1.4);
  setRot(P.head, -0.06 * k * (0.5 + 0.5 * s), 0.08 * k * Math.sin(t * 0.7));
  setRot(P.jaw, 0.12 * k * Math.max(0, Math.sin(t * 1.4 + 0.4)));
  setRot(P.tail, 0, 0.12 * k * Math.sin(t * 2.2));
  setRot(P.earL, 0, 0, 0.12 * k * Math.max(0, Math.sin(t * 3.1)));
  setRot(P.earR, 0, 0, -0.12 * k * Math.max(0, Math.sin(t * 2.7 + 1)));
}

// ── Black Cat: sitting upright, slender, tail curled around its paws, pointed ears ───────
function cat() {
  const R = rig('cat');
  const body = R.part('body');
  R.add(body,
    loft([[0, 0.26, -0.16], [0, 0.48, -0.1], [0, 0.78, 0.02], [0, 1.0, 0.1]], prof([[0, [0.24, 0.2]], [0.25, [0.3, 0.28]], [0.6, [0.21, 0.22]], [1, [0.14, 0.15]]]), { ref: [0, 0, 1] }),
    ...sym(blob([0.19, 0.27, -0.12], [0.13, 0.22, 0.24], { rot: [-0.2, 0, 0.05] })),
    ...sym(blob([0.17, 0.05, 0.1], [0.07, 0.045, 0.14])),
    ...sym(loft([[0.09, 0.82, 0.12], [0.1, 0.45, 0.2], [0.09, 0.12, 0.24], [0.09, 0.03, 0.27]], prof([[0, 0.07], [0.4, 0.05], [1, 0.042]]), { ref: [0, 0, 1] })),
    ...sym(blob([0.09, 0.03, 0.3], [0.05, 0.03, 0.07])),
  );
  const head = R.part('head', [0, 1.04, 0.12], body);
  R.add(head,
    loft([[0, 0.96, 0.1], [0, 1.06, 0.13]], prof([[0, 0.13], [1, 0.12]]), { ref: [0, 0, 1], capStart: false, capEnd: false }),
    blob([0, 1.17, 0.16], [0.18, 0.155, 0.16]),
    blob([0, 1.12, 0.3], [0.075, 0.06, 0.06]), // muzzle
    blob([0, 1.15, 0.345], [0.02, 0.015, 0.015]),
  );
  R.eye(head, [0.07, 1.2, 0.3], 0.03); R.eye(head, [-0.07, 1.2, 0.3], 0.03);
  const ear = () => loft([[0.1, 1.27, 0.14], [0.12, 1.36, 0.13], [0.14, 1.45, 0.11]], prof([[0, [0.07, 0.025]], [1, [0.004, 0.003]]]), { ref: [0, 0, 1] });
  const earL = R.part('earL', [0.1, 1.28, 0.14], head), earR = R.part('earR', [-0.1, 1.28, 0.14], head);
  R.add(earL, ear()); R.add(earR, mirrorX(ear()));
  const tail = R.part('tail', [0, 0.18, -0.3], body);
  R.add(tail, loft([[0, 0.18, -0.3], [-0.25, 0.07, -0.25], [-0.36, 0.06, 0.05], [-0.22, 0.06, 0.32], [0.05, 0.08, 0.4], [0.22, 0.16, 0.38], [0.3, 0.3, 0.3]], prof([[0, 0.065], [0.7, 0.05], [1, 0.012]])));
  return R.finish();
}
function catMotion(P, t, k) {
  setRot(P.head, 0.04 * k * Math.sin(t * 0.9), 0.18 * k * Math.sin(t * 0.45), 0.05 * k * Math.sin(t * 0.6));
  setRot(P.tail, 0, 0.1 * k * Math.sin(t * 1.6), 0.05 * k * Math.sin(t * 1.1));
  const flick = Math.pow(Math.max(0, Math.sin(t * 2.3)), 12);
  setRot(P.earL, -0.3 * k * flick, 0, 0.1 * k * flick);
  setRot(P.earR, -0.2 * k * Math.pow(Math.max(0, Math.sin(t * 1.7 + 2)), 12));
}

// ── Raven: perched on a branch, wings half spread, hooked beak, fanned tail ──────────────
function ravenWing() {
  const g = [];
  g.push(loft([[0, 0, 0], [0.3, 0.05, -0.02], [0.62, 0.12, -0.08]], prof([[0, [0.07, 0.03]], [1, [0.03, 0.015]]]), { ref: [0, 1, 0] }));
  for (let i = 0; i < 9; i++) {
    const k = i / 8, len = 0.42 + 0.34 * Math.sin(k * Math.PI * 0.8) + k * 0.15;
    g.push(place(feather(len, 0.06 + 0.02 * (1 - k), { curl: 0.06 }), { pos: [0.12 + k * 0.5, 0.06 + k * 0.06, -0.06 - k * 0.02], rot: [0.15, 0, -Math.PI / 2 + 0.25 - k * 1.05] }));
  }
  for (let i = 0; i < 7; i++) {
    const k = i / 6;
    g.push(place(feather(0.22, 0.05, { curl: 0.04 }), { pos: [0.05 + k * 0.45, 0.06 + k * 0.05, -0.02], rot: [0.2, 0, -Math.PI / 2 + 0.6 - k * 0.6] }));
  }
  return g;
}
function raven() {
  const R = rig('raven');
  const body = R.part('body');
  R.add(body,
    loft([[0, 0.62, -0.42], [0, 0.74, -0.2], [0, 0.88, 0.02], [0, 1.02, 0.16]], prof([[0, [0.07, 0.05]], [0.35, [0.21, 0.2]], [0.7, [0.23, 0.24]], [1, [0.15, 0.16]]]), { bump: (u, a) => 1 + 0.05 * Math.sin(a * 11) * u }),
    // legs and talons on the branch
    ...sym(loft([[0.07, 0.72, 0.02], [0.07, 0.6, 0.06], [0.07, 0.48, 0.08]], prof([[0, 0.035], [1, 0.02]]), { ref: [0, 0, 1] })),
    ...[-0.04, 0, 0.04].flatMap((dx) => sym(horn([0.07 + dx * 0.4, 0.48, 0.08], [0.07 + dx, 0.43, 0.17], 0.012, { bend: [0, -0.02, 0] }))),
    // the branch (part of the gift's identity)
    loft([[-0.7, 0.42, 0.06], [-0.2, 0.44, 0.1], [0.3, 0.43, 0.07], [0.75, 0.47, 0.02]], prof([[0, 0.05], [0.5, 0.045], [1, 0.03]]), { bump: (u, a) => 1 + 0.08 * Math.sin(a * 5 + u * 30) }),
    horn([0.35, 0.43, 0.07], [0.55, 0.62, 0.15], 0.025, { bend: [0, 0.04, 0] }),
  );
  const head = R.part('head', [0, 1.06, 0.2], body);
  R.add(head,
    blob([0, 1.15, 0.27], [0.13, 0.12, 0.15]),
    loft([[0, 1.15, 0.38], [0, 1.13, 0.5], [0, 1.08, 0.6]], prof([[0, [0.045, 0.05]], [0.7, [0.02, 0.025]], [1, [0.004, 0.004]]]), { ref: [0, 1, 0] }), // beak
    loft([[0, 1.04, 0.16], [0, 1.0, 0.3]], prof([[0, 0.08], [1, 0.04]]), { bump: (u, a) => 1 + 0.25 * Math.max(0, Math.sin(a * 6)) }), // throat hackles
  );
  R.eye(head, [0.075, 1.19, 0.35], 0.022); R.eye(head, [-0.075, 1.19, 0.35], 0.022);
  const wingL = R.part('wingL', [0.17, 0.95, 0.04], body), wingR = R.part('wingR', [-0.17, 0.95, 0.04], body);
  const w = ravenWing();
  R.add(wingL, w.map((g) => g.clone().translate(0.17, 0.95, 0.04)));
  R.add(wingR, w.map((g) => mirrorX(g.clone().translate(0.17, 0.95, 0.04))));
  w.forEach((g) => g.dispose());
  wingL.rotation.set(0.1, -0.5, 0.35); wingR.rotation.set(0.1, 0.5, -0.35);
  const tail = R.part('tail', [0, 0.64, -0.4], body);
  for (let i = 0; i < 7; i++) { const a = (i - 3) * 0.12; R.add(tail, place(feather(0.42, 0.07, { curl: 0.04 }), { pos: [0, 0.64, -0.4], rot: [Math.PI * 0.62, a, 0] })); }
  return R.finish();
}
function ravenMotion(P, t, k) {
  const flap = Math.sin(t * 2.6) * 0.5 + 0.5;
  setRot(P.wingL, 0, -0.15 * k * flap, 0.35 * k * flap);
  setRot(P.wingR, 0, 0.15 * k * flap, -0.35 * k * flap);
  const peck = Math.pow(Math.max(0, Math.sin(t * 0.8)), 6);
  setRot(P.head, 0.25 * k * peck, 0.35 * k * Math.sin(t * 0.5), 0.12 * k * Math.sin(t * 1.3));
  setRot(P.tail, 0.08 * k * Math.sin(t * 1.9));
}

// ── Phoenix: rising with wings swept high, long flowing tail plumes, flame crest ─────────
function phoenixWing() {
  const g = [loft([[0, 0, 0], [0.32, 0.22, -0.05], [0.62, 0.55, -0.12], [0.8, 0.95, -0.16]], prof([[0, [0.08, 0.04]], [1, [0.025, 0.015]]]), { ref: [0, 0, 1] })];
  for (let i = 0; i < 12; i++) {
    const k = i / 11, len = 0.55 + 0.55 * Math.sin(k * Math.PI * 0.85);
    g.push(place(feather(len, 0.09, { curl: 0.1, tipCurve: 0.05 }), { pos: [0.1 + k * 0.7, 0.12 + k * 0.82, -0.08 - k * 0.08], rot: [0.25, 0.1, -0.15 - k * 1.25] }));
  }
  for (let i = 0; i < 9; i++) {
    const k = i / 8;
    g.push(place(feather(0.32, 0.07, { curl: 0.08 }), { pos: [0.08 + k * 0.6, 0.1 + k * 0.62, -0.05], rot: [0.3, 0, 0.35 - k * 1.1] }));
  }
  return g;
}
function phoenix() {
  const R = rig('phoenix');
  const body = R.part('body');
  R.add(body,
    loft([[0, 0.86, -0.18], [0, 1.08, -0.06], [0, 1.34, 0.06], [0, 1.56, 0.14]], prof([[0, [0.08, 0.07]], [0.3, [0.19, 0.18]], [0.7, [0.18, 0.2]], [1, [0.1, 0.11]]]), { ref: [0, 0, 1], bump: (u, a) => 1 + 0.07 * Math.max(0, Math.sin(a * 8 + u * 12)) }),
    ...sym(loft([[0.07, 0.92, -0.06], [0.08, 0.74, 0.02], [0.07, 0.6, 0.08]], prof([[0, 0.04], [1, 0.022]]), { ref: [0, 0, 1] })),
    ...[-0.04, 0, 0.04].flatMap((dx) => sym(horn([0.07, 0.6, 0.08], [0.07 + dx, 0.55, 0.16], 0.012))),
  );
  const head = R.part('head', [0, 1.6, 0.16], body);
  R.add(head,
    loft([[0, 1.52, 0.12], [0, 1.66, 0.2], [0, 1.74, 0.24]], prof([[0, 0.1], [1, 0.085]]), { ref: [0, 0, 1], capStart: false }),
    blob([0, 1.8, 0.27], [0.1, 0.09, 0.115]),
    loft([[0, 1.8, 0.37], [0, 1.77, 0.46], [0, 1.72, 0.52]], prof([[0, [0.035, 0.04]], [1, [0.004, 0.004]]]), { ref: [0, 1, 0] }),
  );
  R.eye(head, [0.055, 1.83, 0.34], 0.02); R.eye(head, [-0.055, 1.83, 0.34], 0.02);
  const crest = R.part('crest', [0, 1.86, 0.22], head);
  for (let i = 0; i < 5; i++) R.add(crest, place(feather(0.32 + i * 0.05, 0.035, { curl: 0.2 }), { pos: [0, 1.86, 0.22], rot: [-0.9 - i * 0.18, 0, 0] }));
  const wingL = R.part('wingL', [0.14, 1.36, 0.02], body), wingR = R.part('wingR', [-0.14, 1.36, 0.02], body);
  const w = phoenixWing();
  R.add(wingL, w.map((g) => g.clone().translate(0.14, 1.36, 0.02)));
  R.add(wingR, w.map((g) => mirrorX(g.clone().translate(0.14, 1.36, 0.02))));
  w.forEach((g) => g.dispose());
  wingL.rotation.set(0, -0.35, 0.05); wingR.rotation.set(0, 0.35, -0.05);
  const tail = R.part('tail', [0, 0.9, -0.2], body);
  const plume = (dir, len, sw) => loft([[0, 0.9, -0.2], [dir * 0.2, 0.55, -0.45], [dir * 0.45 * sw, 0.25, -0.55], [dir * 0.7 * sw, 0.12, -0.35 + len * 0.1]], prof([[0, [0.05, 0.012]], [0.5, [0.09, 0.014]], [0.9, [0.06, 0.01]], [1, [0.004, 0.004]]]), { seg: 34, radial: 10, twist: (u) => u * 1.2 * dir });
  R.add(tail, plume(1, 1, 1), plume(-1, 1, 1), plume(0.4, 1.4, 1.6), plume(-0.4, 1.4, 1.6), plume(0.05, 2, 0.4));
  R.add(tail, ...[1, -1, 0.4 * 1.6, -0.4 * 1.6].map((d) => blob([d * 0.7, 0.13, -0.25], [0.06, 0.02, 0.09])));
  return R.finish();
}
function phoenixMotion(P, t, k) {
  const flap = Math.sin(t * 2.1);
  setRot(P.wingL, 0.1 * k * flap, -0.2 * k * flap, 0.45 * k * flap);
  setRot(P.wingR, 0.1 * k * flap, 0.2 * k * flap, -0.45 * k * flap);
  setRot(P.tail, 0.08 * k * Math.sin(t * 2.1 + 1.2), 0.06 * k * Math.sin(t * 1.1));
  setRot(P.head, -0.08 * k * flap, 0.15 * k * Math.sin(t * 0.6));
  setRot(P.crest, 0.15 * k * Math.sin(t * 3.3));
}

// ── Reaper: floating hooded wraith, tattered cloak, skeletal arms, great scythe ──────────
function reaper() {
  const R = rig('reaper');
  const body = R.part('body');
  const cloak = R.part('cloak', [0, 1.5, 0], body);
  const tatter = (v) => {
    const a = Math.atan2(v.z, v.x);
    if (v.y < 0.55) {
      const k = (0.55 - v.y) / 0.55;
      v.y += k * 0.12 * (Math.sin(a * 9) + 0.6 * Math.sin(a * 23 + 1.3));
      v.x *= 1 + 0.08 * k * Math.sin(a * 5); v.z *= 1 + 0.08 * k * Math.sin(a * 5);
    }
    // folds
    const f = 1 + 0.045 * Math.sin(a * 12 + v.y * 4);
    v.x *= f; v.z *= f;
  };
  R.add(cloak, lathe([[0.001, 1.55], [0.2, 1.54], [0.3, 1.46], [0.34, 1.3], [0.36, 1.05], [0.42, 0.75], [0.52, 0.45], [0.62, 0.18], [0.66, 0.08]], { segments: 64, displace: tatter }),
    lathe([[0.6, 0.1], [0.5, 0.2], [0.4, 0.6], [0.3, 1.1], [0.001, 1.3]], { segments: 48, displace: tatter })); // inner lining closes the bottom
  const hood = R.part('hood', [0, 1.55, 0.02], body);
  R.add(hood, lathe([[0.001, 2.05], [0.14, 2.02], [0.22, 1.92], [0.25, 1.78], [0.24, 1.62], [0.3, 1.5]], { segments: 48, phiStart: Math.PI * 0.14, phiLength: Math.PI * 1.72 }),
    blob([0, 1.78, 0.04], [0.16, 0.2, 0.15])); // the dark face inside the hood
  R.eye(hood, [0.055, 1.8, 0.17], 0.026); R.eye(hood, [-0.055, 1.8, 0.17], 0.026);
  const arm = (s) => [
    loft([[s * 0.3, 1.42, 0.02], [s * 0.42, 1.18, 0.14], [s * 0.36, 1.0, 0.32]], prof([[0, 0.1], [0.6, 0.13], [1, 0.17]]), { bump: (u, a) => 1 + 0.08 * Math.sin(a * 7) * u, capEnd: false }),
    ...[0, 1, 2, 3].map((i) => horn([s * (0.34 + i * 0.015), 0.98, 0.34], [s * (0.3 + i * 0.03), 0.9, 0.44], 0.014, { bend: [0, -0.03, 0.02] })),
  ];
  const armL = R.part('armL', [0.3, 1.42, 0.02], body), armR = R.part('armR', [-0.3, 1.42, 0.02], body);
  R.add(armL, arm(1)); R.add(armR, arm(-1));
  const scythe = R.part('scythe', [-0.34, 0.95, 0.4], armR);
  R.add(scythe, loft([[-0.34, 0.05, 0.42], [-0.34, 0.95, 0.4], [-0.33, 2.2, 0.38]], () => 0.025, { seg: 12, radial: 10, ref: [0, 0, 1] }));
  const blade = new THREE.Shape();
  blade.moveTo(0, 0); blade.bezierCurveTo(0.35, 0.2, 0.75, 0.15, 1.05, -0.32); blade.bezierCurveTo(0.7, -0.02, 0.35, -0.02, 0, -0.1); blade.lineTo(0, 0);
  const bg = new THREE.ExtrudeGeometry(blade, { depth: 0.02, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.012, bevelSegments: 2, curveSegments: 18 });
  R.add(scythe, place(bg, { pos: [-0.33, 2.15, 0.38], rot: [0, Math.PI * 0.8, 0] }), blob([-0.33, 2.16, 0.38], [0.05, 0.06, 0.05]));
  scythe.rotation.z = -0.12;
  return R.finish();
}
function reaperMotion(P, t, k) {
  setRot(P.cloak, 0.03 * k * Math.sin(t * 1.3), 0.05 * k * Math.sin(t * 0.8), 0.03 * k * Math.sin(t * 1.1));
  setRot(P.hood, 0.06 * k * Math.sin(t * 0.7), 0.2 * k * Math.sin(t * 0.35));
  setRot(P.armR, 0.06 * k * Math.sin(t * 0.9));
  setRot(P.scythe, 0, 0, -0.05 * k * Math.sin(t * 0.9 + 0.5));
  setRot(P.armL, -0.1 * k * Math.sin(t * 1.2), 0, 0.06 * k * Math.sin(t * 0.7));
}

// ── Dragon: crouched four-legged, serpentine neck, horned head, spread bat wings, spiked tail
function dragonWing() {
  const f = [[0, 0, 0], [0.42, 0.42, -0.08], [0.85, 0.72, -0.2]];
  const tips = [[1.65, 0.95, -0.35], [1.6, 0.35, -0.55], [1.3, -0.12, -0.6], [0.85, -0.28, -0.5]];
  const g = [loft(f, prof([[0, 0.07], [1, 0.035]]), { ref: [0, 0, 1] })];
  for (const tp of tips) { g.push(loft([f[2], [(f[2][0] + tp[0]) / 2, (f[2][1] + tp[1]) / 2 + 0.06, (f[2][2] + tp[2]) / 2], tp], prof([[0, 0.03], [1, 0.008]]), { seg: 10, radial: 8 })); g.push(horn(tp, [tp[0] + 0.06, tp[1] - 0.04, tp[2] - 0.02], 0.02)); }
  g.push(membrane([[0.05, 0, 0], f[1], f[2], ...tips, [0.25, -0.32, -0.25], [0, -0.12, -0.05]], { billow: 0.07 }));
  return g;
}
function dragon() {
  const R = rig('dragon');
  const body = R.part('body');
  R.add(body,
    loft([[0, 0.72, -0.62], [0, 0.82, -0.25], [0, 0.92, 0.12], [0, 1.02, 0.42]], prof([[0, [0.22, 0.22]], [0.4, [0.36, 0.33]], [0.8, [0.32, 0.34]], [1, [0.22, 0.24]]]), { bump: (u, a) => 1 + 0.06 * Math.max(0, Math.sin(a * 2 - 1.5)) + 0.03 * Math.sin(a * 14) }),
    // belly plates
    loft([[0, 0.6, -0.4], [0, 0.66, 0.0], [0, 0.78, 0.38]], prof([[0, [0.2, 0.06]], [0.5, [0.24, 0.07]], [1, [0.18, 0.06]]]), { bump: (u, a) => 1 + 0.12 * Math.max(0, Math.sin(u * 40)) }),
    // hind legs: thighs, shins, feet, claws
    ...sym(blob([0.3, 0.68, -0.45], [0.16, 0.3, 0.26], { rot: [0.35, 0, -0.1] })),
    ...sym(loft([[0.34, 0.5, -0.38], [0.38, 0.22, -0.52], [0.36, 0.05, -0.3]], prof([[0, 0.11], [0.5, 0.07], [1, 0.07]]))),
    ...sym(blob([0.36, 0.045, -0.2], [0.1, 0.045, 0.16])),
    // front legs
    ...sym(loft([[0.24, 0.9, 0.35], [0.32, 0.5, 0.48], [0.3, 0.2, 0.5], [0.29, 0.05, 0.58]], prof([[0, 0.1], [0.4, 0.075], [1, 0.06]]))),
    ...sym(blob([0.29, 0.04, 0.64], [0.08, 0.04, 0.12])),
    ...[-0.06, 0, 0.06].flatMap((dx) => [...sym(horn([0.36 + dx, 0.04, -0.06], [0.36 + dx * 1.4, 0.01, 0.04], 0.022)), ...sym(horn([0.29 + dx, 0.04, 0.74], [0.29 + dx * 1.4, 0.01, 0.84], 0.02))]),
    // back spikes
    ...[0, 1, 2, 3, 4].map((i) => horn([0, 1.12 - i * 0.05, 0.25 - i * 0.18], [0, 1.28 - i * 0.05, 0.16 - i * 0.2], 0.035)),
  );
  const neck = R.part('neck', [0, 1.05, 0.48], body);
  R.add(neck, loft([[0, 0.98, 0.42], [0, 1.25, 0.62], [0, 1.58, 0.66], [0, 1.82, 0.82]], prof([[0, 0.2], [0.5, 0.14], [1, 0.12]]), { capStart: false, bump: (u, a) => 1 + 0.08 * Math.max(0, Math.sin(u * 26)) * Math.max(0, -Math.sin(a)) }),
    ...[0, 1, 2, 3].map((i) => horn([0, 1.3 + i * 0.13, 0.52 + i * 0.07], [0, 1.4 + i * 0.13, 0.42 + i * 0.07], 0.03)));
  const head = R.part('head', [0, 1.84, 0.84], neck);
  R.add(head,
    loft([[0, 1.88, 0.74], [0, 1.9, 0.96], [0, 1.84, 1.18], [0, 1.8, 1.34]], prof([[0, [0.15, 0.14]], [0.4, [0.13, 0.11]], [0.8, [0.08, 0.06]], [1, [0.06, 0.04]]]), { ref: [0, 1, 0], bump: (u, a) => 1 + 0.12 * Math.max(0, Math.sin(a)) * Math.max(0, Math.sin(u * 7)) }),
    ...sym(horn([0.09, 1.98, 0.8], [0.22, 2.2, 0.42], 0.045, { bend: [0.04, 0.12, 0] })),
    ...sym(horn([0.12, 1.92, 0.76], [0.26, 1.9, 0.5], 0.03)),
    ...sym(blob([0.11, 1.96, 0.98], [0.04, 0.025, 0.08])), // brow ridges
  );
  R.eye(head, [0.1, 1.94, 1.04], 0.026); R.eye(head, [-0.1, 1.94, 1.04], 0.026);
  const jaw = R.part('jaw', [0, 1.8, 0.86], head);
  R.add(jaw, loft([[0, 1.78, 0.84], [0, 1.75, 1.05], [0, 1.72, 1.28]], prof([[0, [0.12, 0.06]], [1, [0.05, 0.025]]]), { ref: [0, 1, 0] }),
    ...[0, 1, 2].flatMap((i) => sym(horn([0.05, 1.76, 1.08 + i * 0.07], [0.05, 1.82, 1.1 + i * 0.07], 0.012))));
  jaw.rotation.x = 0.22;
  const wingL = R.part('wingL', [0.22, 1.12, 0.22], body), wingR = R.part('wingR', [-0.22, 1.12, 0.22], body);
  const w = dragonWing();
  R.add(wingL, w.map((g) => g.clone().translate(0.22, 1.12, 0.22)));
  R.add(wingR, w.map((g) => mirrorX(g.clone().translate(0.22, 1.12, 0.22))));
  w.forEach((g) => g.dispose());
  wingL.rotation.set(0, -0.3, 0.25); wingR.rotation.set(0, 0.3, -0.25);
  const tail = R.part('tail', [0, 0.72, -0.62], body);
  R.add(tail, loft([[0, 0.72, -0.62], [0.12, 0.45, -1.0], [0.45, 0.18, -1.3], [0.85, 0.1, -1.25], [1.15, 0.12, -0.95]], prof([[0, 0.2], [0.5, 0.1], [1, 0.03]]), { seg: 36 }),
    ...[0, 1, 2, 3, 4, 5].map((i) => { const u = 0.12 + i * 0.14; return horn([0.05 + u * 0.8, 0.7 - u * 0.62 + 0.08, -0.7 - u * 0.6], [0.05 + u * 0.8, 0.7 - u * 0.62 + 0.2, -0.75 - u * 0.6], 0.025); }));
  const spade = new THREE.Shape(); spade.moveTo(0, 0); spade.lineTo(0.12, 0.08); spade.lineTo(0.28, 0); spade.lineTo(0.12, -0.08); spade.lineTo(0, 0);
  R.add(tail, place(new THREE.ExtrudeGeometry(spade, { depth: 0.02, bevelEnabled: false }), { pos: [1.12, 0.12, -0.96], rot: [Math.PI / 2, 0, 0.85] }));
  return R.finish();
}
function dragonMotion(P, t, k) {
  const flap = Math.sin(t * 1.6);
  setRot(P.wingL, 0.05 * k * flap, -0.15 * k * flap, 0.4 * k * flap);
  setRot(P.wingR, 0.05 * k * flap, 0.15 * k * flap, -0.4 * k * flap);
  setRot(P.neck, -0.05 * k * Math.sin(t * 0.8), 0.1 * k * Math.sin(t * 0.5));
  setRot(P.head, 0.06 * k * Math.sin(t * 0.8 + 1), 0.08 * k * Math.sin(t * 0.6));
  setRot(P.jaw, 0.18 * k * Math.pow(Math.max(0, Math.sin(t * 0.7)), 4));
  setRot(P.tail, 0, 0.18 * k * Math.sin(t * 1.2), 0.05 * k * Math.sin(t * 0.9));
}

export const CREATURE_BUILDERS = { wolf: [wolf, wolfMotion], cat: [cat, catMotion], raven: [raven, ravenMotion], phoenix: [phoenix, phoenixMotion], reaper: [reaper, reaperMotion], dragon: [dragon, dragonMotion] };

const cache = new Map();
/** Build (or clone from cache) a creature. Returns { root, parts, motion(t, amount) }. */
export function buildCreature(kind) {
  const [build, motionFn] = CREATURE_BUILDERS[kind] ?? CREATURE_BUILDERS.wolf;
  if (!cache.has(kind)) cache.set(kind, build());
  const src = cache.get(kind).root;
  const root = src.clone(true); // geometries are shared, materials cloned below
  const parts = {};
  root.traverse((o) => {
    if (o.userData.part) { parts[o.userData.part] = o; o.userData.rest = o.rotation.clone(); }
    if (o.isMesh) o.material = o.material.clone();
  });
  return { root, parts, motion: (t, amount = 1) => motionFn(parts, t, amount) };
}
export { D2R };
