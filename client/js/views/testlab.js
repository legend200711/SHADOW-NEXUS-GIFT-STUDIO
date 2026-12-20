// Testing Lab: two demo accounts with simulated balances. Send any gift (published or the latest draft),
// watch it arrive live with its animation, and verify notifications, transaction records, coin deductions
// and the 90% creator / 10% platform earnings split. No real money is involved anywhere.
import { api, idempotencyKey } from '../api.js';
import { store } from '../store.js';
import { html, ic, onAction, coin, fmt, empty, loader, toastOk, toastError, timeAgo, setBusy, rarityBadge } from '../ui.js';
import { viewRoot } from './view-root.js';
import { normalizeDoc, collectAssetIds } from '/shared/project-schema.js';
import { EFFECT_TYPES } from '/shared/effect-defs.js';
import { normalizeRarity } from '/shared/rarity.js';
import { createRenderer } from '../../studio/renderer.js';
import { assets } from '../../studio/assets.js';

export async function render(el, _params, query) {
  const root = viewRoot(el);
  root.innerHTML = String(loader());
  const renderer = createRenderer({});
  const reduced = !!store.user.settings?.reducedMotion || matchMedia('(prefers-reduced-motion: reduce)').matches;
  let state, gifts, sessions, raf = 0;
  const streams = [];
  const feed = { sender: [], creator: [] };
  const st = { giftId: query.gift || null, source: 'published', from: 'sender', message: 'Testing from the lab ⚡', checks: null };
  try {
    [state, gifts, sessions] = await Promise.all([api.get('/testlab/state'), api.get('/lab/gifts').then((r) => r.gifts.filter((g) => g.status !== 'archived')), api.post('/testlab/session')]);
  } catch (e) { root.innerHTML = String(empty('info', e.message)); return null; }
  if (!st.giftId || !gifts.some((g) => g.id === st.giftId)) st.giftId = (gifts.find((g) => g.protected) ?? gifts[0])?.id;

  const acct = (k) => state[k];
  const gift = () => gifts.find((g) => g.id === st.giftId);
  const split = (price) => { const c = Math.floor(price * state.share); return { creator: c, platform: price - c }; };

  function pane(k, label) {
    const a = acct(k), other = k === 'sender' ? 'creator' : 'sender';
    return html`<section class="lab-pane card" data-pane="${k}">
      <div class="lp-head">${ic('user')}<div><strong>${a.user.displayName}</strong><small>@${a.user.username} · test account</small></div><span class="spacer"></span><span class="live ${streams.find((s) => s.k === k)?.ok ? 'on' : ''}" data-live="${k}">live</span></div>
      <div class="lp-stats"><div><span>Balance</span><strong>${coin(18)} ${fmt(a.wallet.balance)}</strong></div><div><span>Creator earnings</span><strong>${coin(18)} ${fmt(a.earnings.lifetime ?? 0)}</strong></div></div>
      <div class="lp-stage checker" data-stage="${k}"><canvas data-anim="${k}"></canvas><div class="lp-idle">${ic('gift')}<span>Gifts sent to ${label} appear here</span></div></div>
      <h4>Live events</h4><ul class="lp-feed" data-feed="${k}">${feed[k].length ? feed[k].map((f) => html`<li class="ev-${f.kind}">${ic(f.kind === 'gift' ? 'gift' : 'bell')}<span>${f.text}</span><small>${new Date(f.at).toLocaleTimeString()}</small></li>`) : html`<li class="muted">Waiting for events…</li>`}</ul>
      <h4>Coin transactions</h4><ul class="lp-tx">${a.coinTransactions.slice(0, 6).map((t) => html`<li><span>${t.description ?? t.type}</span><strong class="${t.amount < 0 ? 'amount-neg' : 'amount-pos'}">${t.amount > 0 ? '+' : ''}${fmt(t.amount)}</strong><small>→ ${fmt(t.balanceAfter)}</small></li>`)}</ul>
      <button class="btn sm" data-action="topup" data-k="${k}">${ic('coins')} +1,000 test coins</button>
      <button class="btn sm ghost" data-action="flip" data-k="${k}" title="Send from this account">Send from ${a.user.displayName.split(' ')[1] ?? a.user.displayName} → ${acct(other).user.displayName.split(' ')[1] ?? ''}</button>
    </section>`;
  }
  function draw() {
    const g = gift();
    const s = g ? split(g.price) : { creator: 0, platform: 0 };
    const fromA = acct(st.from), toA = acct(st.from === 'sender' ? 'creator' : 'sender');
    root.innerHTML = String(html`<div class="page-head"><div class="titles"><h1>Testing Lab</h1><p>Two demo accounts with simulated Shadow Coins. Send gifts, watch animations arrive and check every record — no real money, no payouts.</p></div>
      <div class="row"><button class="btn" data-action="reset">${ic('refresh')} Reset balances</button></div></div>
      <div class="lab-send card">
        <div class="ls-gift">${g ? html`<img src="${g.thumbnailUrl || g.artworkUrl}" alt="">` : ''}
          <label class="field"><span>Gift</span><select class="select" data-f="giftId">${gifts.map((x) => html`<option value="${x.id}" ${x.id === st.giftId ? 'selected' : ''}>${x.name} · ${x.price} SC${x.status !== 'published' ? ` (${x.status})` : ''}</option>`)}</select></label>
          <label class="field"><span>Version to play</span><select class="select" data-f="source"><option value="published" ${st.source === 'published' ? 'selected' : ''}>Published</option><option value="draft" ${st.source === 'draft' ? 'selected' : ''}>Latest saved draft</option></select></label></div>
        <label class="field grow"><span>Message</span><input class="input" data-f="message" value="${st.message}" maxlength="280"></label>
        <div class="ls-split">${g ? html`<div><span>Price</span><strong>${coin(16)} ${fmt(g.price)}</strong></div><div><span>Creator ${state.creatorPercent}%</span><strong class="amount-pos">${fmt(s.creator)}</strong></div><div><span>Platform ${state.platformPercent}%</span><strong>${fmt(s.platform)}</strong></div>` : ''}</div>
        <button class="btn primary lg" data-action="send" ${g ? '' : 'disabled'}>${ic('send')} Send ${fromA.user.displayName} → ${toA.user.displayName}</button>
      </div>
      ${st.checks ? html`<div class="lab-checks card"><h3>${ic('check')} Last test</h3><ul>${st.checks.map((c) => html`<li class="${c.ok === null ? 'wait' : c.ok ? 'ok' : 'fail'}">${ic(c.ok === null ? 'refresh' : c.ok ? 'check' : 'x')}<span>${c.label}</span><small>${c.detail ?? ''}</small></li>`)}</ul></div>` : ''}
      <div class="lab-panes">${pane('sender', 'Demo Sender')}${pane('creator', 'Demo Creator')}</div>
      <section class="card"><div class="card-head"><h3>${ic('log')} Transaction records</h3><span class="spacer"></span><small class="muted">Creator earnings use the original ${state.creatorPercent}% creator / ${state.platformPercent}% platform simulation</small></div>
        ${state.transactions.length ? html`<div class="table-wrap"><table class="table"><thead><tr><th>When</th><th>Gift</th><th>From → To</th><th>Price</th><th>Creator</th><th>Platform</th><th>Sender balance after</th></tr></thead><tbody>
          ${state.transactions.map((t) => html`<tr><td>${timeAgo(t.createdAt)}</td><td>${t.gift.name} ${rarityBadge(normalizeRarity(t.gift.rarity))}</td><td>${t.sender.displayName} → ${t.recipient.displayName}</td><td>${fmt(t.pricePaid)}</td><td class="amount-pos">${fmt(t.earned)}</td><td>${fmt(t.platform)}</td><td>${t.senderBalanceAfter === null ? '—' : fmt(t.senderBalanceAfter)}</td></tr>`)}</tbody></table></div>` : empty('log', 'No test transactions yet.')}</section>`);
  }
  draw();

  // live streams for both demo accounts
  for (const k of ['sender', 'creator']) {
    const s = { k, ok: false, es: new EventSource(`/api/events?token=${encodeURIComponent(sessions[k].token)}`) };
    s.es.addEventListener('ready', () => { s.ok = true; root.querySelector(`[data-live=${k}]`)?.classList.add('on'); });
    s.es.onerror = () => { s.ok = false; root.querySelector(`[data-live=${k}]`)?.classList.remove('on'); };
    s.es.addEventListener('notification', (e) => { const n = JSON.parse(e.data); pushFeed(k, 'notif', `Notification: ${n.type}${n.data?.giftName ? ` — ${n.data.giftName}` : ''}`); mark('notif', true, `${state[k].user.displayName} was notified`); });
    s.es.addEventListener('gift', (e) => { const d = JSON.parse(e.data); pushFeed(k, 'gift', `${d.sender.displayName} sent ${d.gift.name}${d.message ? ` — “${d.message}”` : ''}`); mark('recv', true, `${d.gift.name} delivered live`); play(k, d.gift, d.docSource ?? 'published'); });
    streams.push(s);
  }
  function pushFeed(k, kind, text) {
    feed[k].unshift({ kind, text, at: Date.now() });
    feed[k] = feed[k].slice(0, 12);
    const ul = root.querySelector(`[data-feed=${k}]`);
    if (ul) ul.innerHTML = String(html`${feed[k].map((f) => html`<li class="ev-${f.kind}">${ic(f.kind === 'gift' ? 'gift' : 'bell')}<span>${f.text}</span><small>${new Date(f.at).toLocaleTimeString()}</small></li>`)}`);
  }
  function mark(id, ok, detail) {
    const c = st.checks?.find((x) => x.id === id);
    if (!c || c.ok !== null) return;
    c.ok = ok; c.detail = detail;
    const box = root.querySelector('.lab-checks ul');
    if (box) box.innerHTML = String(html`${st.checks.map((x) => html`<li class="${x.ok === null ? 'wait' : x.ok ? 'ok' : 'fail'}">${ic(x.ok === null ? 'refresh' : x.ok ? 'check' : 'x')}<span>${x.label}</span><small>${x.detail ?? ''}</small></li>`)}`);
  }

  async function play(k, g, source) {
    const canvas = root.querySelector(`[data-anim=${k}]`), stage = root.querySelector(`[data-stage=${k}]`);
    if (!canvas) return;
    const { doc: raw } = await api.get(`/testlab/gift-doc/${g.id}?source=${source}`);
    stage.classList.add('playing');
    const r = stage.getBoundingClientRect();
    const dpr = Math.min(2, devicePixelRatio || 1);
    canvas.width = Math.round(r.width * dpr); canvas.height = Math.round(r.height * dpr);
    const ctx = canvas.getContext('2d');
    cancelAnimationFrame(raf);
    if (!raw || raw.kind === '3d') { // no 2D document (older gift, or a 3D hologram: previewed in the 3D studio): show its artwork
      const img = new Image(); img.src = g.artworkUrl; await img.decode().catch(() => {});
      const s = Math.min(canvas.width, canvas.height) * 0.7;
      ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.drawImage(img, (canvas.width - s) / 2, (canvas.height - s) / 2, s, s);
      mark('anim', true, raw ? 'Artwork shown — this is a 3D hologram: its animation plays in the 3D studio Preview Lab' : 'Artwork shown (this gift has no animation project yet)');
      return;
    }
    const doc = normalizeDoc(raw, { effectTypes: EFFECT_TYPES });
    await assets.loadAll(collectAssetIds(doc));
    const scale = Math.min(canvas.width / doc.width, canvas.height / doc.height);
    const ox = (canvas.width - doc.width * scale) / 2, oy = (canvas.height - doc.height * scale) / 2;
    const frame = document.createElement('canvas');
    frame.width = Math.max(1, Math.round(doc.width * scale)); frame.height = Math.max(1, Math.round(doc.height * scale));
    const fctx = frame.getContext('2d');
    const total = reduced ? 0 : Math.max(doc.animation.duration * (doc.animation.loop ? 2 : 1), 1500);
    const t0 = performance.now();
    let frames = 0;
    const step = (now) => {
      const el2 = now - t0;
      const t = reduced ? doc.animation.duration * doc.animation.poster : doc.animation.loop ? (el2 * doc.animation.speed) % doc.animation.duration : Math.min(el2 * doc.animation.speed, doc.animation.duration);
      renderer.render(fctx, doc, t, { scale, quality: 0.8 });
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.globalAlpha = reduced ? Math.min(1, el2 / 400) : 1;
      ctx.drawImage(frame, ox, oy);
      frames++;
      if (el2 < total || (reduced && el2 < 400)) raf = requestAnimationFrame(step);
      else { mark('anim', frames > 1 || reduced, reduced ? 'Shown as a still (reduced motion)' : `${frames} frames played (${(total / 1000).toFixed(1)} s)`); window.__labPlayed = { gift: g.id, frames }; }
    };
    raf = requestAnimationFrame(step);
  }

  root.addEventListener('change', (e) => { const k = e.target.dataset.f; if (!k) return; st[k] = e.target.value; if (k !== 'message') draw(); });
  root.addEventListener('input', (e) => { if (e.target.dataset.f === 'message') st.message = e.target.value; });
  onAction(root, {
    send: async (_d, btn) => {
      const g = gift();
      const fromK = st.from, toK = fromK === 'sender' ? 'creator' : 'sender';
      const before = { bal: acct(fromK).wallet.balance, earn: acct(toK).earnings.lifetime ?? 0 };
      const s = split(g.price);
      st.checks = [
        { id: 'tx', label: 'Transaction recorded', ok: null }, { id: 'deduct', label: `Sender charged ${fmt(g.price)} Shadow Coins`, ok: null },
        { id: 'earn', label: `Creator earned ${fmt(s.creator)} (${state.creatorPercent}%), platform ${fmt(s.platform)} (${state.platformPercent}%)`, ok: null },
        { id: 'recv', label: 'Gift delivered live to the recipient', ok: null }, { id: 'notif', label: 'Recipient notified', ok: null }, { id: 'anim', label: 'Animation played', ok: null },
      ];
      setBusy(btn, true, 'Sending…');
      try {
        const r = await api.post('/testlab/send', { giftId: g.id, from: fromK, message: st.message, idempotencyKey: idempotencyKey(), docSource: st.source });
        state = r.state;
        const after = { bal: acct(fromK).wallet.balance, earn: acct(toK).earnings.lifetime ?? 0 };
        const chk = (id, ok, detail) => { const c = st.checks.find((x) => x.id === id); c.ok = ok; c.detail = detail; };
        chk('tx', !!r.transaction?.id, r.transaction?.id);
        chk('deduct', before.bal - after.bal === g.price, `${fmt(before.bal)} → ${fmt(after.bal)}`);
        chk('earn', r.breakdown.creator === s.creator && after.earn - before.earn === s.creator, `${fmt(before.earn)} → ${fmt(after.earn)}`);
        const keep = st.checks;
        draw();
        st.checks = keep;
        setTimeout(() => { for (const c of st.checks.filter((x) => x.ok === null && x.id !== 'anim')) mark(c.id, false, 'No live event received within 6 s'); }, 6000);
        toastOk('Test gift sent', `${g.name}: creator +${fmt(s.creator)}, platform +${fmt(s.platform)}`);
      } catch (e) {
        st.checks = null;
        toastError(e);
        draw();
      }
    },
    reset: async () => { state = await api.post('/testlab/reset'); feed.sender = []; feed.creator = []; st.checks = null; draw(); toastOk('Demo balances reset'); },
    topup: async (d) => { state = await api.post('/testlab/topup', { account: d.k, amount: 1000 }); draw(); },
    flip: (d) => { st.from = d.k; draw(); },
  });
  return () => { cancelAnimationFrame(raf); streams.forEach((s) => s.es.close()); renderer.dispose(); };
}
