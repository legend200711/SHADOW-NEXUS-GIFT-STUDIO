// 3D effects. Particle effects run entirely on the GPU (positions computed from time + per-particle
// seeds in the vertex shader), so they are deterministic for exports and cheap on tablets.
import { useMemo, useRef, useEffect } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { Line2 } from 'three/examples/jsm/lines/Line2.js';
import { LineGeometry } from 'three/examples/jsm/lines/LineGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';

// ── GPU particles ──────────────────────────────────────────────────
const MODES = { rise: 0, orbit: 1, burst: 2, drift: 3, fall: 4, spark: 5 };
const pVert = /* glsl */`
  attribute vec4 aSeed;
  uniform float uTime, uSpeed, uSize, uScale, uHeight, uRadius, uMode, uPeriod, uStart, uPixel;
  varying float vLife; varying float vAlpha; varying float vMix;
  float h(float n) { return fract(sin(n) * 43758.5453); }
  void main() {
    vec3 p = vec3(0.0); float life = 0.0; float a = 1.0; float sz = 1.0;
    float t = uTime * uSpeed;
    if (uMode < 0.5) {            // rise: flames, smoke, embers
      life = fract(aSeed.x + t * (0.35 + aSeed.w * 0.4));
      float ang = aSeed.y * 6.2832 + t * 0.6 * (aSeed.z - 0.5);
      float r = uRadius * sqrt(aSeed.z) * (1.0 - life * 0.65);
      p = vec3(cos(ang) * r, life * uHeight, sin(ang) * r);
      p.x += sin(life * 9.0 + aSeed.w * 30.0 + t * 2.0) * 0.06 * uHeight * life;
      a = sin(life * 3.1416) * (1.0 - life * 0.3); sz = 1.0 - life * 0.55;
    } else if (uMode < 1.5) {     // orbit: magical particles
      float ang = aSeed.y * 6.2832 + t * (0.4 + aSeed.z * 0.9) * (aSeed.w > 0.5 ? 1.0 : -1.0);
      float r = uRadius * (0.75 + 0.6 * aSeed.w);
      p = vec3(cos(ang) * r, aSeed.x * uHeight + sin(t * 1.3 + aSeed.z * 20.0) * 0.08 * uHeight, sin(ang) * r);
      life = aSeed.x; a = 0.35 + 0.65 * pow(abs(sin(t * 3.0 + aSeed.z * 40.0)), 4.0); sz = 0.6 + aSeed.w * 0.8;
    } else if (uMode < 2.5 || uMode > 4.5) {     // burst / sparks
      float ph = (uTime - uStart) / max(0.001, uPeriod);
      float k = uMode > 4.5 ? fract(ph * (0.6 + aSeed.w * 0.8) + aSeed.x) : clamp(ph, 0.0, 1.0);
      vec3 dir = normalize(vec3(aSeed.x - 0.5, aSeed.y * 0.9 - 0.25, aSeed.z - 0.5) + 0.0001);
      float e = 1.0 - pow(1.0 - k, 3.0);
      p = dir * uRadius * (0.3 + 2.2 * aSeed.w) * e;
      if (uMode > 4.5) p.y -= k * k * uHeight * 0.8;
      life = k; a = (1.0 - k) * step(0.0, ph); sz = 1.0 - k * 0.6;
    } else if (uMode < 3.5) {     // drift: floating motes, dust
      p = vec3((aSeed.x - 0.5) * 2.0 * uRadius, 0.0, (aSeed.z - 0.5) * 2.0 * uRadius);
      p.y = mod(aSeed.y * uHeight + t * (0.05 + aSeed.w * 0.08) * uHeight, uHeight);
      p.x += sin(t * 0.7 + aSeed.w * 12.0) * 0.08 * uRadius;
      p.z += cos(t * 0.5 + aSeed.x * 9.0) * 0.08 * uRadius;
      life = p.y / uHeight; a = sin(life * 3.1416) * (0.4 + 0.6 * pow(abs(sin(t * 2.0 + aSeed.z * 30.0)), 3.0)); sz = 0.5 + aSeed.w;
    } else {                      // fall: snow
      p = vec3((aSeed.x - 0.5) * 2.0 * uRadius, 0.0, (aSeed.z - 0.5) * 2.0 * uRadius);
      p.y = uHeight - mod(aSeed.y * uHeight + t * (0.08 + aSeed.w * 0.1) * uHeight, uHeight);
      p.x += sin(t + aSeed.w * 12.0) * 0.12; life = 1.0 - p.y / uHeight; a = 0.8; sz = 0.6 + aSeed.w * 0.6;
    }
    vLife = life; vAlpha = a; vMix = aSeed.w;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = uSize * sz * uScale * uPixel / max(0.2, -mv.z);
  }`;
const pFrag = /* glsl */`
  uniform vec3 uColor, uColor2; uniform float uOpacity, uSoft;
  varying float vLife; varying float vAlpha; varying float vMix;
  void main() {
    vec2 c = gl_PointCoord - 0.5; float d = length(c);
    float m = uSoft > 0.5 ? smoothstep(0.5, 0.0, d) * 0.6 : smoothstep(0.5, 0.1, d) + smoothstep(0.18, 0.0, d);
    vec3 col = mix(uColor, uColor2, clamp(vLife * 0.9 + vMix * 0.2, 0.0, 1.0));
    float a = m * vAlpha * uOpacity;
    if (a < 0.003) discard;
    gl_FragColor = vec4(col, a);
  }`;

function useParticleMaterial({ additive = true, soft = false }) {
  return useMemo(() => new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uSpeed: { value: 1 }, uSize: { value: 18 }, uScale: { value: 1 }, uHeight: { value: 2 }, uRadius: { value: 1 }, uMode: { value: 0 }, uPeriod: { value: 1 }, uStart: { value: 0 }, uPixel: { value: 1 },
      uColor: { value: new THREE.Color() }, uColor2: { value: new THREE.Color() }, uOpacity: { value: 1 }, uSoft: { value: soft ? 1 : 0 } },
    vertexShader: pVert, fragmentShader: pFrag, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  }), [additive, soft]);
}
function useSeeds(count, seed) {
  return useMemo(() => {
    const g = new THREE.BufferGeometry();
    const s = new Float32Array(count * 4);
    let x = (seed % 2147483646) + 1;
    const r = () => ((x = (x * 16807) % 2147483647) - 1) / 2147483646;
    for (let i = 0; i < s.length; i++) s[i] = r();
    g.setAttribute('aSeed', new THREE.BufferAttribute(s, 4));
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 50);
    return g;
  }, [count, seed]);
}

/** Generic particle effect. cfg: { mode, height, radius, size, additive, soft, period } (in units of the target radius). */
function Particles({ fx, frame, cfg }) {
  const n = Math.max(1, Math.round(fx.count * (frame.current.quality ?? 1)));
  const geo = useSeeds(n, fx.seed);
  const mat = useParticleMaterial({ additive: cfg.additive !== false, soft: !!cfg.soft });
  const ref = useRef();
  useEffect(() => () => { geo.dispose(); mat.dispose(); }, [geo, mat]);
  useFrame(() => {
    const F = frame.current, live = F.fx.get(fx.id), u = mat.uniforms;
    if (!ref.current) return;
    ref.current.visible = !!live;
    if (!live) return;
    const R = F.bounds.radius * live.size;
    ref.current.position.set(F.bounds.center.x + live.offset[0], F.bounds.min.y + (cfg.y ?? 0) * F.bounds.height + live.offset[1], F.bounds.center.z + live.offset[2]);
    u.uTime.value = (F.t - (cfg.mode === 'burst' ? 0 : live.start)) / 1000; u.uSpeed.value = live.speed;
    u.uMode.value = MODES[cfg.mode]; u.uHeight.value = (cfg.height ?? 1) * F.bounds.height * live.size; u.uRadius.value = (cfg.radius ?? 1) * R;
    u.uSize.value = (cfg.size ?? 1) * 0.18 * R; u.uScale.value = 1; u.uPixel.value = F.pixel;
    u.uColor.value.set(live.color); u.uColor2.value.set(live.color2); u.uOpacity.value = Math.min(1.5, live.intensity) * (cfg.opacity ?? 1);
    if (cfg.mode === 'burst') { const per = live.repeat ? live.repeat / 1000 : (cfg.period ?? 1.6); u.uPeriod.value = per / Math.max(0.1, live.speed); u.uStart.value = live.repeat ? Math.floor((F.t - live.start) / live.repeat) * live.repeat / 1000 + live.start / 1000 : live.start / 1000; u.uTime.value = F.t / 1000; u.uSpeed.value = 1; }
    if (cfg.mode === 'spark') { u.uPeriod.value = 1.2 / Math.max(0.1, live.speed); u.uStart.value = 0; u.uTime.value = F.t / 1000; u.uSpeed.value = 1; }
  });
  return <points ref={ref} geometry={geo} material={mat} frustumCulled={false} renderOrder={6} />;
}

// ── lightning ──────────────────────────────────────────────────────
function boltPoints(rand, a, b, depth = 5, jag = 0.22) {
  let pts = [a, b];
  for (let d = 0; d < depth; d++) {
    const next = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const p0 = pts[i - 1], p1 = pts[i];
      const len = p0.distanceTo(p1);
      const mid = p0.clone().lerp(p1, 0.5).add(new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(len * jag));
      next.push(mid, p1);
    }
    pts = next;
  }
  return pts;
}
function Lightning({ fx, frame }) {
  const group = useRef();
  const lines = useMemo(() => Array.from({ length: Math.min(8, Math.max(1, fx.count)) }, () => {
    const core = new Line2(new LineGeometry(), new LineMaterial({ color: '#ffffff', linewidth: 2.2, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    const glow = new Line2(new LineGeometry(), new LineMaterial({ color: '#2ee6ff', linewidth: 6, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending }));
    core.renderOrder = 7; glow.renderOrder = 6;
    return { core, glow, strike: -1 };
  }), [fx.count]);
  useEffect(() => () => lines.forEach((l) => { l.core.geometry.dispose(); l.core.material.dispose(); l.glow.geometry.dispose(); l.glow.material.dispose(); }), [lines]);
  useFrame(() => {
    const F = frame.current, live = F.fx.get(fx.id);
    if (!group.current) return;
    group.current.visible = !!live;
    if (!live) return;
    const B = F.bounds, R = B.radius * live.size;
    lines.forEach((l, i) => {
      const rate = 2.2 * live.speed, local = F.t / 1000 * rate + i * 0.37;
      const strike = Math.floor(local), ph = local - strike;
      if (strike !== l.strike) {
        l.strike = strike;
        let x = (fx.seed + i * 7919 + strike * 104729) % 2147483647 || 1;
        const rand = () => ((x = (x * 16807) % 2147483647) - 1) / 2147483646;
        const ang = rand() * Math.PI * 2, top = new THREE.Vector3(B.center.x + Math.cos(ang) * R * 0.5, B.max.y + R * (0.4 + rand() * 0.6), B.center.z + Math.sin(ang) * R * 0.5);
        const ang2 = ang + (rand() - 0.5) * 2, bottom = new THREE.Vector3(B.center.x + Math.cos(ang2) * R * (0.6 + rand() * 0.5), B.min.y + B.height * rand() * 0.6, B.center.z + Math.sin(ang2) * R * (0.6 + rand() * 0.5));
        const pts = boltPoints(rand, top.add(new THREE.Vector3(...live.offset)), bottom.add(new THREE.Vector3(...live.offset)));
        const arr = pts.flatMap((p) => [p.x, p.y, p.z]);
        l.core.geometry.dispose(); l.glow.geometry.dispose();
        l.core.geometry = new LineGeometry(); l.core.geometry.setPositions(arr); l.glow.geometry = new LineGeometry(); l.glow.geometry.setPositions(arr);
        l.core.computeLineDistances(); l.glow.computeLineDistances();
      }
      const on = ph < 0.32 ? (ph < 0.06 || (ph > 0.12 && ph < 0.22) ? 1 : 0.45) * (1 - ph * 2) : 0;
      const a = on * Math.min(1.5, live.intensity);
      l.core.material.opacity = a; l.glow.material.opacity = a * 0.4;
      l.core.material.color.set(live.color2); l.glow.material.color.set(live.color);
      l.core.material.linewidth = 1.6 * F.dpr; l.glow.material.linewidth = 6 * F.dpr;
      l.core.material.resolution.set(F.size.x, F.size.y); l.glow.material.resolution.set(F.size.x, F.size.y);
      l.core.visible = l.glow.visible = a > 0.01;
    });
  });
  return <group ref={group}>{lines.map((l, i) => <group key={i}><primitive object={l.glow} /><primitive object={l.core} /></group>)}</group>;
}

// ── shader helpers for surfaces ────────────────────────────────────
const energyMat = (frag, extra = {}) => new THREE.ShaderMaterial({
  uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color() }, uColor2: { value: new THREE.Color() }, uIntensity: { value: 1 }, uPhase: { value: 0 }, ...extra },
  vertexShader: 'varying vec2 vUv; varying vec3 vP; void main(){ vUv = uv; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: frag, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
});
function useLive(fx, frame, ref, place) {
  useFrame(() => {
    const F = frame.current, live = F.fx.get(fx.id);
    if (!ref.current) return;
    ref.current.visible = !!live;
    if (live) place(F, live);
  });
}

function EnergyRings({ fx, frame }) {
  const ref = useRef();
  const rings = useMemo(() => Array.from({ length: Math.min(6, Math.max(1, fx.count)) }, (_, i) => new THREE.Mesh(new THREE.TorusGeometry(1, 0.012, 8, 96), new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }))), [fx.count]);
  useEffect(() => () => rings.forEach((r) => { r.geometry.dispose(); r.material.dispose(); }), [rings]);
  useLive(fx, frame, ref, (F, live) => {
    const B = F.bounds, R = B.radius * live.size, t = F.t / 1000 * live.speed;
    ref.current.position.set(B.center.x + live.offset[0], B.center.y + live.offset[1], B.center.z + live.offset[2]);
    rings.forEach((r, i) => {
      const k = i / rings.length;
      r.scale.setScalar(R * (0.9 + 0.25 * k + 0.04 * Math.sin(t * 2 + i)));
      r.rotation.set(Math.PI / 2 + Math.sin(t * 0.7 + i * 2.1) * 0.6, t * (0.6 + k) * (i % 2 ? -1 : 1), Math.cos(t * 0.5 + i) * 0.4);
      r.material.color.set(i % 2 ? live.color2 : live.color);
      r.material.opacity = Math.min(1, live.intensity) * (0.55 + 0.45 * Math.sin(t * 3 + i * 1.7));
    });
  });
  return <group ref={ref}>{rings.map((r, i) => <primitive key={i} object={r} />)}</group>;
}

function Scanlines({ fx, frame }) {
  const ref = useRef();
  const mat = useMemo(() => energyMat(`uniform float uTime, uIntensity, uPhase; uniform vec3 uColor, uColor2; varying vec2 vUv;
    void main(){ float band = smoothstep(0.06, 0.0, abs(vUv.y - uPhase)); float lines = 0.5 + 0.5 * sin(vUv.y * 260.0);
      float a = (band * 0.9 + lines * 0.05 * smoothstep(0.25, 0.0, abs(vUv.y - uPhase))) * uIntensity; gl_FragColor = vec4(mix(uColor, uColor2, band * 0.5) * a, a); }`), []);
  const geo = useMemo(() => new THREE.CylinderGeometry(1, 1, 1, 64, 1, true), []);
  useEffect(() => () => { mat.dispose(); geo.dispose(); }, [mat, geo]);
  useLive(fx, frame, ref, (F, live) => {
    const B = F.bounds;
    ref.current.position.set(B.center.x + live.offset[0], B.min.y + B.height / 2 + live.offset[1], B.center.z + live.offset[2]);
    ref.current.scale.set(B.radius * 0.75 * live.size, B.height * 1.04, B.radius * 0.75 * live.size);
    const u = mat.uniforms; u.uPhase.value = ((F.t / 1000) * 0.45 * live.speed) % 1; u.uColor.value.set(live.color); u.uColor2.value.set(live.color2); u.uIntensity.value = live.intensity * 0.8;
  });
  return <mesh ref={ref} geometry={geo} material={mat} renderOrder={6} />;
}

function LightRays({ fx, frame }) {
  const ref = useRef();
  const cone = useMemo(() => energyMat(`uniform float uTime, uIntensity; uniform vec3 uColor, uColor2; varying vec2 vUv;
    void main(){ float a = pow(1.0 - vUv.y, 1.6) * 0.22 * uIntensity; float rays = 0.6 + 0.4 * sin(vUv.x * 60.0 + uTime * 1.5) * sin(vUv.x * 23.0 - uTime);
      gl_FragColor = vec4(mix(uColor2, uColor, vUv.y) * a * rays, a * rays); }`), []);
  const geo = useMemo(() => { const g = new THREE.CylinderGeometry(1, 0.28, 1, 64, 1, true); g.translate(0, 0.5, 0); return g; }, []);
  const beams = useMemo(() => Array.from({ length: Math.min(16, Math.max(2, fx.count)) }, () => new THREE.Mesh(new THREE.PlaneGeometry(0.06, 1).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }))), [fx.count]);
  useEffect(() => () => { cone.dispose(); geo.dispose(); beams.forEach((b) => { b.geometry.dispose(); b.material.dispose(); }); }, [cone, geo, beams]);
  useLive(fx, frame, ref, (F, live) => {
    const B = F.bounds, R = B.radius * live.size, t = F.t / 1000 * live.speed;
    ref.current.position.set(B.center.x + live.offset[0], B.min.y - 0.02 + live.offset[1], B.center.z + live.offset[2]);
    ref.current.children[0].scale.set(R * 0.85, B.height * 1.25, R * 0.85);
    const u = cone.uniforms; u.uTime.value = t; u.uColor.value.set(live.color); u.uColor2.value.set(live.color2); u.uIntensity.value = live.intensity;
    beams.forEach((b, i) => {
      const a = (i / beams.length) * Math.PI * 2 + t * 0.35;
      b.position.set(Math.cos(a) * R * 0.15, 0, Math.sin(a) * R * 0.15);
      b.rotation.set(Math.sin(a) * 0.55, -a, Math.cos(a) * 0.55);
      b.scale.set(R * (0.6 + 0.4 * Math.sin(i * 7.1)), B.height * (1.1 + 0.4 * Math.sin(t + i)), 1);
      b.material.color.set(live.color); b.material.opacity = 0.12 * live.intensity * (0.5 + 0.5 * Math.sin(t * 2 + i * 1.3));
    });
  });
  return <group ref={ref}><mesh geometry={geo} material={cone} renderOrder={4} />{beams.map((b, i) => <primitive key={i} object={b} />)}</group>;
}

function Portal({ fx, frame }) {
  const ref = useRef();
  const mat = useMemo(() => energyMat(`uniform float uTime, uIntensity; uniform vec3 uColor, uColor2; varying vec2 vUv;
    void main(){ vec2 p = vUv * 2.0 - 1.0; float r = length(p); float a = atan(p.y, p.x);
      float sw = sin(a * 5.0 + r * 14.0 - uTime * 3.0) * 0.5 + 0.5; float ring = smoothstep(0.08, 0.0, abs(r - 0.92));
      float body = smoothstep(1.0, 0.2, r) * (0.25 + 0.5 * sw) * smoothstep(0.0, 0.25, r); float al = (body * 0.6 + ring) * uIntensity * step(r, 1.0);
      gl_FragColor = vec4(mix(uColor2, uColor, sw) * al, al); }`), []);
  const geo = useMemo(() => new THREE.PlaneGeometry(2, 2), []);
  useEffect(() => () => { mat.dispose(); geo.dispose(); }, [mat, geo]);
  useLive(fx, frame, ref, (F, live) => {
    const B = F.bounds, R = B.radius * live.size;
    ref.current.position.set(B.center.x + live.offset[0], B.center.y + live.offset[1], B.min.z - 0.15 + live.offset[2]);
    ref.current.scale.setScalar(R * 1.1);
    const u = mat.uniforms; u.uTime.value = F.t / 1000 * live.speed; u.uColor.value.set(live.color); u.uColor2.value.set(live.color2); u.uIntensity.value = live.intensity;
  });
  return <mesh ref={ref} geometry={geo} material={mat} renderOrder={3} />;
}

function EnergyWaves({ fx, frame }) {
  const ref = useRef();
  const mats = useMemo(() => Array.from({ length: Math.min(6, Math.max(1, fx.count)) }, () => energyMat(`uniform float uIntensity, uPhase; uniform vec3 uColor, uColor2; varying vec2 vUv;
    void main(){ float r = length(vUv * 2.0 - 1.0); float w = smoothstep(0.06, 0.0, abs(r - 0.95)) + smoothstep(0.3, 0.0, abs(r - 0.9)) * 0.25; float a = w * uIntensity * (1.0 - uPhase);
      gl_FragColor = vec4(mix(uColor, uColor2, uPhase) * a, a); }`)), [fx.count]);
  const geo = useMemo(() => new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), []);
  useEffect(() => () => { mats.forEach((m) => m.dispose()); geo.dispose(); }, [mats, geo]);
  useLive(fx, frame, ref, (F, live) => {
    const B = F.bounds, R = B.radius * live.size;
    ref.current.position.set(B.center.x + live.offset[0], B.min.y + 0.01 + live.offset[1], B.center.z + live.offset[2]);
    mats.forEach((m, i) => {
      const ph = ((F.t / 1000) * 0.5 * live.speed + i / mats.length) % 1;
      ref.current.children[i].scale.setScalar(R * (0.3 + ph * 1.9));
      m.uniforms.uPhase.value = ph; m.uniforms.uColor.value.set(live.color); m.uniforms.uColor2.value.set(live.color2); m.uniforms.uIntensity.value = live.intensity;
    });
  });
  return <group ref={ref}>{mats.map((m, i) => <mesh key={i} geometry={geo} material={m} renderOrder={3} />)}</group>;
}

function Explosion({ fx, frame }) {
  const ref = useRef();
  const ring = useMemo(() => energyMat(`uniform float uIntensity, uPhase; uniform vec3 uColor, uColor2; varying vec2 vUv;
    void main(){ float r = length(vUv * 2.0 - 1.0); float w = smoothstep(0.12, 0.0, abs(r - 0.9)); float core = smoothstep(0.6, 0.0, r) * (1.0 - smoothstep(0.0, 0.25, uPhase)) * 1.4;
      float a = (w * (1.0 - uPhase) + core) * uIntensity * step(r, 1.0); gl_FragColor = vec4(mix(uColor2, uColor, uPhase) * a, a); }`), []);
  const geo = useMemo(() => new THREE.PlaneGeometry(2, 2), []);
  useEffect(() => () => { ring.dispose(); geo.dispose(); }, [ring, geo]);
  useLive(fx, frame, ref, (F, live) => {
    const B = F.bounds, R = B.radius * live.size;
    const per = live.repeat ?? 1600 / Math.max(0.1, live.speed), local = live.repeat ? (F.t - live.start) % per : F.t - live.start;
    const ph = Math.min(1, local / Math.min(per, 900));
    ref.current.position.set(B.center.x + live.offset[0], B.center.y + live.offset[1], B.center.z + live.offset[2]);
    const m = ref.current.children[0];
    m.quaternion.copy(F.cameraQuat);
    m.scale.setScalar(R * (0.2 + ph * 2.2));
    ring.uniforms.uPhase.value = ph; ring.uniforms.uColor.value.set(live.color); ring.uniforms.uColor2.value.set(live.color2); ring.uniforms.uIntensity.value = live.intensity * (ph >= 1 ? 0 : 1);
  });
  return <><group ref={ref}><mesh geometry={geo} material={ring} renderOrder={7} /></group><Particles fx={fx} frame={frame} cfg={{ mode: 'burst', radius: 0.6, height: 0.6, size: 0.6, y: 0.5, period: 1.6 }} /></>;
}

/** Glowing outline: an inflated back-face shell that follows the target's meshes. */
function GlowOutline({ fx, frame }) {
  const ref = useRef();
  const mat = useMemo(() => new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color() }, uIntensity: { value: 1 }, uWidth: { value: 0.02 }, uTime: { value: 0 } },
    vertexShader: `uniform float uWidth; varying vec3 vN; varying vec3 vV; void main(){ vec3 p = position + normal * uWidth; vec4 mv = modelViewMatrix * vec4(p,1.0); vN = normalize(normalMatrix * normal); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 uColor; uniform float uIntensity, uTime; varying vec3 vN; varying vec3 vV; void main(){ float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 1.5); float a = f * uIntensity * (0.85 + 0.15 * sin(uTime * 4.0)); gl_FragColor = vec4(uColor * a, a); }`,
    transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.AdditiveBlending,
  }), []);
  const shells = useRef([]);
  useEffect(() => () => mat.dispose(), [mat]);
  useFrame(() => {
    const F = frame.current, live = F.fx.get(fx.id), g = ref.current;
    if (!g) return;
    g.visible = !!live;
    if (!live) return;
    const target = live.target ? F.registry.get(live.target) : F.giftRoot;
    if (!target) return;
    const meshes = [];
    target.traverse((o) => { if (o.isMesh && !o.isSkinnedMesh && !o.userData.holoPass && o.visible && o.geometry?.attributes?.normal) meshes.push(o); });
    while (shells.current.length < meshes.length) { const m = new THREE.Mesh(undefined, mat); m.renderOrder = 2; m.matrixAutoUpdate = false; g.add(m); shells.current.push(m); }
    shells.current.forEach((s, i) => { const src = meshes[i]; s.visible = !!src; if (src) { s.geometry = src.geometry; s.matrix.copy(src.matrixWorld); s.matrixWorldNeedsUpdate = true; } });
    mat.uniforms.uColor.value.set(live.color); mat.uniforms.uIntensity.value = live.intensity * 1.2; mat.uniforms.uWidth.value = 0.012 * live.size * F.bounds.radius; mat.uniforms.uTime.value = F.t / 1000;
  }, 1);
  return <group ref={ref} matrixAutoUpdate={false} />;
}

const PARTICLE_CFG = {
  blueFlames: { mode: 'rise', radius: 0.5, height: 0.9, size: 1.1, y: 0 },
  magicalParticles: { mode: 'orbit', radius: 0.8, height: 1.0, size: 0.35, y: 0 },
  smoke: { mode: 'rise', radius: 0.45, height: 1.4, size: 4.5, additive: false, soft: true, opacity: 0.35, y: 0 },
  mist: { mode: 'drift', radius: 1.5, height: 0.25, size: 6, soft: true, opacity: 0.25, y: 0 },
  sparks: { mode: 'spark', radius: 0.7, height: 1.2, size: 0.18, y: 0.3 },
  floatingParticles: { mode: 'drift', radius: 1.2, height: 1.2, size: 0.25, y: 0 },
};

/** Render one effect from the document. */
export function Effect3D({ fx, frame }) {
  switch (fx.type) {
    case 'blueLightning': case 'greenLightning': return <Lightning fx={fx} frame={frame} />;
    case 'energyRings': return <EnergyRings fx={fx} frame={frame} />;
    case 'scanlines': return <Scanlines fx={fx} frame={frame} />;
    case 'lightRays': return <LightRays fx={fx} frame={frame} />;
    case 'portal': return <Portal fx={fx} frame={frame} />;
    case 'energyWaves': return <EnergyWaves fx={fx} frame={frame} />;
    case 'energyExplosion': return <Explosion fx={fx} frame={frame} />;
    case 'glowOutline': return <GlowOutline fx={fx} frame={frame} />;
    default: return PARTICLE_CFG[fx.type] ? <Particles fx={fx} frame={frame} cfg={PARTICLE_CFG[fx.type]} /> : null;
  }
}

/** Atmosphere particles for environments (dust, snow, embers, mist). Storm flashes are handled by the lights. */
export function Atmosphere({ kind, frame }) {
  const fx = useMemo(() => ({
    dust: { id: 'atm', type: 'floatingParticles', count: 160, color: '#9fc8ff', color2: '#ffffff', seed: 5, intensity: 0.5 },
    snow: { id: 'atm', type: 'x', count: 260, color: '#ffffff', color2: '#cfefff', seed: 6, intensity: 0.8 },
    embers: { id: 'atm', type: 'x', count: 140, color: '#ffb36b', color2: '#ff3d00', seed: 9, intensity: 0.9 },
    mist: { id: 'atm', type: 'mist', count: 36, color: '#8fb4ff', color2: '#2a3f5a', seed: 4, intensity: 0.5 },
    storm: { id: 'atm', type: 'floatingParticles', count: 90, color: '#7fa8ff', color2: '#ffffff', seed: 8, intensity: 0.4 },
  }[kind] ?? null), [kind]);
  const atmFrame = useMemo(() => ({ get current() { const F = frame.current; return { ...F, bounds: F.world, fx: new Map([['atm', { ...fx, size: 1, speed: 1, offset: [0, 0, 0], start: 0 }]]) }; } }), [frame, fx]);
  if (!fx) return null;
  const cfg = kind === 'snow' ? { mode: 'fall', radius: 1, height: 1, size: 0.08 } : kind === 'embers' ? { mode: 'rise', radius: 1, height: 1, size: 0.08 } : kind === 'mist' ? { mode: 'drift', radius: 1, height: 0.12, size: 2.2, soft: true, opacity: 0.3 } : { mode: 'drift', radius: 1, height: 1, size: 0.06 };
  return <Particles fx={fx} frame={atmFrame} cfg={cfg} />;
}
