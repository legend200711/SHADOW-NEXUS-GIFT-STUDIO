// Simple animation mode: one-tap presets that generate ordinary effects and keyframe tracks.
// Generated items are tagged src:'simple' and regenerated whenever a preset setting changes, so simple
// mode stays immediate and lossless. In advanced mode they become regular, hand-editable items.
import { makeEffect } from './effect-defs.js';

export const SIMPLE_PRESETS = {
  blueLightning: {
    label: 'Blue Lightning', kind: 'overlay', colors: ['#2ee6ff', '#ffffff'], colorLabels: ['Bolts', 'Core'],
    desc: 'Electric-blue bolts strike the gift while its outline crackles with charge.',
    build: (c) => ({
      effects: [
        fx('lightning', c, { params: { color: c.color, core: c.color2, intensity: c.intensity, speed: c.speed, bolts: 3, mode: 'strike', flash: true } }),
        fx('glowOutline', c, { params: { color: c.color, width: 14, pulse: 0.85, intensity: 0.75 * c.intensity, speed: c.speed * 1.6 } }),
      ],
    }),
  },
  blueFlames: {
    label: 'Blue Flames', kind: 'overlay', colors: ['#1f6bff', '#8fe8ff'], colorLabels: ['Flame', 'Core'],
    desc: 'Cold blue fire rises from the gift.',
    build: (c) => ({
      effects: [
        fx('blueFlames', c, { params: { color: c.color, core: c.color2, intensity: c.intensity, speed: c.speed, density: 70, height: 1.1, source: 'base' } }),
        fx('glowOutline', c, { params: { color: c.color, width: 24, pulse: 0.35, intensity: 0.6 * c.intensity, speed: c.speed } }),
      ],
    }),
  },
  neonGlow: {
    label: 'Neon Glow', kind: 'overlay', colors: ['#39ff88', '#2ee6ff'], colorLabels: ['Glow', 'Motes'],
    desc: 'A pulsing neon outline with a few drifting motes.',
    build: (c) => ({
      effects: [
        fx('glowOutline', c, { params: { color: c.color, width: 28, pulse: 0.7, intensity: c.intensity, speed: c.speed } }),
        fx('floatingParticles', c, { params: { color: c.color, color2: c.color2, count: 16, intensity: 0.6 * c.intensity, speed: c.speed, size: 0.8 } }),
      ],
    }),
  },
  magicalParticles: {
    label: 'Magical Particles', kind: 'overlay', colors: ['#b45cff', '#2ee6ff'], colorLabels: ['Magic', 'Accent'],
    desc: 'Arcane ribbons and floating motes swirl around the gift.',
    build: (c) => ({
      effects: [
        fx('floatingParticles', c, { params: { color: c.color, color2: c.color2, count: 46, intensity: c.intensity, speed: c.speed } }),
        fx('magicEnergy', c, { params: { color: c.color, color2: c.color2, swirls: 2, intensity: 0.8 * c.intensity, speed: c.speed } }),
      ],
    }),
  },
  floatingGift: {
    label: 'Floating Gift', kind: 'motion', colors: [], colorLabels: [],
    desc: 'The gift hovers gently, bobbing and swaying in a seamless loop.',
    build: (c, doc) => {
      const D = doc.animation.duration;
      const cycles = Math.max(1, Math.round((D / 2600) * c.speed));
      const period = D / cycles, amp = doc.height * 0.035 * c.intensity, sway = 3 * c.intensity;
      const y = [], rot = [];
      for (let i = 0; i <= cycles * 2; i++) y.push({ t: (i * period) / 2, v: i % 2 ? -amp : 0, ease: 'sine' });
      for (let i = 0; i <= cycles * 4; i++) rot.push({ t: (i * period) / 4, v: [0, sway, 0, -sway][i % 4], ease: 'sine' });
      return { tracks: [track('y', y, c), track('rotation', rot, c)] };
    },
  },
  energyExplosion: {
    label: 'Energy Explosion', kind: 'motion', colors: ['#39ff88', '#2ee6ff'], colorLabels: ['Burst', 'Accent'],
    desc: 'The gift bursts in with a flash, a shockwave and a storm of particles.',
    build: (c, doc) => {
      const D = doc.animation.duration, k = (f) => Math.round(D * f);
      return {
        tracks: [
          track('scale', [{ t: 0, v: 0.25, ease: 'backOut' }, { t: k(0.16), v: 1 + 0.14 * c.intensity, ease: 'easeInOut' }, { t: k(0.3), v: 1, ease: 'easeInOut' }], c),
          track('opacity', [{ t: 0, v: 0, ease: 'easeOut' }, { t: k(0.07), v: 1, ease: 'linear' }], c),
        ],
        effects: [
          fx('flash', c, { end: Math.min(D, 1400), params: { color: '#ffffff', at: 0.08, length: 0.25, intensity: c.intensity } }),
          fx('particleExplosion', c, { params: { color: c.color, color2: c.color2, count: Math.round(150 * Math.max(0.3, c.intensity)), power: 1.1, at: 0.1, intensity: c.intensity, speed: c.speed, shockwave: true } }),
          fx('greenEnergy', c, { start: k(0.12), params: { color: c.color, color2: c.color2, intensity: 0.7 * c.intensity, speed: c.speed, rings: 3, orbiters: 10 } }),
        ],
      };
    },
  },
  legendaryEntrance: {
    label: 'Legendary Entrance', kind: 'motion', colors: ['#ffcf5a', '#2ee6ff'], colorLabels: ['Light', 'Accent'],
    desc: 'A grand arrival: the gift spins up out of a flash, crowned with light rays and sparks.',
    build: (c, doc) => {
      const D = doc.animation.duration, k = (f) => Math.round(D * f);
      return {
        tracks: [
          track('scale', [{ t: 0, v: 0.05, ease: 'backOut' }, { t: k(0.32), v: 1.06, ease: 'easeInOut' }, { t: k(0.44), v: 1, ease: 'easeInOut' }], c),
          track('rotation', [{ t: 0, v: -14 * c.intensity, ease: 'easeOut' }, { t: k(0.34), v: 0, ease: 'linear' }], c),
          track('opacity', [{ t: 0, v: 0, ease: 'easeOut' }, { t: k(0.14), v: 1, ease: 'linear' }], c),
        ],
        effects: [
          fx('lightRays', c, { start: k(0.08), params: { color: c.color, rays: 14, length: 1.1, spin: 0.25, intensity: c.intensity, speed: c.speed } }),
          fx('flash', c, { end: Math.min(D, k(0.6)), params: { color: c.color, at: 0.5, length: 0.3, intensity: 0.9 * c.intensity } }),
          fx('sparks', c, { start: k(0.3), params: { color: c.color, color2: '#ffffff', rate: Math.round(45 * Math.max(0.3, c.intensity)), gravity: 0.8, spread: 1.2, intensity: c.intensity, speed: c.speed } }),
          fx('glowOutline', c, { start: k(0.25), params: { color: c.color2, width: 20, pulse: 0.5, intensity: 0.7 * c.intensity, speed: c.speed } }),
        ],
      };
    },
  },
  shadowReveal: {
    label: 'Shadow Reveal', kind: 'motion', colors: ['#2ee6ff', '#03040a'], colorLabels: ['Edge glow', 'Shadow'],
    desc: 'Darkness peels away from the gift, trailing smoke.',
    build: (c, doc) => {
      const D = doc.animation.duration, k = (f) => Math.round(D * f);
      return {
        tracks: [
          track('scale', [{ t: 0, v: 1.08, ease: 'easeOut' }, { t: k(0.6), v: 1, ease: 'linear' }], c),
          track('opacity', [{ t: 0, v: 0.35, ease: 'easeOut' }, { t: k(0.3), v: 1, ease: 'linear' }], c),
        ],
        effects: [
          fx('shadowReveal', c, { end: Math.min(D, Math.max(400, k(0.6 / Math.max(0.25, c.speed)))), params: { edge: c.color, color: c.color2, direction: 'up', softness: 0.18, intensity: c.intensity } }),
          fx('smoke', c, { params: { color: '#4a5577', density: 24, rise: 1, intensity: 0.8 * c.intensity, speed: c.speed } }),
        ],
      };
    },
  },
};

export const SIMPLE_PRESET_IDS = Object.keys(SIMPLE_PRESETS);
export const OVERLAY_PRESETS = SIMPLE_PRESET_IDS.filter((id) => SIMPLE_PRESETS[id].kind === 'overlay');
export const MOTION_PRESETS = SIMPLE_PRESET_IDS.filter((id) => SIMPLE_PRESETS[id].kind === 'motion');

// Deterministic ids/seeds so regenerating a preset never changes its look.
function strHash(s) { let h = 2166136261; for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return (h >>> 0) % 2147483646 + 1; }
function fx(type, c, over = {}) {
  c.n = (c.n ?? 0) + 1;
  const e = makeEffect(type, { ...over, params: over.params });
  return { ...e, id: `fx_${c.id}${c.n}`, seed: strHash(`${c.id}:${c.n}`), src: 'simple' };
}
const track = (prop, keys, c) => ({ id: `tr_${c.id}${prop}`, target: 'root', prop, keys, src: 'simple' });

/** Preset settings with defaults filled in. */
export function presetConfig(p) {
  const def = SIMPLE_PRESETS[p.id];
  return { id: p.id, color: p.color || def.colors[0] || '#2ee6ff', color2: p.color2 || def.colors[1] || '#ffffff', speed: p.speed ?? 1, intensity: p.intensity ?? 1 };
}

/** Toggle a preset on/off following the compatibility rule: overlays combine; one motion preset at a time. */
export function togglePreset(presets, id) {
  const on = presets.some((p) => p.id === id);
  if (on) return presets.filter((p) => p.id !== id);
  const def = SIMPLE_PRESETS[id];
  if (!def) return presets;
  const rest = def.kind === 'motion' ? presets.filter((p) => SIMPLE_PRESETS[p.id]?.kind !== 'motion') : presets;
  return [...rest, { id, color: def.colors[0] ?? null, color2: def.colors[1] ?? null, speed: 1, intensity: 1 }];
}

/**
 * Regenerate every preset-owned track/effect from doc.animation.simple.presets. Mutates and returns doc.
 * Hand-made items are kept; a hand-made root track wins over a preset track for the same property.
 */
export function applySimplePresets(doc) {
  const anim = doc.animation;
  const keepTracks = anim.tracks.filter((t) => t.src !== 'simple');
  const keepFx = anim.effects.filter((e) => e.src !== 'simple');
  const tracks = [], effects = [];
  let motion = false;
  for (const p of anim.simple.presets) {
    const def = SIMPLE_PRESETS[p.id];
    if (!def) continue;
    if (def.kind === 'motion') { if (motion) continue; motion = true; }
    const out = def.build(presetConfig(p), doc);
    tracks.push(...(out.tracks ?? []));
    effects.push(...(out.effects ?? []));
  }
  const taken = new Set(keepTracks.map((t) => `${t.target}:${t.prop}`));
  anim.tracks = [...keepTracks, ...tracks.filter((t) => !taken.has(`${t.target}:${t.prop}`))];
  anim.effects = [...effects.filter((e) => e.place === 'below'), ...keepFx, ...effects.filter((e) => e.place !== 'below')];
  return doc;
}

/** Turn preset-owned items into ordinary hand-editable ones (used when the user starts editing them in advanced mode). */
export function detachSimple(doc) {
  for (const t of doc.animation.tracks) delete t.src;
  for (const e of doc.animation.effects) delete e.src;
  doc.animation.simple.presets = [];
  return doc;
}
