import { Router } from 'express';
import { ah } from '../../core/errors.js';
import { requireAuth } from '../../auth/middleware.js';

export function userRoutes(ctx) {
  const r = Router();
  r.use(requireAuth);
  r.get('/', ah((req, res) => res.json({ users: ctx.users.explore({ q: req.query.q, filter: req.query.filter, viewerId: req.user.id }) })));
  r.get('/online', ah((_req, res) => res.json({ users: ctx.users.online() })));
  r.patch('/me', ah((req, res) => res.json({ user: ctx.users.updateProfile(req.user.id, req.body ?? {}) })));
  r.put('/me/settings', ah((req, res) => res.json({ settings: ctx.users.updateSettings(req.user.id, req.body ?? {}) })));
  r.get('/:id', ah((req, res) => res.json({ user: ctx.users.publicView(req.params.id, req.user.id) })));
  r.get('/:id/followers', ah((req, res) => res.json({ users: ctx.users.followList(ctx.users.publicView(req.params.id).id, 'followers', req.user.id) })));
  r.get('/:id/following', ah((req, res) => res.json({ users: ctx.users.followList(ctx.users.publicView(req.params.id).id, 'following', req.user.id) })));
  r.post('/:id/follow', ah((req, res) => res.json({ user: ctx.users.follow(req.user.id, req.params.id) })));
  r.delete('/:id/follow', ah((req, res) => res.json({ user: ctx.users.unfollow(req.user.id, req.params.id) })));
  r.get('/:id/posts', ah((req, res) => res.json({ posts: ctx.social.feed({ viewerId: req.user.id, authorId: ctx.users.publicView(req.params.id).id }) })));
  return r;
}
