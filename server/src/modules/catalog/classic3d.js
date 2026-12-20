// Gives the original catalog gifts (which had only a flat 2D badge) a real, editable 3D design
// (shared/classic3d.js) and its rendered artwork. Used by the seed and a one-time migration.
// Only gifts without a design get one: a gift you already edited and published keeps your version,
// and artwork you uploaded yourself is kept as the gift's picture.
import { CLASSIC_3D, classic3dDoc, classic3dArtwork } from '../../../../shared/classic3d.js';
import { now } from '../../core/ids.js';

export function ensureClassic3d(ctx) {
  const { db } = ctx;
  const t = now();
  let upgraded = 0, kept = 0;
  for (const sku of Object.keys(CLASSIC_3D)) {
    const g = db.get('SELECT id, name, creator_doc_json, thumbnail_url, artwork_url FROM gifts WHERE sku = ?', sku);
    if (!g) continue;
    if (g.creator_doc_json) { kept++; continue; }
    db.run('UPDATE gifts SET creator_doc_json = ?, published_revision = 0, published_at = ? WHERE id = ?', JSON.stringify(classic3dDoc(sku, g.name)), t, g.id);
    if (!g.thumbnail_url && !g.artwork_url) db.run('UPDATE gifts SET thumbnail_url = ? WHERE id = ?', classic3dArtwork(sku), g.id);
    upgraded++;
  }
  return { upgraded, kept };
}
