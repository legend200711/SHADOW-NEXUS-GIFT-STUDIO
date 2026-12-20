import fs from 'node:fs';
// Composition root: wires the independent modules together and builds the HTTP app.
import path from 'node:path';
import express from 'express';
import { ROOT } from './config.js';
import { openDatabase } from './db/connection.js';
import { errorHandler, unauthorized } from './core/errors.js';
import { subscribe } from './core/events.js';
import { makeActivity } from './core/activity.js';
import { makeAuth } from './auth/service.js';
import { authMiddleware } from './auth/middleware.js';
import { authRoutes } from './auth/routes.js';
import { makeDeviceLock } from './auth/device-lock.js';
import { makeUsers } from './modules/users/service.js';
import { userRoutes } from './modules/users/routes.js';
import { makeSocial } from './modules/social/service.js';
import { socialRoutes } from './modules/social/routes.js';
import { makeMessages } from './modules/messages/service.js';
import { messageRoutes } from './modules/messages/routes.js';
import { makeNotifications } from './modules/notifications/service.js';
import { notificationRoutes } from './modules/notifications/routes.js';
import { makeCatalog } from './modules/catalog/service.js';
import { catalogRoutes } from './modules/catalog/routes.js';
import { artRoutes } from './modules/catalog/art-routes.js';
import { makeGifting } from './modules/gifting/service.js';
import { giftingRoutes } from './modules/gifting/routes.js';
import { makeWallet } from './modules/wallet/service.js';
import { makeEarnings } from './modules/earnings/service.js';
import { earningsRoutes } from './modules/earnings/routes.js';
import { walletRoutes } from './modules/wallet/routes.js';
import { makeInventory } from './modules/inventory/service.js';
import { inventoryRoutes } from './modules/inventory/routes.js';
import { makeLab } from './modules/lab/service.js';
import { labRoutes } from './modules/lab/routes.js';
import { makeAdmin } from './modules/admin/service.js';
import { adminRoutes } from './modules/admin/routes.js';
import { uploadRoutes } from './modules/uploads/routes.js';
import { makeAssets } from './modules/assets/service.js';
import { assetRoutes, assetFileRoute } from './modules/assets/routes.js';
import { makeProjects } from './modules/projects/service.js';
import { projectRoutes, presetRoutes, templateRoutes } from './modules/projects/routes.js';
import { makeTestlab } from './modules/testlab/service.js';
import { testlabRoutes } from './modules/testlab/routes.js';

export function createContext(config) {
  const ctx = { config, db: openDatabase(config.dbPath) };
  ctx.activity = makeActivity(ctx);
  ctx.wallet = makeWallet(ctx);
  ctx.users = makeUsers(ctx);
  ctx.auth = makeAuth(ctx);
  ctx.notifications = makeNotifications(ctx);
  ctx.social = makeSocial(ctx);
  ctx.messages = makeMessages(ctx);
  ctx.catalog = makeCatalog(ctx);
  ctx.earnings = makeEarnings(ctx);
  ctx.gifting = makeGifting(ctx);
  ctx.inventory = makeInventory(ctx);
  ctx.lab = makeLab(ctx);
  ctx.admin = makeAdmin(ctx);
  ctx.assets = makeAssets(ctx);
  ctx.projects = makeProjects(ctx);
  ctx.testlab = makeTestlab(ctx);
  return ctx;
}

export function createApp(ctx) {
  const app = express();
  app.disable('x-powered-by');
  if (ctx.config.publicMode) app.set('trust proxy', 1); // behind the host's HTTPS proxy (Render, Fly, Railway…)
  app.use(['/api/projects', '/api/gifts'], express.json({ limit: '8mb' })); // project documents
  app.use(express.json({ limit: '1mb' }));
  app.use((_req, res, next) => {
    res.set({ 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer' });
    if (ctx.config.publicMode) res.set('Strict-Transport-Security', 'max-age=15552000');
    next();
  });
  if (ctx.config.deviceLock) {
    ctx.deviceLock = makeDeviceLock(ctx);
    app.use(ctx.deviceLock.middleware); // nothing below is reachable from an unapproved device
    app.use(ctx.deviceLock.router);
  }

  const api = express.Router();
  api.use(authMiddleware(ctx));
  api.get('/health', (_req, res) => res.json(ctx.config.deviceLock ? { ok: true } : { ok: true, service: 'shadow-nexus-gift-studio', mode: ctx.config.publicMode ? 'public' : 'standalone-development', database: ctx.config.dbPath === ':memory:' ? 'memory' : 'local-sqlite', payments: 'simulated' }));
  api.use('/auth', authRoutes(ctx));
  api.use('/users', userRoutes(ctx));
  api.use('/social', socialRoutes(ctx));
  api.use('/messages', messageRoutes(ctx));
  api.use('/notifications', notificationRoutes(ctx));
  api.use('/gifts', giftingRoutes(ctx));   // /gifts/send, /gifts/history (registered before /:id catalog lookups)
  api.use('/gifts', catalogRoutes(ctx));
  api.use('/wallet', walletRoutes(ctx));
  api.use('/earnings', earningsRoutes(ctx));
  api.use('/inventory', inventoryRoutes(ctx));
  api.use('/lab', labRoutes(ctx));
  api.use('/admin', adminRoutes(ctx));
  api.use('/uploads', uploadRoutes(ctx));
  api.use('/assets', assetRoutes(ctx));
  api.use('/projects', projectRoutes(ctx));
  api.use('/presets', presetRoutes(ctx));
  api.use('/templates', templateRoutes(ctx));
  api.use('/testlab', testlabRoutes(ctx));
  // Open a catalog gift in the editor (creates its project on first open).
  api.post('/gifts/:id/project', (req, res, next) => {
    if (!req.user) return next(unauthorized());
    try { res.json({ project: ctx.projects.forGift(req.user, req.params.id, { doc: req.body?.doc }) }); } catch (e) { next(e); }
  });

  // Realtime stream (Server-Sent Events). EventSource can't send headers, so the token comes as ?token=.
  api.get('/events', (req, res, next) => {
    if (!req.user) return next(unauthorized());
    res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
    res.flushHeaders();
    res.write(`event: ready\ndata: ${JSON.stringify({ userId: req.user.id })}\n\n`);
    const unsubscribe = subscribe(req.user.id, res);
    const ping = setInterval(() => res.write(': ping\n\n'), 25_000);
    req.on('close', () => { clearInterval(ping); unsubscribe(); });
  });
  api.use((_req, res) => res.status(404).json({ error: { code: 'not_found', message: 'Unknown API route.' } }));
  app.use('/api', api);

  app.use('/assets', assetFileRoute(ctx));
  app.use('/art', artRoutes(ctx));
  app.use('/uploads', express.static(ctx.config.uploadDir, { maxAge: '1h', setHeaders: (res, p) => { if (p.endsWith('.svg')) res.set('Content-Security-Policy', "script-src 'none'"); } }));
  app.use('/shared', express.static(path.join(ROOT, 'shared')));
  app.use(express.static(path.join(ROOT, 'client'), { extensions: ['html'], index: false }));
  // The 3D studio (client/app, built from studio3d/) is the main application. The 2D shell stays at /classic.html.
  const APP_INDEX = path.join(ROOT, 'client', 'app', 'index.html');
  const CLASSIC_INDEX = path.join(ROOT, 'client', 'classic.html');
  app.get(/^\/(?!api|art|assets|uploads|shared).*/, (_req, res) => res.sendFile(fs.existsSync(APP_INDEX) ? APP_INDEX : CLASSIC_INDEX));
  app.use(errorHandler);
  return app;
}
