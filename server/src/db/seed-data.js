// Demo content for the standalone studio. All accounts are TEST accounts.
export const DEMO_PASSWORD = 'nexus123';

export const FOUNDERS_CATEGORY = { id: 'founders', name: "Founder's Collection", description: 'Six original gifts from the founding of the studio. Limited editions, each with a signature reveal.', accent: '#5ff3ff', icon: 'gem' };

export const CATEGORIES = [
  FOUNDERS_CATEGORY,
  { id: 'hearts', name: 'Hearts and Appreciation', description: 'Say thank you, I care, and everything in between.', accent: '#ff4d8d', icon: 'heart' },
  { id: 'flowers', name: 'Flowers', description: 'Luminous blooms that never wilt.', accent: '#ff7ad9', icon: 'rose' },
  { id: 'animals', name: 'Animals', description: 'Companions from across the Nexus.', accent: '#ffb02e', icon: 'paw' },
  { id: 'shadow', name: 'Shadow Collection', description: 'Born in the dark between worlds.', accent: '#8b5cff', icon: 'raven' },
  { id: 'lightning', name: 'Lightning Collection', description: 'Raw electric-blue power.', accent: '#2ee6ff', icon: 'bolt' },
  { id: 'birthday', name: 'Birthday Collection', description: 'Make their day unforgettable.', accent: '#ffd84a', icon: 'cake' },
  { id: 'holiday', name: 'Holiday Collection', description: 'Seasonal treasures for every celebration.', accent: '#39ff88', icon: 'tree' },
  { id: 'royal', name: 'Royal Collection', description: 'Regalia fit for Nexus nobility.', accent: '#f5c542', icon: 'crown' },
  { id: 'legendary', name: 'Legendary Collection', description: 'Mythical beings summoned in full-screen glory.', accent: '#ff3df2', icon: 'dragon' },
  { id: 'mystery', name: 'Mystery Gifts', description: 'Who knows what waits inside? Revealed on delivery.', accent: '#9fb3c8', icon: 'question' },
];

const fx = {
  fly: (o = {}) => ({ type: 'fly', ...o }),
  particles: (o = {}) => ({ type: 'particles', ...o }),
  lightning: (o = {}) => ({ type: 'lightning', ...o }),
  energy: (o = {}) => ({ type: 'energy', ...o }),
  flames: (o = {}) => ({ type: 'flames', ...o }),
  box: (o = {}) => ({ type: 'boxExplode', ...o }),
  hearts: (o = {}) => ({ type: 'hearts', ...o }),
  flowers: (o = {}) => ({ type: 'flowers', ...o }),
  legendary: (o = {}) => ({ type: 'legendary', ...o }),
  reveal: (o = {}) => ({ type: 'reveal', ...o }),
};

// [sku, name, description, price, rarity, category, art, effects, extra]
export const FOUNDERS_SKUS = ['founders-sigil', 'first-light', 'nexus-keystone', 'shadow-founders-crown', 'genesis-storm', 'the-first-flame'];

export const GIFTS = [
  // Founder's Collection — limited editions (500 each)
  ['founders-sigil', "Founder's Sigil", 'The mark of the first builders, etched in living light.', 750, 'rare', 'founders', { icon: 'shield', primary: '#5ff3ff', secondary: '#39ff88', glow: '#2ee6ff', frame: 'shield' }, [fx.energy({ color: '#5ff3ff', rings: 2 }), fx.fly({ path: 'straight', from: 'bottom', size: 1.3, trailColor: '#5ff3ff' }), fx.particles({ color: '#5ff3ff', color2: '#39ff88', count: 60 })], { availability: 'limited', stock: 500 }],
  ['first-light', 'First Light', 'The first spark that ever crossed the Nexus.', 450, 'rare', 'founders', { icon: 'star', primary: '#ffffff', secondary: '#5ff3ff', glow: '#bff9ff', frame: 'circle' }, [fx.fly({ path: 'spiral', size: 1.2, trailColor: '#bff9ff' }), fx.particles({ color: '#ffffff', color2: '#5ff3ff', count: 70, spread: 1.4 })], { availability: 'limited', stock: 500 }],
  ['nexus-keystone', 'Nexus Keystone', 'The crystal that holds the whole network together.', 1500, 'epic', 'founders', { icon: 'gem', primary: '#5ff3ff', secondary: '#8b5cff', glow: '#5ff3ff', frame: 'hex' }, [fx.energy({ color: '#8b5cff', rings: 3, orbiters: 16 }), fx.lightning({ bolts: 3, color: '#5ff3ff', flash: false }), fx.fly({ path: 'arc', size: 1.4, trailColor: '#8b5cff' }), fx.particles({ color: '#5ff3ff', color2: '#8b5cff', count: 80 })], { availability: 'limited', stock: 500, duration: 3800 }],
  ['shadow-founders-crown', "Shadow Founder's Crown", 'Obsidian and lightning, worn by the first of the Nexus.', 3500, 'legendary', 'founders', { icon: 'crown', primary: '#5ff3ff', secondary: '#1b1f3a', glow: '#2ee6ff', frame: 'diamond', background: '#03050c' }, [fx.reveal({ title: 'name', rayColor: '#5ff3ff', hold: 1600 }), fx.legendary({ aura: '#5ff3ff', beams: 12 }), fx.particles({ color: '#5ff3ff', color2: '#ffffff', count: 90 })], { availability: 'limited', stock: 500, duration: 4800 }],
  ['genesis-storm', 'Genesis Storm', 'The storm the studio was born in. Blue lightning, green fire.', 5000, 'legendary', 'founders', { icon: 'stormOrb', primary: '#2ee6ff', secondary: '#39ff88', glow: '#2ee6ff', frame: 'diamond', background: '#020410' }, [fx.reveal({ rayColor: '#2ee6ff', hold: 1600 }), fx.lightning({ bolts: 6, thickness: 3 }), fx.flames({ color: '#b8ffd9', color2: '#39ff88', density: 60, height: 1.4 }), fx.particles({ color: '#2ee6ff', color2: '#39ff88', count: 100 })], { availability: 'limited', stock: 500, duration: 5000 }],
  ['the-first-flame', 'The First Flame', 'The original fire of the Nexus. Only five hundred will ever exist.', 9000, 'mythic', 'founders', { icon: 'flame', primary: '#5ff3ff', secondary: '#39ff88', glow: '#5ff3ff', frame: 'diamond', background: '#020410' }, [fx.reveal({ rayColor: '#5ff3ff', hold: 2200 }), fx.legendary({ aura: '#5ff3ff', beams: 18, scale: 1.8 }), fx.flames({ color: '#d9fdff', color2: '#2ee6ff', density: 80, height: 1.8 }), fx.lightning({ bolts: 4, flash: false }), fx.particles({ color: '#5ff3ff', color2: '#ffffff', count: 120 })], { availability: 'limited', stock: 500, duration: 5600 }],
  // Hearts & Appreciation
  ['spark-heart', 'Spark Heart', 'A tiny heart that crackles with warmth.', 10, 'common', 'hearts', { icon: 'heart', primary: '#ff4d8d', secondary: '#ff9ccf', glow: '#ff4d8d' }, [fx.fly({ trailColor: '#ff4d8d' }), fx.hearts({ count: 10 })]],
  ['gratitude-star', 'Gratitude Star', 'For the people who light up your feed.', 25, 'common', 'hearts', { icon: 'star', primary: '#ffe066', secondary: '#ff9ccf', glow: '#ffd84a' }, [fx.fly({ path: 'spiral', trailColor: '#ffe066' }), fx.particles({ color: '#ffe066', color2: '#ffffff', count: 40 })]],
  ['twin-flame-hearts', 'Twin Flame Hearts', 'Two hearts burning as one.', 50, 'uncommon', 'hearts', { icon: 'twinHearts', primary: '#ff3d6e', secondary: '#ff9ccf', glow: '#ff6fa8', frame: 'hex' }, [fx.fly({ path: 'arc' }), fx.hearts({ count: 22, color: '#ff3d6e' }), fx.particles({ color: '#ff6fa8', count: 30 })]],
  ['eternal-heart', 'Eternal Heart', 'A heart forged in starlight that never fades.', 300, 'rare', 'hearts', { icon: 'sparkleHeart', primary: '#ff4d8d', secondary: '#b45cff', glow: '#ff4d8d', frame: 'diamond' }, [fx.energy({ color: '#ff4d8d', rings: 2 }), fx.fly({ path: 'spiral', size: 1.3, trailColor: '#ff4d8d' }), fx.hearts({ count: 36, size: 1.3 }), fx.particles({ color: '#ff4d8d', color2: '#b45cff', count: 90 })]],
  // Flowers
  ['moonlit-rose', 'Moonlit Rose', 'Picked under a silver Nexus moon.', 20, 'common', 'flowers', { icon: 'rose', primary: '#ff4d6d', secondary: '#ff9ccf', glow: '#ff4d6d' }, [fx.fly({ trailColor: '#ff4d6d' }), fx.flowers({ count: 4, color: '#ff4d6d' })]],
  ['neon-tulip', 'Neon Tulip', 'Glows bright green in the dark.', 40, 'uncommon', 'flowers', { icon: 'tulip', primary: '#39ff88', secondary: '#2ee6ff', glow: '#39ff88' }, [fx.fly({ path: 'bounce', trailColor: '#39ff88' }), fx.flowers({ count: 6, color: '#39ff88', color2: '#2ee6ff' }), fx.energy({ rings: 1, orbiters: 6 })]],
  ['spirit-lotus', 'Spirit Lotus', 'Blooms only for kindred spirits.', 250, 'rare', 'flowers', { icon: 'lotus', primary: '#ff7ad9', secondary: '#8fe8ff', glow: '#ff7ad9', frame: 'hex' }, [fx.flowers({ count: 12, color: '#ff7ad9', color2: '#8fe8ff', petals: 8 }), fx.fly({ path: 'arc', size: 1.2, trailColor: '#ff7ad9' }), fx.particles({ color: '#ff7ad9', color2: '#8fe8ff', count: 60 })]],
  ['everbloom-garden', 'Everbloom Garden', 'An entire enchanted garden, in one gift.', 800, 'epic', 'flowers', { icon: 'flower', primary: '#ff7ad9', secondary: '#ffe066', glow: '#ff7ad9', frame: 'diamond' }, [fx.flowers({ count: 26, petals: 7 }), fx.energy({ color: '#ff7ad9', rings: 3 }), fx.fly({ path: 'spiral', size: 1.4, trailColor: '#ffe066' }), fx.particles({ color: '#ff7ad9', color2: '#ffe066', count: 120 })]],
  // Animals
  ['nexus-kitten', 'Nexus Kitten', 'Purrs in binary. Very affectionate.', 30, 'common', 'animals', { icon: 'cat', primary: '#ffb02e', secondary: '#2ee6ff', glow: '#ffb02e' }, [fx.fly({ path: 'bounce', trailColor: '#ffb02e' }), fx.hearts({ count: 8, color: '#ffb02e' })]],
  ['spirit-butterfly', 'Spirit Butterfly', 'Carries wishes on luminous wings.', 60, 'uncommon', 'animals', { icon: 'butterfly', primary: '#2ee6ff', secondary: '#b45cff', glow: '#2ee6ff' }, [fx.fly({ path: 'spiral', trailColor: '#2ee6ff' }), fx.particles({ color: '#2ee6ff', color2: '#b45cff', count: 50, gravity: -0.02 })]],
  ['ember-fox', 'Ember Fox', 'A clever fox with a tail of embers.', 120, 'uncommon', 'animals', { icon: 'fox', primary: '#ff7a1f', secondary: '#ffd84a', glow: '#ff7a1f', frame: 'hex' }, [fx.fly({ path: 'arc', trailColor: '#ff7a1f' }), fx.particles({ color: '#ff7a1f', color2: '#ffd84a', count: 60 })]],
  ['starlight-owl', 'Starlight Owl', 'Watches over you through the night.', 200, 'rare', 'animals', { icon: 'owl', primary: '#8fe8ff', secondary: '#5a3dff', glow: '#8fe8ff', frame: 'shield' }, [fx.energy({ color: '#8fe8ff', rings: 2 }), fx.fly({ path: 'arc', size: 1.2, trailColor: '#8fe8ff' }), fx.particles({ color: '#8fe8ff', color2: '#ffffff', count: 70 })]],
  // Shadow
  ['void-mask', 'Void Mask', 'Wear the mystery of the in-between.', 90, 'uncommon', 'shadow', { icon: 'mask', primary: '#8b5cff', secondary: '#2ee6ff', glow: '#8b5cff', background: '#07040f' }, [fx.fly({ path: 'straight', from: 'left', trailColor: '#8b5cff' }), fx.particles({ color: '#8b5cff', color2: '#05060b', count: 50 })]],
  ['shadow-raven', 'Shadow Raven', 'A messenger from beyond the veil.', 150, 'rare', 'shadow', { icon: 'raven', primary: '#5a3dff', secondary: '#39ff88', glow: '#8b5cff', frame: 'hex', background: '#07040f' }, [fx.fly({ path: 'arc', from: 'right', size: 1.3, trailColor: '#8b5cff' }), fx.energy({ color: '#39ff88', rings: 1, orbiters: 10 }), fx.particles({ color: '#8b5cff', color2: '#39ff88', count: 60 })]],
  ['eye-of-the-nexus', 'Eye of the Nexus', 'It sees all connections at once.', 1200, 'epic', 'shadow', { icon: 'eye', primary: '#39ff88', secondary: '#5a3dff', glow: '#39ff88', frame: 'diamond', background: '#05040c' }, [fx.energy({ color: '#39ff88', rings: 4, orbiters: 24 }), fx.lightning({ bolts: 3, color: '#8b5cff' }), fx.fly({ path: 'straight', from: 'top', size: 1.4, trailColor: '#39ff88' }), fx.particles({ color: '#39ff88', color2: '#8b5cff', count: 100 })]],
  ['shadow-wolf-alpha', 'Shadow Wolf Alpha', 'The legendary alpha of the shadow pack rises.', 4000, 'legendary', 'shadow', { icon: 'wolf', primary: '#5a3dff', secondary: '#2ee6ff', glow: '#39ff88', frame: 'shield', background: '#05040c' }, [fx.reveal({ rayColor: '#39ff88' }), fx.legendary({ aura: '#39ff88', beams: 12 }), fx.energy({ color: '#39ff88', rings: 3 }), fx.lightning({ bolts: 5, color: '#4cc9ff' }), fx.particles({ color: '#39ff88', color2: '#2ee6ff', count: 140 })], { duration: 5600 }],
  // Lightning
  ['static-bolt', 'Static Bolt', 'A quick zap of appreciation.', 15, 'common', 'lightning', { icon: 'bolt', primary: '#4cc9ff', secondary: '#ffffff', glow: '#2ee6ff' }, [fx.lightning({ bolts: 2, flicker: 2, flash: false }), fx.fly({ path: 'straight', from: 'top' })]],
  ['storm-orb', 'Storm Orb', 'A captured thunderstorm in a sphere.', 180, 'rare', 'lightning', { icon: 'stormOrb', primary: '#ffffff', secondary: '#1f6bff', glow: '#2ee6ff', frame: 'hex' }, [fx.lightning({ bolts: 6 }), fx.energy({ color: '#2ee6ff', rings: 2 }), fx.fly({ path: 'spiral', size: 1.2 }), fx.particles({ color: '#4cc9ff', color2: '#ffffff', count: 80 })]],
  ['thunder-aegis', 'Thunder Aegis', 'A shield charged with ten thousand volts.', 600, 'epic', 'lightning', { icon: 'shield', primary: '#2ee6ff', secondary: '#1f6bff', glow: '#4cc9ff', frame: 'shield' }, [fx.lightning({ bolts: 9, thickness: 3.5, flicker: 4 }), fx.fly({ path: 'straight', from: 'bottom', size: 1.4 }), fx.particles({ color: '#4cc9ff', color2: '#ffffff', count: 110 })]],
  ['blue-inferno', 'Blue Inferno', 'Cold blue fire that burns without heat.', 900, 'epic', 'lightning', { icon: 'flame', primary: '#8fe8ff', secondary: '#1f6bff', glow: '#2ee6ff', frame: 'diamond' }, [fx.flames({ density: 70, height: 1.4 }), fx.lightning({ bolts: 3 }), fx.fly({ path: 'straight', from: 'bottom', size: 1.3 }), fx.particles({ color: '#8fe8ff', color2: '#1f6bff', count: 80, gravity: -0.03 })]],
  // Birthday
  ['party-balloons', 'Party Balloons', 'Pop! Happy birthday!', 20, 'common', 'birthday', { icon: 'balloon', primary: '#ff4d8d', secondary: '#2ee6ff', glow: '#ffd84a' }, [fx.fly({ path: 'straight', from: 'bottom' }), fx.particles({ color: '#ffd84a', color2: '#ff4d8d', count: 40 })]],
  ['birthday-wish-star', 'Birthday Wish Star', 'Make a wish — it might just come true.', 45, 'uncommon', 'birthday', { icon: 'star', primary: '#ffd84a', secondary: '#ff7a1f', glow: '#ffd84a', frame: 'hex' }, [fx.fly({ path: 'spiral', trailColor: '#ffd84a' }), fx.particles({ color: '#ffd84a', color2: '#ffffff', count: 70 })]],
  ['nexus-cake', 'Nexus Cake', 'Three layers of neon frosting.', 75, 'uncommon', 'birthday', { icon: 'cake', primary: '#ff7ad9', secondary: '#2ee6ff', glow: '#ffd84a' }, [fx.box({ ribbonColor: '#ffd84a', boxColor: '#2a1848' }), fx.particles({ color: '#ffd84a', color2: '#ff7ad9', count: 60 })]],
  ['surprise-box', 'Surprise Box', 'Shake it… then stand back.', 150, 'rare', 'birthday', { icon: 'giftbox', primary: '#2ee6ff', secondary: '#39ff88', glow: '#2ee6ff', frame: 'hex' }, [fx.box({ shards: 80 }), fx.lightning({ bolts: 2, flash: false }), fx.particles({ count: 100 })]],
  // Holiday
  ['frostflake', 'Frostflake', 'No two are ever alike.', 25, 'common', 'holiday', { icon: 'snowflake', primary: '#8fe8ff', secondary: '#ffffff', glow: '#8fe8ff' }, [fx.fly({ path: 'spiral', trailColor: '#8fe8ff' }), fx.particles({ color: '#ffffff', color2: '#8fe8ff', count: 60, gravity: 0.01 })]],
  ['lucky-clover', 'Lucky Clover', 'Four leaves of pure good fortune.', 35, 'common', 'holiday', { icon: 'clover', primary: '#39ff88', secondary: '#0fa968', glow: '#39ff88' }, [fx.fly({ path: 'bounce', trailColor: '#39ff88' }), fx.energy({ rings: 1, orbiters: 8 })]],
  ['hollow-pumpkin', 'Hollow Pumpkin', 'A grinning lantern from the Hollow Fields.', 60, 'uncommon', 'holiday', { icon: 'pumpkin', primary: '#ff7a1f', secondary: '#ffb02e', glow: '#ff7a1f' }, [fx.fly({ path: 'arc', trailColor: '#ff7a1f' }), fx.flames({ color: '#39ff88', color2: '#0fa968', density: 30, height: 0.8 })], { availability: 'seasonal' }],
  ['nexus-evergreen', 'Nexus Evergreen', 'Decorated with tiny lightning baubles.', 120, 'uncommon', 'holiday', { icon: 'tree', primary: '#39ff88', secondary: '#0fa968', glow: '#39ff88', frame: 'hex' }, [fx.fly({ path: 'straight', from: 'bottom', trailColor: '#39ff88' }), fx.particles({ color: '#ffd84a', color2: '#ff4d6d', count: 70 }), fx.energy({ rings: 1 })], { availability: 'seasonal' }],
  // Royal
  ['golden-chalice', 'Golden Chalice', 'Raise a toast to Nexus royalty.', 350, 'rare', 'royal', { icon: 'chalice', primary: '#ffe066', secondary: '#f5a623', glow: '#ffd84a', frame: 'shield' }, [fx.fly({ path: 'arc', size: 1.2, trailColor: '#ffd84a' }), fx.particles({ color: '#ffd84a', color2: '#ffffff', count: 90 })]],
  ['scepter-of-light', 'Scepter of Light', 'Command attention wherever you go.', 700, 'epic', 'royal', { icon: 'scepter', primary: '#ffe066', secondary: '#b45cff', glow: '#ffd84a', frame: 'diamond' }, [fx.energy({ color: '#ffd84a', rings: 3 }), fx.fly({ path: 'straight', from: 'top', size: 1.3, trailColor: '#ffd84a' }), fx.particles({ color: '#ffd84a', color2: '#b45cff', count: 100 })]],
  ['royal-crown', 'Royal Crown', 'For the undisputed ruler of the feed.', 1500, 'epic', 'royal', { icon: 'crown', primary: '#ffe066', secondary: '#f5a623', glow: '#ffd84a', frame: 'shield' }, [fx.reveal({ rayColor: '#ffd84a', hold: 1400 }), fx.fly({ path: 'straight', from: 'top', size: 1.5, trailColor: '#ffd84a' }), fx.particles({ color: '#ffd84a', color2: '#ffffff', count: 130 })], { duration: 4200 }],
  ['heart-of-the-realm', 'Heart of the Realm', 'The crown jewel. Only 50 were ever cut.', 2500, 'legendary', 'royal', { icon: 'gem', primary: '#ff3df2', secondary: '#2ee6ff', glow: '#ff3df2', frame: 'diamond' }, [fx.reveal({ rayColor: '#ff3df2' }), fx.legendary({ aura: '#ff3df2', beams: 14 }), fx.particles({ color: '#ff3df2', color2: '#2ee6ff', count: 140 })], { availability: 'limited', stock: 50, duration: 5000 }],
  // Legendary
  ['celestial-lion', 'Celestial Lion', 'Its mane is woven from solar flares.', 5000, 'legendary', 'legendary', { icon: 'lion', primary: '#ffb02e', secondary: '#ff4d1f', glow: '#ffb02e', frame: 'shield' }, [fx.reveal({ rayColor: '#ffb02e' }), fx.legendary({ aura: '#ffb02e', beams: 16 }), fx.flames({ color: '#ffe066', color2: '#ff4d1f', density: 50 }), fx.particles({ color: '#ffb02e', color2: '#ffffff', count: 150 })], { duration: 5800 }],
  ['phoenix-reborn', 'Phoenix Reborn', 'Rises from blue flame in a storm of light.', 6000, 'legendary', 'legendary', { icon: 'phoenix', primary: '#2ee6ff', secondary: '#ff7a1f', glow: '#2ee6ff', frame: 'diamond' }, [fx.reveal({ rayColor: '#2ee6ff' }), fx.flames({ density: 90, height: 1.8 }), fx.legendary({ aura: '#2ee6ff', beams: 14 }), fx.particles({ color: '#2ee6ff', color2: '#ff7a1f', count: 160, gravity: -0.03 })], { duration: 6000 }],
  ['starborn-unicorn', 'Starborn Unicorn', 'Its horn channels pure starlight. Limited to 25.', 7500, 'legendary', 'legendary', { icon: 'unicornHorn', primary: '#ffffff', secondary: '#ff7ad9', glow: '#b45cff', frame: 'shield' }, [fx.reveal({ rayColor: '#b45cff' }), fx.legendary({ aura: '#b45cff', beams: 18 }), fx.flowers({ count: 12, color: '#ff7ad9' }), fx.particles({ color: '#ffffff', color2: '#b45cff', count: 160 })], { availability: 'limited', stock: 25, duration: 6000 }],
  ['azure-storm-dragon', 'Azure Storm Dragon', 'The apex legend of the Nexus. Lightning made flesh.', 10000, 'mythic', 'legendary', { icon: 'dragon', primary: '#2ee6ff', secondary: '#39ff88', glow: '#2ee6ff', frame: 'diamond', background: '#020410' }, [fx.reveal({ rayColor: '#2ee6ff', hold: 2400 }), fx.legendary({ aura: '#2ee6ff', beams: 22, scale: 2 }), fx.lightning({ bolts: 10, thickness: 3.5, flicker: 5 }), fx.flames({ density: 80, height: 1.6 }), fx.energy({ color: '#39ff88', rings: 4, orbiters: 30 }), fx.particles({ color: '#2ee6ff', color2: '#39ff88', count: 200 })], { duration: 7000 }],
  // Mystery
  ['mystery-orb', 'Mystery Orb', 'Reveals a random common-to-rare gift.', 100, 'uncommon', 'mystery', { icon: 'question', primary: '#9fb3c8', secondary: '#2ee6ff', glow: '#9fb3c8', frame: 'hex' }, [fx.box({ boxColor: '#1b2133', ribbonColor: '#9fb3c8' }), fx.particles({ color: '#9fb3c8', color2: '#2ee6ff' })], { mystery: ['spark-heart', 'gratitude-star', 'moonlit-rose', 'neon-tulip', 'nexus-kitten', 'spirit-butterfly', 'ember-fox', 'static-bolt', 'storm-orb', 'shadow-raven', 'frostflake', 'lucky-clover', 'party-balloons'] }],
  ['shadow-cache', 'Shadow Cache', 'A sealed cache from the Shadow Collection.', 250, 'rare', 'mystery', { icon: 'giftbox', primary: '#5a3dff', secondary: '#39ff88', glow: '#8b5cff', frame: 'shield', background: '#07040f' }, [fx.box({ boxColor: '#120a24', ribbonColor: '#39ff88', shards: 60 }), fx.energy({ color: '#39ff88', rings: 2 }), fx.particles({ color: '#8b5cff', color2: '#39ff88' })], { mystery: ['void-mask', 'shadow-raven', 'eye-of-the-nexus', 'shadow-wolf-alpha'] }],
  ['crystal-oracle', 'Crystal Oracle', 'Gaze within: rare, epic… or legendary?', 500, 'epic', 'mystery', { icon: 'crystalBall', primary: '#b45cff', secondary: '#2ee6ff', glow: '#b45cff', frame: 'diamond' }, [fx.box({ boxColor: '#1a1030', ribbonColor: '#b45cff', shards: 70 }), fx.lightning({ bolts: 3, color: '#b45cff', flash: false }), fx.particles({ color: '#b45cff', color2: '#2ee6ff', count: 100 })], { mystery: ['eternal-heart', 'spirit-lotus', 'starlight-owl', 'storm-orb', 'golden-chalice', 'everbloom-garden', 'thunder-aegis', 'blue-inferno', 'scepter-of-light', 'royal-crown', 'celestial-lion'] }],
];

// [username, displayName, role, bio, location]
export const USERS = [
  ['nexus_admin', 'Nyx Arclight', 'admin', 'Keeper of the Gift Studio. Building the next generation of Nexus gifting. ⚡', 'Nexus Core'],
  ['vex_moderator', 'Vex Calloway', 'moderator', 'Community moderator. Keep it kind, keep it electric.', 'Neon District'],
  ['aria_designs', 'Aria Solenne', 'designer', 'Gift artist & animation designer. Every spark is hand-tuned in the Lab.', 'Studio 7'],
  ['kai_storm', 'Kai Stormwright', 'member', 'Storm chaser. Collector of all things lightning. Currently hunting the Azure Storm Dragon.', 'Thunder Ridge'],
  ['luna_shade', 'Luna Shade', 'member', 'Night owl, poet, Shadow Collection devotee. 🌙', 'The Veil'],
  ['orion_blaze', 'Orion Blaze', 'member', 'Streamer & gamer. Blue flames only. Drop a gift if you liked the stream!', 'Ember City'],
  ['mira_bloom', 'Mira Bloom', 'member', 'Gardener of digital flowers. Sending good vibes and Spirit Lotuses.', 'Verdant Hollow'],
  ['zane_volt', 'Zane Volt', 'member', 'Producer. Synthwave, neon, and electric dreams.', 'Grid Sector 9'],
  ['sable_night', 'Sable Night', 'member', 'Cosplayer. Crafting armor out of shadows and LEDs.', 'Obsidian Bay'],
  ['ember_quinn', 'Ember Quinn', 'member', 'Illustrator. I draw dragons. Lots of dragons.', 'Cinder Peaks'],
  ['nova_rivers', 'Nova Rivers', 'member', 'Astronomy nerd and stargazer. Ask me about nebulae.', 'Starfall Coast'],
  ['rook_hollow', 'Rook Hollow', 'member', 'Indie game dev. Prototyping a roguelike set in the Nexus.', 'Hollow Fields'],
  ['ivy_lumen', 'Ivy Lumen', 'member', 'Photographer chasing neon reflections after rain.', 'Lumen Harbor'],
];

// [author, body, hoursAgo, withImage]
export const POSTS = [
  ['nexus_admin', 'Welcome to the Shadow Nexus Gift Studio! ⚡ This is our standalone sandbox for building and testing the virtual gifting system. Every account here is a test account and every coin is simulated — go wild.', 160, true],
  ['aria_designs', 'Just finished tuning the Azure Storm Dragon reveal in the Gift Lab. Ten lightning bolts, a portal ring and a full-screen card. Someone please send one so I can see it in the wild 🐉', 140, false],
  ['kai_storm', 'Thunderstorm rolled in tonight and the whole sky turned electric blue. Felt like living inside a Storm Orb.', 130, true],
  ['luna_shade', 'in the hush between midnight and morning / the shadows learn my name / and whisper it back softly', 120, false],
  ['orion_blaze', 'Stream tonight at 9! Going for the speedrun record again. Blue Inferno gifts fuel the run 🔥💙', 110, true],
  ['mira_bloom', 'My Everbloom Garden collection is almost complete 🌸 Only missing the Spirit Lotus. Hint hint.', 100, false],
  ['zane_volt', 'New track dropping Friday — "Static Bolt". Yes, it was inspired by the gift. 🎧', 96, true],
  ['sable_night', 'Finished the Shadow Wolf Alpha cosplay! 40 hours of foam, paint and way too many LEDs.', 90, true],
  ['ember_quinn', 'Sketch of the Phoenix Reborn rising from blue flame. Might turn this into a full piece.', 80, true],
  ['nova_rivers', 'Saw three meteors tonight. Made the same wish three times. Will report back.', 72, false],
  ['rook_hollow', 'Devlog #12: procedural dungeon generation finally works. The shadow rooms are genuinely creepy now.', 64, true],
  ['ivy_lumen', 'Rain + neon + empty streets = perfect photo night.', 56, true],
  ['vex_moderator', 'Friendly reminder: report anything that breaks the community guidelines and our mod team will take a look. Thanks for keeping the Nexus a good place 💚', 50, false],
  ['kai_storm', 'Someone sent me a Thunder Aegis and the whole screen lit up. This gift system is unreal.', 44, false],
  ['luna_shade', 'Collected my third Shadow Collection gift today. The Void Mask is my new favorite. 🖤', 38, false],
  ['orion_blaze', 'GG everyone — new personal best! Thank you for all the gifts during the stream 🙏', 30, true],
  ['mira_bloom', 'Little reminder to drink water and send someone a flower today 🌷', 24, false],
  ['aria_designs', 'Experimenting with a new Neon Energy preset for the Holiday Collection. Thoughts on green vs. gold?', 18, true],
  ['ember_quinn', 'Commissions open! Dragons, phoenixes, celestial lions — anything legendary.', 12, false],
  ['nova_rivers', 'The Starlight Owl gift is literally my spirit animal 🦉✨', 8, false],
  ['zane_volt', 'Studio session vibes. Neon green everything.', 5, true],
  ['ivy_lumen', 'Golden hour turned into blue hour turned into lightning hour.', 3, true],
  ['rook_hollow', 'Who else is collecting for the Storm Chaser achievement? I need one more Lightning gift.', 2, false],
  ['kai_storm', 'Daily reward streak: 7 days. Saving every coin for the Azure Storm Dragon. 🐉⚡', 1, false],
];

export const COMMENTS = [
  [1, 'kai_storm', 'Saving up for one right now!'], [1, 'ember_quinn', 'The portal ring is gorgeous.'],
  [2, 'zane_volt', 'Electric blue skies are the best skies.'], [3, 'mira_bloom', 'This is beautiful, Luna 🌙'],
  [3, 'sable_night', 'Chills.'], [4, 'kai_storm', "I'll be there!"], [5, 'nova_rivers', 'Sending one your way 🌸'],
  [7, 'luna_shade', 'This is incredible!!'], [7, 'orion_blaze', 'The LEDs!! 🔥'], [8, 'aria_designs', 'Please finish this, I want to make it a gift.'],
  [10, 'ivy_lumen', 'Shadow rooms sound amazing.'], [11, 'rook_hollow', 'Perfect shot.'], [13, 'aria_designs', 'That one took me forever to tune 😄'],
  [15, 'zane_volt', 'GG! What a run.'], [17, 'mira_bloom', 'Gold for sure.'], [17, 'kai_storm', 'Green! Always green.'],
  [19, 'luna_shade', 'Owls are the best.'], [22, 'kai_storm', 'Same here — 2/3 so far.'], [23, 'nexus_admin', 'Love the dedication ⚡'],
];

export const FOLLOWS = {
  nexus_admin: ['aria_designs', 'vex_moderator', 'kai_storm', 'luna_shade'],
  vex_moderator: ['nexus_admin', 'mira_bloom', 'orion_blaze'],
  aria_designs: ['nexus_admin', 'ember_quinn', 'sable_night', 'kai_storm', 'luna_shade'],
  kai_storm: ['aria_designs', 'zane_volt', 'orion_blaze', 'nova_rivers', 'rook_hollow', 'ivy_lumen'],
  luna_shade: ['sable_night', 'nova_rivers', 'mira_bloom', 'aria_designs'],
  orion_blaze: ['kai_storm', 'zane_volt', 'ember_quinn'],
  mira_bloom: ['luna_shade', 'nova_rivers', 'ivy_lumen', 'aria_designs'],
  zane_volt: ['orion_blaze', 'kai_storm', 'ivy_lumen'],
  sable_night: ['luna_shade', 'ember_quinn', 'aria_designs'],
  ember_quinn: ['sable_night', 'aria_designs', 'orion_blaze', 'nova_rivers'],
  nova_rivers: ['luna_shade', 'mira_bloom', 'kai_storm'],
  rook_hollow: ['kai_storm', 'ember_quinn', 'zane_volt'],
  ivy_lumen: ['zane_volt', 'mira_bloom', 'kai_storm', 'luna_shade'],
};

// [from, to, body, hoursAgo]
export const MESSAGES = [
  ['kai_storm', 'aria_designs', 'Hey Aria! The Storm Orb animation is amazing. Did you design the lightning branching?', 50],
  ['aria_designs', 'kai_storm', 'Thanks Kai! Yes — every bolt is procedurally branched, you can tweak it in the Lab.', 49],
  ['kai_storm', 'aria_designs', 'That is so cool. Any chance of a Storm Dragon variant in green?', 48],
  ['luna_shade', 'sable_night', 'Your wolf cosplay is unreal 🖤', 30],
  ['sable_night', 'luna_shade', 'Thank you!! Your poem inspired the color scheme honestly.', 29],
  ['mira_bloom', 'nova_rivers', 'Did you see the meteor shower?', 20],
  ['nova_rivers', 'mira_bloom', 'Three of them! Made a wish each time ✨', 19],
  ['orion_blaze', 'zane_volt', 'Can I use "Static Bolt" as my stream intro?', 10],
  ['zane_volt', 'orion_blaze', 'Absolutely, would be honored 🎧', 9],
];

// [from, to, sku, context ('profile'|'post:<postIndex>'|'message'|'shop'), message, hoursAgo]
export const GIFT_SENDS = [
  ['kai_storm', 'aria_designs', 'storm-orb', 'post:1', 'For the dragon designer ⚡', 139],
  ['luna_shade', 'sable_night', 'void-mask', 'message', 'For your next cosplay 🖤', 29],
  ['mira_bloom', 'luna_shade', 'moonlit-rose', 'post:3', 'Beautiful words.', 119],
  ['zane_volt', 'orion_blaze', 'blue-inferno', 'post:4', 'Fuel for the run!', 109],
  ['nova_rivers', 'mira_bloom', 'spirit-lotus', 'post:5', 'Your missing piece 🌸', 99],
  ['orion_blaze', 'zane_volt', 'static-bolt', 'post:6', 'Track goes hard', 95],
  ['aria_designs', 'sable_night', 'shadow-raven', 'post:7', 'Legendary build.', 89],
  ['luna_shade', 'sable_night', 'eye-of-the-nexus', 'profile', 'You deserve this.', 88],
  ['kai_storm', 'ember_quinn', 'ember-fox', 'post:8', '', 79],
  ['mira_bloom', 'nova_rivers', 'starlight-owl', 'profile', 'Your spirit animal 🦉', 70],
  ['ivy_lumen', 'kai_storm', 'thunder-aegis', 'post:13', 'Storm chaser energy', 43],
  ['nexus_admin', 'kai_storm', 'static-bolt', 'shop', 'Welcome to the studio!', 42],
  ['sable_night', 'luna_shade', 'shadow-raven', 'profile', 'For the Shadow Collector 🖤', 37],
  ['nova_rivers', 'luna_shade', 'void-mask', 'post:14', '', 36],
  ['kai_storm', 'orion_blaze', 'twin-flame-hearts', 'post:15', 'GG!!', 29],
  ['zane_volt', 'orion_blaze', 'royal-crown', 'post:15', 'King of the speedrun 👑', 28],
  ['ember_quinn', 'orion_blaze', 'party-balloons', 'post:15', '', 27],
  ['luna_shade', 'mira_bloom', 'neon-tulip', 'post:16', 'Right back at you 🌷', 23],
  ['kai_storm', 'aria_designs', 'gratitude-star', 'message', 'Thanks for answering all my questions!', 22],
  ['kai_storm', 'rook_hollow', 'storm-orb', 'post:22', 'Here, have your Lightning gift!', 2],
  ['aria_designs', 'nova_rivers', 'spirit-butterfly', 'post:19', '', 7],
  ['orion_blaze', 'ivy_lumen', 'frostflake', 'post:21', 'Stunning shot', 2.5],
  ['mira_bloom', 'aria_designs', 'everbloom-garden', 'profile', 'For everything you create 💐', 16],
  ['nexus_admin', 'aria_designs', 'mystery-orb', 'shop', 'A little mystery for our lead designer', 15],
  ['zane_volt', 'kai_storm', 'lucky-clover', 'profile', 'Good luck on the dragon hunt', 1.5],
  ['ivy_lumen', 'luna_shade', 'spark-heart', 'shop', '', 1],
];

export const PROMO_CODES = [
  ['WELCOME500', 500, 'Welcome bonus', null],
  ['NEXUSLAUNCH', 1000, 'Studio launch celebration', 100],
  ['STORM250', 250, 'Lightning Collection promo', null],
];
