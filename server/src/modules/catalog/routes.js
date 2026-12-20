import { Router } from 'express';
import { ah } from '../../core/errors.js';
import { requireAuth } from '../../auth/middleware.js';

export function catalogRoutes(ctx) {
  const r = Router();
  r.use(requireAuth);
  r.get('/categories', ah((_req, res) => res.json({ categories: ctx.catalog.categories() })));
  r.get('/collections', ah((_req, res) => res.json({ collections: ctx.catalog.collections() })));
  r.get('/', ah((req, res) => res.json({ gifts: ctx.catalog.list({ category: req.query.category, collection: req.query.collection, rarity: req.query.rarity, q: req.query.q, sort: req.query.sort }) })));
  r.get('/:id', ah((req, res) => res.json({ gift: ctx.catalog.get(req.params.id) })));
  return r;
}
