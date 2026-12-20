import { newId, now } from '../../core/ids.js';
import { publish } from '../../core/events.js';

// Which user setting gates which notification type.
const PREF = { like: 'notifyLikes', comment: 'notifyComments', follow: 'notifyFollows', message: 'notifyMessages', gift: 'notifyGifts' };

export function makeNotifications(ctx) {
  const { db } = ctx;

  function view(row) {
    return {
      id: row.id,
      type: row.type,
      actor: row.actor_id ? ctx.users.summaryById(row.actor_id) : null,
      entityType: row.entity_type,
      entityId: row.entity_id,
      data: JSON.parse(row.data_json),
      isTest: !!row.is_test,
      createdAt: row.created_at,
      read: !!row.read_at,
    };
  }

  return {
    create(userId, type, { actorId = null, entityType = null, entityId = null, data = {}, isTest = false, force = false } = {}) {
      if (actorId && actorId === userId && !isTest) return null;
      const pref = PREF[type];
      if (pref && !force && ctx.users.settings(userId)[pref] === false) return null;
      const id = newId('ntf');
      db.run(`INSERT INTO notifications (id, user_id, type, actor_id, entity_type, entity_id, data_json, is_test, created_at) VALUES (?,?,?,?,?,?,?,?,?)`,
        id, userId, type, actorId, entityType, entityId, JSON.stringify(data), isTest ? 1 : 0, now());
      const n = view(db.get('SELECT * FROM notifications WHERE id = ?', id));
      publish(userId, 'notification', n);
      return n;
    },
    list(userId, { unreadOnly = false, limit = 100 } = {}) {
      return db.all(`SELECT * FROM notifications WHERE user_id = ? ${unreadOnly ? 'AND read_at IS NULL' : ''} ORDER BY created_at DESC LIMIT ?`, userId, limit).map(view);
    },
    unreadCount: (userId) => db.get('SELECT COUNT(*) n FROM notifications WHERE user_id = ? AND read_at IS NULL', userId).n,
    markRead(userId, ids) {
      if (!ids?.length) db.run('UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL', now(), userId);
      else for (const id of ids) db.run('UPDATE notifications SET read_at = ? WHERE id = ? AND user_id = ?', now(), id, userId);
      return { unread: db.get('SELECT COUNT(*) n FROM notifications WHERE user_id = ? AND read_at IS NULL', userId).n };
    },
    clear(userId) { db.run('DELETE FROM notifications WHERE user_id = ?', userId); },
  };
}
