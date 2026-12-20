// Declarative schema for the Nexus Gift Animation Engine.
// Every effect is independently configurable; the Gift Laboratory renders its controls from this file,
// and the server validates/sanitises stored configs with normalizeAnimation().

const num = (label, def, min, max, step = 1) => ({ type: 'number', label, default: def, min, max, step });
const color = (label, def) => ({ type: 'color', label, default: def });
const select = (label, def, options) => ({ type: 'select', label, default: def, options });
const bool = (label, def) => ({ type: 'boolean', label, default: def });

export const COMMON_PARAMS = {
  enabled: bool('Enabled', true),
  delay: num('Delay (ms)', 0, 0, 5000, 50),
  intensity: num('Intensity', 1, 0.1, 2, 0.1),
};

export const EFFECTS = {
  fly: {
    label: 'Flying Gift',
    description: 'The gift artwork flies across the screen along a path before landing.',
    params: { path: select('Path', 'arc', ['arc', 'straight', 'spiral', 'bounce']), from: select('From', 'bottom-left', ['bottom-left', 'bottom-right', 'left', 'right', 'top', 'bottom']), size: num('Size', 1, 0.4, 2.5, 0.1), spin: num('Spin (turns)', 0, 0, 4, 0.25), trail: bool('Glow trail', true), trailColor: color('Trail color', '#2ee6ff') },
  },
  particles: {
    label: 'Glowing Particles',
    description: 'Soft glowing particles burst outward and drift.',
    params: { count: num('Count', 60, 5, 300, 5), color: color('Color', '#2ee6ff'), color2: color('Accent color', '#39ff88'), size: num('Size', 3, 1, 10, 0.5), spread: num('Spread', 1, 0.2, 3, 0.1), gravity: num('Gravity', 0.02, -0.2, 0.3, 0.01) },
  },
  lightning: {
    label: 'Blue Lightning',
    description: 'Branching electric bolts strike toward the gift.',
    params: { bolts: num('Bolts', 4, 1, 16, 1), color: color('Color', '#4cc9ff'), thickness: num('Thickness', 2.5, 0.5, 8, 0.5), branches: num('Branching', 0.35, 0, 1, 0.05), flicker: num('Strikes', 3, 1, 10, 1), flash: bool('Screen flash', true) },
  },
  energy: {
    label: 'Neon Energy',
    description: 'Pulsing neon-green energy rings and orbiting sparks.',
    params: { color: color('Color', '#39ff88'), rings: num('Rings', 3, 1, 8, 1), orbiters: num('Orbiting sparks', 12, 0, 60, 1), radius: num('Radius', 1, 0.3, 2.5, 0.1) },
  },
  flames: {
    label: 'Blue Flames',
    description: 'Cold blue flames rise around the gift.',
    params: { color: color('Core color', '#8fe8ff'), color2: color('Outer color', '#1f6bff'), height: num('Height', 1, 0.3, 2.5, 0.1), density: num('Density', 40, 10, 150, 5) },
  },
  boxExplode: {
    label: 'Exploding Gift Box',
    description: 'A wrapped box shakes, bursts open and releases the gift.',
    params: { boxColor: color('Box color', '#1b2a4a'), ribbonColor: color('Ribbon color', '#39ff88'), shards: num('Confetti shards', 36, 0, 150, 2), shake: num('Shake time (ms)', 700, 0, 3000, 50) },
  },
  hearts: {
    label: 'Floating Hearts',
    description: 'Hearts float upward with gentle sway.',
    params: { count: num('Count', 18, 1, 100, 1), color: color('Color', '#ff4d8d'), color2: color('Accent color', '#ff9ccf'), size: num('Size', 1, 0.4, 3, 0.1), rise: num('Rise speed', 1, 0.2, 3, 0.1) },
  },
  flowers: {
    label: 'Magical Flowers',
    description: 'Flowers bloom and petals drift with sparkle.',
    params: { count: num('Blooms', 10, 1, 40, 1), color: color('Petal color', '#ff7ad9'), color2: color('Center color', '#ffe066'), petals: num('Petals', 6, 4, 12, 1), drift: bool('Drifting petals', true) },
  },
  legendary: {
    label: 'Legendary Appearance',
    description: 'A creature/artwork rises from a portal with light beams and an aura.',
    params: { aura: color('Aura color', '#ffb02e'), beams: num('Light beams', 10, 0, 30, 1), portal: bool('Portal ring', true), scale: num('Scale', 1.6, 0.8, 3, 0.1), shockwave: bool('Shockwave', true) },
  },
  reveal: {
    label: 'Premium Full-screen Reveal',
    description: 'Dims the screen and presents the gift as a cinematic collectible card.',
    params: { title: select('Title style', 'rarity', ['rarity', 'name', 'none']), backdrop: color('Backdrop tint', '#03050c'), rays: bool('Rotating rays', true), rayColor: color('Ray color', '#2ee6ff'), hold: num('Hold (ms)', 1800, 300, 8000, 100) },
  },
};

export const EFFECT_TYPES = Object.keys(EFFECTS);

export const ANIMATION_DEFAULTS = {
  duration: 3200,       // base timeline length in ms
  speed: 1,             // playback multiplier (lab slider)
  placement: 'center',  // center | toast — where the gift card lands
  effects: [],
};

export const PRESETS = {
  'Simple Fly': { effects: [{ type: 'fly' }, { type: 'particles', count: 30 }] },
  'Storm Strike': { effects: [{ type: 'lightning', bolts: 6 }, { type: 'fly', path: 'straight', from: 'top' }, { type: 'particles', color: '#4cc9ff', color2: '#ffffff' }] },
  'Neon Surge': { effects: [{ type: 'energy' }, { type: 'particles', color: '#39ff88', color2: '#2ee6ff' }] },
  'Heart Shower': { effects: [{ type: 'fly', path: 'arc' }, { type: 'hearts', count: 24 }] },
  'Blooming Garden': { effects: [{ type: 'flowers' }, { type: 'particles', color: '#ff7ad9', color2: '#ffe066', count: 40 }] },
  'Surprise Box': { effects: [{ type: 'boxExplode' }, { type: 'particles', count: 80 }] },
  'Blue Inferno': { effects: [{ type: 'flames' }, { type: 'lightning', bolts: 3 }, { type: 'particles', color: '#8fe8ff' }] },
  'Legendary Rising': { duration: 5200, effects: [{ type: 'reveal' }, { type: 'legendary' }, { type: 'lightning', bolts: 5 }, { type: 'particles', count: 120, color: '#ffb02e', color2: '#ffffff' }] },
};

const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

export function normalizeEffect(raw = {}) {
  const def = EFFECTS[raw.type];
  if (!def) return null;
  const out = { type: raw.type };
  const params = { ...COMMON_PARAMS, ...def.params };
  for (const [key, p] of Object.entries(params)) {
    let v = raw[key];
    if (v === undefined || v === null || v === '') { out[key] = p.default; continue; }
    if (p.type === 'number') { v = Number(v); out[key] = Number.isFinite(v) ? clamp(v, p.min, p.max) : p.default; }
    else if (p.type === 'color') out[key] = /^#[0-9a-fA-F]{3,8}$/.test(v) ? v : p.default;
    else if (p.type === 'select') out[key] = p.options.includes(v) ? v : p.default;
    else if (p.type === 'boolean') out[key] = v === true || v === 'true' || v === 1;
  }
  return out;
}

export function normalizeAnimation(raw = {}) {
  const cfg = typeof raw === 'string' ? JSON.parse(raw || '{}') : (raw || {});
  const effects = (Array.isArray(cfg.effects) ? cfg.effects : []).slice(0, 12).map(normalizeEffect).filter(Boolean);
  return {
    duration: clamp(Number(cfg.duration) || ANIMATION_DEFAULTS.duration, 800, 15000),
    speed: clamp(Number(cfg.speed) || 1, 0.25, 3),
    placement: ['center', 'toast'].includes(cfg.placement) ? cfg.placement : 'center',
    effects: effects.length ? effects : [normalizeEffect({ type: 'fly' })],
  };
}

export const hasFullscreen = (cfg) => (cfg?.effects ?? []).some((e) => e.enabled !== false && (e.type === 'reveal' || e.type === 'legendary'));
