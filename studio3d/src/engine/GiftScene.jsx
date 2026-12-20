// The live 3D gift scene (React Three Fiber). Everything that changes per frame is driven from one
// mutable frame record (F) filled at the start of each frame by evaluateScene(), so the editor, the
// preview lab and the exporters all render exactly the same deterministic result for a given time.
import { useEffect, useMemo, useRef, useState, createContext, useContext, Suspense } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, TransformControls, Grid, MeshReflectorMaterial } from '@react-three/drei';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { evaluateScene, presetEffects, auraEffects } from './evaluate.js';
import { buildCreature } from './models.js';
import { holographize } from './holoMaterial.js';
import { loadModel, loadTexture, textureFromUrl } from './loaders.js';
import { Effect3D, Atmosphere } from './effects3d.jsx';
import { createRenderer, renderToCanvas } from '@classic/studio/renderer.js';

const D2R = Math.PI / 180;
const FrameCtx = createContext(null);
export const useFrameRecord = () => useContext(FrameCtx);

/** Create the per-scene frame record. The host keeps it in a ref so exporters can drive time. */
export function createFrameRecord() {
  return {
    t: 0, playing: true, speed: 1, exporting: false, ev: null, fx: new Map(),
    bounds: { center: new THREE.Vector3(0, 0.8, 0), min: new THREE.Vector3(-0.8, 0, -0.8), max: new THREE.Vector3(0.8, 1.6, 0.8), radius: 1, height: 1.6 },
    world: { center: new THREE.Vector3(0, 2, 0), min: new THREE.Vector3(-6, 0, -6), max: new THREE.Vector3(6, 5, 6), radius: 6, height: 5 },
    pixel: 600, dpr: 1, size: new THREE.Vector2(1, 1), cameraQuat: new THREE.Quaternion(), registry: new Map(), boxes: new Map(), giftRoot: null,
    quality: 1, boundsDirty: true, dragging: false, stats: { fps: 0, frameMs: 0, calls: 0, triangles: 0 }, listeners: new Set(),
  };
}

// ── clock + evaluation (runs first every frame) ─────────────────────
function Evaluator({ scene, frame }) {
  const sceneRef = useRef(scene);
  sceneRef.current = scene;
  const { gl, camera, size } = useThree();
  const acc = useRef({ n: 0, time: 0 });
  useEffect(() => { frame.current.boundsDirty = true; }, [scene.objects, frame]);
  useFrame((state, delta) => {
    const F = frame.current, sc = sceneRef.current, tl = sc.timeline;
    if (F.playing && !F.exporting) {
      F.t += Math.min(delta, 0.1) * 1000 * F.speed * tl.speed;
      if (F.t >= tl.duration) { if (tl.loop) F.t %= tl.duration; else { F.t = tl.duration; F.playing = false; F.listeners.forEach((f) => f('ended')); } }
    }
    F.ev = evaluateScene(sc, F.t);
    // preview-lab delivery simulation (entrance / exit) wraps the gift's own animation
    if (F.delivery) { const k = F.delivery.k, r = F.ev.root; r.scale *= 0.2 + 0.8 * k; r.opacity *= k; r.glow *= 1 + (1 - k) * 2.5; r.y += (1 - k) * (F.delivery.phase === 'exit' ? 0.6 : -0.3); }
    F.fx = new Map(F.ev.effects.map((f) => [f.id, f]));
    const buf = gl.getDrawingBufferSize(F.size);
    F.dpr = gl.getPixelRatio();
    F.pixel = buf.y / (2 * Math.tan((camera.fov * D2R) / 2));
    F.cameraQuat.copy(camera.quaternion);
    if (F.boundsDirty) computeBounds(F, sc);
    // performance meter (editor / preview lab)
    const a = acc.current; a.n++; a.time += delta;
    if (a.time >= 0.5) { F.stats.fps = Math.round(a.n / a.time); F.stats.frameMs = +(1000 * a.time / a.n).toFixed(1); F.stats.calls = gl.info.render.calls; F.stats.triangles = gl.info.render.triangles; a.n = 0; a.time = 0; }
  }, -10);
  void size;
  return null;
}
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _b = new THREE.Box3();
/** Gift bounds from each object's local content box and its document (rest) transform: stable while animating. */
function computeBounds(F, sc) {
  const box = new THREE.Box3();
  const focus = sc.objects.filter((o) => o.visible && o.type !== 'group' && !(o.type === 'primitive' && o.primitive.kind === 'platform'));
  for (const o of focus) {
    const local = F.boxes.get(o.id);
    if (!local || local.isEmpty()) continue;
    _e.set(o.rotation[0] * D2R, o.rotation[1] * D2R, o.rotation[2] * D2R);
    _m.compose(new THREE.Vector3(...o.position), _q.setFromEuler(_e), new THREE.Vector3(...o.scale));
    box.union(_b.copy(local).applyMatrix4(_m));
  }
  if (box.isEmpty()) box.set(new THREE.Vector3(-0.8, 0, -0.8), new THREE.Vector3(0.8, 1.6, 0.8));
  const B = F.bounds;
  box.getCenter(B.center); B.min.copy(box.min); B.max.copy(box.max);
  B.height = Math.max(0.2, box.max.y - box.min.y);
  // effect radius: the body's footprint, not the full wingspan
  B.radius = Math.min(B.height * 0.75, Math.max(0.3, (Math.max(box.max.x - box.min.x, box.max.z - box.min.z) / 2) * 0.7));
  F.boundsDirty = false;
}

// ── rendering (bloom composer or plain) — runs last ─────────────────
const _buf = new THREE.Vector2();
function Renderer({ env, frame, quality, transparent }) {
  const { gl, scene, camera, size } = useThree();
  const composer = useMemo(() => {
    const c = new EffectComposer(gl);
    c.addPass(new RenderPass(scene, camera));
    const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.5, 0.4, 0.92);
    c.addPass(bloom); c.addPass(new OutputPass());
    c.bloom = bloom;
    return c;
  }, [gl, scene, camera]);
  useEffect(() => () => composer.dispose(), [composer]);
  void size;
  useFrame(() => {
    const F = frame.current;
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    gl.toneMappingExposure = env.exposure;
    const useBloom = quality.bloom && env.bloom > 0.01 && !(transparent || F.transparent);
    if (useBloom) {
      const b = gl.getDrawingBufferSize(_buf);
      if (b.x !== composer._bw || b.y !== composer._bh) { composer.setPixelRatio(1); composer.setSize(b.x, b.y); composer._bw = b.x; composer._bh = b.y; }
      composer.bloom.strength = 0.42 * env.bloom * (F.ev?.root.glow > 1 ? Math.min(1.5, 0.9 + 0.1 * F.ev.root.glow) : 1); composer.render();
    } else gl.render(scene, camera);
  }, 10);
  return null;
}

// ── environment ─────────────────────────────────────────────────────
function gradientTexture(a, b) {
  const c = document.createElement('canvas'); c.width = 4; c.height = 256;
  const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, a); gr.addColorStop(1, b); g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function Environment({ env, frame, quality, transparent }) {
  const { scene, gl } = useThree();
  const bgKey = `${env.background.type}|${env.background.color}|${env.background.color2}|${transparent}`;
  useEffect(() => {
    if (transparent || env.background.type === 'transparent') { scene.background = null; gl.setClearAlpha(0); return; }
    if (env.background.type === 'color') { scene.background = new THREE.Color(env.background.color); return; }
    const t = gradientTexture(env.background.color, env.background.color2);
    scene.background = t;
    return () => t.dispose();
  }, [bgKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { scene.fog = env.fog.enabled ? new THREE.FogExp2(env.fog.color, env.fog.density) : null; }, [scene, env.fog.enabled, env.fog.color, env.fog.density]);
  useEffect(() => {
    const pm = new THREE.PMREMGenerator(gl);
    const tex = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = tex; scene.environmentIntensity = 0.45;
    pm.dispose();
    return () => { scene.environment = null; tex.dispose(); };
  }, [gl, scene]);
  const reflect = quality.reflections && env.floor.reflect > 0.25;
  return (
    <>
      {env.floor.enabled && (
        <mesh rotation-x={-Math.PI / 2} position-y={-0.001} receiveShadow userData={{ noPick: true }}>
          <circleGeometry args={[14, 64]} />
          {reflect
            ? <MeshReflectorMaterial color={env.floor.color} blur={[300, 80]} resolution={512} mixBlur={1} mixStrength={2.2 * env.floor.reflect} roughness={0.85} depthScale={0.6} minDepthThreshold={0.4} maxDepthThreshold={1.2} metalness={0.5} mirror={0} />
            : <meshStandardMaterial color={env.floor.color} roughness={1 - env.floor.reflect * 0.7} metalness={0.4} envMapIntensity={env.floor.reflect} />}
        </mesh>
      )}
      {env.floor.enabled && env.floor.grid && <Grid position-y={0.002} args={[20, 20]} cellSize={0.25} cellThickness={0.6} cellColor="#12324a" sectionSize={1} sectionThickness={1} sectionColor="#1d5c7a" fadeDistance={14} fadeStrength={1.6} infiniteGrid userData={{ noPick: true }} />}
      {env.atmosphere !== 'none' && <Atmosphere kind={env.atmosphere} frame={frame} />}
    </>
  );
}

// ── lights ──────────────────────────────────────────────────────────
function SceneLight({ light, frame, shadows, storm }) {
  const ref = useRef();
  const target = useMemo(() => { const o = new THREE.Object3D(); o.position.set(0, 0.8, 0); return o; }, []);
  useFrame(() => {
    const l = ref.current, F = frame.current;
    if (!l) return;
    const ev = F.ev?.lights.get(light.id);
    if (!ev) return;
    let k = 1;
    if (storm && light.type !== 'ambient') { const s = F.t / 1000, n = Math.floor(s * 2.3); const r = Math.sin(n * 91.7) * 43758.5; const f = r - Math.floor(r); if (f > 0.72) k += 2.5 * Math.max(0, 1 - ((s * 2.3) % 1) * 5); }
    l.intensity = ev.intensity * k * (light.type === 'point' || light.type === 'spot' ? 1 : 1);
    l.color.set(ev.color);
    if (l.position) l.position.set(...ev.position);
  });
  if (!light.enabled) return null;
  const sh = shadows && light.castShadow;
  switch (light.type) {
    case 'ambient': return <ambientLight ref={ref} color={light.color} intensity={light.intensity} />;
    case 'directional': case 'rim':
      return <><primitive object={target} /><directionalLight ref={ref} color={light.color} intensity={light.intensity} position={light.position} target={target} castShadow={sh && light.type !== 'rim'} shadow-mapSize={[1024, 1024]} shadow-camera-left={-4} shadow-camera-right={4} shadow-camera-top={4} shadow-camera-bottom={-4} shadow-bias={-0.0004} /></>;
    case 'spot':
      return <><primitive object={target} /><spotLight ref={ref} color={light.color} intensity={light.intensity} position={light.position} angle={light.angle * D2R} penumbra={0.5} distance={light.distance} decay={1.4} target={target} castShadow={sh} shadow-mapSize={[1024, 1024]} shadow-bias={-0.0004} /></>;
    default: return <pointLight ref={ref} color={light.color} intensity={light.intensity} position={light.position} distance={light.distance} decay={1.6} castShadow={sh} />;
  }
}

// ── objects ─────────────────────────────────────────────────────────
function materialFor(o, ev, root) {
  const p = { ...o.material };
  for (const k of ['emission', 'scanlines', 'distortion', 'edge', 'reflection']) if (ev[k] != null) p[k] = ev[k];
  return p;
}
function applyObjectFrame(group, o, ev, root, isTop) {
  const pos = ev.position, rot = ev.rotation, sc = ev.scale;
  if (isTop) {
    group.position.set(pos[0], pos[1] + root.y, pos[2]);
    group.rotation.set(rot[0] * D2R, (rot[1] + root.ry) * D2R, (rot[2] + root.rz) * D2R, 'YXZ');
    group.scale.set(sc[0] * root.scale, sc[1] * root.scale, sc[2] * root.scale);
  } else {
    group.position.set(...pos);
    group.rotation.set(rot[0] * D2R, rot[1] * D2R, rot[2] * D2R, 'YXZ');
    group.scale.set(...sc);
  }
}

/** A built Object3D with a hologram controller, updated every frame. */
function HoloContent({ object3d, o, frame, onBox, motion, mixer, holoMap }) {
  const ctl = useMemo(() => holographize(object3d, { map: holoMap }), [object3d, holoMap]);
  useEffect(() => () => ctl.dispose(), [ctl]);
  useEffect(() => {
    object3d.updateMatrixWorld(true);
    const inv = new THREE.Matrix4();
    const box = new THREE.Box3();
    object3d.traverse((m) => { if (m.isMesh && !m.userData.holoPass) { m.geometry.computeBoundingBox?.(); const b = m.geometry.boundingBox; if (b) box.union(b.clone().applyMatrix4(inv.copy(m.matrixWorld))); } });
    // matrixWorld already relative to object3d's parent chain; strip the content root's world transform
    const parentInv = new THREE.Matrix4().copy(object3d.parent?.matrixWorld ?? new THREE.Matrix4()).invert();
    box.applyMatrix4(parentInv);
    onBox(box);
  }, [object3d]); // eslint-disable-line react-hooks/exhaustive-deps
  useFrame(() => {
    const F = frame.current, ev = F.ev?.objects.get(o.id);
    if (!ev) return;
    const root = F.ev.root;
    const t = F.t;
    motion?.(t, ev);
    if (mixer) mixer(t);
    object3d.traverse((m) => { if (m.isMesh && !m.userData.holoPass && m.userData.holoPass !== 'eye') { m.castShadow = o.castShadow && o.material.mode !== 'hologram'; m.receiveShadow = o.material.mode !== 'hologram'; } });
    ctl.update(materialFor(o, ev, root), { time: t, fade: ev.opacity * root.opacity, glowMul: ev.glow * root.glow, colorOverride: ev.color });
  });
  return <primitive object={object3d} />;
}

function CreatureContent({ o, frame, onBox }) {
  const cr = useMemo(() => buildCreature(o.creature.kind), [o.creature.kind]);
  const motion = (t, ev) => {
    cr.motion((t / 1000) * o.creature.speed, o.creature.motion);
    for (const [name, r] of Object.entries(ev.parts)) { const p = cr.parts[name]; if (p) { p.rotation.x += r[0] * D2R; p.rotation.y += r[1] * D2R; p.rotation.z += r[2] * D2R; } }
  };
  return <HoloContent object3d={cr.root} o={o} frame={frame} onBox={onBox} motion={motion} />;
}

function ModelContent({ o, frame, onBox, onStatus }) {
  const [m, setM] = useState(null);
  useEffect(() => {
    if (!o.model.assetId) { setM(null); return; }
    let live = true;
    onStatus?.(o.id, { loading: true, progress: 0 });
    loadModel(o.model.assetId, (p) => onStatus?.(o.id, { loading: true, progress: p })).then((r) => {
      if (!live) return;
      const wrap = new THREE.Group();
      wrap.add(r.scene);
      if (o.model.normalize) {
        r.scene.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(r.scene), sz = box.getSize(new THREE.Vector3());
        const k = 1.6 / Math.max(sz.y, sz.x * 0.8, sz.z * 0.8, 1e-3);
        r.scene.scale.multiplyScalar(k);
        const c = box.getCenter(new THREE.Vector3());
        r.scene.position.set(-c.x * k, -box.min.y * k, -c.z * k);
      }
      const mixer = r.animations.length ? new THREE.AnimationMixer(r.scene) : null;
      setM({ root: wrap, animations: r.animations, mixer });
      onStatus?.(o.id, { loading: false, clips: r.animations.map((a) => a.name || 'Animation') });
    }).catch((e) => live && onStatus?.(o.id, { loading: false, error: e.message }));
    return () => { live = false; };
  }, [o.model.assetId, o.model.normalize]); // eslint-disable-line react-hooks/exhaustive-deps
  const clipName = o.model.clip, clipSpeed = o.model.clipSpeed;
  const action = useMemo(() => {
    if (!m?.mixer) return null;
    m.mixer.stopAllAction();
    const clip = m.animations.find((a) => a.name === clipName) ?? (clipName === '' ? null : m.animations[0]);
    if (!clip) return null;
    const a = m.mixer.clipAction(clip); a.play(); return { a, clip };
  }, [m, clipName]);
  if (!m) return <mesh visible={false}><boxGeometry args={[0.01, 0.01, 0.01]} /></mesh>;
  // deterministic skeletal playback: time comes from the timeline, not wall clock
  const mixer = action ? (t) => { action.a.time = ((t / 1000) * clipSpeed) % action.clip.duration; m.mixer.update(0); } : null;
  return <HoloContent object3d={m.root} o={o} frame={frame} onBox={onBox} mixer={mixer} />;
}

/** A 2D artwork project (layers, effects) rendered to a texture with the 2D editor's own renderer. Refreshes when the tab regains focus. */
function useProjectTexture(projectId) {
  const [tex, setTex] = useState(null);
  useEffect(() => {
    if (!projectId) { setTex(null); return; }
    let live = true, renderer = null, canvasTex = null, doc = null;
    const draw = () => {
      if (!live || !doc || !renderer) return;
      const c = renderToCanvas(renderer, { ...doc, background: { type: 'transparent' } }, 0, { width: 1024 });
      if (!canvasTex) { canvasTex = new THREE.CanvasTexture(c); canvasTex.colorSpace = THREE.SRGBColorSpace; setTex(canvasTex); }
      else { canvasTex.image = c; canvasTex.needsUpdate = true; }
    };
    const load = async () => {
      try {
        const { api } = await import('@classic/js/api.js');
        const r = await api.get(`/projects/${projectId}`);
        doc = r.project.doc;
        renderer ??= createRenderer({ onNeedsRedraw: draw });
        draw();
      } catch { /* missing or no access: nothing to show */ }
    };
    load();
    const onFocus = () => load();
    addEventListener('focus', onFocus);
    return () => { live = false; removeEventListener('focus', onFocus); renderer?.dispose(); canvasTex?.dispose(); };
  }, [projectId]);
  return tex;
}

function ImageContent({ o, frame, onBox }) {
  const [assetTex, setTex] = useState(null);
  const projTex = useProjectTexture(o.image.assetId || o.image.src ? null : o.image.projectId);
  const tex = o.image.assetId || o.image.src ? assetTex : projTex;
  // an uploaded image (assetId), the gift's own catalog artwork (src), or a live 2D artwork project
  useEffect(() => { let live = true; setTex(null); const p = o.image.assetId ? loadTexture(o.image.assetId) : o.image.src ? textureFromUrl(o.image.src) : null; p?.then((t) => live && setTex(t)).catch(() => {}); return () => { live = false; }; }, [o.image.assetId, o.image.src]);
  const { width, height, depth, slices, doubleSided, billboard } = o.image;
  const aspect = tex?.image ? tex.image.width / tex.image.height : 1;
  const w = aspect >= 1 ? width : height * aspect, h = aspect >= 1 ? width / aspect : height;
  const root = useMemo(() => {
    const g = new THREE.Group();
    const geo = new THREE.PlaneGeometry(1, 1);
    const n = Math.max(1, slices);
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: doubleSided ? THREE.DoubleSide : THREE.FrontSide, alphaTest: 0.04, depthWrite: false }));
      m.position.set(0, 0.5, n > 1 ? (i / (n - 1) - 0.5) * depth : 0);
      g.add(m);
    }
    const inner = new THREE.Group(); inner.add(g); g.scale.set(w, h, 1);
    return inner;
  }, [tex, slices, depth, doubleSided, w, h]);
  const { camera } = useThree();
  const motion = billboard ? () => { const wp = new THREE.Vector3(); root.getWorldPosition(wp); root.rotation.y = Math.atan2(camera.position.x - wp.x, camera.position.z - wp.z) - (root.parent ? new THREE.Euler().setFromQuaternion(root.parent.getWorldQuaternion(new THREE.Quaternion()), 'YXZ').y : 0); } : null;
  if (!tex) return null;
  return <HoloContent object3d={root} o={o} frame={frame} onBox={onBox} holoMap={tex} motion={motion} />;
}

function primitiveGeometry(kind) {
  switch (kind) {
    case 'box': return new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    case 'torus': return new THREE.TorusGeometry(0.6, 0.08, 20, 96).rotateX(Math.PI / 2).translate(0, 0.1, 0);
    case 'cylinder': return new THREE.CylinderGeometry(0.5, 0.5, 1, 48).translate(0, 0.5, 0);
    case 'cone': return new THREE.ConeGeometry(0.5, 1, 48).translate(0, 0.5, 0);
    case 'crystal': { const g = new THREE.OctahedronGeometry(0.5, 0); g.scale(0.6, 1.4, 0.6); return g.translate(0, 0.7, 0); }
    case 'plane': return new THREE.PlaneGeometry(1.6, 1.6).translate(0, 0.8, 0);
    default: return new THREE.SphereGeometry(0.5, 48, 32).translate(0, 0.5, 0);
  }
}
function PrimitiveContent({ o, frame, onBox }) {
  const root = useMemo(() => { const g = new THREE.Group(); g.add(new THREE.Mesh(primitiveGeometry(o.primitive.kind), new THREE.MeshStandardMaterial({ color: o.material.color }))); return g; }, [o.primitive.kind]); // eslint-disable-line react-hooks/exhaustive-deps
  return <HoloContent object3d={root} o={o} frame={frame} onBox={onBox} />;
}

/** Hologram projector platform: a solid metal base with animated light rings (not a hologram itself). */
function PlatformContent({ o, frame, onBox }) {
  const parts = useMemo(() => {
    const metal = new THREE.MeshStandardMaterial({ color: '#0b111b', metalness: 0.85, roughness: 0.35 });
    const trim = new THREE.MeshStandardMaterial({ color: '#16202e', metalness: 0.9, roughness: 0.25 });
    const glow = new THREE.MeshBasicMaterial({ color: '#2ee6ff', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    const discMat = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color('#2ee6ff') }, uTime: { value: 0 }, uGlow: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform vec3 uColor; uniform float uTime, uGlow; varying vec2 vUv;
        void main(){ vec2 p = vUv - 0.5; float r = length(p) * 2.0; float a = atan(p.y, p.x);
          float rings = smoothstep(0.04, 0.0, abs(fract(r * 4.0 - uTime * 0.4) - 0.5) - 0.42);
          float ticks = step(0.92, fract(a * 9.549 + uTime * 0.2)) * smoothstep(0.86, 0.9, r) * smoothstep(1.0, 0.95, r);
          float core = smoothstep(1.0, 0.0, r) * 0.25;
          float edge = smoothstep(1.0, 0.0, r);
          gl_FragColor = vec4(uColor * (rings * 0.55 * edge + ticks * 0.9 + core) * uGlow, 1.0); }`,
    });
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.18, 0.14, 72), metal); base.position.y = 0.07; base.receiveShadow = true; base.castShadow = true;
    const lip = new THREE.Mesh(new THREE.CylinderGeometry(0.98, 1.05, 0.04, 72), trim); lip.position.y = 0.16; lip.receiveShadow = true;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.012, 8, 128), glow); ring.rotation.x = Math.PI / 2; ring.position.y = 0.181;
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(1.16, 0.008, 8, 128), glow); ring2.rotation.x = Math.PI / 2; ring2.position.y = 0.075;
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.96, 72), discMat); disc.rotation.x = -Math.PI / 2; disc.position.y = 0.183;
    g.add(base, lip, ring, ring2, disc);
    return { g, glow, discMat, mats: [metal, trim, glow, discMat] };
  }, []);
  useEffect(() => { onBox(new THREE.Box3(new THREE.Vector3(-1.18, 0, -1.18), new THREE.Vector3(1.18, 0.19, 1.18))); return () => parts.mats.forEach((m) => m.dispose()); }, [parts]); // eslint-disable-line react-hooks/exhaustive-deps
  useFrame(() => {
    const F = frame.current, ev = F.ev?.objects.get(o.id);
    if (!ev) return;
    const c = ev.color ?? o.material.color, k = (o.material.glow ?? 1) * ev.glow * (F.ev.root.glow > 1 ? 1 + (F.ev.root.glow - 1) * 0.4 : 1) * ev.opacity;
    parts.glow.color.set(c).multiplyScalar(0.9 * k); parts.discMat.uniforms.uColor.value.set(c);
    parts.discMat.uniforms.uTime.value = F.t / 1000; parts.discMat.uniforms.uGlow.value = k;
  });
  return <primitive object={parts.g} />;
}

function SceneObject({ o, byParent, frame, selection, onPick, editable, onStatus }) {
  const group = useRef();
  const isTop = !o.parent;
  useEffect(() => {
    const F = frame.current;
    F.registry.set(o.id, group.current);
    return () => { F.registry.delete(o.id); F.boxes.delete(o.id); F.boundsDirty = true; };
  }, [o.id, frame]);
  const onBox = (b) => { frame.current.boxes.set(o.id, b); frame.current.boundsDirty = true; };
  useFrame(() => {
    const F = frame.current, ev = F.ev?.objects.get(o.id), g = group.current;
    if (!ev || !g) return;
    if (F.dragging === o.id) return; // the transform gizmo owns it while dragging
    applyObjectFrame(g, o, ev, F.ev.root, isTop);
  }, -5);
  let content = null;
  if (o.type === 'creature') content = <CreatureContent o={o} frame={frame} onBox={onBox} />;
  else if (o.type === 'model') content = <ModelContent o={o} frame={frame} onBox={onBox} onStatus={onStatus} />;
  else if (o.type === 'image') content = <ImageContent o={o} frame={frame} onBox={onBox} />;
  else if (o.type === 'primitive') content = o.primitive.kind === 'platform' ? <PlatformContent o={o} frame={frame} onBox={onBox} /> : <PrimitiveContent o={o} frame={frame} onBox={onBox} />;
  const pick = editable ? {
    onClick: (e) => { if (e.delta > 6) return; e.stopPropagation(); onPick?.(o.locked ? null : o.id); },
  } : {};
  return (
    <group ref={group} name={o.id} visible={o.visible} {...pick}>
      <Suspense fallback={null}>{content}</Suspense>
      {(byParent.get(o.id) ?? []).map((c) => <SceneObject key={c.id} o={c} byParent={byParent} frame={frame} selection={selection} onPick={onPick} editable={editable} onStatus={onStatus} />)}
    </group>
  );
}

// ── selection gizmo ─────────────────────────────────────────────────
function Gizmo({ id, mode, frame, onTransform, orbitRef }) {
  const [obj, setObj] = useState(null);
  useEffect(() => { const F = frame.current; const r = () => setObj(F.registry.get(id) ?? null); r(); const h = setTimeout(r, 50); return () => clearTimeout(h); }, [id, frame]);
  if (!obj) return null;
  const done = () => {
    const F = frame.current; F.dragging = false;
    const r = obj.rotation, ev = F.ev?.root, top = !obj.parent?.name?.startsWith('ob_');
    const pos = [obj.position.x, obj.position.y - (top ? ev?.y ?? 0 : 0), obj.position.z];
    const rot = [r.x / D2R, r.y / D2R - (top ? ev?.ry ?? 0 : 0), r.z / D2R - (top ? ev?.rz ?? 0 : 0)];
    const s = top ? ev?.scale ?? 1 : 1;
    onTransform?.(id, { position: pos.map((v) => +v.toFixed(3)), rotation: rot.map((v) => +v.toFixed(2)), scale: [obj.scale.x / s, obj.scale.y / s, obj.scale.z / s].map((v) => +v.toFixed(3)) });
  };
  return <TransformControls object={obj} mode={mode} size={0.8} onMouseDown={() => { frame.current.dragging = id; if (orbitRef.current) orbitRef.current.enabled = false; }} onMouseUp={() => { if (orbitRef.current) orbitRef.current.enabled = true; done(); }} />;
}

// ── camera ──────────────────────────────────────────────────────────
function CameraRig({ scene, frame, controls, orbitRef, animate, autoRotate }) {
  const { camera } = useThree();
  const cam = scene.camera;
  const base = useRef({ pos: new THREE.Vector3(...cam.position), target: new THREE.Vector3(...cam.target) });
  useEffect(() => {
    base.current.pos.set(...cam.position); base.current.target.set(...cam.target);
    camera.position.set(...cam.position); camera.lookAt(...cam.target);
    if (orbitRef.current) { orbitRef.current.target.set(...cam.target); orbitRef.current.update(); }
  }, [cam.position.join(), cam.target.join(), camera]); // eslint-disable-line react-hooks/exhaustive-deps
  useFrame(() => {
    const F = frame.current, ev = F.ev?.camera;
    if (!ev) return;
    if (camera.fov !== ev.fov) { camera.fov = ev.fov; camera.updateProjectionMatrix(); }
    if (!animate && !F.exporting) return;
    // timeline camera moves: orbit (degrees), dolly distance and height offsets around the saved camera
    const b = base.current, off = b.pos.clone().sub(b.target);
    const auto = autoRotate || cam.autoRotate ? (F.t / 1000) * 12 : 0;
    off.applyAxisAngle(new THREE.Vector3(0, 1, 0), (ev.orbit + auto) * D2R);
    const len = off.length(); off.setLength(Math.max(0.3, len + ev.distance));
    camera.position.copy(b.target).add(off); camera.position.y += ev.height;
    camera.lookAt(b.target);
  }, -8);
  if (!controls) return null;
  return <OrbitControls ref={orbitRef} makeDefault enableDamping dampingFactor={0.12} minDistance={0.8} maxDistance={30} maxPolarAngle={Math.PI * 0.495} target={cam.target} enablePan screenSpacePanning />;
}

/**
 * The scene.
 * props: scene (doc.scene), frame (ref from createFrameRecord), quality (QUALITY profile), mode: 'edit' | 'preview' | 'export',
 *        selection, gizmo ('translate'|'rotate'|'scale'|null), onPick(id|null), onTransform(id, patch), onStatus(id, status), transparent
 */
export function GiftScene({ scene, frame, quality, mode = 'edit', selection = null, gizmo = 'translate', onPick, onTransform, onStatus, transparent = false, autoRotate = false }) {
  const orbitRef = useRef();
  const { scene: three } = useThree();
  const byParent = useMemo(() => { const m = new Map(); for (const o of scene.objects) { const k = o.parent ?? null; if (!m.has(k)) m.set(k, []); m.get(k).push(o); } return m; }, [scene.objects]);
  const giftRef = useRef();
  useEffect(() => { frame.current.giftRoot = giftRef.current; frame.current.quality = quality.particles; }, [frame, quality]);
  const effects = useMemo(() => [...scene.effects, ...presetEffects(scene.timeline), ...auraEffects(scene)].filter((f) => f.enabled), [scene.effects, scene.timeline, scene.objects]);
  const env = scene.environment;
  const storm = env.atmosphere === 'storm';
  const editable = mode === 'edit';
  void three;
  return (
    <FrameCtx.Provider value={frame}>
      <Evaluator scene={scene} frame={frame} />
      <CameraRig scene={scene} frame={frame} controls={mode !== 'export'} orbitRef={orbitRef} animate={mode !== 'edit'} autoRotate={autoRotate} />
      <Environment env={env} frame={frame} quality={quality} transparent={transparent} />
      {scene.lights.map((l) => <SceneLight key={l.id + l.type} light={l} frame={frame} shadows={quality.shadows && env.shadows} storm={storm} />)}
      <group ref={giftRef} name="gift">
        {(byParent.get(null) ?? []).map((o) => <SceneObject key={o.id + o.type} o={o} byParent={byParent} frame={frame} selection={selection} onPick={onPick} editable={editable} onStatus={onStatus} />)}
      </group>
      <group name="effects">
        {effects.map((f) => <Effect3D key={f.id + f.type + f.count + f.seed} fx={f} frame={frame} />)}
      </group>
      {editable && selection && gizmo && scene.objects.some((o) => o.id === selection && !o.locked) && <Gizmo id={selection} mode={gizmo} frame={frame} onTransform={onTransform} orbitRef={orbitRef} />}
      <Renderer env={env} frame={frame} quality={quality} transparent={transparent} />
    </FrameCtx.Provider>
  );
}
