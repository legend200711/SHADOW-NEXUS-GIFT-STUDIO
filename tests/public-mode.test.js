// Public hosting mode: demo shortcuts off, shared password dead, owner admin, closed registration, admin-made accounts.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { boot, client, login, tempDir } from './helpers.js';
import { startServer } from '../server/index.js';

const OWNER = { ownerUsername: 'studio_owner', ownerPassword: 'correct-horse-battery' };
let S, dir;
before(async () => { dir = tempDir('snx-public'); S = await boot({ dir, publicMode: true, allowRegistration: false, ...OWNER }); });
after(async () => { await S?.close(); });

test('refuses to start without a strong owner password', async () => {
  const d = tempDir('snx-public-bad');
  const base = { port: 0, host: '127.0.0.1', dbPath: path.join(d, 'studio.db'), uploadDir: path.join(d, 'up'), quiet: true, publicMode: true };
  await assert.rejects(startServer({ ...base, ownerUsername: 'boss', ownerPassword: 'short' }), /at least 12/);
  await assert.rejects(startServer({ ...base, ownerUsername: '', ownerPassword: 'long-enough-password' }), /OWNER_USERNAME/);
});

test('health and sign-in config report public mode', async () => {
  const c = client(S.base);
  assert.equal((await c.get('/health')).mode, 'public');
  assert.deepEqual(await c.get('/auth/config').then(({ status, ...x }) => x), { publicMode: true, registration: false, demoLogin: false, deviceLock: false });
});

test('demo shortcuts are gone and the shared demo password no longer works', async () => {
  const c = client(S.base);
  assert.equal((await c.get('/auth/demo-accounts')).status, 404);
  assert.equal((await c.post('/auth/demo-login', { username: 'nexus_admin' })).status, 404);
  for (const u of ['nexus_admin', 'kai_storm']) assert.equal((await c.post('/auth/login', { username: u, password: 'nexus123' })).status, 401);
  assert.equal((await c.post('/auth/register', { username: 'drive_by', password: 'whatever123' })).status, 403);
});

test('owner signs in as admin; demo content is still there', async () => {
  const owner = await login(S.base, OWNER.ownerUsername, OWNER.ownerPassword);
  assert.equal(owner.user.role, 'admin');
  assert.ok((await owner.get('/gifts')).gifts.length >= 30);
  assert.ok((await owner.get('/admin/users')).users.length >= 14);
});

test('admin creates accounts and sets passwords; minimum length enforced', async () => {
  const owner = await login(S.base, OWNER.ownerUsername, OWNER.ownerPassword);
  assert.equal((await owner.post('/admin/users', { username: 'tester_one', password: 'short' })).status, 400);
  const made = await owner.post('/admin/users', { username: 'tester_one', displayName: 'Tester One', role: 'designer', password: 'tester-one-pass' });
  assert.equal(made.status, 201);
  const t = await login(S.base, 'tester_one', 'tester-one-pass');
  assert.equal(t.user.role, 'designer');
  assert.equal((await t.get('/wallet')).wallet.balance, 5000);

  const kai = (await owner.get('/admin/users?q=kai_storm')).users[0];
  assert.equal((await owner.put(`/admin/users/${kai.id}/password`, { password: 'kai-new-password' })).status, 200);
  const k = await login(S.base, 'kai_storm', 'kai-new-password');
  assert.equal((await k.post('/admin/users', { username: 'nope_nope', password: 'abcdefghijkl' })).status, 403, 'members cannot create accounts');
  assert.equal((await owner.put(`/admin/users/${owner.user.id}/password`, { password: 'another-long-pass' })).status, 400, 'own password via Settings only');
});

test('repeated failed sign-ins are rate limited', async () => {
  const c = client(S.base);
  let last;
  for (let i = 0; i < 11; i++) last = await c.post('/auth/login', { username: 'ivy_lumen', password: `wrong-${i}` });
  assert.equal(last.status, 429);
});

test('restart keeps the owner password and can reset it on request', async () => {
  await S.close();
  const opts = { dir, publicMode: true, allowRegistration: false, ownerUsername: OWNER.ownerUsername, ownerPassword: 'a-different-password' };
  S = await boot(opts);
  await login(S.base, OWNER.ownerUsername, OWNER.ownerPassword); // unchanged: env password only applies at creation
  await S.close();
  S = await boot({ ...opts, ownerResetPassword: true });
  await login(S.base, OWNER.ownerUsername, 'a-different-password');
});
