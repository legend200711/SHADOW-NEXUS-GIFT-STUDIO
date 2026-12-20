import { Router } from 'express';
import { ah } from '../../core/errors.js';
import { requireAuth } from '../../auth/middleware.js';

export function messageRoutes(ctx) {
  const r = Router();
  r.use(requireAuth);
  r.get('/', ah((req, res) => res.json({ conversations: ctx.messages.conversations(req.user.id) })));
  r.get('/:userId', ah((req, res) => res.json(ctx.messages.thread(req.user.id, req.params.userId))));
  r.post('/:userId', ah((req, res) => res.status(201).json({ message: ctx.messages.send(req.user.id, req.params.userId, req.body ?? {}) })));
  return r;
}
