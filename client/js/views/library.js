// Gift Library: every creation (drafts, published, archived), by category, with search and filters.
import { api } from '../api.js';
import { store } from '../store.js';
import { html, ic, onAction, empty, loader, toastError } from '../ui.js';
import { viewRoot } from './view-root.js';
import { RARITIES, RARITY_META, normalizeRarity } from '/shared/rarity.js';
import { newGiftDialog, openGift, projectTile, giftTile, projectMenu, importProject } from '../studio-common.js';

const VIEWS = [['all', 'All creations'], ['draft', 'Drafts'], ['published', 'Published'], ['archived', 'Archived']];

export async function render(el, _params, query) {
  const root = viewRoot(el);
  const st = { view: query.view ?? 'all', category: query.category ?? '', rarity: '', q: '', sort: 'updated', catalog: false };
  let projects = [], gifts = [], categories = [];
  root.innerHTML = String(html`<div class="page-head"><div class="titles"><h1>Gift Library</h1><p>Every gift you create stays editable — open it to change its layers, animation and effects.</p></div>
      <div class="row"><button class="btn" data-action="import">${ic('import')} Import project</button><button class="btn primary" data-action="new">${ic('plus')} New gift</button></div></div>
    <div class="lib-bar">
      <div class="tabs" role="tablist">${VIEWS.map(([v, n]) => html`<button class="tab" data-action="view" data-v="${v}" role="tab">${n}</button>`)}${store.can('lab.access') ? html`<button class="tab" data-action="view" data-v="catalog" role="tab">Catalog gifts</button>` : ''}</div>
      <input class="input" type="search" placeholder="Search gifts" data-q aria-label="Search gifts">
      <select class="select" data-f="category" aria-label="Category"><option value="">All categories</option></select>
      <select class="select" data-f="rarity" aria-label="Rarity"><option value="">All rarities</option>${RARITIES.map((r) => html`<option value="${r}">${RARITY_META[r].label}</option>`)}</select>
      <select class="select" data-f="sort" aria-label="Sort"><option value="updated">Recently edited</option><option value="name">Name</option><option value="created">Newest</option><option value="price">Price</option></select>
    </div>
    <div data-list>${loader()}</div>`);
  const list = root.querySelector('[data-list]');
  const draw = () => {
    root.querySelectorAll('[data-action=view]').forEach((b) => b.classList.toggle('active', b.dataset.v === st.view));
    const q = st.q.toLowerCase();
    if (st.view === 'catalog') {
      const items = gifts.filter((g) => !g.projectId && (!st.category || g.category?.id === st.category) && (!st.rarity || normalizeRarity(g.rarity) === st.rarity) && (!q || g.name.toLowerCase().includes(q)));
      list.innerHTML = String(items.length ? html`<p class="hint">Catalog gifts that have not been opened in the editor yet. Opening one creates its editable project (older gifts are converted to an image layer first).</p><div class="ptile-grid">${items.map(giftTile)}</div>` : empty('gift', 'Every catalog gift already has an editable project.'));
      return;
    }
    const items = projects.filter((p) => (st.view === 'all' ? p.status !== 'archived' : p.status === st.view)
      && (!st.category || p.gift?.category?.id === st.category) && (!st.rarity || normalizeRarity(p.gift?.rarity ?? '') === st.rarity)
      && (!q || p.name.toLowerCase().includes(q) || p.gift?.name?.toLowerCase().includes(q)));
    if (!items.length) { list.innerHTML = String(empty('image', st.q || st.category || st.rarity ? 'Nothing matches these filters.' : st.view === 'archived' ? 'Nothing archived.' : 'No gifts here yet.')); return; }
    if (st.category || st.view !== 'all') { list.innerHTML = String(html`<div class="ptile-grid">${items.map((p) => projectTile(p))}</div>`); return; }
    const groups = new Map();
    for (const p of items) { const c = p.gift?.category ?? { id: '-', name: 'No category' }; if (!groups.has(c.id)) groups.set(c.id, { c, items: [] }); groups.get(c.id).items.push(p); }
    list.innerHTML = String(html`${[...groups.values()].map(({ c, items: its }) => html`<section class="lib-group"><div class="sec-head"><h2>${c.name}</h2><small class="muted">${its.length}</small><span class="spacer"></span><button class="btn ghost sm" data-action="cat" data-v="${c.id}">Show only</button></div><div class="ptile-grid">${its.map((p) => projectTile(p))}</div></section>`)}`);
  };
  const load = async () => {
    const sort = st.sort === 'price' ? 'price' : st.sort;
    [projects, categories, gifts] = await Promise.all([
      api.get(`/projects?sort=${sort}`).then((r) => r.projects),
      api.get('/gifts/categories').then((r) => r.categories),
      store.can('lab.access') ? api.get('/lab/gifts').then((r) => r.gifts) : Promise.resolve([]),
    ]);
    const sel = root.querySelector('[data-f=category]');
    sel.innerHTML = String(html`<option value="">All categories</option>${categories.map((c) => html`<option value="${c.id}" ${c.id === st.category ? 'selected' : ''}>${c.name}</option>`)}`);
    draw();
  };
  await load().catch((e) => { list.innerHTML = String(empty('info', e.message)); });
  let t;
  root.querySelector('[data-q]').addEventListener('input', (e) => { clearTimeout(t); t = setTimeout(() => { st.q = e.target.value; draw(); }, 150); });
  root.addEventListener('change', (e) => { const k = e.target.dataset.f; if (!k) return; st[k] = e.target.value; k === 'sort' ? load().catch(toastError) : draw(); });
  onAction(root, {
    view: (d) => { st.view = d.v; draw(); },
    cat: (d) => { st.category = d.v; root.querySelector('[data-f=category]').value = d.v; draw(); },
    new: () => newGiftDialog(),
    import: () => importProject(),
    'open-project': (d) => { location.hash = `#/editor/${d.id}`; },
    'open-gift': async (d) => { const g = gifts.find((x) => x.id === d.id) ?? (await api.get(`/gifts/${d.id}`)).gift; await openGift(g); },
    'project-menu': (d, btn) => { const p = projects.find((x) => x.id === d.id); if (p) projectMenu(btn, p, { onChange: () => load().catch(toastError) }); },
  });
}
