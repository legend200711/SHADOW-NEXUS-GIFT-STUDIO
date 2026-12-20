import { hashPassword, verifyPassword } from './passwords.js';
import { newId, now, token as newToken } from '../core/ids.js';
import { badRequest, conflict, unauthorized, forbidden } from '../core/errors.js';
import { str } from '../core/validate.js';

export function makeAuth(ctx) {
  const { db, config } = ctx;

  function createSession(userId) {
    const t = newToken();
    const expires = new Date(Date.now() + config.sessionTtlHours * 3600e3).toISOString();
    db.run('INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?,?,?,?)', t, userId, now(), expires);
    return t;
  }

  return {
    createSession,

    register(input) {
      const username = str(input.username, 'Username', { min: 3, max: 24, pattern: /^[a-zA-Z0-9_]+$/ });
      const displayName = str(input.displayName ?? input.username, 'Display name', { min: 1, max: 40 });
      const email = str(input.email || `${username.toLowerCase()}@test.nexus.local`, 'Email', { max: 120, pattern: /^[^@\s]+@[^@\s]+\.[^@\s]+$/ });
      const password = str(input.password, 'Password', { min: 6, max: 128, trim: false });
      if (db.get('SELECT 1 FROM users WHERE username = ?', username)) throw conflict('That username is taken.', 'username_taken');
      if (db.get('SELECT 1 FROM users WHERE email = ?', email)) throw conflict('That email is already registered.', 'email_taken');
      const user = ctx.users.create({ username, displayName, email, passwordHash: hashPassword(password), role: 'member' });
      ctx.activity.log(user.id, 'auth.register', 'user', user.id);
      return { token: createSession(user.id), user: ctx.users.privateView(user.id) };
    },

    login(input) {
      const login = str(input.username, 'Username', { min: 1, max: 120 });
      const password = str(input.password, 'Password', { min: 1, max: 128, trim: false });
      const row = db.get('SELECT * FROM users WHERE username = ? OR email = ?', login, login);
      if (!row || !verifyPassword(password, row.password_hash)) throw unauthorized('Incorrect username or password.');
      if (row.status === 'suspended') throw forbidden('This test account is suspended.');
      ctx.activity.log(row.id, 'auth.login', 'user', row.id);
      return { token: createSession(row.id), user: ctx.users.privateView(row.id) };
    },

    // Quick switch between seeded demo accounts (development convenience; test accounts only).
    demoLogin(username) {
      const row = db.get('SELECT * FROM users WHERE username = ? AND is_test = 1', username);
      if (!row) throw badRequest('Unknown demo account.');
      if (row.status === 'suspended') throw forbidden('This test account is suspended.');
      ctx.activity.log(row.id, 'auth.demo_login', 'user', row.id);
      return { token: createSession(row.id), user: ctx.users.privateView(row.id) };
    },

    logout(t) { db.run('DELETE FROM sessions WHERE token = ?', t); },

    userForToken(t) {
      if (!t) return null;
      const row = db.get(
        `SELECT u.id, u.username, u.display_name, u.role, u.status FROM sessions s JOIN users u ON u.id = s.user_id
         WHERE s.token = ? AND s.expires_at > ?`, t, now());
      if (!row || row.status !== 'active') return null;
      return row;
    },

    changePassword(userId, current, next, { minLength = 6 } = {}) {
      const row = db.get('SELECT password_hash FROM users WHERE id = ?', userId);
      if (!verifyPassword(String(current ?? ''), row.password_hash)) throw badRequest('Current password is incorrect.');
      const pw = str(next, 'New password', { min: minLength, max: 128, trim: false });
      db.run('UPDATE users SET password_hash = ? WHERE id = ?', hashPassword(pw), userId);
    },

    // Admin: set another account's password (signs that account out everywhere).
    setPassword(userId, next, { minLength = 6 } = {}) {
      const pw = str(next, 'Password', { min: minLength, max: 128, trim: false });
      db.run('UPDATE users SET password_hash = ? WHERE id = ?', hashPassword(pw), userId);
      db.run('DELETE FROM sessions WHERE user_id = ?', userId);
    },

    // Admin: create an account directly (works even when public registration is closed).
    createAccount(input, { minLength = 6 } = {}) {
      const username = str(input.username, 'Username', { min: 3, max: 24, pattern: /^[a-zA-Z0-9_]+$/ });
      const displayName = str(input.displayName || username, 'Display name', { min: 1, max: 40 });
      const password = str(input.password, 'Password', { min: minLength, max: 128, trim: false });
      const email = `${username.toLowerCase()}@test.nexus.local`;
      if (db.get('SELECT 1 FROM users WHERE username = ? OR email = ?', username, email)) throw conflict('That username is taken.', 'username_taken');
      return ctx.users.create({ username, displayName, email, passwordHash: hashPassword(password), role: input.role || 'member' });
    },
  };
}
