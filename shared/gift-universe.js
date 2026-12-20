// The Shadow Nexus holographic gift universe: preloaded gifts across ten categories plus seasonal and
// special collections. Each gift is plain data — a built-in 3D model, its material, accessories,
// lighting environment, effects and motion — turned into an ordinary, fully editable 3D project
// document by universeDoc(). Prices, names and rarities here only seed the database: after that they
// live in the gifts table and are edited there (nothing visual reads them from this file).
// Adding a collection or gift is just adding rows: the editor, renderer and catalog need no changes.
import { normalizeDoc } from './project-schema.js';
import { normalizeScene, defaultObject, defaultEffect, lightsFromPreset, environmentFromPreset, defaultMaterial } from './scene-schema.js';

/** The ten gift categories. Existing category ids are kept (and renamed) so earlier gifts stay in place. */
export const UNIVERSE_CATEGORIES = [
  { id: 'hearts', name: 'Hearts and Appreciation', description: 'Say thank you, I care, and everything in between.', accent: '#ff4d8d', icon: 'heart', sortOrder: 10 },
  { id: 'flowers', name: 'Flowers and Nature', description: 'Luminous blooms, wings and living light.', accent: '#ff7ad9', icon: 'rose', sortOrder: 20 },
  { id: 'animals', name: 'Animals and Companions', description: 'Creatures and companions from across the Nexus.', accent: '#ffb02e', icon: 'paw', sortOrder: 30 },
  { id: 'royal', name: 'Royalty and Luxury', description: 'Crowns, gems and treasures fit for Nexus nobility.', accent: '#f5c542', icon: 'crown', sortOrder: 40 },
  { id: 'music', name: 'Music and Entertainment', description: 'Turn it up: instruments, records and the stage.', accent: '#ff5cf2', icon: 'music', sortOrder: 50 },
  { id: 'shadow', name: 'Dark Fantasy and Supernatural', description: 'Born in the dark between worlds.', accent: '#8b5cff', icon: 'raven', sortOrder: 60 },
  { id: 'birthday', name: 'Celebrations and Everyday Gifts', description: 'Cakes, surprises and little moments of joy.', accent: '#ffd84a', icon: 'cake', sortOrder: 70 },
  { id: 'lightning', name: 'Elements and Energy', description: 'Lightning, flame, water, ice and raw Nexus power.', accent: '#2ee6ff', icon: 'bolt', sortOrder: 80 },
  { id: 'holiday', name: 'Seasonal Collections', description: 'Halloween, Christmas, Valentine’s Day, birthdays, winter and summer.', accent: '#39ff88', icon: 'tree', sortOrder: 90 },
  { id: 'legendary', name: 'Legendary and Exclusive Collections', description: 'Mythical creatures and the rarest VIP gifts.', accent: '#ff3df2', icon: 'dragon', sortOrder: 100 },
];

/** Collections group gifts across categories. season: recurring window "MM-DD" (null = all year). */
export const UNIVERSE_COLLECTIONS = [
  { id: 'halloween', name: 'Halloween', description: 'Pumpkins, phantoms and things that go bump in the night.', accent: '#ff8a2a', icon: 'moon', season: { start: '10-01', end: '11-02' }, sortOrder: 10 },
  { id: 'christmas', name: 'Christmas', description: 'Trees, ornaments and snow for the festive season.', accent: '#39ff88', icon: 'tree', season: { start: '12-01', end: '12-31' }, sortOrder: 20 },
  { id: 'valentines', name: 'Valentine’s Day', description: 'Arrows, letters and hearts for the one.', accent: '#ff4d8d', icon: 'heart', season: { start: '02-01', end: '02-15' }, sortOrder: 30 },
  { id: 'birthday', name: 'Birthday', description: 'Everything for the best birthday ever.', accent: '#ffd84a', icon: 'cake', season: null, sortOrder: 40 },
  { id: 'winter', name: 'Winter', description: 'Snowflakes, ice and long moonlit nights.', accent: '#9fe8ff', icon: 'snow', season: { start: '12-01', end: '02-28' }, sortOrder: 50 },
  { id: 'summer', name: 'Summer', description: 'Sunshine, seashells and warm water.', accent: '#ffb02e', icon: 'sun', season: { start: '06-01', end: '08-31' }, sortOrder: 60 },
  { id: 'vip-legendary', name: 'VIP Legendary', description: 'The most exclusive gifts in the Nexus.', accent: '#ffcf5a', icon: 'gem', season: null, sortOrder: 70 },
  { id: 'mythical-creatures', name: 'Mythical Creatures', description: 'Phoenixes, dragons, unicorns and beasts of legend.', accent: '#ff3df2', icon: 'dragon', season: null, sortOrder: 80 },
  { id: 'green-heart-appreciation', name: 'Green Heart Appreciation', description: 'Say thank you in neon green.', accent: '#39ff88', icon: 'heart', season: null, sortOrder: 90 },
];

const L = (kind, preset, color, accent, extra = {}) => ({ kind, preset, color, accent, ...extra });
// G(sku, name, category, price, rarity, description, look, collections)
const G = (sku, name, category, price, rarity, description, look, collections = []) => ({ sku: `nx-${sku}`, name, category, price, rarity, description, look, collections });

export const GIFT_UNIVERSE = [
  // ── Hearts and Appreciation
  G('green-heart', 'Green Heart', 'hearts', 25, 'uncommon', 'A neon-green heart wrapped in living vines. The signature thank-you of the Nexus.', L('heartGreen', 'neonGreen', '#39ff88', '#b8ff5a', { env: 'neonNexus', fx: [['magicalParticles', { color: '#39ff88', color2: '#b8ff5a' }], ['glowOutline', { color: '#39ff88', intensity: 0.5 }]], pr: ['floating', 'glowing'] }), ['green-heart-appreciation']),
  G('blue-heart', 'Blue Heart', 'hearts', 30, 'uncommon', 'An electric-blue heart, cracked with lightning and circled by energy rings.', L('heartBlue', 'electricBlue', '#2ee6ff', '#9fe8ff', { env: 'electricStorm', fx: [['blueLightning', { count: 2, intensity: 0.7 }], ['floatingParticles', { color: '#9ff3ff' }]], pr: ['floating'] })),
  G('purple-heart', 'Purple Heart', 'hearts', 45, 'rare', 'A deep-violet heart bound by a spiralling ribbon of starlight.', L('heartPurple', 'shadowPurple', '#b45cff', '#ff5cf2', { env: 'shadowRealm', fx: [['mist', { color: '#b45cff', color2: '#2a0f45', intensity: 0.5 }], ['magicalParticles', { color: '#ff5cf2', color2: '#b45cff' }]], pr: ['glowing'] })),
  G('golden-heart', 'Golden Heart', 'hearts', 120, 'epic', 'A locked golden heart in a filigree frame, crowned for someone precious.', L('heartGolden', 'legendaryGold', '#ffcf5a', '#fff1c4', { env: 'legendaryArena', fx: [['lightRays', { color: '#ffe7a0', color2: '#ffcf5a', intensity: 0.6 }], ['sparks', { color: '#fff1c4', color2: '#ffcf5a', intensity: 0.5 }]], pr: ['glowing'] })),
  G('crystal-heart', 'Crystal Heart', 'hearts', 150, 'epic', 'A faceted heart cut from frozen light, orbited by crystal shards.', L('heartCrystal', 'frozenCrystal', '#c9f6ff', '#8fd8ff', { env: 'frozenDimension', fx: [['scanlines', { color: '#c9f6ff' }], ['floatingParticles', { color: '#ffffff', color2: '#9fe8ff' }]], pr: ['floating'] }), ['valentines']),
  G('angel-heart', 'Angel Heart', 'hearts', 200, 'legendary', 'A winged heart with a golden halo, floating in a soft pink glow.', L('heartAngel', 'ghostlyWhite', '#fff4fb', '#ffd86b', { env: 'darkLaboratory', bg: ['#2a1430', '#05020a'], rim: '#ff9cf2', fx: [['lightRays', { color: '#fff4fb', color2: '#ffd86b', intensity: 0.55 }], ['magicalParticles', { color: '#ffd6f5', color2: '#ffd86b' }]], pr: ['floating'] }), ['valentines']),
  // ── Flowers and Nature
  G('blue-rose', 'Blue Rose', 'flowers', 20, 'common', 'A single blue rose of light on a green stem, turning slowly.', L('blueRose', 'electricBlue', '#4fa8ff', '#39ff88', { env: 'neonNexus', bg: ['#061226', '#010307'], fx: [['floatingParticles', { color: '#9fd8ff', color2: '#39ff88' }]], pr: ['glowing'] }), ['valentines']),
  G('emerald-rose', 'Emerald Rose', 'flowers', 90, 'rare', 'An enchanted emerald rose that blooms forever under a glass dome.', L('emeraldRose', 'neonGreen', '#39ff88', '#c9f6ff', { env: 'darkLaboratory', fx: [['magicalParticles', { color: '#39ff88', color2: '#c9f6ff' }], ['glowOutline', { color: '#39ff88', intensity: 0.4 }]], pr: [] }), ['green-heart-appreciation']),
  G('butterfly', 'Butterfly', 'flowers', 35, 'uncommon', 'A luminous butterfly with pink-spotted wings that beat softly.', L('butterfly', 'electricBlue', '#5ff3ff', '#ff5cf2', { env: 'neonNexus', fx: [['floatingParticles', { color: '#ff9cf2', color2: '#5ff3ff' }]], pr: ['floating'], rot: [0, 35, 0] }), ['summer']),
  G('tree-of-life', 'Tree of Life', 'flowers', 180, 'epic', 'A golden tree with a glowing green canopy and roots of light.', L('treeOfLife', 'legendaryGold', '#e8c27a', '#39ff88', { env: 'legendaryArena', bg: ['#0f2410', '#020502'], rim: '#39ff88', fx: [['energyWaves', { color: '#39ff88', color2: '#ffcf5a' }], ['floatingParticles', { color: '#b8ff5a', color2: '#ffe7a0' }]], pr: [] }), ['green-heart-appreciation']),
  G('lotus', 'Lotus', 'flowers', 60, 'rare', 'A pale pink lotus opening on a lily pad of green light.', L('lotus', 'electricBlue', '#ff9cd8', '#1fae6a', { env: 'neonNexus', bg: ['#04201f', '#010606'], bloom: 0.55, scale: 1.05, cam: { position: [0, 2.25, 5], target: [0, 0.95, 0], fov: 38 }, fx: [['magicalParticles', { color: '#ffd6f5', color2: '#9ff3ff' }]], pr: [] }), ['summer']),
  G('moonlight', 'Moonlight', 'flowers', 75, 'rare', 'A crescent moon resting on a cloud, with stars that twinkle around it.', L('moonlight', 'frozenCrystal', '#e6f0ff', '#ffe7a0', { env: 'shadowRealm', bg: ['#0a0f2a', '#000000'], rim: '#9fb8ff', fx: [['floatingParticles', { color: '#ffffff', color2: '#ffe7a0' }]], pr: ['floating'] }), ['winter']),
  // ── Animals and Companions
  G('shadow-cat', 'Shadow Cat', 'animals', 15, 'uncommon', 'A violet shadow cat with green eyes, sitting under a crescent moon.', L('cat', 'darkVoid', '#8b5cff', '#39ff88', { env: 'shadowRealm', scale: 1, extras: [{ kind: 'moonlight', name: 'Moon', pos: [0.75, 0.25, -0.8], scale: 0.7, preset: 'frozenCrystal', color: '#d6e0ff', accent: '#ffe7a0' }], fx: [['mist', { color: '#8b5cff', color2: '#120624', intensity: 0.5 }]], pr: [] })),
  G('shadow-wolf', 'Shadow Wolf', 'animals', 120, 'rare', 'A shadow wolf howling from a rocky ledge as the storm breaks.', L('wolf', 'shadowPurple', '#7a5cff', '#2ee6ff', { env: 'electricStorm', scale: 0.78, pos: [0, 0.62, 0], extras: [{ kind: 'cliff', name: 'Rocky ledge', pos: [0, 0.19, 0], scale: 0.85, preset: 'darkVoid', color: '#4a3c80', accent: '#2ee6ff' }], fx: [['blueLightning', { count: 2 }], ['smoke', { intensity: 0.5 }]], pr: [] }), ['mythical-creatures']),
  G('phantom-raven', 'Phantom Raven', 'animals', 60, 'rare', 'A ghost-pale raven keeping watch beside a violet lantern.', L('raven', 'ghostlyWhite', '#cfe0ff', '#b45cff', { env: 'shadowRealm', extras: [{ kind: 'lantern', name: 'Lantern', pos: [0.75, -0.25, 0.25], scale: 1, preset: 'shadowPurple', color: '#b45cff', accent: '#ff9cf2' }], fx: [['smoke', { color: '#5a4a80', intensity: 0.45 }], ['magicalParticles', { color: '#b45cff', color2: '#cfe0ff' }]], pr: [] })),
  G('spirit-tiger', 'Spirit Tiger', 'animals', 180, 'epic', 'A prowling spirit tiger with white stripes of light and a silent roar.', L('tiger', 'electricBlue', '#7fd7ff', '#ffffff', { env: 'darkLaboratory', bg: ['#04202a', '#010406'], scale: 0.95, rot: [0, 35, 0], fx: [['energyWaves', { color: '#7fd7ff', color2: '#ffffff' }], ['floatingParticles', { color: '#c9f6ff' }]], pr: [] }), ['mythical-creatures']),
  G('phoenix', 'Phoenix', 'animals', 250, 'legendary', 'A phoenix reborn in blue fire, rising from a nest of embers.', L('phoenix', 'electricBlue', '#5fd0ff', '#ffffff', { env: 'electricStorm', scale: 0.62, pos: [0, 0.34, 0], extras: [{ kind: 'nest', name: 'Ember nest', pos: [0, 0.19, 0], scale: 0.75, preset: 'infernoEnergy', color: '#c98a4a', accent: '#5fd0ff' }], fx: [['blueFlames', { color: '#5fd0ff', color2: '#1f3dff', intensity: 0.7 }], ['sparks', { color: '#c9f6ff', color2: '#5fd0ff' }]], pr: ['floating'] }), ['mythical-creatures']),
  G('nexus-dragon', 'Nexus Dragon', 'animals', 600, 'exclusive', 'The neon-green guardian of the Nexus, wings spread over a crystal hoard.', L('dragon', 'neonGreen', '#39ff88', '#2ee6ff', { env: 'neonNexus', scale: 0.58, rot: [0, 35, 0], extras: [{ kind: 'crystalCluster', name: 'Crystal hoard', pos: [0, 0.19, 0.35], scale: 0.9, preset: 'frozenCrystal', color: '#2ee6ff', accent: '#39ff88' }], cam: { position: [0, 1.7, 6], target: [0, 1.05, 0], fov: 40 }, fx: [['greenLightning', { count: 3 }], ['energyRings', { color: '#39ff88', color2: '#2ee6ff' }]], pr: [] }), ['mythical-creatures', 'vip-legendary']),
  // ── Royalty and Luxury
  G('emerald-crown', 'Emerald Crown', 'royal', 220, 'epic', 'A golden crown set with emeralds, turning in the arena light.', L('crown', 'legendaryGold', '#ffcf5a', '#39ff88', { env: 'legendaryArena', scale: 1.15, fx: [['lightRays', { color: '#ffe7a0', color2: '#39ff88' }], ['sparks', { color: '#fff1c4', color2: '#39ff88', intensity: 0.5 }]], pr: ['floating'] })),
  G('blue-diamond', 'Blue Diamond', 'royal', 300, 'legendary', 'A brilliant-cut blue diamond throwing sparkles of light.', L('blueDiamond', 'frozenCrystal', '#5fb8ff', '#ffffff', { env: 'frozenDimension', bg: ['#0b2a55', '#020814'], fx: [['lightRays', { color: '#9fd8ff', color2: '#5fb8ff' }], ['magicalParticles', { color: '#ffffff', color2: '#5fb8ff' }]], pr: ['floating'] }), ['vip-legendary']),
  G('treasure-chest', 'Treasure Chest', 'royal', 150, 'epic', 'An open treasure chest overflowing with gold coins and gems.', L('treasureChest', 'legendaryGold', '#c8913a', '#ffe07a', { env: 'legendaryArena', fx: [['sparks', { color: '#ffe07a', color2: '#ffcf5a' }], ['floatingParticles', { color: '#ffe7a0' }]], pr: [] })),
  G('champion-trophy', 'Champion Trophy', 'royal', 100, 'rare', 'A gleaming champion’s cup with a star on top. For the winners.', L('trophy', 'legendaryGold', '#ffd84a', '#2ee6ff', { env: 'legendaryArena', fx: [['lightRays', { color: '#ffe7a0', color2: '#2ee6ff' }], ['energyExplosion', { color: '#ffd84a', color2: '#2ee6ff', intensity: 0.5 }]], pr: ['legendaryEntrance'] })),
  G('emerald', 'Emerald', 'royal', 80, 'rare', 'An emerald-cut gem of pure green light with a ring of tiny stones.', L('emerald', 'neonGreen', '#2bff9a', '#c9f6ff', { env: 'neonNexus', fx: [['glowOutline', { color: '#2bff9a', intensity: 0.5 }], ['floatingParticles', { color: '#2bff9a', color2: '#c9f6ff' }]], pr: ['floating'] })),
  G('royal-throne', 'Royal Throne', 'royal', 400, 'legendary', 'A violet throne with golden cushions, waiting for its ruler.', L('throne', 'shadowPurple', '#b45cff', '#ffcf5a', { env: 'shadowRealm', bg: ['#22082e', '#020005'], rim: '#ffcf5a', fx: [['lightRays', { color: '#d9a8ff', color2: '#ffcf5a' }], ['magicalParticles', { color: '#ffcf5a', color2: '#b45cff' }]], pr: [] }), ['vip-legendary']),
  // ── Music and Entertainment
  G('electric-guitar', 'Electric Guitar', 'music', 70, 'rare', 'An electric guitar crackling with blue lightning. Rock on.', L('guitar', 'electricBlue', '#2ee6ff', '#39ff88', { env: 'electricStorm', fx: [['blueLightning', { count: 2, intensity: 0.7 }], ['sparks', { color: '#9fd8ff', color2: '#39ff88' }]], pr: [] })),
  G('headphones', 'Headphones', 'music', 30, 'uncommon', 'Neon headphones pulsing to the beat with waves of sound.', L('headphones', 'neonGreen', '#39ff88', '#2ee6ff', { env: 'neonNexus', scale: 1.1, fx: [['energyWaves', { color: '#39ff88', color2: '#2ee6ff' }]], pr: ['floating'] })),
  G('music-note', 'Music Note', 'music', 10, 'common', 'A pair of pink music notes dancing in the air.', L('musicNote', 'shadowPurple', '#ff5cf2', '#2ee6ff', { env: 'darkLaboratory', bg: ['#26062a', '#050106'], rim: '#ff5cf2', fx: [['floatingParticles', { color: '#ff9cf2', color2: '#2ee6ff' }]], pr: ['floating'] })),
  G('microphone', 'Microphone', 'music', 45, 'uncommon', 'A vintage stage microphone in the spotlight.', L('microphone', 'ghostlyWhite', '#e8f3ff', '#ffcf5a', { env: 'legendaryArena', fx: [['lightRays', { color: '#fff1c4', color2: '#ffcf5a', intensity: 0.7 }], ['sparks', { color: '#fff1c4', intensity: 0.4 }]], pr: [] })),
  G('disco-ball', 'Disco Ball', 'music', 55, 'rare', 'A mirrored disco ball spinning beams of light across the room.', L('discoBall', 'frozenCrystal', '#e6f6ff', '#ff5cf2', { env: 'neonNexus', bg: ['#2a0626', '#030006'], rim: '#ff5cf2', fx: [['lightRays', { color: '#ff9cf2', color2: '#2ee6ff' }], ['magicalParticles', { color: '#ff5cf2', color2: '#2ee6ff' }]], pr: [] })),
  G('legendary-record', 'Legendary Record', 'music', 350, 'legendary', 'A solid-gold record spinning on a blue turntable. A true classic.', L('record', 'legendaryGold', '#ffcf5a', '#2ee6ff', { env: 'legendaryArena', scale: 0.85, rot: [0, 25, 0], cam: { position: [0, 2.35, 5.2], target: [0, 0.9, 0], fov: 38 }, fx: [['energyRings', { color: '#ffcf5a', color2: '#2ee6ff' }], ['sparks', { color: '#fff1c4', color2: '#ffcf5a' }]], pr: [] }), ['vip-legendary']),
  // ── Dark Fantasy and Supernatural
  G('grim-reaper', 'Grim Reaper', 'shadow', 220, 'epic', 'A void-dark reaper stepping out of a portal of green lightning.', L('reaper', 'darkVoid', '#6b3cff', '#39ff88', { env: 'shadowRealm', scale: 0.82, pos: [0, 0.3, 0.2], extras: [{ kind: 'shadowPortal', name: 'Portal gate', pos: [0, 0.19, -0.9], scale: 1.05, preset: 'darkVoid', color: '#4a2a8a', accent: '#39ff88' }], fx: [['greenLightning', { count: 2 }], ['smoke', { color: '#2a1a40', intensity: 0.5 }]], pr: [] }), ['halloween']),
  G('flaming-skull', 'Flaming Skull', 'shadow', 90, 'rare', 'A ghost-white skull crowned with green fire, its jaw chattering.', L('flamingSkull', 'ghostlyWhite', '#e8e8ff', '#39ff88', { env: 'shadowRealm', rim: '#39ff88', fx: [['blueFlames', { color: '#39ff88', color2: '#0a6b3a', intensity: 0.6 }], ['sparks', { color: '#b8ff5a', color2: '#39ff88' }]], pr: [] }), ['halloween']),
  G('phantom', 'Phantom', 'shadow', 50, 'uncommon', 'A floating phantom with glowing eyes, drifting through the mist.', L('phantom', 'ghostlyWhite', '#dfe9ff', '#2ee6ff', { env: 'shadowRealm', fx: [['mist', { intensity: 0.7 }], ['floatingParticles', { color: '#dfe9ff' }]], pr: [] }), ['halloween']),
  G('shadow-portal', 'Shadow Portal', 'shadow', 160, 'epic', 'An ancient stone gate with a spiralling vortex at its heart.', L('shadowPortal', 'darkVoid', '#8b5cff', '#2ee6ff', { env: 'shadowRealm', fx: [['energyWaves', { color: '#8b5cff', color2: '#2ee6ff' }], ['smoke', { intensity: 0.4 }]], pr: [] }), ['halloween']),
  G('soul-scythe', 'Soul Scythe', 'shadow', 130, 'epic', 'A reaper’s scythe with a skull at its heart, crackling with green energy.', L('soulScythe', 'shadowPurple', '#b45cff', '#39ff88', { env: 'shadowRealm', fx: [['greenLightning', { count: 2, intensity: 0.6 }], ['mist', { color: '#b45cff', intensity: 0.5 }]], pr: ['floating'] })),
  G('mystic-orb', 'Mystic Orb', 'shadow', 70, 'rare', 'A fortune-teller’s orb held in a claw, with a crystal core inside.', L('mysticOrb', 'shadowPurple', '#9b6bff', '#2ee6ff', { env: 'darkLaboratory', bg: ['#16082a', '#020106'], fx: [['magicalParticles', { color: '#9b6bff', color2: '#2ee6ff' }], ['energyRings', { color: '#9b6bff', color2: '#2ee6ff', count: 2 }]], pr: [] })),
  // ── Celebrations and Everyday Gifts
  G('birthday-cake', 'Birthday Cake', 'birthday', 40, 'uncommon', 'A three-tier birthday cake with pink frosting and flickering candles.', L('birthdayCake', 'ghostlyWhite', '#fff0f6', '#ff5cf2', { env: 'neonNexus', bg: ['#2a0a1c', '#050103'], rim: '#ff5cf2', fx: [['sparks', { color: '#ffd27a', color2: '#ff5cf2' }], ['floatingParticles', { color: '#ffd6f5' }]], pr: [] }), ['birthday']),
  G('mystery-box', 'Mystery Box', 'birthday', 50, 'uncommon', 'A violet gift box tied with gold ribbon. Whatever could be inside?', L('mysteryBox', 'shadowPurple', '#b45cff', '#ffcf5a', { env: 'darkLaboratory', fx: [['magicalParticles', { color: '#ffcf5a', color2: '#b45cff' }], ['energyWaves', { color: '#b45cff', color2: '#ffcf5a' }]], pr: [] }), ['birthday']),
  G('balloons', 'Balloons', 'birthday', 15, 'common', 'Three pink party balloons bobbing on their strings.', L('balloons', 'infernoEnergy', '#ff5c8a', '#ffffff', { env: 'darkLaboratory', bg: ['#04202a', '#010406'], fx: [['floatingParticles', { color: '#ff9cbc', color2: '#ffffff' }]], pr: ['floating'] }), ['birthday']),
  G('lucky-clover', 'Lucky Clover', 'birthday', 20, 'common', 'A four-leaf clover for luck, with golden sparkles.', L('luckyClover', 'neonGreen', '#39ff88', '#b8ff5a', { env: 'neonNexus', fx: [['magicalParticles', { color: '#ffe07a', color2: '#39ff88' }]], pr: ['floating'] }), ['green-heart-appreciation']),
  G('shooting-star', 'Shooting Star', 'birthday', 35, 'uncommon', 'A golden shooting star streaking through the night. Make a wish.', L('shootingStar', 'legendaryGold', '#ffe07a', '#9fe8ff', { env: 'darkLaboratory', bg: ['#060a26', '#000002'], fx: [['floatingParticles', { color: '#ffffff', color2: '#9fe8ff' }], ['sparks', { color: '#ffe07a' }]], pr: ['floating'] }), ['christmas']),
  G('fireworks', 'Fireworks', 'birthday', 60, 'rare', 'A rack of fireworks bursting into stars of orange and blue.', L('fireworks', 'infernoEnergy', '#ff8a2a', '#2ee6ff', { env: 'darkLaboratory', bg: ['#0a0a2a', '#000002'], fx: [['energyExplosion', { color: '#ff8a2a', color2: '#2ee6ff', intensity: 0.6 }], ['sparks', { color: '#ffd27a', color2: '#2ee6ff' }]], pr: [] }), ['birthday']),
  // ── Elements and Energy
  G('lightning', 'Lightning', 'lightning', 25, 'uncommon', 'A storm cloud striking a bolt of pure electric blue.', L('lightning', 'electricBlue', '#9fd8ff', '#5a6a80', { env: 'electricStorm', fx: [['blueLightning', { count: 3 }]], pr: [] })),
  G('green-flame', 'Green Flame', 'lightning', 45, 'uncommon', 'An iron brazier burning with eerie green fire.', L('greenFlame', 'neonGreen', '#39ff88', '#8a95a8', { env: 'shadowRealm', bg: ['#04200e', '#000301'], rim: '#39ff88', fx: [['sparks', { color: '#b8ff5a', color2: '#39ff88' }]], pr: [] })),
  G('water-spirit', 'Water Spirit', 'lightning', 110, 'rare', 'A spiralling spirit of water rising from a splash, droplets orbiting.', L('waterSpirit', 'frozenCrystal', '#5fd0ff', '#c9f6ff', { env: 'neonNexus', bg: ['#03203a', '#00040a'], fx: [['mist', { color: '#5fd0ff', color2: '#03203a', intensity: 0.5 }], ['floatingParticles', { color: '#c9f6ff', color2: '#5fd0ff' }]], pr: [] }), ['summer']),
  G('ice-crystal', 'Ice Crystal', 'lightning', 85, 'rare', 'A cluster of hexagonal ice crystals glittering with frost.', L('iceCrystal', 'frozenCrystal', '#c9f6ff', '#6fb7ff', { env: 'frozenDimension', fx: [['floatingParticles', { color: '#ffffff', color2: '#c9f6ff' }]], pr: [] }), ['winter']),
  G('galaxy-orb', 'Galaxy Orb', 'lightning', 240, 'legendary', 'A whole spiral galaxy turning inside a ringed orb.', L('galaxyOrb', 'darkVoid', '#6b3cff', '#ff9cf2', { env: 'shadowRealm', bg: ['#0e0626', '#000000'], fx: [['magicalParticles', { color: '#ff9cf2', color2: '#9fd8ff' }], ['energyRings', { color: '#6b3cff', color2: '#ff9cf2', count: 2 }]], pr: ['floating'] })),
  G('nexus-energy', 'Nexus Energy', 'lightning', 320, 'legendary', 'A tesseract of folding Nexus energy, cubes within cubes.', L('nexusEnergy', 'electricBlue', '#2ee6ff', '#39ff88', { env: 'neonNexus', fx: [['energyRings', { color: '#2ee6ff', color2: '#39ff88' }], ['blueLightning', { count: 2, intensity: 0.6 }]], pr: ['floating'] }), ['vip-legendary']),
  // ── Seasonal Collections
  G('jack-o-lantern', 'Jack-o’-Lantern', 'holiday', 30, 'uncommon', 'A carved pumpkin with a fiery grin, glowing from within.', L('jackOLantern', 'infernoEnergy', '#ff8a2a', '#ffd27a', { env: 'infernoChamber', fx: [['smoke', { color: '#3a2010', intensity: 0.5 }], ['sparks', { color: '#ffd27a', color2: '#ff6a1a' }]], pr: [] }), ['halloween']),
  G('witch-hat', 'Witch’s Hat', 'holiday', 40, 'uncommon', 'A crooked witch’s hat with a green buckle, trailing magic.', L('witchHat', 'darkVoid', '#6b3cff', '#39ff88', { env: 'shadowRealm', fx: [['mist', { color: '#39ff88', color2: '#0a2a10', intensity: 0.45 }], ['magicalParticles', { color: '#39ff88', color2: '#b45cff' }]], pr: ['floating'] }), ['halloween']),
  G('christmas-tree', 'Christmas Tree', 'holiday', 50, 'uncommon', 'A twinkling Christmas tree with golden lights and a star on top.', L('christmasTree', 'neonGreen', '#39ff88', '#ffcf5a', { env: 'frozenDimension', fx: [['floatingParticles', { color: '#ffffff' }], ['lightRays', { color: '#ffe7a0', color2: '#ffcf5a', intensity: 0.45 }]], pr: [] }), ['christmas', 'winter']),
  G('ornament', 'Ornament', 'holiday', 25, 'common', 'A ruby Christmas bauble with gold bands and tiny stars.', L('ornament', 'infernoEnergy', '#ff3d5a', '#ffcf5a', { env: 'frozenDimension', fx: [['magicalParticles', { color: '#ffcf5a', color2: '#ffffff' }]], pr: [] }), ['christmas']),
  G('cupids-arrow', 'Cupid’s Arrow', 'holiday', 45, 'rare', 'A heart struck clean through by Cupid’s golden arrow.', L('cupidArrow', 'shadowPurple', '#ff4d8d', '#ffcf5a', { env: 'darkLaboratory', bg: ['#2a0614', '#050102'], rim: '#ff4d8d', fx: [['magicalParticles', { color: '#ff9cbc', color2: '#ffcf5a' }], ['glowOutline', { color: '#ff4d8d', intensity: 0.45 }]], pr: ['floating'] }), ['valentines']),
  G('love-letter', 'Love Letter', 'holiday', 20, 'common', 'A love letter sealed with a heart, opening to let little hearts out.', L('loveLetter', 'ghostlyWhite', '#fff0f6', '#ff3d6e', { env: 'neonNexus', bg: ['#2a0a18', '#050102'], fx: [['floatingParticles', { color: '#ff9cbc', color2: '#ffffff' }]], pr: ['floating'] }), ['valentines']),
  G('party-hat', 'Party Hat', 'holiday', 15, 'common', 'A striped party hat with a fluffy pom-pom on top.', L('partyHat', 'electricBlue', '#2ee6ff', '#ffcf5a', { env: 'neonNexus', fx: [['sparks', { color: '#ffcf5a', color2: '#ff5cf2' }]], pr: [] }), ['birthday']),
  G('party-popper', 'Party Popper', 'holiday', 25, 'common', 'A party popper bursting with curly streamers and confetti.', L('partyPopper', 'legendaryGold', '#ffcf5a', '#ff5cf2', { env: 'darkLaboratory', fx: [['energyExplosion', { color: '#ff5cf2', color2: '#ffcf5a', intensity: 0.45 }]], pr: [] }), ['birthday']),
  G('snowflake', 'Snowflake', 'holiday', 20, 'common', 'A perfect six-armed snowflake turning in the frosty air.', L('snowflake', 'frozenCrystal', '#e6f6ff', '#9fe8ff', { env: 'frozenDimension', fx: [['floatingParticles', { color: '#ffffff', color2: '#c9f6ff' }]], pr: ['floating'] }), ['winter']),
  G('snow-globe', 'Snow Globe', 'holiday', 65, 'rare', 'A snow globe with a tiny village inside, snow drifting down.', L('snowGlobe', 'frozenCrystal', '#c9f6ff', '#ffcf5a', { env: 'frozenDimension', bg: ['#5a6f9a', '#101a30'], fx: [['magicalParticles', { color: '#ffffff', color2: '#ffcf5a' }]], pr: [] }), ['winter', 'christmas']),
  G('summer-sun', 'Summer Sun', 'holiday', 35, 'uncommon', 'A grinning summer sun in shades, its rays turning in the heat.', L('sun', 'legendaryGold', '#ffd84a', '#ff8a2a', { env: 'legendaryArena', bg: ['#3a1a04', '#0a0300'], fx: [['lightRays', { color: '#ffe7a0', color2: '#ff8a2a' }], ['sparks', { color: '#ffd84a', color2: '#ff8a2a', intensity: 0.4 }]], pr: [] }), ['summer']),
  G('seashell', 'Seashell', 'holiday', 30, 'uncommon', 'A spiral seashell holding a glowing pearl, washed by sea mist.', L('seashell', 'ghostlyWhite', '#ffd6e8', '#ffffff', { env: 'neonNexus', bg: ['#032a2a', '#000606'], scale: 1.1, fx: [['mist', { color: '#5ff3e0', color2: '#032a2a', intensity: 0.45 }], ['floatingParticles', { color: '#c9fff6' }]], pr: [] }), ['summer']),
  // ── Legendary and Exclusive Collections
  G('vip-pass', 'VIP Pass', 'legendary', 1000, 'exclusive', 'A black-and-gold VIP pass with a jewel inset. Doors open.', L('vipPass', 'darkVoid', '#3a2a6b', '#ffcf5a', { env: 'legendaryArena', scale: 1.15, fx: [['lightRays', { color: '#ffe7a0', color2: '#ffcf5a' }], ['sparks', { color: '#fff1c4', color2: '#ffcf5a' }]], pr: ['floating'] }), ['vip-legendary']),
  G('sword-in-the-stone', 'Sword in the Stone', 'legendary', 750, 'exclusive', 'A legendary sword in the stone, its golden hilt glowing. Only the worthy may draw it.', L('excalibur', 'frozenCrystal', '#c9d6e8', '#ffcf5a', { env: 'legendaryArena', fx: [['lightRays', { color: '#fff1c4', color2: '#ffcf5a' }], ['energyRings', { color: '#ffcf5a', color2: '#c9d6e8', count: 2 }]], pr: ['legendaryEntrance'] }), ['vip-legendary']),
  G('celestial-unicorn', 'Celestial Unicorn', 'legendary', 450, 'legendary', 'A pale celestial unicorn with a spiral horn and a mane of pink light.', L('unicorn', 'ghostlyWhite', '#f2e8ff', '#ff9cf2', { env: 'darkLaboratory', bg: ['#1a0a2e', '#030106'], rim: '#ff9cf2', rot: [0, 40, 0], fx: [['magicalParticles', { color: '#ff9cf2', color2: '#9fd8ff' }], ['lightRays', { color: '#f2e8ff', color2: '#ff9cf2', intensity: 0.5 }]], pr: [] }), ['mythical-creatures']),
  G('abyssal-kraken', 'Abyssal Kraken', 'legendary', 520, 'legendary', 'A kraken rising from the abyss, tentacles curling in deep-sea light.', L('kraken', 'electricBlue', '#1fd1c1', '#b45cff', { env: 'shadowRealm', bg: ['#021a26', '#000204'], rim: '#1fd1c1', scale: 0.85, pos: [0, 0.05, 0], fx: [['energyWaves', { color: '#1fd1c1', color2: '#b45cff' }], ['smoke', { color: '#0a3a40', intensity: 0.5 }]], pr: [] }), ['mythical-creatures']),
  G('green-heart-bouquet', 'Green Heart Bouquet', 'legendary', 60, 'rare', 'A bouquet of green hearts in a crystal vase. Thank you, from the heart.', L('greenHeartBouquet', 'neonGreen', '#39ff88', '#c9f6ff', { env: 'neonNexus', fx: [['magicalParticles', { color: '#39ff88', color2: '#c9f6ff' }]], pr: [] }), ['green-heart-appreciation']),
  G('gratitude-medal', 'Gratitude Medal', 'legendary', 35, 'uncommon', 'A gold medal with a green heart, for someone who made a difference.', L('gratitudeMedal', 'legendaryGold', '#ffcf5a', '#39ff88', { env: 'legendaryArena', bg: ['#0f2410', '#020502'], fx: [['sparks', { color: '#fff1c4', color2: '#39ff88' }], ['lightRays', { color: '#ffe7a0', color2: '#39ff88', intensity: 0.5 }]], pr: [] }), ['green-heart-appreciation']),
];

export const universeBySku = (sku) => GIFT_UNIVERSE.find((g) => g.sku === sku) ?? null;
/** The gift's distinct artwork (a rendered still of its own 3D scene). */
export const universeArtwork = (sku) => `/img/gifts3d/${sku}.webp`;
/** The same gift cut out on a transparent background: the picture its 2D holographic version projects. */
export const universeCutout = (sku) => `/img/gifts3d/holo/${sku}.webp`;

const mat = (preset, color, accent, over = {}) => ({ ...defaultMaterial(preset), color, accent, ...over });

/** Build the gift's 3D scene from its look. */
export function universeScene(g) {
  const k = g.look;
  const env = environmentFromPreset(k.env ?? 'darkLaboratory');
  if (k.env === 'frozenDimension') {
    // a night-time frozen dimension: the daylight preset would wash out white and ice holograms
    env.background = { type: 'gradient', color: '#123a63', color2: '#020812' };
    env.fog = { ...env.fog, color: '#0b2238' };
    env.floor = { ...env.floor, color: '#0d2540' };
  }
  if (k.bg) env.background = { type: 'gradient', color: k.bg[0], color2: k.bg[1] };
  if (k.bloom !== undefined) env.bloom = k.bloom;
  const lights = lightsFromPreset(k.env ?? 'darkLaboratory');
  if (k.rim) for (const l of lights) if (l.type === 'rim') l.color = k.rim;
  const s = k.scale ?? 0.85;
  const objects = [
    defaultObject('primitive', { id: 'ob_platform', name: 'Hologram platform', primitive: { kind: 'platform' }, castShadow: false, material: mat(k.preset, k.color, k.accent, { glow: 1.1 }) }),
    defaultObject('creature', { id: 'ob_gift', name: g.name, creature: { kind: k.kind, motion: 1, speed: 1 }, position: k.pos ?? [0, 0.19, 0], rotation: k.rot ?? [0, 20, 0], scale: [s, s, s], material: mat(k.preset, k.color, k.accent) }),
    ...(k.extras ?? []).map((x, i) => defaultObject('creature', { id: `ob_extra${i + 1}`, name: x.name, creature: { kind: x.kind, motion: 1, speed: 1 }, position: x.pos, rotation: x.rot ?? [0, 0, 0], scale: [x.scale, x.scale, x.scale], material: mat(x.preset, x.color, x.accent) })),
  ];
  return normalizeScene({
    objects, lights, environment: env,
    effects: (k.fx ?? []).map(([type, o], i) => defaultEffect(type, { id: `fx_${i + 1}`, seed: 5000 + i * 17 + g.sku.length * 31, ...o })),
    camera: { position: k.cam?.position ?? [0, 1.55, 5.4], target: k.cam?.target ?? [0, 1.05, 0], fov: k.cam?.fov ?? 38 },
    timeline: { mode: 'simple', duration: k.duration ?? 4000, fps: 30, loop: true, poster: 0.55, presets: (k.pr ?? []).map((id) => ({ id, speed: 1, intensity: 0.6 })), tracks: [] },
  });
}
const wrap = (sku, scene, source) => normalizeDoc({ kind: '3d', scene, width: 1024, height: 1024, background: { type: 'transparent' }, layers: [], animation: { mode: 'simple', duration: scene.timeline.duration, loop: true }, meta: { source, templateSku: sku } });
/** The pristine 3D document of a universe gift (a fresh copy every call). */
export function universeDoc(sku) {
  const g = universeBySku(sku);
  return g ? wrap(sku, universeScene(g), 'universe') : null;
}
/** A 2D holographic presentation of the same gift: its artwork projected as a holographic image. */
export function universe2dDoc(sku) {
  const g = universeBySku(sku);
  if (!g) return null;
  const sc = universeScene(g);
  sc.objects = [sc.objects[0], defaultObject('image', { id: 'ob_art', name: `${g.name} artwork`, position: [0, 0.22, 0], image: { src: universeCutout(sku), width: 2.1, height: 2.1, depth: 0.08, slices: 3 }, material: mat(g.look.preset, g.look.color, g.look.accent, { opacity: 0.9, glow: 0.5, wireframe: 0, scanlines: 0.3 }) })];
  return wrap(sku, normalizeScene(sc), 'universe-2d');
}
