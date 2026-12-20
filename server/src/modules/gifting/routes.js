import { Router } from 'express';
import { ah } from '../../core/errors.js';
import { requireAuth } from '../../auth/middleware.js';

export function giftingRoutes(ctx) {
  const r = Router();
  r.use(requireAuth);
  r.post('/send', ah((req, res) => {
    const out = ctx.gifting.send(req.user.id, req.body ?? {});
    res.status(out.duplicate ? 200 : 201).json(out);
  }));
  r.get('/history', ah((req, res) => res.json({ transactions: ctx.gifting.history(req.user.id, { direction: req.query.direction }) })));
  r.get('/transactions/:id', ah((req, res) => {
    const t = ctx.gifting.transactionView(req.params.id);
    if (!t || (t.sender.id !== req.user.id && t.recipient.id !== req.user.id)) return res.status(404).json({ error: { code: 'not_found', message: 'Transaction not found.' } });
    res.json({ transaction: t, delivery: ctx.gifting.deliveryPayload(t) });
  }));
  return r;
}
