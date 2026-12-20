// Boot + app shell (sidebar, topbar, mobile bottom navigation).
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
const bottomNav = document.getElementById('bottom-nav');
const backdrop = document.getElementById('drawer-backdrop');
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
      ${items.filter((r) => r.nav === key).map((r) => html`<a class="nav-link ${active(r) ? 'active' : ''}" href="#${r.path}" title="${r.title}" ${active(r) ? raw('aria-current="page"') : ''}>${ic(r.icon)}<span>${r.title}</span>${r.badge ? html`<em class="nav-badge" data-count="${badgeCount(r.badge)}">${badgeCount(r.badge) || ''}</em>` : ''}</a>`)}
      ${key === 'main' ? html`<a class="nav-link ${currentRoute?.view === 'profile' && location.hash === `#/u/${u.username}` ? 'active' : ''}" href="#/u/${u.username}" title="My Profile">${ic('user')}<span>My Profile</span></a>` : ''}`)}
    <div class="sidebar-user">${avatar({ ...u, online: true }, 38)}<div class="who"><strong>${u.displayName}</strong><span>@${u.username} · ${u.role}</span></div>
      <button class="icon-btn" data-action="logout" title="Sign out" aria-label="Sign out">${ic('logout')}</button></div>`);
}

function renderTopbar() {
  const u = store.user;
  topbar.innerHTML = String(html`
    <button class="icon-btn mobile-only" data-action="drawer" aria-label="Open menu" style="display:none">${ic('menu')}</button>
    <a class="mobile-brand" href="#/dashboard">${raw(brandMark())}<span>NEXUS</span></a>
    <div class="page-title">${currentRoute?.title ?? ''}</div>
    <div class="spacer"></div>
    <a class="coin-pill" href="#/wallet" title="Nexus Coins (simulated)" data-balance>${coin(22)}<span>${fmt(u.wallet?.balance)}</span></a>
    <a class="icon-btn" href="#/messages" aria-label="Messages">${ic('message')}<span class="dot" data-count="${u.unreadMessages ?? 0}">${u.unreadMessages || ''}</span></a>
    <a class="icon-btn" href="#/notifications" aria-label="Notifications">${ic('bell')}<span class="dot" data-count="${u.unreadNotifications ?? 0}">${u.unreadNotifications || ''}</span></a>
    <a href="#/u/${u.username}" aria-label="My profile">${avatar({ ...u, online: true }, 38)}</a>`);
  const menuBtn = topbar.querySelector('[data-action="drawer"]');
  if (matchMedia('(max-width: 720px)').matches) menuBtn.style.display = 'grid';
}

function renderBottomNav() {
  const is = (v) => currentRoute?.view === v;
  bottomNav.innerHTML = String(html`
    <a href="#/dashboard" class="${is('dashboard') ? 'active' : ''}">${ic('home')}Home</a>
    <a href="#/feed" class="${is('feed') ? 'active' : ''}">${ic('feed')}Feed</a>
    <a href="#/shop" class="${is('marketplace') ? 'active' : ''}">${ic('gift')}Gifts</a>
    <a href="#/messages" class="${is('messages') ? 'active' : ''}">${ic('message')}Chat<em class="nav-badge" data-count="${badgeCount('messages')}">${badgeCount('messages') || ''}</em></a>
    <button data-action="drawer" aria-label="More">${ic('menu')}More</button>`);
}

function renderShell() {
  if (!store.user) return;
  renderSidebar(); renderTopbar(); renderBottomNav();
}

const closeDrawer = () => { sidebar.classList.remove('open'); backdrop.classList.remove('open'); };
const toggleDrawer = () => { sidebar.classList.toggle('open'); backdrop.classList.toggle('open'); };
backdrop.addEventListener('click', closeDrawer);
sidebar.addEventListener('click', (e) => { if (e.target.closest('a')) closeDrawer(); });
const shellActions = {
  logout: async () => { try { await api.post('/auth/logout'); } catch { /* ignore */ } signOut(); toastOk('Signed out'); },
  drawer: toggleDrawer,
};
[sidebar, topbar, bottomNav].forEach((el) => onAction(el, shellActions));
window.addEventListener('resize', () => store.user && renderTopbar());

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
