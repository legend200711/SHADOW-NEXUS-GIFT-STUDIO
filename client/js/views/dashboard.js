import { api } from '../api.js';
import { store } from '../store.js';
import { html, ic, coin, fmt, avatar, userLine, giftCard, timeAgo, onAction, toastError, toast, empty } from '../ui.js';
import { viewRoot } from './view-root.js';
import { openGiftFlow } from '../components/gift-send.js';
import { playDelivery } from '../gift-player.js';

export async function render(el) {
  const root = viewRoot(el);
  const u = store.user;
  const [stats, history, online, gifts, notifs, me] = await Promise.all([
    api.get('/inventory/me/stats'), api.get('/gifts/history?direction=received'), api.get('/users/online'),
    api.get('/gifts?sort=popular'), api.get('/notifications'), api.get('/auth/me'),
  ]);
  const earn = (await api.get('/earnings').catch(() => ({ earnings: null }))).earnings;
  store.setUser(me.user);
  const w = me.user.wallet;
  const s = stats.stats;

  const draw = () => {
    root.innerHTML = String(html`
    <section class="hero glow-card">
      <svg class="bolt-deco" viewBox="0 0 100 100" aria-hidden="true"><defs><linearGradient id="hb" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2ee6ff"/><stop offset="1" stop-color="#39ff88"/></linearGradient></defs><path d="M58 6L22 56h24l-8 38 40-54H54z" fill="url(#hb)" opacity=".9"/></svg>
      <div style="max-width:640px;position:relative">
        <div class="text-blue display" style="font-size:12px;letter-spacing:.3em">WELCOME BACK</div>
        <h1>${u.displayName}</h1>
        <p class="text-2">Your Nexus is buzzing. Send a gift, check your collection, or test something new in the Lab.</p>
        <div class="row wrap" style="margin-top:16px">
          <a class="btn primary" href="#/shop">${ic('gift')} Open Gift Shop</a>
          <button class="btn ${w.dailyClaimedToday ? '' : 'green'}" data-action="daily" ${w.dailyClaimedToday ? 'disabled' : ''}>${ic('calendar')} ${w.dailyClaimedToday ? 'Daily reward claimed' : `Claim daily +${w.nextDailyReward}`}</button>
          <a class="btn" href="#/feed">${ic('feed')} Social Feed</a>
        </div>
      </div>
    </section>

    <div class="stat-row" style="margin-top:18px">
      <div class="stat" style="--c:#2ee6ff"><div class="k">Shadow Coins</div><div class="v">${fmt(w.balance)}</div><div class="sub">Streak: ${w.dailyStreak} day${w.dailyStreak === 1 ? '' : 's'}</div></div>
      <a class="stat" href="#/earnings" style="--c:#39ff88"><div class="k">Creator earnings</div><div class="v">${fmt(earn?.available)}</div><div class="sub">${fmt(earn?.lifetime)} SC lifetime · ${earn?.sharePercent ?? 0}% share</div></a>
      <div class="stat" style="--c:#ff3df2"><div class="k">Gifts received</div><div class="v">${fmt(s.total)}</div><div class="sub">${s.unique} unique · ${fmt(s.value)} SC value</div></div>
      <div class="stat" style="--c:#ffb02e"><div class="k">Gifts sent</div><div class="v">${fmt(s.sent)}</div><div class="sub">${fmt(s.spent)} SC spent</div></div>
      <div class="stat" style="--c:#b45cff"><div class="k">Achievements</div><div class="v">${s.achievementsUnlocked}/${s.achievementsTotal}</div><div class="sub">${me.user.stats.followers} followers</div></div>
    </div>

    <div class="layout-main-side" style="margin-top:6px">
      <div>
        <div class="section-title"><h2>Recently received</h2><span class="line"></span><a href="#/inventory" class="btn sm ghost">View inventory</a></div>
        ${history.transactions.length ? html`<div class="gift-grid" style="--min:150px">${history.transactions.slice(0, 8).map((t) => giftCard({ ...(t.revealedGift ?? t.gift), purchasable: true }, { compact: true, action: 'replay', dataId: t.id, extra: html`<span class="text-muted" style="font-size:12px;margin-top:6px;display:block">from ${t.sender.displayName} · ${timeAgo(t.createdAt)}</span>` }))}</div>` : empty('gift', 'No gifts yet — share a post and your friends can gift you!')}

        <div class="section-title"><h2>Trending gifts</h2><span class="line"></span><a href="#/shop" class="btn sm ghost">All gifts</a></div>
        <div class="gift-grid" style="--min:150px">${gifts.gifts.slice(0, 8).map((g) => giftCard(g, { compact: true, action: 'send' }))}</div>
      </div>
      <aside class="stack">
        <div class="card">
          <div class="card-head">${ic('users')}<h3>Online now</h3><span class="spacer"></span><span class="badge status-active">${online.users.length}</span></div>
          <div class="stack" style="--gap:10px">${online.users.filter((x) => x.id !== u.id).slice(0, 8).map((x) => html`<div class="row">${userLine(x, { size: 34 })}<span class="spacer"></span><button class="btn sm ghost" data-action="gift-user" data-id="${x.id}" aria-label="Send gift to ${x.displayName}">${ic('gift')}</button></div>`)}
          ${online.users.filter((x) => x.id !== u.id).length ? '' : html`<p class="text-muted">Nobody else is online. Open another browser window and sign in as a different demo user to test live gifting!</p>`}</div>
        </div>
        <div class="card">
          <div class="card-head">${ic('bell')}<h3>Latest activity</h3><span class="spacer"></span><a href="#/notifications" class="btn sm ghost">All</a></div>
          <div class="stack" style="--gap:12px">${notifs.notifications.slice(0, 6).map((n) => html`<div class="row" style="align-items:flex-start">${n.actor ? avatar(n.actor, 30) : html`<span style="color:var(--blue)">${ic('sparkle')}</span>`}<div style="font-size:13px;flex:1"><span>${notifText(n)}</span><div class="text-muted" style="font-size:11.5px">${timeAgo(n.createdAt)}</div></div></div>`)}
          ${notifs.notifications.length ? '' : html`<p class="text-muted">Nothing yet.</p>`}</div>
        </div>
        <div class="card">
          <div class="card-head">${ic('trophy')}<h3>Collection progress</h3></div>
          <div class="stack" style="--gap:10px">${s.collections.slice(0, 5).map((c) => html`<div><div class="row between" style="font-size:12.5px"><span>${c.name}</span><span class="text-muted">${c.owned}/${c.total}</span></div><div class="progress" style="--c:${c.accent}"><i style="width:${c.percent}%"></i></div></div>`)}</div>
        </div>
      </aside>
    </div>`);
  };
  draw();

  onAction(root, {
    daily: async (_d, btn) => {
      btn.disabled = true;
      const res = await api.post('/wallet/daily');
      store.setWallet(res.wallet);
      toast({ title: `+${res.transaction.amount} Shadow Coins`, body: 'Daily reward claimed. See you tomorrow!', kind: 'success', iconName: 'coins' });
      w.dailyClaimedToday = true; w.balance = res.wallet.balance; draw();
    },
    send: ({ id }) => openGiftFlow({ giftId: id, contextType: 'shop' }),
    'gift-user': ({ id }) => openGiftFlow({ recipient: online.users.find((x) => x.id === id), lockRecipient: true, contextType: 'profile', contextId: id }),
    replay: async ({ id }) => { const { delivery } = await api.get(`/gifts/transactions/${id}`); playDelivery(delivery); },
  });
}

export function notifText(n) {
  const a = n.actor?.displayName ?? 'Someone';
  switch (n.type) {
    case 'gift': return `${a} sent you ${n.data.giftName}${n.data.mystery ? ' (mystery reveal)' : ''}${n.data.earned ? ` · +${n.data.earned} SC earnings` : ''}${n.isTest ? ' [TEST]' : ''}`;
    case 'like': return `${a} liked your post`;
    case 'comment': return `${a} commented: “${n.data.excerpt ?? ''}”`;
    case 'follow': return `${a} started following you`;
    case 'message': return `${a} sent you a message`;
    case 'achievement': return `Achievement unlocked: ${n.data.name}`;
    case 'coins': return `${a} granted you ${n.data.amount} Shadow Coins`;
    default: return n.data.text ?? 'Notification';
  }
}
