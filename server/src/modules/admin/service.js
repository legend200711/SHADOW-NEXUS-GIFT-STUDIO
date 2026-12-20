import { now } from '../../core/ids.js';
import { badRequest, notFound } from '../../core/errors.js';
import { str, oneOf, int } from '../../core/validate.js';
import { ROLES } from '../../auth/permissions.js';
import { connectedUserIds } from '../../core/events.js';

export function makeAdmin(ctx) {
  const { db } = ctx;
  return {
    overview() {
      const c = (sql, ...p) => db.get(sql, ...p).n;
      const day = new Date(Date.now() - 864e5).toISOString();
      return {
        users: c('SELECT COUNT(*) n FROM users'),
        activeUsers24h: c('SELECT COUNT(*) n FROM users WHERE last_seen_at > ?', day),
        liveConnections: connectedUserIds().length,
        posts: c('SELECT COUNT(*) n FROM posts'),
        comments: c('SELECT COUNT(*) n FROM comments'),
        messages: c('SELECT COUNT(*) n FROM messages'),
        gifts: c('SELECT COUNT(*) n FROM gifts'),
        publishedGifts: c("SELECT COUNT(*) n FROM gifts WHERE status = 'published'"),
        giftsSent: c('SELECT COUNT(*) n FROM gift_transactions WHERE is_test = 0'),
        giftsSent24h: c('SELECT COUNT(*) n FROM gift_transactions WHERE is_test = 0 AND created_at > ?', day),
        testDeliveries: c('SELECT COUNT(*) n FROM gift_transactions WHERE is_test = 1'),
        coinsInCirculation: c('SELECT COALESCE(SUM(balance),0) n FROM wallets'),
        coinsSpentOnGifts: c('SELECT COALESCE(SUM(price_paid),0) n FROM gift_transactions WHERE is_test = 0'),
        openReports: c("SELECT COUNT(*) n FROM moderation_reports WHERE status = 'open'"),
        creatorEarnings: ctx.earnings.totals(),
      };
    },

    users({ q = '', role, status } = {}) {
      const where = ['(username LIKE ? OR display_name LIKE ? OR email LIKE ?)'];
      const p = [`%${q}%`, `%${q}%`, `%${q}%`];
      if (role) { where.push('role = ?'); p.push(role); }
      if (status) { where.push('status = ?'); p.push(status); }
      return db.all(`SELECT u.*, w.balance FROM users u LEFT JOIN wallets w ON w.user_id = u.id WHERE ${where.join(' AND ')} ORDER BY u.created_at`, ...p).map((u) => ({
        ...ctx.users.summary(u), email: u.email, status: u.status, isTest: !!u.is_test, balance: u.balance, createdAt: u.created_at, lastSeenAt: u.last_seen_at,
        giftsSent: db.get('SELECT COUNT(*) n FROM gift_transactions WHERE sender_id = ? AND is_test = 0', u.id).n,
        giftsReceived: db.get('SELECT COUNT(*) n FROM inventory_items WHERE owner_id = ?', u.id).n,
        posts: db.get('SELECT COUNT(*) n FROM posts WHERE author_id = ?', u.id).n,
      }));
    },

    setRole(actorId, userId, role) {
      oneOf(role, 'Role', Object.keys(ROLES));
      const u = ctx.users.row(userId);
      if (!u) throw notFound('User');
      if (userId === actorId) throw badRequest('You cannot change your own role.');
      db.run('UPDATE users SET role = ? WHERE id = ?', role, userId);
      ctx.activity.log(actorId, 'user.role', 'user', userId, { from: u.role, to: role });
      return ctx.users.summaryById(userId);
    },

    createUser(actorId, input) {
      const role = input.role || 'member';
      oneOf(role, 'Role', Object.keys(ROLES));
      const u = ctx.auth.createAccount({ ...input, role }, { minLength: ctx.config.publicMode ? 10 : 6 });
      ctx.activity.log(actorId, 'user.create', 'user', u.id, { role });
      return ctx.users.summaryById(u.id);
    },

    setPassword(actorId, userId, password) {
      if (!ctx.users.row(userId)) throw notFound('User');
      if (userId === actorId) throw badRequest('Change your own password from Settings.');
      ctx.auth.setPassword(userId, password, { minLength: ctx.config.publicMode ? 10 : 6 });
      ctx.activity.log(actorId, 'user.password', 'user', userId);
      return { ok: true };
    },

    setStatus(actorId, userId, status) {
      oneOf(status, 'Status', ['active', 'suspended']);
      const u = ctx.users.row(userId);
      if (!u) throw notFound('User');
      if (userId === actorId) throw badRequest('You cannot suspend yourself.');
      db.run('UPDATE users SET status = ? WHERE id = ?', status, userId);
      if (status === 'suspended') db.run('DELETE FROM sessions WHERE user_id = ?', userId);
      ctx.activity.log(actorId, status === 'suspended' ? 'user.suspend' : 'user.restore', 'user', userId);
      return { id: userId, status };
    },

    transactions({ kind = 'gifts', userId, limit = 200 } = {}) {
      if (kind === 'coins') {
        return db.all(`SELECT * FROM coin_transactions ${userId ? 'WHERE user_id = ?' : ''} ORDER BY created_at DESC, rowid DESC LIMIT ?`, ...(userId ? [userId, limit] : [limit]))
          .map((t) => ({ ...ctx.wallet.txView(t), user: ctx.users.summaryById(t.user_id) }));
      }
      return db.all(`SELECT id FROM gift_transactions ${userId ? 'WHERE sender_id = ?1 OR recipient_id = ?1' : ''} ORDER BY created_at DESC LIMIT ${userId ? '?2' : '?1'}`, ...(userId ? [userId, limit] : [limit]))
        .map((r) => ctx.gifting.transactionView(r.id));
    },

    giftStats() {
      const top = db.all(`SELECT gift_id, COUNT(*) n, SUM(price_paid) coins FROM gift_transactions WHERE is_test = 0 GROUP BY gift_id ORDER BY n DESC LIMIT 10`)
        .map((r) => ({ gift: ctx.catalog.summary(r.gift_id), sent: r.n, coins: r.coins }));
      const byCategory = db.all(`SELECT c.id, c.name, c.accent, COUNT(t.id) n, COALESCE(SUM(t.price_paid),0) coins
        FROM gift_categories c LEFT JOIN gifts g ON g.category_id = c.id LEFT JOIN gift_transactions t ON t.gift_id = g.id AND t.is_test = 0
        GROUP BY c.id ORDER BY c.sort_order`);
      const byRarity = db.all(`SELECT g.rarity, COUNT(t.id) n FROM gift_transactions t JOIN gifts g ON g.id = COALESCE(t.revealed_gift_id, t.gift_id) WHERE t.is_test = 0 GROUP BY g.rarity`);
      const byContext = db.all('SELECT context_type, COUNT(*) n FROM gift_transactions WHERE is_test = 0 GROUP BY context_type');
      const daily = db.all(`SELECT substr(created_at,1,10) day, COUNT(*) n, SUM(price_paid) coins FROM gift_transactions WHERE is_test = 0 GROUP BY day ORDER BY day DESC LIMIT 14`).reverse();
      const topSenders = db.all('SELECT sender_id, COUNT(*) n, SUM(price_paid) coins FROM gift_transactions WHERE is_test = 0 GROUP BY sender_id ORDER BY coins DESC LIMIT 5').map((r) => ({ user: ctx.users.summaryById(r.sender_id), sent: r.n, coins: r.coins }));
      const topRecipients = db.all('SELECT recipient_id, COUNT(*) n FROM gift_transactions WHERE is_test = 0 GROUP BY recipient_id ORDER BY n DESC LIMIT 5').map((r) => ({ user: ctx.users.summaryById(r.recipient_id), received: r.n }));
      return { top, byCategory, byRarity, byContext, daily, topSenders, topRecipients };
    },

    reports({ status = 'open' } = {}) {
      return db.all(`SELECT * FROM moderation_reports ${status === 'all' ? '' : 'WHERE status = ?'} ORDER BY created_at DESC`, ...(status === 'all' ? [] : [status])).map((r) => {
        let target = null;
        if (r.entity_type === 'post') { const p = db.get('SELECT * FROM posts WHERE id = ?', r.entity_id); target = p && { body: p.body, imageUrl: p.image_url, hidden: !!p.hidden, author: ctx.users.summaryById(p.author_id) }; }
        if (r.entity_type === 'comment') { const c = db.get('SELECT * FROM comments WHERE id = ?', r.entity_id); target = c && { body: c.body, hidden: !!c.hidden, author: ctx.users.summaryById(c.author_id) }; }
        if (r.entity_type === 'user') { target = ctx.users.summaryById(r.entity_id); }
        return { id: r.id, entityType: r.entity_type, entityId: r.entity_id, reason: r.reason, status: r.status, resolution: r.resolution, reporter: ctx.users.summaryById(r.reporter_id), target, createdAt: r.created_at, resolvedAt: r.resolved_at };
      });
    },

    resolveReport(actorId, reportId, input) {
      const r = db.get('SELECT * FROM moderation_reports WHERE id = ?', reportId);
      if (!r) throw notFound('Report');
      const action = oneOf(input.action, 'Action', ['hide', 'dismiss', 'resolve']);
      if (action === 'hide') {
        if (r.entity_type === 'post') db.run("UPDATE posts SET hidden = 1, hidden_reason = ? WHERE id = ?", input.note ?? r.reason, r.entity_id);
        if (r.entity_type === 'comment') db.run('UPDATE comments SET hidden = 1 WHERE id = ?', r.entity_id);
      }
      db.run('UPDATE moderation_reports SET status = ?, resolution = ?, resolved_by = ?, resolved_at = ? WHERE id = ?', action === 'dismiss' ? 'dismissed' : 'resolved', input.note ?? action, actorId, now(), reportId);
      ctx.activity.log(actorId, `moderation.${action}`, r.entity_type, r.entity_id, { reportId });
      return { ok: true };
    },

    moderatePost(actorId, postId, hidden, reason) {
      if (!db.get('SELECT 1 FROM posts WHERE id = ?', postId)) throw notFound('Post');
      db.run('UPDATE posts SET hidden = ?, hidden_reason = ? WHERE id = ?', hidden ? 1 : 0, hidden ? (reason || 'Hidden by moderator') : null, postId);
      ctx.activity.log(actorId, hidden ? 'moderation.hide_post' : 'moderation.restore_post', 'post', postId, { reason });
      return { ok: true };
    },

    recentPosts() {
      return db.all('SELECT * FROM posts ORDER BY created_at DESC LIMIT 50').map((p) => ({ id: p.id, body: p.body, imageUrl: p.image_url, hidden: !!p.hidden, hiddenReason: p.hidden_reason, author: ctx.users.summaryById(p.author_id), createdAt: p.created_at }));
    },

    logs({ action, limit = 200 } = {}) {
      return db.all(`SELECT * FROM activity_logs ${action ? 'WHERE action LIKE ?' : ''} ORDER BY created_at DESC, rowid DESC LIMIT ?`, ...(action ? [`${action}%`, limit] : [limit]))
        .map((l) => ({ id: l.id, actor: l.actor_id ? ctx.users.summaryById(l.actor_id) : null, action: l.action, entityType: l.entity_type, entityId: l.entity_id, details: JSON.parse(l.details_json), createdAt: l.created_at }));
    },

    promoCodes() { return db.all('SELECT * FROM promo_codes ORDER BY created_at DESC'); },

    createPromo(actorId, input) {
      const code = str(input.code, 'Code', { min: 3, max: 40, pattern: /^[A-Za-z0-9_-]+$/ }).toUpperCase();
      const amount = int(input.amount, 'Amount', { min: 1, max: 100000 });
      const maxRedemptions = input.maxRedemptions ? int(input.maxRedemptions, 'Max redemptions', { min: 1, max: 1e6 }) : null;
      if (db.get('SELECT 1 FROM promo_codes WHERE code = ?', code)) throw badRequest('That code already exists.');
      db.run('INSERT INTO promo_codes (code, amount, description, max_redemptions, expires_at, created_at) VALUES (?,?,?,?,?,?)',
        code, amount, str(input.description ?? '', 'Description', { max: 120 }), maxRedemptions, input.expiresAt || null, now());
      ctx.activity.log(actorId, 'coins.promo_create', 'promo', code, { amount });
      return db.get('SELECT * FROM promo_codes WHERE code = ?', code);
    },

    togglePromo(actorId, code, active) {
      db.run('UPDATE promo_codes SET active = ? WHERE code = ?', active ? 1 : 0, code);
      ctx.activity.log(actorId, 'coins.promo_toggle', 'promo', code, { active });
      return db.get('SELECT * FROM promo_codes WHERE code = ?', code);
    },
  };
}
