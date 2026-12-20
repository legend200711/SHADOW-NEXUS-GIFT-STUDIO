// Installs the holographic gift universe (shared/gift-universe.js): the ten categories, the collections
// and the preloaded gifts, each a published, fully editable 3D gift with its own artwork.
// Used by the seed (fresh databases) and a one-time migration (existing databases). It only adds:
// existing gifts (Founders, hologram series, your own edits) are never overwritten or repriced, and a
// category is renamed only while it still has its original seed name.
import { UNIVERSE_CATEGORIES, UNIVERSE_COLLECTIONS, GIFT_UNIVERSE, universeDoc, universeArtwork } from '../../../../shared/gift-universe.js';
import { now } from '../../core/ids.js';

// The seed names earlier versions used; a category whose name was changed by an admin keeps that name.
const OLD_NAMES = {
  hearts: ['Hearts and Appreciation', 'Hearts'], flowers: ['Flowers'], animals: ['Animals'], royal: ['Royal Collection'],
  shadow: ['Shadow Collection'], birthday: ['Birthday Collection'], lightning: ['Lightning Collection'],
  holiday: ['Holiday Collection'], legendary: ['Legendary Collection'],
};
// Display order: Founders (10) and the Hologram Series (15) first, then the ten categories, then the rest.
const SORT = { hearts: 20, flowers: 30, animals: 40, royal: 50, music: 60, shadow: 70, birthday: 80, lightning: 90, holiday: 100, legendary: 110 };
const LATER = { mystery: 120, creations: 130 };

const LEGACY_FX = { common: 2600, uncommon: 3000 };
// Fallback SVG icon (only used where a creator document can't be played, e.g. very old clients).
const ICON = { hearts: 'heart', flowers: 'flower', animals: 'paw', royal: 'crown', music: 'star', shadow: 'raven', birthday: 'cake', lightning: 'bolt', holiday: 'tree', legendary: 'dragon' };

export function ensureUniverse(ctx, { actorId = null } = {}) {
  const { db } = ctx;
  const t = now();
  let renamed = 0, created = 0, kept = 0, collections = 0;
  for (const c of UNIVERSE_CATEGORIES) {
    const cur = db.get('SELECT * FROM gift_categories WHERE id = ?', c.id);
    if (!cur) {
      db.run('INSERT INTO gift_categories (id, name, description, accent, icon, sort_order, active) VALUES (?,?,?,?,?,?,1)', c.id, c.name, c.description, c.accent, c.icon, SORT[c.id]);
      renamed++;
    } else if (cur.name === c.name || (OLD_NAMES[c.id] ?? []).includes(cur.name)) {
      db.run('UPDATE gift_categories SET name = ?, description = ?, sort_order = ? WHERE id = ?', c.name, c.description, SORT[c.id], c.id);
      if (cur.name !== c.name) renamed++;
    }
  }
  for (const [id, sort] of Object.entries(LATER)) db.run('UPDATE gift_categories SET sort_order = ? WHERE id = ? AND sort_order < ?', sort, id, sort);

  for (const c of UNIVERSE_COLLECTIONS) {
    const r = db.run('INSERT OR IGNORE INTO collections (id, name, description, accent, icon, season_start, season_end, sort_order, active, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,1,?,?)',
      c.id, c.name, c.description, c.accent, c.icon, c.season?.start ?? null, c.season?.end ?? null, c.sortOrder, t, t);
    if (r?.changes) collections++;
  }

  for (const u of GIFT_UNIVERSE) {
    let g = db.get('SELECT * FROM gifts WHERE sku = ?', u.sku);
    if (g) { kept++; continue; }
    const view = ctx.catalog.create(actorId, {
      sku: u.sku, name: u.name, description: u.description, price: u.price, rarity: u.rarity, categoryId: u.category, status: 'published',
      art: { icon: ICON[u.category] ?? 'giftbox', primary: u.look.color, secondary: u.look.accent, glow: u.look.color, frame: 'hex' },
      animation: { duration: LEGACY_FX[u.rarity] ?? 3600, effects: [{ type: 'fly', path: 'arc', trailColor: u.look.color }, { type: 'particles', color: u.look.color, count: 40 }] },
      availability: 'always',
    });
    db.run('UPDATE gifts SET creator_doc_json = ?, published_revision = 0, published_at = ?, thumbnail_url = ? WHERE id = ?', JSON.stringify(universeDoc(u.sku)), t, universeArtwork(u.sku), view.id);
    u.collections.forEach((c, i) => db.run('INSERT OR IGNORE INTO gift_collections (gift_id, collection_id, sort_order) VALUES (?,?,?)', view.id, c, i));
    created++;
  }
  return { renamed, created, kept, collections };
}
