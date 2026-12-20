import { newId, now } from '../../core/ids.js';
import { badRequest, forbidden, notFound } from '../../core/errors.js';
import { str, oneOf } from '../../core/validate.js';
import { can } from '../../auth/permissions.js';

export function makeSocial(ctx) {
  const { db } = ctx;

  function giftsOnPost(postId) {
    const rows = db.all(`SELECT gt.id, gt.sender_id, gt.created_at, COALESCE(gt.revealed_gift_id, gt.gift_id) AS gift_id
      FROM gift_transactions gt WHERE gt.context_type = 'post' AND gt.context_id = ? AND gt.is_test = 0 ORDER BY gt.created_at DESC`, postId);
    const totals = new Map();
    for (const r of rows) totals.set(r.gift_id, (totals.get(r.gift_id) ?? 0) + 1);
    return {
      count: rows.length,
      top: [...totals.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([giftId, count]) => ({ gift: ctx.catalog.summary(giftId), count })),
      recentSenders: [...new Set(rows.map((r) => r.sender_id))].slice(0, 5).map((id) => ctx.users.summaryById(id)),
    };
  }

  function postView(row, viewerId) {
    return {
      id: row.id,
      author: ctx.users.summaryById(row.author_id),
      body: row.body,
      imageUrl: row.image_url,
      hidden: !!row.hidden,
      hiddenReason: row.hidden_reason,
      createdAt: row.created_at,
      likes: db.get('SELECT COUNT(*) n FROM post_likes WHERE post_id = ?', row.id).n,
      liked: !!db.get('SELECT 1 FROM post_likes WHERE post_id = ? AND user_id = ?', row.id, viewerId),
      commentCount: db.get('SELECT COUNT(*) n FROM comments WHERE post_id = ? AND hidden = 0', row.id).n,
      comments: db.all('SELECT * FROM comments WHERE post_id = ? AND hidden = 0 ORDER BY created_at ASC LIMIT 50', row.id).map(commentView),
      gifts: giftsOnPost(row.id),
      isOwn: row.author_id === viewerId,
    };
  }

  function commentView(c) {
    return { id: c.id, postId: c.post_id, author: ctx.users.summaryById(c.author_id), body: c.body, createdAt: c.created_at };
  }

  const getPostRow = (id) => {
    const row = db.get('SELECT * FROM posts WHERE id = ?', id);
    if (!row) throw notFound('Post');
    return row;
  };

  return {
    postView,
    createPost(authorId, input) {
      const body = str(input.body, 'Post', { max: 2000, optional: true }) ?? '';
      const imageUrl = input.imageUrl ? str(input.imageUrl, 'Image', { max: 300, pattern: /^\/(uploads|art)\// }) : null;
      if (!body && !imageUrl) throw badRequest('Write something or attach an image.');
      const id = newId('pst');
      db.run('INSERT INTO posts (id, author_id, body, image_url, created_at) VALUES (?,?,?,?,?)', id, authorId, body, imageUrl, input.createdAt ?? now());
      ctx.activity.log(authorId, 'post.create', 'post', id);
      return postView(getPostRow(id), authorId);
    },

    feed({ viewerId, scope = 'all', authorId = null, limit = 50, before = null }) {
      const params = [];
      let where = 'p.hidden = 0';
      if (authorId) { where += ' AND p.author_id = ?'; params.push(authorId); }
      else if (scope === 'following') {
        where += ' AND (p.author_id = ? OR p.author_id IN (SELECT following_id FROM follows WHERE follower_id = ?))';
        params.push(viewerId, viewerId);
      }
      if (before) { where += ' AND p.created_at < ?'; params.push(before); }
      where += " AND (SELECT status FROM users WHERE id = p.author_id) = 'active'";
      return db.all(`SELECT p.* FROM posts p WHERE ${where} ORDER BY p.created_at DESC LIMIT ?`, ...params, limit).map((r) => postView(r, viewerId));
    },

    getPost(id, viewer) {
      const row = getPostRow(id);
      if (row.hidden && row.author_id !== viewer.id && !can(viewer, 'moderation.manage')) throw notFound('Post');
      return postView(row, viewer.id);
    },

    deletePost(id, user) {
      const row = getPostRow(id);
      if (row.author_id !== user.id && !can(user, 'moderation.manage')) throw forbidden();
      db.run('DELETE FROM posts WHERE id = ?', id);
      ctx.activity.log(user.id, 'post.delete', 'post', id);
    },

    like(postId, userId) {
      const row = getPostRow(postId);
      const r = db.run('INSERT OR IGNORE INTO post_likes (post_id, user_id, created_at) VALUES (?,?,?)', postId, userId, now());
      if (r.changes) ctx.notifications.create(row.author_id, 'like', { actorId: userId, entityType: 'post', entityId: postId, data: { excerpt: row.body.slice(0, 80) } });
      return { likes: db.get('SELECT COUNT(*) n FROM post_likes WHERE post_id = ?', postId).n, liked: true };
    },

    unlike(postId, userId) {
      getPostRow(postId);
      db.run('DELETE FROM post_likes WHERE post_id = ? AND user_id = ?', postId, userId);
      return { likes: db.get('SELECT COUNT(*) n FROM post_likes WHERE post_id = ?', postId).n, liked: false };
    },

    comment(postId, userId, input) {
      const row = getPostRow(postId);
      const body = str(input.body, 'Comment', { min: 1, max: 1000 });
      const id = newId('cmt');
      db.run('INSERT INTO comments (id, post_id, author_id, body, created_at) VALUES (?,?,?,?,?)', id, postId, userId, body, input.createdAt ?? now());
      ctx.notifications.create(row.author_id, 'comment', { actorId: userId, entityType: 'post', entityId: postId, data: { excerpt: body.slice(0, 80) } });
      return commentView(db.get('SELECT * FROM comments WHERE id = ?', id));
    },

    deleteComment(commentId, user) {
      const c = db.get('SELECT * FROM comments WHERE id = ?', commentId);
      if (!c) throw notFound('Comment');
      const post = db.get('SELECT author_id FROM posts WHERE id = ?', c.post_id);
      if (c.author_id !== user.id && post?.author_id !== user.id && !can(user, 'moderation.manage')) throw forbidden();
      db.run('DELETE FROM comments WHERE id = ?', commentId);
    },

    report(reporterId, input) {
      const entityType = oneOf(input.entityType, 'Entity type', ['post', 'comment', 'user', 'message']);
      const entityId = str(input.entityId, 'Entity', { min: 1, max: 60 });
      const reason = str(input.reason, 'Reason', { min: 3, max: 500 });
      const id = newId('rpt');
      db.run('INSERT INTO moderation_reports (id, reporter_id, entity_type, entity_id, reason, created_at) VALUES (?,?,?,?,?,?)', id, reporterId, entityType, entityId, reason, now());
      ctx.activity.log(reporterId, 'moderation.report', entityType, entityId, { reason });
      return { id };
    },
  };
}
