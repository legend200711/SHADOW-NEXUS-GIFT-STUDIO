import { Router } from 'express';
import { ah } from '../../core/errors.js';
import { requirePermission } from '../../auth/middleware.js';
import { PERMISSIONS, ROLES } from '../../auth/permissions.js';

export function adminRoutes(ctx) {
  const r = Router();
  const P = requirePermission;
  r.use(P('admin.access'));
  r.get('/overview', ah((_req, res) => res.json({ overview: ctx.admin.overview() })));
  r.get('/roles', (_req, res) => res.json({ roles: ROLES, permissions: PERMISSIONS }));
  r.get('/users', P('users.view'), ah((req, res) => res.json({ users: ctx.admin.users(req.query) })));
  r.post('/users', P('users.manage'), ah((req, res) => res.status(201).json({ user: ctx.admin.createUser(req.user.id, req.body ?? {}) })));
  r.put('/users/:id/password', P('users.manage'), ah((req, res) => res.json(ctx.admin.setPassword(req.user.id, req.params.id, req.body?.password))));
  // Approved devices (only when DEVICE_LOCK is on).
  const lock = (_req, res, next) => (ctx.deviceLock ? next() : res.status(404).json({ error: { code: 'not_found', message: 'Device lock is off.' } }));
  r.get('/devices', P('users.manage'), lock, ah((req, res) => res.json({ devices: ctx.deviceLock.list(req.device?.id), limit: ctx.deviceLock.limit })));
  r.delete('/devices/:id', P('users.manage'), lock, ah((req, res) => res.json(ctx.deviceLock.revoke(req.user.id, req.params.id))));
  r.put('/users/:id/role', P('users.manage'), ah((req, res) => res.json({ user: ctx.admin.setRole(req.user.id, req.params.id, req.body?.role) })));
  r.put('/users/:id/status', P('users.manage'), ah((req, res) => res.json(ctx.admin.setStatus(req.user.id, req.params.id, req.body?.status))));
  r.get('/gifts', P('gifts.manage'), ah((req, res) => res.json({ gifts: ctx.catalog.list({ includeAll: true, ...req.query }) })));
  r.get('/categories', ah((_req, res) => res.json({ categories: ctx.catalog.categories({ includeInactive: true }) })));
  r.post('/categories', P('categories.manage'), ah((req, res) => res.status(201).json({ category: ctx.catalog.saveCategory(req.user.id, req.body ?? {}) })));
  r.put('/categories/:id', P('categories.manage'), ah((req, res) => res.json({ category: ctx.catalog.saveCategory(req.user.id, req.body ?? {}, req.params.id) })));
  r.get('/transactions', P('transactions.view'), ah((req, res) => res.json({ transactions: ctx.admin.transactions(req.query) })));
  r.post('/coins/adjust', P('coins.manage'), ah((req, res) => res.json(ctx.wallet.adminAdjust(req.user.id, req.body ?? {}))));
  r.get('/promo-codes', P('coins.manage'), ah((_req, res) => res.json({ promoCodes: ctx.admin.promoCodes() })));
  r.post('/promo-codes', P('coins.manage'), ah((req, res) => res.status(201).json({ promoCode: ctx.admin.createPromo(req.user.id, req.body ?? {}) })));
  r.put('/promo-codes/:code', P('coins.manage'), ah((req, res) => res.json({ promoCode: ctx.admin.togglePromo(req.user.id, req.params.code, !!req.body?.active) })));
  r.get('/stats/gifts', P('stats.view'), ah((_req, res) => res.json({ stats: ctx.admin.giftStats() })));
  r.get('/reports', P('moderation.manage'), ah((req, res) => res.json({ reports: ctx.admin.reports(req.query) })));
  r.post('/reports/:id/resolve', P('moderation.manage'), ah((req, res) => res.json(ctx.admin.resolveReport(req.user.id, req.params.id, req.body ?? {}))));
  r.get('/posts', P('moderation.manage'), ah((_req, res) => res.json({ posts: ctx.admin.recentPosts() })));
  r.put('/posts/:id/hidden', P('moderation.manage'), ah((req, res) => res.json(ctx.admin.moderatePost(req.user.id, req.params.id, !!req.body?.hidden, req.body?.reason))));
  r.get('/logs', P('logs.view'), ah((req, res) => res.json({ logs: ctx.admin.logs(req.query) })));
  return r;
}
