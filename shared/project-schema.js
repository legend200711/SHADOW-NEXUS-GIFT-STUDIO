// Editable gift project document — the single source of truth for a gift's artwork and animation.
import { normalizeScene, sceneAssetIds, remapSceneAssets } from './scene-schema.js';
// Plain JSON. Shared by the editor, the renderer, exports and the server (which validates with normalizeDoc).
//
// Pixels are never stored in the document: image/raster layers reference immutable assets by id, so
// original uploads are never modified and every saved version stays reproducible.

export const DOC_VERSION = 1;
export const LIMITS = {
  minSize: 16, maxSize: 4096, maxLayers: 250, maxDepth: 6, maxTracks: 400, maxKeys: 600,
  maxEffects: 48, minDuration: 300, maxDuration: 30000, maxText: 2000, maxPath: 30000, maxGuides: 60,
};

export const BLEND_MODES = ['normal', 'multiply', 'screen', 'overlay', 'darken', 'lighten', 'color-dodge', 'color-burn',
  'hard-light', 'soft-light', 'difference', 'exclusion', 'hue', 'saturation', 'color', 'luminosity', 'lighter'];
export const BLEND_LABELS = { normal: 'Normal', lighter: 'Add (glow)', 'color-dodge': 'Color dodge', 'color-burn': 'Color burn', 'hard-light': 'Hard light', 'soft-light': 'Soft light' };
export const compositeOp = (blend) => (blend === 'normal' || !BLEND_MODES.includes(blend) ? 'source-over' : blend);

export const LAYER_TYPES = ['image', 'raster', 'shape', 'text', 'group'];
export const LAYER_TYPE_LABELS = { image: 'Image', raster: 'Paint', shape: 'Shape', text: 'Text', group: 'Group' };
export const SHAPE_KINDS = ['rect', 'ellipse', 'polygon', 'star', 'line', 'path'];
export const FILL_TYPES = ['solid', 'linear', 'radial', 'none'];
export const FONT_FAMILIES = ['Orbitron', 'Inter', 'Georgia', 'Impact', 'Courier New', 'Trebuchet MS'];
export const FONT_STACKS = {
  Orbitron: "'Orbitron', 'Inter', sans-serif", Inter: "'Inter', system-ui, sans-serif", Georgia: 'Georgia, serif',
  Impact: "Impact, 'Arial Black', sans-serif", 'Courier New': "'Courier New', monospace", 'Trebuchet MS': "'Trebuchet MS', sans-serif",
};
export const TEXT_ALIGNS = ['left', 'center', 'right'];

// Animatable properties. Layer x/y/rotation/opacity are absolute values; scale multiplies the layer's own scale.
export const LAYER_PROPS = {
  x: { label: 'Position X', type: 'number', unit: 'px' },
  y: { label: 'Position Y', type: 'number', unit: 'px' },
  scale: { label: 'Scale', type: 'number', min: 0, max: 20, unit: '×', def: 1 },
  rotation: { label: 'Rotation', type: 'number', unit: '°' },
  opacity: { label: 'Opacity', type: 'number', min: 0, max: 1, def: 1 },
  tint: { label: 'Color amount', type: 'number', min: 0, max: 1, def: 0 },
  tintColor: { label: 'Color', type: 'color', def: '#2ee6ff' },
};
// The whole gift ("root"): offsets/multipliers around the canvas center. Motion presets animate these.
export const ROOT_PROPS = {
  x: { label: 'Move X', type: 'number', unit: 'px', def: 0 },
  y: { label: 'Move Y', type: 'number', unit: 'px', def: 0 },
  scale: { label: 'Scale', type: 'number', min: 0, max: 20, unit: '×', def: 1 },
  rotation: { label: 'Rotation', type: 'number', unit: '°', def: 0 },
  opacity: { label: 'Opacity', type: 'number', min: 0, max: 1, def: 1 },
};
export const EASINGS_LIST = ['linear', 'easeIn', 'easeOut', 'easeInOut', 'sine', 'backIn', 'backOut', 'elastic', 'bounce', 'step'];
export const EASING_LABELS = { linear: 'Linear', easeIn: 'Ease in', easeOut: 'Ease out', easeInOut: 'Ease in-out', sine: 'Smooth (sine)', backIn: 'Anticipate', backOut: 'Overshoot', elastic: 'Elastic', bounce: 'Bounce', step: 'Hold' };

// ── small validators ─────────────────────────────────────────────────
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const num = (v, def, min = -1e6, max = 1e6) => { const n = Number(v); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def; };
const int = (v, def, min, max) => Math.round(num(v, def, min, max));
const bool = (v, def) => (typeof v === 'boolean' ? v : def);
const text = (v, def, max = 120) => (typeof v === 'string' ? v.slice(0, max) : def);
const pick = (v, list, def) => (list.includes(v) ? v : def);
export const isColor = (v) => typeof v === 'string' && /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(v);
export const color = (v, def) => (isColor(v) ? v.toLowerCase() : def);
const ID_RE = /^[a-z]{2,8}_[A-Za-z0-9]{4,32}$/;
export const ASSET_RE = /^ast_[0-9a-f]{16}$/;
export const LOCAL_ASSET_RE = /^local_[a-z0-9]{6,32}$/;
const assetRef = (v) => (typeof v === 'string' && (ASSET_RE.test(v) || LOCAL_ASSET_RE.test(v)) ? v : null);
const PATH_RE = /^[MmLlHhVvCcSsQqTtAaZz0-9\s,.\-+eE]*$/;

export function uid(prefix = 'ly') {
  const b = new Uint8Array(6);
  globalThis.crypto.getRandomValues(b);
  return `${prefix}_${Array.from(b, (x) => x.toString(36).padStart(2, '0')).join('')}`;
}
export const seed32 = () => { const b = new Uint32Array(1); globalThis.crypto.getRandomValues(b); return b[0] % 2147483647; };

// ── defaults ─────────────────────────────────────────────────────────
export const defaultFill = (c = '#2ee6ff', c2 = '#39ff88') => ({ type: 'solid', color: c, color2: c2, angle: 90 });
export const defaultStyle = () => ({
  shadow: { enabled: false, color: '#000000', opacity: 0.6, blur: 18, x: 0, y: 10 },
  stroke: { enabled: false, color: '#ffffff', width: 4, opacity: 1 },
  glow: { enabled: false, color: '#2ee6ff', size: 24, strength: 1, opacity: 0.9 },
});
export const defaultFilters = () => ({ brightness: 100, contrast: 100, saturate: 100, hue: 0, blur: 0, grayscale: 0, sepia: 0, invert: 0 });
export const FILTER_DEFS = {
  brightness: { label: 'Brightness', min: 0, max: 300, unit: '%' }, contrast: { label: 'Contrast', min: 0, max: 300, unit: '%' },
  saturate: { label: 'Saturation', min: 0, max: 300, unit: '%' }, hue: { label: 'Hue shift', min: -180, max: 180, unit: '°' },
  blur: { label: 'Blur', min: 0, max: 60, unit: 'px' }, grayscale: { label: 'Grayscale', min: 0, max: 100, unit: '%' },
  sepia: { label: 'Sepia', min: 0, max: 100, unit: '%' }, invert: { label: 'Invert', min: 0, max: 100, unit: '%' },
};

export function defaultLayer(type, over = {}) {
  const base = {
    id: uid('ly'), type, name: LAYER_TYPE_LABELS[type] ?? 'Layer', visible: true, locked: false, opacity: 1, blend: 'normal',
    x: 512, y: 512, width: 300, height: 300, rotation: 0, scaleX: 1, scaleY: 1,
    style: defaultStyle(), filters: defaultFilters(), tint: { color: '#2ee6ff', amount: 0 },
  };
  if (type === 'image') Object.assign(base, { assetId: null, originalAssetId: null, crop: null, frameMode: 'animate' });
  if (type === 'raster') Object.assign(base, { assetId: null, originalAssetId: null });
  if (type === 'shape') base.shape = { kind: 'rect', radius: 0, sides: 6, inner: 0.5, preset: null, d: null, vb: null, fill: defaultFill(), line: { width: 0, color: '#ffffff' } };
  if (type === 'text') {
    base.name = 'Text';
    base.text = { value: 'Text', family: 'Orbitron', size: 96, weight: 700, italic: false, align: 'center', letterSpacing: 0, lineHeight: 1.15, uppercase: false, fill: defaultFill('#ffffff', '#2ee6ff'), line: { width: 0, color: '#000000' } };
  }
  if (type === 'group') Object.assign(base, { children: [], collapsed: false });
  return deepMerge(base, over);
}

export function newDoc({ width = 1024, height = 1024, background } = {}) {
  return normalizeDoc({ width, height, background: background ?? { type: 'transparent' }, layers: [] });
}

function deepMerge(a, b) {
  if (!isObj(b)) return a;
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) out[k] = isObj(v) && isObj(a[k]) ? deepMerge(a[k], v) : v;
  return out;
}

// ── normalization (idempotent; never throws on bad input, it repairs) ──
function normFill(f, def) {
  f = isObj(f) ? f : {};
  return { type: pick(f.type, FILL_TYPES, def.type), color: color(f.color, def.color), color2: color(f.color2, def.color2), angle: num(f.angle, def.angle, -360, 360) };
}
function normStyle(s) {
  s = isObj(s) ? s : {};
  const d = defaultStyle();
  const sh = isObj(s.shadow) ? s.shadow : {}, st = isObj(s.stroke) ? s.stroke : {}, gl = isObj(s.glow) ? s.glow : {};
  return {
    shadow: { enabled: bool(sh.enabled, false), color: color(sh.color, d.shadow.color), opacity: num(sh.opacity, d.shadow.opacity, 0, 1), blur: num(sh.blur, d.shadow.blur, 0, 200), x: num(sh.x, 0, -500, 500), y: num(sh.y, d.shadow.y, -500, 500) },
    stroke: { enabled: bool(st.enabled, false), color: color(st.color, d.stroke.color), width: num(st.width, d.stroke.width, 0, 64), opacity: num(st.opacity, 1, 0, 1) },
    glow: { enabled: bool(gl.enabled, false), color: color(gl.color, d.glow.color), size: num(gl.size, d.glow.size, 0, 200), strength: num(gl.strength, 1, 0, 4), opacity: num(gl.opacity, d.glow.opacity, 0, 1) },
  };
}
function normFilters(f) {
  f = isObj(f) ? f : {};
  const out = defaultFilters();
  for (const [k, d] of Object.entries(FILTER_DEFS)) out[k] = num(f[k], out[k], d.min, d.max);
  return out;
}
function normShape(s) {
  s = isObj(s) ? s : {};
  const kind = pick(s.kind, SHAPE_KINDS, 'rect');
  const d = typeof s.d === 'string' && s.d.length <= LIMITS.maxPath && PATH_RE.test(s.d) ? s.d : null;
  const vb = Array.isArray(s.vb) && s.vb.length === 2 ? [num(s.vb[0], 100, 1, 1e5), num(s.vb[1], 100, 1, 1e5)] : null;
  const line = isObj(s.line) ? s.line : {};
  return {
    kind, radius: num(s.radius, 0, 0, 5000), sides: int(s.sides, 6, 3, 24), inner: num(s.inner, 0.5, 0.05, 0.95),
    preset: typeof s.preset === 'string' && /^[A-Za-z0-9]{1,30}$/.test(s.preset) ? s.preset : null,
    d, vb: d ? vb ?? [100, 100] : null, rule: s.rule === 'evenodd' ? 'evenodd' : 'nonzero',
    fill: normFill(s.fill, defaultFill()), line: { width: num(line.width, 0, 0, 200), color: color(line.color, '#ffffff') },
  };
}
function normText(t) {
  t = isObj(t) ? t : {};
  const line = isObj(t.line) ? t.line : {};
  return {
    value: text(t.value, 'Text', LIMITS.maxText), family: pick(t.family, FONT_FAMILIES, 'Orbitron'), size: num(t.size, 96, 4, 2000),
    weight: int(t.weight, 700, 100, 900), italic: bool(t.italic, false), align: pick(t.align, TEXT_ALIGNS, 'center'),
    letterSpacing: num(t.letterSpacing, 0, -50, 400), lineHeight: num(t.lineHeight, 1.15, 0.5, 4), uppercase: bool(t.uppercase, false),
    fill: normFill(t.fill, defaultFill('#ffffff', '#2ee6ff')), line: { width: num(line.width, 0, 0, 100), color: color(line.color, '#000000') },
  };
}
function normCrop(c) {
  if (!isObj(c)) return null;
  const x = num(c.x, 0, 0, 1), y = num(c.y, 0, 0, 1);
  const w = num(c.w, 1, 0.001, 1 - x), h = num(c.h, 1, 0.001, 1 - y);
  if (x === 0 && y === 0 && w === 1 && h === 1) return null;
  return { x, y, w, h };
}

function normLayers(list, depth, state) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const raw of list) {
    if (state.count >= LIMITS.maxLayers) break;
    const l = normLayer(raw, depth, state);
    if (l) out.push(l);
  }
  return out;
}

function normLayer(l, depth, state) {
  if (!isObj(l) || !LAYER_TYPES.includes(l.type)) return null;
  state.count++;
  let id = typeof l.id === 'string' && ID_RE.test(l.id) ? l.id : uid('ly');
  while (state.ids.has(id)) id = uid('ly');
  state.ids.add(id);
  const sx = num(l.scaleX, 1, -100, 100), sy = num(l.scaleY, 1, -100, 100);
  const tint = isObj(l.tint) ? l.tint : {};
  const out = {
    id, type: l.type, name: text(l.name, LAYER_TYPE_LABELS[l.type], 80) || LAYER_TYPE_LABELS[l.type],
    visible: bool(l.visible, true), locked: bool(l.locked, false), opacity: num(l.opacity, 1, 0, 1), blend: pick(l.blend, BLEND_MODES, 'normal'),
    x: num(l.x, 0, -1e5, 1e5), y: num(l.y, 0, -1e5, 1e5), width: num(l.width, 100, 1, 32768), height: num(l.height, 100, 1, 32768),
    rotation: num(l.rotation, 0, -36000, 36000), scaleX: Math.abs(sx) < 0.001 ? 0.001 : sx, scaleY: Math.abs(sy) < 0.001 ? 0.001 : sy,
    style: normStyle(l.style), filters: normFilters(l.filters), tint: { color: color(tint.color, '#2ee6ff'), amount: num(tint.amount, 0, 0, 1) },
  };
  if (l.type === 'image') {
    out.assetId = assetRef(l.assetId);
    out.originalAssetId = assetRef(l.originalAssetId) ?? out.assetId;
    out.crop = normCrop(l.crop);
    out.frameMode = pick(l.frameMode, ['animate', 'first'], 'animate');
  } else if (l.type === 'raster') {
    out.assetId = assetRef(l.assetId);
    out.originalAssetId = assetRef(l.originalAssetId);
  } else if (l.type === 'shape') out.shape = normShape(l.shape);
  else if (l.type === 'text') out.text = normText(l.text);
  else if (l.type === 'group') {
    out.children = depth < LIMITS.maxDepth ? normLayers(l.children, depth + 1, state) : [];
    out.collapsed = bool(l.collapsed, false);
  }
  return out;
}

function normKeys(keys, type) {
  if (!Array.isArray(keys)) return [];
  const out = [];
  for (const k of keys.slice(0, LIMITS.maxKeys)) {
    if (!isObj(k)) continue;
    const v = type === 'color' ? (isColor(k.v) ? k.v.toLowerCase() : null) : Number.isFinite(Number(k.v)) ? Number(k.v) : null;
    if (v === null) continue;
    out.push({ t: num(k.t, 0, 0, LIMITS.maxDuration), v, ease: pick(k.ease, EASINGS_LIST, 'easeInOut') });
  }
  out.sort((a, b) => a.t - b.t);
  return out.filter((k, i) => i === 0 || Math.abs(k.t - out[i - 1].t) > 0.5); // one key per instant
}

function normEffect(e, effectTypes, layerIds) {
  if (!isObj(e) || typeof e.type !== 'string' || (effectTypes && !effectTypes.includes(e.type))) return null;
  const params = {};
  if (isObj(e.params)) {
    for (const [k, v] of Object.entries(e.params).slice(0, 40)) {
      if (!/^[A-Za-z0-9]{1,24}$/.test(k)) continue;
      if (typeof v === 'number' && Number.isFinite(v)) params[k] = Math.max(-1e5, Math.min(1e5, v));
      else if (typeof v === 'boolean') params[k] = v;
      else if (typeof v === 'string' && v.length <= 40) params[k] = v;
    }
  }
  const start = num(e.start, 0, 0, LIMITS.maxDuration);
  const end = e.end === null || e.end === undefined ? null : num(e.end, null, start + 1, LIMITS.maxDuration);
  return {
    id: typeof e.id === 'string' && ID_RE.test(e.id) ? e.id : uid('fx'), type: e.type, name: text(e.name, e.type, 60),
    enabled: bool(e.enabled, true), start, end, target: e.target === 'all' || !layerIds.has(e.target) ? 'all' : e.target,
    place: e.place === 'below' ? 'below' : 'above', blend: pick(e.blend, BLEND_MODES, 'normal'), opacity: num(e.opacity, 1, 0, 1),
    seed: int(e.seed, 1, 0, 2147483646), params, ...(e.src === 'simple' ? { src: 'simple' } : {}),
  };
}

export function normalizeAnimation(a, layerIds = new Set(), { effectTypes = null } = {}) {
  a = isObj(a) ? a : {};
  const duration = int(a.duration, 3000, LIMITS.minDuration, LIMITS.maxDuration);
  const simple = isObj(a.simple) ? a.simple : {};
  const presets = Array.isArray(simple.presets) ? simple.presets.filter(isObj).slice(0, 12).map((p) => ({
    id: text(p.id, '', 40), color: color(p.color, null), color2: color(p.color2, null),
    speed: num(p.speed, 1, 0.1, 4), intensity: num(p.intensity, 1, 0, 2),
  })).filter((p) => /^[A-Za-z]{2,40}$/.test(p.id)) : [];
  const seen = new Set();
  const tracks = [];
  for (const t of Array.isArray(a.tracks) ? a.tracks.slice(0, LIMITS.maxTracks) : []) {
    if (!isObj(t)) continue;
    const target = t.target === 'root' ? 'root' : layerIds.has(t.target) ? t.target : null;
    const props = target === 'root' ? ROOT_PROPS : LAYER_PROPS;
    if (!target || !props[t.prop]) continue;
    const key = `${target}:${t.prop}`;
    if (seen.has(key)) continue; // one track per property
    seen.add(key);
    const keys = normKeys(t.keys, props[t.prop].type);
    if (!keys.length) continue;
    tracks.push({ id: typeof t.id === 'string' && ID_RE.test(t.id) ? t.id : uid('tr'), target, prop: t.prop, keys, ...(t.src === 'simple' ? { src: 'simple' } : {}) });
  }
  const effects = (Array.isArray(a.effects) ? a.effects : []).slice(0, LIMITS.maxEffects).map((e) => normEffect(e, effectTypes, layerIds)).filter(Boolean);
  const ids = new Set();
  for (const e of effects) { while (ids.has(e.id)) e.id = uid('fx'); ids.add(e.id); }
  return {
    mode: a.mode === 'advanced' ? 'advanced' : 'simple', duration, fps: int(a.fps, 30, 5, 60), loop: bool(a.loop, true),
    speed: num(a.speed, 1, 0.1, 4), poster: num(a.poster, 0.6, 0, 1), simple: { presets }, tracks, effects,
  };
}

function normBackground(b) {
  b = isObj(b) ? b : {};
  return { type: pick(b.type, ['transparent', 'color', 'gradient'], 'transparent'), color: color(b.color, '#0a1020'), color2: color(b.color2, '#1b2a5c'), angle: num(b.angle, 90, -360, 360) };
}
function normView(v) {
  v = isObj(v) ? v : {};
  const g = isObj(v.grid) ? v.grid : {};
  return {
    grid: { show: bool(g.show, false), size: int(g.size, 64, 4, 1024) },
    guides: (Array.isArray(v.guides) ? v.guides : []).slice(0, LIMITS.maxGuides).filter(isObj)
      .map((x) => ({ id: typeof x.id === 'string' && ID_RE.test(x.id) ? x.id : uid('gd'), axis: x.axis === 'h' ? 'h' : 'v', pos: num(x.pos, 0, -1e5, 1e5) })),
    snap: bool(v.snap, true), rulers: bool(v.rulers, true), safeArea: bool(v.safeArea, false),
  };
}
function normMeta(m) {
  m = isObj(m) ? m : {};
  return { notes: text(m.notes, '', 2000), source: pick(m.source, ['blank', 'artwork', 'founders', 'hologram', 'legacy', 'import', 'duplicate'], 'blank'), founderSku: text(m.founderSku, null, 60),
    // the preloaded template this design came from (kept through edits and copies, so it can always be restored)
    templateSku: text(m.templateSku, null, 60) };
}

/** Repair/validate any input into a well-formed document. Idempotent. */
export function normalizeDoc(input, opts = {}) {
  let d = input;
  if (typeof d === 'string') { try { d = JSON.parse(d); } catch { d = {}; } }
  d = isObj(d) ? d : {};
  const state = { count: 0, ids: new Set() };
  const layers = normLayers(d.layers, 0, state);
  const out = {
    version: DOC_VERSION,
    width: int(d.width, 1024, LIMITS.minSize, LIMITS.maxSize), height: int(d.height, 1024, LIMITS.minSize, LIMITS.maxSize),
    background: normBackground(d.background), layers,
    animation: normalizeAnimation(d.animation, state.ids, opts), view: normView(d.view), meta: normMeta(d.meta),
  };
  if (d.kind === '3d') {
    // 3D gift: the scene holds the content; the 2D animation mirrors its timing for generic code paths.
    out.kind = '3d';
    out.scene = normalizeScene(d.scene);
    const tl = out.scene.timeline;
    Object.assign(out.animation, { duration: tl.duration, fps: tl.fps, loop: tl.loop, poster: tl.poster });
  }
  return out;
}

// ── traversal helpers ───────────────────────────────────────────────
/** Visit every layer (depth-first, bottom→top). fn(layer, parent, index, depth). Return false to skip children. */
export function walkLayers(layers, fn, parent = null, depth = 0) {
  layers.forEach((l, i) => {
    const r = fn(l, parent, i, depth);
    if (r !== false && l.type === 'group') walkLayers(l.children, fn, l, depth + 1);
  });
}
export function findLayer(doc, id) {
  let hit = null;
  walkLayers(doc.layers, (l, parent, index) => { if (l.id === id) hit = { layer: l, parent, index, list: parent ? parent.children : doc.layers }; });
  return hit;
}
export function allLayers(doc) { const out = []; walkLayers(doc.layers, (l) => { out.push(l); }); return out; }
export function layerIdSet(doc) { return new Set(allLayers(doc).map((l) => l.id)); }

/** Every asset id referenced by the document (originals included). */
export function collectAssetIds(doc, { includeLocal = true } = {}) {
  const ids = new Set(sceneAssetIds(doc.scene).filter((a) => includeLocal || !LOCAL_ASSET_RE.test(a)));
  walkLayers(doc.layers, (l) => {
    for (const k of ['assetId', 'originalAssetId']) if (l[k] && (includeLocal || !LOCAL_ASSET_RE.test(l[k]))) ids.add(l[k]);
  });
  return [...ids];
}
/** Replace asset ids throughout the document (e.g. local → uploaded). Mutates and returns doc. */
export function remapAssets(doc, map) {
  walkLayers(doc.layers, (l) => { for (const k of ['assetId', 'originalAssetId']) if (l[k] && map[l[k]]) l[k] = map[l[k]]; });
  if (doc.scene) remapSceneAssets(doc.scene, map);
  return doc;
}
export const cloneDoc = (doc) => JSON.parse(JSON.stringify(doc));

/** Give a layer subtree fresh ids (for duplicate/paste); returns { layer, idMap }. */
export function reidLayer(layer, idMap = {}) {
  const copy = JSON.parse(JSON.stringify(layer));
  walkLayers([copy], (l) => { const n = uid('ly'); idMap[l.id] = n; l.id = n; });
  return { layer: copy, idMap };
}
