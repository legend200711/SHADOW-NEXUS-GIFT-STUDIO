import { Router } from 'express';
import { ah } from '../../core/errors.js';
import { requireAuth } from '../../auth/middleware.js';

export function earningsRoutes(ctx) {
  const r = Router();
  r.use(requireAuth);
  r.get('/', ah((req, res) => res.json({ earnings: ctx.earnings.summary(req.user.id) })));
  r.post('/convert', ah((req, res) => res.json(ctx.earnings.convert(req.user.id, req.body ?? {}))));
  return r;
}
