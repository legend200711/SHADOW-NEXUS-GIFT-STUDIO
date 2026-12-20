// Installs the original Founders Collection (shared/founders.js) and retires the placeholder founder
// gifts an earlier version of this studio invented. Used by the seed (fresh databases) and by a
// one-time migration (existing databases, e.g. the copy on the tablet).
import { FOUNDERS, FOUNDERS_CATEGORY_ID } from '../../../../shared/founders.js';
import { FOUNDERS_CATEGORY, RETIRED_CATEGORY, STUDIO_CATEGORY, LEGACY_FOUNDER_SKUS } from '../../db/seed-data.js';
import { now } from '../../core/ids.js';

// Fallback for the legacy animation engine (used only where a creator project can't be played).
const LEGACY_FX = {
  'black-cat': [{ type: 'fly', path: 'arc', trailColor: '#2ee6ff' }, { type: 'particles', color: '#39ff88', count: 40 }],
  'shadow-lightning': [{ type: 'lightning', bolts: 4 }, { type: 'fly', path: 'straight', from: 'bottom' }],
  'blue-flame': [{ type: 'flames', density: 50 }, { type: 'fly', path: 'arc' }],
  wolf: [{ type: 'reveal', rayColor: '#2ea8ff', hold: 1400 }, { type: 'particles', color: '#8fd3ff', count: 60 }],
  'grim-reaper': [{ type: 'reveal', rayColor: '#39ff88', hold: 1600 }, { type: 'flames', density: 60 }],
  'stay-legendary': [{ type: 'reveal', title: 'name', rayColor: '#ffcf5a', hold: 1800 }, { type: 'legendary', aura: '#2ee6ff', beams: 16 }, { type: 'lightning', bolts: 4, flash: false }],
};

export function ensureCategories(db) {
  const add = (c, order, active = 1) => db.run('INSERT OR IGNORE INTO gift_categories (id, name, description, accent, icon, sort_order, active) VALUES (?,?,?,?,?,?,?)', c.id, c.name, c.description, c.accent, c.icon, order, active);
  add(FOUNDERS_CATEGORY, 5);
  add(STUDIO_CATEGORY, 8);
  db.run('UPDATE gift_categories SET name = ?, description = ? WHERE id = ?', FOUNDERS_CATEGORY.name, FOUNDERS_CATEGORY.description, FOUNDERS_CATEGORY.id);
}

export function ensureFounders(ctx, { actorId = null } = {}) {
  const { db } = ctx;
  ensureCategories(db);
  const t = now();
  let removed = 0, retired = 0, created = 0, updated = 0;

  for (const sku of LEGACY_FOUNDER_SKUS) {
    const g = db.get('SELECT * FROM gifts WHERE sku = ?', sku);
    if (!g) continue;
    const history = db.get('SELECT COUNT(*) n FROM gift_transactions WHERE gift_id = ?1 OR revealed_gift_id = ?1', g.id).n
      + db.get('SELECT COUNT(*) n FROM inventory_items WHERE gift_id = ?', g.id).n
      + db.get('SELECT COUNT(*) n FROM projects WHERE gift_id = ?', g.id).n;
    if (!history) { db.run('DELETE FROM gifts WHERE id = ?', g.id); removed++; continue; }
    // Has history (someone sent or owns it): never delete records — archive it out of the catalog.
    db.run('INSERT OR IGNORE INTO gift_categories (id, name, description, accent, icon, sort_order, active) VALUES (?,?,?,?,?,?,0)', RETIRED_CATEGORY.id, RETIRED_CATEGORY.name, RETIRED_CATEGORY.description, RETIRED_CATEGORY.accent, RETIRED_CATEGORY.icon, 999);
    db.run("UPDATE gifts SET status = 'archived', category_id = ?, updated_at = ? WHERE id = ?", RETIRED_CATEGORY.id, t, g.id);
    retired++;
  }

  for (const f of FOUNDERS) {
    const existing = db.get('SELECT * FROM gifts WHERE sku = ?', f.sku);
    if (existing) {
      // Preserve the original identity even if it was edited by hand earlier.
      db.run('UPDATE gifts SET name = ?, price = ?, category_id = ?, protected = 1, updated_at = ? WHERE id = ?', f.name, f.price, FOUNDERS_CATEGORY_ID, t, existing.id);
      if (!existing.creator_doc_json) db.run('UPDATE gifts SET creator_doc_json = ?, published_revision = 0, published_at = ? WHERE id = ?', JSON.stringify(f.build()), t, existing.id);
      updated++;
      continue;
    }
    const g = ctx.catalog.create(actorId, {
      sku: f.sku, name: f.name, description: f.description, price: f.price, rarity: f.rarity, categoryId: FOUNDERS_CATEGORY_ID,
      status: 'published', art: f.art, animation: { duration: 3200, effects: LEGACY_FX[f.sku] ?? [] }, availability: 'always',
    });
    db.run('UPDATE gifts SET protected = 1, creator_doc_json = ?, published_revision = 0, published_at = ? WHERE id = ?', JSON.stringify(f.build()), t, g.id);
    created++;
  }
  return { created, updated, removed, retired };
}
