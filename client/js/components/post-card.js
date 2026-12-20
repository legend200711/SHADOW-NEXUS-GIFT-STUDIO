import { api } from '../api.js';
import { store } from '../store.js';
import { html, ic, avatar, userLine, timeAgo, roleBadge, fmt, toastError, toastOk, confirmDialog, modal, formData } from '../ui.js';
import { openGiftFlow } from './gift-send.js';

export function postCard(p) {
  const gifts = p.gifts?.count ? html`<div class="post-gifts" title="Gifts sent to this post">
      ${p.gifts.top.map((t) => html`<span class="gift-mini" style="background:none;border:0;padding:0"><img src="${t.gift.artworkUrl}" alt="${t.gift.name}" title="${t.gift.name} ×${t.count}">${t.count > 1 ? html`<small>×${t.count}</small>` : ''}</span>`)}
      <span><strong>${fmt(p.gifts.count)}</strong> gift${p.gifts.count === 1 ? '' : 's'} from ${p.gifts.recentSenders.map((u) => u.displayName).slice(0, 3).join(', ')}${p.gifts.recentSenders.length > 3 ? ' and others' : ''}</span></div>` : '';
  return html`<article class="card post" data-post="${p.id}">
    <div class="post-head">${userLine(p.author, { sub: html`@${p.author.username} · <time datetime="${p.createdAt}">${timeAgo(p.createdAt)}</time>` })}${roleBadge(p.author.role)}<span class="spacer"></span>
      ${p.isOwn || store.can('moderation.manage') ? html`<button class="btn ghost sm" data-action="post-delete" data-id="${p.id}" aria-label="Delete post">${ic('trash')}</button>` : html`<button class="btn ghost sm" data-action="post-report" data-id="${p.id}" aria-label="Report post">${ic('flag')}</button>`}</div>
    ${p.body ? html`<div class="post-body">${p.body}</div>` : ''}
    ${p.imageUrl ? html`<div class="post-image"><img src="${p.imageUrl}" alt="Post image" loading="lazy"></div>` : ''}
    ${gifts}
    <div class="post-actions">
      <button class="btn ghost ${p.liked ? 'liked' : ''}" data-action="post-like" data-id="${p.id}" aria-pressed="${p.liked}">${ic('heart')} <span>${fmt(p.likes)}</span></button>
      <button class="btn ghost" data-action="post-comments" data-id="${p.id}">${ic('comment')} ${fmt(p.commentCount)}</button>
      ${p.isOwn ? '' : html`<button class="btn ghost" data-action="post-gift" data-id="${p.id}" style="color:var(--coin)">${ic('gift')} Send gift</button>`}
    </div>
    <div class="comments" data-comments hidden>
      ${p.comments.map((c) => html`<div class="comment">${avatar(c.author, 30)}<div class="bubble"><a href="#/u/${c.author.username}"><strong>${c.author.displayName}</strong></a>${c.body} <small class="text-muted">· ${timeAgo(c.createdAt)}</small></div></div>`)}
      <form class="row" data-comment-form="${p.id}"><input class="input" name="body" placeholder="Write a comment…" maxlength="1000" aria-label="Write a comment" required><button class="btn primary" aria-label="Post comment">${ic('send')}</button></form>
    </div>
  </article>`;
}

/** Wire post interactions inside a container. `refresh(id)` re-renders a single post. */
export function postActions(root, { getPost, replacePost, removePost }) {
  const handlers = {
    'post-like': async ({ id }, el) => {
      const p = getPost(id);
      const res = p.liked ? await api.del(`/social/posts/${id}/like`) : await api.post(`/social/posts/${id}/like`);
      Object.assign(p, res);
      el.classList.toggle('liked', res.liked);
      el.setAttribute('aria-pressed', res.liked);
      el.querySelector('span').textContent = fmt(res.likes);
    },
    'post-comments': ({ id }) => {
      const box = root.querySelector(`[data-post="${id}"] [data-comments]`);
      box.hidden = !box.hidden;
      if (!box.hidden) box.querySelector('input')?.focus();
    },
    'post-gift': ({ id }) => {
      const p = getPost(id);
      openGiftFlow({ recipient: p.author, lockRecipient: true, contextType: 'post', contextId: id, onSent: async () => replacePost((await api.get(`/social/posts/${id}`)).post) });
    },
    'post-delete': async ({ id }) => {
      if (!(await confirmDialog({ title: 'Delete post', text: 'Delete this post permanently?', confirmLabel: 'Delete', danger: true }))) return;
      await api.del(`/social/posts/${id}`);
      removePost(id);
      toastOk('Post deleted');
    },
    'post-report': ({ id }) => {
      const m = modal({ title: 'Report post', body: html`<form class="stack" data-report><label class="field"><span>Why are you reporting this post?</span><textarea class="textarea" name="reason" required minlength="3" maxlength="500"></textarea></label><button class="btn primary">Submit report</button></form>` });
      m.body.querySelector('form').onsubmit = async (e) => {
        e.preventDefault();
        try { await api.post('/social/reports', { entityType: 'post', entityId: id, reason: formData(e.target).reason }); m.close(); toastOk('Report submitted', 'Our moderators will take a look.'); } catch (err) { toastError(err); }
      };
    },
  };
  root.addEventListener('submit', async (e) => {
    const f = e.target.closest('[data-comment-form]');
    if (!f) return;
    e.preventDefault();
    const id = f.dataset.commentForm;
    try {
      await api.post(`/social/posts/${id}/comments`, formData(f));
      const { post } = await api.get(`/social/posts/${id}`);
      replacePost(post, { openComments: true });
    } catch (err) { toastError(err); }
  });
  return handlers;
}
