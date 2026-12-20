// Public hosting hardening. Runs at startup when STUDIO_PUBLIC=true.
//  - requires an owner admin account (OWNER_USERNAME / OWNER_PASSWORD, password ≥ 12 chars)
//  - makes the shared demo password unusable on every account (seeded demo accounts keep their content)
import crypto from 'node:crypto';
import { hashPassword, verifyPassword } from './passwords.js';
import { DEMO_PASSWORD } from '../db/seed-data.js';

export function preparePublicMode(ctx) {
  const { db, config } = ctx;
  const username = String(config.ownerUsername || '').trim();
  const password = String(config.ownerPassword || '');
  if (!/^[A-Za-z0-9_]{3,24}$/.test(username)) throw new Error('Public mode needs OWNER_USERNAME (3–24 letters, numbers or _).');
  if (password.length < 12) throw new Error('Public mode needs OWNER_PASSWORD with at least 12 characters.');
  if (password === DEMO_PASSWORD) throw new Error('OWNER_PASSWORD must not be the demo password.');

  // One-time: kill the shared demo password on every existing account (recorded in meta so restarts stay fast).
  let scrambled = 0;
  const done = db.get("SELECT value FROM meta WHERE key = 'public_demo_passwords_disabled'");
  if (!done) db.tx(() => {
    for (const u of db.all('SELECT id, password_hash FROM users')) {
      if (verifyPassword(DEMO_PASSWORD, u.password_hash)) {
        db.run('UPDATE users SET password_hash = ? WHERE id = ?', hashPassword(crypto.randomBytes(24).toString('base64url')), u.id);
        db.run('DELETE FROM sessions WHERE user_id = ?', u.id);
        scrambled++;
      }
    }
    db.run("INSERT OR REPLACE INTO meta (key, value) VALUES ('public_demo_passwords_disabled', ?)", new Date().toISOString());
  });

  let owner = ctx.users.byUsername(username);
  let created = false;
  if (!owner) {
    owner = ctx.users.create({ username, displayName: username, email: `${username.toLowerCase()}@studio.owner.local`, passwordHash: hashPassword(password), role: 'admin' });
    db.run('UPDATE users SET is_test = 0 WHERE id = ?', owner.id);
    ctx.activity.log(owner.id, 'owner.create', 'user', owner.id);
    created = true;
  } else {
    if (owner.role !== 'admin' || owner.status !== 'active') db.run("UPDATE users SET role = 'admin', status = 'active' WHERE id = ?", owner.id);
    // OWNER_PASSWORD is applied when the owner is created, or again when OWNER_RESET_PASSWORD=true (account recovery).
    if (config.ownerResetPassword) {
      db.run('UPDATE users SET password_hash = ? WHERE id = ?', hashPassword(password), owner.id);
      db.run('DELETE FROM sessions WHERE user_id = ?', owner.id);
    }
  }
  return { owner: username, created, scrambled };
}
