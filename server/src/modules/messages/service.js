import { newId, now } from '../../core/ids.js';
import { badRequest, notFound } from '../../core/errors.js';
import { str } from '../../core/validate.js';
import { publish } from '../../core/events.js';

export function makeMessages(ctx) {
  const { db } = ctx;

  function view(m) {
    return {
      id: m.id,
      senderId: m.sender_id,
      recipientId: m.recipient_id,
      body: m.body,
      gift: m.gift_transaction_id ? ctx.gifting.transactionView(m.gift_transaction_id) : null,
      createdAt: m.created_at,
      read: !!m.read_at,
    };
  }

  const api = {
    view,
    // Internal: used by both plain messages and gift-in-message delivery.
    insert(senderId, recipientId, body, giftTransactionId = null, createdAt = null) {
      const id = newId('msg');
      db.run('INSERT INTO messages (id, sender_id, recipient_id, body, gift_transaction_id, created_at) VALUES (?,?,?,?,?,?)',
        id, senderId, recipientId, body, giftTransactionId, createdAt ?? now());
      const msg = view(db.get('SELECT * FROM messages WHERE id = ?', id));
      publish(recipientId, 'message', { message: msg, from: ctx.users.summaryById(senderId) });
      publish(senderId, 'message', { message: msg, from: ctx.users.summaryById(senderId) });
      return msg;
    },

    send(senderId, recipientId, input) {
      const recipient = ctx.users.row(recipientId);
      if (!recipient) throw notFound('Member');
      if (recipientId === senderId) throw badRequest('You cannot message yourself.');
      const body = str(input.body, 'Message', { min: 1, max: 2000 });
      const msg = api.insert(senderId, recipientId, body, null, input.createdAt);
      ctx.notifications.create(recipientId, 'message', { actorId: senderId, entityType: 'conversation', entityId: senderId, data: { excerpt: body.slice(0, 80) } });
      return msg;
    },

    conversations(userId) {
      const rows = db.all(`
        SELECT CASE WHEN sender_id = ?1 THEN recipient_id ELSE sender_id END AS other_id, MAX(created_at) AS last_at
        FROM messages WHERE sender_id = ?1 OR recipient_id = ?1 GROUP BY other_id ORDER BY last_at DESC`, userId);
      return rows.map((r) => {
        const last = db.get(`SELECT * FROM messages WHERE (sender_id = ?1 AND recipient_id = ?2) OR (sender_id = ?2 AND recipient_id = ?1) ORDER BY created_at DESC LIMIT 1`, userId, r.other_id);
        return {
          user: ctx.users.summaryById(r.other_id),
          lastMessage: view(last),
          unread: db.get('SELECT COUNT(*) n FROM messages WHERE sender_id = ? AND recipient_id = ? AND read_at IS NULL', r.other_id, userId).n,
        };
      });
    },

    thread(userId, otherId, { limit = 200 } = {}) {
      if (!ctx.users.row(otherId)) throw notFound('Member');
      db.run('UPDATE messages SET read_at = ? WHERE sender_id = ? AND recipient_id = ? AND read_at IS NULL', now(), otherId, userId);
      const rows = db.all(`SELECT * FROM (SELECT * FROM messages WHERE (sender_id = ?1 AND recipient_id = ?2) OR (sender_id = ?2 AND recipient_id = ?1) ORDER BY created_at DESC LIMIT ?3) ORDER BY created_at ASC`, userId, otherId, limit);
      return { user: ctx.users.publicView(otherId, userId), messages: rows.map(view) };
    },
  };
  return api;
}
