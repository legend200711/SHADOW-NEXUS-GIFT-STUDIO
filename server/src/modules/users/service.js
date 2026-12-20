import { newId, now } from '../../core/ids.js';
import { badRequest, notFound } from '../../core/errors.js';
import { str } from '../../core/validate.js';
import { isConnected } from '../../core/events.js';
import { permissionsFor } from '../../auth/permissions.js';

export const DEFAULT_SETTINGS = {
  reducedMotion: false,          // replaces motion with simple fades
  animationIntensity: 'normal',  // low | normal | high
  fullscreenReveals: true,       // allow premium full-screen reveals
  animationSpeed: 1,             // global speed multiplier
  notifyGifts: true,
  notifyLikes: true,
  notifyComments: true,
  notifyFollows: true,
  notifyMessages: true,
  showInventoryPublicly: true,
  performance: 'balanced',       // editor rendering quality: battery | balanced | high
  autosave: true,                // autosave projects while editing
  maxImageSize: 4096,            // longest side artwork is decoded at in the editor (memory saver)
};

const ONLINE_WINDOW_MS = 2 * 60 * 1000;

export function makeUsers(ctx) {
  const { db } = ctx;

  const isOnline = (row) => isConnected(row.id) || (row.last_seen_at && Date.now() - Date.parse(row.last_seen_at) < ONLINE_WINDOW_MS);

  const avatarFallback = (row) => `/art/avatar.svg?seed=${encodeURIComponent(row.username)}&name=${encodeURIComponent(row.display_name)}`;
  const coverFallback = (row) => `/art/cover.svg?seed=${encodeURIComponent(row.username)}`;

  function counts(id) {
    return db.get(`SELECT
      (SELECT COUNT(*) FROM follows WHERE following_id = ?1) AS followers,
      (SELECT COUNT(*) FROM follows WHERE follower_id = ?1) AS following,
      (SELECT COUNT(*) FROM posts WHERE author_id = ?1 AND hidden = 0) AS posts,
      (SELECT COUNT(*) FROM inventory_items WHERE owner_id = ?1) AS giftsReceived,
      (SELECT COUNT(*) FROM gift_transactions WHERE sender_id = ?1 AND is_test = 0) AS giftsSent`, id);
  }

  function summary(row) {
    if (!row) return null;
    return {
      id: row.id,
      username: row.username,
      displayName: row.display_name,
      avatarUrl: row.avatar_url || avatarFallback(row),
      role: row.role,
      online: !!isOnline(row),
    };
  }

  const api = {
    create({ username, displayName, email, passwordHash, role = 'member', bio = '', location = '', website = '', avatarUrl = null, coverUrl = null, createdAt }) {
      const id = newId('usr');
      db.tx(() => {
        db.run(`INSERT INTO users (id, username, email, password_hash, display_name, bio, location, website, avatar_url, cover_url, role, is_test, settings_json, created_at)
                VALUES (?,?,?,?,?,?,?,?,?,?,?,1,?,?)`,
          id, username, email, passwordHash, displayName, bio, location, website, avatarUrl, coverUrl, role, JSON.stringify(DEFAULT_SETTINGS), createdAt ?? now());
        ctx.wallet.open(id);
      });
      return db.get('SELECT * FROM users WHERE id = ?', id);
    },

    row(id) { return db.get('SELECT * FROM users WHERE id = ?', id); },
    byUsername(username) { return db.get('SELECT * FROM users WHERE username = ?', username); },
    summary,
    summaryById(id) { return summary(db.get('SELECT * FROM users WHERE id = ?', id)); },

    settings(id) {
      const row = db.get('SELECT settings_json FROM users WHERE id = ?', id);
      return { ...DEFAULT_SETTINGS, ...(row ? JSON.parse(row.settings_json) : {}) };
    },

    publicView(idOrUsername, viewerId) {
      const row = db.get('SELECT * FROM users WHERE id = ?1 OR username = ?1', idOrUsername);
      if (!row) throw notFound('Member');
      const settings = api.settings(row.id);
      return {
        ...summary(row),
        bio: row.bio,
        location: row.location,
        website: row.website,
        coverUrl: row.cover_url || coverFallback(row),
        status: row.status,
        joinedAt: row.created_at,
        lastSeenAt: row.last_seen_at,
        stats: counts(row.id),
        isFollowing: viewerId ? !!db.get('SELECT 1 FROM follows WHERE follower_id = ? AND following_id = ?', viewerId, row.id) : false,
        followsYou: viewerId ? !!db.get('SELECT 1 FROM follows WHERE follower_id = ? AND following_id = ?', row.id, viewerId) : false,
        isSelf: viewerId === row.id,
        showInventoryPublicly: settings.showInventoryPublicly,
      };
    },

    privateView(id) {
      const row = db.get('SELECT * FROM users WHERE id = ?', id);
      return {
        ...api.publicView(id, id),
        email: row.email,
        settings: api.settings(id),
        permissions: permissionsFor(row.role),
        wallet: ctx.wallet.get(id),
        unreadNotifications: db.get('SELECT COUNT(*) n FROM notifications WHERE user_id = ? AND read_at IS NULL', id).n,
        unreadMessages: db.get('SELECT COUNT(*) n FROM messages WHERE recipient_id = ? AND read_at IS NULL', id).n,
      };
    },

    updateProfile(id, input) {
      const fields = {};
      if ('displayName' in input) fields.display_name = str(input.displayName, 'Display name', { min: 1, max: 40 });
      if ('bio' in input) fields.bio = str(input.bio, 'Bio', { max: 280 });
      if ('location' in input) fields.location = str(input.location, 'Location', { max: 60 });
      if ('website' in input) fields.website = str(input.website, 'Website', { max: 120 });
      if ('avatarUrl' in input) fields.avatar_url = input.avatarUrl ? str(input.avatarUrl, 'Avatar', { max: 300, pattern: /^\/(uploads|art)\// }) : null;
      if ('coverUrl' in input) fields.cover_url = input.coverUrl ? str(input.coverUrl, 'Cover', { max: 300, pattern: /^\/(uploads|art)\// }) : null;
      const keys = Object.keys(fields);
      if (!keys.length) throw badRequest('Nothing to update.');
      db.run(`UPDATE users SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`, ...keys.map((k) => fields[k]), id);
      ctx.activity.log(id, 'profile.update', 'user', id, { fields: keys });
      return api.privateView(id);
    },

    updateSettings(id, input) {
      const current = api.settings(id);
      const next = { ...current };
      for (const [k, def] of Object.entries(DEFAULT_SETTINGS)) {
        if (!(k in input)) continue;
        const v = input[k];
        if (typeof def === 'boolean') next[k] = !!v;
        else if (k === 'animationIntensity') { if (['low', 'normal', 'high'].includes(v)) next[k] = v; else throw badRequest('Invalid animation intensity.'); }
        else if (k === 'performance') { if (['battery', 'balanced', 'high'].includes(v)) next[k] = v; else throw badRequest('Invalid performance mode.'); }
        else if (k === 'maxImageSize') { const n = Number(v); if (![1024, 2048, 4096].includes(n)) throw badRequest('Image size must be 1024, 2048 or 4096.'); next[k] = n; }
        else if (k === 'animationSpeed') { const n = Number(v); if (!(n >= 0.25 && n <= 3)) throw badRequest('Animation speed must be 0.25–3.'); next[k] = n; }
      }
      db.run('UPDATE users SET settings_json = ? WHERE id = ?', JSON.stringify(next), id);
      return next;
    },

    explore({ q = '', viewerId, filter = 'all', limit = 60 }) {
      const like = `%${String(q).trim()}%`;
      let rows = db.all(`SELECT * FROM users WHERE status = 'active' AND (username LIKE ? OR display_name LIKE ? OR bio LIKE ?) ORDER BY created_at LIMIT ?`, like, like, like, limit);
      let list = rows.map((r) => ({ ...api.publicView(r.id, viewerId) }));
      if (filter === 'online') list = list.filter((u) => u.online);
      if (filter === 'following') list = list.filter((u) => u.isFollowing);
      if (filter === 'suggested') list = list.filter((u) => !u.isFollowing && !u.isSelf);
      return list;
    },

    follow(followerId, targetId) {
      const target = api.row(targetId);
      if (!target) throw notFound('Member');
      if (followerId === targetId) throw badRequest('You cannot follow yourself.');
      const res = db.run('INSERT OR IGNORE INTO follows (follower_id, following_id, created_at) VALUES (?,?,?)', followerId, targetId, now());
      if (res.changes) ctx.notifications.create(targetId, 'follow', { actorId: followerId, entityType: 'user', entityId: followerId });
      return api.publicView(targetId, followerId);
    },

    unfollow(followerId, targetId) {
      db.run('DELETE FROM follows WHERE follower_id = ? AND following_id = ?', followerId, targetId);
      return api.publicView(targetId, followerId);
    },

    followList(userId, which, viewerId) {
      const sql = which === 'followers'
        ? 'SELECT u.* FROM follows f JOIN users u ON u.id = f.follower_id WHERE f.following_id = ? ORDER BY f.created_at DESC'
        : 'SELECT u.* FROM follows f JOIN users u ON u.id = f.following_id WHERE f.follower_id = ? ORDER BY f.created_at DESC';
      return db.all(sql, userId).map((r) => ({ ...summary(r), bio: r.bio, isFollowing: viewerId ? !!db.get('SELECT 1 FROM follows WHERE follower_id = ? AND following_id = ?', viewerId, r.id) : false }));
    },

    online() {
      return db.all(`SELECT * FROM users WHERE status = 'active'`).filter(isOnline).map(summary);
    },
  };
  return api;
}
