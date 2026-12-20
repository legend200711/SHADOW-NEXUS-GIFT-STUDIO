// Procedural modelling helpers: smooth lofted bodies along splines, membranes, feathers, horns.
// Everything is built in world units (creature ≈ 2 units tall, standing on y = 0, facing +z).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const smooth = (t) => t * t * (3 - 2 * t);

/** Piecewise profile: prof([[0, a], [0.5, b], [1, c]]) → u ↦ smoothly interpolated value (numbers or [rx, ry]). */
export function prof(stops) {
  return (u) => {
    if (u <= stops[0][0]) return stops[0][1];
    for (let i = 1; i < stops.length; i++) {
      const [u1, v1] = stops[i];
      if (u <= u1) {
        const [u0, v0] = stops[i - 1];
        const k = smooth((u - u0) / (u1 - u0 || 1));
        return Array.isArray(v0) ? v0.map((x, j) => x + (v1[j] - x) * k) : v0 + (v1 - v0) * k;
      }
    }
    return stops[stops.length - 1][1];
  };
}

/**
 * Loft an elliptical cross-section along a Catmull-Rom spine.
 * radius(u) → r or [rx, ry]; ref: reference "up" used to orient the cross-section (avoid parallel to the spine).
 * twist(u) → radians; bump(u, angle) → radial multiplier (muscles, ridges).
 */
export function loft(points, radius, { seg = 28, radial = 18, ref = [0, 1, 0], twist = null, bump = null, capStart = true, capEnd = true } = {}) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => V(...p)), false, 'centripetal');
  const up = V(...ref).normalize(), alt = Math.abs(up.y) > 0.9 ? V(0, 0, 1) : V(0, 1, 0);
  const pos = [], uv = [], idx = [];
  const side = new THREE.Vector3(), nor = new THREE.Vector3();
  for (let i = 0; i <= seg; i++) {
    const u = i / seg;
    const P = curve.getPointAt(u), T = curve.getTangentAt(u);
    const r0 = Math.abs(T.dot(up)) > 0.97 ? alt : up;
    side.crossVectors(T, r0).normalize();
    nor.crossVectors(side, T).normalize();
    let r = radius(u);
    const [rx, ry] = Array.isArray(r) ? r : [r, r];
    const tw = twist ? twist(u) : 0;
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2 + tw;
      const b = bump ? bump(u, a) : 1;
      pos.push(P.x + (side.x * Math.cos(a) * rx + nor.x * Math.sin(a) * ry) * b, P.y + (side.y * Math.cos(a) * rx + nor.y * Math.sin(a) * ry) * b, P.z + (side.z * Math.cos(a) * rx + nor.z * Math.sin(a) * ry) * b);
      uv.push(j / radial, u);
    }
  }
  const row = radial + 1;
  for (let i = 0; i < seg; i++) for (let j = 0; j < radial; j++) {
    const a = i * row + j, b = a + row;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const cap = (i, flip) => {
    const P = curve.getPointAt(i / seg), c = pos.length / 3;
    pos.push(P.x, P.y, P.z); uv.push(0.5, i / seg);
    for (let j = 0; j < radial; j++) { const a = i * row + j; flip ? idx.push(c, a + 1, a) : idx.push(c, a, a + 1); }
  };
  if (capStart) cap(0, false);
  if (capEnd) cap(seg, true);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Ellipsoid blob (convenience). */
export function blob([x, y, z], [rx, ry, rz], { w = 20, h = 14, rot = [0, 0, 0] } = {}) {
  const g = new THREE.SphereGeometry(1, w, h);
  g.scale(rx, ry, rz);
  g.rotateX(rot[0]); g.rotateY(rot[1]); g.rotateZ(rot[2]);
  g.translate(x, y, z);
  return g;
}

/** A curved cone (horn, claw, spike) from base to tip. */
export function horn(base, tip, r, { bend = [0, 0, 0], seg = 10, radial = 10 } = {}) {
  const b = V(...base), t = V(...tip);
  const mid = b.clone().lerp(t, 0.5).add(V(...bend));
  return loft([b.toArray(), mid.toArray(), t.toArray()], (u) => r * (1 - u) + 0.002, { seg, radial, ref: Math.abs(t.y - b.y) > Math.abs(t.z - b.z) ? [0, 0, 1] : [0, 1, 0], capEnd: false });
}

/** Apply a transform to a geometry (bake position / rotation / scale). */
export function place(g, { pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1] } = {}) {
  const o = new THREE.Object3D();
  o.position.set(...pos); o.rotation.set(...rot); o.scale.set(...scale); o.updateMatrix();
  g.applyMatrix4(o.matrix);
  return g;
}

/** A feather: a leaf blade along +y with a curved rachis; thickness gives it real depth. */
export function feather(len, wid, { curl = 0.15, tipCurve = 0.1, thick = 0.012 } = {}) {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.bezierCurveTo(wid * 0.9, len * 0.18, wid * 0.7, len * 0.8, 0, len);
  s.bezierCurveTo(-wid * 0.45, len * 0.75, -wid * 0.55, len * 0.2, 0, 0);
  const g = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false, curveSegments: 10 });
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) / len;
    p.setZ(i, p.getZ(i) - thick / 2 + Math.sin(y * Math.PI * 0.9) * curl * len + y * y * tipCurve * len);
  }
  g.computeVertexNormals();
  return g;
}

/**
 * A membrane (bat/dragon wing) spanned between "finger" tips. points: [[x, y, z], ...] outline in order
 * (shoulder first). The surface is triangulated as a fan and given a slight billow.
 */
export function membrane(points, { billow = 0.08, rows = 6 } = {}) {
  const P = points.map((p) => V(...p));
  const root = P[0];
  const pos = [], idx = [], uv = [];
  // fan strips from root to each outline edge, subdivided for a smooth billow
  for (let e = 1; e < P.length - 1; e++) {
    const a = P[e], b = P[e + 1];
    const base = pos.length / 3;
    for (let r = 0; r <= rows; r++) {
      const k = r / rows;
      for (let c = 0; c <= 4; c++) {
        const m = c / 4;
        const edge = a.clone().lerp(b, m);
        const q = root.clone().lerp(edge, k);
        const sag = Math.sin(k * Math.PI) * Math.sin(m * Math.PI) * billow * edge.distanceTo(root);
        q.y -= sag; q.z -= sag * 0.6;
        pos.push(q.x, q.y, q.z); uv.push(m, k);
      }
    }
    for (let r = 0; r < rows; r++) for (let c = 0; c < 4; c++) {
      const i0 = base + r * 5 + c, i1 = i0 + 5;
      idx.push(i0, i1, i0 + 1, i1, i1 + 1, i0 + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Lathe (surface of revolution) from [radius, y] pairs, with an optional per-vertex displacement. */
export function lathe(profile, { segments = 48, displace = null, phiStart = 0, phiLength = Math.PI * 2 } = {}) {
  const g = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), segments, phiStart, phiLength);
  if (displace) {
    const p = g.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); displace(v); p.setXYZ(i, v.x, v.y, v.z); }
    g.computeVertexNormals();
  }
  return g;
}

/** Merge geometries into one (one draw call per pass). Normalizes attributes to position/normal/uv. */
export function merge(list) {
  const clean = list.filter(Boolean).map((g) => {
    let x = g.index ? g : g;
    if (!x.attributes.uv) x.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(x.attributes.position.count * 2), 2));
    if (!x.attributes.normal) x.computeVertexNormals();
    for (const k of Object.keys(x.attributes)) if (!['position', 'normal', 'uv'].includes(k)) x.deleteAttribute(k);
    return x.index ? x.toNonIndexed() : x;
  });
  const m = mergeGeometries(clean, false);
  clean.forEach((g) => g.dispose());
  return m;
}
export const mirrorX = (g) => { const c = g.clone(); c.scale(-1, 1, 1); const idx = c.index; if (idx) { const a = idx.array; for (let i = 0; i < a.length; i += 3) { const t = a[i]; a[i] = a[i + 2]; a[i + 2] = t; } } else { const p = c.attributes.position.array; for (let i = 0; i < p.length; i += 9) for (let k = 0; k < 3; k++) { const t = p[i + k]; p[i + k] = p[i + 6 + k]; p[i + 6 + k] = t; } } c.computeVertexNormals(); return c; };
