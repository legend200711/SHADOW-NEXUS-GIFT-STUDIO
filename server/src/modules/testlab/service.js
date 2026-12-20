// Gift testing laboratory: two demo accounts with simulated Shadow Coins. Sends run through the real gifting
// pipeline (coin deduction, transaction record, inventory, notification, live delivery, creator earnings), so
// the 90% creator / 10% platform split is exercised exactly as it would be. No real money, no payouts.
import crypto from 'node:crypto';
import { hashPassword } from '../../auth/passwords.js';
import { badRequest, notFound } from '../../core/errors.js';
import { int, str, oneOf } from '../../core/validate.js';

export const LAB_ACCOUNTS = {
  sender: { username: 'demo_sender', displayName: 'Demo Sender', balance: 10000, bio: 'Testing-lab account that sends gifts.' },
  creator: { username: 'demo_creator', displayName: 'Demo Creator', balance: 0, bio: 'Testing-lab creator account that receives gifts.' },
};

export function makeTestlab(ctx) {
  const { db } = ctx;
  const user = (role) => ctx.users.byUsername(LAB_ACCOUNTS[role].username);
  const share = () => ctx.earnings.shareRate();

  function setBalance(userId, target, reason) {
    const cur = ctx.wallet.get(userId).balance;
    if (cur === target) return;
    ctx.wallet.apply(userId, { type: target > cur ? 'admin_grant' : 'admin_deduct', amount: target - cur, idempotencyKey: `lab:${reason}:${userId}:${crypto.randomUUID()}`, description: `Testing lab: ${reason}` });
  }

  function breakdown(price) {
    const creator = Math.floor(price * share());
    return { price, creator, platform: price - creator, creatorPercent: Math.round(share() * 100), platformPercent: 100 - Math.round(share() * 100) };
  }

  const api = {
    breakdown,
    ensureAccounts() {
      let created = 0;
      for (const [role, a] of Object.entries(LAB_ACCOUNTS)) {
        if (user(role)) continue;
        const u = ctx.users.create({ username: a.username, displayName: a.displayName, email: `${a.username}@lab.nexus.local`, passwordHash: hashPassword(crypto.randomBytes(24).toString('base64url')), bio: a.bio, location: 'Testing Lab' });
        setBalance(u.id, a.balance, 'starting balance');
        created++;
      }
      return { created };
    },

    accounts() {
      const s = user('sender'), c = user('creator');
      if (!s || !c) throw notFound('Testing lab accounts');
      return { sender: s, creator: c };
    },

    state() {
      const { sender, creator } = api.accounts();
      const pair = [sender.id, creator.id];
      const txs = db.all(`SELECT id FROM gift_transactions WHERE sender_id IN (?,?) AND recipient_id IN (?,?) ORDER BY created_at DESC, rowid DESC LIMIT 25`, ...pair, ...pair)
        .map((r) => {
          const t = ctx.gifting.transactionView(r.id);
          const e = db.get('SELECT amount, share FROM creator_earnings WHERE gift_transaction_id = ?', r.id);
          const coin = db.get('SELECT c.balance_after FROM coin_transactions c JOIN gift_transactions g ON g.coin_transaction_id = c.id WHERE g.id = ?', r.id);
          return { ...t, earned: e?.amount ?? 0, platform: t.pricePaid - (e?.amount ?? 0), senderBalanceAfter: coin?.balance_after ?? null };
        });
      const acct = (u) => ({
        user: ctx.users.summaryById(u.id), wallet: ctx.wallet.get(u.id), earnings: ctx.earnings.summary(u.id),
        coinTransactions: db.all('SELECT * FROM coin_transactions WHERE user_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 15', u.id).map(ctx.wallet.txView),
        notifications: db.all("SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 10", u.id).map((n) => ({ id: n.id, type: n.type, data: JSON.parse(n.data_json), createdAt: n.created_at, read: !!n.read_at })),
      });
      return { share: share(), creatorPercent: Math.round(share() * 100), platformPercent: 100 - Math.round(share() * 100), sender: acct(sender), creator: acct(creator), transactions: txs };
    },

    /** Session tokens for both demo accounts so the lab page can listen to their live events. */
    session() {
      const { sender, creator } = api.accounts();
      return { sender: { token: ctx.auth.createSession(sender.id), user: ctx.users.summaryById(sender.id) }, creator: { token: ctx.auth.createSession(creator.id), user: ctx.users.summaryById(creator.id) } };
    },

    send({ giftId, from = 'sender', message = '', idempotencyKey, docSource = 'published' }) {
      const { sender, creator } = api.accounts();
      const dir = oneOf(from, 'From', ['sender', 'creator']);
      const [a, b] = dir === 'sender' ? [sender, creator] : [creator, sender];
      const g = ctx.catalog.row(str(giftId, 'Gift', { min: 1 }));
      if (!g) throw notFound('Gift');
      if (g.status === 'archived') throw badRequest('Archived gifts cannot be sent. Restore it first.');
      const out = ctx.gifting.send(a.id, { giftId: g.id, recipientId: b.id, message: str(message, 'Message', { max: 280 }), contextType: 'lab', idempotencyKey }, {
        allowDraft: true, contexts: ['lab'], extra: { lab: true, docSource: oneOf(docSource, 'Version', ['published', 'draft']) },
      });
      return { ...out, breakdown: breakdown(out.transaction.pricePaid), state: api.state() };
    },

    reset() {
      const { sender, creator } = api.accounts();
      db.tx(() => {
        setBalance(sender.id, LAB_ACCOUNTS.sender.balance, 'reset');
        setBalance(creator.id, LAB_ACCOUNTS.creator.balance, 'reset');
        db.run('UPDATE notifications SET read_at = COALESCE(read_at, ?) WHERE user_id IN (?,?)', new Date().toISOString(), sender.id, creator.id);
      });
      return api.state();
    },

    topup({ account = 'sender', amount }) {
      const u = api.accounts()[oneOf(account, 'Account', ['sender', 'creator'])];
      const n = int(amount, 'Amount', { min: 1, max: 1_000_000 });
      ctx.wallet.apply(u.id, { type: 'admin_grant', amount: n, idempotencyKey: `lab:topup:${u.id}:${crypto.randomUUID()}`, description: 'Testing lab: simulated top-up' });
      return api.state();
    },

    /** The document to play for a gift: the published snapshot, or the latest saved project (draft testing). */
    giftDoc(giftId, source = 'published') {
      const g = ctx.catalog.row(giftId);
      if (!g) throw notFound('Gift');
      const p = db.get('SELECT doc_json, revision FROM projects WHERE gift_id = ?', g.id);
      if (source === 'draft' && p) return { doc: JSON.parse(p.doc_json), source: 'draft', revision: p.revision };
      if (g.creator_doc_json) return { doc: JSON.parse(g.creator_doc_json), source: 'published', revision: g.published_revision };
      if (p) return { doc: JSON.parse(p.doc_json), source: 'draft', revision: p.revision };
      return { doc: null, source: 'legacy', gift: ctx.catalog.view(g) };
    },
  };
  return api;
}
