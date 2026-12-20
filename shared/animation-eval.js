// Deterministic animation evaluation: frame = f(document, time). No hidden state, so scrubbing,
// previews, the testing lab and exports always show exactly the same frame for the same time.
import { LAYER_PROPS, ROOT_PROPS } from './project-schema.js';

const c1 = 1.70158, c3 = c1 + 1, c4 = (2 * Math.PI) / 3;
function bounceOut(t) {
  const n1 = 7.5625, d1 = 2.75;
  if (t < 1 / d1) return n1 * t * t;
  if (t < 2 / d1) return n1 * (t -= 1.5 / d1) * t + 0.75;
  if (t < 2.5 / d1) return n1 * (t -= 2.25 / d1) * t + 0.9375;
  return n1 * (t -= 2.625 / d1) * t + 0.984375;
}
export const EASINGS = {
  linear: (t) => t,
  easeIn: (t) => t * t * t,
  easeOut: (t) => 1 - (1 - t) ** 3,
  easeInOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
  sine: (t) => -(Math.cos(Math.PI * t) - 1) / 2,
  backIn: (t) => c3 * t * t * t - c1 * t * t,
  backOut: (t) => 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2,
  elastic: (t) => (t === 0 ? 0 : t === 1 ? 1 : 2 ** (-10 * t) * Math.sin((t * 10 - 0.75) * c4) + 1),
  bounce: bounceOut,
  step: (t) => (t < 1 ? 0 : 1),
};

// ── colors ──────────────────────────────────────────────────────────
export function parseColor(hex) {
  let h = String(hex || '#000').slice(1);
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h.slice(0, 6), 16) || 0;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1];
}
const hex2 = (v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0');
export const toHex = ([r, g, b]) => `#${hex2(r)}${hex2(g)}${hex2(b)}`;
export function lerpColor(a, b, t) {
  const A = parseColor(a), B = parseColor(b);
  return toHex([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t]);
}
export const rgba = (hex, alpha = 1) => { const [r, g, b, a] = parseColor(hex); return `rgba(${r},${g},${b},${Math.max(0, Math.min(1, alpha * a))})`; };

// ── tracks ──────────────────────────────────────────────────────────
/** Value of a track at time t (ms). Before the first key / after the last key the value holds. */
export function sampleTrack(track, t, type = 'number') {
  const keys = track.keys;
  if (!keys?.length) return undefined;
  if (t <= keys[0].t) return keys[0].v;
  const last = keys[keys.length - 1];
  if (t >= last.t) return last.v;
  let lo = 0, hi = keys.length - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (keys[mid].t <= t) lo = mid; else hi = mid; }
  const a = keys[lo], b = keys[hi];
  const u = (t - a.t) / Math.max(1e-6, b.t - a.t);
  const e = (EASINGS[a.ease] ?? EASINGS.linear)(u);
  return type === 'color' ? lerpColor(a.v, b.v, Math.max(0, Math.min(1, e))) : a.v + (b.v - a.v) * e;
}

/** Map elapsed playback time to document time, honouring loop and speed. */
export function docTime(anim, elapsedMs, { loop = anim.loop } = {}) {
  const t = elapsedMs * (anim.speed || 1);
  if (!loop) return Math.min(t, anim.duration);
  return ((t % anim.duration) + anim.duration) % anim.duration;
}

/**
 * Evaluate the animation at time t.
 * Returns { root: {x,y,scale,rotation,opacity}, layers: { [layerId]: {prop: value} } }.
 */
export function evaluate(doc, t) {
  const root = { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 };
  const layers = {};
  for (const tr of doc.animation.tracks) {
    const meta = tr.target === 'root' ? ROOT_PROPS[tr.prop] : LAYER_PROPS[tr.prop];
    if (!meta) continue;
    const v = sampleTrack(tr, t, meta.type);
    if (v === undefined) continue;
    if (tr.target === 'root') root[tr.prop] = v;
    else (layers[tr.target] ??= {})[tr.prop] = v;
  }
  return { root, layers };
}

/** A layer with its animated values applied (base layer untouched). */
export function animatedLayer(layer, ov) {
  if (!ov) return layer;
  const out = { ...layer };
  if (ov.x !== undefined) out.x = ov.x;
  if (ov.y !== undefined) out.y = ov.y;
  if (ov.rotation !== undefined) out.rotation = ov.rotation;
  if (ov.opacity !== undefined) out.opacity = Math.max(0, Math.min(1, ov.opacity));
  if (ov.scale !== undefined) { out.scaleX = layer.scaleX * ov.scale; out.scaleY = layer.scaleY * ov.scale; }
  if (ov.tint !== undefined || ov.tintColor !== undefined) {
    out.tint = { color: ov.tintColor ?? layer.tint.color, amount: Math.max(0, Math.min(1, ov.tint ?? layer.tint.amount)) };
  }
  return out;
}

/** Effects running at time t, each with its local time and 0–1 progress. */
export function activeEffects(doc, t) {
  const out = [];
  for (const fx of doc.animation.effects) {
    if (!fx.enabled) continue;
    const end = fx.end ?? doc.animation.duration;
    if (t < fx.start || t > end) continue;
    const dur = Math.max(1, end - fx.start);
    out.push({ fx, local: t - fx.start, dur, p: (t - fx.start) / dur });
  }
  return out;
}

/** The time of every keyframe (for "next/previous keyframe" navigation and the timeline). */
export function keyTimes(doc, target = null) {
  const set = new Set();
  for (const tr of doc.animation.tracks) if (!target || tr.target === target) for (const k of tr.keys) set.add(Math.round(k.t));
  return [...set].sort((a, b) => a - b);
}

/** Insert or replace a key at time t on the (target, prop) track, creating the track if needed. Mutates doc. */
export function setKey(doc, target, prop, t, v, { ease = 'easeInOut', makeId } = {}) {
  const tracks = doc.animation.tracks;
  let tr = tracks.find((x) => x.target === target && x.prop === prop);
  if (!tr) { tr = { id: makeId ? makeId() : `tr_${Math.random().toString(36).slice(2, 10)}`, target, prop, keys: [] }; tracks.push(tr); }
  delete tr.src; // a hand-edited track is no longer owned by a simple-mode preset
  t = Math.max(0, Math.min(doc.animation.duration, Math.round(t)));
  const i = tr.keys.findIndex((k) => Math.abs(k.t - t) <= 0.5);
  if (i >= 0) tr.keys[i] = { ...tr.keys[i], v };
  else { tr.keys.push({ t, v, ease }); tr.keys.sort((a, b) => a.t - b.t); }
  return tr;
}

/** Seeded PRNG (mulberry32) — effects use it so every frame is reproducible. */
export function rng(seed) {
  let a = (seed >>> 0) || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** Stateless hash → [0,1) for (seed, i, j). Well mixed, so different j give independent values. */
const mix = (h) => { h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16; return h >>> 0; };
export function hash01(seed, i, j = 0) {
  return mix((mix((mix(seed | 0) + Math.imul(i | 0, 0x9e3779b1)) | 0) + Math.imul(j | 0, 0x7feb352d)) | 0) / 4294967296;
}
