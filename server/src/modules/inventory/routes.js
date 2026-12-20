import { Router } from 'express';
import { ah } from '../../core/errors.js';
import { requireAuth } from '../../auth/middleware.js';

export function inventoryRoutes(ctx) {
  const r = Router();
  r.use(requireAuth);
  const owner = (req) => (req.params.userId === 'me' ? req.user.id : ctx.users.publicView(req.params.userId).id);
  r.get('/:userId', ah((req, res) => res.json({ items: ctx.inventory.list(owner(req), req.user.id, req.query) })));
  r.get('/:userId/showcase', ah((req, res) => res.json({ items: ctx.inventory.showcase(owner(req)) })));
  r.get('/:userId/stats', ah((req, res) => res.json({ stats: ctx.inventory.stats(owner(req)) })));
  r.get('/:userId/achievements', ah((req, res) => res.json({ achievements: ctx.inventory.achievements(owner(req)) })));
  r.put('/me/items/:id/favorite', ah((req, res) => res.json({ item: ctx.inventory.setFavorite(req.user.id, req.params.id, !!req.body?.value) })));
  r.put('/me/items/:id/display', ah((req, res) => res.json({ item: ctx.inventory.setDisplayed(req.user.id, req.params.id, !!req.body?.value) })));
  return r;
}
