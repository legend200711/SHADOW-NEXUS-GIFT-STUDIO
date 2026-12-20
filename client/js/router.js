// Hash router with permission guards and lazy-loaded views.
import { store } from './store.js';

export const ROUTES = [
  { path: '/home', short: 'Home', view: 'home', title: 'Studio Home', icon: 'home', nav: 'create' },
  { path: '/library', short: 'Gifts', view: 'library', title: 'Gift Library', icon: 'gift', nav: 'create' },
  { path: '/holograms', short: 'Holograms', view: 'holograms', title: 'Hologram Gifts', icon: 'sparkle', nav: 'create' },
  { path: '/artwork', short: 'Artwork', view: 'artwork', title: 'Artwork', icon: 'image', nav: 'create' },
  { path: '/effects', short: 'Effects', view: 'effects', title: 'Effects Library', icon: 'bolt', nav: 'create' },
  { path: '/editor/:projectId', view: 'editor', title: 'Editor', workspace: true },
  { path: '/testlab', short: 'Test lab', view: 'testlab', title: 'Testing Lab', icon: 'test', nav: 'test', perm: 'lab.access' },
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
  const path = location.hash.replace(/^#/, '').split('?')[0] || '/home';
  const query = Object.fromEntries(new URLSearchParams(location.hash.split('?')[1] ?? ''));
  const found = match(path);
  const main = document.getElementById('main');
  if (!found) { location.hash = '#/home'; return; }
  const { route, params } = found;
  cleanup?.(); cleanup = null;
  document.getElementById('app')?.classList.toggle('workspace', !!route.workspace);
  store.emit('route', route);
  document.title = `${route.title} · Shadow Nexus Gift Creator Studio`;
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
