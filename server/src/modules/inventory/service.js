import { now } from '../../core/ids.js';
import { badRequest, forbidden, notFound } from '../../core/errors.js';
import { ACHIEVEMENTS, metricValue } from './achievements.js';
import { RARITIES } from '../../../../shared/rarity.js';

const MAX_DISPLAYED = 6;

export function makeInventory(ctx) {
  const { db } = ctx;

  function itemView(i) {
    const t = db.get('SELECT sender_id, message, context_type, price_paid, gift_id FROM gift_transactions WHERE id = ?', i.gift_transaction_id);
    return {
      id: i.id,
      gift: ctx.catalog.view(ctx.catalog.row(i.gift_id)),
      sender: ctx.users.summaryById(t.sender_id),
      message: t.message,
      contextType: t.context_type,
      fromMystery: t.gift_id !== i.gift_id,
      favorite: !!i.favorite,
      displayed: !!i.displayed,
      receivedAt: i.received_at,
    };
  }

  function ownItem(ownerId, itemId) {
    const i = db.get('SELECT * FROM inventory_items WHERE id = ?', itemId);
    if (!i) throw notFound('Inventory item');
    if (i.owner_id !== ownerId) throw forbidden('That gift is not in your inventory.');
    return i;
  }

  const api = {
    list(ownerId, viewerId, { filter = 'all', category, rarity } = {}) {
      if (ownerId !== viewerId && !ctx.users.settings(ownerId).showInventoryPublicly) throw forbidden('This member keeps their collection private.');
      const where = ['i.owner_id = ?'];
      const p = [ownerId];
      if (filter === 'favorites') where.push('i.favorite = 1');
      if (filter === 'displayed') where.push('i.displayed = 1');
      if (category) { where.push('g.category_id = ?'); p.push(category); }
      if (rarity) { where.push('g.rarity = ?'); p.push(rarity); }
      return db.all(`SELECT i.* FROM inventory_items i JOIN gifts g ON g.id = i.gift_id WHERE ${where.join(' AND ')} ORDER BY i.received_at DESC`, ...p).map(itemView);
    },

    showcase(ownerId) {
      return db.all('SELECT * FROM inventory_items WHERE owner_id = ? AND displayed = 1 ORDER BY received_at DESC LIMIT ?', ownerId, MAX_DISPLAYED).map(itemView);
    },

    setFavorite(ownerId, itemId, value) {
      ownItem(ownerId, itemId);
      db.run('UPDATE inventory_items SET favorite = ? WHERE id = ?', value ? 1 : 0, itemId);
      return itemView(db.get('SELECT * FROM inventory_items WHERE id = ?', itemId));
    },

    setDisplayed(ownerId, itemId, value) {
      ownItem(ownerId, itemId);
      if (value && db.get('SELECT COUNT(*) n FROM inventory_items WHERE owner_id = ? AND displayed = 1 AND id <> ?', ownerId, itemId).n >= MAX_DISPLAYED) {
        throw badRequest(`You can display up to ${MAX_DISPLAYED} gifts on your profile.`);
      }
      db.run('UPDATE inventory_items SET displayed = ? WHERE id = ?', value ? 1 : 0, itemId);
      api.evaluate(ownerId);
      return itemView(db.get('SELECT * FROM inventory_items WHERE id = ?', itemId));
    },

    stats(ownerId) {
      const base = db.get(`SELECT COUNT(*) total, COUNT(DISTINCT i.gift_id) unique_count, COALESCE(SUM(g.price),0) value,
        SUM(i.favorite) favorites, SUM(i.displayed) displayed FROM inventory_items i JOIN gifts g ON g.id = i.gift_id WHERE i.owner_id = ?`, ownerId);
      const byRarity = Object.fromEntries(RARITIES.map((r) => [r, 0]));
      for (const r of db.all('SELECT g.rarity, COUNT(*) n FROM inventory_items i JOIN gifts g ON g.id = i.gift_id WHERE i.owner_id = ? GROUP BY g.rarity', ownerId)) byRarity[r.rarity] = r.n;
      const collections = db.all(`SELECT c.id, c.name, c.accent,
          (SELECT COUNT(*) FROM gifts g WHERE g.category_id = c.id AND g.status = 'published') AS total,
          (SELECT COUNT(DISTINCT i.gift_id) FROM inventory_items i JOIN gifts g ON g.id = i.gift_id WHERE i.owner_id = ? AND g.category_id = c.id) AS owned
        FROM gift_categories c WHERE c.active = 1 ORDER BY c.sort_order`, ownerId)
        .map((c) => ({ ...c, owned: Math.min(c.owned, c.total), percent: c.total ? Math.round((Math.min(c.owned, c.total) / c.total) * 100) : 0 }));
      const topSenders = db.all(`SELECT sender_id, COUNT(*) n FROM gift_transactions WHERE recipient_id = ? AND is_test = 0 GROUP BY sender_id ORDER BY n DESC LIMIT 5`, ownerId)
        .map((r) => ({ user: ctx.users.summaryById(r.sender_id), count: r.n }));
      const sent = db.get('SELECT COUNT(*) n, COALESCE(SUM(price_paid),0) spent FROM gift_transactions WHERE sender_id = ? AND is_test = 0', ownerId);
      return {
        total: base.total, unique: base.unique_count, value: base.value, favorites: base.favorites ?? 0, displayed: base.displayed ?? 0,
        sent: sent.n, spent: sent.spent, byRarity, collections, topSenders,
        achievementsUnlocked: db.get('SELECT COUNT(*) n FROM user_achievements WHERE user_id = ?', ownerId).n,
        achievementsTotal: ACHIEVEMENTS.length,
      };
    },

    achievements(userId) {
      const unlocked = new Map(db.all('SELECT achievement_id, unlocked_at FROM user_achievements WHERE user_id = ?', userId).map((r) => [r.achievement_id, r.unlocked_at]));
      return ACHIEVEMENTS.map((a) => {
        const current = metricValue(db, userId, a.metric);
        return { id: a.id, name: a.name, description: a.description, icon: a.icon, target: a.target, progress: Math.min(current, a.target), unlocked: unlocked.has(a.id), unlockedAt: unlocked.get(a.id) ?? null };
      });
    },

    /** Unlock any newly-earned achievements and notify. Returns the newly unlocked list. */
    evaluate(userId) {
      const fresh = [];
      for (const a of ACHIEVEMENTS) {
        if (db.get('SELECT 1 FROM user_achievements WHERE user_id = ? AND achievement_id = ?', userId, a.id)) continue;
        if (metricValue(db, userId, a.metric) >= a.target) {
          db.run('INSERT OR IGNORE INTO user_achievements (user_id, achievement_id, unlocked_at) VALUES (?,?,?)', userId, a.id, now());
          ctx.notifications.create(userId, 'achievement', { data: { achievementId: a.id, name: a.name, description: a.description, icon: a.icon } });
          fresh.push(a.id);
        }
      }
      return fresh;
    },
  };
  return api;
}
