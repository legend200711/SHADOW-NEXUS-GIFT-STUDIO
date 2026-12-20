import { api, qs } from '../api.js';
import { html, ic, coin, fmt, onAction, empty, loader, giftCard, timeAgo, userLine, dateTime, toastError } from '../ui.js';
import { store } from '../store.js';
import { viewRoot } from './view-root.js';
import { playDelivery } from '../gift-player.js';

export async function render(el, _p, query) {
  const root = viewRoot(el);
  let tab = query.tab ?? 'collection';
  const f = { filter: 'all', category: '', rarity: '' };
  const { categories } = await api.get('/gifts/categories');

  root.innerHTML = String(html`<div class="page-head"><div class="titles"><h1>Gift Inventory</h1><p>Every gift you've received, your collection progress and achievements.</p></div></div>
    <div data-stats>${loader()}</div>
    <div class="tabs" style="margin:20px 0 16px">${[['collection', 'Collection'], ['history', 'Gift History'], ['achievements', 'Achievements'], ['progress', 'Collection Stats']].map(([k, l]) => html`<button class="tab ${tab === k ? 'active' : ''}" data-action="tab" data-tab="${k}">${l}</button>`)}</div>
    <div data-body>${loader()}</div>`);

  let items = [], history = [];
  const loadStats = async () => {
    const { stats } = await api.get('/inventory/me/stats');
    root.querySelector('[data-stats]').innerHTML = String(html`<div class="grid grid-4">
      <div class="stat"><div class="k">Gifts received</div><div class="v">${stats.total}</div><div class="sub">${stats.unique} unique</div></div>
      <div class="stat" style="--c:#ffb02e"><div class="k">Collection value</div><div class="v">${fmt(stats.value)}</div><div class="sub">Shadow Coins</div></div>
      <div class="stat" style="--c:#ff4d8d"><div class="k">Favorites</div><div class="v">${stats.favorites}</div><div class="sub">${stats.displayed}/6 on profile</div></div>
      <div class="stat" style="--c:#39ff88"><div class="k">Achievements</div><div class="v">${stats.achievementsUnlocked}/${stats.achievementsTotal}</div><div class="sub">${stats.sent} gifts sent</div></div></div>`);
    return stats;
  };

  const body = () => root.querySelector('[data-body]');
  const drawCollection = () => {
    body().innerHTML = String(html`<div class="row wrap" style="margin-bottom:14px">
        <div class="chips">${[['all', 'All'], ['favorites', '★ Favorites'], ['displayed', 'On profile']].map(([k, l]) => html`<button class="chip ${f.filter === k ? 'active' : ''}" data-action="filter" data-f="${k}">${l}</button>`)}</div><span class="spacer"></span>
        <select class="select" data-cat style="width:auto" aria-label="Collection"><option value="">All collections</option>${categories.map((c) => html`<option value="${c.id}" ${f.category === c.id ? 'selected' : ''}>${c.name}</option>`)}</select>
        <select class="select" data-rar style="width:auto" aria-label="Rarity"><option value="">All rarities</option>${['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic'].map((r) => html`<option value="${r}" ${f.rarity === r ? 'selected' : ''}>${r}</option>`)}</select></div>
      ${items.length ? html`<div class="gift-grid">${items.map((i) => giftCard(i.gift, {
        action: 'replay', dataId: i.id,
        corner: html`<span role="button" tabindex="0" class="icon-btn" style="width:44px;height:44px;${i.favorite ? 'color:#ff4d8d;border-color:#ff4d8d' : ''}" data-action="fav" data-id="${i.id}" title="${i.favorite ? 'Unfavorite' : 'Favorite'}" aria-label="Toggle favorite">${ic('star')}</span><span role="button" tabindex="0" class="icon-btn" style="width:44px;height:44px;${i.displayed ? 'color:#2ee6ff;border-color:#2ee6ff' : ''}" data-action="display" data-id="${i.id}" title="${i.displayed ? 'Remove from profile' : 'Display on profile'}" aria-label="Toggle display on profile">${ic('eye')}</span>`,
        extra: html`<span class="text-muted" style="font-size:12px;margin-top:6px">from ${i.sender.displayName} · ${timeAgo(i.receivedAt)}${i.fromMystery ? ' · mystery' : ''}</span>`,
      }))}</div>` : empty('box', 'No gifts here yet.')}`);
    body().querySelector('[data-cat]').onchange = (e) => { f.category = e.target.value; loadItems(); };
    body().querySelector('[data-rar]').onchange = (e) => { f.rarity = e.target.value; loadItems(); };
  };
  const loadItems = async () => { items = (await api.get(`/inventory/me?${qs(f)}`)).items; drawCollection(); };

  const loadTab = async () => {
    body().innerHTML = String(loader());
    if (tab === 'collection') return loadItems();
    if (tab === 'history') {
      history = (await api.get('/gifts/history')).transactions;
      body().innerHTML = history.length ? String(html`<div class="table-wrap"><table class="table"><thead><tr><th>Gift</th><th>Direction</th><th>With</th><th>Where</th><th>Message</th><th>Coins</th><th>When</th><th></th></tr></thead><tbody>
        ${history.map((t) => { const g = t.revealedGift ?? t.gift; return html`<tr><td><span class="gift-mini"><img src="${g.artworkUrl}" alt="">${g.name}</span>${t.revealedGift ? html` <small class="text-muted">(from ${t.gift.name})</small>` : ''}</td>
          <td><span class="badge ${t.direction === 'sent' ? 'status-draft' : 'status-active'}">${t.direction}</span></td>
          <td>${userLine(t.direction === 'sent' ? t.recipient : t.sender, { size: 28 })}</td><td>${t.contextType}</td><td class="text-2" style="max-width:220px">${t.message}</td>
          <td class="${t.direction === 'sent' ? 'amount-neg' : 'text-muted'}">${t.direction === 'sent' ? `−${fmt(t.pricePaid)}` : fmt(t.pricePaid)}</td><td class="text-muted" style="white-space:nowrap">${dateTime(t.createdAt)}</td>
          <td><button class="btn sm ghost" data-action="replay-tx" data-id="${t.id}" aria-label="Replay animation">${ic('play')}</button></td></tr>`; })}</tbody></table></div>`) : String(empty('gift', 'No gift transactions yet.'));
      return;
    }
    if (tab === 'achievements') {
      const { achievements } = await api.get('/inventory/me/achievements');
      body().innerHTML = String(html`<div class="grid grid-auto" style="--min:300px">${achievements.map((a) => html`<div class="achv ${a.unlocked ? 'unlocked' : ''}">
        <img src="/art/preview.svg?spec=${encodeURIComponent(JSON.stringify({ icon: a.icon, primary: '#39ff88', secondary: '#2ee6ff', glow: '#39ff88', frame: 'hex' }))}&rarity=${a.unlocked ? 'legendary' : 'common'}" alt="">
        <div class="info"><strong>${a.name}</strong><small>${a.description}</small><div class="progress" style="margin-top:6px"><i style="width:${(a.progress / a.target) * 100}%"></i></div></div>
        <span style="font-size:12px" class="${a.unlocked ? 'text-green' : 'text-muted'}">${a.unlocked ? `✓ ${new Date(a.unlockedAt).toLocaleDateString()}` : `${fmt(a.progress)}/${fmt(a.target)}`}</span></div>`)}</div>`);
      return;
    }
    if (tab === 'progress') {
      const stats = await loadStats();
      const maxR = Math.max(1, ...Object.values(stats.byRarity));
      const RC = { common: '#9fb3c8', uncommon: '#39ff88', rare: '#2ea8ff', epic: '#b45cff', legendary: '#ffb02e', mythic: '#ff3df2' };
      body().innerHTML = String(html`<div class="grid grid-2">
        <div class="card"><div class="card-head">${ic('box')}<h3>Collection completion</h3></div><div class="bars">${stats.collections.map((c) => html`<div class="bar-row" style="--c:${c.accent}"><span>${c.name}</span><span class="track"><i style="width:${c.percent}%"></i></span><span class="val">${c.owned}/${c.total}</span></div>`)}</div></div>
        <div class="stack"><div class="card"><div class="card-head">${ic('star')}<h3>By rarity</h3></div><div class="bars">${Object.entries(stats.byRarity).map(([r, n]) => html`<div class="bar-row" style="--c:${RC[r]}"><span style="text-transform:capitalize">${r}</span><span class="track"><i style="width:${(n / maxR) * 100}%"></i></span><span class="val">${n}</span></div>`)}</div></div>
        <div class="card"><div class="card-head">${ic('users')}<h3>Top gifters</h3></div><div class="stack" style="--gap:10px">${stats.topSenders.length ? stats.topSenders.map((s) => html`<div class="row">${userLine(s.user, { size: 32 })}<span class="spacer"></span><strong>${s.count}</strong></div>`) : html`<p class="text-muted">No gifts received yet.</p>`}</div></div></div></div>`);
    }
  };

  onAction(root, {
    tab: ({ tab: t }, btn) => { tab = t; root.querySelectorAll('[data-action="tab"]').forEach((b) => b.classList.toggle('active', b === btn)); loadTab(); },
    filter: ({ f: v }) => { f.filter = v; loadItems(); },
    fav: async ({ id }, _el, e) => { e.stopPropagation(); const i = items.find((x) => x.id === id); await api.put(`/inventory/me/items/${id}/favorite`, { value: !i.favorite }); await loadItems(); loadStats(); },
    display: async ({ id }, _el, e) => {
      e.stopPropagation();
      const i = items.find((x) => x.id === id);
      try { await api.put(`/inventory/me/items/${id}/display`, { value: !i.displayed }); await loadItems(); loadStats(); } catch (err) { toastError(err); }
    },
    replay: ({ id }) => { const i = items.find((x) => x.id === id); if (i) playDelivery({ gift: i.gift, sender: i.sender, recipient: store.user, message: i.message }); },
    'replay-tx': async ({ id }) => { const { delivery } = await api.get(`/gifts/transactions/${id}`); playDelivery(delivery); },
  });
  const off = store.on('gift:received', () => { loadStats(); if (tab === 'collection') loadItems(); });
  await loadStats();
  await loadTab();
  return off;
}
