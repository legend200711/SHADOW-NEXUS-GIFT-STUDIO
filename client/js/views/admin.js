// Administration dashboard — tabs are filtered by role-based permissions.
import { api, qs } from '../api.js';
import { store } from '../store.js';
import { html, ic, coin, fmt, onAction, empty, loader, userLine, dateTime, timeAgo, roleBadge, rarityBadge, toastOk, toastError, modal, formData, confirmDialog } from '../ui.js';
import { viewRoot } from './view-root.js';
import { idempotencyKey } from '../api.js';
import { invalidateCatalog } from '../components/gift-send.js';

const TABS = [
  ['overview', 'Overview', 'admin.access', 'dashboard'],
  ['users', 'Users', 'users.view', 'users'],
  ['gifts', 'Gifts', 'gifts.manage', 'gift'],
  ['categories', 'Categories', 'categories.manage', 'tag'],
  ['transactions', 'Transactions', 'transactions.view', 'log'],
  ['coins', 'Coins', 'coins.manage', 'coins'],
  ['moderation', 'Moderation', 'moderation.manage', 'flag'],
  ['stats', 'Statistics', 'stats.view', 'chart'],
  ['logs', 'Activity Logs', 'logs.view', 'log'],
  ['devices', 'Devices', 'users.manage', 'phone'],
];
const RC = { common: '#9fb3c8', uncommon: '#39ff88', rare: '#2ea8ff', epic: '#b45cff', legendary: '#ffb02e', mythic: '#ff3df2' };

export async function render(el, { tab: initial } = {}) {
  const root = viewRoot(el);
  const tabs = TABS.filter(([k, , perm]) => store.can(perm) && (k !== 'devices' || store.config?.deviceLock));
  let tab = tabs.some(([k]) => k === initial) ? initial : tabs[0][0];
  const state = {};

  root.innerHTML = String(html`<div class="page-head"><div class="titles"><h1>${ic('shield')} Administration</h1><p>Signed in as <strong>${store.user.displayName}</strong> ${roleBadge(store.user.role)} — you see the tools your role permits.</p></div></div>
    <div class="tabs" style="margin-bottom:18px">${tabs.map(([k, l, , i]) => html`<button class="tab ${tab === k ? 'active' : ''}" data-action="tab" data-tab="${k}">${ic(i)} ${l}</button>`)}</div>
    <div data-body>${loader()}</div>`);
  const body = () => root.querySelector('[data-body]');

  const renderers = {
    async overview() {
      const { overview: o } = await api.get('/admin/overview');
      const tile = (k, v, c, sub = '') => html`<div class="stat" style="--c:${c}"><div class="k">${k}</div><div class="v">${fmt(v)}</div><div class="sub">${sub}</div></div>`;
      return html`<div class="grid grid-4">
        ${tile('Members', o.users, '#2ee6ff', `${o.activeUsers24h} active today · ${o.liveConnections} live`)}${tile('Gifts sent', o.giftsSent, '#39ff88', `${o.giftsSent24h} in the last 24h`)}
        ${tile('Coins in circulation', o.coinsInCirculation, '#ffb02e', `${fmt(o.coinsSpentOnGifts)} spent on gifts`)}${tile('Open reports', o.openReports, '#ff4d6d', 'moderation queue')}
        ${tile('Catalog', o.gifts, '#b45cff', `${o.publishedGifts} published`)}${tile('Posts', o.posts, '#4cc9ff', `${o.comments} comments`)}
        ${tile('Messages', o.messages, '#ff7ad9')}${tile('Lab test deliveries', o.testDeliveries, '#9fb3c8', 'never charged')}
        ${tile('Creator earnings', o.creatorEarnings.earned, '#39ff88', `${o.creatorEarnings.sharePercent}% share · ${fmt(o.creatorEarnings.outstanding)} not yet converted`)}${tile('Earnings converted', o.creatorEarnings.converted, '#2ee6ff', 'moved into wallets')}</div>
        ${o.creatorEarnings.topCreators.length ? html`<div class="card" style="margin-top:18px"><div class="card-head">${ic('chart')}<h3>Top earning creators (simulated)</h3></div>
          <div class="stack" style="--gap:10px">${o.creatorEarnings.topCreators.map((t) => html`<div class="row"><a href="#/u/${t.user.username}">@${t.user.username}</a><span class="text-muted">${t.gifts} gifts</span><span class="spacer"></span><span class="amount-pos">+${fmt(t.amount)} SC</span></div>`)}</div></div>` : ''}
        <div class="notice" style="margin-top:18px">${ic('lock')}<div>This studio runs on an <strong>independent local database</strong> with simulated coins and test accounts. It is not connected to Shadow Nexus Social production services.</div></div>`;
    },

    async users() {
      const { users } = await api.get(`/admin/users?${qs({ q: state.uq })}`);
      state.users = users;
      const manage = store.can('users.manage');
      return html`<div class="row" style="margin-bottom:12px"><input class="input" data-uq placeholder="Search users…" value="${state.uq ?? ''}" style="max-width:320px" aria-label="Search users"><span class="spacer"></span><span class="text-muted">${users.length} accounts</span>${manage ? html`<button class="btn primary sm" data-action="user-new">${ic('plus')} Create account</button>` : ''}</div>
        <div class="table-wrap"><table class="table"><thead><tr><th>Member</th><th>Email</th><th>Role</th><th>Status</th><th>Balance</th><th>Posts</th><th>Sent / Recv</th><th>Last seen</th>${manage ? html`<th></th>` : ''}</tr></thead><tbody>
        ${users.map((u) => html`<tr><td>${userLine(u, { size: 32 })}</td><td class="text-muted">${u.email}</td>
          <td>${manage && u.id !== store.user.id ? html`<select class="select" data-role="${u.id}" style="height:32px;width:130px" aria-label="Role">${['member', 'designer', 'moderator', 'admin'].map((r) => html`<option ${u.role === r ? 'selected' : ''}>${r}</option>`)}</select>` : roleBadge(u.role) || html`<span class="badge role-member">member</span>`}</td>
          <td><span class="badge status-${u.status}">${u.status}</span></td><td>${coin(14)} ${fmt(u.balance)}</td><td>${u.posts}</td><td>${u.giftsSent} / ${u.giftsReceived}</td>
          <td class="text-muted">${u.lastSeenAt ? timeAgo(u.lastSeenAt) : '—'}</td>
          ${manage ? html`<td>${u.id === store.user.id ? html`<span class="text-muted">you</span>` : html`<div class="row" style="--gap:6px;flex-wrap:nowrap"><button class="btn sm" data-action="user-pw" data-id="${u.id}" data-name="${u.username}">Set password</button><button class="btn sm ${u.status === 'active' ? 'danger' : 'green'}" data-action="status" data-id="${u.id}" data-s="${u.status === 'active' ? 'suspended' : 'active'}">${u.status === 'active' ? 'Suspend' : 'Restore'}</button></div>`}</td>` : ''}</tr>`)}
        </tbody></table></div>`;
    },

    async devices() {
      const { devices, limit } = await api.get('/admin/devices');
      return html`<div class="notice" style="margin-bottom:14px">${ic('lock')}<div><strong>Device lock is on.</strong> Only approved devices can open this studio — every other browser sees a "Private studio" page. Approved: ${devices.length} of ${limit}. To approve a new device, remove one here, then open the studio on the new device and sign in with the owner account.</div></div>
        <div class="table-wrap"><table class="table"><thead><tr><th>Device</th><th>Browser</th><th>Approved</th><th>Last active</th><th></th></tr></thead><tbody>
        ${devices.map((d) => html`<tr><td><strong>${d.label}</strong> ${d.current ? html`<span class="badge status-active">this device</span>` : ''}</td><td class="text-muted" style="max-width:360px;font-size:12px">${d.userAgent || '—'}</td>
          <td>${dateTime(d.createdAt)}</td><td class="text-muted">${timeAgo(d.lastSeenAt)}</td>
          <td><button class="btn sm danger" data-action="device-remove" data-id="${d.id}" data-current="${d.current ? '1' : ''}">Remove</button></td></tr>`)}
        </tbody></table></div>`;
    },

    async gifts() {
      const { gifts } = await api.get(`/admin/gifts?${qs({ q: state.gq, status: state.gs })}`);
      state.gifts = gifts;
      return html`<div class="row wrap" style="margin-bottom:12px"><input class="input" data-gq placeholder="Search gifts…" value="${state.gq ?? ''}" style="max-width:280px" aria-label="Search gifts">
          <select class="select" data-gs style="width:auto" aria-label="Status"><option value="">All statuses</option>${['published', 'draft', 'disabled'].map((s) => html`<option ${state.gs === s ? 'selected' : ''}>${s}</option>`)}</select><span class="spacer"></span>
          ${store.can('lab.access') ? html`<a class="btn primary sm" href="#/lab">${ic('flask')} Open Gift Lab</a>` : ''}</div>
        <div class="table-wrap"><table class="table"><thead><tr><th>Gift</th><th>Category</th><th>Rarity</th><th>Price</th><th>Availability</th><th>Status</th><th>Sent</th><th>Coins</th><th></th></tr></thead><tbody>
        ${gifts.map((g) => html`<tr><td><span class="gift-mini"><img src="${g.artworkUrl}" alt="">${g.name}</span></td><td>${g.category.name}</td><td>${rarityBadge(g.rarity)}</td>
          <td><input class="input" type="number" min="0" value="${g.price}" data-price="${g.id}" style="height:32px;width:100px" aria-label="Price of ${g.name}"></td>
          <td>${g.availability}${g.stock !== null ? ` (${g.stock})` : ''}</td><td><span class="badge status-${g.status}">${g.status}</span></td><td>${fmt(g.stats.sent)}</td><td>${fmt(g.stats.revenue)}</td>
          <td class="row" style="--gap:4px">${g.status === 'published' ? html`<button class="btn sm danger" data-action="gstatus" data-id="${g.id}" data-s="disabled">Disable</button>` : html`<button class="btn sm green" data-action="gstatus" data-id="${g.id}" data-s="published">Publish</button>`}${store.can('lab.access') ? html`<a class="btn sm ghost" href="#/lab/${g.id}" aria-label="Edit in lab">${ic('edit')}</a>` : ''}</td></tr>`)}
        </tbody></table></div>`;
    },

    async categories() {
      const { categories } = await api.get('/admin/categories');
      state.categories = categories;
      return html`<div class="row" style="margin-bottom:12px"><span class="text-muted">${categories.length} categories</span><span class="spacer"></span><button class="btn primary sm" data-action="cat-edit">${ic('plus')} New category</button></div>
        <div class="grid grid-auto" style="--min:280px">${categories.map((c) => html`<div class="card tight" style="border-color:${c.accent}55">
          <div class="row"><span style="width:14px;height:14px;border-radius:50%;background:${c.accent};box-shadow:0 0 10px ${c.accent}"></span><strong style="flex:1">${c.name}</strong><span class="badge status-${c.active ? 'active' : 'disabled'}">${c.active ? 'active' : 'hidden'}</span></div>
          <p class="text-2" style="font-size:13px;margin:8px 0">${c.description}</p>
          <div class="row between"><span class="text-muted" style="font-size:12.5px">${c.giftCount} published · order ${c.sortOrder} · <span class="mono">${c.id}</span></span><button class="btn sm" data-action="cat-edit" data-id="${c.id}">${ic('edit')} Edit</button></div></div>`)}</div>`;
    },

    async transactions() {
      state.tk = state.tk ?? 'gifts';
      const { transactions } = await api.get(`/admin/transactions?kind=${state.tk}`);
      return html`<div class="tabs" style="margin-bottom:12px;display:inline-flex"><button class="tab ${state.tk === 'gifts' ? 'active' : ''}" data-action="tk" data-k="gifts">Gift transactions</button><button class="tab ${state.tk === 'coins' ? 'active' : ''}" data-action="tk" data-k="coins">Coin ledger</button></div>
        <div class="table-wrap">${state.tk === 'gifts' ? html`<table class="table"><thead><tr><th>When</th><th>Gift</th><th>Sender</th><th>Recipient</th><th>Context</th><th>Coins</th><th>ID</th></tr></thead><tbody>
          ${transactions.map((t) => html`<tr><td class="text-muted" style="white-space:nowrap">${dateTime(t.createdAt)}</td><td><span class="gift-mini"><img src="${(t.revealedGift ?? t.gift).artworkUrl}" alt="">${(t.revealedGift ?? t.gift).name}</span>${t.isTest ? html` <span class="badge test">test</span>` : ''}</td>
            <td>${userLine(t.sender, { size: 26 })}</td><td>${userLine(t.recipient, { size: 26 })}</td><td>${t.contextType}</td><td class="amount-neg">${fmt(t.pricePaid)}</td><td class="mono text-muted">${t.id}</td></tr>`)}</tbody></table>`
          : html`<table class="table"><thead><tr><th>When</th><th>Member</th><th>Type</th><th>Description</th><th style="text-align:right">Amount</th><th style="text-align:right">Balance</th></tr></thead><tbody>
          ${transactions.map((t) => html`<tr><td class="text-muted" style="white-space:nowrap">${dateTime(t.createdAt)}</td><td>${userLine(t.user, { size: 26 })}</td><td>${t.type}</td><td class="text-2">${t.description}</td><td style="text-align:right" class="${t.amount > 0 ? 'amount-pos' : 'amount-neg'}">${t.amount > 0 ? '+' : '−'}${fmt(Math.abs(t.amount))}</td><td style="text-align:right">${fmt(t.balanceAfter)}</td></tr>`)}</tbody></table>`}</div>`;
    },

    async coins() {
      const [{ users }, { promoCodes }] = await Promise.all([api.get('/admin/users'), api.get('/admin/promo-codes')]);
      return html`<div class="grid grid-2">
        <div class="card"><div class="card-head">${ic('coins')}<h3>Grant or deduct coins</h3></div>
          <form class="stack" data-adjust>
            <label class="field"><span>Member</span><select class="select" name="userId">${users.map((u) => html`<option value="${u.id}">${u.displayName} (@${u.username}) — ${fmt(u.balance)} SC</option>`)}</select></label>
            <label class="field"><span>Amount (negative to deduct)</span><input class="input" type="number" name="amount" value="500" required></label>
            <label class="field"><span>Reason</span><input class="input" name="reason" placeholder="e.g. Testing legendary gifts" minlength="3" required></label>
            <button class="btn primary">Apply adjustment</button>
            <small class="text-muted">Deductions can never take a balance below zero. Each adjustment has a unique transaction key.</small></form></div>
        <div class="card"><div class="card-head">${ic('tag')}<h3>Promo codes</h3></div>
          <form class="row wrap" data-promo style="margin-bottom:14px"><input class="input" name="code" placeholder="CODE" required style="flex:1;min-width:120px"><input class="input" type="number" name="amount" placeholder="Amount" min="1" required style="width:110px"><input class="input" type="number" name="maxRedemptions" placeholder="Max uses" min="1" style="width:110px"><button class="btn primary">${ic('plus')} Create</button></form>
          <div class="table-wrap"><table class="table"><thead><tr><th>Code</th><th>Amount</th><th>Used</th><th>Status</th><th></th></tr></thead><tbody>
          ${promoCodes.map((p) => html`<tr><td class="mono">${p.code}</td><td>${fmt(p.amount)}</td><td>${p.redemptions}${p.max_redemptions ? ` / ${p.max_redemptions}` : ''}</td><td><span class="badge status-${p.active ? 'active' : 'disabled'}">${p.active ? 'active' : 'off'}</span></td><td><button class="btn sm" data-action="promo-toggle" data-code="${p.code}" data-active="${p.active ? 0 : 1}">${p.active ? 'Deactivate' : 'Activate'}</button></td></tr>`)}</tbody></table></div></div></div>`;
    },

    async moderation() {
      state.rs = state.rs ?? 'open';
      const [{ reports }, { posts }] = await Promise.all([api.get(`/admin/reports?status=${state.rs}`), api.get('/admin/posts')]);
      return html`<div class="grid grid-2">
        <div class="card"><div class="card-head">${ic('flag')}<h3>Reports</h3><span class="spacer"></span><select class="select" data-rs style="width:auto;height:32px" aria-label="Report status">${['open', 'resolved', 'dismissed', 'all'].map((s) => html`<option ${state.rs === s ? 'selected' : ''}>${s}</option>`)}</select></div>
          ${reports.length ? html`<div class="stack">${reports.map((r) => html`<div class="card tight"><div class="row"><span class="badge status-${r.status}">${r.status}</span><strong>${r.entityType}</strong><span class="spacer"></span><small class="text-muted">${timeAgo(r.createdAt)}</small></div>
            <p style="margin:8px 0" class="text-2">“${r.reason}” — reported by ${r.reporter.displayName}</p>
            ${r.target ? html`<div class="card tight" style="background:rgba(0,0,0,.25);font-size:13px">${r.target.author ? html`<strong>${r.target.author.displayName}:</strong> ` : ''}${r.target.body ?? r.target.displayName ?? ''}${r.target.hidden ? html` <span class="badge status-disabled">hidden</span>` : ''}</div>` : html`<small class="text-muted">Content no longer exists.</small>`}
            ${r.status === 'open' ? html`<div class="row" style="margin-top:10px"><button class="btn sm danger" data-action="resolve" data-id="${r.id}" data-a="hide">Hide content</button><button class="btn sm" data-action="resolve" data-id="${r.id}" data-a="resolve">Resolve</button><button class="btn sm ghost" data-action="resolve" data-id="${r.id}" data-a="dismiss">Dismiss</button></div>` : ''}</div>`)}</div>` : empty('check', 'No reports in this queue.')}</div>
        <div class="card"><div class="card-head">${ic('feed')}<h3>Recent posts</h3></div><div class="stack" style="--gap:10px;max-height:640px;overflow:auto">
          ${posts.map((p) => html`<div class="row" style="align-items:flex-start;padding-bottom:10px;border-bottom:1px solid var(--border)">${userLine(p.author, { size: 30, sub: timeAgo(p.createdAt) })}<div style="flex:2;font-size:13px" class="${p.hidden ? 'text-muted' : ''}">${p.body.slice(0, 140)}${p.hidden ? html` <span class="badge status-disabled">hidden</span>` : ''}</div>
            <button class="btn sm ${p.hidden ? 'green' : 'danger'}" data-action="hide-post" data-id="${p.id}" data-h="${p.hidden ? 0 : 1}">${p.hidden ? 'Restore' : 'Hide'}</button></div>`)}</div></div></div>`;
    },

    async stats() {
      const { stats: s } = await api.get('/admin/stats/gifts');
      const max = (arr, k) => Math.max(1, ...arr.map((x) => x[k] ?? 0));
      const mc = max(s.byCategory, 'n'), mr = max(s.byRarity, 'n'), md = max(s.daily, 'n'), mx = max(s.byContext, 'n');
      return html`<div class="grid grid-2">
        <div class="card"><div class="card-head">${ic('trophy')}<h3>Top gifts</h3></div><div class="stack" style="--gap:8px">${s.top.map((t, i) => html`<div class="row"><strong class="text-muted" style="width:22px">${i + 1}</strong><span class="gift-mini" style="flex:1"><img src="${t.gift.artworkUrl}" alt="">${t.gift.name}</span><span>${t.sent}×</span><span class="text-muted" style="width:90px;text-align:right">${coin(12)} ${fmt(t.coins)}</span></div>`)}</div></div>
        <div class="card"><div class="card-head">${ic('chart')}<h3>Gifts per day</h3></div><div class="col-chart">${s.daily.map((d) => html`<div class="col" title="${d.day}: ${d.n} gifts"><i style="height:${(d.n / md) * 100}%"></i><span>${d.day.slice(5)}</span></div>`)}</div></div>
        <div class="card"><div class="card-head">${ic('tag')}<h3>By collection</h3></div><div class="bars">${s.byCategory.map((c) => html`<div class="bar-row" style="--c:${c.accent}"><span>${c.name}</span><span class="track"><i style="width:${(c.n / mc) * 100}%"></i></span><span class="val">${c.n}</span></div>`)}</div></div>
        <div class="stack"><div class="card"><div class="card-head">${ic('star')}<h3>By rarity</h3></div><div class="bars">${s.byRarity.map((r) => html`<div class="bar-row" style="--c:${RC[r.rarity]}"><span style="text-transform:capitalize">${r.rarity}</span><span class="track"><i style="width:${(r.n / mr) * 100}%"></i></span><span class="val">${r.n}</span></div>`)}</div></div>
          <div class="card"><div class="card-head">${ic('send')}<h3>By delivery channel</h3></div><div class="bars">${s.byContext.map((r) => html`<div class="bar-row"><span>${r.context_type}</span><span class="track"><i style="width:${(r.n / mx) * 100}%"></i></span><span class="val">${r.n}</span></div>`)}</div></div></div>
        <div class="card"><div class="card-head">${ic('users')}<h3>Top senders</h3></div><div class="stack" style="--gap:8px">${s.topSenders.map((t) => html`<div class="row">${userLine(t.user, { size: 30 })}<span class="spacer"></span><span>${t.sent} gifts · ${coin(12)} ${fmt(t.coins)}</span></div>`)}</div></div>
        <div class="card"><div class="card-head">${ic('gift')}<h3>Top recipients</h3></div><div class="stack" style="--gap:8px">${s.topRecipients.map((t) => html`<div class="row">${userLine(t.user, { size: 30 })}<span class="spacer"></span><span>${t.received} gifts</span></div>`)}</div></div></div>`;
    },

    async logs() {
      const { logs } = await api.get(`/admin/logs?${qs({ action: state.la })}`);
      const prefixes = ['', 'auth', 'gift', 'lab', 'wallet', 'coins', 'user', 'moderation', 'post', 'profile', 'category', 'upload'];
      return html`<div class="chips" style="margin-bottom:12px">${prefixes.map((p) => html`<button class="chip ${(state.la ?? '') === p ? 'active' : ''}" data-action="la" data-p="${p}">${p || 'all'}</button>`)}</div>
        <div class="table-wrap"><table class="table"><thead><tr><th>When</th><th>Actor</th><th>Action</th><th>Entity</th><th>Details</th></tr></thead><tbody>
        ${logs.map((l) => html`<tr><td class="text-muted" style="white-space:nowrap">${dateTime(l.createdAt)}</td><td>${l.actor ? userLine(l.actor, { size: 26 }) : html`<span class="text-muted">system</span>`}</td><td class="mono">${l.action}</td><td class="mono text-muted">${l.entityType ?? ''} ${l.entityId ?? ''}</td><td class="mono text-muted" style="max-width:340px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${JSON.stringify(l.details)}">${JSON.stringify(l.details)}</td></tr>`)}
        </tbody></table></div>`;
    },
  };

  const load = async () => {
    body().innerHTML = String(loader());
    try { body().innerHTML = String(await renderers[tab]()); } catch (e) { body().innerHTML = String(empty('lock', e.message)); }
  };

  root.addEventListener('change', async (e) => {
    const t = e.target;
    try {
      if (t.dataset.role) { await api.put(`/admin/users/${t.dataset.role}/role`, { role: t.value }); toastOk('Role updated'); }
      if (t.dataset.price) { await api.patch(`/lab/gifts/${t.dataset.price}`, { price: Number(t.value) }); invalidateCatalog(); toastOk('Price updated'); }
      if (t.matches('[data-gs]')) { state.gs = t.value; load(); }
      if (t.matches('[data-rs]')) { state.rs = t.value; load(); }
    } catch (err) { toastError(err); load(); }
  });
  let st;
  root.addEventListener('input', (e) => {
    if (e.target.matches('[data-uq]')) { state.uq = e.target.value; clearTimeout(st); st = setTimeout(async () => { await load(); const n = root.querySelector('[data-uq]'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 300); }
    if (e.target.matches('[data-gq]')) { state.gq = e.target.value; clearTimeout(st); st = setTimeout(async () => { await load(); const n = root.querySelector('[data-gq]'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 300); }
  });
  root.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = formData(e.target);
    try {
      if (e.target.matches('[data-adjust]')) { const res = await api.post('/admin/coins/adjust', { ...f, idempotencyKey: idempotencyKey() }); toastOk('Coins adjusted', `New balance: ${fmt(res.wallet.balance)} SC`); if (res.wallet && f.userId === store.user.id) store.setWallet(res.wallet); load(); }
      if (e.target.matches('[data-promo]')) { await api.post('/admin/promo-codes', f); toastOk('Promo code created'); load(); }
    } catch (err) { toastError(err); }
  });

  onAction(root, {
    tab: ({ tab: t }, btn) => { tab = t; history.replaceState(null, '', `#/admin/${t}`); root.querySelectorAll('[data-action="tab"]').forEach((b) => b.classList.toggle('active', b === btn)); load(); },
    status: async ({ id, s }) => {
      if (s === 'suspended' && !(await confirmDialog({ title: 'Suspend user', text: 'The user will be signed out and unable to log in until restored.', confirmLabel: 'Suspend', danger: true }))) return;
      await api.put(`/admin/users/${id}/status`, { status: s }); toastOk(s === 'suspended' ? 'User suspended' : 'User restored'); load();
    },
    'device-remove': async ({ id, current }) => {
      const ok = await confirmDialog(current
        ? { title: 'Remove this device?', text: 'This device will lose access immediately and you will see the "Approve this device" page. You can approve it again with the owner login.', confirmLabel: 'Remove', danger: true }
        : { title: 'Remove device?', text: 'That device will lose access immediately.', confirmLabel: 'Remove', danger: true });
      if (!ok) return;
      await api.del(`/admin/devices/${id}`);
      if (current) { location.reload(); return; }
      toastOk('Device removed'); load();
    },
    'user-new': () => {
      const min = store.config?.publicMode ? 10 : 6;
      const m = modal({
        title: 'Create account',
        body: html`<form class="form-grid" data-user-form>
          <label class="field"><span>Username</span><input class="input" name="username" pattern="[A-Za-z0-9_]{3,24}" title="3–24 letters, numbers or _" required></label>
          <label class="field"><span>Display name</span><input class="input" name="displayName" maxlength="40"></label>
          <label class="field"><span>Role</span><select class="select" name="role">${['member', 'designer', 'moderator', 'admin'].map((r) => html`<option>${r}</option>`)}</select></label>
          <label class="field"><span>Password <small>(min ${min})</small></span><input class="input" type="password" name="password" minlength="${min}" autocomplete="new-password" required></label>
          <p class="text-muted full" style="margin:0;font-size:12.5px">The account starts with the standard simulated coin balance. Share the password with its user privately.</p></form>`,
        foot: html`<button class="btn" data-c>Cancel</button><button class="btn primary" data-s>Create</button>`,
      });
      m.foot.querySelector('[data-c]').onclick = () => m.close();
      m.foot.querySelector('[data-s]').onclick = async () => {
        const form = m.el.querySelector('form');
        if (!form.reportValidity()) return;
        try { const { user } = await api.post('/admin/users', formData(form)); m.close(); toastOk('Account created', `@${user.username} can now sign in`); load(); } catch (err) { toastError(err); }
      };
    },
    'user-pw': ({ id, name }) => {
      const min = store.config?.publicMode ? 10 : 6;
      const m = modal({
        title: `Set password for @${name}`,
        body: html`<form class="stack" data-pw-form><label class="field"><span>New password <small>(min ${min})</small></span><input class="input" type="password" name="password" minlength="${min}" autocomplete="new-password" required></label>
          <p class="text-muted" style="margin:0;font-size:12.5px">They will be signed out on every device.</p></form>`,
        foot: html`<button class="btn" data-c>Cancel</button><button class="btn primary" data-s>Set password</button>`,
      });
      m.foot.querySelector('[data-c]').onclick = () => m.close();
      m.foot.querySelector('[data-s]').onclick = async () => {
        const form = m.el.querySelector('form');
        if (!form.reportValidity()) return;
        try { await api.put(`/admin/users/${id}/password`, formData(form)); m.close(); toastOk('Password updated'); } catch (err) { toastError(err); }
      };
    },
    gstatus: async ({ id, s }) => { await api.patch(`/lab/gifts/${id}`, { status: s }); invalidateCatalog(); toastOk(`Gift ${s}`); load(); },
    tk: ({ k }) => { state.tk = k; load(); },
    la: ({ p }) => { state.la = p; load(); },
    resolve: async ({ id, a }) => { await api.post(`/admin/reports/${id}/resolve`, { action: a }); toastOk('Report updated'); load(); },
    'hide-post': async ({ id, h }) => { await api.put(`/admin/posts/${id}/hidden`, { hidden: h === '1', reason: 'Hidden by moderator' }); toastOk(h === '1' ? 'Post hidden' : 'Post restored'); load(); },
    'promo-toggle': async ({ code, active }) => { await api.put(`/admin/promo-codes/${code}`, { active: active === '1' }); load(); },
    'cat-edit': ({ id }) => {
      const c = state.categories.find((x) => x.id === id) ?? { name: '', description: '', accent: '#2ee6ff', icon: 'giftbox', sortOrder: 100, active: true };
      const m = modal({
        title: id ? 'Edit category' : 'New category',
        body: html`<form class="form-grid" data-cat-form>
          <label class="field full"><span>Name</span><input class="input" name="name" value="${c.name}" required></label>
          <label class="field full"><span>Description</span><textarea class="textarea" name="description">${c.description}</textarea></label>
          <label class="field"><span>Accent color</span><input class="input" type="color" name="accent" value="${c.accent}"></label>
          <label class="field"><span>Sort order</span><input class="input" type="number" name="sortOrder" value="${c.sortOrder}"></label>
          <label class="check full"><span class="switch"><input type="checkbox" name="active" ${c.active ? 'checked' : ''}><span class="track"></span></span> Visible in marketplace</label></form>`,
        foot: html`<button class="btn" data-c>Cancel</button><button class="btn primary" data-s>Save</button>`,
      });
      m.foot.querySelector('[data-c]').onclick = () => m.close();
      m.foot.querySelector('[data-s]').onclick = async () => {
        try { const f = formData(m.el.querySelector('form')); id ? await api.put(`/admin/categories/${id}`, f) : await api.post('/admin/categories', f); m.close(); invalidateCatalog(); toastOk('Category saved'); load(); } catch (err) { toastError(err); }
      };
    },
  });
  await load();
}
