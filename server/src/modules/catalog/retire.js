// Archives gifts that were taken out of the catalog. Archived gifts leave the shop and the catalog's
// default view, but nothing is deleted: inventories, history and the gift itself stay, and an admin
// can restore any of them from the catalog (Status: Archived → Restore).
import { now } from '../../core/ids.js';

export function retireGifts(ctx, skus, { actorId = null } = {}) {
  let archived = 0;
  for (const sku of skus) {
    const g = ctx.db.get('SELECT id, status FROM gifts WHERE sku = ?', sku);
    if (!g || g.status === 'archived') continue;
    ctx.db.run("UPDATE gifts SET status = 'archived', updated_at = ? WHERE id = ?", now(), g.id);
    ctx.activity.log(actorId, 'gift.archive', 'gift', g.id, { reason: 'retired from the preloaded catalog' });
    archived++;
  }
  return { archived };
}
