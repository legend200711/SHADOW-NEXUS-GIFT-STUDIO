// The original Founders Collection: six gifts whose identity (name, SKU, price, category) is preserved.
// Their artwork and animation are ordinary editable projects, so they can be upgraded in the editor.
// Rarities are studio defaults (the specification fixes only names and prices).
import { defaultLayer, normalizeDoc } from './project-schema.js';
import { SHAPE_LIBRARY } from './shape-library.js';
import { applySimplePresets } from './animation-presets.js';
import { makeEffect } from './effect-defs.js';

export const FOUNDERS_CATEGORY_ID = 'founders';

const fill = (color, color2 = color, type = color === color2 ? 'solid' : 'linear', angle = 90) => ({ type, color, color2, angle });
const glow = (color, size = 30, strength = 1, opacity = 0.9) => ({ enabled: true, color, size, strength, opacity });
const border = (color, width = 4, opacity = 1) => ({ enabled: true, color, width, opacity });

function libShape(name, preset, x, y, w, h, shapeFill, over = {}) {
  const s = SHAPE_LIBRARY[preset];
  return defaultLayer('shape', { name, x, y, width: w, height: h, shape: { kind: 'path', preset, d: s.d, vb: s.vb, rule: s.rule ?? 'nonzero', fill: shapeFill }, ...over });
}
const ellipse = (name, x, y, w, h, shapeFill, over = {}) => defaultLayer('shape', { name, x, y, width: w, height: h, shape: { kind: 'ellipse', fill: shapeFill }, ...over });
const textLayer = (name, value, x, y, size, textFill, over = {}) =>
  defaultLayer('text', { name, x, y, width: value.length * size * 0.8, height: size * 1.2, text: { value, family: 'Orbitron', size, weight: 900, align: 'center', letterSpacing: 4, lineHeight: 1.1, fill: textFill, line: { width: 0, color: '#000000' } }, ...over });

function doc(layers, presets, extraEffects = [], { duration = 3200 } = {}) {
  const d = normalizeDoc({ width: 1024, height: 1024, background: { type: 'transparent' }, layers, animation: { mode: 'simple', duration, loop: true, simple: { presets } }, meta: { source: 'founders' } });
  d.animation.effects.push(...extraEffects);
  return applySimplePresets(d);
}
const preset = (id, color = null, color2 = null, over = {}) => ({ id, color, color2, speed: 1, intensity: 1, ...over });

export const FOUNDERS = [
  {
    sku: 'black-cat', name: 'Black Cat', price: 10, rarity: 'common',
    description: 'A midnight-black cat with glowing eyes, curled beneath an electric moon.',
    art: { icon: 'cat', primary: '#1b2238', secondary: '#2ee6ff', glow: '#2ee6ff', frame: 'circle', background: '#03050c' },
    build: () => doc([
      ellipse('Aura', 512, 540, 820, 820, { type: 'radial', color: '#2ee6ff55', color2: '#2ee6ff00', angle: 0 }),
      libShape('Moon', 'moon', 660, 300, 360, 360, fill('#f2fbff', '#8fd3ff'), { opacity: 0.92, style: { glow: glow('#8fd3ff', 46, 1, 0.8) } }),
      libShape('Black Cat', 'cat', 500, 600, 540, 648, fill('#090b14'), { style: { stroke: border('#2ee6ff', 6, 0.95), glow: glow('#2ee6ff', 30) } }),
      ellipse('Left eye', 484, 438, 26, 40, fill('#39ff88'), { style: { glow: glow('#39ff88', 16, 1.4) } }),
      ellipse('Right eye', 559, 438, 26, 40, fill('#39ff88'), { style: { glow: glow('#39ff88', 16, 1.4) } }),
    ], [preset('neonGlow', '#2ee6ff', '#39ff88'), preset('floatingGift')]),
  },
  {
    sku: 'shadow-lightning', name: 'Shadow Lightning', price: 25, rarity: 'uncommon',
    description: 'A bolt of electric-blue lightning torn out of the shadows.',
    art: { icon: 'bolt', primary: '#ffffff', secondary: '#2ee6ff', glow: '#2ee6ff', frame: 'diamond', background: '#03050c' },
    build: () => doc([
      ellipse('Storm orb', 512, 512, 720, 720, { type: 'radial', color: '#1b2a5c', color2: '#03040a00', angle: 0 }, { style: { stroke: border('#2ee6ff', 3, 0.5) } }),
      libShape('Lightning bolt', 'bolt', 512, 512, 440, 560, fill('#ffffff', '#2ee6ff'), { style: { glow: glow('#2ee6ff', 44, 1.3), stroke: border('#0b3d91', 4, 0.9) } }),
    ], [preset('blueLightning'), preset('energyExplosion', '#2ee6ff', '#ffffff')]),
  },
  {
    sku: 'blue-flame', name: 'Blue Flame', price: 50, rarity: 'uncommon',
    description: 'A living flame that burns ice-cold and electric blue.',
    art: { icon: 'flame', primary: '#8fe8ff', secondary: '#1f6bff', glow: '#2ea8ff', frame: 'circle', background: '#020410' },
    build: () => doc([
      libShape('Flame', 'flame', 512, 520, 520, 624, fill('#8fe8ff', '#1f6bff'), { style: { glow: glow('#1f6bff', 52, 1.2) } }),
      libShape('Inner flame', 'flame', 516, 640, 250, 300, fill('#ffffff', '#8fe8ff'), { opacity: 0.85 }),
    ], [preset('blueFlames'), preset('floatingGift')]),
  },
  {
    sku: 'wolf', name: 'Wolf', price: 100, rarity: 'rare',
    description: 'A shadow wolf howling at a cold blue moon as the mist rolls in.',
    art: { icon: 'wolf', primary: '#cfe9ff', secondary: '#2ea8ff', glow: '#2ea8ff', frame: 'hex', background: '#03050c' },
    build: () => doc([
      ellipse('Moon', 540, 420, 620, 620, { type: 'radial', color: '#eaf7ff', color2: '#2ea8ff', angle: 0 }, { style: { glow: glow('#2ea8ff', 70, 1, 0.8) } }),
      libShape('Wolf', 'wolf', 470, 600, 600, 660, fill('#05060c'), { style: { stroke: border('#2ee6ff', 5, 0.9), glow: glow('#2ee6ff', 26) } }),
    ], [preset('shadowReveal'), preset('magicalParticles', '#8fd3ff', '#2ee6ff')],
    [{ ...makeEffect('mist', { params: { color: '#7fc8ff', density: 14, height: 0.3, position: 'bottom', intensity: 0.9 } }), id: 'fx_wolfmist', seed: 4242 }]),
  },
  {
    sku: 'grim-reaper', name: 'Grim Reaper', price: 200, rarity: 'epic',
    description: 'The hooded reaper, scythe raised, wreathed in blue flame.',
    art: { icon: 'mask', primary: '#10131f', secondary: '#39ff88', glow: '#39ff88', frame: 'shield', background: '#020306' },
    build: () => doc([
      ellipse('Aura', 512, 560, 860, 860, { type: 'radial', color: '#39ff8840', color2: '#39ff8800', angle: 0 }),
      libShape('Grim Reaper', 'reaper', 512, 540, 600, 720, fill('#161a2a', '#03040a'), { style: { stroke: border('#39ff88', 4, 0.85), glow: glow('#39ff88', 28) } }),
      ellipse('Left eye', 470, 396, 26, 18, fill('#39ff88'), { style: { glow: glow('#39ff88', 14, 1.6) } }),
      ellipse('Right eye', 530, 396, 26, 18, fill('#39ff88'), { style: { glow: glow('#39ff88', 14, 1.6) } }),
    ], [preset('shadowReveal', '#39ff88'), preset('blueFlames')], [], { duration: 3600 }),
  },
  {
    sku: 'stay-legendary', name: 'STAY LEGENDARY', price: 300, rarity: 'legendary',
    description: 'The signature gift. A crown, a promise, and a storm of light: stay legendary.',
    art: { icon: 'crown', primary: '#ffe2a3', secondary: '#2ee6ff', glow: '#2ee6ff', frame: 'diamond', background: '#020410' },
    build: () => doc([
      libShape('Crown', 'crown', 512, 300, 360, 324, fill('#ffe2a3', '#ffb02e'), { style: { glow: glow('#ffb02e', 32) } }),
      textLayer('STAY', 'STAY', 512, 540, 168, fill('#ffffff', '#8fd3ff'), { style: { glow: glow('#2ee6ff', 30), stroke: border('#0b3d91', 4, 0.9) } }),
      textLayer('LEGENDARY', 'LEGENDARY', 512, 700, 118, fill('#2ee6ff', '#39ff88'), { style: { glow: glow('#2ee6ff', 26), stroke: border('#03040a', 3, 0.9) } }),
    ], [preset('legendaryEntrance'), preset('blueLightning'), preset('neonGlow', '#2ee6ff', '#ffcf5a')], [], { duration: 4000 }),
  },
];

export const FOUNDER_SKUS = FOUNDERS.map((f) => f.sku);
export const founderBySku = (sku) => FOUNDERS.find((f) => f.sku === sku) ?? null;
