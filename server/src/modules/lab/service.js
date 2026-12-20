// Gift Laboratory — development & QA tools. Nothing here spends coins.
import { newId, now } from '../../core/ids.js';
import { badRequest, notFound } from '../../core/errors.js';
import { str } from '../../core/validate.js';
import { publish } from '../../core/events.js';
import { normalizeAnimation } from '../../../../shared/animation-schema.js';
import { normalizeArt } from '../../../../shared/gift-art.js';

export function makeLab(ctx) {
  const { db } = ctx;
  return {
    /** Preview: returns a delivery payload for local playback. No DB writes, no coins. */
    preview(actorId, input) {
      const g = ctx.catalog.row(str(input.giftId, 'Gift', { min: 1 }));
      if (!g) throw notFound('Gift');
      const me = ctx.users.summaryById(actorId);
      const recipient = input.recipientId ? ctx.users.summaryById(input.recipientId) : me;
      return {
        transactionId: 'preview',
        preview: true, test: true,
        gift: { ...ctx.catalog.summary(g.id), description: g.description, animation: input.animation ? normalizeAnimation(input.animation) : normalizeAnimation(g.animation_json) },
        sender: me, recipient: recipient ?? me, message: input.message ?? 'Preview — no coins spent',
        contextType: 'lab', createdAt: now(),
      };
    },

    /**
     * Test delivery: records an is_test gift transaction (price 0, no coin movement) and pushes the live
     * animation + a TEST notification to the recipient. Optionally adds to the recipient's inventory.
     */
    testDelivery(actorId, input) {
      const g = ctx.catalog.row(str(input.giftId, 'Gift', { min: 1 }));
      if (!g) throw notFound('Gift');
      const recipient = ctx.users.row(str(input.recipientId, 'Recipient', { min: 1 }));
      if (!recipient) throw notFound('Recipient');
      if (recipient.id === actorId) throw badRequest('Choose a different test recipient (sender and recipient must differ).');
      const message = str(input.message ?? '', 'Message', { max: 280 });
      const id = newId('gtx');
      db.tx(() => {
        db.run(`INSERT INTO gift_transactions (id, gift_id, sender_id, recipient_id, price_paid, message, context_type, context_id, idempotency_key, is_test, created_at)
                VALUES (?,?,?,?,0,?,'lab',NULL,?,1,?)`, id, g.id, actorId, recipient.id, message, `lab:${id}`, now());
        if (input.addToInventory) db.run('INSERT INTO inventory_items (id, owner_id, gift_id, gift_transaction_id, received_at) VALUES (?,?,?,?,?)', newId('inv'), recipient.id, g.id, id, now());
      });
      const tx = ctx.gifting.transactionView(id);
      const payload = ctx.gifting.deliveryPayload(tx, { test: true });
      if (input.animation) payload.gift.animation = normalizeAnimation(input.animation);
      const delivered = publish(recipient.id, 'gift', payload);
      const notification = ctx.notifications.create(recipient.id, 'gift', {
        actorId, entityType: 'gift_transaction', entityId: id, isTest: true, force: true,
        data: { giftName: g.name, giftId: g.id, rarity: g.rarity, message, test: true, artworkUrl: tx.gift.artworkUrl },
      });
      ctx.activity.log(actorId, 'lab.test_delivery', 'gift', g.id, { to: recipient.id, addToInventory: !!input.addToInventory });
      return { transaction: tx, delivery: payload, liveConnections: delivered, notification };
    },

    testNotification(actorId, input) {
      const recipient = ctx.users.row(str(input.recipientId, 'Recipient', { min: 1 }));
      if (!recipient) throw notFound('Recipient');
      const type = ['gift', 'like', 'comment', 'follow', 'message', 'achievement', 'coins', 'system'].includes(input.type) ? input.type : 'system';
      const n = ctx.notifications.create(recipient.id, type, {
        actorId: recipient.id === actorId ? null : actorId, isTest: true, force: true,
        data: { text: str(input.text ?? 'This is a test notification from the Gift Laboratory.', 'Text', { max: 200 }), giftName: 'Test Gift', name: 'Test Achievement', amount: 100, excerpt: 'Test content' },
      });
      ctx.activity.log(actorId, 'lab.test_notification', 'user', recipient.id, { type });
      return { notification: n };
    },

    // Server-side helpers for the lab UI
    normalize(input) {
      return { animation: normalizeAnimation(input.animation ?? {}), art: normalizeArt(input.art ?? {}) };
    },
  };
}
