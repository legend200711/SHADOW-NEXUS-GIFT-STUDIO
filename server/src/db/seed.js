import { hashPassword } from '../auth/passwords.js';
import { now } from '../core/ids.js';
import { normalizeAnimation } from '../../../shared/animation-schema.js';
import { normalizeArt } from '../../../shared/gift-art.js';
import { markMigrationsDone } from './migrations.js';
import { ensureFounders } from '../modules/catalog/founders.js';
import { ensureHolograms } from '../modules/catalog/holograms.js';
import { ensureUniverse } from '../modules/catalog/universe.js';
import { retireGifts } from '../modules/catalog/retire.js';
import { ensureClassic3d } from '../modules/catalog/classic3d.js';
import { CATEGORIES, RETIRED_GIFT_SKUS, GIFTS, USERS, POSTS, COMMENTS, FOLLOWS, MESSAGES, GIFT_SENDS, PROMO_CODES, DEMO_PASSWORD } from './seed-data.js';

// Catalog row from seed-data → catalog.create() input (shared with migrations).
export function giftInput([sku, name, description, price, rarity, category, art, effects, extra = {}]) {
  return {
    sku, name, description, price, rarity, categoryId: category, status: 'published',
    art: normalizeArt(art), animation: normalizeAnimation({ duration: extra.duration ?? (rarity === 'common' ? 2600 : rarity === 'uncommon' ? 3000 : 3600), effects }),
    availability: extra.availability ?? 'always', stock: extra.stock ?? null, isMystery: !!extra.mystery,
  };
}

const ago = (hours) => new Date(Date.now() - hours * 3600e3).toISOString();

export function seedIfEmpty(ctx) {
  const n = ctx.db.get('SELECT COUNT(*) n FROM users').n;
  if (n > 0) return null;
  return seed(ctx);
}

export function seed(ctx) {
  const { db } = ctx;
  const hash = hashPassword(DEMO_PASSWORD); // same test password for all demo accounts
  const ids = {};
  const giftIds = {};
  const postIds = [];

  db.tx(() => {
    CATEGORIES.forEach((c, i) => db.run('INSERT OR IGNORE INTO gift_categories (id, name, description, accent, icon, sort_order) VALUES (?,?,?,?,?,?)', c.id, c.name, c.description, c.accent, c.icon, (i + 1) * 10));

    USERS.forEach(([username, displayName, role, bio, location], i) => {
      const u = ctx.users.create({ username, displayName, role, bio, location, email: `${username}@test.nexus.local`, passwordHash: hash, createdAt: ago(400 - i * 10) });
      ids[username] = u.id;
    });

    const admin = ids.nexus_admin;
    for (const row of GIFTS) {
      const g = ctx.catalog.create(admin, { ...giftInput(row), createdAt: ago(300) });
      giftIds[row[0]] = g.id;
    }
    for (const [sku, , , , , , , , extra = {}] of GIFTS) {
      if (extra.mystery) ctx.catalog.update(admin, giftIds[sku], { mysteryPool: extra.mystery.map((s) => giftIds[s]) });
    }
    ensureFounders(ctx, { actorId: admin }); // the original six Founders gifts (editable creator projects)
    ensureHolograms(ctx, { actorId: admin }); // Founder's Hologram Series (six editable templates)
    ensureUniverse(ctx, { actorId: admin });  // the holographic gift universe: 10 categories, collections, 66 gifts
    ensureClassic3d(ctx);                      // the original catalog gifts get their own editable 3D designs
    ctx.testlab.ensureAccounts();            // demo_sender + demo_creator for the gift testing laboratory

    for (const [who, list] of Object.entries(FOLLOWS)) {
      for (const target of list) db.run('INSERT OR IGNORE INTO follows (follower_id, following_id, created_at) VALUES (?,?,?)', ids[who], ids[target], ago(200));
    }

    POSTS.forEach(([author, body, hoursAgo, withImage], i) => {
      const p = ctx.social.createPost(ids[author], { body, imageUrl: withImage ? `/art/cover.svg?seed=post-${i}-${author}` : null, createdAt: ago(hoursAgo) });
      postIds.push(p.id);
    });
    COMMENTS.forEach(([postIdx, author, body]) => ctx.social.comment(postIds[postIdx], ids[author], { body, createdAt: ago(POSTS[postIdx][2] - 1) }));
    // Likes: a deterministic spread
    postIds.forEach((pid, i) => USERS.forEach(([u], j) => { if ((i * 7 + j * 3) % 4 === 0 && POSTS[i][0] !== u) ctx.social.like(pid, ids[u]); }));

    MESSAGES.forEach(([from, to, body, h]) => ctx.messages.send(ids[from], ids[to], { body, createdAt: ago(h) }));

    for (const [code, amount, description, max] of PROMO_CODES) {
      db.run('INSERT OR IGNORE INTO promo_codes (code, amount, description, max_redemptions, created_at) VALUES (?,?,?,?,?)', code, amount, description, max, now());
    }
  });

  GIFT_SENDS.forEach(([from, to, sku, context, message, h], i) => {
    const [contextType, idx] = context.split(':');
    ctx.gifting.send(ids[from], {
      idempotencyKey: `seed-gift-${i}`, giftId: giftIds[sku], recipientId: ids[to], message,
      contextType, contextId: contextType === 'post' ? postIds[Number(idx)] : null, createdAt: ago(h),
    });
  });

  retireGifts(ctx, RETIRED_GIFT_SKUS, { actorId: ids.nexus_admin }); // after the seeded sends, so their history stays

  // Showcase a few gifts on profiles
  for (const username of ['aria_designs', 'sable_night', 'luna_shade', 'orion_blaze', 'kai_storm']) {
    for (const item of db.all('SELECT id FROM inventory_items WHERE owner_id = ? ORDER BY received_at DESC LIMIT 3', ids[username])) ctx.inventory.setDisplayed(ids[username], item.id, true);
  }

  // Seeded history shouldn't flood the bell: keep only the 3 newest notifications per user unread.
  for (const id of Object.values(ids)) {
    db.run(`UPDATE notifications SET read_at = ? WHERE user_id = ? AND id NOT IN (SELECT id FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 3)`, now(), id, id);
  }
  db.run("INSERT OR REPLACE INTO meta (key, value) VALUES ('seeded_at', ?)", now());
  markMigrationsDone(ctx); // a fresh seed already contains everything the migrations would add
  ctx.activity.log(ids.nexus_admin, 'system.seed', null, null, { users: USERS.length, gifts: GIFTS.length });
  return { users: USERS.length, gifts: GIFTS.length, posts: POSTS.length, ids, giftIds, postIds };
}
