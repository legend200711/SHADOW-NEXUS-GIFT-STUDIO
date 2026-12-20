import { api } from '../api.js';
import { store } from '../store.js';
import { html, ic, avatar, onAction, empty, loader, timeAgo, modal, userLine, toastError, RARITY_COLORS } from '../ui.js';
import { viewRoot } from './view-root.js';
import { openGiftFlow } from '../components/gift-send.js';
import { playDelivery } from '../gift-player.js';

export async function render(el, { userId } = {}) {
  const root = viewRoot(el);
  let convos = [];
  let thread = null;

  root.innerHTML = String(html`<div class="card messenger ${userId ? 'has-thread' : ''}">
    <div class="convo-list"><div class="row" style="padding:14px;border-bottom:1px solid var(--border)"><h2 style="margin:0;flex:1">Messages</h2><button class="btn sm" data-action="new">${ic('plus')} New</button></div><div data-convos>${loader()}</div></div>
    <div class="thread" data-thread>${userId ? loader() : empty('message', 'Select a conversation or start a new one.')}</div></div>`);

  const drawConvos = () => {
    root.querySelector('[data-convos]').innerHTML = convos.length ? convos.map((c) => html`<a class="convo ${c.user.id === userId ? 'active' : ''}" href="#/messages/${c.user.id}">
      ${avatar(c.user, 44)}<div style="min-width:0;flex:1"><div class="row between"><strong style="font-size:14px">${c.user.displayName}</strong><small class="text-muted">${timeAgo(c.lastMessage.createdAt)}</small></div>
      <div class="preview">${c.lastMessage.senderId === store.user.id ? 'You: ' : ''}${c.lastMessage.gift ? `🎁 ${(c.lastMessage.gift.revealedGift ?? c.lastMessage.gift.gift).name}` : c.lastMessage.body}</div></div>
      ${c.unread ? html`<span class="unread">${c.unread}</span>` : ''}</a>`).join('') : String(empty('message', 'No conversations yet.'));
  };

  const bubble = (m) => {
    const mine = m.senderId === store.user.id;
    if (m.gift) {
      const g = m.gift.revealedGift ?? m.gift.gift;
      return html`<div class="msg gift-msg ${mine ? 'mine' : ''}" data-action="replay" data-id="${m.id}" title="Replay gift animation" style="--r:${RARITY_COLORS[g.rarity]}">
        <div class="g"><img src="${g.artworkUrl}" alt=""><div><div class="badge r-${g.rarity}">${g.rarity}</div><div style="font-weight:700;margin-top:4px">🎁 ${g.name}</div><div class="text-muted" style="font-size:12px">${mine ? 'You sent a gift' : `${m.gift.sender.displayName} sent you a gift`} · tap to replay</div></div></div>
        ${m.body ? html`<div style="margin-top:8px;font-style:italic">“${m.body}”</div>` : ''}<time>${timeAgo(m.createdAt)}</time></div>`;
    }
    return html`<div class="msg ${mine ? 'mine' : ''}">${m.body}<time>${timeAgo(m.createdAt)}</time></div>`;
  };

  const drawThread = () => {
    const t = root.querySelector('[data-thread]');
    t.innerHTML = String(html`<div class="thread-head"><a class="icon-btn back-btn" href="#/messages" aria-label="Back">${ic('arrowLeft')}</a>${userLine(thread.user, { sub: thread.user.online ? html`<span class="text-green">● online</span>` : `@${thread.user.username}` })}<span class="spacer"></span>
        <button class="btn sm gift" data-action="gift">${ic('gift')} <span>Send gift</span></button></div>
      <div class="thread-body" data-body>${thread.messages.length ? thread.messages.map(bubble) : empty('message', `Say hi to ${thread.user.displayName}!`)}</div>
      <form class="thread-compose" data-compose><textarea class="textarea" name="body" rows="1" maxlength="2000" placeholder="Message ${thread.user.displayName}…" aria-label="Message" required></textarea><button class="btn primary" aria-label="Send">${ic('send')}</button></form>`);
    const b = t.querySelector('[data-body]'); b.scrollTop = b.scrollHeight;
    const ta = t.querySelector('textarea');
    ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); t.querySelector('[data-compose]').requestSubmit(); } });
  };

  const loadConvos = async () => { convos = (await api.get('/messages')).conversations; drawConvos(); };
  const loadThread = async () => {
    thread = await api.get(`/messages/${userId}`);
    drawThread();
    store.patchUser({ unreadMessages: Math.max(0, (store.user.unreadMessages ?? 0) - (convos.find((c) => c.user.id === userId)?.unread ?? 0)) });
  };

  root.addEventListener('submit', async (e) => {
    if (!e.target.matches('[data-compose]')) return;
    e.preventDefault();
    const ta = e.target.elements.body;
    const body = ta.value.trim();
    if (!body) return;
    ta.value = '';
    try { await api.post(`/messages/${userId}`, { body }); } catch (err) { ta.value = body; toastError(err); }
  });

  onAction(root, {
    gift: () => openGiftFlow({ recipient: thread.user, lockRecipient: true, contextType: 'message', contextId: thread.user.id }),
    replay: ({ id }) => { const m = thread.messages.find((x) => x.id === id); if (m?.gift) playDelivery({ ...m.gift, gift: m.gift.revealedGift ?? m.gift.gift, mysteryBox: m.gift.revealedGift ? m.gift.gift : null }); },
    new: async () => {
      const { users } = await api.get('/users');
      const md = modal({ title: 'New message', body: html`<div class="stack" style="--gap:6px">${users.filter((u) => !u.isSelf).map((u) => html`<a class="recipient" href="#/messages/${u.id}">${avatar(u, 36)}<span><strong>${u.displayName}</strong> <span class="text-muted">@${u.username}</span></span></a>`)}</div>` });
      md.body.addEventListener('click', (e) => { if (e.target.closest('a')) md.close(); });
    },
  });

  // Live updates
  const off = store.on('message', (m) => {
    if (thread && (m.senderId === userId || m.recipientId === userId)) {
      if (!thread.messages.some((x) => x.id === m.id)) {
        thread.messages.push(m);
        const b = root.querySelector('[data-body]');
        if (b) { if (thread.messages.length === 1) b.innerHTML = ''; b.insertAdjacentHTML('beforeend', String(bubble(m))); b.scrollTop = b.scrollHeight; }
        if (m.senderId === userId) api.get(`/messages/${userId}`).catch(() => {}); // marks as read
      }
    }
    loadConvos().catch(() => {});
  });

  await loadConvos();
  if (userId) await loadThread();
  return off;
}
