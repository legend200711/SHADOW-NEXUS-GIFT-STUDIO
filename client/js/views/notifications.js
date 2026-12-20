import { api } from '../api.js';
import { store } from '../store.js';
import { html, ic, onAction, empty, loader, timeAgo, avatar } from '../ui.js';
import { viewRoot } from './view-root.js';
import { notifText } from './dashboard.js';
import { playDelivery } from '../gift-player.js';

const ICON = { gift: 'gift', like: 'heart', comment: 'comment', follow: 'users', message: 'message', achievement: 'trophy', coins: 'coins', system: 'info' };
const FILTERS = { all: () => true, gifts: (n) => n.type === 'gift', social: (n) => ['like', 'comment', 'follow', 'message'].includes(n.type), system: (n) => ['achievement', 'coins', 'system'].includes(n.type) };

export async function render(el) {
  const root = viewRoot(el);
  let list = [], filter = 'all';
  root.innerHTML = String(html`<div class="page-head"><div class="titles"><h1>Notifications</h1><p>Gift deliveries, social activity and achievements.</p></div>
      <button class="btn" data-action="read-all">${ic('check')} Mark all read</button></div>
    <div class="tabs" style="margin-bottom:14px">${Object.keys(FILTERS).map((f) => html`<button class="tab ${f === filter ? 'active' : ''}" data-action="filter" data-f="${f}">${f[0].toUpperCase() + f.slice(1)}</button>`)}</div>
    <div class="card" style="padding:0;overflow:hidden" data-list>${loader()}</div>`);

  const draw = () => {
    const items = list.filter(FILTERS[filter]);
    root.querySelector('[data-list]').innerHTML = items.length ? items.map((n) => html`<div class="notif ${n.read ? '' : 'unread'}" data-action="open" data-id="${n.id}" role="button" tabindex="0">
      <div class="n-icon">${n.type === 'gift' && n.data.artworkUrl ? html`<img src="${n.data.artworkUrl}" alt="">` : n.actor && n.type !== 'achievement' ? avatar(n.actor, 44) : ic(ICON[n.type] ?? 'bell')}</div>
      <div class="n-text">${notifText(n)} ${n.isTest ? html`<span class="badge test">test</span>` : ''}${n.data.message ? html`<div class="text-muted" style="font-style:italic">“${n.data.message}”</div>` : ''}</div>
      <time>${timeAgo(n.createdAt)}</time></div>`).join('') : String(empty('bell', 'You are all caught up.'));
  };
  const load = async () => {
    const res = await api.get('/notifications');
    list = res.notifications;
    draw();
  };

  onAction(root, {
    filter: ({ f }, btn) => { filter = f; root.querySelectorAll('[data-action="filter"]').forEach((b) => b.classList.toggle('active', b === btn)); draw(); },
    'read-all': async () => { await api.post('/notifications/read'); list.forEach((n) => (n.read = true)); store.patchUser({ unreadNotifications: 0 }); draw(); },
    open: async ({ id }) => {
      const n = list.find((x) => x.id === id);
      if (!n.read) { const r = await api.post('/notifications/read', { ids: [id] }); n.read = true; store.patchUser({ unreadNotifications: r.unread }); draw(); }
      if (n.type === 'gift' && n.entityId) {
        try { const { delivery } = await api.get(`/gifts/transactions/${n.entityId}`); playDelivery({ ...delivery, test: n.isTest }); } catch { location.hash = '#/inventory'; }
      } else if (n.entityType === 'post') location.hash = n.actor ? `#/u/${store.user.username}` : '#/feed';
      else if (n.type === 'follow' && n.actor) location.hash = `#/u/${n.actor.username}`;
      else if (n.type === 'message' && n.actor) location.hash = `#/messages/${n.actor.id}`;
      else if (n.type === 'achievement') location.hash = '#/inventory?tab=achievements';
      else if (n.type === 'coins') location.hash = '#/wallet';
    },
  });
  const off = store.on('notification', (n) => { list.unshift(n); draw(); });
  await load();
  return off;
}
