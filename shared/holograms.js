// Founder's Hologram Series: six preloaded, fully editable gift templates (Wolf, Black Cat, Raven,
// Phoenix, Reaper, Dragon). Each template is an ordinary editable project document built from
// vector layers: a projector base, a light beam, the translucent hologram figure with a bright edge
// and glow, an inner light core and accent details, plus blue energy effects and Simple-mode
// animation presets.
//
// The template definitions here are the pristine originals. Editing a gift, duplicating it or
// starting a new gift from a template never changes them, so "Restore original template" always
// brings back exactly this artwork and animation.
import { defaultLayer, normalizeDoc } from './project-schema.js';
import { SHAPE_LIBRARY } from './shape-library.js';
import { applySimplePresets } from './animation-presets.js';
import { makeEffect } from './effect-defs.js';

export const HOLOGRAM_CATEGORY_ID = 'holograms';
export const HOLOGRAM_CATEGORY = {
  id: HOLOGRAM_CATEGORY_ID, name: "Founder's Hologram Series",
  description: 'Six preloaded holographic gifts. Fully editable: recolor, adjust glow, replace artwork, change animation, rarity and price. The original templates are always kept.',
  accent: '#39ff88', icon: 'gem',
};

const fill = (color, color2 = color, type = color === color2 ? 'solid' : 'linear', angle = 90) => ({ type, color, color2, angle });
const glow = (color, size = 30, strength = 1, opacity = 0.9) => ({ enabled: true, color, size, strength, opacity });
const stroke = (color, width = 4, opacity = 1) => ({ enabled: true, color, width, opacity });
const NONE = { type: 'none', color: '#000000', color2: '#000000', angle: 90 };

function lib(name, preset, x, y, w, h, shapeFill, over = {}) {
  const s = SHAPE_LIBRARY[preset];
  return defaultLayer('shape', { name, x, y, width: w, height: h, shape: { kind: 'path', preset, d: s.d, vb: s.vb, rule: s.rule ?? 'nonzero', fill: shapeFill }, ...over });
}
const ellipse = (name, x, y, w, h, shapeFill, over = {}, line = { width: 0, color: '#ffffff' }) => defaultLayer('shape', { name, x, y, width: w, height: h, shape: { kind: 'ellipse', fill: shapeFill, line }, ...over });
const BEAM = { d: 'M36 100H64L100 0H0Z', vb: [100, 100] };

/**
 * One hologram: projector base + light beam + translucent figure + inner core + accents.
 * c = { main, edge, deep, accent } colors; fig = [preset, x, y, w, h]; accents = extra layers.
 */
function hologram(label, c, [preset, x, y, w, h], accents = []) {
  const baseY = 905;
  return [
    ellipse('Projector glow', 512, baseY, 760, 170, { type: 'radial', color: `${c.main}88`, color2: `${c.main}00`, angle: 0 }, { blend: 'lighter' }),
    ellipse('Projector disc', 512, baseY, 520, 96, { type: 'radial', color: `${c.edge}55`, color2: `${c.deep}22`, angle: 0 }, { style: { stroke: stroke(c.edge, 5, 0.95), glow: glow(c.main, 26, 1.2) } }),
    ellipse('Projector ring', 512, baseY, 700, 134, NONE, { opacity: 0.8, style: { glow: glow(c.main, 14) } }, { width: 3, color: c.main }),
    ellipse('Inner ring', 512, baseY - 2, 300, 52, NONE, { style: { glow: glow(c.edge, 12, 1.4) } }, { width: 3, color: '#ffffff' }),
    defaultLayer('shape', {
      name: 'Light beam', x: 512, y: 560, width: 820, height: 690, opacity: 0.55, blend: 'lighter',
      shape: { kind: 'path', preset: null, d: BEAM.d, vb: BEAM.vb, rule: 'nonzero', fill: { type: 'linear', color: `${c.main}00`, color2: `${c.main}55`, angle: 90 } },
    }),
    lib(`Hologram ${label}`, preset, x, y, w, h, { type: 'linear', color: `${c.edge}6e`, color2: `${c.deep}33`, angle: 90 }, {
      blend: 'screen', style: { stroke: stroke(c.edge, 5, 1), glow: glow(c.main, 22, 0.9, 0.85) },
    }),
    lib(`${label} light core`, preset, x, y + h * 0.02, w * 0.94, h * 0.94, { type: 'radial', color: '#ffffff66', color2: `${c.main}00`, angle: 0 }, { blend: 'lighter', opacity: 0.22 }),
    ...accents,
  ];
}

function doc(sku, layers, presets, effects, { duration = 3600 } = {}) {
  const d = normalizeDoc({ width: 1024, height: 1024, background: { type: 'transparent' }, layers, animation: { mode: 'simple', duration, loop: true, simple: { presets } }, meta: { source: 'hologram', templateSku: sku } });
  d.animation.effects.push(...effects);
  return applySimplePresets(d);
}
const preset = (id, color = null, color2 = null, over = {}) => ({ id, color, color2, speed: 1, intensity: 1, ...over });
const fx = (type, id, seed, params, over = {}) => ({ ...makeEffect(type, { params, ...over }), id, seed });
const holoFx = (sku, c, seed) => [
  fx('holographic', `fx_holo_${sku}`.slice(0, 20), seed, { color: c.main, color2: c.accent, scanlines: true, glitch: 0.22, shimmer: 0.8, intensity: 0.85 }),
  fx('floatingParticles', `fx_mote_${sku}`.slice(0, 20), seed + 7, { color: c.edge, color2: c.accent, count: 34, area: 'around', sway: 1, intensity: 0.8 }),
];
const eye = (name, x, y, w, h, color) => ellipse(name, x, y, w, h, fill('#ffffff', color, 'radial'), { blend: 'lighter', style: { glow: glow(color, 18, 1.6) } });

const BLUE = { main: '#2ee6ff', edge: '#9ff3ff', deep: '#1f6bff', accent: '#39ff88' };
const ICE = { main: '#4fb8ff', edge: '#cfefff', deep: '#1240c8', accent: '#9ff3ff' };

export const HOLOGRAMS = [
  {
    sku: 'holo-wolf', name: 'Hologram Wolf', price: 100, rarity: 'legendary',
    description: 'A howling hologram wolf projected in electric blue light.',
    art: { icon: 'wolf', primary: '#9ff3ff', secondary: '#1f6bff', glow: '#2ee6ff', frame: 'circle', background: '#020410' },
    build: () => doc('holo-wolf', hologram('Wolf', BLUE, ['wolf', 500, 520, 560, 616], [
      eye('Eye', 584, 316, 18, 12, '#ffffff'),
    ]), [preset('floatingGift'), preset('magicalParticles', '#8fd3ff', '#2ee6ff')], holoFx('wolf', BLUE, 1101)),
  },
  {
    sku: 'holo-black-cat', name: 'Hologram Black Cat', price: 10, rarity: 'rare',
    description: 'A sleek black-cat hologram with glowing green eyes.',
    art: { icon: 'cat', primary: '#9ff3ff', secondary: '#0b1a3a', glow: '#2ee6ff', frame: 'circle', background: '#020410' },
    build: () => doc('holo-black-cat', hologram('Black Cat', { ...BLUE, deep: '#0a1430' }, ['cat', 512, 530, 460, 552], [
      eye('Left eye', 492, 384, 28, 40, '#39ff88'),
      eye('Right eye', 556, 384, 28, 40, '#39ff88'),
    ]), [preset('floatingGift'), preset('neonGlow', '#2ee6ff', '#39ff88')], holoFx('cat', BLUE, 1202)),
  },
  {
    sku: 'holo-raven', name: 'Hologram Raven', price: 50, rarity: 'epic',
    description: 'A raven of blue light, wings raised, crackling with energy.',
    art: { icon: 'feather', primary: '#9ff3ff', secondary: '#1f6bff', glow: '#2ee6ff', frame: 'diamond', background: '#020410' },
    build: () => doc('holo-raven', hologram('Raven', BLUE, ['raven', 512, 470, 760, 608], [
      eye('Eye', 278, 438, 14, 14, '#ffffff'),
    ]), [preset('floatingGift'), preset('blueLightning')], holoFx('raven', BLUE, 1303)),
  },
  {
    sku: 'holo-phoenix', name: 'Hologram Phoenix', price: 200, rarity: 'legendary',
    description: 'A rising phoenix hologram, wings ablaze with cold blue fire.',
    art: { icon: 'flame', primary: '#cfefff', secondary: '#7a5cff', glow: '#4fb8ff', frame: 'hex', background: '#020410' },
    build: () => doc('holo-phoenix', hologram('Phoenix', { ...ICE, accent: '#b48cff' }, ['phoenix', 512, 470, 780, 780], [
      eye('Eye', 512, 640 - 470, 12, 12, '#ffffff'),
    ]), [preset('legendaryEntrance', '#4fb8ff', '#cfefff'), preset('blueFlames')], holoFx('phoenix', { ...ICE, accent: '#b48cff' }, 1404), { duration: 4000 }),
  },
  {
    sku: 'holo-reaper', name: 'Hologram Reaper', price: 200, rarity: 'epic',
    description: 'The hooded reaper as a flickering projection, scythe raised.',
    art: { icon: 'mask', primary: '#9ff3ff', secondary: '#7a5cff', glow: '#2ee6ff', frame: 'shield', background: '#020306' },
    build: () => doc('holo-reaper', hologram('Reaper', { ...BLUE, accent: '#b48cff' }, ['reaper', 512, 500, 560, 672], [
      eye('Left eye', 474, 336, 24, 16, '#9ff3ff'),
      eye('Right eye', 530, 336, 24, 16, '#9ff3ff'),
    ]), [preset('shadowReveal', '#2ee6ff'), preset('blueFlames')], holoFx('reaper', { ...BLUE, accent: '#b48cff' }, 1505), { duration: 4000 }),
  },
  {
    sku: 'holo-dragon', name: 'Hologram Dragon', price: 500, rarity: 'exclusive',
    description: 'A rearing hologram dragon, wings spread, charged with blue lightning.',
    art: { icon: 'dragon', primary: '#9ff3ff', secondary: '#1f6bff', glow: '#2ee6ff', frame: 'diamond', background: '#020410' },
    build: () => doc('holo-dragon', hologram('Dragon', { ...BLUE, accent: '#ff5cf2' }, ['dragon', 520, 480, 800, 720], [
      eye('Eye', 520 - 400 + 0.22 * 800, 480 - 360 + 0.25 * 720, 16, 10, '#ff5cf2'),
    ]), [preset('energyExplosion', '#2ee6ff', '#ffffff'), preset('blueLightning'), preset('magicalParticles', '#ff5cf2', '#2ee6ff')], holoFx('dragon', { ...BLUE, accent: '#ff5cf2' }, 1606), { duration: 4200 }),
  },
];

export const HOLOGRAM_SKUS = HOLOGRAMS.map((h) => h.sku);
export const hologramBySku = (sku) => HOLOGRAMS.find((h) => h.sku === sku) ?? null;
/** The pristine template document for a hologram gift (a fresh copy every call). */
export const templateDoc = (sku) => hologramBySku(sku)?.build() ?? null;
