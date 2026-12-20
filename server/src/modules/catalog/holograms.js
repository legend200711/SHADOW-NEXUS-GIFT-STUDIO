// Installs the Founder's Hologram Series (shared/holograms.js): six preloaded, published, fully
// editable gifts. Used by the seed (fresh databases) and a one-time migration (existing databases).
// Existing gifts are never overwritten: a user's edits to a hologram gift are kept, and the pristine
// template always stays available in shared/holograms.js ("Restore original template").
import { HOLOGRAMS, HOLOGRAM_CATEGORY } from '../../../../shared/holograms.js';
import { HOLOGRAMS_3D } from '../../../../shared/holograms3d.js';
import { now, newId } from '../../core/ids.js';

// Fallback for the legacy animation engine (only used where a creator document can't be played).
const LEGACY_FX = [{ type: 'fly', path: 'arc', trailColor: '#2ee6ff' }, { type: 'particles', color: '#2ee6ff', count: 40 }];

// Pre-rendered poster frames (client/img/holograms), so every list shows the real hologram from the start.
// Publishing from the editor replaces it with a fresh render of the edited gift.
const thumb = (sku) => `/img/holograms3d/${sku}.webp`;
const build3d = (sku) => HOLOGRAMS_3D.find((h) => h.sku === sku).build();

export function ensureHolograms(ctx, { actorId = null } = {}) {
  const { db } = ctx;
  const c = HOLOGRAM_CATEGORY;
  db.run('INSERT OR IGNORE INTO gift_categories (id, name, description, accent, icon, sort_order, active) VALUES (?,?,?,?,?,?,1)', c.id, c.name, c.description, c.accent, c.icon, 15); // right after the Founders Collection (10)
  const t = now();
  let created = 0, kept = 0;
  for (const h of HOLOGRAMS) {
    const existing = db.get('SELECT * FROM gifts WHERE sku = ?', h.sku);
    if (existing) {
      if (!existing.creator_doc_json) db.run('UPDATE gifts SET creator_doc_json = ?, published_revision = 0, published_at = ? WHERE id = ?', JSON.stringify(build3d(h.sku)), t, existing.id);
      if (!existing.thumbnail_url && !existing.artwork_url) db.run('UPDATE gifts SET thumbnail_url = ? WHERE id = ?', thumb(h.sku), existing.id);
      kept++;
      continue;
    }
    const g = ctx.catalog.create(actorId, {
      sku: h.sku, name: h.name, description: h.description, price: h.price, rarity: h.rarity, categoryId: c.id,
      status: 'published', art: h.art, animation: { duration: 3600, effects: LEGACY_FX }, availability: 'always',
    });
    db.run('UPDATE gifts SET creator_doc_json = ?, published_revision = 0, published_at = ?, thumbnail_url = ? WHERE id = ?', JSON.stringify(build3d(h.sku)), t, thumb(h.sku), g.id);
    created++;
  }
  return { created, kept };
}

/**
 * One-time upgrade of an existing database to the 3D series. For each hologram gift:
 *  - the published 2D design is kept as a project version ("2D hologram (legacy)") and the gift then plays the 3D gift;
 *  - an existing project keeps its current 2D document as a version, then becomes the 3D project;
 *  - the gift thumbnail switches to the 3D render only if it was still the stock 2D thumbnail.
 * Nothing is deleted: every earlier design can be restored from the project's version history.
 */
export function upgradeHologramsTo3d(ctx) {
  const { db } = ctx;
  let upgraded = 0, skipped = 0;
  const t = now();
  for (const h of HOLOGRAMS) {
    const g = db.get('SELECT * FROM gifts WHERE sku = ?', h.sku);
    if (!g) continue;
    const cur = g.creator_doc_json ? JSON.parse(g.creator_doc_json) : null;
    if (cur?.kind === '3d') { skipped++; continue; }
    const json3d = JSON.stringify(build3d(h.sku));
    db.tx(() => {
      const p = db.get('SELECT * FROM projects WHERE gift_id = ?', g.id);
      if (p) {
        const pd = JSON.parse(p.doc_json);
        if (pd.kind !== '3d') {
          const keep = (json, label) => db.run('INSERT INTO project_versions (id, project_id, revision, kind, label, doc_json, created_by, created_at) VALUES (?,?,?,?,?,?,?,?)', newId('ver'), p.id, p.revision, 'publish', label, json, p.owner_id, t);
          keep(p.doc_json, '2D hologram design (before the 3D upgrade)');
          if (g.creator_doc_json && g.creator_doc_json !== p.doc_json) keep(g.creator_doc_json, '2D hologram (published, before the 3D upgrade)');
          db.run('UPDATE projects SET doc_json = ?, revision = revision + 1, updated_at = ? WHERE id = ?', json3d, t, p.id);
          const np = db.get('SELECT revision FROM projects WHERE id = ?', p.id);
          db.run('INSERT INTO project_versions (id, project_id, revision, kind, label, doc_json, created_by, created_at) VALUES (?,?,?,?,?,?,?,?)', newId('ver'), p.id, np.revision, 'restore', '3D hologram (Founder\'s Hologram Series)', json3d, p.owner_id, t);
          db.run('UPDATE gifts SET published_revision = ? WHERE id = ?', np.revision, g.id);
        }
      }
      db.run('UPDATE gifts SET creator_doc_json = ?, published_at = ? WHERE id = ?', json3d, t, g.id);
      if (!g.thumbnail_url || g.thumbnail_url === `/img/holograms/${h.sku}.webp`) db.run('UPDATE gifts SET thumbnail_url = ? WHERE id = ?', thumb(h.sku), g.id);
    });
    upgraded++;
  }
  return { upgraded, skipped };
}
