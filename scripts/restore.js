// Restore a backup made by `npm run backup`. Stop the studio first.
//   npm run restore -- <backup-folder>
// The current database and uploads are kept next to it as *.before-restore-<time> (nothing is deleted).
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { loadConfig } from '../server/src/config.js';

const src = process.argv[2];
if (!src) { console.error('Usage: npm run restore -- <backup-folder>'); process.exit(1); }
const dir = path.resolve(src);
const dbFile = path.join(dir, 'studio.db');
if (!fs.existsSync(dbFile)) { console.error(`No studio.db in ${dir}`); process.exit(1); }
try { // must be a readable studio database
  const t = new DatabaseSync(dbFile, { readOnly: true });
  t.prepare("SELECT COUNT(*) n FROM users").get(); t.close();
} catch (e) { console.error(`That backup's database can't be read: ${e.message}`); process.exit(1); }

const config = loadConfig();
const running = await fetch(`http://127.0.0.1:${config.port}/api/health`).then(() => true, () => false);
if (running) { console.error(`The studio is running on port ${config.port}. Stop it first (Android: bash scripts/android/stop.sh), then run restore again.`); process.exit(1); }

const stamp = new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);
const keep = (p) => { if (fs.existsSync(p)) fs.renameSync(p, `${p}.before-restore-${stamp}`); };
for (const ext of ['', '-wal', '-shm']) keep(config.dbPath + ext); // keep the old database complete, with its journal
keep(config.uploadDir);
keep(config.assetDir);
fs.mkdirSync(path.dirname(config.dbPath), { recursive: true });
fs.copyFileSync(dbFile, config.dbPath);
if (fs.existsSync(path.join(dir, 'uploads'))) fs.cpSync(path.join(dir, 'uploads'), config.uploadDir, { recursive: true });
if (fs.existsSync(path.join(dir, 'assets'))) fs.cpSync(path.join(dir, 'assets'), config.assetDir, { recursive: true });
console.log(`Restored ${dir}\n  previous data kept as *.before-restore-${stamp}. Start the studio again.`);
