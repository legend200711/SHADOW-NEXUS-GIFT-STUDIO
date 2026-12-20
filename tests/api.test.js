// Integration tests for the studio API: auth, social, gifting, wallet, inventory, lab, admin and RBAC.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { boot, login, client, key } from './helpers.js';

let S;
const U = {};
before(async () => {
  S = await boot();
  for (const u of ['nexus_admin', 'vex_moderator', 'aria_designs', 'kai_storm', 'luna_shade', 'orion_blaze', 'mira_bloom', 'zane_volt', 'sable_night', 'ember_quinn', 'nova_rivers', 'rook_hollow', 'ivy_lumen']) U[u] = await login(S.base, u);
});
after(() => S.close());

const balance = async (c) => (await c.get('/wallet')).wallet.balance;
const gift = async (sku) => (await U.kai_storm.get(`/gifts/${sku}`)).gift;

describe('platform', () => {
  test('health reports standalone mode with simulated payments', async () => {
    const h = await client(S.base).get('/health');
    assert.equal(h.ok, true);
    assert.equal(h.mode, 'standalone-development');
    assert.equal(h.payments, 'simulated');
  });
  test('seed: ≥10 demo users, ≥30 gifts across the 10 required categories + Founder\'s Collection', async () => {
    const { users } = await U.kai_storm.get('/users');
    assert.ok(users.length >= 10);
    const { gifts } = await U.kai_storm.get('/gifts');
    assert.ok(gifts.length >= 30, `got ${gifts.length}`);
    const { categories } = await U.kai_storm.get('/gifts/categories');
    assert.deepEqual(categories.map((c) => c.name), ['Founders Collection', "Founder's Hologram Series", 'Hearts and Appreciation', 'Flowers and Nature', 'Animals and Companions', 'Royalty and Luxury', 'Music and Entertainment', 'Dark Fantasy and Supernatural', 'Celebrations and Everyday Gifts', 'Elements and Energy', 'Seasonal Collections', 'Legendary and Exclusive Collections', 'Mystery Gifts', 'Studio Creations']);
    const founders = gifts.filter((g) => g.category.id === 'founders');
    assert.equal(founders.length, 6, 'six Founder\'s Collection gifts');
    assert.deepEqual(founders.map((g) => [g.name, g.price]).sort((a, b) => a[1] - b[1]), [['Black Cat', 10], ['Shadow Lightning', 25], ['Blue Flame', 50], ['Wolf', 100], ['Grim Reaper', 200], ['STAY LEGENDARY', 300]]);
    for (const g of founders) assert.ok(g.protected && g.hasCreatorDoc && g.purchasable, `${g.name} is a protected, playable Founders gift`);
    for (const g of gifts) {
      for (const f of ['id', 'name', 'description', 'price', 'rarity', 'artworkUrl', 'animation', 'category', 'availability']) assert.ok(g[f] !== undefined && g[f] !== '', `${g.name} missing ${f}`);
      assert.ok(g.animation.effects.length > 0);
    }
    assert.equal(new Set(gifts.map((g) => g.id)).size, gifts.length, 'ids unique');
  });
  test('gift artwork: the 3D render, with the original SVG badge still served', async () => {
    const g = await gift('storm-orb');
    assert.equal(g.artworkUrl, '/img/gifts3d/classic/storm-orb.webp');
    assert.equal((await fetch(S.base + g.artworkUrl)).status, 200);
    const res = await fetch(`${S.base}/art/gift/${g.id}.svg`);
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type'), /svg/);
    assert.match(await res.text(), /<svg/);
  });
});

describe('authentication', () => {
  test('all demo accounts can log in independently', async () => {
    const tokens = new Set(Object.values(U).map((c) => c.token));
    assert.equal(tokens.size, 13);
    const me = await U.luna_shade.get('/auth/me');
    assert.equal(me.user.username, 'luna_shade');
  });
  test('wrong password is rejected', async () => {
    const r = await client(S.base).post('/auth/login', { username: 'kai_storm', password: 'nope' });
    assert.equal(r.status, 401);
  });
  test('registration creates a test account with a starting balance', async () => {
    const r = await client(S.base).post('/auth/register', { username: 'new_tester', displayName: 'New Tester', password: 'secret12' });
    assert.equal(r.status, 201);
    assert.equal(r.user.wallet.balance, 5000);
    assert.equal(r.user.role, 'member');
    const dup = await client(S.base).post('/auth/register', { username: 'NEW_TESTER', password: 'secret12' });
    assert.equal(dup.status, 409);
  });
  test('unauthenticated API access is refused', async () => {
    assert.equal((await client(S.base).get('/social/posts')).status, 401);
    assert.equal((await client(S.base, 'bogus').get('/wallet')).status, 401);
  });
});

describe('social', () => {
  test('create post, like, comment → author notified', async () => {
    const before = (await U.luna_shade.get('/notifications')).notifications.length;
    const { post, status } = await U.luna_shade.post('/social/posts', { body: 'Test post from Luna' });
    assert.equal(status, 201);
    const like = await U.kai_storm.post(`/social/posts/${post.id}/like`);
    assert.equal(like.likes, 1);
    await U.kai_storm.post(`/social/posts/${post.id}/like`); // idempotent
    assert.equal((await U.kai_storm.get(`/social/posts/${post.id}`)).post.likes, 1);
    const c = await U.orion_blaze.post(`/social/posts/${post.id}/comments`, { body: 'Nice!' });
    assert.equal(c.status, 201);
    const n = (await U.luna_shade.get('/notifications')).notifications;
    assert.equal(n.length, before + 2);
    assert.deepEqual(n.slice(0, 2).map((x) => x.type).sort(), ['comment', 'like']);
    const feed = (await U.kai_storm.get('/social/posts')).posts;
    assert.equal(feed[0].id, post.id);
  });
  test('empty posts rejected; only the author (or moderator) may delete', async () => {
    assert.equal((await U.kai_storm.post('/social/posts', { body: '   ' })).status, 400);
    const { post } = await U.kai_storm.post('/social/posts', { body: 'delete me' });
    assert.equal((await U.luna_shade.del(`/social/posts/${post.id}`)).status, 403);
    assert.equal((await U.kai_storm.del(`/social/posts/${post.id}`)).status, 200);
  });
  test('follow and unfollow', async () => {
    const id = U.ivy_lumen.user.id;
    const f = await U.rook_hollow.post(`/users/${id}/follow`);
    assert.equal(f.user.isFollowing, true);
    const u = await U.rook_hollow.del(`/users/${id}/follow`);
    assert.equal(u.user.isFollowing, false);
    assert.equal(u.user.stats.followers, f.user.stats.followers - 1);
  });
  test('direct messages + unread counts', async () => {
    const m = await U.zane_volt.post(`/messages/${U.nova_rivers.user.id}`, { body: 'Hey Nova' });
    assert.equal(m.status, 201);
    const convos = (await U.nova_rivers.get('/messages')).conversations;
    const c = convos.find((x) => x.user.id === U.zane_volt.user.id);
    assert.ok(c.unread >= 1);
    const thread = await U.nova_rivers.get(`/messages/${U.zane_volt.user.id}`);
    assert.equal(thread.messages.at(-1).body, 'Hey Nova');
    assert.equal((await U.nova_rivers.get('/messages')).conversations.find((x) => x.user.id === U.zane_volt.user.id).unread, 0);
  });
  test('profile editing and online status', async () => {
    const r = await U.ember_quinn.patch('/users/me', { bio: 'Updated bio', displayName: 'Ember Q' });
    assert.equal(r.user.bio, 'Updated bio');
    const view = await U.kai_storm.get('/users/ember_quinn');
    assert.equal(view.user.displayName, 'Ember Q');
    assert.equal(view.user.online, true); // recently active
    assert.equal((await U.ember_quinn.patch('/users/me', { avatarUrl: 'https://evil.example/x.png' })).status, 400);
  });
});

describe('gift sending & wallet', () => {
  test('profile gift: sender debited exactly, recipient inventory + notification', async () => {
    const g = await gift('storm-orb');
    const b0 = await balance(U.kai_storm);
    const inv0 = (await U.luna_shade.get('/inventory/me')).items.length;
    const r = await U.kai_storm.post('/gifts/send', { giftId: g.id, recipientId: U.luna_shade.user.id, message: 'For you!', contextType: 'profile', idempotencyKey: key() });
    assert.equal(r.status, 201);
    assert.equal(r.wallet.balance, b0 - g.price);
    assert.equal(await balance(U.kai_storm), b0 - g.price);
    assert.equal(r.transaction.sender.id, U.kai_storm.user.id);
    assert.equal(r.transaction.recipient.id, U.luna_shade.user.id);
    assert.equal(r.delivery.gift.animation.effects.length > 0, true);
    const inv = (await U.luna_shade.get('/inventory/me')).items;
    assert.equal(inv.length, inv0 + 1);
    assert.equal(inv[0].gift.id, g.id);
    assert.equal(inv[0].message, 'For you!');
    const n = (await U.luna_shade.get('/notifications')).notifications[0];
    assert.equal(n.type, 'gift');
    assert.equal(n.data.giftName, g.name);
    const ledger = (await U.kai_storm.get('/wallet/transactions')).transactions[0];
    assert.equal(ledger.type, 'gift_purchase');
    assert.equal(ledger.amount, -g.price);
    const hist = (await U.kai_storm.get('/gifts/history?direction=sent')).transactions[0];
    assert.equal(hist.id, r.transaction.id);
  });
  test('gift on a post goes to the post author and shows on the post', async () => {
    const { post } = await U.mira_bloom.post('/social/posts', { body: 'Gift me' });
    const g = await gift('moonlit-rose');
    const r = await U.orion_blaze.post('/gifts/send', { giftId: g.id, contextType: 'post', contextId: post.id, idempotencyKey: key() });
    assert.equal(r.status, 201);
    assert.equal(r.transaction.recipient.id, U.mira_bloom.user.id);
    const p = (await U.kai_storm.get(`/social/posts/${post.id}`)).post;
    assert.equal(p.gifts.count, 1);
    assert.equal(p.gifts.top[0].gift.id, g.id);
    const wrong = await U.orion_blaze.post('/gifts/send', { giftId: g.id, contextType: 'post', contextId: post.id, recipientId: U.kai_storm.user.id, idempotencyKey: key() });
    assert.equal(wrong.status, 400);
  });
  test('gift through a private message appears in the conversation', async () => {
    const g = await gift('spark-heart');
    const r = await U.sable_night.post('/gifts/send', { giftId: g.id, recipientId: U.luna_shade.user.id, message: 'In DMs', contextType: 'message', idempotencyKey: key() });
    assert.equal(r.status, 201);
    const t = await U.luna_shade.get(`/messages/${U.sable_night.user.id}`);
    const last = t.messages.at(-1);
    assert.equal(last.gift.id, r.transaction.id);
    assert.equal(last.body, 'In DMs');
  });
  test('duplicate transaction key never charges twice', async () => {
    const g = await gift('static-bolt');
    const k = key();
    const b0 = await balance(U.nova_rivers);
    const body = { giftId: g.id, recipientId: U.kai_storm.user.id, contextType: 'shop', idempotencyKey: k };
    const [a, b] = await Promise.all([U.nova_rivers.post('/gifts/send', body), U.nova_rivers.post('/gifts/send', body)]);
    assert.deepEqual([a.status, b.status].sort(), [200, 201]);
    assert.equal(a.transaction.id, b.transaction.id);
    assert.equal(await balance(U.nova_rivers), b0 - g.price);
    const again = await U.nova_rivers.post('/gifts/send', body);
    assert.equal(again.duplicate, true);
    assert.equal(await balance(U.nova_rivers), b0 - g.price);
  });
  test('insufficient funds → 402, nothing changes, balance never negative', async () => {
    const r0 = await client(S.base).post('/auth/register', { username: 'poor_tester', password: 'secret12' });
    const poor = client(S.base, r0.token);
    const dragon = (await U.nexus_admin.post('/lab/gifts', { name: 'Pricey Test Dragon', price: 9000, rarity: 'exclusive', categoryId: 'legendary', status: 'published' })).gift;
    const inv0 = (await U.kai_storm.get('/inventory/me')).items.length;
    const r = await poor.post('/gifts/send', { giftId: dragon.id, recipientId: U.kai_storm.user.id, idempotencyKey: key() });
    assert.equal(r.status, 402);
    assert.equal(r.error.code, 'insufficient_funds');
    assert.equal(await balance(poor), 5000);
    assert.equal((await U.kai_storm.get('/inventory/me')).items.length, inv0);
    // admin deduction beyond balance is refused too
    const d = await U.nexus_admin.post('/admin/coins/adjust', { userId: r0.user.id, amount: -5001, reason: 'overdraw test' });
    assert.equal(d.status, 402);
    assert.equal(await balance(poor), 5000);
  });
  test('concurrent purchases cannot overdraw a wallet', async () => {
    const r0 = await client(S.base).post('/auth/register', { username: 'race_tester', password: 'secret12' });
    const racer = client(S.base, r0.token);
    const g = await gift('golden-chalice'); // 350 → 14 affordable out of 5000
    const results = await Promise.all(Array.from({ length: 20 }, () => racer.post('/gifts/send', { giftId: g.id, recipientId: U.kai_storm.user.id, idempotencyKey: key() })));
    const ok = results.filter((r) => r.status === 201).length;
    assert.equal(ok, Math.floor(5000 / g.price));
    assert.equal(results.filter((r) => r.status === 402).length, 20 - ok);
    assert.equal(await balance(racer), 5000 - ok * g.price);
  });
  test('validation: no self-gifts, no disabled gifts, message length', async () => {
    const g = await gift('spark-heart');
    assert.equal((await U.kai_storm.post('/gifts/send', { giftId: g.id, recipientId: U.kai_storm.user.id, idempotencyKey: key() })).status, 400);
    assert.equal((await U.kai_storm.post('/gifts/send', { giftId: g.id, recipientId: U.luna_shade.user.id, message: 'x'.repeat(281), idempotencyKey: key() })).status, 400);
    assert.equal((await U.kai_storm.post('/gifts/send', { giftId: g.id, recipientId: U.luna_shade.user.id })).status, 400); // key required
    const { gift: draft } = await U.nexus_admin.post('/lab/gifts', { name: 'Hidden Draft', price: 5, rarity: 'common', categoryId: 'hearts' });
    assert.equal(draft.status, 'draft');
    assert.equal((await U.kai_storm.post('/gifts/send', { giftId: draft.id, recipientId: U.luna_shade.user.id, idempotencyKey: key() })).status, 400);
    assert.equal((await U.kai_storm.get(`/gifts/${draft.id}`)).status, 404);
  });
  test('limited stock decrements and sells out', async () => {
    const { gift: g } = await U.nexus_admin.post('/lab/gifts', { name: 'Two Left', price: 1, rarity: 'rare', categoryId: 'royal', availability: 'limited', stock: 2, status: 'published' });
    const send = () => U.kai_storm.post('/gifts/send', { giftId: g.id, recipientId: U.luna_shade.user.id, idempotencyKey: key() });
    assert.equal((await send()).status, 201);
    assert.equal((await send()).status, 201);
    const third = await send();
    assert.equal(third.status, 400);
    assert.match(third.error.message, /Sold out/);
  });
  test('mystery gift reveals a gift from its pool', async () => {
    const pool = await Promise.all(['storm-orb', 'shadow-raven', 'spirit-lotus'].map((s) => gift(s)));
    const box = (await U.nexus_admin.post('/lab/gifts', { name: 'Test Mystery Box', price: 250, rarity: 'rare', categoryId: 'mystery', status: 'published', isMystery: true, mysteryPool: pool.map((g) => g.id) })).gift;
    const r = await U.kai_storm.post('/gifts/send', { giftId: box.id, recipientId: U.rook_hollow.user.id, idempotencyKey: key() });
    assert.equal(r.status, 201);
    assert.ok(r.transaction.revealedGift, 'revealed');
    assert.ok(box.mysteryPool.includes(r.transaction.revealedGift.id));
    assert.equal(r.delivery.mysteryBox.id, box.id);
    const inv = (await U.rook_hollow.get('/inventory/me')).items[0];
    assert.equal(inv.gift.id, r.transaction.revealedGift.id);
    assert.equal(inv.fromMystery, true);
  });
  test('daily reward once per day; promo codes once per user', async () => {
    const c = U.ivy_lumen;
    const b0 = await balance(c);
    const d = await c.post('/wallet/daily');
    assert.equal(d.transaction.amount, 250);
    assert.equal((await c.post('/wallet/daily')).status, 409);
    const p = await c.post('/wallet/promo', { code: 'welcome500' });
    assert.equal(p.transaction.amount, 500);
    assert.equal((await c.post('/wallet/promo', { code: 'WELCOME500' })).status, 409);
    assert.equal((await c.post('/wallet/promo', { code: 'NOPE' })).status, 400);
    assert.equal(await balance(c), b0 + 750);
  });
});

describe('inventory & achievements', () => {
  test('favorite, display (max 6), stats, first-gift achievement', async () => {
    const r0 = await client(S.base).post('/auth/register', { username: 'collector', password: 'secret12' });
    const me = client(S.base, r0.token);
    const g = await gift('spark-heart');
    for (let i = 0; i < 7; i++) await U.kai_storm.post('/gifts/send', { giftId: g.id, recipientId: r0.user.id, idempotencyKey: key() });
    const items = (await me.get('/inventory/me')).items;
    assert.equal(items.length, 7);
    assert.equal((await me.put(`/inventory/me/items/${items[0].id}/favorite`, { value: true })).item.favorite, true);
    for (let i = 0; i < 6; i++) assert.equal((await me.put(`/inventory/me/items/${items[i].id}/display`, { value: true })).status, 200);
    assert.equal((await me.put(`/inventory/me/items/${items[6].id}/display`, { value: true })).status, 400);
    assert.equal((await U.kai_storm.put(`/inventory/me/items/${items[0].id}/favorite`, { value: true })).status, 403);
    const stats = (await me.get('/inventory/me/stats')).stats;
    assert.equal(stats.total, 7);
    assert.equal(stats.unique, 1);
    assert.equal(stats.favorites, 1);
    assert.equal(stats.displayed, 6);
    const ach = (await me.get('/inventory/me/achievements')).achievements;
    assert.equal(ach.find((a) => a.id === 'first-gift').unlocked, true);
    assert.equal(ach.find((a) => a.id === 'curator').unlocked, true);
    assert.equal((await me.get(`/inventory/${r0.user.id}/showcase`)).items.length, 6);
  });
});

describe('gift laboratory', () => {
  test('preview spends no coins and writes nothing', async () => {
    const g = await gift('celestial-lion');
    const b0 = await balance(U.aria_designs);
    const tx0 = (await U.nexus_admin.get('/admin/transactions')).transactions.length;
    const r = await U.aria_designs.post('/lab/preview', { giftId: g.id, animation: { effects: [{ type: 'lightning', bolts: 3 }] } });
    assert.equal(r.delivery.preview, true);
    assert.equal(r.delivery.gift.animation.effects[0].type, 'lightning');
    assert.equal(await balance(U.aria_designs), b0);
    assert.equal((await U.nexus_admin.get('/admin/transactions')).transactions.length, tx0);
  });
  test('designer creates, edits (price/rarity/animation), publishes and disables a gift', async () => {
    const c = await U.aria_designs.post('/lab/gifts', { name: 'Lab Spark', description: 'made in lab', price: 42, rarity: 'uncommon', categoryId: 'lightning', art: { icon: 'bolt', primary: '#ff0000' }, animation: { duration: 2000, effects: [{ type: 'energy', rings: 99 }, { type: 'bogus' }] } });
    assert.equal(c.status, 201);
    assert.equal(c.gift.animation.effects.length, 1, 'unknown effects dropped');
    assert.equal(c.gift.animation.effects[0].rings, 8, 'params clamped to schema');
    const e = await U.aria_designs.patch(`/lab/gifts/${c.gift.id}`, { price: 77, rarity: 'epic', animation: { speed: 2, effects: [{ type: 'hearts' }] } });
    assert.equal(e.gift.price, 77);
    assert.equal(e.gift.rarity, 'epic');
    assert.equal(e.gift.animation.speed, 2);
    assert.equal((await U.aria_designs.post(`/lab/gifts/${c.gift.id}/publish`)).gift.status, 'published');
    assert.ok((await U.kai_storm.get('/gifts')).gifts.some((g) => g.id === c.gift.id));
    assert.equal((await U.aria_designs.post(`/lab/gifts/${c.gift.id}/disable`)).gift.status, 'archived');
    assert.ok(!(await U.kai_storm.get('/gifts')).gifts.some((g) => g.id === c.gift.id));
    const logs = (await U.nexus_admin.get('/admin/logs?action=gift.update')).logs;
    assert.ok(logs.some((l) => l.entityId === c.gift.id && l.details.price?.to === 77));
  });
  test('creator earnings: recipient earns the share, test deliveries earn nothing, conversion is exact', async () => {
    const g = await gift('storm-orb');
    const e0 = (await U.ivy_lumen.get('/earnings')).earnings;
    assert.equal(e0.sharePercent, 90);
    const r = await U.ember_quinn.post('/gifts/send', { giftId: g.id, recipientId: U.ivy_lumen.user.id, contextType: 'profile', idempotencyKey: key() });
    assert.equal(r.status, 201);
    const e1 = (await U.ivy_lumen.get('/earnings')).earnings;
    assert.equal(e1.available, e0.available + Math.floor(g.price * 0.9));
    assert.equal(e1.lifetime, e0.lifetime + Math.floor(g.price * 0.9));
    assert.equal(e1.recent[0].sender.id, U.ember_quinn.user.id);
    assert.equal(e1.byDay.length, 14);
    assert.equal((await U.ivy_lumen.get('/notifications')).notifications.find((n) => n.type === 'gift').data.earned, Math.floor(g.price * 0.9));
    // duplicate send never earns twice
    const k = key();
    await U.ember_quinn.post('/gifts/send', { giftId: g.id, recipientId: U.ivy_lumen.user.id, contextType: 'profile', idempotencyKey: k });
    const mid = (await U.ivy_lumen.get('/earnings')).earnings.available;
    await U.ember_quinn.post('/gifts/send', { giftId: g.id, recipientId: U.ivy_lumen.user.id, contextType: 'profile', idempotencyKey: k });
    assert.equal((await U.ivy_lumen.get('/earnings')).earnings.available, mid);
    // test delivery earns nothing
    await U.nexus_admin.post('/lab/test-delivery', { giftId: g.id, recipientId: U.ivy_lumen.user.id });
    assert.equal((await U.ivy_lumen.get('/earnings')).earnings.available, mid);
    // convert: over-ask refused, exact amount moved, replay is a no-op
    const b0 = await balance(U.ivy_lumen);
    assert.equal((await U.ivy_lumen.post('/earnings/convert', { amount: mid + 1, idempotencyKey: key() })).status, 400);
    const ck = key();
    const c = await U.ivy_lumen.post('/earnings/convert', { amount: 100, idempotencyKey: ck });
    assert.equal(c.converted, 100);
    assert.equal(c.wallet.balance, b0 + 100);
    assert.equal(c.earnings.available, mid - 100);
    const again = await U.ivy_lumen.post('/earnings/convert', { amount: 100, idempotencyKey: ck });
    assert.equal(again.duplicate, true);
    assert.equal(await balance(U.ivy_lumen), b0 + 100);
    assert.equal((await U.ivy_lumen.get('/wallet/transactions')).transactions[0].type, 'earnings_conversion');
    const all = await U.ivy_lumen.post('/earnings/convert', { all: true, idempotencyKey: key() });
    assert.equal(all.earnings.available, 0);
    assert.equal((await U.ivy_lumen.post('/earnings/convert', { all: true, idempotencyKey: key() })).status, 400);
    const ov = (await U.nexus_admin.get('/admin/overview')).overview.creatorEarnings;
    assert.ok(ov.earned >= e1.lifetime && ov.outstanding === ov.earned - ov.converted);
  });
  test('test delivery: free, flagged as test, recipient notified', async () => {
    const g = await gift('royal-crown');
    const b0 = await balance(U.nexus_admin);
    const r = await U.nexus_admin.post('/lab/test-delivery', { giftId: g.id, recipientId: U.zane_volt.user.id, message: 'QA' });
    assert.equal(r.transaction.isTest, true);
    assert.equal(r.transaction.pricePaid, 0);
    assert.equal(await balance(U.nexus_admin), b0);
    const n = (await U.zane_volt.get('/notifications')).notifications[0];
    assert.equal(n.isTest, true);
    assert.equal(n.type, 'gift');
    const tn = await U.nexus_admin.post('/lab/test-notification', { recipientId: U.zane_volt.user.id, type: 'achievement' });
    assert.equal(tn.notification.isTest, true);
  });
  test('artwork upload for gifts (SVG allowed for designers only)', async () => {
    const svg = new Blob(['<svg xmlns="http://www.w3.org/2000/svg"/>'], { type: 'image/svg+xml' });
    const fd = () => { const f = new FormData(); f.append('file', svg, 'a.svg'); return f; };
    const ok = await U.aria_designs.raw('POST', '/uploads/gift', fd());
    assert.equal(ok.status, 201);
    assert.equal((await U.kai_storm.raw('POST', '/uploads/gift', fd())).status, 403);
    assert.equal((await U.kai_storm.raw('POST', '/uploads/post', fd())).status, 400);
    const png = new FormData();
    png.append('file', new Blob([Buffer.from('89504e470d0a1a0a', 'hex')], { type: 'image/png' }), 'p.png');
    const up = await U.kai_storm.raw('POST', '/uploads/post', png);
    assert.equal(up.status, 201);
    const { post } = await U.kai_storm.post('/social/posts', { body: 'with image', imageUrl: up.url });
    assert.equal(post.imageUrl, up.url);
    assert.equal((await fetch(S.base + up.url)).status, 200);
  });
});

describe('role-based access control', () => {
  test('members cannot reach administration or lab endpoints', async () => {
    for (const p of ['/admin/overview', '/admin/users', '/admin/transactions', '/admin/logs', '/lab/gifts']) assert.equal((await U.kai_storm.get(p)).status, 403, p);
    assert.equal((await U.kai_storm.post('/admin/coins/adjust', { userId: U.kai_storm.user.id, amount: 1e5, reason: 'hack' })).status, 403);
    assert.equal((await U.kai_storm.post('/lab/gifts', { name: 'x', price: 1, rarity: 'common', categoryId: 'hearts' })).status, 403);
    assert.equal((await U.kai_storm.put(`/admin/users/${U.kai_storm.user.id}/role`, { role: 'admin' })).status, 403);
  });
  test('designer: lab yes, admin dashboard no', async () => {
    assert.equal((await U.aria_designs.get('/lab/gifts')).status, 200);
    assert.equal((await U.aria_designs.get('/admin/overview')).status, 403);
  });
  test('moderator: moderation + logs yes, coins/user management no', async () => {
    assert.equal((await U.vex_moderator.get('/admin/reports')).status, 200);
    assert.equal((await U.vex_moderator.get('/admin/logs')).status, 200);
    assert.equal((await U.vex_moderator.post('/admin/coins/adjust', { userId: U.kai_storm.user.id, amount: 10, reason: 'nope' })).status, 403);
    assert.equal((await U.vex_moderator.put(`/admin/users/${U.kai_storm.user.id}/status`, { status: 'suspended' })).status, 403);
    assert.equal((await U.vex_moderator.get('/lab/gifts')).status, 403);
  });
  test('report → moderator hides post', async () => {
    const { post } = await U.rook_hollow.post('/social/posts', { body: 'spammy spam' });
    await U.ivy_lumen.post('/social/reports', { entityType: 'post', entityId: post.id, reason: 'spam' });
    const rep = (await U.vex_moderator.get('/admin/reports')).reports.find((r) => r.entityId === post.id);
    assert.ok(rep);
    await U.vex_moderator.post(`/admin/reports/${rep.id}/resolve`, { action: 'hide' });
    assert.ok(!(await U.kai_storm.get('/social/posts')).posts.some((p) => p.id === post.id));
  });
  test('admin: grant coins, change role, suspend & restore', async () => {
    const b0 = await balance(U.orion_blaze);
    const g = await U.nexus_admin.post('/admin/coins/adjust', { userId: U.orion_blaze.user.id, amount: 1000, reason: 'test grant' });
    assert.equal(g.wallet.balance, b0 + 1000);
    assert.equal((await U.nexus_admin.put(`/admin/users/${U.rook_hollow.user.id}/role`, { role: 'designer' })).user.role, 'designer');
    assert.equal((await U.rook_hollow.get('/lab/gifts')).status, 200);
    await U.nexus_admin.put(`/admin/users/${U.rook_hollow.user.id}/role`, { role: 'member' });
    await U.nexus_admin.put(`/admin/users/${U.ivy_lumen.user.id}/status`, { status: 'suspended' });
    assert.equal((await U.ivy_lumen.get('/wallet')).status, 401, 'sessions revoked');
    assert.equal((await client(S.base).post('/auth/login', { username: 'ivy_lumen', password: 'nexus123' })).status, 403);
    await U.nexus_admin.put(`/admin/users/${U.ivy_lumen.user.id}/status`, { status: 'active' });
    U.ivy_lumen = await login(S.base, 'ivy_lumen');
    assert.equal((await U.nexus_admin.put(`/admin/users/${U.nexus_admin.user.id}/role`, { role: 'member' })).status, 400, 'cannot demote self');
  });
  test('admin statistics & activity logs', async () => {
    const s = (await U.nexus_admin.get('/admin/stats/gifts')).stats;
    assert.ok(s.top.length > 0 && s.byCategory.length === 14);
    const l = (await U.nexus_admin.get('/admin/logs')).logs;
    assert.ok(l.some((x) => x.action === 'gift.send'));
  });
});

describe('realtime delivery', () => {
  test('connected recipient receives the live gift event', async () => {
    const ctrl = new AbortController();
    const res = await fetch(`${S.base}/api/events?token=${U.mira_bloom.token}`, { signal: ctrl.signal });
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = '';
    const waitFor = async (needle) => {
      const t0 = Date.now();
      while (!buf.includes(needle)) {
        if (Date.now() - t0 > 4000) throw new Error('timeout waiting for ' + needle);
        const { value } = await reader.read();
        buf += dec.decode(value);
      }
    };
    await waitFor('event: ready');
    const g = await gift('neon-tulip');
    await U.kai_storm.post('/gifts/send', { giftId: g.id, recipientId: U.mira_bloom.user.id, message: 'live!', idempotencyKey: key() });
    await waitFor('event: gift');
    const frame = buf.split('event: gift\ndata: ')[1].split('\n')[0];
    const payload = JSON.parse(frame);
    assert.equal(payload.gift.name, g.name);
    assert.equal(payload.message, 'live!');
    assert.ok(payload.gift.animation.effects.length > 0);
    assert.ok(buf.includes('event: notification'));
    assert.equal((await U.kai_storm.get(`/users/${U.mira_bloom.user.id}`)).user.online, true);
    ctrl.abort();
  });
});
