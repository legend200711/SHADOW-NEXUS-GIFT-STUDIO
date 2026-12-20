import { api } from '../api.js';
import { store } from '../store.js';
import { html, ic, avatar, userLine, onAction, empty, loader, roleBadge, fmt, timeAgo, giftCard, modal, formData, toastOk, toastError, setBusy } from '../ui.js';
import { viewRoot } from './view-root.js';
import { postCard, postActions } from '../components/post-card.js';
import { openGiftFlow } from '../components/gift-send.js';
import { playDelivery } from '../gift-player.js';
import { refreshMe } from '../main.js';

export async function render(el, { username }) {
  const root = viewRoot(el);
  let tab = 'posts';
  let { user } = await api.get(`/users/${encodeURIComponent(username)}`);
  let posts = [];

  const header = () => html`
    <section class="card profile-header">
      <div class="profile-cover" style="background-image:url('${user.coverUrl}')"></div>
      <div class="profile-info">
        ${avatar(user, 128)}
        <div class="who">
          <div class="row wrap"><h1>${user.displayName}</h1>${roleBadge(user.role)}${user.online ? html`<span class="badge status-active">● online</span>` : html`<span class="text-muted" style="font-size:12.5px">${user.lastSeenAt ? `last seen ${timeAgo(user.lastSeenAt)}` : 'offline'}</span>`}</div>
          <div class="text-muted">@${user.username}${user.followsYou ? html` · <span class="badge">Follows you</span>` : ''}</div>
          ${user.bio ? html`<p style="margin:10px 0 4px;max-width:640px">${user.bio}</p>` : ''}
          <div class="row wrap text-muted" style="font-size:13px;--gap:16px">${user.location ? html`<span>📍 ${user.location}</span>` : ''}${user.website ? html`<span>🔗 ${user.website}</span>` : ''}<span>Joined ${new Date(user.joinedAt).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</span></div>
        </div>
        <div class="row wrap">
          ${user.isSelf ? html`<button class="btn" data-action="edit">${ic('edit')} Edit profile</button>` : html`
            <button class="btn ${user.isFollowing ? '' : 'primary'}" data-action="follow">${user.isFollowing ? 'Following' : 'Follow'}</button>
            <a class="btn" href="#/messages/${user.id}">${ic('message')} Message</a>
            <button class="btn gift" data-action="gift">${ic('gift')} Send gift</button>`}
        </div>
      </div>
      <div class="profile-stats">
        <div><strong>${fmt(user.stats.posts)}</strong><span>Posts</span></div>
        <button data-action="follows" data-which="followers"><strong>${fmt(user.stats.followers)}</strong><span>Followers</span></button>
        <button data-action="follows" data-which="following"><strong>${fmt(user.stats.following)}</strong><span>Following</span></button>
        <div><strong>${fmt(user.stats.giftsReceived)}</strong><span>Gifts received</span></div>
        <div><strong>${fmt(user.stats.giftsSent)}</strong><span>Gifts sent</span></div>
      </div>
    </section>`;

  const draw = () => {
    root.innerHTML = String(html`${header()}
      <div class="tabs" style="margin:18px 0" role="tablist">${[['posts', 'Posts'], ['showcase', 'Gift Showcase'], ['collection', 'Collection'], ['achievements', 'Achievements']].map(([k, l]) => html`<button class="tab ${tab === k ? 'active' : ''}" data-action="tab" data-tab="${k}">${l}</button>`)}</div>
      <div data-tab-body>${loader()}</div>`);
    loadTab();
  };

  const body = () => root.querySelector('[data-tab-body]');
  async function loadTab() {
    const b = body();
    try {
      if (tab === 'posts') {
        posts = (await api.get(`/users/${user.id}/posts`)).posts;
        b.innerHTML = posts.length ? `<div class="stack" style="max-width:760px">${posts.map((p) => postCard(p)).join('')}</div>` : String(empty('feed', 'No posts yet.'));
      } else if (tab === 'showcase') {
        const { items } = await api.get(`/inventory/${user.id}/showcase`);
        b.innerHTML = items.length ? String(html`<p class="text-2">${user.isSelf ? 'Gifts you display on your profile. Manage them in your inventory.' : `Gifts ${user.displayName} chose to display.`}</p>
          <div class="gift-grid">${items.map((i) => giftCard(i.gift, { action: 'replay-item', dataId: i.id, extra: html`<small class="text-muted" style="margin-top:6px">from ${i.sender.displayName}</small>` }))}</div>`)
          : String(empty('star', user.isSelf ? 'Choose up to 6 gifts to showcase from your inventory.' : 'Nothing on display yet.', user.isSelf ? html`<a class="btn sm" href="#/inventory">Open inventory</a>` : ''));
        b._items = items;
      } else if (tab === 'collection') {
        const [{ items }, { stats }] = await Promise.all([api.get(`/inventory/${user.id}`), api.get(`/inventory/${user.id}/stats`)]);
        b._items = items;
        b.innerHTML = String(html`<div class="grid grid-4" style="margin-bottom:18px">
            <div class="stat"><div class="k">Total</div><div class="v">${stats.total}</div></div><div class="stat" style="--c:#39ff88"><div class="k">Unique</div><div class="v">${stats.unique}</div></div>
            <div class="stat" style="--c:#ffb02e"><div class="k">Value</div><div class="v">${fmt(stats.value)}</div></div><div class="stat" style="--c:#b45cff"><div class="k">Legendary+</div><div class="v">${stats.byRarity.legendary + stats.byRarity.mythic}</div></div></div>
          ${items.length ? html`<div class="gift-grid">${items.map((i) => giftCard(i.gift, { compact: true, action: 'replay-item', dataId: i.id }))}</div>` : empty('box', 'No gifts collected yet.')}`);
      } else if (tab === 'achievements') {
        const { achievements } = await api.get(`/inventory/${user.id}/achievements`);
        b.innerHTML = String(html`<div class="grid grid-auto" style="--min:280px">${achievements.map((a) => html`<div class="achv ${a.unlocked ? 'unlocked' : ''}"><img src="/art/preview.svg?spec=${encodeURIComponent(JSON.stringify({ icon: a.icon, primary: '#39ff88', secondary: '#2ee6ff', glow: '#39ff88', frame: 'hex' }))}&rarity=${a.unlocked ? 'legendary' : 'common'}" alt=""><div class="info"><strong>${a.name}</strong><small>${a.description}</small><div class="progress" style="margin-top:6px"><i style="width:${(a.progress / a.target) * 100}%"></i></div></div><span class="text-muted" style="font-size:12px">${a.unlocked ? '✓' : `${a.progress}/${a.target}`}</span></div>`)}</div>`);
      }
    } catch (e) {
      b.innerHTML = String(empty('lock', e.message));
    }
  }

  const handlers = postActions(root, {
    getPost: (id) => posts.find((p) => p.id === id),
    replacePost: (post, { openComments } = {}) => { posts = posts.map((p) => (p.id === post.id ? post : p)); const n = root.querySelector(`[data-post="${post.id}"]`); if (n) { n.outerHTML = String(postCard(post)); if (openComments) root.querySelector(`[data-post="${post.id}"] [data-comments]`).hidden = false; } },
    removePost: (id) => { posts = posts.filter((p) => p.id !== id); root.querySelector(`[data-post="${id}"]`)?.remove(); },
  });

  onAction(root, {
    ...handlers,
    tab: ({ tab: t }) => { tab = t; draw(); },
    follow: async () => { ({ user } = user.isFollowing ? await api.del(`/users/${user.id}/follow`) : await api.post(`/users/${user.id}/follow`)); draw(); },
    gift: () => openGiftFlow({ recipient: user, lockRecipient: true, contextType: 'profile', contextId: user.id, onSent: async () => { ({ user } = await api.get(`/users/${user.id}`)); draw(); } }),
    'replay-item': ({ id }) => {
      const item = body()._items?.find((i) => i.id === id);
      if (item) playDelivery({ gift: item.gift, sender: item.sender, recipient: user, message: item.message });
    },
    follows: async ({ which }) => {
      const { users } = await api.get(`/users/${user.id}/${which}`);
      const m = modal({ title: which === 'followers' ? 'Followers' : 'Following', body: users.length ? html`<div class="stack">${users.map((u) => html`<div class="row">${userLine(u)}</div>`)}</div>` : empty('users', 'Nobody here yet.') });
      m.body.addEventListener('click', (e) => { if (e.target.closest('a')) m.close(); });
    },
    edit: () => openEditor(),
  });

  function openEditor() {
    const me = store.user;
    let avatarUrl = me.avatarUrl.startsWith('/uploads') ? me.avatarUrl : null;
    let coverUrl = me.coverUrl?.startsWith('/uploads') ? me.coverUrl : null;
    const m = modal({
      title: 'Edit profile', wide: true,
      body: html`<form class="stack" data-edit>
        <div class="grid grid-2">
          <div class="field"><span>Profile picture</span><div class="row">${avatar(me, 64)}<label class="btn sm" style="cursor:pointer">${ic('upload')} Upload<input type="file" accept="image/*" data-up="avatar" hidden></label><button type="button" class="btn sm ghost" data-reset="avatar">Use generated</button></div></div>
          <div class="field"><span>Cover picture</span><div class="row"><div data-cover-prev style="width:140px;height:54px;border-radius:10px;background:url('${me.coverUrl}') center/cover;border:1px solid var(--border)"></div><label class="btn sm" style="cursor:pointer">${ic('upload')} Upload<input type="file" accept="image/*" data-up="cover" hidden></label><button type="button" class="btn sm ghost" data-reset="cover">Reset</button></div></div>
        </div>
        <div class="form-grid">
          <label class="field"><span>Display name</span><input class="input" name="displayName" value="${me.displayName}" maxlength="40" required></label>
          <label class="field"><span>Location</span><input class="input" name="location" value="${me.location}" maxlength="60"></label>
          <label class="field full"><span>Bio</span><textarea class="textarea" name="bio" maxlength="280">${me.bio}</textarea></label>
          <label class="field full"><span>Website</span><input class="input" name="website" value="${me.website}" maxlength="120"></label>
        </div></form>`,
      foot: html`<button class="btn" data-cancel>Cancel</button><button class="btn primary" data-save>Save profile</button>`,
    });
    m.el.addEventListener('change', async (e) => {
      const kind = e.target.dataset.up;
      if (!kind || !e.target.files[0]) return;
      try {
        const { url } = await api.upload(kind, e.target.files[0]);
        if (kind === 'avatar') { avatarUrl = url; m.el.querySelector('.avatar img').src = url; }
        else { coverUrl = url; m.el.querySelector('[data-cover-prev]').style.backgroundImage = `url('${url}')`; }
        toastOk('Image uploaded');
      } catch (err) { toastError(err); }
    });
    m.el.addEventListener('click', async (e) => {
      const r = e.target.closest('[data-reset]');
      if (r) { if (r.dataset.reset === 'avatar') { avatarUrl = null; m.el.querySelector('.avatar img').src = `/art/avatar.svg?seed=${me.username}&name=${encodeURIComponent(me.displayName)}`; } else { coverUrl = null; m.el.querySelector('[data-cover-prev]').style.backgroundImage = `url('/art/cover.svg?seed=${me.username}')`; } }
      if (e.target.closest('[data-cancel]')) m.close();
      const save = e.target.closest('[data-save]');
      if (save) {
        setBusy(save, true);
        try {
          await api.patch('/users/me', { ...formData(m.el.querySelector('form')), avatarUrl, coverUrl });
          await refreshMe();
          ({ user } = await api.get(`/users/${user.id}`));
          m.close(); draw(); toastOk('Profile updated');
        } catch (err) { setBusy(save, false); toastError(err); }
      }
    });
  }

  draw();
}
