// The complete gift-sending flow, reusable from profiles, posts, messages and the marketplace:
//   1. select gift → 2. preview + recipient + personal message → 3. confirmation → send → animation
import { api, idempotencyKey, qs } from '../api.js';
import { store } from '../store.js';
import { playDelivery } from '../gift-player.js';
import { html, ic, coin, fmt, modal, giftCard, avatar, rarityBadge, toast, toastError, RARITY_COLORS, setBusy, loader } from '../ui.js';

let catalogCache = null;
async function catalog() {
  if (!catalogCache) {
    const [{ gifts }, { categories }] = await Promise.all([api.get('/gifts'), api.get('/gifts/categories')]);
    catalogCache = { gifts, categories, at: Date.now() };
  }
  if (Date.now() - catalogCache.at > 60_000) { catalogCache = null; return catalog(); }
  return catalogCache;
}
export const invalidateCatalog = () => { catalogCache = null; };

const CONTEXT_LABEL = { profile: 'Profile gift', post: 'Gift on a post', message: 'Gift in private message', shop: 'Sent from the Gift Shop' };

/**
 * @param {object} o
 * @param {object} [o.recipient]   user summary to preselect
 * @param {boolean} [o.lockRecipient]
 * @param {'profile'|'post'|'message'|'shop'} o.contextType
 * @param {string} [o.contextId]
 * @param {string} [o.giftId]      preselected gift
 * @param {Function} [o.onSent]
 */
export async function openGiftFlow(o = {}) {
  const state = { step: o.giftId ? 2 : 1, gift: null, recipient: o.recipient ?? null, message: '', category: '', key: null, users: null, search: '' };
  const m = modal({ title: 'Send a Gift', body: loader(), foot: html`<span></span>`, wide: true });
  let data;
  try { data = await catalog(); } catch (e) { m.close(); return toastError(e); }
  if (o.giftId) state.gift = data.gifts.find((g) => g.id === o.giftId) ?? null;
  if (!state.gift) state.step = 1;
  if (state.recipient && state.recipient.id === store.user.id) state.recipient = null;

  const steps = () => html`<div class="steps" aria-hidden="true">${[1, 2, 3].map((i) => html`<i class="${state.step >= i ? 'on' : ''}"></i>`)}</div>`;

  const renderStep1 = () => {
    const gifts = data.gifts.filter((g) => !state.category || g.category.id === state.category);
    m.setBody(html`${steps()}
      <p class="text-2" style="margin-top:-4px">Choose a gift${state.recipient ? html` for <strong>${state.recipient.displayName}</strong>` : ''}. Your balance: <strong>${coin(16)} ${fmt(store.user.wallet.balance)}</strong></p>
      <div class="chips" style="margin-bottom:14px">
        <button class="chip ${!state.category ? 'active' : ''}" data-cat="">All</button>
        ${data.categories.map((c) => html`<button class="chip ${state.category === c.id ? 'active' : ''}" style="--c:${c.accent}" data-cat="${c.id}"><span class="swatch"></span>${c.name}</button>`)}
      </div>
      <div class="gift-grid small">${gifts.map((g) => giftCard(g, { compact: true, action: 'pick', selected: state.gift?.id === g.id }))}</div>`);
    m.setFoot(html`<button class="btn" data-close-flow>Cancel</button><button class="btn primary" data-next ${state.gift ? '' : 'disabled'}>Continue ${ic('arrowLeft', 'flip')}</button>`);
  };

  const recipientPicker = () => {
    if (o.lockRecipient && state.recipient) return html`<div class="field"><span>Recipient</span><div class="row">${avatar(state.recipient, 36)}<div><strong>${state.recipient.displayName}</strong><div class="text-muted">@${state.recipient.username}</div></div></div></div>`;
    const list = (state.users ?? []).filter((u) => !u.isSelf && (`${u.displayName} ${u.username}`.toLowerCase().includes(state.search.toLowerCase())));
    return html`<div class="field"><span>Recipient</span>
      <input class="input" data-search placeholder="Search members…" value="${state.search}" aria-label="Search recipients">
      <div class="recipient-list" style="margin-top:8px">${state.users === null ? loader() : list.map((u) => html`<button type="button" class="recipient ${state.recipient?.id === u.id ? 'selected' : ''}" data-recipient="${u.id}">${avatar(u, 34)}<span><strong>${u.displayName}</strong> <span class="text-muted">@${u.username}</span></span></button>`)}</div></div>`;
  };

  const renderStep2 = () => {
    const g = state.gift;
    m.setBody(html`${steps()}
      <div class="gift-hero" style="--r:${RARITY_COLORS[g.rarity]}">
        <div class="art"><img src="${g.artworkUrl}" alt="${g.name}"></div>
        <div>
          <div class="row wrap" style="margin-bottom:6px">${rarityBadge(g.rarity)}<span class="badge" style="color:${g.category.accent}">${g.category.name}</span>${g.isMystery ? html`<span class="badge" style="color:#9fb3c8">Mystery reveal</span>` : ''}</div>
          <h2 class="display" style="font-size:22px">${g.name}</h2>
          <p class="text-2">${g.description}</p>
          <div class="row wrap"><span class="price" style="font-size:20px;font-weight:800;color:var(--coin);display:inline-flex;gap:6px;align-items:center">${coin(22)}${fmt(g.price)}</span>
            <button class="btn sm" data-preview>${ic('play')} Preview animation</button><button class="btn sm ghost" data-change>Change gift</button></div>
          <p class="text-muted" style="font-size:12px;margin-top:6px">Previews are free — no coins are spent.</p>
        </div>
      </div>
      <hr>
      <div class="grid grid-2">
        ${recipientPicker()}
        <label class="field"><span>Personal message <small>(optional)</small></span>
          <textarea class="textarea" data-message maxlength="280" placeholder="Add a note to your gift…" style="min-height:120px">${state.message}</textarea>
          <small><span data-count>${state.message.length}</span>/280</small></label>
      </div>`);
    m.setFoot(html`<button class="btn" data-back>Back</button><button class="btn primary" data-review ${state.recipient ? '' : 'disabled'}>Review gift</button>`);
    if (!o.lockRecipient && state.users === null) {
      api.get('/users').then(({ users }) => { state.users = users; if (state.step === 2) renderStep2(); }).catch(toastError);
    }
  };

  const renderStep3 = () => {
    const g = state.gift, bal = store.user.wallet.balance, after = bal - g.price;
    if (!state.key) state.key = idempotencyKey(); // fixed per confirmation → double clicks can't double-charge
    m.setBody(html`${steps()}
      <div class="grid grid-2" style="align-items:center">
        <div class="gift-hero" style="--r:${RARITY_COLORS[g.rarity]};grid-template-columns:1fr"><div class="art" style="max-width:220px;margin:0 auto"><img src="${g.artworkUrl}" alt=""></div></div>
        <div class="confirm-box">
          <div class="line"><span>Gift</span><strong>${g.name}</strong></div>
          <div class="line"><span>From</span><span>${store.user.displayName} (@${store.user.username})</span></div>
          <div class="line"><span>To</span><span>${state.recipient.displayName} (@${state.recipient.username})</span></div>
          <div class="line"><span>Delivery</span><span>${CONTEXT_LABEL[o.contextType ?? 'shop']}</span></div>
          ${state.message ? html`<div class="line"><span>Message</span><em style="text-align:right">“${state.message}”</em></div>` : ''}
          <div class="line"><span>Balance</span><span>${coin(14)} ${fmt(bal)}</span></div>
          <div class="line total"><span>Price</span><span>${coin(16)} ${fmt(g.price)}</span></div>
          <div class="line"><span>Balance after</span><strong class="${after < 0 ? 'text-danger' : 'text-green'}">${coin(14)} ${fmt(after)}</strong></div>
        </div>
      </div>
      ${after < 0 ? html`<div class="notice warn" style="margin-top:14px">${ic('info')}<div>Not enough Shadow Coins. Claim your daily reward or redeem a promo code in your <a href="#/wallet" data-close-flow>Shadow Wallet</a>.</div></div>` : ''}
      <div class="notice" style="margin-top:14px">${ic('lock')}<div>Simulated coins only — this prototype never charges real money.</div></div>`);
    m.setFoot(html`<button class="btn" data-back>Back</button><button class="btn gift lg" data-confirm ${after < 0 ? 'disabled' : ''}>${ic('gift')} Confirm &amp; send</button>`);
  };

  const render = () => (state.step === 1 ? renderStep1() : state.step === 2 ? renderStep2() : renderStep3());
  render();

  m.el.addEventListener('input', (e) => {
    if (e.target.matches('[data-message]')) { state.message = e.target.value; m.body.querySelector('[data-count]').textContent = state.message.length; }
    if (e.target.matches('[data-search]')) {
      state.search = e.target.value;
      const pos = e.target.selectionStart;
      renderStep2();
      const s = m.body.querySelector('[data-search]'); s.focus(); s.setSelectionRange(pos, pos);
    }
  });

  m.el.addEventListener('click', async (e) => {
    const t = e.target.closest('button, a');
    if (!t) return;
    if (t.matches('[data-close-flow]')) return m.close();
    if (t.dataset.cat !== undefined && t.classList.contains('chip')) { state.category = t.dataset.cat; return renderStep1(); }
    if (t.dataset.action === 'pick') { state.gift = data.gifts.find((g) => g.id === t.dataset.id); return renderStep1(); }
    if (t.matches('[data-next]')) { state.step = 2; return render(); }
    if (t.matches('[data-change]')) { state.step = 1; return render(); }
    if (t.matches('[data-back]')) { state.step -= 1; state.key = null; return render(); }
    if (t.dataset.recipient) { state.recipient = state.users.find((u) => u.id === t.dataset.recipient); return renderStep2(); }
    if (t.matches('[data-review]')) { state.step = 3; return render(); }
    if (t.matches('[data-preview]')) {
      return playDelivery({ preview: true, gift: state.gift, sender: store.user, recipient: state.recipient, message: state.message || 'Preview — no coins spent' });
    }
    if (t.matches('[data-confirm]')) {
      setBusy(t, true, 'Sending…');
      try {
        const res = await api.post('/gifts/send', { giftId: state.gift.id, recipientId: state.recipient.id, message: state.message, contextType: o.contextType ?? 'shop', contextId: o.contextId ?? null, idempotencyKey: state.key });
        store.setWallet(res.wallet);
        m.close();
        if (state.gift.availability === 'limited') invalidateCatalog();
        toast({ title: `${res.delivery.gift.name} delivered!`, body: `Sent to ${state.recipient.displayName}. New balance: ${fmt(res.wallet.balance)} SC`, image: res.delivery.gift.artworkUrl, kind: 'success' });
        o.onSent?.(res);
        store.emit('gift:sent', res);
        playDelivery(res.delivery);
      } catch (err) {
        setBusy(t, false);
        toastError(err);
        if (err.code === 'insufficient_funds') { state.key = null; render(); }
      }
    }
  });
}
