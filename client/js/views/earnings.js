// Creator Earnings — simulated. Recipients earn a share of every gift they receive and can move it into their Shadow Coin wallet.
import { api } from '../api.js';
import { store } from '../store.js';
import { html, ic, coin, fmt, onAction, empty, loader, dateTime, toast, toastError, setBusy, userLine, rarityBadge } from '../ui.js';
import { viewRoot } from './view-root.js';

const newKey = () => `conv-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

function chart(byDay) {
  const max = Math.max(1, ...byDay.map((d) => d.amount));
  return html`<div class="earn-chart" role="img" aria-label="Earnings over the last 14 days">
    ${byDay.map((d) => html`<div class="earn-bar" title="${d.date}: ${fmt(d.amount)} SC"><i style="height:${Math.max(2, Math.round((d.amount / max) * 100))}%"></i><span>${d.date.slice(8)}</span></div>`)}
  </div>`;
}

export async function render(el) {
  const root = viewRoot(el);
  let pendingKey = newKey(); // reused if a conversion request is retried, so it can never apply twice
  const draw = async () => {
    const { earnings: e } = await api.get('/earnings');
    root.innerHTML = String(html`
      <div class="page-head"><div class="titles"><h1>Creator Earnings</h1><p>You earn ${e.sharePercent}% of the price of every gift you receive.</p></div></div>
      <div class="notice warn" style="margin-bottom:18px">${ic('info')}<div><strong>Simulated earnings.</strong> Earnings are counted in Shadow Coins for testing. There are no payouts and no real money.</div></div>
      <div class="earn-top">
        <div class="card glow-card earn-hero">
          <div class="text-muted display kicker">AVAILABLE TO CONVERT</div>
          <div class="row" style="margin:10px 0">${coin(48)}<span class="display big-num" data-testid="earnings-available">${fmt(e.available)}</span></div>
          <div class="text-2">Lifetime ${fmt(e.lifetime)} SC from ${fmt(e.giftsCounted)} gift${e.giftsCounted === 1 ? '' : 's'} · Converted ${fmt(e.converted)} SC</div>
          <form class="convert-row" data-convert>
            <input class="input" name="amount" type="number" inputmode="numeric" min="1" max="${e.available}" placeholder="Amount" aria-label="Amount to convert" ${e.available ? '' : 'disabled'}>
            <button class="btn" type="submit" ${e.available ? '' : 'disabled'}>Convert</button>
            <button class="btn primary" type="button" data-action="convert-all" ${e.available ? '' : 'disabled'}>Convert all</button>
          </form>
          <p class="text-muted" style="font-size:13px;margin-top:8px">1 SC of earnings becomes 1 spendable Shadow Coin.</p>
        </div>
        <div class="card">
          <div class="card-head">${ic('chart')}<h3>Last 14 days</h3><span class="spacer"></span><span class="text-muted">${fmt(e.byDay.reduce((s, d) => s + d.amount, 0))} SC</span></div>
          ${chart(e.byDay)}
        </div>
      </div>
      <div class="grid grid-2" style="margin-top:20px">
        <div class="card"><div class="card-head">${ic('gift')}<h3>Top gifts</h3></div>
          ${e.topGifts.length ? html`<div class="stack" style="--gap:10px">${e.topGifts.map((t) => html`<div class="earn-line"><img src="${t.gift.artworkUrl}" alt="" width="52" height="52"><div class="grow"><strong>${t.gift.name}</strong> ${rarityBadge(t.gift.rarity)}<div class="text-muted">received ×${t.count}</div></div><span class="amount-pos">+${fmt(t.amount)}</span></div>`)}</div>` : empty('gift', 'No gifts received yet.')}
        </div>
        <div class="card"><div class="card-head">${ic('users')}<h3>Top supporters</h3></div>
          ${e.topSupporters.length ? html`<div class="stack" style="--gap:10px">${e.topSupporters.map((t) => html`<div class="earn-line">${userLine(t.user, { size: 44, sub: `${t.count} gift${t.count === 1 ? '' : 's'}` })}<span class="spacer"></span><span class="amount-pos">+${fmt(t.amount)}</span></div>`)}</div>` : empty('users', 'No supporters yet.')}
        </div>
      </div>
      <div class="section-title"><h2>Recent activity</h2><span class="line"></span></div>
      ${e.recent.length ? html`<div class="table-wrap"><table class="table" data-testid="earnings-table"><thead><tr><th>Date</th><th>Activity</th><th style="text-align:right">Gift price</th><th style="text-align:right">Earnings</th></tr></thead><tbody>
        ${e.recent.map((r) => html`<tr><td class="text-muted" style="white-space:nowrap">${dateTime(r.createdAt)}</td>
          <td>${r.type === 'gift' ? html`${r.gift?.name ?? 'Gift'} from <a href="#/u/${r.sender?.username}">@${r.sender?.username ?? 'unknown'}</a>` : 'Converted to Shadow Coins'}</td>
          <td style="text-align:right" class="text-muted">${r.gross ? fmt(r.gross) : '—'}</td>
          <td style="text-align:right" class="${r.amount > 0 ? 'amount-pos' : 'amount-neg'}">${r.amount > 0 ? '+' : '−'}${fmt(Math.abs(r.amount))}</td></tr>`)}
      </tbody></table></div>` : empty('coins', 'Earnings appear here when someone sends you a gift.')}`);

    root.querySelector('[data-convert]').onsubmit = (ev) => {
      ev.preventDefault();
      const amount = Number(ev.target.amount.value);
      if (!amount) return;
      convert({ amount }, ev.target.querySelector('button[type=submit]'));
    };
  };
  const convert = async (body, btn) => {
    setBusy(btn, true);
    try {
      const res = await api.post('/earnings/convert', { ...body, idempotencyKey: pendingKey });
      pendingKey = newKey();
      store.setWallet(res.wallet);
      toast({ title: `+${fmt(res.converted)} Shadow Coins`, body: 'Earnings moved to your wallet.', kind: 'success', iconName: 'coins' });
      await draw();
    } catch (err) {
      if (err?.status && err.status < 500) pendingKey = newKey(); // refused, not lost: a fresh key for the next try
      setBusy(btn, false); toastError(err);
    }
  };
  onAction(root, { 'convert-all': (_d, btn) => convert({ all: true }, btn) });
  root.innerHTML = String(loader());
  await draw();
}
