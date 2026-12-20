// Seed the local development database with demo data.
//   npm run seed           -> seed only if the database is empty
//   npm run reset          -> delete the local database + uploads and reseed from scratch
import fs from 'node:fs';
import { loadConfig } from '../server/src/config.js';
import { createContext } from '../server/src/app.js';
import { seedIfEmpty } from '../server/src/db/seed.js';
import { runMigrations } from '../server/src/db/migrations.js';
import { DEMO_PASSWORD } from '../server/src/db/seed-data.js';

const config = loadConfig();
const reset = process.argv.includes('--reset');

if (reset) {
  if (config.dbPath === ':memory:') throw new Error('Nothing to reset for an in-memory database.');
  for (const f of [config.dbPath, `${config.dbPath}-wal`, `${config.dbPath}-shm`]) fs.rmSync(f, { force: true });
  fs.rmSync(config.uploadDir, { recursive: true, force: true });
  fs.rmSync(config.assetDir, { recursive: true, force: true });
  console.log(`Removed local database ${config.dbPath}, uploads in ${config.uploadDir} and artwork in ${config.assetDir}`);
}

const ctx = createContext(config);
const result = seedIfEmpty(ctx);
for (const m of await runMigrations(ctx)) console.log(`Migration ${m}`);
const count = (t) => ctx.db.get(`SELECT COUNT(*) n FROM ${t}`).n;
console.log(result ? 'Seeded demo data.' : 'Database already contains data; nothing seeded (use `npm run reset` to start over).');
console.log(`  users: ${count('users')}  posts: ${count('posts')}  gifts: ${count('gifts')}  categories: ${count('gift_categories')}  gift transactions: ${count('gift_transactions')}`);
if (result) console.log(`  All demo accounts use the test password "${DEMO_PASSWORD}".`);
ctx.db.close();
