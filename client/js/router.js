// Hash router with permission guards and lazy-loaded views.
import { store } from './store.js';

export const ROUTES = [
  { path: '/dashboard', short: 'Home', view: 'dashboard', title: 'Dashboard', icon: 'dashboard', nav: 'main' },
  { path: '/feed', short: 'Feed', view: 'feed', title: 'Social Feed', icon: 'feed', nav: 'main' },
  { path: '/explore', short: 'Explore', view: 'explore', title: 'Explore Members', icon: 'explore', nav: 'main' },
  { path: '/messages', short: 'Messages', view: 'messages', title: 'Messages', icon: 'message', nav: 'main', badge: 'messages' },
  { path: '/messages/:userId', view: 'messages', title: 'Messages' },
  { path: '/notifications', short: 'Alerts', view: 'notifications', title: 'Notifications', icon: 'bell', nav: 'main', badge: 'notifications' },
  { path: '/u/:username', view: 'profile', title: 'Profile' },
  { path: '/shop', short: 'Gifts', view: 'marketplace', title: 'Gift Marketplace', icon: 'store', nav: 'gifts' },
  { path: '/inventory', short: 'Inventory', view: 'inventory', title: 'Gift Inventory', icon: 'box', nav: 'gifts' },
  { path: '/wallet', short: 'Wallet', view: 'wallet', title: 'Shadow Wallet', icon: 'wallet', nav: 'gifts' },
  { path: '/earnings', short: 'Earnings', view: 'earnings', title: 'Creator Earnings', icon: 'chart', nav: 'gifts' },
  { path: '/lab', short: 'Lab', view: 'lab', title: 'Gift Laboratory', icon: 'flask', nav: 'studio', perm: 'lab.access' },
  { path: '/lab/:giftId', view: 'lab', title: 'Gift Laboratory', perm: 'lab.access' },
  { path: '/admin', short: 'Admin', view: 'admin', title: 'Administration', icon: 'shield', nav: 'studio', perm: 'admin.access' },
  { path: '/admin/:tab', view: 'admin', title: 'Administration', perm: 'admin.access' },
  { path: '/settings', short: 'Settings', view: 'settings', title: 'Settings', icon: 'settings', nav: 'studio' },
];

function match(path) {
  for (const r of ROUTES) {
    const keys = [];
    const re = new RegExp('^' + r.path.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '/?$');
    const m = path.match(re);
    if (m) return { route: r, params: Object.fromEntries(keys.map((k, i) => [k, decodeURIComponent(m[i + 1])])) };
  }
  return null;
}

let cleanup = null;
let navToken = 0;

export async function navigate() {
  const token = ++navToken;
  const path = location.hash.replace(/^#/, '').split('?')[0] || '/dashboard';
  const query = Object.fromEntries(new URLSearchParams(location.hash.split('?')[1] ?? ''));
  const found = match(path);
  const main = document.getElementById('main');
  if (!found) { location.hash = '#/dashboard'; return; }
  const { route, params } = found;
  cleanup?.(); cleanup = null;
  store.emit('route', route);
  document.title = `${route.title} · Shadow Nexus Gift Studio`;
  if (route.perm && !store.can(route.perm)) {
    const { renderForbidden } = await import('./views/forbidden.js');
    renderForbidden(main, route);
    return;
  }
  main.innerHTML = '<div class="loader"></div>';
  try {
    const mod = await import(`./views/${route.view}.js`);
    if (token !== navToken) return;
    main.innerHTML = '';
    main.classList.remove('view-enter'); void main.offsetWidth; main.classList.add('view-enter');
    cleanup = (await mod.render(main, params, query)) ?? null;
    if (token === navToken) window.scrollTo({ top: 0 });
  } catch (e) {
    console.error(e);
    if (token === navToken) main.innerHTML = `<div class="card"><h2>Could not load this page</h2><p class="text-muted">${String(e.message ?? e).replace(/</g, '&lt;')}</p></div>`;
  }
}

export function startRouter() {
  window.addEventListener('hashchange', navigate);
  navigate();
}
