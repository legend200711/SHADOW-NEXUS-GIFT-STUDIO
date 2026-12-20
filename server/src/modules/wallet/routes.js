import { Router } from 'express';
import { ah } from '../../core/errors.js';
import { requireAuth } from '../../auth/middleware.js';

export function walletRoutes(ctx) {
  const r = Router();
  r.use(requireAuth);
  r.get('/', ah((req, res) => res.json({ wallet: ctx.wallet.get(req.user.id) })));
  r.get('/transactions', ah((req, res) => res.json({ transactions: ctx.wallet.history(req.user.id, { type: req.query.type }) })));
  r.post('/daily', ah((req, res) => res.json(ctx.wallet.claimDaily(req.user.id))));
  r.post('/promo', ah((req, res) => res.json(ctx.wallet.redeemPromo(req.user.id, req.body?.code))));
  return r;
}
