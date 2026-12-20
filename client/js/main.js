// Boot + app shell (persistent tablet sidebar + topbar). The studio is tablet-only: there is no phone layout.
import { api, auth } from './api.js';
import { store } from './store.js';
import { ROUTES, startRouter, navigate } from './router.js';
import { connectRealtime, disconnectRealtime } from './realtime.js';
import { applySettings } from './gift-player.js';
import { html, raw, ic, coin, avatar, fmt, onAction, toastOk } from './ui.js';
import { brandMark } from './icons.js';

const app = document.getElementById('app');
const sidebar = document.getElementById('sidebar');
const topbar = document.getElementById('topbar');
let currentRoute = null;
let started = false;

const SECTIONS = { main: 'Social', gifts: 'Gifting', studio: 'Studio' };

function badgeCount(kind) {
  if (kind === 'notifications') return store.user?.unreadNotifications ?? 0;
  if (kind === 'messages') return store.user?.unreadMessages ?? 0;
  return 0;
}

function renderSidebar() {
  const u = store.user;
  const items = ROUTES.filter((r) => r.nav && (!r.perm || store.can(r.perm)));
  const active = (r) => currentRoute && (currentRoute.path === r.path || currentRoute.view === r.view);
  sidebar.innerHTML = String(html`
    <a class="brand" href="#/dashboard">${raw(brandMark())}<span class="brand-name">SHADOW NEXUS<small>GIFT STUDIO</small></span></a>
    ${Object.entries(SECTIONS).map(([key, label]) => html`<div class="nav-section">${label}</div>
      ${items.filter((r) => r.nav === key).map((r) => html`<a class="nav-link ${active(r) ? 'active' : ''}" href="#${r.path}" title="${r.title}" ${active(r) ? raw('aria-current="page"') : ''}>${ic(r.icon)}<span class="l-full">${r.title}</span><span class="l-short">${r.short ?? r.title}</span>${r.badge ? html`<em class="nav-badge" data-count="${badgeCount(r.badge)}">${badgeCount(r.badge) || ''}</em>` : ''}</a>`)}
      ${key === 'main' ? html`<a class="nav-link ${currentRoute?.view === 'profile' && location.hash === `#/u/${u.username}` ? 'active' : ''}" href="#/u/${u.username}" title="My Profile">${ic('user')}<span class="l-full">My Profile</span><span class="l-short">Profile</span></a>` : ''}`)}
    <div class="sidebar-user">${avatar({ ...u, online: true }, 38)}<div class="who"><strong>${u.displayName}</strong><span>@${u.username} · ${u.role}</span></div>
      <button class="icon-btn" data-action="logout" title="Sign out" aria-label="Sign out">${ic('logout')}</button></div>`);
}

function renderTopbar() {
  const u = store.user;
  topbar.innerHTML = String(html`
    <div class="page-title">${currentRoute?.title ?? ''}</div>
    <div class="spacer"></div>
    <a class="coin-pill" href="#/wallet" title="Shadow Coins (simulated)" data-balance>${coin(22)}<span>${fmt(u.wallet?.balance)}</span></a>
    <a class="icon-btn" href="#/messages" aria-label="Messages">${ic('message')}<span class="dot" data-count="${u.unreadMessages ?? 0}">${u.unreadMessages || ''}</span></a>
    <a class="icon-btn" href="#/notifications" aria-label="Notifications">${ic('bell')}<span class="dot" data-count="${u.unreadNotifications ?? 0}">${u.unreadNotifications || ''}</span></a>
    <a href="#/u/${u.username}" aria-label="My profile">${avatar({ ...u, online: true }, 38)}</a>`);
}

function renderShell() {
  if (!store.user) return;
  renderSidebar(); renderTopbar();
}

const shellActions = {
  logout: async () => { try { await api.post('/auth/logout'); } catch { /* ignore */ } signOut(); toastOk('Signed out'); },
};
[sidebar, topbar].forEach((el) => onAction(el, shellActions));

// ── Tablet-only gate ────────────────────────────────────────────────
// Uses the physical screen size, not the viewport, so split-screen and the on-screen keyboard never trigger it.
const PHONE_SHORT_SIDE = 560; // CSS px; the smallest common Android tablet (8") is ~600 on its short side
function tabletGate() {
  const short = Math.min(screen.width, screen.height);
  if (short >= PHONE_SHORT_SIDE || sessionStorage.getItem('snx_small_ok')) return;
  const el = document.createElement('div');
  el.className = 'tablet-only';
  el.setAttribute('role', 'dialog');
  el.innerHTML = String(html`<div class="box">${raw(brandMark())}<h1 class="display">Designed for tablets</h1>
    <p class="text-2">Shadow Nexus Gift Studio is built for Android tablets from 8 to 14 inches, in landscape or portrait. Open it on your tablet for the full control center.</p>
    <button class="btn" data-ok>Continue anyway</button></div>`);
  el.querySelector('[data-ok]').onclick = () => { sessionStorage.setItem('snx_small_ok', '1'); el.remove(); };
  document.body.appendChild(el);
}
tabletGate();

// ── On-screen keyboard ──────────────────────────────────────────────
// The viewport resizes when the keyboard opens (interactive-widget=resizes-content); keep the focused field in view.
const isField = (el) => el?.matches?.('input:not([type=checkbox]):not([type=radio]):not([type=range]), textarea, select, [contenteditable]');
function revealFocused() {
  const el = document.activeElement;
  if (!isField(el)) return;
  const vv = window.visualViewport;
  const r = el.getBoundingClientRect();
  const bottom = vv ? vv.height + vv.offsetTop : innerHeight;
  if (r.top < 70 || r.bottom > bottom - 16) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
}
document.addEventListener('focusin', (e) => { if (isField(e.target)) setTimeout(revealFocused, 350); });
(window.visualViewport ?? window).addEventListener('resize', () => {
  document.documentElement.classList.toggle('keyboard-open', !!window.visualViewport && window.visualViewport.height < screen.height * 0.6 && isField(document.activeElement));
  revealFocused();
});

store.on('route', (r) => { currentRoute = r; renderShell(); });
store.on('user', () => renderShell());
store.on('wallet', (w) => { const el = document.querySelector('[data-balance] span'); if (el) el.textContent = fmt(w.balance); });
window.addEventListener('studio:unauthorized', () => signOut());

export function signOut() {
  auth.token = null;
  disconnectRealtime();
  store.setUser(null);
  showAuth();
}

async function showAuth() {
  app.classList.add('auth-mode');
  const { renderLogin } = await import('./views/login.js');
  renderLogin(document.getElementById('main'), { onSignedIn });
}

async function onSignedIn({ token, user }) {
  auth.token = token;
  store.setUser(user);
  await enterApp();
}

export async function refreshMe() {
  const { user } = await api.get('/auth/me');
  store.setUser(user);
  return user;
}

async function enterApp() {
  app.classList.remove('auth-mode');
  applySettings(store.user.settings);
  connectRealtime();
  if (!location.hash || location.hash === '#/' || location.hash === '#/login') location.hash = '#/dashboard';
  if (!started) { started = true; startRouter(); } else navigate();
}

(async function boot() {
  try { store.config = await api.get('/auth/config'); } catch { store.config = { publicMode: false, registration: true, demoLogin: true }; }
  if (auth.token) {
    try { await refreshMe(); return enterApp(); } catch { auth.token = null; }
  }
  showAuth();
})();
