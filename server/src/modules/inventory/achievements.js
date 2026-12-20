// Collection achievements. Each has a metric function returning current progress toward target.
export const ACHIEVEMENTS = [
  { id: 'first-gift', name: 'First Spark', description: 'Receive your first gift.', icon: 'sparkleHeart', target: 1, metric: 'received' },
  { id: 'collector-10', name: 'Rising Collector', description: 'Receive 10 gifts.', icon: 'gem', target: 10, metric: 'received' },
  { id: 'collector-25', name: 'Vault Keeper', description: 'Receive 25 gifts.', icon: 'crown', target: 25, metric: 'received' },
  { id: 'unique-10', name: 'Curated Taste', description: 'Own 10 different gifts.', icon: 'star', target: 10, metric: 'unique' },
  { id: 'well-rounded', name: 'Across the Nexus', description: 'Own gifts from 5 different collections.', icon: 'orb', target: 5, metric: 'categories' },
  { id: 'rare-finder', name: 'Rare Finder', description: 'Receive a Rare or better gift.', icon: 'gem', target: 1, metric: 'rarePlus' },
  { id: 'legend', name: 'Touched by Legend', description: 'Receive a Legendary gift.', icon: 'dragon', target: 1, metric: 'legendaryPlus' },
  { id: 'mythic-touch', name: 'Exclusive Aura', description: 'Receive an Exclusive gift.', icon: 'phoenix', target: 1, metric: 'mythic' },
  { id: 'shadow-collector', name: 'Shadow Collector', description: 'Own 3 different Shadow Collection gifts.', icon: 'raven', target: 3, metric: 'cat:shadow' },
  { id: 'storm-chaser', name: 'Storm Chaser', description: 'Own 3 different Lightning Collection gifts.', icon: 'bolt', target: 3, metric: 'cat:lightning' },
  { id: 'mystery-solver', name: 'Mystery Solver', description: 'Receive a revealed Mystery Gift.', icon: 'question', target: 1, metric: 'mystery' },
  { id: 'curator', name: 'Showcase Curator', description: 'Display 3 gifts on your profile.', icon: 'shield', target: 3, metric: 'displayed' },
  { id: 'generous-1', name: 'Kind Gesture', description: 'Send your first gift.', icon: 'giftbox', target: 1, metric: 'sent' },
  { id: 'generous-10', name: 'Generous Soul', description: 'Send 10 gifts.', icon: 'twinHearts', target: 10, metric: 'sent' },
  { id: 'big-spender', name: 'Nexus Patron', description: 'Spend 10,000 Shadow Coins on gifts.', icon: 'scepter', target: 10000, metric: 'spent' },
];

export function metricValue(db, userId, metric) {
  const q = (sql, ...p) => db.get(sql, userId, ...p).n;
  switch (metric) {
    case 'received': return q('SELECT COUNT(*) n FROM inventory_items WHERE owner_id = ?');
    case 'unique': return q('SELECT COUNT(DISTINCT gift_id) n FROM inventory_items WHERE owner_id = ?');
    case 'categories': return q('SELECT COUNT(DISTINCT g.category_id) n FROM inventory_items i JOIN gifts g ON g.id = i.gift_id WHERE i.owner_id = ?');
    case 'rarePlus': return q("SELECT COUNT(*) n FROM inventory_items i JOIN gifts g ON g.id = i.gift_id WHERE i.owner_id = ? AND g.rarity IN ('rare','epic','legendary','exclusive')");
    case 'legendaryPlus': return q("SELECT COUNT(*) n FROM inventory_items i JOIN gifts g ON g.id = i.gift_id WHERE i.owner_id = ? AND g.rarity IN ('legendary','exclusive')");
    case 'mythic': return q("SELECT COUNT(*) n FROM inventory_items i JOIN gifts g ON g.id = i.gift_id WHERE i.owner_id = ? AND g.rarity = 'exclusive'");
    case 'mystery': return q('SELECT COUNT(*) n FROM gift_transactions WHERE recipient_id = ? AND revealed_gift_id IS NOT NULL AND is_test = 0');
    case 'displayed': return q('SELECT COUNT(*) n FROM inventory_items WHERE owner_id = ? AND displayed = 1');
    case 'sent': return q('SELECT COUNT(*) n FROM gift_transactions WHERE sender_id = ? AND is_test = 0');
    case 'spent': return q('SELECT COALESCE(SUM(price_paid),0) n FROM gift_transactions WHERE sender_id = ? AND is_test = 0');
    default:
      if (metric.startsWith('cat:')) return q('SELECT COUNT(DISTINCT i.gift_id) n FROM inventory_items i JOIN gifts g ON g.id = i.gift_id WHERE i.owner_id = ? AND g.category_id = ?', metric.slice(4));
      return 0;
  }
}
