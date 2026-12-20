// Founder's Hologram Series in 3D: six distinct, real 3D hologram gifts. Each one has its own
// procedural creature model (with named, animatable parts), its own material, lighting environment,
// effects, Simple-mode animation and Advanced keyframe tracks. They are ordinary 3D project documents,
// so everything can be edited; these definitions are the pristine originals used by
// "Restore original template" and "New from template". The earlier 2D hologram designs stay
// available in shared/holograms.js and in each project's version history.
import { normalizeDoc } from './project-schema.js';
import { normalizeScene, defaultObject, defaultEffect, lightsFromPreset, environmentFromPreset, defaultMaterial } from './scene-schema.js';
import { HOLOGRAMS } from './holograms.js';

const mat = (preset, over = {}) => ({ ...defaultMaterial(preset), ...over });
const key = (t, v, ease = 'easeInOut') => ({ t, v, ease });
const track = (id, target, prop, keys) => ({ id, target, prop, keys });

function scene3d({ kind, creatureName, scale, material, platform, environment, lights, effects, presets, tracks = [], duration = 4000, camera, rotation = [0, 25, 0], position = [0, 0.19, 0], motion = 1 }) {
  return normalizeScene({
    objects: [
      defaultObject('primitive', { id: 'ob_platform', name: 'Hologram platform', primitive: { kind: 'platform' }, castShadow: false, material: mat(platform.preset, { color: platform.color, glow: platform.glow ?? 1.2 }) }),
      defaultObject('creature', { id: `ob_${kind}`, name: creatureName, creature: { kind, motion, speed: 1 }, position, rotation, scale: [scale, scale, scale], material }),
    ],
    lights: lights ?? lightsFromPreset(environment),
    environment: environmentFromPreset(environment),
    effects: effects.map(([type, o]) => defaultEffect(type, o)),
    camera: { position: camera?.position ?? [0, 1.55, 5.4], target: camera?.target ?? [0, 1.05, 0], fov: camera?.fov ?? 38 },
    timeline: { mode: tracks.length ? 'advanced' : 'simple', duration, fps: 30, loop: true, poster: 0.55, presets, tracks },
  });
}

function doc(sku, s) {
  return normalizeDoc({ kind: '3d', scene: s, width: 1024, height: 1024, background: { type: 'transparent' }, layers: [], animation: { mode: 'simple', duration: s.timeline.duration, loop: true }, meta: { source: 'hologram', templateSku: sku } });
}

const legacy = (sku) => HOLOGRAMS.find((h) => h.sku === sku);

export const HOLOGRAMS_3D = [
  {
    sku: 'holo-wolf', name: 'Hologram Wolf', price: 100, rarity: 'legendary', creature: 'wolf',
    identity: 'Electric-blue guardian. Sits proud on the projector and lifts its head to howl.',
    description: 'A 3D hologram wolf in electric blue light. It raises its head and howls while lightning crackles around it.',
    build: () => doc('holo-wolf', scene3d({
      kind: 'wolf', creatureName: 'Wolf', scale: 0.95, environment: 'electricStorm', duration: 4000,
      material: mat('electricBlue', { glow: 1.15, scanlines: 0.45, wireframe: 0.35 }),
      platform: { preset: 'electricBlue', color: '#2ee6ff' },
      effects: [['blueLightning', { id: 'fx_wolf_bolts', count: 3, intensity: 0.9, seed: 4101 }], ['floatingParticles', { id: 'fx_wolf_motes', count: 70, intensity: 0.7, seed: 4102 }]],
      presets: [{ id: 'floating', speed: 1, intensity: 0.6 }, { id: 'glowing', speed: 1, intensity: 0.8 }],
      tracks: [
        // the howl: head lifts and the jaw opens, then settles
        track('tr_wolf_head', 'ob_wolf:head', 'rotation.x', [key(0, 0), key(1200, -28, 'easeOut'), key(2600, -28), key(3400, 0, 'easeInOut'), key(4000, 0)]),
        track('tr_wolf_jaw', 'ob_wolf:jaw', 'rotation.x', [key(0, 0), key(1300, 22, 'easeOut'), key(2500, 22), key(3100, 0), key(4000, 0)]),
        track('tr_wolf_glow', 'ob_wolf', 'material.glow', [key(0, 1.1), key(1400, 1.7, 'easeOut'), key(2600, 1.7), key(3400, 1.1), key(4000, 1.1)]),
      ],
    })),
  },
  {
    sku: 'holo-black-cat', name: 'Hologram Black Cat', price: 10, rarity: 'rare', creature: 'cat',
    identity: 'A sleek shadow cat with neon-green eyes and a lazy, curling tail.',
    description: 'A sleek 3D black-cat hologram in shadow tones with glowing green eyes and a slowly curling tail.',
    build: () => doc('holo-black-cat', scene3d({
      kind: 'cat', creatureName: 'Black Cat', scale: 1, environment: 'neonNexus', duration: 3600,
      material: mat('neonGreen', { color: '#39ff88', accent: '#06140d', opacity: 0.5, glow: 0.9, edge: 1.8, scanlines: 0.3, wireframe: 0.15 }),
      platform: { preset: 'neonGreen', color: '#39ff88' },
      effects: [['glowOutline', { id: 'fx_cat_outline', color: '#39ff88', intensity: 0.7, seed: 4201 }], ['floatingParticles', { id: 'fx_cat_motes', color: '#7dffb6', count: 50, intensity: 0.6, seed: 4202 }]],
      presets: [{ id: 'floating', speed: 0.8, intensity: 0.5 }, { id: 'glowing', speed: 0.8, intensity: 0.6, color: '#39ff88' }],
      tracks: [
        track('tr_cat_tail', 'ob_cat:tail', 'rotation.y', [key(0, -10), key(1800, 18, 'sine'), key(3600, -10, 'sine')]),
        track('tr_cat_ears', 'ob_cat:earL', 'rotation.z', [key(0, 0), key(2100, 0), key(2300, 14, 'easeOut'), key(2700, 0), key(3600, 0)]),
      ],
    })),
  },
  {
    sku: 'holo-raven', name: 'Hologram Raven', price: 50, rarity: 'epic', creature: 'raven',
    identity: 'A shadow-purple messenger that beats its wings over a swirling portal.',
    description: 'A 3D raven of shadow-purple light. It beats its wings above a swirling portal with sparks of energy.',
    build: () => doc('holo-raven', scene3d({
      kind: 'raven', creatureName: 'Raven', scale: 1, environment: 'shadowRealm', duration: 3000, position: [0, 0.45, 0], rotation: [0, 35, 0],
      material: mat('shadowPurple', { glow: 1.1, scanlines: 0.4, wireframe: 0.25 }),
      platform: { preset: 'shadowPurple', color: '#b45cff' },
      effects: [['portal', { id: 'fx_raven_portal', color: '#b45cff', color2: '#2ee6ff', intensity: 0.8, offset: [0, -0.2, 0], seed: 4301 }], ['magicalParticles', { id: 'fx_raven_motes', color: '#d7b4ff', count: 90, intensity: 0.7, seed: 4302 }]],
      presets: [{ id: 'floating', speed: 1.2, intensity: 1 }],
      tracks: [
        track('tr_raven_wl', 'ob_raven:wingL', 'rotation.z', [key(0, 0), key(375, 28, 'sine'), key(750, 0, 'sine'), key(1500, 0), key(1875, 28, 'sine'), key(2250, 0, 'sine'), key(3000, 0)]),
        track('tr_raven_wr', 'ob_raven:wingR', 'rotation.z', [key(0, 0), key(375, -28, 'sine'), key(750, 0, 'sine'), key(1500, 0), key(1875, -28, 'sine'), key(2250, 0, 'sine'), key(3000, 0)]),
        track('tr_raven_head', 'ob_raven:head', 'rotation.y', [key(0, 0), key(900, 25), key(1900, -20), key(3000, 0)]),
      ],
    })),
  },
  {
    sku: 'holo-phoenix', name: 'Hologram Phoenix', price: 200, rarity: 'legendary', creature: 'phoenix',
    identity: 'An inferno-energy firebird that rises from a flash and burns with living flame.',
    description: 'A 3D phoenix hologram that rises out of a flash of light, wings ablaze with inferno energy.',
    build: () => doc('holo-phoenix', scene3d({
      kind: 'phoenix', creatureName: 'Phoenix', scale: 0.72, environment: 'infernoChamber', duration: 4400, position: [0, 0.3, 0], rotation: [0, 15, 0],
      material: mat('infernoEnergy', { glow: 1.25, wireframe: 0.2 }),
      platform: { preset: 'infernoEnergy', color: '#ff8a2a' },
      effects: [['blueFlames', { id: 'fx_phx_flames', name: 'Inferno flames', color: '#ffb347', color2: '#ff3d00', intensity: 0.9, size: 0.9, seed: 4401 }], ['sparks', { id: 'fx_phx_sparks', color: '#ffd27a', color2: '#ff6a1a', intensity: 0.8, seed: 4402 }]],
      presets: [{ id: 'legendaryEntrance', speed: 1, intensity: 1, color: '#ffcf8a' }, { id: 'floating', speed: 1, intensity: 0.7 }],
      tracks: [
        track('tr_phx_wl', 'ob_phoenix:wingL', 'rotation.z', [key(0, 0), key(1100, 0), key(1700, 22, 'sine'), key(2300, -6, 'sine'), key(2900, 22, 'sine'), key(3500, -6, 'sine'), key(4400, 0)]),
        track('tr_phx_wr', 'ob_phoenix:wingR', 'rotation.z', [key(0, 0), key(1100, 0), key(1700, -22, 'sine'), key(2300, 6, 'sine'), key(2900, -22, 'sine'), key(3500, 6, 'sine'), key(4400, 0)]),
      ],
    })),
  },
  {
    sku: 'holo-reaper', name: 'Hologram Reaper', price: 200, rarity: 'epic', creature: 'reaper',
    identity: 'A ghostly-white reaper drifting in mist, raising its scythe.',
    description: 'A hooded 3D reaper as a flickering ghost-white projection. It drifts in low mist and raises its scythe.',
    build: () => doc('holo-reaper', scene3d({
      kind: 'reaper', creatureName: 'Reaper', scale: 0.85, environment: 'shadowRealm', duration: 4000, position: [0, 0.3, 0], rotation: [0, 20, 0],
      material: mat('ghostlyWhite', { glow: 1, flicker: 0.35, distortion: 0.35, wireframe: 0.2 }),
      platform: { preset: 'ghostlyWhite', color: '#cfe0ff' },
      effects: [['mist', { id: 'fx_reaper_mist', color: '#cfdcff', color2: '#2a3f5a', intensity: 0.7, seed: 4501 }], ['energyWaves', { id: 'fx_reaper_waves', color: '#b45cff', color2: '#2ee6ff', intensity: 0.5, seed: 4502 }]],
      presets: [{ id: 'floating', speed: 0.7, intensity: 0.9 }],
      tracks: [
        track('tr_reaper_arm', 'ob_reaper:armR', 'rotation.x', [key(0, 0), key(1400, -40, 'backOut'), key(2600, -40), key(3400, 0), key(4000, 0)]),
        track('tr_reaper_scythe', 'ob_reaper:scythe', 'rotation.z', [key(0, 0), key(1400, -18, 'backOut'), key(2600, -18), key(3400, 0), key(4000, 0)]),
        track('tr_reaper_op', 'ob_reaper', 'opacity', [key(0, 0.85), key(2000, 1), key(4000, 0.85)]),
      ],
    })),
  },
  {
    sku: 'holo-dragon', name: 'Hologram Dragon', price: 500, rarity: 'exclusive', creature: 'dragon',
    identity: 'A legendary-gold dragon in the arena: wings spread, roaring through energy rings.',
    description: 'A rearing 3D hologram dragon in legendary gold, wings spread, roaring through rings of energy and light rays.',
    build: () => doc('holo-dragon', scene3d({
      kind: 'dragon', creatureName: 'Dragon', scale: 0.62, environment: 'legendaryArena', duration: 4800, position: [0, 0.19, 0], rotation: [0, 30, 0],
      camera: { position: [0, 1.7, 6], target: [0, 1.05, 0], fov: 40 },
      material: mat('legendaryGold', { glow: 1.1, wireframe: 0.25 }),
      platform: { preset: 'legendaryGold', color: '#ffcf5a' },
      effects: [['energyRings', { id: 'fx_dragon_rings', color: '#ffcf5a', color2: '#fff1c4', count: 3, intensity: 0.8, seed: 4601 }], ['lightRays', { id: 'fx_dragon_rays', color: '#ffe7a0', color2: '#ffcf5a', intensity: 0.6, seed: 4602 }], ['sparks', { id: 'fx_dragon_sparks', color: '#fff1c4', color2: '#ffcf5a', intensity: 0.7, seed: 4603 }]],
      presets: [{ id: 'energyPulse', speed: 0.8, intensity: 0.6, color: '#ffcf5a' }],
      tracks: [
        track('tr_dragon_neck', 'ob_dragon:neck', 'rotation.x', [key(0, 0), key(1600, -16, 'easeOut'), key(2800, -16), key(3800, 0), key(4800, 0)]),
        track('tr_dragon_jaw', 'ob_dragon:jaw', 'rotation.x', [key(0, 0), key(1700, 30, 'easeOut'), key(2700, 30), key(3200, 0), key(4800, 0)]),
        track('tr_dragon_cam', 'camera', 'orbit', [key(0, -12), key(4800, 12, 'sine')]),
      ],
    })),
  },
];

export const hologram3dBySku = (sku) => HOLOGRAMS_3D.find((h) => h.sku === sku) ?? null;
/** The pristine 3D template document (a fresh copy every call). */
export const template3dDoc = (sku) => hologram3dBySku(sku)?.build() ?? null;
/** The earlier 2D design of the same gift, kept as a legacy template. */
export const legacy2dDoc = (sku) => legacy(sku)?.build() ?? null;
