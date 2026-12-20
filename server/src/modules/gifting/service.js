// Gift sending pipeline. One atomic DB transaction per send:
//   validate → reserve stock → debit coins → (mystery reveal) → record transaction → add to recipient inventory
//   → attach to message/post context → notify recipient → live animation event → achievements
import { newId, now } from '../../core/ids.js';
import { AppError, badRequest, notFound } from '../../core/errors.js';
import { str, oneOf } from '../../core/validate.js';
import { publish } from '../../core/events.js';
import { RARITY_META, normalizeRarity } from '../../../../shared/rarity.js';

const CONTEXTS = ['profile', 'post', 'message', 'shop'];

export function makeGifting(ctx) {
  const { db } = ctx;

  function transactionView(id) {
    const t = db.get('SELECT * FROM gift_transactions WHERE id = ?', id);
    if (!t) return null;
    return {
      id: t.id,
      gift: ctx.catalog.summary(t.gift_id),
      revealedGift: t.revealed_gift_id ? ctx.catalog.summary(t.revealed_gift_id) : null,
      sender: ctx.users.summaryById(t.sender_id),
      recipient: ctx.users.summaryById(t.recipient_id),
      pricePaid: t.price_paid,
      message: t.message,
      contextType: t.context_type,
      contextId: t.context_id,
      isTest: !!t.is_test,
      createdAt: t.created_at,
    };
  }

  function pickMystery(g) {
    let pool = g.mystery_pool_json ? JSON.parse(g.mystery_pool_json) : [];
    pool = pool.map((id) => ctx.catalog.row(id)).filter((x) => x && x.status === 'published' && !x.is_mystery);
    if (!pool.length) pool = db.all("SELECT * FROM gifts WHERE status = 'published' AND is_mystery = 0");
    if (!pool.length) return null;
    const total = pool.reduce((s, x) => s + RARITY_META[normalizeRarity(x.rarity)].weight, 0);
    let roll = Math.random() * total;
    for (const x of pool) { roll -= RARITY_META[normalizeRarity(x.rarity)].weight; if (roll <= 0) return x; }
    return pool[pool.length - 1];
  }

  /** The payload the recipient's browser uses to play the animation. */
  function deliveryPayload(txView, { preview = false, test = false } = {}) {
    const shown = txView.revealedGift ?? txView.gift;
    const full = ctx.catalog.row(shown.id);
    return {
      transactionId: txView.id,
      preview, test,
      gift: { ...shown, name: full.name, description: full.description, rarity: full.rarity },
      mysteryBox: txView.revealedGift ? txView.gift : null,
      sender: txView.sender, recipient: txView.recipient, message: txView.message,
      contextType: txView.contextType, contextId: txView.contextId, createdAt: txView.createdAt,
    };
  }

  const api = {
    transactionView,
    deliveryPayload,

    send(senderId, input, { allowDraft = false, contexts = CONTEXTS, extra = null } = {}) {
      const clientKey = str(input.idempotencyKey, 'Transaction key', { min: 8, max: 100 });
      const key = `gift:${senderId}:${clientKey}`;
      const giftId = str(input.giftId, 'Gift', { min: 1 });
      const message = str(input.message ?? '', 'Message', { max: 280 });
      const contextType = oneOf(input.contextType ?? 'shop', 'Context', contexts);
      const contextId = input.contextId ? str(input.contextId, 'Context id', { max: 60 }) : null;

      const result = db.tx(() => {
        const existing = db.get('SELECT id FROM gift_transactions WHERE idempotency_key = ?', key);
        if (existing) return { id: existing.id, duplicate: true };

        const g = ctx.catalog.row(giftId);
        if (!g) throw notFound('Gift');
        const avail = ctx.catalog.availabilityOf(g);
        if (!avail.purchasable && !(allowDraft && g.status === 'draft')) throw badRequest(`This gift is unavailable: ${avail.reason}.`);

        let recipientId = input.recipientId ? str(input.recipientId, 'Recipient', { max: 60 }) : null;
        if (contextType === 'post') {
          const post = db.get('SELECT * FROM posts WHERE id = ? AND hidden = 0', contextId);
          if (!post) throw notFound('Post');
          if (recipientId && recipientId !== post.author_id) throw badRequest('Gifts on a post go to its author.');
          recipientId = post.author_id;
        }
        if (!recipientId) throw badRequest('Choose a recipient.');
        const recipient = ctx.users.row(recipientId) ?? ctx.users.byUsername(recipientId);
        if (!recipient || recipient.status !== 'active') throw notFound('Recipient');
        if (recipient.id === senderId) throw badRequest('You cannot send a gift to yourself.');

        if (g.availability === 'limited' && g.stock !== null) {
          const r = db.run('UPDATE gifts SET stock = stock - 1 WHERE id = ? AND stock > 0', g.id);
          if (!r.changes) throw new AppError(409, 'sold_out', 'This limited gift just sold out.');
        }

        const id = newId('gtx');
        let coinTxId = null;
        if (g.price > 0) {
          const { transaction } = ctx.wallet.apply(senderId, {
            type: 'gift_purchase', amount: -g.price, idempotencyKey: `${key}:coins`, referenceType: 'gift_transaction', referenceId: id,
            description: `Sent ${g.name} to @${recipient.username}`,
          });
          coinTxId = transaction.id;
        }
        const revealed = g.is_mystery ? pickMystery(g) : null;
        db.run(`INSERT INTO gift_transactions (id, gift_id, revealed_gift_id, sender_id, recipient_id, price_paid, message, context_type, context_id, coin_transaction_id, idempotency_key, is_test, created_at)
                VALUES (?,?,?,?,?,?,?,?,?,?,?,0,?)`,
          id, g.id, revealed?.id ?? null, senderId, recipient.id, g.price, message, contextType,
          contextType === 'profile' ? recipient.id : contextId, coinTxId, key, input.createdAt ?? now());
        db.run('INSERT INTO inventory_items (id, owner_id, gift_id, gift_transaction_id, received_at) VALUES (?,?,?,?,?)',
          newId('inv'), recipient.id, revealed?.id ?? g.id, id, input.createdAt ?? now());
        if (contextType === 'message') ctx.messages.insert(senderId, recipient.id, message, id, input.createdAt);
        const earned = ctx.earnings.creditGift({ giftTransactionId: id, recipientId: recipient.id, senderId, giftId: g.id, pricePaid: g.price, createdAt: input.createdAt });
        return { id, duplicate: false, recipientId: recipient.id, gift: g, revealed, earned: earned?.amount ?? 0 };
      });

      const tx = transactionView(result.id);
      if (!result.duplicate) {
        const shown = result.revealed ?? result.gift;
        ctx.notifications.create(result.recipientId, 'gift', {
          actorId: senderId, entityType: 'gift_transaction', entityId: result.id,
          data: { giftName: shown.name, giftId: shown.id, rarity: shown.rarity, message, contextType, mystery: !!result.revealed, earned: result.earned, artworkUrl: tx.revealedGift?.artworkUrl ?? tx.gift.artworkUrl },
        });
        publish(result.recipientId, 'gift', { ...deliveryPayload(tx), ...(extra ?? {}) });
        ctx.activity.log(senderId, 'gift.send', 'gift_transaction', result.id, { gift: result.gift.name, to: result.recipientId, price: result.gift.price, context: contextType });
        ctx.inventory.evaluate(result.recipientId);
        ctx.inventory.evaluate(senderId);
      }
      return { transaction: tx, delivery: deliveryPayload(tx), duplicate: result.duplicate, wallet: ctx.wallet.get(senderId) };
    },

    history(userId, { direction = 'all', limit = 100 } = {}) {
      const where = direction === 'sent' ? 'sender_id = ?1' : direction === 'received' ? 'recipient_id = ?1' : '(sender_id = ?1 OR recipient_id = ?1)';
      return db.all(`SELECT id FROM gift_transactions WHERE ${where} AND is_test = 0 ORDER BY created_at DESC LIMIT ?2`, userId, limit)
        .map((r) => ({ ...transactionView(r.id), direction: db.get('SELECT sender_id FROM gift_transactions WHERE id = ?', r.id).sender_id === userId ? 'sent' : 'received' }));
    },
  };
  return api;
}
