import { Router } from 'express';
import { ah } from '../core/errors.js';
import { requireAuth } from './middleware.js';
import { permissionsFor, PERMISSIONS, ROLES } from './permissions.js';

export function authRoutes(ctx) {
  const r = Router();
  r.post('/register', ah((req, res) => res.status(201).json(ctx.auth.register(req.body ?? {}))));
  r.post('/login', ah((req, res) => res.json(ctx.auth.login(req.body ?? {}))));
  r.post('/demo-login', ah((req, res) => res.json(ctx.auth.demoLogin(req.body?.username))));
  r.get('/demo-accounts', ah((_req, res) => res.json({
    accounts: ctx.db.all(`SELECT username, display_name, role, avatar_url FROM users WHERE is_test = 1 AND status = 'active' ORDER BY CASE role WHEN 'admin' THEN 0 WHEN 'moderator' THEN 1 WHEN 'designer' THEN 2 ELSE 3 END, created_at`),
  })));
  r.post('/logout', requireAuth, ah((req, res) => { ctx.auth.logout(req.token); res.json({ ok: true }); }));
  r.get('/me', requireAuth, ah((req, res) => res.json({ user: ctx.users.privateView(req.user.id), permissions: permissionsFor(req.user.role) })));
  r.post('/password', requireAuth, ah((req, res) => { ctx.auth.changePassword(req.user.id, req.body?.current, req.body?.next); res.json({ ok: true }); }));
  r.get('/roles', (_req, res) => res.json({ roles: ROLES, permissions: PERMISSIONS }));
  return r;
}
