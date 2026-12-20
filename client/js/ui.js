// UI helpers: safe HTML templating, toasts, modals, formatting, shared fragments.
import { icon, coinSvg } from './icons.js';

export class Raw { constructor(s) { this.s = s; } toString() { return this.s; } }
export const raw = (s) => new Raw(String(s ?? ''));
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rend = (v) => (v === null || v === undefined || v === false ? '' : v instanceof Raw ? v.s : Array.isArray(v) ? v.map(rend).join('') : esc(v));
/** Tagged template: interpolations are escaped unless wrapped with raw()/html``. */
export function html(strings, ...vals) {
  let out = '';
  strings.forEach((s, i) => { out += s; if (i < vals.length) out += rend(vals[i]); });
  return new Raw(out);
}
export const ic = (name, cls) => raw(icon(name, cls));
export const coin = (size) => raw(coinSvg(size));

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function mount(el, content) { el.innerHTML = String(content); return el; }

/** Delegated click handling: <button data-action="x" data-id="..."> */
export function onAction(root, handlers) {
  const fn = async (e) => {
    const el = e.target.closest('[data-action]');
    if (!el || !root.contains(el)) return;
    const h = handlers[el.dataset.action];
    if (!h) return;
    e.preventDefault();
    try { await h(el.dataset, el, e); } catch (err) { toastError(err); }
  };
  root.addEventListener('click', fn);
  return () => root.removeEventListener('click', fn);
}

export const fmt = (n) => Number(n ?? 0).toLocaleString('en-US');
export function timeAgo(iso) {
  const s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000);
  if (s < 45) return 'just now';
  const m = s / 60; if (m < 60) return `${Math.round(m)}m ago`;
  const h = m / 60; if (h < 24) return `${Math.round(h)}h ago`;
  const d = h / 24; if (d < 7) return `${Math.round(d)}d ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: d > 300 ? 'numeric' : undefined });
}
export const dateTime = (iso) => new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

export function avatar(u, size = 40) {
  if (!u) return '';
  return html`<span class="avatar ${u.online ? 'online' : ''}" style="--size:${size}px" title="${u.displayName}${u.online ? ' · online' : ''}"><img src="${u.avatarUrl}" alt="" loading="lazy"></span>`;
}
export function userLine(u, { size = 40, sub = null, link = true } = {}) {
  if (!u) return '';
  const inner = html`${avatar(u, size)}<span class="names"><strong>${u.displayName}</strong><small>${sub ?? '@' + u.username}</small></span>`;
  return link ? html`<a class="user-line" href="#/u/${u.username}">${inner}</a>` : html`<span class="user-line">${inner}</span>`;
}
export const rarityBadge = (r) => html`<span class="badge r-${r}">${r}</span>`;
export const roleBadge = (r) => (r && r !== 'member' ? html`<span class="badge role-${r}">${r}</span>` : '');
export const RARITY_COLORS = { common: '#9fb3c8', uncommon: '#39ff88', rare: '#2ea8ff', epic: '#b45cff', legendary: '#ffb02e', mythic: '#ff3df2' };

export function giftCard(g, { compact = false, selected = false, action = 'gift-open', extra = '', corner = '', dataId = null } = {}) {
  return html`<button type="button" class="gift-card r-${g.rarity} ${compact ? 'compact' : ''} ${selected ? 'selected' : ''} ${g.purchasable === false ? 'unavailable' : ''}" style="--r:${RARITY_COLORS[g.rarity]}" data-action="${action}" data-id="${dataId ?? g.id}" aria-label="${g.name}, ${g.rarity}, ${g.price} coins">
    ${g.isMystery ? html`<span class="flag badge solid" style="color:#9fb3c8">Mystery</span>` : g.availability === 'limited' ? html`<span class="flag badge solid" style="color:#ff7ad9">${g.stock ?? 0} left</span>` : g.availability === 'seasonal' ? html`<span class="flag badge solid" style="color:#39ff88">Seasonal</span>` : ''}
    ${corner ? html`<span class="corner">${corner}</span>` : ''}
    <span class="art"><img src="${g.artworkUrl}" alt="" loading="lazy"></span>
    <span class="name">${g.name}</span>
    <span class="meta"><span class="price">${coin(16)}${fmt(g.price)}</span>${compact ? '' : rarityBadge(g.rarity)}</span>
    ${extra}
  </button>`;
}

export const empty = (iconName, text, extra = '') => html`<div class="empty">${ic(iconName)}<p>${text}</p>${extra}</div>`;
export const loader = () => html`<div class="loader" role="status" aria-label="Loading"></div>`;

// ── Toasts ────────────────────────────────────────────────────────────
export function toast({ title, body = '', image = null, iconName = 'bolt', kind = '', timeout = 4500, onClick = null }) {
  const root = document.getElementById('toasts');
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.setAttribute('role', kind === 'error' ? 'alert' : 'status');
  el.innerHTML = String(html`<div class="t-icon">${image ? html`<img src="${image}" alt="">` : ic(iconName)}</div><div class="t-body"><strong>${title}</strong>${body}</div>`);
  const close = () => { el.classList.add('leave'); setTimeout(() => el.remove(), 300); };
  el.addEventListener('click', () => { onClick?.(); close(); });
  root.appendChild(el);
  setTimeout(close, timeout);
  while (root.children.length > 4) root.firstChild.remove();
}
export const toastError = (err) => { console.warn(err); toast({ title: 'Something went wrong', body: err?.message ?? String(err), kind: 'error', iconName: 'info' }); };
export const toastOk = (title, body = '') => toast({ title, body, kind: 'success', iconName: 'check' });

// ── Modals ────────────────────────────────────────────────────────────
export function modal({ title, body, foot = '', wide = false, onClose = null }) {
  const back = document.createElement('div');
  back.className = 'modal-backdrop';
  back.innerHTML = String(html`<div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-label="${title}">
    <div class="modal-head"><h2>${title}</h2><button class="icon-btn" data-close aria-label="Close">${ic('x')}</button></div>
    <div class="modal-body"></div>${foot ? html`<div class="modal-foot"></div>` : ''}</div>`);
  const m = back.querySelector('.modal');
  const bodyEl = m.querySelector('.modal-body');
  const footEl = m.querySelector('.modal-foot');
  bodyEl.innerHTML = String(body);
  if (footEl) footEl.innerHTML = String(foot);
  const prevFocus = document.activeElement;
  const close = () => { back.remove(); document.removeEventListener('keydown', key); prevFocus?.focus?.(); onClose?.(); };
  const key = (e) => { if (e.key === 'Escape' && !document.querySelector('.nge-layer')) close(); };
  back.addEventListener('mousedown', (e) => { if (e.target === back) close(); });
  m.querySelector('[data-close]').addEventListener('click', close);
  document.addEventListener('keydown', key);
  document.body.appendChild(back);
  setTimeout(() => (m.querySelector('input,textarea,select,button.primary') ?? m.querySelector('[data-close]'))?.focus(), 50);
  return { el: m, body: bodyEl, foot: footEl, close, setBody: (c) => (bodyEl.innerHTML = String(c)), setFoot: (c) => footEl && (footEl.innerHTML = String(c)) };
}

export function confirmDialog({ title, text, confirmLabel = 'Confirm', danger = false }) {
  return new Promise((resolve) => {
    let done = false;
    const m = modal({
      title, body: html`<p>${text}</p>`,
      foot: html`<button class="btn" data-no>Cancel</button><button class="btn ${danger ? 'danger' : 'primary'}" data-yes>${confirmLabel}</button>`,
      onClose: () => { if (!done) resolve(false); },
    });
    m.foot.querySelector('[data-no]').onclick = () => m.close();
    m.foot.querySelector('[data-yes]').onclick = () => { done = true; m.close(); resolve(true); };
  });
}

export function formData(form) {
  const out = {};
  for (const el of form.elements) {
    if (!el.name) continue;
    if (el.type === 'checkbox') out[el.name] = el.checked;
    else if (el.type === 'number' || el.type === 'range') out[el.name] = el.value === '' ? null : Number(el.value);
    else out[el.name] = el.value;
  }
  return out;
}

export function setBusy(btn, busy, label) {
  if (!btn) return;
  if (busy) { btn.dataset.label = btn.innerHTML; btn.disabled = true; if (label) btn.textContent = label; }
  else { btn.disabled = false; if (btn.dataset.label) btn.innerHTML = btn.dataset.label; }
}
