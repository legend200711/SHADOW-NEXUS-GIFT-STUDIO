// Independent configuration. Reads ./.env (if present) then process.env.
// There are deliberately NO production endpoints or credentials here.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

function loadDotEnv() {
  const file = path.join(ROOT, '.env');
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2];
  }
}
loadDotEnv();

const env = process.env;
const resolvePath = (p) => (p === ':memory:' ? p : path.resolve(ROOT, p));

export function loadConfig(overrides = {}) {
  return {
    port: Number(env.PORT ?? 4180),
    host: env.HOST ?? '127.0.0.1',
    dbPath: resolvePath(env.STUDIO_DB_PATH ?? './data/studio.db'),
    uploadDir: resolvePath(env.STUDIO_UPLOAD_DIR ?? './data/uploads'),
    startingBalance: Number(env.STARTING_BALANCE ?? 5000),
    dailyReward: Number(env.DAILY_REWARD ?? 250),
    sessionTtlHours: Number(env.SESSION_TTL_HOURS ?? 168),
    autoSeed: (env.AUTO_SEED ?? 'true') !== 'false',
    maxUploadBytes: 5 * 1024 * 1024,
    ...overrides,
  };
}
