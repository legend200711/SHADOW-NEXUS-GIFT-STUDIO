import express from 'express';
import { ah } from '../../core/errors.js';
import { requirePermission } from '../../auth/middleware.js';

export function testlabRoutes(ctx) {
  const r = express.Router();
  const L = ctx.testlab;
  r.use(requirePermission('lab.access'));
  r.get('/state', ah((_req, res) => res.json(L.state())));
  r.post('/session', ah((_req, res) => res.json(L.session())));
  r.post('/send', ah((req, res) => res.json(L.send(req.body ?? {}))));
  r.post('/reset', ah((_req, res) => res.json(L.reset())));
  r.post('/topup', ah((req, res) => res.json(L.topup(req.body ?? {}))));
  r.get('/breakdown', (req, res) => res.json(L.breakdown(Math.max(0, Math.floor(Number(req.query.price) || 0)))));
  r.get('/gift-doc/:id', ah((req, res) => res.json(L.giftDoc(req.params.id, req.query.source === 'draft' ? 'draft' : 'published'))));
  return r;
}
