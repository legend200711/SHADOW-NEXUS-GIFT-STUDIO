// Installs the Founder's Hologram Series (shared/holograms.js): six preloaded, published, fully
// editable gifts. Used by the seed (fresh databases) and a one-time migration (existing databases).
// Existing gifts are never overwritten: a user's edits to a hologram gift are kept, and the pristine
// template always stays available in shared/holograms.js ("Restore original template").
import { HOLOGRAMS, HOLOGRAM_CATEGORY } from '../../../../shared/holograms.js';
import { now } from '../../core/ids.js';

// Fallback for the legacy animation engine (only used where a creator document can't be played).
const LEGACY_FX = [{ type: 'fly', path: 'arc', trailColor: '#2ee6ff' }, { type: 'particles', color: '#2ee6ff', count: 40 }];

// Pre-rendered poster frames (client/img/holograms), so every list shows the real hologram from the start.
// Publishing from the editor replaces it with a fresh render of the edited gift.
const thumb = (sku) => `/img/holograms/${sku}.webp`;

export function ensureHolograms(ctx, { actorId = null } = {}) {
  const { db } = ctx;
  const c = HOLOGRAM_CATEGORY;
  db.run('INSERT OR IGNORE INTO gift_categories (id, name, description, accent, icon, sort_order, active) VALUES (?,?,?,?,?,?,1)', c.id, c.name, c.description, c.accent, c.icon, 15); // right after the Founders Collection (10)
  const t = now();
  let created = 0, kept = 0;
  for (const h of HOLOGRAMS) {
    const existing = db.get('SELECT * FROM gifts WHERE sku = ?', h.sku);
    if (existing) {
      if (!existing.creator_doc_json) db.run('UPDATE gifts SET creator_doc_json = ?, published_revision = 0, published_at = ? WHERE id = ?', JSON.stringify(h.build()), t, existing.id);
      if (!existing.thumbnail_url && !existing.artwork_url) db.run('UPDATE gifts SET thumbnail_url = ? WHERE id = ?', thumb(h.sku), existing.id);
      kept++;
      continue;
    }
    const g = ctx.catalog.create(actorId, {
      sku: h.sku, name: h.name, description: h.description, price: h.price, rarity: h.rarity, categoryId: c.id,
      status: 'published', art: h.art, animation: { duration: 3600, effects: LEGACY_FX }, availability: 'always',
    });
    db.run('UPDATE gifts SET creator_doc_json = ?, published_revision = 0, published_at = ?, thumbnail_url = ? WHERE id = ?', JSON.stringify(h.build()), t, thumb(h.sku), g.id);
    created++;
  }
  return { created, kept };
}
