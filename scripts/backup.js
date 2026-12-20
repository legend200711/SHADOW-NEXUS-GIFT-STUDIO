// Back up the studio database and uploads to a timestamped folder.
//   npm run backup                 -> ~/storage/shared/Download/GiftStudioBackups (Android/Termux, if storage is set up)
//                                     otherwise ./backups
//   npm run backup -- --out <dir>  -> custom location
// Safe while the studio is running: the database is copied with SQLite's VACUUM INTO (a consistent snapshot).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { DatabaseSync } from 'node:sqlite';
import { ROOT, loadConfig } from '../server/src/config.js';

const { values: a } = parseArgs({ options: { out: { type: 'string' } } });
const config = loadConfig();
if (config.dbPath === ':memory:' || !fs.existsSync(config.dbPath)) { console.error(`No database found at ${config.dbPath}. Start the studio once first.`); process.exit(1); }

const androidShared = path.join(os.homedir(), 'storage', 'shared');
const base = path.resolve(a.out ?? (fs.existsSync(androidShared) ? path.join(androidShared, 'Download', 'GiftStudioBackups') : path.join(ROOT, 'backups')));
const stamp = new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);
const dest = path.join(base, `studio-backup-${stamp}`);
fs.mkdirSync(dest, { recursive: true });

// Snapshot into a temp file on local storage first (shared/SD storage can be slow or lack file locking), then copy.
const tmp = path.join(os.tmpdir(), `studio-snapshot-${process.pid}.db`);
fs.rmSync(tmp, { force: true });
const db = new DatabaseSync(config.dbPath);
db.exec('PRAGMA busy_timeout = 5000');
db.prepare('VACUUM INTO ?').run(tmp);
db.close();
fs.copyFileSync(tmp, path.join(dest, 'studio.db'));
fs.rmSync(tmp, { force: true });

let files = 0;
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : files++));
for (const [src, name] of [[config.uploadDir, 'uploads'], [config.assetDir, 'assets']]) { // assets = artwork library (originals + edits)
  if (!fs.existsSync(src)) continue;
  fs.cpSync(src, path.join(dest, name), { recursive: true });
  walk(path.join(dest, name));
}
fs.writeFileSync(path.join(dest, 'README.txt'), `Shadow Nexus Gift Studio backup (${new Date().toISOString()})\nRestore with:  npm run restore -- "${dest}"\n`);
const mb = (fs.statSync(path.join(dest, 'studio.db')).size / 1048576).toFixed(2);
console.log(`Backup saved: ${dest}\n  database ${mb} MB, ${files} artwork/upload file(s)`);
