// Data must survive an application restart (local SQLite file).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boot, login, tempDir, key } from './helpers.js';

test('posts, wallet balances, gifts and inventory persist across restarts', async () => {
  const dir = tempDir('snx-persist');
  let s = await boot({ dir });
  let kai = await login(s.base, 'kai_storm');
  const luna = await login(s.base, 'luna_shade');
  const { post } = await kai.post('/social/posts', { body: 'Persist me ⚡' });
  const { gift } = await kai.get('/gifts/storm-orb');
  const k = key();
  const sent = await kai.post('/gifts/send', { giftId: gift.id, recipientId: luna.user.id, idempotencyKey: k });
  const balance = sent.wallet.balance;
  const inv = (await luna.get('/inventory/me')).items.length;
  const users = (await kai.get('/users')).users.length;
  await s.close();

  s = await boot({ dir });
  kai = await login(s.base, 'kai_storm');
  assert.equal((await kai.get('/users')).users.length, users, 'seed did not run twice');
  assert.equal((await kai.get(`/social/posts/${post.id}`)).post.body, 'Persist me ⚡');
  assert.equal((await kai.get('/wallet')).wallet.balance, balance);
  const luna2 = await login(s.base, 'luna_shade');
  assert.equal((await luna2.get('/inventory/me')).items.length, inv);
  assert.equal((await kai.get('/gifts/history?direction=sent')).transactions[0].id, sent.transaction.id);
  // replaying the same purchase after restart is still de-duplicated
  const replay = await kai.post('/gifts/send', { giftId: gift.id, recipientId: luna.user.id, idempotencyKey: k });
  assert.equal(replay.duplicate, true);
  assert.equal((await kai.get('/wallet')).wallet.balance, balance);
  await s.close();
});

test('a database from an earlier version is upgraded once: ledger rebuilt, Founder\'s Collection added, earnings backfilled', async () => {
  const { DatabaseSync } = await import('node:sqlite');
  const path = await import('node:path');
  const dir = tempDir('snx-upgrade');
  let s = await boot({ dir });
  const kai = await login(s.base, 'kai_storm');
  const luna = await login(s.base, 'luna_shade');
  const { gift } = await kai.get('/gifts/storm-orb');
  await kai.post('/gifts/send', { giftId: gift.id, recipientId: luna.user.id, idempotencyKey: key() });
  const balance = (await kai.get('/wallet')).wallet.balance;
  await s.close();

  // Turn it back into what an earlier version created.
  const db = new DatabaseSync(path.join(dir, 'studio.db'));
  db.exec('PRAGMA foreign_keys = OFF');
  const def = db.prepare("SELECT sql FROM sqlite_master WHERE name = 'coin_transactions'").get().sql;
  const txCount = db.prepare('SELECT COUNT(*) n FROM coin_transactions').get().n;
  db.exec(`BEGIN;
    ${def.replace(/CREATE TABLE (IF NOT EXISTS )?coin_transactions/, 'CREATE TABLE old_ct').replace(",'earnings_conversion'", '')};
    INSERT INTO old_ct SELECT * FROM coin_transactions; DROP TABLE coin_transactions; ALTER TABLE old_ct RENAME TO coin_transactions;
    CREATE INDEX idx_coin_tx_user ON coin_transactions(user_id, created_at);
    DROP TABLE creator_earnings;
    DELETE FROM gifts WHERE category_id = 'founders'; DELETE FROM gift_categories WHERE id = 'founders';
    DELETE FROM gifts WHERE category_id = 'holograms'; DELETE FROM gift_categories WHERE id = 'holograms';
    DELETE FROM meta WHERE key LIKE 'migration:%';
    COMMIT;`);
  assert.ok(!db.prepare("SELECT sql FROM sqlite_master WHERE name = 'coin_transactions'").get().sql.includes('earnings_conversion'));
  db.close();

  s = await boot({ dir });
  const k2 = await login(s.base, 'kai_storm');
  const l2 = await login(s.base, 'luna_shade');
  assert.equal((await k2.get('/wallet')).wallet.balance, balance, 'balances untouched');
  assert.equal((await k2.get('/wallet/transactions')).transactions.length > 0, true);
  const founders = (await k2.get('/gifts')).gifts.filter((g) => g.category?.id === 'founders' || g.categoryId === 'founders');
  assert.equal(founders.length, 6);
  const holos = (await k2.get('/gifts?category=holograms')).gifts;
  assert.equal(holos.length, 6, "the Founder's Hologram Series is added to existing databases");
  assert.ok(holos.every((g) => g.hasCreatorDoc && g.status === 'published'));
  const e = (await l2.get('/earnings')).earnings;
  assert.ok(e.lifetime >= Math.floor(gift.price / 2), 'past gifts were credited');
  const c = await l2.post('/earnings/convert', { amount: 10, idempotencyKey: key() });
  assert.equal(c.status, 200, 'new ledger type accepted after rebuild');
  await s.close();

  const check = new DatabaseSync(path.join(dir, 'studio.db'));
  assert.equal(check.prepare('SELECT COUNT(*) n FROM coin_transactions').get().n, txCount + 1);
  assert.deepEqual(check.prepare('PRAGMA foreign_key_check').all(), []);
  const lifetime = e.lifetime;
  check.close();
  // Migrations don't run again on the next start.
  s = await boot({ dir });
  assert.equal((await (await login(s.base, 'luna_shade')).get('/earnings')).earnings.lifetime, lifetime);
  await s.close();
});
