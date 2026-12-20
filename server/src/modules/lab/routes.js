import { Router } from 'express';
import { ah } from '../../core/errors.js';
import { requirePermission } from '../../auth/middleware.js';

export function labRoutes(ctx) {
  const r = Router();
  r.use(requirePermission('lab.access'));
  r.get('/gifts', ah((req, res) => res.json({ gifts: ctx.catalog.list({ includeAll: true, category: req.query.category, collection: req.query.collection, rarity: req.query.rarity, status: req.query.status, q: req.query.q, sort: req.query.sort ?? 'newest' }) })));
  r.get('/gifts/:id', ah((req, res) => res.json({ gift: ctx.catalog.get(req.params.id, { admin: true }) })));
  r.post('/gifts', requirePermission('gifts.manage'), ah((req, res) => res.status(201).json({ gift: ctx.catalog.create(req.user.id, req.body ?? {}) })));
  r.patch('/gifts/:id', requirePermission('gifts.manage'), ah((req, res) => res.json({ gift: ctx.catalog.update(req.user.id, req.params.id, req.body ?? {}) })));
  r.post('/gifts/:id/publish', requirePermission('gifts.manage'), ah((req, res) => res.json({ gift: ctx.catalog.update(req.user.id, req.params.id, { status: 'published' }) })));
  r.post('/gifts/:id/disable', requirePermission('gifts.manage'), ah((req, res) => res.json({ gift: ctx.catalog.update(req.user.id, req.params.id, { status: 'archived' }) })));
  r.delete('/gifts/:id', requirePermission('gifts.manage'), ah((req, res) => res.json(ctx.catalog.remove(req.user.id, req.params.id))));
  r.post('/gifts/:id/duplicate', requirePermission('gifts.manage'), ah((req, res) => res.status(201).json({ gift: ctx.catalog.duplicate(req.user.id, req.params.id, req.body ?? {}) })));
  r.put('/gifts/:id/collections', requirePermission('gifts.manage'), ah((req, res) => res.json({ gift: ctx.catalog.setGiftCollections(req.user.id, req.params.id, req.body?.collections) })));
  // Collections: group gifts across categories, with optional yearly seasons.
  r.get('/collections', ah((_req, res) => res.json({ collections: ctx.catalog.collections({ includeInactive: true }) })));
  r.post('/collections', requirePermission('gifts.manage'), ah((req, res) => res.status(201).json({ collection: ctx.catalog.saveCollection(req.user.id, req.body ?? {}) })));
  r.put('/collections/:id', requirePermission('gifts.manage'), ah((req, res) => res.json({ collection: ctx.catalog.saveCollection(req.user.id, req.body ?? {}, req.params.id) })));
  r.post('/collections/:id/gifts', requirePermission('gifts.manage'), ah((req, res) => res.json({ collection: ctx.catalog.collectionGifts(req.user.id, req.params.id, req.body ?? {}) })));
  r.get('/categories', ah((_req, res) => res.json({ categories: ctx.catalog.categories({ includeInactive: true }) })));
  r.post('/preview', ah((req, res) => res.json({ delivery: ctx.lab.preview(req.user.id, req.body ?? {}) })));
  r.post('/test-delivery', ah((req, res) => res.json(ctx.lab.testDelivery(req.user.id, req.body ?? {}))));
  r.post('/test-notification', ah((req, res) => res.json(ctx.lab.testNotification(req.user.id, req.body ?? {}))));
  r.post('/normalize', ah((req, res) => res.json(ctx.lab.normalize(req.body ?? {}))));
  return r;
}
