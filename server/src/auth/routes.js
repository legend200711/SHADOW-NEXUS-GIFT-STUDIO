import { Router } from 'express';
import { ah } from '../core/errors.js';
import { requireAuth } from './middleware.js';
import { permissionsFor, PERMISSIONS, ROLES } from './permissions.js';
import { makeLoginLimiter } from './rate-limit.js';
import { forbidden, notFound } from '../core/errors.js';

export function authRoutes(ctx) {
  const r = Router();
  const { publicMode, allowRegistration } = ctx.config;
  const limiter = makeLoginLimiter();
  const demoOnly = (_req, _res, next) => next(publicMode ? notFound('Demo login') : undefined);

  // What the sign-in screen may offer.
  r.get('/config', (_req, res) => res.json({ publicMode, registration: allowRegistration, demoLogin: !publicMode, deviceLock: !!ctx.config.deviceLock }));
  r.post('/register', ah((req, res) => {
    if (!allowRegistration) throw forbidden('Registration is closed. Ask the studio admin for an account.');
    res.status(201).json(ctx.auth.register(req.body ?? {}));
  }));
  r.post('/login', ah((req, res) => {
    const name = req.body?.username;
    limiter.check(req.ip, name);
    try { const out = ctx.auth.login(req.body ?? {}); limiter.succeed(req.ip, name); res.json(out); }
    catch (e) { if (e.status === 401) limiter.fail(req.ip, name); throw e; }
  }));
  r.post('/demo-login', demoOnly, ah((req, res) => res.json(ctx.auth.demoLogin(req.body?.username))));
  r.get('/demo-accounts', demoOnly, ah((_req, res) => res.json({
    accounts: ctx.db.all(`SELECT username, display_name, role, avatar_url FROM users WHERE is_test = 1 AND status = 'active' ORDER BY CASE role WHEN 'admin' THEN 0 WHEN 'moderator' THEN 1 WHEN 'designer' THEN 2 ELSE 3 END, created_at`),
  })));
  r.post('/logout', requireAuth, ah((req, res) => { ctx.auth.logout(req.token); res.json({ ok: true }); }));
  r.get('/me', requireAuth, ah((req, res) => res.json({ user: ctx.users.privateView(req.user.id), permissions: permissionsFor(req.user.role) })));
  r.post('/password', requireAuth, ah((req, res) => { ctx.auth.changePassword(req.user.id, req.body?.current, req.body?.next, { minLength: publicMode ? 10 : 6 }); res.json({ ok: true }); }));
  r.get('/roles', (_req, res) => res.json({ roles: ROLES, permissions: PERMISSIONS }));
  return r;
}
