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
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (!m || process.env[m[1]] !== undefined) continue;
    let v = m[2];
    const q = v.match(/^(["'])(.*)\1$/);
    if (q) v = q[2];                                   // quoted: keep as-is (may contain #)
    else v = v.replace(/\s+#.*$/, '').trim();          // unquoted: strip inline "# comment"
    process.env[m[1]] = v;
  }
}
loadDotEnv();

const env = process.env;
const resolvePath = (p) => (p === ':memory:' ? p : path.resolve(ROOT, p));

const flag = (v, def) => (v === undefined || v === '' ? def : /^(1|true|yes|on)$/i.test(String(v)));

export function loadConfig(overrides = {}) {
  return {
    port: Number(env.PORT ?? 4180),
    host: env.HOST ?? '127.0.0.1',
    dbPath: resolvePath(env.STUDIO_DB_PATH ?? './data/studio.db'),
    uploadDir: resolvePath(env.STUDIO_UPLOAD_DIR ?? './data/uploads'),
    assetDir: resolvePath(env.STUDIO_ASSET_DIR ?? './data/assets'),
    assetMaxBytes: Number(env.ASSET_MAX_MB ?? 40) * 1024 * 1024,
    modelMaxBytes: Number(env.MODEL_MAX_MB ?? 40) * 1024 * 1024,
    startingBalance: Number(env.STARTING_BALANCE ?? 5000),
    // Simulated creator earnings: share of each received gift's price credited to the recipient (0–1).
    creatorShare: Math.min(1, Math.max(0, Number(env.CREATOR_SHARE ?? 0.9))),
    dailyReward: Number(env.DAILY_REWARD ?? 250),
    sessionTtlHours: Number(env.SESSION_TTL_HOURS ?? 168),
    autoSeed: (env.AUTO_SEED ?? 'true') !== 'false',
    maxUploadBytes: 5 * 1024 * 1024,
    // Public hosting mode: no one-click demo login, no shared demo password, closed registration, owner admin from env.
    publicMode: flag(env.STUDIO_PUBLIC, false),
    allowRegistration: flag(env.ALLOW_REGISTRATION, !flag(env.STUDIO_PUBLIC, false)),
    ownerUsername: env.OWNER_USERNAME ?? '',
    ownerPassword: env.OWNER_PASSWORD ?? '',
    ownerResetPassword: flag(env.OWNER_RESET_PASSWORD, false),
    // Device lock: only approved devices (approved with the owner login) can open the studio at all.
    deviceLock: flag(env.DEVICE_LOCK, false),
    deviceLimit: Number(env.DEVICE_LIMIT ?? 1),
    deviceReset: flag(env.DEVICE_RESET, false),
    ...overrides,
  };
}
