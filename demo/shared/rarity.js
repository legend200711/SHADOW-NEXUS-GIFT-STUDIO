// Gift rarities. "Exclusive" is the top tier (it replaced the earlier "Mythic").
export const RARITIES = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'exclusive'];
export const RARITY_META = {
  common:    { label: 'Common',    color: '#9fb3c8', glow: '#cfe3ff', weight: 50 },
  uncommon:  { label: 'Uncommon',  color: '#39ff88', glow: '#9dffc4', weight: 25 },
  rare:      { label: 'Rare',      color: '#2ea8ff', glow: '#8fd3ff', weight: 14 },
  epic:      { label: 'Epic',      color: '#b45cff', glow: '#dcb2ff', weight: 7 },
  legendary: { label: 'Legendary', color: '#ffb02e', glow: '#ffe2a3', weight: 3 },
  exclusive: { label: 'Exclusive', color: '#ff3df2', glow: '#ffb3fa', weight: 1 },
};
/** Older data used "mythic" for the top tier. */
export const normalizeRarity = (r) => (r === 'mythic' ? 'exclusive' : RARITIES.includes(r) ? r : 'common');
