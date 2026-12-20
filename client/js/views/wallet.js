import { api } from '../api.js';
import { store } from '../store.js';
import { html, ic, coin, fmt, onAction, empty, loader, dateTime, toast, formData, toastError, setBusy } from '../ui.js';
import { viewRoot } from './view-root.js';

const TYPE_LABEL = { starting_balance: 'Starting balance', daily_reward: 'Daily reward', promo_reward: 'Promo reward', gift_purchase: 'Gift purchase', admin_grant: 'Admin grant', admin_deduct: 'Admin deduction', refund: 'Refund', earnings_conversion: 'Earnings converted' };

export async function render(el) {
  const root = viewRoot(el);
  let type = '';
  const draw = async () => {
    const [{ wallet }, { transactions }] = await Promise.all([api.get('/wallet'), api.get(`/wallet/transactions${type ? `?type=${type}` : ''}`)]);
    store.setWallet(wallet);
    root.innerHTML = String(html`
      <div class="page-head"><div class="titles"><h1>Shadow Wallet</h1><p>Your simulated Shadow Coin (SC) balance and history.</p></div></div>
      <div class="notice warn" style="margin-bottom:18px">${ic('info')}<div><strong>Prototype economy.</strong> Shadow Coins are simulated test currency. Real-money purchases are disabled in this studio.</div></div>
      <div class="grid grid-3">
        <div class="card glow-card" style="background:radial-gradient(400px 200px at 80% 0%, rgba(46,230,255,.18), transparent 70%), var(--panel)">
          <div class="text-muted display" style="font-size:11px;letter-spacing:.2em">BALANCE</div>
          <div class="row" style="margin:8px 0">${coin(44)}<span class="display" style="font-size:38px;font-weight:900;color:var(--coin)" data-testid="wallet-balance">${fmt(wallet.balance)}</span></div>
          <div class="text-2" style="font-size:13px">Earned ${fmt(wallet.lifetimeEarned)} · Spent ${fmt(wallet.lifetimeSpent)}</div>
        </div>
        <div class="card">
          <div class="card-head">${ic('calendar')}<h3>Daily reward</h3><span class="spacer"></span><span class="badge" style="color:var(--green)">🔥 ${wallet.dailyStreak}-day streak</span></div>
          <p class="text-2" style="font-size:13.5px">Claim once per day (UTC). Streak bonus: +25 SC per consecutive day, up to day 7.</p>
          <button class="btn ${wallet.dailyClaimedToday ? '' : 'green'} block" data-action="daily" ${wallet.dailyClaimedToday ? 'disabled' : ''}>${wallet.dailyClaimedToday ? 'Claimed today ✓' : html`Claim +${wallet.nextDailyReward} SC`}</button>
        </div>
        <div class="card">
          <div class="card-head">${ic('tag')}<h3>Promo code</h3></div>
          <form class="stack" style="--gap:10px" data-promo><input class="input" name="code" placeholder="e.g. WELCOME500" autocomplete="off" required aria-label="Promo code"><button class="btn primary block">Redeem</button></form>
          <p class="text-muted" style="font-size:12px;margin-top:8px">Demo codes: WELCOME500 · NEXUSLAUNCH · STORM250</p>
        </div>
      </div>
      <div class="section-title"><h2>Transaction history</h2><span class="line"></span>
        <select class="select" data-type style="width:auto;height:34px" aria-label="Filter by type"><option value="">All types</option>${Object.entries(TYPE_LABEL).map(([k, v]) => html`<option value="${k}" ${type === k ? 'selected' : ''}>${v}</option>`)}</select></div>
      ${transactions.length ? html`<div class="table-wrap"><table class="table" data-testid="tx-table"><thead><tr><th>Date</th><th>Type</th><th>Description</th><th style="text-align:right">Amount</th><th style="text-align:right">Balance</th></tr></thead><tbody>
        ${transactions.map((t) => html`<tr><td class="text-muted" style="white-space:nowrap">${dateTime(t.createdAt)}</td><td>${TYPE_LABEL[t.type] ?? t.type}</td><td class="text-2">${t.description}</td>
          <td style="text-align:right" class="${t.amount > 0 ? 'amount-pos' : 'amount-neg'}">${t.amount > 0 ? '+' : '−'}${fmt(Math.abs(t.amount))}</td><td style="text-align:right;font-variant-numeric:tabular-nums">${fmt(t.balanceAfter)}</td></tr>`)}
      </tbody></table></div>` : empty('coins', 'No transactions.')}`);
    root.querySelector('[data-type]').onchange = (e) => { type = e.target.value; draw(); };
    root.querySelector('[data-promo]').onsubmit = async (e) => {
      e.preventDefault();
      const btn = e.target.querySelector('button');
      setBusy(btn, true);
      try {
        const res = await api.post('/wallet/promo', formData(e.target));
        toast({ title: `+${res.transaction.amount} Shadow Coins`, body: res.transaction.description, kind: 'success', iconName: 'coins' });
        draw();
      } catch (err) { setBusy(btn, false); toastError(err); }
    };
  };
  onAction(root, {
    daily: async (_d, btn) => {
      setBusy(btn, true);
      try { const res = await api.post('/wallet/daily'); toast({ title: `+${res.transaction.amount} Shadow Coins`, body: 'Daily reward claimed!', kind: 'success', iconName: 'coins' }); } catch (err) { toastError(err); }
      draw();
    },
  });
  root.innerHTML = String(loader());
  await draw();
}
