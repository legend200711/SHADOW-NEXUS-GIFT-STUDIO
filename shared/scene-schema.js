// The editable 3D gift document ("scene"). A 3D project's doc is { kind: '3d', scene, ...2D fields }:
// the 2D fields stay valid (empty layers) so every existing server path keeps working, and
// scene holds the 3D content: objects, materials, lights, environment, effects, camera and timeline.
// normalizeScene() repairs anything (unknown fields dropped, numbers clamped, ids made unique).
import { MATERIAL_PARAMS, MATERIAL_PRESETS, ENVIRONMENT_PRESETS, EFFECT3D_DEFS, ANIM3D_PRESETS, CREATURES, PRIMITIVES, OBJECT_TYPES, LIGHT_TYPES, ATMOSPHERES, MATERIAL_MODES } from './hologram-presets.js';

export const SCENE_VERSION = 1;
export const SCENE_LIMITS = { objects: 64, lights: 12, effects: 32, tracks: 240, keys: 600, presets: 8, maxDuration: 60000, images: 24 };
export const EASES = ['linear', 'easeIn', 'easeOut', 'easeInOut', 'sine', 'backIn', 'backOut', 'elastic', 'bounce', 'step'];

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
const num = (v, d, min = -Infinity, max = Infinity) => { const n = Number(v); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : d; };
const bool = (v, d) => (typeof v === 'boolean' ? v : d);
const text = (v, d, max = 80) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f]/g, '').slice(0, max) : d);
const pick = (v, list, d) => (list.includes(v) ? v : d);
const HEX = /^#[0-9a-f]{6}([0-9a-f]{2})?$/i;
const color = (v, d) => (typeof v === 'string' && HEX.test(v) ? v.toLowerCase() : d);
const vec3 = (v, d, min = -1000, max = 1000) => (Array.isArray(v) && v.length === 3 ? v.map((x, i) => num(x, d[i], min, max)) : [...d]);
const ASSET = /^(ast_[0-9a-f]{16}|local_[a-z0-9_]{4,40})$/;
let seq = 0;
export const uid3 = (p) => `${p}_${Date.now().toString(36).slice(-5)}${(seq++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const ID = /^[a-z]{2,6}_[a-z0-9_]{2,40}$/i;

// ── materials ──────────────────────────────────────────────────────
export function defaultMaterial(preset = 'electricBlue') {
  return { mode: 'hologram', preset, ...structuredCloneSafe(MATERIAL_PRESETS[preset]?.params ?? MATERIAL_PRESETS.electricBlue.params) };
}
function structuredCloneSafe(o) { return JSON.parse(JSON.stringify(o)); }
export function normMaterial(m) {
  m = isObj(m) ? m : {};
  const base = MATERIAL_PRESETS[m.preset]?.params ?? MATERIAL_PRESETS.electricBlue.params;
  const out = { mode: pick(m.mode, MATERIAL_MODES.map((x) => x[0]), 'hologram'), preset: typeof m.preset === 'string' && m.preset.length <= 60 ? m.preset : null };
  for (const [k, d] of Object.entries(MATERIAL_PARAMS)) out[k] = d.type === 'color' ? color(m[k], base[k]) : num(m[k], base[k], d.min, d.max);
  return out;
}

// ── objects ────────────────────────────────────────────────────────
const PRIM = PRIMITIVES.map((p) => p[0]);
export function defaultObject(type, o = {}) {
  const base = { id: uid3('ob'), name: 'Object', type, visible: true, locked: false, parent: null, position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1], opacity: 1, castShadow: true, material: defaultMaterial() };
  if (type === 'creature') Object.assign(base, { name: 'Creature', creature: { kind: 'wolf', motion: 1, speed: 1 } });
  if (type === 'model') Object.assign(base, { name: 'Model', model: { assetId: null, clip: null, clipSpeed: 1, normalize: true }, material: { ...defaultMaterial(), mode: 'original' } });
  if (type === 'image') Object.assign(base, { name: 'Image hologram', image: { src: null, assetId: null, projectId: null, width: 1.6, height: 1.6, depth: 0, slices: 1, doubleSided: true, billboard: false } });
  if (type === 'primitive') Object.assign(base, { name: 'Shape', primitive: { kind: 'sphere' } });
  if (type === 'group') Object.assign(base, { name: 'Group', material: defaultMaterial() });
  return normObject({ ...base, ...o, creature: { ...base.creature, ...o.creature }, model: { ...base.model, ...o.model }, image: { ...base.image, ...o.image }, primitive: { ...base.primitive, ...o.primitive }, material: o.material ?? base.material });
}
function normObject(o, ids = new Set()) {
  const type = pick(o.type, OBJECT_TYPES, 'primitive');
  let id = typeof o.id === 'string' && ID.test(o.id) && !ids.has(o.id) ? o.id : uid3('ob');
  ids.add(id);
  const out = {
    id, name: text(o.name, 'Object', 60) || 'Object', type, visible: bool(o.visible, true), locked: bool(o.locked, false),
    parent: typeof o.parent === 'string' && ID.test(o.parent) ? o.parent : null,
    position: vec3(o.position, [0, 0, 0], -100, 100), rotation: vec3(o.rotation, [0, 0, 0], -3600, 3600), scale: vec3(o.scale, [1, 1, 1], 0.001, 100),
    opacity: num(o.opacity, 1, 0, 1), castShadow: bool(o.castShadow, true), material: normMaterial(o.material),
  };
  if (type === 'creature') { const c = isObj(o.creature) ? o.creature : {}; out.creature = { kind: pick(c.kind, Object.keys(CREATURES), 'wolf'), motion: num(c.motion, 1, 0, 3), speed: num(c.speed, 1, 0, 4) }; }
  if (type === 'model') { const m = isObj(o.model) ? o.model : {}; out.model = { assetId: typeof m.assetId === 'string' && ASSET.test(m.assetId) ? m.assetId : null, clip: text(m.clip, null, 80), clipSpeed: num(m.clipSpeed, 1, 0, 4), normalize: bool(m.normalize, true) }; }
  if (type === 'image') {
    const m = isObj(o.image) ? o.image : {};
    out.image = { src: typeof m.src === 'string' && /^\/img\/[a-z0-9/_-]+\.(webp|png|jpg|svg)$/i.test(m.src) ? m.src : null, assetId: typeof m.assetId === 'string' && ASSET.test(m.assetId) ? m.assetId : null, projectId: typeof m.projectId === 'string' && /^prj_[0-9a-f]{16}$/.test(m.projectId) ? m.projectId : null,
      width: num(m.width, 1.6, 0.05, 20), height: num(m.height, 1.6, 0.05, 20), depth: num(m.depth, 0, 0, 1), slices: Math.round(num(m.slices, 1, 1, 12)), doubleSided: bool(m.doubleSided, true), billboard: bool(m.billboard, false) };
  }
  if (type === 'primitive') { const m = isObj(o.primitive) ? o.primitive : {}; out.primitive = { kind: pick(m.kind, PRIM, 'sphere') }; }
  return out;
}

// ── lights ─────────────────────────────────────────────────────────
const LT = LIGHT_TYPES.map((x) => x[0]);
export function defaultLight(type = 'point', o = {}) { return normLight({ id: uid3('lt'), name: `${LIGHT_TYPES.find((x) => x[0] === type)?.[1] ?? 'Light'} light`, type, ...o }); }
function normLight(l, ids = new Set()) {
  let id = typeof l.id === 'string' && ID.test(l.id) && !ids.has(l.id) ? l.id : uid3('lt');
  ids.add(id);
  const type = pick(l.type, LT, 'point');
  return { id, name: text(l.name, 'Light', 60) || 'Light', type, enabled: bool(l.enabled, true), color: color(l.color, '#ffffff'),
    intensity: num(l.intensity, 1, 0, 200), position: vec3(l.position, [0, 4, 4], -100, 100), castShadow: bool(l.castShadow, false), angle: num(l.angle, 35, 2, 89), distance: num(l.distance, 0, 0, 200) };
}

// ── effects ────────────────────────────────────────────────────────
export function defaultEffect(type, o = {}) {
  const d = EFFECT3D_DEFS[type] ?? EFFECT3D_DEFS.floatingParticles;
  return normEffect({ id: uid3('fx'), type, name: d.label, color: d.color, color2: d.color2, count: d.count, ...o });
}
function normEffect(f, ids = new Set()) {
  const type = pick(f.type, Object.keys(EFFECT3D_DEFS), null);
  if (!type) return null;
  const d = EFFECT3D_DEFS[type];
  let id = typeof f.id === 'string' && ID.test(f.id) && !ids.has(f.id) ? f.id : uid3('fx');
  ids.add(id);
  return { id, type, name: text(f.name, d.label, 60) || d.label, enabled: bool(f.enabled, true), target: typeof f.target === 'string' && ID.test(f.target) ? f.target : null,
    color: color(f.color, d.color), color2: color(f.color2, d.color2), intensity: num(f.intensity, 1, 0, 3), speed: num(f.speed, 1, 0, 4), size: num(f.size, 1, 0.1, 6),
    count: Math.round(num(f.count, d.count, 1, 2000)), offset: vec3(f.offset, [0, 0, 0], -50, 50), start: num(f.start, 0, 0, SCENE_LIMITS.maxDuration), end: f.end == null ? null : num(f.end, null, 0, SCENE_LIMITS.maxDuration), seed: Math.round(num(f.seed, 1 + Math.floor(Math.random() * 1e6), 0, 1e9)) };
}

// ── environment ────────────────────────────────────────────────────
export function environmentFromPreset(id) {
  const p = ENVIRONMENT_PRESETS[id] ?? ENVIRONMENT_PRESETS.darkLaboratory;
  return { preset: ENVIRONMENT_PRESETS[id] ? id : 'darkLaboratory', background: { ...p.background }, fog: { ...p.fog }, floor: { ...p.floor }, atmosphere: p.atmosphere, bloom: p.bloom, exposure: p.exposure, shadows: true };
}
export const lightsFromPreset = (id) => (ENVIRONMENT_PRESETS[id] ?? ENVIRONMENT_PRESETS.darkLaboratory).lights.map((l) => defaultLight(l.type, l));
function normEnv(e) {
  e = isObj(e) ? e : {};
  const p = environmentFromPreset(e.preset);
  const bg = isObj(e.background) ? e.background : {}, fog = isObj(e.fog) ? e.fog : {}, fl = isObj(e.floor) ? e.floor : {};
  return {
    preset: typeof e.preset === 'string' && e.preset.length <= 60 ? e.preset : p.preset,
    background: { type: pick(bg.type, ['gradient', 'color', 'transparent'], p.background.type), color: color(bg.color, p.background.color), color2: color(bg.color2, p.background.color2) },
    fog: { enabled: bool(fog.enabled, p.fog.enabled), color: color(fog.color, p.fog.color), density: num(fog.density, p.fog.density, 0, 0.3) },
    floor: { enabled: bool(fl.enabled, p.floor.enabled), color: color(fl.color, p.floor.color), reflect: num(fl.reflect, p.floor.reflect, 0, 1), grid: bool(fl.grid, p.floor.grid) },
    atmosphere: pick(e.atmosphere, ATMOSPHERES.map((a) => a[0]), p.atmosphere), bloom: num(e.bloom, p.bloom, 0, 3), exposure: num(e.exposure, p.exposure, 0.2, 3), shadows: bool(e.shadows, true),
  };
}

// ── camera & timeline ──────────────────────────────────────────────
function normCamera(c) { c = isObj(c) ? c : {}; return { position: vec3(c.position, [0, 1.6, 5.2], -200, 200), target: vec3(c.target, [0, 1, 0], -200, 200), fov: num(c.fov, 40, 10, 100), autoRotate: bool(c.autoRotate, false) }; }

function normKeys(keys, type) {
  if (!Array.isArray(keys)) return [];
  const out = [];
  for (const k of keys.slice(0, SCENE_LIMITS.keys)) {
    if (!isObj(k)) continue;
    const v = type === 'color' ? color(k.v, null) : num(k.v, null, -1e5, 1e5);
    if (v == null) continue;
    out.push({ t: Math.round(num(k.t, 0, 0, SCENE_LIMITS.maxDuration)), v, ease: pick(k.ease, EASES, 'easeInOut') });
  }
  out.sort((a, b) => a.t - b.t);
  return out.filter((k, i) => i === 0 || k.t !== out[i - 1].t);
}
const TARGET = /^(camera|scene|(ob|lt|fx)_[a-z0-9_]{2,40}(:[a-zA-Z]{2,20})?)$/;
const PROP = /^[a-zA-Z]{2,20}(\.[a-zA-Z]{1,20})?$/;
function normTimeline(a) {
  a = isObj(a) ? a : {};
  const presets = (Array.isArray(a.presets) ? a.presets : []).filter((p) => isObj(p) && ANIM3D_PRESETS[p.id]).slice(0, SCENE_LIMITS.presets)
    .map((p) => ({ id: p.id, speed: num(p.speed, 1, 0.1, 4), intensity: num(p.intensity, 1, 0, 3), color: color(p.color, null) }))
    .filter((p, i, arr) => arr.findIndex((x) => x.id === p.id) === i);
  const ids = new Set();
  const tracks = (Array.isArray(a.tracks) ? a.tracks : []).slice(0, SCENE_LIMITS.tracks).filter((t) => isObj(t) && TARGET.test(t.target ?? '') && PROP.test(t.prop ?? '')).map((t) => {
    const type = /color$/i.test(t.prop) ? 'color' : 'number';
    let id = typeof t.id === 'string' && ID.test(t.id) && !ids.has(t.id) ? t.id : uid3('tr');
    ids.add(id);
    return { id, target: t.target, prop: t.prop, keys: normKeys(t.keys, type) };
  }).filter((t) => t.keys.length);
  return { mode: pick(a.mode, ['simple', 'advanced'], 'simple'), duration: Math.round(num(a.duration, 4000, 500, SCENE_LIMITS.maxDuration)), fps: pick(Number(a.fps), [24, 30, 60], 30), loop: bool(a.loop, true), speed: num(a.speed, 1, 0.1, 4), poster: num(a.poster, 0.6, 0, 1), presets, tracks };
}

/** Repair any scene object. */
export function normalizeScene(input) {
  const s = isObj(input) ? input : {};
  const oids = new Set(), lids = new Set(), fids = new Set();
  const objects = (Array.isArray(s.objects) ? s.objects : []).filter(isObj).slice(0, SCENE_LIMITS.objects).map((o) => normObject(o, oids));
  for (const o of objects) if (o.parent && (!oids.has(o.parent) || o.parent === o.id)) o.parent = null;
  // break parent cycles
  const byId = new Map(objects.map((o) => [o.id, o]));
  for (const o of objects) { const seen = new Set([o.id]); let p = o.parent; while (p) { if (seen.has(p)) { o.parent = null; break; } seen.add(p); p = byId.get(p)?.parent ?? null; } }
  const lights = (Array.isArray(s.lights) ? s.lights : lightsFromPreset('darkLaboratory')).filter(isObj).slice(0, SCENE_LIMITS.lights).map((l) => normLight(l, lids));
  const effects = (Array.isArray(s.effects) ? s.effects : []).filter(isObj).slice(0, SCENE_LIMITS.effects).map((f) => normEffect(f, fids)).filter(Boolean);
  for (const f of effects) if (f.target && !oids.has(f.target)) f.target = null;
  return { version: SCENE_VERSION, objects, lights, effects, environment: normEnv(s.environment), camera: normCamera(s.camera), timeline: normTimeline(s.timeline) };
}

/** A new, empty 3D scene with the Dark Laboratory environment and a hologram platform. */
export function newScene({ environment = 'darkLaboratory' } = {}) {
  return normalizeScene({
    objects: [defaultObject('primitive', { name: 'Hologram platform', primitive: { kind: 'platform' }, castShadow: false })],
    lights: lightsFromPreset(environment), effects: [], environment: environmentFromPreset(environment),
  });
}

/** Asset ids referenced by a scene (models, image holograms). */
export function sceneAssetIds(scene) {
  const out = new Set();
  for (const o of scene?.objects ?? []) { const a = o.model?.assetId ?? o.image?.assetId; if (a) out.add(a); }
  return [...out];
}
export function remapSceneAssets(scene, map) {
  for (const o of scene?.objects ?? []) { if (o.model?.assetId && map[o.model.assetId]) o.model.assetId = map[o.model.assetId]; if (o.image?.assetId && map[o.image.assetId]) o.image.assetId = map[o.image.assetId]; }
  return scene;
}
