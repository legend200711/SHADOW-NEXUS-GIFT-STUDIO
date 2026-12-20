// Exporters for 3D gifts. Image/animation formats reuse the studio's own encoders (client/studio/export.js)
// with a frame function that renders the real 3D scene deterministically. GLB/GLTF exports the actual
// 3D geometry with PBR approximations of the hologram materials and the animation baked into keyframes.
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { clone as skeletonClone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { exportPNG, exportGIF, exportWebP, exportMP4, canEncodeMP4, download, safeName } from '@classic/studio/export.js';
import { makeRenderAt, resumeLoop } from '../ui/Viewport.jsx';

export { download, safeName, canEncodeMP4 };

/** A minimal stand-in for the 2D document shape the shared encoders expect. */
function pseudoDoc(scene, { width, height, transparent }) {
  const env = scene.environment;
  const bg = transparent || env.background.type === 'transparent' ? { type: 'transparent' } : { type: 'color', color: env.background.color2 ?? env.background.color, color2: env.background.color2, angle: 90 };
  return { width, height, background: bg, animation: { fps: scene.timeline.fps, duration: scene.timeline.duration } };
}

/**
 * Export an image/animation. format: png | gif | webp | mp4.
 * opts: { width, height, fps, duration, transparent, quality, colors, time, onProgress, signal }
 */
export async function exportFrames(state, frame, scene, format, opts) {
  const renderAt = makeRenderAt(state, frame);
  const doc = pseudoDoc(scene, opts);
  const fn = (t, o) => renderAt(t, { ...o, background: o.background && !opts.transparent });
  try {
    if (format === 'png') return await exportPNG(fn, doc, { width: opts.width, time: opts.time ?? scene.timeline.duration * scene.timeline.poster, transparent: opts.transparent });
    if (format === 'gif') return await exportGIF(fn, doc, { width: opts.width, fps: opts.fps, duration: opts.duration, transparent: opts.transparent, colors: opts.colors ?? 256, loop: scene.timeline.loop, onProgress: opts.onProgress, signal: opts.signal });
    if (format === 'webp') return await exportWebP(fn, doc, { width: opts.width, fps: opts.fps, duration: opts.duration, transparent: opts.transparent, quality: opts.quality ?? 0.85, loop: scene.timeline.loop, onProgress: opts.onProgress, signal: opts.signal });
    if (format === 'mp4') return await exportMP4(fn, doc, { width: opts.width, fps: opts.fps, duration: opts.duration, quality: opts.quality ?? 0.8, onProgress: opts.onProgress, signal: opts.signal });
    throw new Error(`Unknown format ${format}`);
  } finally { resumeLoop(state); }
}

/** Poster-frame thumbnail as a PNG blob. */
export async function thumbnailBlob(state, frame, scene, size = 512) {
  const renderAt = makeRenderAt(state, frame);
  try {
    const c = renderAt(scene.timeline.duration * scene.timeline.poster, { w: size, h: size, background: true });
    return await new Promise((r) => c.toBlob(r, 'image/webp', 0.85) ?? c.toBlob(r, 'image/png'));
  } finally { resumeLoop(state); }
}

/** Plain PBR material approximating the hologram look, for GLB viewers that don't run custom shaders. */
function pbrFor(params, original) {
  if (params.mode === 'original') return original;
  const c = new THREE.Color(params.color);
  return new THREE.MeshStandardMaterial({
    name: `Hologram ${params.preset ?? 'custom'}`, color: c.clone().lerp(new THREE.Color(params.accent), 0.35), emissive: c, emissiveIntensity: params.mode === 'hologram' ? 0.6 + params.glow * 0.4 : params.emission * 0.2,
    roughness: params.roughness, metalness: params.metalness, transparent: params.mode === 'hologram', opacity: params.mode === 'hologram' ? Math.min(1, 0.25 + params.opacity) : 1, side: THREE.DoubleSide,
  });
}

/**
 * GLB/GLTF of the gift: real geometry (creatures, models, image planes, platform) and the full animation
 * (presets + keyframes + creature motion) baked at the timeline frame rate. Particle/shader effects are
 * screen effects and are not part of a glTF file.
 */
export async function exportGLTF(state, frame, scene, { binary = true, fps = Math.min(30, scene.timeline.fps), onProgress } = {}) {
  const F = frame.current;
  const root = F.giftRoot;
  if (!root) throw new Error('The scene is not ready yet.');
  // tracked nodes: every object group and every creature part
  const nodes = [];
  root.traverse((o) => { if ((o.name && /^ob_/.test(o.name)) || o.userData.part) nodes.push(o); });
  const saved = nodes.map((n) => n.name);
  nodes.forEach((n, i) => { n.name = `${saved[i] && /^ob_/.test(saved[i]) ? (scene.objects.find((x) => x.id === saved[i])?.name ?? 'object').replace(/[^\w]+/g, '_') : n.userData.part ?? 'node'}_${i}`; });
  const D = scene.timeline.duration, n = Math.max(2, Math.round((D / 1000) * fps) + 1);
  const times = Array.from({ length: n }, (_, i) => (i / (n - 1)) * D);
  const pos = nodes.map(() => []), quat = nodes.map(() => []), scl = nodes.map(() => []);
  const prev = { t: F.t, playing: F.playing };
  try {
    state.setFrameloop('never');
    F.exporting = true; F.playing = false;
    for (let i = 0; i < times.length; i++) {
      F.t = times[i];
      state.advance(performance.now());
      nodes.forEach((nd, k) => { pos[k].push(nd.position.x, nd.position.y, nd.position.z); quat[k].push(nd.quaternion.x, nd.quaternion.y, nd.quaternion.z, nd.quaternion.w); scl[k].push(nd.scale.x, nd.scale.y, nd.scale.z); });
      if (i % 10 === 0) { onProgress?.(i / times.length * 0.7); await new Promise((r) => setTimeout(r, 0)); }
    }
    // export copy: hologram passes removed, materials replaced by PBR approximations
    const copy = skeletonClone(root);
    const drop = [];
    copy.traverse((o) => {
      if (o.userData.holoPass === 'energy' || o.userData.holoPass === 'wire') { drop.push(o); return; }
      if (o.isPoints || o.isLine || o.isLine2 || o.isLineSegments) drop.push(o);
    });
    drop.forEach((o) => o.parent?.remove(o));
    const byObj = new Map(scene.objects.map((o) => [o.id, o]));
    // material params per mesh: walk up to its object group
    const matOf = (mesh) => { let p = mesh; while (p) { const idx = nodes.findIndex((nd) => nd.name === p.name); if (idx >= 0 && /^ob_/.test(saved[idx])) return byObj.get(saved[idx])?.material; p = p.parent; } return null; };
    copy.traverse((o) => {
      if (!o.isMesh) return;
      const params = matOf(o);
      if (o.material?.isShaderMaterial) { o.material = new THREE.MeshBasicMaterial({ color: params?.color ?? '#2ee6ff', transparent: true, opacity: 0.6, name: 'Projector light' }); return; }
      if (params) o.material = pbrFor(params, o.material);
    });
    const tracks = [];
    const sec = times.map((t) => t / 1000);
    nodes.forEach((nd, k) => {
      const still = (arr, w) => arr.every((v, i) => Math.abs(v - arr[i % w]) < 1e-5);
      if (!still(pos[k], 3)) tracks.push(new THREE.VectorKeyframeTrack(`${nd.name}.position`, sec, pos[k]));
      if (!still(quat[k], 4)) tracks.push(new THREE.QuaternionKeyframeTrack(`${nd.name}.quaternion`, sec, quat[k]));
      if (!still(scl[k], 3)) tracks.push(new THREE.VectorKeyframeTrack(`${nd.name}.scale`, sec, scl[k]));
    });
    const clip = new THREE.AnimationClip('Gift animation', D / 1000, tracks);
    onProgress?.(0.8);
    let meshes = 0; copy.traverse((o) => { if (o.isMesh) meshes++; });
    if (!meshes) throw new Error('The scene is still loading. Wait a moment and export again.');
    const exporter = new GLTFExporter();
    const out = await exporter.parseAsync(copy, { binary, animations: tracks.length ? [clip] : [], onlyVisible: true, maxTextureSize: 2048 });
    onProgress?.(1);
    return binary ? new Blob([out], { type: 'model/gltf-binary' }) : new Blob([JSON.stringify(out)], { type: 'model/gltf+json' });
  } finally {
    nodes.forEach((nd, i) => { nd.name = saved[i]; });
    F.exporting = false; F.t = prev.t; F.playing = prev.playing;
    resumeLoop(state);
  }
}
