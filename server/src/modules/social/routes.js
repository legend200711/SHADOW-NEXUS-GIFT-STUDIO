import { Router } from 'express';
import { ah } from '../../core/errors.js';
import { requireAuth } from '../../auth/middleware.js';

export function socialRoutes(ctx) {
  const r = Router();
  r.use(requireAuth);
  r.get('/posts', ah((req, res) => res.json({ posts: ctx.social.feed({ viewerId: req.user.id, scope: req.query.scope, before: req.query.before }) })));
  r.post('/posts', ah((req, res) => res.status(201).json({ post: ctx.social.createPost(req.user.id, req.body ?? {}) })));
  r.get('/posts/:id', ah((req, res) => res.json({ post: ctx.social.getPost(req.params.id, req.user) })));
  r.delete('/posts/:id', ah((req, res) => { ctx.social.deletePost(req.params.id, req.user); res.json({ ok: true }); }));
  r.post('/posts/:id/like', ah((req, res) => res.json(ctx.social.like(req.params.id, req.user.id))));
  r.delete('/posts/:id/like', ah((req, res) => res.json(ctx.social.unlike(req.params.id, req.user.id))));
  r.post('/posts/:id/comments', ah((req, res) => res.status(201).json({ comment: ctx.social.comment(req.params.id, req.user.id, req.body ?? {}) })));
  r.delete('/comments/:id', ah((req, res) => { ctx.social.deleteComment(req.params.id, req.user); res.json({ ok: true }); }));
  r.post('/reports', ah((req, res) => res.status(201).json(ctx.social.report(req.user.id, req.body ?? {}))));
  return r;
}
