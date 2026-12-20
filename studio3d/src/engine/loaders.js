// Asset loading with caches: GLB/GLTF models (with their animation clips) and image textures,
// both addressed by studio asset id (/assets/:id/file). Also graphics-capability detection.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as skeletonClone } from 'three/examples/jsm/utils/SkeletonUtils.js';

export const assetUrl = (id) => `/assets/${id}/file`;
const gltfLoader = new GLTFLoader();
const models = new Map();   // id → Promise<{ scene, animations }>
const textures = new Map(); // id → Promise<Texture>

/** Load a model once; every use gets its own skeleton-safe clone. onProgress(0..1). */
export function loadModel(id, onProgress) {
  if (!models.has(id)) {
    models.set(id, new Promise((resolve, reject) => {
      gltfLoader.load(assetUrl(id), (g) => resolve({ scene: g.scene, animations: g.animations ?? [] }), (e) => e.total && onProgress?.(e.loaded / e.total), (err) => { models.delete(id); reject(new Error(`Could not load the 3D model (${err?.message ?? 'unknown error'}).`)); });
    }));
  }
  return models.get(id).then((m) => ({ scene: skeletonClone(m.scene), animations: m.animations }));
}
/** Parse a model file the user picked (before upload) to validate it and list its contents. */
export function inspectModelFile(file) {
  const bad = (err) => new Error(`This file is not a valid GLB/GLTF model (${err?.message?.slice(0, 80) ?? 'parse error'}). Export it again as glTF 2.0 binary (.glb).`);
  return file.arrayBuffer().then((buf) => new Promise((resolve, reject) => {
    const head = new TextDecoder().decode(new Uint8Array(buf, 0, Math.min(4, buf.byteLength)));
    if (head !== 'glTF' && head.trimStart()[0] !== '{') return reject(new Error('This file is not a GLB/GLTF model: its contents do not match the format. Export it again as glTF 2.0 binary (.glb).'));
    try { gltfLoader.parse(buf, '', (g) => {
      let meshes = 0, tris = 0, skinned = false;
      g.scene.traverse((o) => { if (o.isMesh) { meshes++; skinned ||= o.isSkinnedMesh; const gg = o.geometry; tris += (gg.index ? gg.index.count : gg.attributes.position.count) / 3; } });
      resolve({ meshes, triangles: Math.round(tris), skinned, clips: (g.animations ?? []).map((a) => a.name || 'Animation') });
    }, (err) => reject(bad(err))); } catch (err) { reject(bad(err)); }
  }));
}
export function loadTexture(id) {
  if (!textures.has(id)) {
    textures.set(id, new Promise((resolve, reject) => {
      new THREE.TextureLoader().load(assetUrl(id), (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; resolve(t); }, undefined, () => { textures.delete(id); reject(new Error('Could not load the image.')); });
    }));
  }
  return textures.get(id);
}
export function textureFromUrl(url) {
  const key = `url:${url}`;
  if (!textures.has(key)) textures.set(key, new Promise((resolve, reject) => new THREE.TextureLoader().load(url, (t) => { t.colorSpace = THREE.SRGBColorSpace; resolve(t); }, undefined, () => { textures.delete(key); reject(new Error('Could not load the image.')); })));
  return textures.get(key);
}
/** Free GPU memory for cached assets (called when leaving a project). */
export function releaseCaches() {
  for (const p of textures.values()) p.then((t) => t.dispose()).catch(() => {});
  textures.clear();
  models.clear();
}

/**
 * Detect what this tablet's GPU can do and pick a rendering profile.
 * Returns { webgl2, maxTexture, floatTextures, renderer, tier: 'low'|'medium'|'high', profile }.
 */
export function detectCapabilities() {
  const c = document.createElement('canvas');
  const gl = c.getContext('webgl2') || c.getContext('webgl');
  if (!gl) return { webgl: false, webgl2: false, tier: 'none', profile: QUALITY.low };
  const webgl2 = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;
  const dbg = gl.getExtension('WEBGL_debug_renderer_info');
  const renderer = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
  const maxTexture = gl.getParameter(gl.MAX_TEXTURE_SIZE);
  const floatTextures = webgl2 ? !!gl.getExtension('EXT_color_buffer_float') : !!gl.getExtension('OES_texture_float');
  const r = String(renderer).toLowerCase();
  const mem = navigator.deviceMemory ?? 4, cores = navigator.hardwareConcurrency ?? 4;
  let tier = 'medium';
  if (!webgl2 || maxTexture < 4096 || mem <= 2 || /mali-[gt]?[4-7]\d\b|adreno \(tm\) [3-5]\d\d|powervr|swiftshader|llvmpipe/.test(r)) tier = 'low';
  else if (mem >= 6 && cores >= 8 && /adreno \(tm\) (6[4-9]\d|7\d\d|8\d\d)|mali-g(7[1-9]|[89]\d|7\d\d)|xclipse|immortalis|apple|nvidia|radeon|geforce/.test(r)) tier = 'high';
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return { webgl: true, webgl2, maxTexture, floatTextures, renderer, tier, profile: QUALITY[tier] };
}
export const QUALITY = {
  low: { id: 'low', label: 'Battery saver', dpr: 1, particles: 0.45, bloom: false, shadows: false, reflections: false, msaa: false },
  medium: { id: 'medium', label: 'Balanced', dpr: 1.5, particles: 0.75, bloom: true, shadows: true, reflections: false, msaa: true },
  high: { id: 'high', label: 'High quality', dpr: 2, particles: 1, bloom: true, shadows: true, reflections: true, msaa: true },
};
