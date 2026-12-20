// Shadow Nexus Gift Studio — standalone development server.
// Uses ONLY a local SQLite database and simulated coins. No production services are contacted.
import { loadConfig } from './src/config.js';
import { createContext, createApp } from './src/app.js';
import { seedIfEmpty } from './src/db/seed.js';

export async function startServer(overrides = {}) {
  const config = loadConfig(overrides);
  const ctx = createContext(config);
  if (config.autoSeed) {
    const seeded = seedIfEmpty(ctx);
    if (seeded && !overrides.quiet) console.log(`[studio] seeded demo data: ${seeded.users} users, ${seeded.gifts} gifts, ${seeded.posts} posts`);
  }
  const app = createApp(ctx);
  const server = await new Promise((resolve) => {
    const s = app.listen(config.port, config.host, () => resolve(s));
  });
  const close = () => new Promise((resolve) => {
    server.closeAllConnections?.();
    server.close(() => { ctx.db.close(); resolve(); });
  });
  return { ctx, app, server, close, port: server.address().port };
}

const isMain = process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href;
if (isMain) {
  const { port, close, ctx } = await startServer();
  console.log(`[studio] Shadow Nexus Gift Studio running → http://localhost:${port}`);
  console.log(`[studio] database: ${ctx.config.dbPath}  (local, independent)`);
  const shutdown = async () => { await close(); process.exit(0); };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
