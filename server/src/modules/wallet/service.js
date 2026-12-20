// Shadow Coin wallet — SIMULATED currency. No real money, no payment provider.
// Guarantees:
//   • balances can never go negative (validated in code AND by a CHECK constraint)
//   • every transaction has a unique idempotency key, so a replayed request is never applied twice
//   • balance change + ledger entry happen in one atomic DB transaction
import { newId, now } from '../../core/ids.js';
import { AppError, badRequest, conflict, notFound } from '../../core/errors.js';
import { int, str } from '../../core/validate.js';

const MAX_SINGLE = 1_000_000;
const utcDay = (d = new Date()) => d.toISOString().slice(0, 10);

export function makeWallet(ctx) {
  const { db, config } = ctx;

  const txView = (t) => t && ({
    id: t.id, type: t.type, amount: t.amount, balanceAfter: t.balance_after, referenceType: t.reference_type,
    referenceId: t.reference_id, description: t.description, createdAt: t.created_at,
  });

  const api = {
    txView,
    open(userId) {
      db.tx(() => {
        db.run('INSERT OR IGNORE INTO wallets (user_id, balance, updated_at) VALUES (?, 0, ?)', userId, now());
        if (config.startingBalance > 0) {
          api.apply(userId, { type: 'starting_balance', amount: config.startingBalance, idempotencyKey: `start:${userId}`, description: 'Welcome to the Nexus — starting test balance' });
        }
      });
    },

    get(userId) {
      const w = db.get('SELECT * FROM wallets WHERE user_id = ?', userId);
      if (!w) throw notFound('Wallet');
      const today = utcDay();
      return {
        balance: w.balance,
        lifetimeEarned: w.lifetime_earned,
        lifetimeSpent: w.lifetime_spent,
        dailyClaimedToday: !!db.get('SELECT 1 FROM coin_transactions WHERE idempotency_key = ?', `daily:${userId}:${today}`),
        dailyStreak: api.streak(userId),
        nextDailyReward: api.dailyAmount(userId),
        currency: 'SC (simulated)',
      };
    },

    /**
     * Apply a signed amount to a wallet atomically.
     * Returns { transaction, duplicate }. A repeated idempotency key for the same user/type/amount is
     * reported as duplicate (and NOT applied again); a key reused for a different operation is rejected.
     */
    apply(userId, { type, amount, idempotencyKey, referenceType = null, referenceId = null, description = '' }) {
      if (!Number.isInteger(amount) || amount === 0 || Math.abs(amount) > MAX_SINGLE) throw badRequest('Invalid coin amount.');
      if (!idempotencyKey || typeof idempotencyKey !== 'string' || idempotencyKey.length > 200) throw badRequest('A transaction key is required.');
      return db.tx(() => {
        const existing = db.get('SELECT * FROM coin_transactions WHERE idempotency_key = ?', idempotencyKey);
        if (existing) {
          if (existing.user_id === userId && existing.type === type && existing.amount === amount) return { transaction: txView(existing), duplicate: true };
          throw conflict('Duplicate transaction key.', 'duplicate_transaction');
        }
        const w = db.get('SELECT balance FROM wallets WHERE user_id = ?', userId);
        if (!w) throw notFound('Wallet');
        const next = w.balance + amount;
        if (next < 0) throw new AppError(402, 'insufficient_funds', `Not enough Shadow Coins (balance ${w.balance}, need ${-amount}).`, { balance: w.balance, required: -amount });
        db.run(`UPDATE wallets SET balance = ?, lifetime_earned = lifetime_earned + ?, lifetime_spent = lifetime_spent + ?, updated_at = ? WHERE user_id = ?`,
          next, Math.max(amount, 0), Math.max(-amount, 0), now(), userId);
        const id = newId('ctx');
        db.run(`INSERT INTO coin_transactions (id, user_id, type, amount, balance_after, idempotency_key, reference_type, reference_id, description, created_at)
                VALUES (?,?,?,?,?,?,?,?,?,?)`, id, userId, type, amount, next, idempotencyKey, referenceType, referenceId, description, now());
        return { transaction: txView(db.get('SELECT * FROM coin_transactions WHERE id = ?', id)), duplicate: false };
      });
    },

    streak(userId) {
      let streak = 0;
      const d = new Date();
      // If today not yet claimed, count streak ending yesterday.
      if (!db.get('SELECT 1 FROM coin_transactions WHERE idempotency_key = ?', `daily:${userId}:${utcDay(d)}`)) d.setUTCDate(d.getUTCDate() - 1);
      while (db.get('SELECT 1 FROM coin_transactions WHERE idempotency_key = ?', `daily:${userId}:${utcDay(d)}`) && streak < 365) {
        streak++;
        d.setUTCDate(d.getUTCDate() - 1);
      }
      return streak;
    },

    dailyAmount(userId) {
      const claimedToday = !!db.get('SELECT 1 FROM coin_transactions WHERE idempotency_key = ?', `daily:${userId}:${utcDay()}`);
      const streakBefore = claimedToday ? api.streak(userId) - 1 : api.streak(userId);
      return config.dailyReward + 25 * Math.min(streakBefore, 6); // streak bonus caps at day 7
    },

    claimDaily(userId) {
      const today = utcDay();
      const key = `daily:${userId}:${today}`;
      if (db.get('SELECT 1 FROM coin_transactions WHERE idempotency_key = ?', key)) throw conflict('Daily reward already claimed today. Come back tomorrow!', 'already_claimed');
      const amount = api.dailyAmount(userId);
      const res = api.apply(userId, { type: 'daily_reward', amount, idempotencyKey: key, referenceType: 'daily', referenceId: today, description: `Daily reward (${today})` });
      ctx.activity.log(userId, 'wallet.daily_reward', 'wallet', userId, { amount });
      return { ...res, wallet: api.get(userId) };
    },

    redeemPromo(userId, rawCode) {
      const code = str(rawCode, 'Promo code', { min: 2, max: 40 }).toUpperCase();
      return db.tx(() => {
        const promo = db.get('SELECT * FROM promo_codes WHERE code = ?', code);
        if (!promo || !promo.active) throw badRequest('That promo code is not valid.');
        if (promo.expires_at && promo.expires_at < now()) throw badRequest('That promo code has expired.');
        if (promo.max_redemptions !== null && promo.redemptions >= promo.max_redemptions) throw badRequest('That promo code has been fully redeemed.');
        if (db.get('SELECT 1 FROM promo_redemptions WHERE code = ? AND user_id = ?', promo.code, userId)) throw conflict('You already redeemed this code.', 'already_redeemed');
        db.run('INSERT INTO promo_redemptions (code, user_id, created_at) VALUES (?,?,?)', promo.code, userId, now());
        db.run('UPDATE promo_codes SET redemptions = redemptions + 1 WHERE code = ?', promo.code);
        const res = api.apply(userId, { type: 'promo_reward', amount: promo.amount, idempotencyKey: `promo:${promo.code}:${userId}`, referenceType: 'promo', referenceId: promo.code, description: promo.description || `Promo code ${promo.code}` });
        ctx.activity.log(userId, 'wallet.promo', 'promo', promo.code, { amount: promo.amount });
        return { ...res, wallet: api.get(userId) };
      });
    },

    history(userId, { limit = 100, type } = {}) {
      return db.all(`SELECT * FROM coin_transactions WHERE user_id = ? ${type ? 'AND type = ?' : ''} ORDER BY created_at DESC, rowid DESC LIMIT ?`, ...(type ? [userId, type, limit] : [userId, limit])).map(txView);
    },

    adminAdjust(adminId, input) {
      const userId = str(input.userId, 'User', { min: 1 });
      if (!ctx.users.row(userId)) throw notFound('User');
      const amount = int(input.amount, 'Amount', { min: -MAX_SINGLE, max: MAX_SINGLE });
      if (amount === 0) throw badRequest('Amount cannot be zero.');
      const reason = str(input.reason, 'Reason', { min: 3, max: 200 });
      const key = input.idempotencyKey ? `admin:${adminId}:${str(input.idempotencyKey, 'Key', { max: 100 })}` : `admin:${newId('adj')}`;
      const res = api.apply(userId, { type: amount > 0 ? 'admin_grant' : 'admin_deduct', amount, idempotencyKey: key, referenceType: 'admin', referenceId: adminId, description: reason });
      ctx.activity.log(adminId, amount > 0 ? 'coins.grant' : 'coins.deduct', 'user', userId, { amount, reason });
      if (amount > 0 && !res.duplicate) ctx.notifications.create(userId, 'coins', { actorId: adminId, data: { amount, reason } });
      return { ...res, wallet: api.get(userId) };
    },
  };
  return api;
}
