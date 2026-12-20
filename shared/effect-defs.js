// Effect library definitions: what each effect is called, its defaults and its adjustable parameters.
// The editor builds its controls from these, the server validates effect types against them, and the
// browser renderer (client/studio/effects.js) draws them. Adding an effect = one entry here + one renderer.

const color = (label, def) => ({ type: 'color', label, def });
const range = (label, def, min, max, step = 0.05) => ({ type: 'range', label, def, min, max, step });
const int = (label, def, min, max) => ({ type: 'int', label, def, min, max, step: 1 });
const bool = (label, def) => ({ type: 'bool', label, def });
const select = (label, def, options) => ({ type: 'select', label, def, options });

const COMMON = {
  intensity: range('Intensity', 1, 0, 2),
  speed: range('Speed', 1, 0.1, 3),
  size: range('Size', 1, 0.2, 3),
};

export const EFFECT_GROUPS = ['Energy', 'Fire & Smoke', 'Particles', 'Light', 'Reveal'];

export const EFFECT_DEFS = {
  lightning: {
    label: 'Electric Lightning', group: 'Energy', place: 'above', blend: 'lighter',
    desc: 'Branching electric bolts that strike and crackle around the artwork.',
    params: { color: color('Color', '#2ee6ff'), core: color('Core', '#ffffff'), ...COMMON, bolts: int('Bolts', 3, 1, 10), branches: range('Branching', 0.45, 0, 1), thickness: range('Thickness', 3, 0.5, 12, 0.5), mode: select('Style', 'strike', [['strike', 'Strikes from above'], ['arc', 'Arcs around the art'], ['storm', 'Storm (all directions)']]), flash: bool('Screen flash', true) },
  },
  blueFlames: {
    label: 'Blue Flames', group: 'Fire & Smoke', place: 'above', blend: 'lighter',
    desc: 'Cold blue fire licking up from the artwork.',
    params: { color: color('Outer flame', '#1f6bff'), core: color('Core', '#8fe8ff'), ...COMMON, density: int('Density', 60, 10, 200), height: range('Height', 1, 0.2, 3), source: select('Burns from', 'base', [['base', 'Bottom edge'], ['outline', 'Whole outline'], ['ring', 'Ring around']]) },
  },
  greenEnergy: {
    label: 'Green Energy', group: 'Energy', place: 'below', blend: 'lighter',
    desc: 'Pulsing neon-green energy rings with orbiting sparks.',
    params: { color: color('Color', '#39ff88'), color2: color('Accent', '#b6ff3d'), ...COMMON, rings: int('Rings', 3, 1, 8), orbiters: int('Orbiting sparks', 14, 0, 60) },
  },
  smoke: {
    label: 'Smoke', group: 'Fire & Smoke', place: 'below', blend: 'normal',
    desc: 'Soft smoke rising and curling behind the artwork.',
    params: { color: color('Color', '#5b6788'), ...COMMON, density: int('Puffs', 26, 4, 80), rise: range('Rise', 1, 0, 3), spread: range('Spread', 1, 0.2, 3) },
  },
  mist: {
    label: 'Mist', group: 'Fire & Smoke', place: 'above', blend: 'screen',
    desc: 'A drifting band of glowing mist.',
    params: { color: color('Color', '#7fc8ff'), ...COMMON, density: int('Density', 14, 3, 40), height: range('Band height', 0.35, 0.05, 1), position: select('Position', 'bottom', [['bottom', 'Bottom'], ['middle', 'Middle'], ['top', 'Top'], ['full', 'Everywhere']]) },
  },
  sparks: {
    label: 'Sparks', group: 'Particles', place: 'above', blend: 'lighter',
    desc: 'Bright sparks fountaining out and falling with gravity.',
    params: { color: color('Color', '#ffd27a'), color2: color('Hot core', '#ffffff'), ...COMMON, rate: int('Sparks per second', 40, 5, 200), gravity: range('Gravity', 1, -1, 3), spread: range('Spread', 1, 0.1, 3), from: select('From', 'center', [['center', 'Center'], ['base', 'Bottom edge'], ['outline', 'Outline']]) },
  },
  glowOutline: {
    label: 'Glowing Outline', group: 'Light', place: 'below', blend: 'lighter',
    desc: 'A neon glow that follows the exact shape of the artwork.',
    params: { color: color('Color', '#2ee6ff'), ...COMMON, width: range('Glow width', 18, 2, 80, 1), pulse: range('Pulse', 0.5, 0, 1), cycleHue: bool('Cycle colors', false) },
  },
  particleExplosion: {
    label: 'Particle Explosion', group: 'Particles', place: 'above', blend: 'lighter',
    desc: 'A burst of particles with a shockwave ring.',
    params: { color: color('Color', '#2ee6ff'), color2: color('Accent', '#39ff88'), ...COMMON, count: int('Particles', 120, 10, 400), power: range('Power', 1, 0.2, 3), gravity: range('Gravity', 0.4, -1, 3), at: range('Burst at', 0.1, 0, 0.9), shockwave: bool('Shockwave ring', true) },
  },
  magicEnergy: {
    label: 'Magical Energy', group: 'Energy', place: 'above', blend: 'lighter',
    desc: 'Swirling ribbons of arcane light spiralling around the artwork.',
    params: { color: color('Color', '#b45cff'), color2: color('Accent', '#2ee6ff'), ...COMMON, swirls: int('Ribbons', 3, 1, 8), radius: range('Radius', 1, 0.3, 2.5), sparkle: bool('Sparkle trail', true) },
  },
  holographic: {
    label: 'Holographic', group: 'Light', place: 'above', blend: 'screen',
    desc: 'Iridescent shimmer, scan lines and a subtle glitch on the artwork.',
    params: { color: color('Color', '#2ee6ff'), color2: color('Accent', '#ff3df2'), ...COMMON, scanlines: bool('Scan lines', true), glitch: range('Glitch', 0.3, 0, 1), shimmer: range('Shimmer', 0.7, 0, 1) },
  },
  lightRays: {
    label: 'Light Rays', group: 'Light', place: 'below', blend: 'lighter',
    desc: 'Rotating god-rays bursting from behind the artwork.',
    params: { color: color('Color', '#cfe9ff'), ...COMMON, rays: int('Rays', 12, 3, 40), length: range('Length', 1, 0.2, 3), spin: range('Spin', 0.3, -2, 2) },
  },
  floatingParticles: {
    label: 'Floating Particles', group: 'Particles', place: 'above', blend: 'lighter',
    desc: 'Glowing motes drifting gently upward.',
    params: { color: color('Color', '#8fd3ff'), color2: color('Accent', '#39ff88'), ...COMMON, count: int('Particles', 40, 5, 200), area: select('Area', 'around', [['around', 'Around the art'], ['canvas', 'Whole canvas']]), sway: range('Sway', 1, 0, 3) },
  },
  shadowReveal: {
    label: 'Shadow Reveal', group: 'Reveal', place: 'above', blend: 'normal',
    desc: 'Darkness peels away to reveal the artwork, with a glowing edge.',
    params: { color: color('Shadow', '#03040a'), edge: color('Edge glow', '#2ee6ff'), ...COMMON, direction: select('Direction', 'up', [['up', 'Upward'], ['down', 'Downward'], ['left', 'Leftward'], ['right', 'Rightward'], ['radial', 'From the center']]), softness: range('Edge softness', 0.15, 0.01, 0.6) },
  },
  flash: {
    label: 'Flash', group: 'Light', place: 'above', blend: 'lighter',
    desc: 'A quick bright flash of light.',
    params: { color: color('Color', '#ffffff'), ...COMMON, at: range('Flash at', 0.05, 0, 0.95), length: range('Length', 0.25, 0.05, 1) },
  },
};

export const EFFECT_TYPES = Object.keys(EFFECT_DEFS);

/** Default params for an effect type. */
export function effectDefaults(type) {
  const def = EFFECT_DEFS[type];
  if (!def) return {};
  return Object.fromEntries(Object.entries(def.params).map(([k, p]) => [k, p.def]));
}

/** Params merged with defaults and clamped to their declared ranges. */
export function effectParams(type, params = {}) {
  const def = EFFECT_DEFS[type];
  if (!def) return {};
  const out = {};
  for (const [k, p] of Object.entries(def.params)) {
    const v = params[k];
    if (p.type === 'color') out[k] = typeof v === 'string' && /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(v) ? v : p.def;
    else if (p.type === 'bool') out[k] = typeof v === 'boolean' ? v : p.def;
    else if (p.type === 'select') out[k] = p.options.some(([o]) => o === v) ? v : p.def;
    else { const n = Number(v); out[k] = Number.isFinite(n) ? Math.min(p.max, Math.max(p.min, p.type === 'int' ? Math.round(n) : n)) : p.def; }
  }
  return out;
}

/** A new effect instance for a document. */
export function makeEffect(type, over = {}) {
  const def = EFFECT_DEFS[type];
  const b = new Uint32Array(2);
  globalThis.crypto.getRandomValues(b);
  return {
    id: `fx_${b[0].toString(36)}${b[1].toString(36)}`.slice(0, 20), type, name: def?.label ?? type, enabled: true,
    start: 0, end: null, target: 'all', place: def?.place ?? 'above', blend: def?.blend ?? 'normal', opacity: 1,
    seed: (b[1] % 2147483646) + 1, ...over, params: { ...effectDefaults(type), ...(over.params ?? {}) },
  };
}
