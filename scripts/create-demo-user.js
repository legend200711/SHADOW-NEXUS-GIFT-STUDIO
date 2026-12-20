// Create an additional test account from the command line.
//   npm run create-user -- --username test_pilot [--name "Test Pilot"] [--role member|designer|moderator|admin] [--password nexus123] [--coins 5000] [--bio "..."]
import { parseArgs } from 'node:util';
import { loadConfig } from '../server/src/config.js';
import { createContext } from '../server/src/app.js';
import { ROLES } from '../server/src/auth/permissions.js';
import { DEMO_PASSWORD } from '../server/src/db/seed-data.js';

const { values: a } = parseArgs({
  options: {
    username: { type: 'string' }, name: { type: 'string' }, role: { type: 'string', default: 'member' },
    password: { type: 'string', default: DEMO_PASSWORD }, coins: { type: 'string' }, bio: { type: 'string' },
    help: { type: 'boolean', short: 'h' },
  },
});
if (a.help || !a.username) {
  console.log('Usage: npm run create-user -- --username <name> [--name "Display Name"] [--role member|designer|moderator|admin] [--password <pw>] [--coins <n>] [--bio "..."]');
  process.exit(a.help ? 0 : 1);
}
if (!ROLES[a.role]) { console.error(`Unknown role "${a.role}". Choose one of: ${Object.keys(ROLES).join(', ')}`); process.exit(1); }

const config = loadConfig();
if (config.publicMode && (a.password === DEMO_PASSWORD || a.password.length < 10)) {
  console.error('Public mode: pass --password with at least 10 characters (the shared demo password is disabled).');
  process.exit(1);
}
const ctx = createContext(config);
try {
  const { user } = ctx.auth.register({ username: a.username, displayName: a.name ?? a.username, password: a.password });
  ctx.db.tx(() => {
    if (a.role !== 'member') ctx.db.run('UPDATE users SET role = ? WHERE id = ?', a.role, user.id);
    if (a.bio) ctx.db.run('UPDATE users SET bio = ? WHERE id = ?', a.bio, user.id);
  });
  if (a.coins !== undefined) {
    const target = Number(a.coins);
    if (!Number.isInteger(target) || target < 0) throw new Error('--coins must be a non-negative integer');
    const { balance } = ctx.wallet.get(user.id);
    if (target !== balance) ctx.wallet.adminAdjust(null, { userId: user.id, amount: target - balance, reason: 'Starting balance set by create-demo-user script' });
  }
  const final = ctx.users.privateView(user.id);
  console.log(`Created test account @${final.username} (${a.role}) — email ${final.email}, password "${a.password}", balance ${ctx.wallet.get(user.id).balance} coins.`);
} catch (e) {
  console.error(`Could not create user: ${e.message}`);
  process.exitCode = 1;
} finally {
  ctx.db.close();
}
