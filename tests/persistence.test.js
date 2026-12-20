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
