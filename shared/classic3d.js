// 3D designs for the original catalog gifts, which started with only a flat 2D badge (art_json) and
// no editable source. Each gets its own model, its original colours and a scene that fits its
// description, so it opens in the 3D editor and plays as a real 3D gift. Like the gift universe these
// only seed the gift's creator document: names and prices stay in the gifts table.
import { universeScene } from './gift-universe.js';
import { normalizeDoc } from './project-schema.js';

const L = (kind, preset, color, accent, extra = {}) => ({ kind, preset, color, accent, ...extra });
const x = (kind, name, pos, scale, preset, color, accent, rot) => ({ kind, name, pos, scale, preset, color, accent, rot });

export const CLASSIC_3D = {
  'spark-heart': L('heartBlue', 'infernoEnergy', '#ff4d8d', '#ff9ccf', { env: 'darkLaboratory', bg: ['#2a0616', '#050102'], rim: '#ff4d8d', fx: [['sparks', { color: '#ff9ccf', color2: '#ff4d8d' }], ['magicalParticles', { color: '#ff9ccf', color2: '#ffffff' }]], pr: ['floating'] }),
  'gratitude-star': L('gratitudeStar', 'legendaryGold', '#ffe066', '#ff9ccf', { env: 'legendaryArena', scale: 0.75, pos: [0, 0.05, 0], rot: [0, 0, 0], fx: [['lightRays', { color: '#fff1c4', color2: '#ff9ccf', intensity: 0.5 }], ['floatingParticles', { color: '#ffe066', color2: '#ff9ccf' }]], pr: ['floating'] }),
  'twin-flame-hearts': L('twinHearts', 'infernoEnergy', '#ff3d6e', '#ffb02e', { env: 'infernoChamber', fx: [['sparks', { color: '#ffd27a', color2: '#ff3d6e' }], ['magicalParticles', { color: '#ff9ccf', color2: '#ff6fa8' }]], pr: [] }),
  'eternal-heart': L('heartCrystal', 'shadowPurple', '#ff4d8d', '#b45cff', { env: 'shadowRealm', bg: ['#26062a', '#030004'], rim: '#ff4d8d', fx: [['energyRings', { color: '#ff4d8d', color2: '#b45cff' }], ['magicalParticles', { color: '#ffffff', color2: '#ff4d8d' }]], pr: ['floating'] }),
  'moonlit-rose': L('blueRose', 'infernoEnergy', '#ff4d6d', '#39c26a', { env: 'shadowRealm', bg: ['#0a0f2a', '#000000'], rim: '#d6e0ff', extras: [x('moonlight', 'Silver moon', [0.8, 0.6, -0.9], 0.55, 'frozenCrystal', '#e6f0ff', '#ffe7a0')], fx: [['floatingParticles', { color: '#ffffff', color2: '#ff9ccf' }]], pr: [] }),
  'neon-tulip': L('tulip', 'neonGreen', '#39ff88', '#2ee6ff', { env: 'neonNexus', fx: [['energyWaves', { color: '#39ff88', color2: '#2ee6ff' }], ['floatingParticles', { color: '#39ff88' }]], pr: ['glowing'] }),
  'spirit-lotus': L('lotus', 'ghostlyWhite', '#ff7ad9', '#8fe8ff', { env: 'darkLaboratory', bg: ['#10102e', '#020208'], bloom: 0.6, scale: 1.05, cam: { position: [0, 2.25, 5], target: [0, 0.95, 0], fov: 38 }, fx: [['magicalParticles', { color: '#ff7ad9', color2: '#8fe8ff' }], ['mist', { color: '#8fe8ff', color2: '#10102e', intensity: 0.35 }]], pr: [] }),
  'everbloom-garden': L('treeOfLife', 'neonGreen', '#ff7ad9', '#ffe066', { env: 'neonNexus', bg: ['#1a0a24', '#030104'], scale: 0.7, extras: [x('tulip', 'Tulip', [0.75, 0.19, 0.4], 0.55, 'neonGreen', '#ff7ad9', '#39ff88', [0, -20, 0]), x('blueRose', 'Rose', [-0.75, 0.19, 0.4], 0.55, 'infernoEnergy', '#ffe066', '#39ff88', [0, 30, 0]), x('tulip', 'Tulip', [-0.35, 0.19, 0.75], 0.42, 'electricBlue', '#8fe8ff', '#39ff88', [0, 50, 0])], fx: [['magicalParticles', { color: '#ff7ad9', color2: '#ffe066' }], ['energyWaves', { color: '#ff7ad9', color2: '#39ff88' }]], pr: [] }),
  'nexus-kitten': L('cat', 'infernoEnergy', '#ffb02e', '#2ee6ff', { env: 'neonNexus', scale: 1.05, fx: [['magicalParticles', { color: '#ff9ccf', color2: '#ffb02e' }]], pr: [] }),
  'spirit-butterfly': L('butterfly', 'shadowPurple', '#2ee6ff', '#b45cff', { env: 'shadowRealm', rot: [0, 35, 0], fx: [['floatingParticles', { color: '#2ee6ff', color2: '#b45cff' }], ['mist', { color: '#b45cff', intensity: 0.35 }]], pr: ['floating'] }),
  'ember-fox': L('fox', 'infernoEnergy', '#ff7a1f', '#ffe7c4', { env: 'infernoChamber', scale: 1.15, rot: [0, 30, 0], fx: [['sparks', { color: '#ffd84a', color2: '#ff7a1f' }]], pr: [] }),
  'starlight-owl': L('owl', 'frozenCrystal', '#8fe8ff', '#5a3dff', { env: 'shadowRealm', bg: ['#0a0f2e', '#000000'], scale: 1.1, fx: [['floatingParticles', { color: '#ffffff', color2: '#8fe8ff' }], ['energyRings', { color: '#8fe8ff', color2: '#5a3dff', count: 2 }]], pr: [] }),
  'void-mask': L('voidMask', 'darkVoid', '#8b5cff', '#2ee6ff', { env: 'shadowRealm', scale: 1.15, rot: [0, 0, 0], fx: [['smoke', { color: '#3a2a6b', intensity: 0.45 }], ['magicalParticles', { color: '#8b5cff', color2: '#2ee6ff' }]], pr: [] }),
  'shadow-raven': L('raven', 'darkVoid', '#5a3dff', '#39ff88', { env: 'shadowRealm', fx: [['energyWaves', { color: '#5a3dff', color2: '#39ff88' }], ['smoke', { intensity: 0.4 }]], pr: [] }),
  'eye-of-the-nexus': L('nexusEye', 'neonGreen', '#39ff88', '#5a3dff', { env: 'neonNexus', scale: 0.85, fx: [['greenLightning', { count: 2, intensity: 0.6 }], ['energyRings', { color: '#39ff88', color2: '#5a3dff' }]], pr: [] }),
  'shadow-wolf-alpha': L('wolf', 'darkVoid', '#5a3dff', '#39ff88', { env: 'shadowRealm', scale: 0.78, pos: [0, 0.62, 0], rot: [0, -25, 0], extras: [x('cliff', 'Alpha rock', [0, 0.19, 0], 0.85, 'darkVoid', '#2a2050', '#39ff88'), x('crystalCluster', 'Shadow crystals', [0, 0.19, 0.3], 0.7, 'neonGreen', '#39ff88', '#2ee6ff')], fx: [['greenLightning', { count: 3 }], ['lightRays', { color: '#39ff88', color2: '#5a3dff', intensity: 0.5 }]], pr: ['legendaryEntrance'] }),
  'static-bolt': L('lightning', 'electricBlue', '#4cc9ff', '#ffffff', { env: 'darkLaboratory', bg: ['#061a2e', '#010307'], scale: 0.75, fx: [['blueLightning', { count: 2, intensity: 0.6 }]], pr: [] }),
  'storm-orb': L('galaxyOrb', 'electricBlue', '#ffffff', '#1f6bff', { env: 'electricStorm', fx: [['blueLightning', { count: 4 }], ['energyRings', { color: '#2ee6ff', color2: '#1f6bff', count: 2 }]], pr: ['floating'] }),
  'thunder-aegis': L('aegis', 'electricBlue', '#2ee6ff', '#ffffff', { env: 'electricStorm', fx: [['blueLightning', { count: 3, intensity: 0.8 }], ['sparks', { color: '#9fd8ff', color2: '#2ee6ff' }]], pr: [] }),
  'blue-inferno': L('greenFlame', 'electricBlue', '#8fe8ff', '#1f6bff', { env: 'darkLaboratory', bg: ['#04102a', '#000208'], rim: '#2ee6ff', fx: [['blueFlames', { color: '#8fe8ff', color2: '#1f6bff', intensity: 0.7 }], ['blueLightning', { count: 2, intensity: 0.5 }]], pr: [] }),
  'party-balloons': L('balloons', 'infernoEnergy', '#ff4d8d', '#ffd84a', { env: 'neonNexus', bg: ['#1a0626', '#030006'], fx: [['sparks', { color: '#ffd84a', color2: '#2ee6ff' }]], pr: ['floating'] }),
  'birthday-wish-star': L('shootingStar', 'infernoEnergy', '#ffd84a', '#ff7a1f', { env: 'darkLaboratory', bg: ['#1a0e2a', '#030106'], fx: [['magicalParticles', { color: '#ffd84a', color2: '#ff7a1f' }]], pr: ['floating'] }),
  'nexus-cake': L('birthdayCake', 'electricBlue', '#2ee6ff', '#ff7ad9', { env: 'neonNexus', fx: [['sparks', { color: '#ffd84a', color2: '#ff7ad9' }], ['energyExplosion', { color: '#ff7ad9', color2: '#2ee6ff', intensity: 0.35 }]], pr: [] }),
  'surprise-box': L('mysteryBox', 'neonGreen', '#2ee6ff', '#39ff88', { env: 'electricStorm', fx: [['blueLightning', { count: 2, intensity: 0.5 }], ['energyExplosion', { color: '#2ee6ff', color2: '#39ff88', intensity: 0.45 }]], pr: [] }),
  frostflake: L('snowflake', 'frozenCrystal', '#8fe8ff', '#ffffff', { env: 'frozenDimension', bg: ['#0b2a4a', '#01060e'], scale: 0.95, fx: [['floatingParticles', { color: '#ffffff', color2: '#8fe8ff' }]], pr: ['floating'] }),
  'lucky-clover': L('luckyClover', 'neonGreen', '#39ff88', '#0fa968', { env: 'legendaryArena', bg: ['#0f2410', '#020502'], fx: [['energyRings', { color: '#39ff88', color2: '#ffe066', count: 1 }], ['sparks', { color: '#ffe066', color2: '#39ff88', intensity: 0.4 }]], pr: ['floating'] }),
  'hollow-pumpkin': L('jackOLantern', 'infernoEnergy', '#ff7a1f', '#39ff88', { env: 'shadowRealm', bg: ['#0e1a06', '#000000'], rim: '#39ff88', fx: [['blueFlames', { color: '#39ff88', color2: '#0fa968', intensity: 0.5 }], ['mist', { color: '#39ff88', color2: '#0a1a06', intensity: 0.35 }]], pr: [] }),
  'nexus-evergreen': L('christmasTree', 'neonGreen', '#39ff88', '#2ee6ff', { env: 'neonNexus', fx: [['blueLightning', { count: 1, intensity: 0.4 }], ['floatingParticles', { color: '#2ee6ff', color2: '#ffffff' }]], pr: [] }),
  'golden-chalice': L('chalice', 'legendaryGold', '#ffe066', '#c8102e', { env: 'legendaryArena', scale: 1.1, fx: [['sparks', { color: '#fff1c4', color2: '#ffd84a' }], ['lightRays', { color: '#ffe7a0', color2: '#f5a623', intensity: 0.5 }]], pr: [] }),
  'scepter-of-light': L('scepter', 'legendaryGold', '#ffe066', '#b45cff', { env: 'shadowRealm', bg: ['#1c0a2e', '#030106'], rim: '#ffd84a', scale: 0.85, fx: [['lightRays', { color: '#ffe066', color2: '#b45cff' }], ['energyRings', { color: '#b45cff', color2: '#ffe066', count: 2 }]], pr: ['floating'] }),
  'royal-crown': L('crown', 'legendaryGold', '#ffe066', '#ff3d5a', { env: 'legendaryArena', scale: 1.15, extras: [x('treasureChest', 'Coin hoard', [0, 0.19, -0.9], 0.45, 'legendaryGold', '#c8913a', '#ffe066')], fx: [['lightRays', { color: '#fff1c4', color2: '#ffd84a' }], ['sparks', { color: '#ffe066', color2: '#ff3d5a', intensity: 0.4 }]], pr: ['floating'] }),
  'heart-of-the-realm': L('emerald', 'shadowPurple', '#ff3df2', '#2ee6ff', { env: 'shadowRealm', bg: ['#2a0626', '#030003'], rim: '#ff3df2', scale: 1.1, fx: [['lightRays', { color: '#ff9cf2', color2: '#2ee6ff' }], ['energyRings', { color: '#ff3df2', color2: '#2ee6ff', count: 2 }]], pr: ['legendaryEntrance'] }),
  'celestial-lion': L('lion', 'legendaryGold', '#ffb02e', '#ff4d1f', { env: 'infernoChamber', scale: 0.9, rot: [0, 35, 0], fx: [['blueFlames', { color: '#ffb02e', color2: '#ff4d1f', intensity: 0.5 }], ['lightRays', { color: '#ffe7a0', color2: '#ff7a1f', intensity: 0.5 }]], pr: ['legendaryEntrance'] }),
};

export const classic3dArtwork = (sku) => `/img/gifts3d/classic/${sku}.webp`;
/** The 3D document for an original catalog gift (or null if it has no 3D design). */
export function classic3dDoc(sku, name = sku) {
  const look = CLASSIC_3D[sku];
  if (!look) return null;
  const scene = universeScene({ sku, name, look });
  return normalizeDoc({ kind: '3d', scene, width: 1024, height: 1024, background: { type: 'transparent' }, layers: [], animation: { mode: 'simple', duration: scene.timeline.duration, loop: true }, meta: { source: 'classic-3d', templateSku: sku } });
}
