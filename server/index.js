// Shadow Nexus Gift Studio — standalone development server.
// Uses ONLY a local SQLite database and simulated coins. No production services are contacted.
import { loadConfig } from './src/config.js';
import { createContext, createApp } from './src/app.js';
import { seedIfEmpty } from './src/db/seed.js';
import { runMigrations } from './src/db/migrations.js';
import { preparePublicMode } from './src/auth/public-mode.js';

export async function startServer(overrides = {}) {
  const config = loadConfig(overrides);
  const ctx = createContext(config);
  if (config.autoSeed) {
    const seeded = seedIfEmpty(ctx);
    if (seeded && !overrides.quiet) console.log(`[studio] seeded demo data: ${seeded.users} users, ${seeded.gifts} gifts, ${seeded.posts} posts`);
  }
  for (const m of await runMigrations(ctx)) if (!overrides.quiet) console.log(`[studio] migration ${m}`);
  try { const n = ctx.assets.collectGarbage(); if (n && !overrides.quiet) console.log(`[studio] removed ${n} unused derived image(s)`); } catch (e) { console.warn('[studio] asset cleanup skipped:', e.message); }
  if (config.publicMode) {
    const p = preparePublicMode(ctx); // throws (and the server refuses to start) if the owner account is not configured
    if (!overrides.quiet) console.log(`[studio] PUBLIC MODE: owner admin @${p.owner}${p.created ? ' created' : ''}; demo login off; registration ${config.allowRegistration ? 'open' : 'closed'}${p.scrambled ? `; demo password disabled on ${p.scrambled} accounts` : ''}`);
  }
  if (config.deviceLock) {
    if (!config.publicMode) throw new Error('DEVICE_LOCK needs public mode (STUDIO_PUBLIC=true) so there is an owner account to approve devices.');
    if (config.deviceReset) {
      const n = ctx.db.run('DELETE FROM trusted_devices').changes;
      if (!overrides.quiet) console.log(`[studio] DEVICE_RESET: removed ${n} approved device(s). Approve your device again, then set DEVICE_RESET=false.`);
    }
    if (!overrides.quiet) console.log(`[studio] DEVICE LOCK on: ${ctx.db.get('SELECT COUNT(*) n FROM trusted_devices').n}/${Math.max(1, config.deviceLimit || 1)} device(s) approved`);
  }
  const app = createApp(ctx);
  const server = await new Promise((resolve, reject) => {
    const s = app.listen(config.port, config.host, () => resolve(s));
    s.once('error', (e) => { ctx.db.close(); reject(e.code === 'EADDRINUSE' ? new Error(`port ${config.port} is already in use`) : e); });
  });
  const close = () => new Promise((resolve) => {
    server.closeAllConnections?.();
    server.close(() => { ctx.db.close(); resolve(); });
  });
  return { ctx, app, server, close, port: server.address().port };
}

const isMain = process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href;
if (isMain) {
  let started;
  try { started = await startServer(); } catch (e) { console.error(`[studio] cannot start: ${e.message}`); process.exit(1); }
  const { port, close, ctx } = started;
  console.log(`[studio] Shadow Nexus Gift Studio running → http://localhost:${port}`);
  console.log(`[studio] database: ${ctx.config.dbPath}  (local, independent)`);
  const shutdown = async () => { await close(); process.exit(0); };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
