// 3D holographic studio catalogs: material presets, lighting environments, effects, Simple animation
// presets, creature kinds and animatable properties. Shared by the server (validation) and the 3D app.

/** Every material parameter with its range; presets and custom materials are complete sets of these. */
export const MATERIAL_PARAMS = {
  color: { type: 'color', label: 'Hologram color', def: '#2ee6ff' },
  accent: { type: 'color', label: 'Accent color', def: '#1f6bff' },
  opacity: { type: 'range', label: 'Transparency (body)', def: 0.32, min: 0, max: 1, step: 0.01 },
  glow: { type: 'range', label: 'Glow intensity', def: 1.2, min: 0, max: 3, step: 0.05 },
  edge: { type: 'range', label: 'Edge brightness', def: 1.6, min: 0, max: 4, step: 0.05 },
  edgePower: { type: 'range', label: 'Edge width', def: 2.2, min: 0.5, max: 6, step: 0.1, invert: true },
  scanlines: { type: 'range', label: 'Scanline intensity', def: 0.45, min: 0, max: 1, step: 0.01 },
  scanDensity: { type: 'range', label: 'Scanline density', def: 70, min: 10, max: 220, step: 1 },
  emission: { type: 'range', label: 'Emission', def: 0.6, min: 0, max: 3, step: 0.05 },
  reflection: { type: 'range', label: 'Reflection', def: 0.6, min: 0, max: 2, step: 0.05 },
  roughness: { type: 'range', label: 'Roughness', def: 0.35, min: 0, max: 1, step: 0.01 },
  metalness: { type: 'range', label: 'Metallic', def: 0.2, min: 0, max: 1, step: 0.01 },
  distortion: { type: 'range', label: 'Energy distortion', def: 0.15, min: 0, max: 1, step: 0.01 },
  particles: { type: 'range', label: 'Particle aura', def: 0.4, min: 0, max: 1, step: 0.01 },
  flicker: { type: 'range', label: 'Flicker', def: 0.08, min: 0, max: 1, step: 0.01 },
  wireframe: { type: 'range', label: 'Wireframe overlay', def: 0.12, min: 0, max: 1, step: 0.01 },
};
export const MATERIAL_MODES = [['hologram', 'Hologram'], ['solid', 'Solid (lit)'], ['original', 'Original model materials']];

const mat = (o) => ({ ...Object.fromEntries(Object.entries(MATERIAL_PARAMS).map(([k, d]) => [k, d.def])), ...o });
export const MATERIAL_PRESETS = {
  electricBlue: { label: 'Electric Blue', params: mat({ color: '#2ee6ff', accent: '#1f6bff' }) },
  neonGreen: { label: 'Neon Green', params: mat({ color: '#39ff88', accent: '#00b35f', scanlines: 0.55, edge: 1.8 }) },
  shadowPurple: { label: 'Shadow Purple', params: mat({ color: '#b45cff', accent: '#3a0a6b', opacity: 0.4, distortion: 0.32, flicker: 0.14, reflection: 0.4 }) },
  frozenCrystal: { label: 'Frozen Crystal', params: mat({ color: '#c9f6ff', accent: '#6fb7ff', opacity: 0.5, roughness: 0.04, metalness: 0.35, reflection: 1.6, scanlines: 0.15, distortion: 0.03, edgePower: 3.2, wireframe: 0.05 }) },
  infernoEnergy: { label: 'Inferno Energy', params: mat({ color: '#ff8a2a', accent: '#ff2a00', glow: 1.7, emission: 1.2, flicker: 0.32, distortion: 0.38, scanlines: 0.25, particles: 0.7 }) },
  ghostlyWhite: { label: 'Ghostly White', params: mat({ color: '#f2f7ff', accent: '#8ea6cc', opacity: 0.22, glow: 0.9, flicker: 0.25, distortion: 0.22, scanlines: 0.3, edge: 1.3 }) },
  legendaryGold: { label: 'Legendary Gold', params: mat({ color: '#ffcf5a', accent: '#ff8a00', opacity: 0.55, metalness: 0.9, roughness: 0.18, reflection: 1.5, glow: 1.4, scanlines: 0.2, wireframe: 0.05 }) },
  darkVoid: { label: 'Dark Void', params: mat({ color: '#6b3cff', accent: '#05010f', opacity: 0.85, edge: 2.6, edgePower: 3.4, emission: 0.35, glow: 1.1, distortion: 0.28, scanlines: 0.2, reflection: 0.3 }) },
};

/** Lighting & environment presets. Lights use the same shape as scene lights. */
const L = (type, o) => ({ type, enabled: true, color: '#ffffff', intensity: 1, position: [0, 4, 4], castShadow: false, angle: 35, distance: 0, ...o });
export const ENVIRONMENT_PRESETS = {
  darkLaboratory: { label: 'Dark Laboratory', background: { type: 'gradient', color: '#0a1220', color2: '#010205' }, fog: { enabled: true, color: '#03060c', density: 0.035 }, floor: { enabled: true, color: '#05080f', reflect: 0.55, grid: true }, atmosphere: 'dust', bloom: 0.9, exposure: 1,
    lights: [L('ambient', { name: 'Ambient', color: '#1a2a44', intensity: 0.5 }), L('directional', { name: 'Key light', color: '#cfe8ff', intensity: 1.2, position: [3, 6, 4], castShadow: true }), L('rim', { name: 'Rim light', color: '#2ee6ff', intensity: 2.2, position: [-3, 3, -4] }), L('point', { name: 'Projector glow', color: '#2ee6ff', intensity: 6, position: [0, 0.3, 0], distance: 6 })] },
  electricStorm: { label: 'Electric Storm', background: { type: 'gradient', color: '#101a3a', color2: '#020309' }, fog: { enabled: true, color: '#070b1c', density: 0.05 }, floor: { enabled: true, color: '#060912', reflect: 0.7, grid: false }, atmosphere: 'storm', bloom: 1.2, exposure: 1.05,
    lights: [L('ambient', { name: 'Ambient', color: '#1b2450', intensity: 0.45 }), L('spot', { name: 'Storm spot', color: '#9fc8ff', intensity: 40, position: [0, 7, 2], angle: 32, castShadow: true }), L('rim', { name: 'Rim light', color: '#4f7dff', intensity: 2.6, position: [-4, 3, -3] }), L('point', { name: 'Arc light', color: '#7fd7ff', intensity: 8, position: [2, 2, 1], distance: 7 })] },
  frozenDimension: { label: 'Frozen Dimension', background: { type: 'gradient', color: '#cfeaff', color2: '#16324f' }, fog: { enabled: true, color: '#9cc7e6', density: 0.04 }, floor: { enabled: true, color: '#cfe6f5', reflect: 0.8, grid: false }, atmosphere: 'snow', bloom: 0.6, exposure: 0.95,
    lights: [L('ambient', { name: 'Ambient', color: '#9fc4e8', intensity: 0.9 }), L('directional', { name: 'Cold sun', color: '#ffffff', intensity: 1.6, position: [4, 8, 3], castShadow: true }), L('rim', { name: 'Ice rim', color: '#7fd0ff', intensity: 2, position: [-3, 2, -4] })] },
  shadowRealm: { label: 'Shadow Realm', background: { type: 'gradient', color: '#1a0a2a', color2: '#000000' }, fog: { enabled: true, color: '#0a0312', density: 0.07 }, floor: { enabled: true, color: '#07020c', reflect: 0.35, grid: false }, atmosphere: 'mist', bloom: 1, exposure: 0.9,
    lights: [L('ambient', { name: 'Ambient', color: '#2a1040', intensity: 0.35 }), L('spot', { name: 'Void spot', color: '#b45cff', intensity: 30, position: [0, 6, 3], angle: 28 }), L('rim', { name: 'Violet rim', color: '#7a2cff', intensity: 3, position: [-3, 2, -4] })] },
  neonNexus: { label: 'Neon Nexus', background: { type: 'gradient', color: '#04181a', color2: '#020407' }, fog: { enabled: true, color: '#020b0c', density: 0.03 }, floor: { enabled: true, color: '#03090a', reflect: 0.75, grid: true }, atmosphere: 'dust', bloom: 1.1, exposure: 1,
    lights: [L('ambient', { name: 'Ambient', color: '#0f2a2a', intensity: 0.5 }), L('point', { name: 'Green neon', color: '#39ff88', intensity: 10, position: [-2.5, 2, 1.5], distance: 8 }), L('point', { name: 'Blue neon', color: '#2ee6ff', intensity: 10, position: [2.5, 2, 1.5], distance: 8 }), L('rim', { name: 'Rim light', color: '#39ff88', intensity: 1.8, position: [0, 3, -4] })] },
  infernoChamber: { label: 'Inferno Chamber', background: { type: 'gradient', color: '#3a0e02', color2: '#050100' }, fog: { enabled: true, color: '#140402', density: 0.05 }, floor: { enabled: true, color: '#0d0402', reflect: 0.45, grid: false }, atmosphere: 'embers', bloom: 1.2, exposure: 1,
    lights: [L('ambient', { name: 'Ambient', color: '#3a1404', intensity: 0.5 }), L('point', { name: 'Fire below', color: '#ff6a1a', intensity: 14, position: [0, 0.4, 1], distance: 8 }), L('directional', { name: 'Key light', color: '#ffb36b', intensity: 0.8, position: [3, 5, 3], castShadow: true }), L('rim', { name: 'Ember rim', color: '#ff3d00', intensity: 2.5, position: [-3, 2, -4] })] },
  legendaryArena: { label: 'Legendary Arena', background: { type: 'gradient', color: '#2a1d05', color2: '#050402' }, fog: { enabled: true, color: '#0d0903', density: 0.025 }, floor: { enabled: true, color: '#0b0904', reflect: 0.85, grid: true }, atmosphere: 'dust', bloom: 1, exposure: 1.1,
    lights: [L('ambient', { name: 'Ambient', color: '#3a2c10', intensity: 0.6 }), L('spot', { name: 'Arena spot', color: '#ffe2a0', intensity: 50, position: [0, 8, 3], angle: 30, castShadow: true }), L('rim', { name: 'Gold rim', color: '#ffcf5a', intensity: 2.5, position: [-3, 3, -4] }), L('point', { name: 'Blue accent', color: '#2ee6ff', intensity: 5, position: [2.5, 1, 2], distance: 7 })] },
};
export const ATMOSPHERES = [['none', 'None'], ['dust', 'Floating dust'], ['mist', 'Low mist'], ['storm', 'Storm flashes'], ['snow', 'Snow'], ['embers', 'Embers']];
export const LIGHT_TYPES = [['ambient', 'Ambient'], ['directional', 'Directional'], ['point', 'Point'], ['spot', 'Spot'], ['rim', 'Rim (back light)']];

/** 3D effects. Common params for every effect: color, color2, intensity, speed, size, count, offset, start, end. */
export const EFFECT3D_DEFS = {
  blueLightning: { label: 'Blue Lightning', group: 'Energy', color: '#7fd7ff', color2: '#ffffff', count: 4, desc: 'Branching arcs that strike around the gift.' },
  greenLightning: { label: 'Green Lightning', group: 'Energy', color: '#39ff88', color2: '#eaffef', count: 4, desc: 'Toxic green arcs.' },
  blueFlames: { label: 'Blue Flames', group: 'Fire', color: '#2ee6ff', color2: '#1f3dff', count: 260, desc: 'Cold blue fire rising from the base.' },
  energyExplosion: { label: 'Energy Explosion', group: 'Energy', color: '#2ee6ff', color2: '#ffffff', count: 320, desc: 'A burst of light, a shockwave and flying sparks.' },
  magicalParticles: { label: 'Magical Particles', group: 'Particles', color: '#9fd8ff', color2: '#ff5cf2', count: 180, desc: 'Twinkling motes that orbit the gift.' },
  smoke: { label: 'Smoke', group: 'Atmosphere', color: '#5a6a80', color2: '#1a2230', count: 40, desc: 'Slow, heavy smoke drifting upward.' },
  mist: { label: 'Mist', group: 'Atmosphere', color: '#9fc8ff', color2: '#2a3f5a', count: 30, desc: 'A low layer of glowing mist.' },
  sparks: { label: 'Sparks', group: 'Particles', color: '#ffd27a', color2: '#ff6a1a', count: 160, desc: 'Fast sparks flying out and falling.' },
  energyRings: { label: 'Energy Rings', group: 'Energy', color: '#2ee6ff', color2: '#39ff88', count: 3, desc: 'Rotating rings of energy around the gift.' },
  scanlines: { label: 'Holographic Scanlines', group: 'Hologram', color: '#2ee6ff', color2: '#ffffff', count: 1, desc: 'A scanning band sweeping over the gift.' },
  glowOutline: { label: 'Glowing Outline', group: 'Hologram', color: '#2ee6ff', color2: '#ffffff', count: 1, desc: 'A neon shell that follows the exact shape.' },
  lightRays: { label: 'Light Rays', group: 'Light', color: '#9fe8ff', color2: '#2ee6ff', count: 10, desc: 'A projector beam with rotating rays.' },
  floatingParticles: { label: 'Floating Particles', group: 'Particles', color: '#9ff3ff', color2: '#39ff88', count: 140, desc: 'Gentle motes drifting in the air.' },
  portal: { label: 'Portal', group: 'Energy', color: '#b45cff', color2: '#2ee6ff', count: 1, desc: 'A swirling portal behind the gift.' },
  energyWaves: { label: 'Energy Waves', group: 'Energy', color: '#2ee6ff', color2: '#39ff88', count: 4, desc: 'Waves of energy pulsing across the floor.' },
};
export const EFFECT3D_TYPES = Object.keys(EFFECT3D_DEFS);

/** Simple-mode animation presets (applied procedurally on top of keyframes). */
export const ANIM3D_PRESETS = {
  floating: { label: 'Floating', desc: 'Hovers gently up and down.', color: false },
  rotating: { label: 'Rotating', desc: 'Turns slowly on the spot.', color: false },
  glowing: { label: 'Glowing', desc: 'The hologram glow breathes in and out.', color: true },
  lightning: { label: 'Lightning', desc: 'Lightning arcs strike around it.', color: true },
  flames: { label: 'Flames', desc: 'Blue flames rise around it.', color: true },
  energyPulse: { label: 'Energy Pulse', desc: 'Pulses with energy and rings.', color: true },
  particleBurst: { label: 'Particle Burst', desc: 'Bursts of particles in a loop.', color: true },
  legendaryEntrance: { label: 'Legendary Entrance', desc: 'Spins up out of a flash with light rays.', color: true },
};
export const ANIM3D_PRESET_IDS = Object.keys(ANIM3D_PRESETS);

/** Built-in 3D models (creatures and gift models): each is built from separately animatable parts. */
export const CREATURES = {
  wolf: { label: "Wolf", group: 'Creatures', parts: ["body", "head", "jaw", "earL", "earR", "tail"] },
  cat: { label: "Black Cat", group: 'Creatures', parts: ["body", "head", "earL", "earR", "tail"] },
  raven: { label: "Raven", group: 'Creatures', parts: ["body", "head", "wingL", "wingR", "tail"] },
  phoenix: { label: "Phoenix", group: 'Creatures', parts: ["body", "head", "crest", "wingL", "wingR", "tail"] },
  reaper: { label: "Reaper", group: 'Creatures', parts: ["body", "cloak", "hood", "armL", "armR", "scythe"] },
  dragon: { label: "Dragon", group: 'Creatures', parts: ["body", "neck", "head", "jaw", "wingL", "wingR", "tail"] },
  tiger: { label: "Tiger", group: 'Creatures', parts: ["body", "head", "jaw", "tail"] },
  unicorn: { label: "Unicorn", group: 'Creatures', parts: ["body", "neck", "head", "tail"] },
  kraken: { label: "Kraken", group: 'Creatures', parts: ["head", "armsFront", "armsBack"] },
  heartGreen: { label: "Green Heart (vines)", group: 'Hearts', parts: ["heart", "vines"] },
  heartBlue: { label: "Blue Heart (energy rings)", group: 'Hearts', parts: ["heart", "ringA", "ringB"] },
  heartPurple: { label: "Purple Heart (ribbon)", group: 'Hearts', parts: ["heart", "ribbon"] },
  heartGolden: { label: "Golden Heart (filigree)", group: 'Hearts', parts: ["heart", "frame", "crown"] },
  heartCrystal: { label: "Crystal Heart (faceted)", group: 'Hearts', parts: ["heart", "shards"] },
  heartAngel: { label: "Angel Heart (wings & halo)", group: 'Hearts', parts: ["heart", "wingL", "wingR", "halo"] },
  blueRose: { label: "Rose", group: 'Flowers & nature', parts: ["stem", "bloom"] },
  emeraldRose: { label: "Rose under glass", group: 'Flowers & nature', parts: ["base", "dome", "rose"] },
  butterfly: { label: "Butterfly", group: 'Flowers & nature', parts: ["body", "wingL", "wingR"] },
  treeOfLife: { label: "Tree of Life", group: 'Flowers & nature', parts: ["trunk", "canopy"] },
  lotus: { label: "Lotus", group: 'Flowers & nature', parts: ["pad", "petals", "core"] },
  moonlight: { label: "Crescent moon", group: 'Flowers & nature', parts: ["moon", "stars", "cloud"] },
  crown: { label: "Crown", group: 'Royalty & luxury', parts: ["crown", "gems"] },
  blueDiamond: { label: "Brilliant-cut diamond", group: 'Royalty & luxury', parts: ["diamond", "sparkles"] },
  treasureChest: { label: "Treasure chest", group: 'Royalty & luxury', parts: ["chest", "coins", "lid"] },
  trophy: { label: "Trophy", group: 'Royalty & luxury', parts: ["base", "cup"] },
  emerald: { label: "Emerald-cut gem", group: 'Royalty & luxury', parts: ["gem", "orbit"] },
  throne: { label: "Throne", group: 'Royalty & luxury', parts: ["throne"] },
  guitar: { label: "Electric guitar", group: 'Music', parts: ["guitar"] },
  headphones: { label: "Headphones", group: 'Music', parts: ["band", "cupL", "cupR"] },
  musicNote: { label: "Music notes", group: 'Music', parts: ["notes", "small"] },
  microphone: { label: "Microphone", group: 'Music', parts: ["stand", "mic"] },
  discoBall: { label: "Disco ball", group: 'Music', parts: ["chain", "ball"] },
  record: { label: "Record player", group: 'Music', parts: ["base", "disc", "arm"] },
  flamingSkull: { label: "Flaming skull", group: 'Dark fantasy', parts: ["skull", "jaw", "flames"] },
  phantom: { label: "Phantom", group: 'Dark fantasy', parts: ["body", "armL", "armR"] },
  shadowPortal: { label: "Portal gate", group: 'Dark fantasy', parts: ["gate", "swirl"] },
  soulScythe: { label: "Scythe", group: 'Dark fantasy', parts: ["scythe"] },
  mysticOrb: { label: "Orb on a claw stand", group: 'Dark fantasy', parts: ["stand", "orb"] },
  birthdayCake: { label: "Birthday cake", group: 'Celebrations', parts: ["cake", "flames"] },
  mysteryBox: { label: "Mystery box", group: 'Celebrations', parts: ["box", "lid", "mark"] },
  balloons: { label: "Balloons", group: 'Celebrations', parts: ["knot", "b1", "b2", "b3"] },
  luckyClover: { label: "Four-leaf clover", group: 'Celebrations', parts: ["clover"] },
  shootingStar: { label: "Shooting star", group: 'Celebrations', parts: ["star", "trail"] },
  fireworks: { label: "Fireworks", group: 'Celebrations', parts: ["base", "burstA", "burstB"] },
  lightning: { label: "Lightning cloud", group: 'Elements & energy', parts: ["cloud", "bolt"] },
  greenFlame: { label: "Flame brazier", group: 'Elements & energy', parts: ["brazier", "flame"] },
  waterSpirit: { label: "Water spirit", group: 'Elements & energy', parts: ["column", "drops"] },
  iceCrystal: { label: "Ice crystal", group: 'Elements & energy', parts: ["crystals"] },
  galaxyOrb: { label: "Galaxy orb", group: 'Elements & energy', parts: ["orb", "arms"] },
  nexusEnergy: { label: "Tesseract", group: 'Elements & energy', parts: ["outer", "inner", "core"] },
  jackOLantern: { label: "Jack-o'-lantern", group: 'Seasonal', parts: ["pumpkin"] },
  witchHat: { label: "Witch hat", group: 'Seasonal', parts: ["hat"] },
  christmasTree: { label: "Christmas tree", group: 'Seasonal', parts: ["tree", "star"] },
  ornament: { label: "Ornament bauble", group: 'Seasonal', parts: ["hook", "bauble"] },
  cupidArrow: { label: "Cupid's arrow", group: 'Seasonal', parts: ["heart", "arrow"] },
  loveLetter: { label: "Love letter", group: 'Seasonal', parts: ["envelope", "flap", "seal"] },
  partyHat: { label: "Party hat", group: 'Seasonal', parts: ["hat"] },
  partyPopper: { label: "Party popper", group: 'Seasonal', parts: ["popper", "streamers"] },
  snowflake: { label: "Snowflake", group: 'Seasonal', parts: ["flake"] },
  snowGlobe: { label: "Snow globe", group: 'Seasonal', parts: ["base", "globe"] },
  sun: { label: "Sun", group: 'Seasonal', parts: ["core", "rays"] },
  seashell: { label: "Seashell", group: 'Seasonal', parts: ["shell", "pearl"] },
  vipPass: { label: "VIP pass", group: 'Legendary', parts: ["card", "gem"] },
  excalibur: { label: "Sword in the stone", group: 'Legendary', parts: ["stone", "sword"] },
  greenHeartBouquet: { label: "Heart bouquet", group: 'Legendary', parts: ["vase", "hearts"] },
  gratitudeMedal: { label: "Medal", group: 'Legendary', parts: ["ribbon", "medal"] },
  cliff: { label: "Rocky ledge", group: 'Scenery', parts: ["rock"] },
  nest: { label: "Ember nest", group: 'Scenery', parts: ["nest"] },
  lantern: { label: "Lantern", group: 'Scenery', parts: ["lantern"] },
  crystalCluster: { label: "Crystal cluster", group: 'Scenery', parts: ["crystals"] },
  fox: { label: "Fox", group: 'Creatures', parts: ["body", "head", "tail"] },
  owl: { label: "Owl", group: 'Creatures', parts: ["branch", "body", "wingL", "wingR", "head"] },
  lion: { label: "Lion (flame mane)", group: 'Creatures', parts: ["body", "head", "mane", "tail"] },
  twinHearts: { label: "Twin Flame Hearts", group: 'Hearts', parts: ["heartL", "heartR", "flame"] },
  tulip: { label: "Tulip", group: 'Flowers & nature', parts: ["stem", "bloom"] },
  chalice: { label: "Chalice", group: 'Royalty & luxury', parts: ["cup"] },
  scepter: { label: "Scepter", group: 'Royalty & luxury', parts: ["staff", "orb"] },
  aegis: { label: "Shield (lightning)", group: 'Royalty & luxury', parts: ["shield"] },
  voidMask: { label: "Masquerade Mask", group: 'Dark fantasy', parts: ["stand", "mask"] },
  nexusEye: { label: "All-seeing Eye", group: 'Dark fantasy', parts: ["base", "eye", "ringA", "ringB"] },
  gratitudeStar: { label: "Star", group: 'Celebrations', parts: ["star", "sparkles"] },
};
export const CREATURE_GROUPS = ["Creatures", "Hearts", "Flowers & nature", "Royalty & luxury", "Music", "Dark fantasy", "Celebrations", "Elements & energy", "Seasonal", "Legendary", "Scenery"];
export const PRIMITIVES = [['platform', 'Hologram platform'], ['sphere', 'Sphere'], ['box', 'Box'], ['torus', 'Ring'], ['cylinder', 'Cylinder'], ['cone', 'Cone'], ['crystal', 'Crystal'], ['plane', 'Plane']];
export const OBJECT_TYPES = ['creature', 'model', 'image', 'primitive', 'group'];

/** Animatable properties for Advanced-mode tracks. type: number | color. */
export const OBJECT_PROPS = {
  'position.x': { label: 'Move X', type: 'number', step: 0.05 }, 'position.y': { label: 'Move Y', type: 'number', step: 0.05 }, 'position.z': { label: 'Move Z', type: 'number', step: 0.05 },
  'rotation.x': { label: 'Rotate X', type: 'number', step: 1 }, 'rotation.y': { label: 'Rotate Y', type: 'number', step: 1 }, 'rotation.z': { label: 'Rotate Z', type: 'number', step: 1 },
  scale: { label: 'Scale', type: 'number', step: 0.02 }, opacity: { label: 'Opacity', type: 'number', step: 0.02 },
  'material.glow': { label: 'Material glow', type: 'number', step: 0.05 }, 'material.emission': { label: 'Material emission', type: 'number', step: 0.05 },
  'material.scanlines': { label: 'Material scanlines', type: 'number', step: 0.02 }, 'material.distortion': { label: 'Material distortion', type: 'number', step: 0.02 },
  'material.color': { label: 'Material color', type: 'color' },
};
export const PART_PROPS = { 'rotation.x': OBJECT_PROPS['rotation.x'], 'rotation.y': OBJECT_PROPS['rotation.y'], 'rotation.z': OBJECT_PROPS['rotation.z'] };
export const LIGHT_PROPS = { intensity: { label: 'Intensity', type: 'number', step: 0.1 }, color: { label: 'Color', type: 'color' }, 'position.x': OBJECT_PROPS['position.x'], 'position.y': OBJECT_PROPS['position.y'], 'position.z': OBJECT_PROPS['position.z'] };
export const EFFECT_PROPS = { intensity: { label: 'Intensity', type: 'number', step: 0.05 }, speed: { label: 'Speed', type: 'number', step: 0.05 }, size: { label: 'Size', type: 'number', step: 0.05 }, color: { label: 'Color', type: 'color' } };
export const CAMERA_PROPS = { orbit: { label: 'Orbit angle', type: 'number', step: 1 }, distance: { label: 'Distance', type: 'number', step: 0.05 }, height: { label: 'Height', type: 'number', step: 0.05 }, fov: { label: 'Field of view', type: 'number', step: 1 } };
