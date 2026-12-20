import { Router } from 'express';
import { ah } from '../../core/errors.js';
import { requireAuth } from '../../auth/middleware.js';

export function notificationRoutes(ctx) {
  const r = Router();
  r.use(requireAuth);
  r.get('/', ah((req, res) => res.json({ notifications: ctx.notifications.list(req.user.id, { unreadOnly: req.query.unread === '1' }), unread: ctx.notifications.unreadCount(req.user.id) })));
  r.post('/read', ah((req, res) => res.json(ctx.notifications.markRead(req.user.id, req.body?.ids))));
  r.delete('/', ah((req, res) => { ctx.notifications.clear(req.user.id); res.json({ ok: true }); }));
  return r;
}
