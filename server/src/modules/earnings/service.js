// Simulated creator earnings. When someone receives a gift, they earn CREATOR_SHARE of its price
// as earnings (in Shadow Coins). Earnings can be converted into spendable Shadow Coins.
// Nothing here is real money: there are no payouts, bank details or payment providers.
import { badRequest } from '../../core/errors.js';
import { int, str } from '../../core/validate.js';
import { newId, now } from '../../core/ids.js';

export function makeEarnings(ctx) {
  const { db } = ctx;
  const share = () => ctx.config.creatorShare ?? 0.5;
  const balanceOf = (userId) => db.get('SELECT COALESCE(SUM(amount),0) n FROM creator_earnings WHERE user_id = ?', userId).n;

  const api = {
    shareRate: share,

    /** Credit the recipient for a gift transaction. Idempotent (one earning per gift transaction). Call inside the send tx. */
    creditGift({ giftTransactionId, recipientId, senderId, giftId, pricePaid, createdAt }) {
      const amount = Math.floor(pricePaid * share());
      if (amount <= 0) return null;
      if (db.get('SELECT 1 FROM creator_earnings WHERE gift_transaction_id = ?', giftTransactionId)) return null;
      const id = newId('ern');
      db.run(`INSERT INTO creator_earnings (id, user_id, type, amount, gross, share, gift_transaction_id, sender_id, gift_id, idempotency_key, created_at)
              VALUES (?,?,'gift',?,?,?,?,?,?,?,?)`, id, recipientId, amount, pricePaid, share(), giftTransactionId, senderId, giftId, `earn:${giftTransactionId}`, createdAt ?? now());
      return { id, amount };
    },

    summary(userId) {
      const q = (sql, ...p) => db.get(sql, userId, ...p);
      const lifetime = q("SELECT COALESCE(SUM(amount),0) n, COUNT(*) c FROM creator_earnings WHERE user_id = ? AND type = 'gift'");
      const converted = -q("SELECT COALESCE(SUM(amount),0) n FROM creator_earnings WHERE user_id = ? AND type = 'conversion'").n;
      const since = new Date(Date.now() - 13 * 864e5).toISOString().slice(0, 10);
      const rows = db.all(`SELECT substr(created_at,1,10) d, SUM(amount) n FROM creator_earnings WHERE user_id = ? AND type = 'gift' AND substr(created_at,1,10) >= ? GROUP BY d`, userId, since);
      const byDay = Array.from({ length: 14 }, (_, i) => {
        const d = new Date(Date.now() - (13 - i) * 864e5).toISOString().slice(0, 10);
        return { date: d, amount: rows.find((r) => r.d === d)?.n ?? 0 };
      });
      return {
        available: balanceOf(userId), lifetime: lifetime.n, giftsCounted: lifetime.c, converted,
        sharePercent: Math.round(share() * 100), byDay,
        topGifts: db.all(`SELECT gift_id, COUNT(*) count, SUM(amount) amount FROM creator_earnings WHERE user_id = ? AND type = 'gift' GROUP BY gift_id ORDER BY amount DESC LIMIT 5`, userId)
          .map((r) => ({ gift: ctx.catalog.summary(r.gift_id), count: r.count, amount: r.amount })).filter((r) => r.gift),
        topSupporters: db.all(`SELECT sender_id, COUNT(*) count, SUM(amount) amount FROM creator_earnings WHERE user_id = ? AND type = 'gift' GROUP BY sender_id ORDER BY amount DESC LIMIT 5`, userId)
          .map((r) => ({ user: ctx.users.summaryById(r.sender_id), count: r.count, amount: r.amount })).filter((r) => r.user),
        recent: db.all(`SELECT * FROM creator_earnings WHERE user_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 30`, userId).map((e) => ({
          id: e.id, type: e.type, amount: e.amount, gross: e.gross, createdAt: e.created_at,
          gift: e.gift_id ? ctx.catalog.summary(e.gift_id) : null, sender: e.sender_id ? ctx.users.summaryById(e.sender_id) : null,
        })),
      };
    },

    /** Move earnings into the spendable Shadow Coin wallet (1:1). Never overdraws; idempotent per client key. */
    convert(userId, input) {
      const clientKey = str(input.idempotencyKey, 'Transaction key', { min: 8, max: 100 });
      const key = `convert:${userId}:${clientKey}`;
      return db.tx(() => {
        const prior = db.get('SELECT * FROM creator_earnings WHERE idempotency_key = ?', key);
        if (prior) return { duplicate: true, converted: -prior.amount, earnings: api.summary(userId), wallet: ctx.wallet.get(userId) };
        const available = balanceOf(userId);
        const amount = input.all ? available : int(input.amount, 'Amount', { min: 1, max: 10_000_000 });
        if (amount <= 0) throw badRequest('You have no earnings to convert yet.');
        if (amount > available) throw badRequest(`You only have ${available} Shadow Coins of earnings available.`);
        const id = newId('ern');
        db.run(`INSERT INTO creator_earnings (id, user_id, type, amount, idempotency_key, created_at) VALUES (?,?,'conversion',?,?,?)`, id, userId, -amount, key, now());
        ctx.wallet.apply(userId, { type: 'earnings_conversion', amount, idempotencyKey: `${key}:coins`, referenceType: 'earnings', referenceId: id, description: 'Creator earnings converted to Shadow Coins' });
        ctx.activity.log(userId, 'earnings.convert', 'earnings', id, { amount });
        return { duplicate: false, converted: amount, earnings: api.summary(userId), wallet: ctx.wallet.get(userId) };
      });
    },

    totals() {
      const t = db.get("SELECT COALESCE(SUM(CASE WHEN type='gift' THEN amount END),0) earned, COALESCE(-SUM(CASE WHEN type='conversion' THEN amount END),0) converted FROM creator_earnings");
      return {
        earned: t.earned, converted: t.converted, outstanding: t.earned - t.converted, sharePercent: Math.round(share() * 100),
        topCreators: db.all("SELECT user_id, SUM(amount) amount, COUNT(*) gifts FROM creator_earnings WHERE type = 'gift' GROUP BY user_id ORDER BY amount DESC LIMIT 8")
          .map((r) => ({ user: ctx.users.summaryById(r.user_id), amount: r.amount, gifts: r.gifts })).filter((r) => r.user),
      };
    },
  };
  return api;
}
