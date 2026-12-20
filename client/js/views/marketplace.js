import { api, qs } from '../api.js';
import { store } from '../store.js';
import { html, ic, coin, fmt, onAction, empty, loader, giftCard, modal, rarityBadge, RARITY_COLORS } from '../ui.js';
import { viewRoot } from './view-root.js';
import { openGiftFlow } from '../components/gift-send.js';
import { playDelivery } from '../gift-player.js';

const RARITIES = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic'];

export async function render(el, _p, query) {
  const root = viewRoot(el);
  const f = { category: query.category ?? '', rarity: '', q: '', sort: 'featured' };
  let gifts = [];
  const { categories } = await api.get('/gifts/categories');

  root.innerHTML = String(html`
    <div class="page-head"><div class="titles"><h1>Shadow Gift Marketplace</h1><p>${categories.reduce((s, c) => s + c.giftCount, 0)} collectible gifts across ${categories.length} collections. Preview any animation for free.</p></div></div>
    <div data-founders></div>
    <div class="chips scroller" style="margin-bottom:14px" data-cats>
      <button class="chip ${!f.category ? 'active' : ''}" data-action="cat" data-id="">All collections</button>
      ${categories.map((c) => html`<button class="chip ${f.category === c.id ? 'active' : ''}" style="--c:${c.accent}" data-action="cat" data-id="${c.id}"><span class="swatch"></span>${c.name} <span class="text-muted">${c.giftCount}</span></button>`)}
    </div>
    <div class="row wrap" style="margin-bottom:18px">
      <div style="position:relative;flex:1;min-width:200px"><input class="input" data-q placeholder="Search gifts…" aria-label="Search gifts" style="padding-left:40px"><span style="position:absolute;left:12px;top:11px;color:var(--muted);width:18px;height:18px">${ic('search')}</span></div>
      <select class="select" data-rarity style="width:auto" aria-label="Rarity"><option value="">All rarities</option>${RARITIES.map((r) => html`<option value="${r}">${r[0].toUpperCase() + r.slice(1)}</option>`)}</select>
      <select class="select" data-sort style="width:auto" aria-label="Sort"><option value="featured">Featured</option><option value="popular">Most gifted</option><option value="price-asc">Price: low → high</option><option value="price-desc">Price: high → low</option><option value="rarity">Rarity</option><option value="newest">Newest</option></select>
    </div>
    <div data-cat-info></div>
    <div class="gift-grid" data-grid>${loader()}</div>`);

  const draw = () => {
    const cat = categories.find((c) => c.id === f.category);
    root.querySelector('[data-cat-info]').innerHTML = cat ? String(html`<div class="notice" style="margin-bottom:16px;border-color:${cat.accent}55">${ic('tag')}<div><strong style="color:${cat.accent}">${cat.name}</strong> — ${cat.description}</div></div>`) : '';
    root.querySelector('[data-grid]').innerHTML = gifts.length ? gifts.map((g) => giftCard(g)).join('') : String(empty('search', 'No gifts match those filters.'));
  };
  const load = async () => { gifts = (await api.get(`/gifts?${qs(f)}`)).gifts; draw(); drawFounders().catch(() => {}); };
  const founders = categories.find((c) => c.id === 'founders');
  const drawFounders = async () => {
    const box = root.querySelector('[data-founders]');
    if (!founders || f.category || f.q || f.rarity) { box.innerHTML = ''; return; }
    const list = (await api.get('/gifts?category=founders&sort=price-asc')).gifts;
    if (!list.length) { box.innerHTML = ''; return; }
    box.innerHTML = String(html`<section class="founders" data-testid="founders">
      <div class="founders-head"><div><h2 class="gradient-text">${founders.name}</h2><p>${founders.description}</p></div><span class="spacer"></span>
        <button class="btn" data-action="cat" data-id="founders">View collection</button></div>
      <div class="founders-row">${list.map((g) => giftCard(g))}</div></section>`);
  };

  let t;
  root.querySelector('[data-q]').addEventListener('input', (e) => { f.q = e.target.value; clearTimeout(t); t = setTimeout(load, 250); });
  root.querySelector('[data-rarity]').addEventListener('change', (e) => { f.rarity = e.target.value; load(); });
  root.querySelector('[data-sort]').addEventListener('change', (e) => { f.sort = e.target.value; load(); });

  const openDetail = (g) => {
    const m = modal({
      title: g.category.name, wide: true,
      body: html`<div class="gift-hero" style="--r:${RARITY_COLORS[g.rarity]}">
        <div class="art"><img src="${g.artworkUrl}" alt="${g.name}"></div>
        <div>
          <div class="row wrap" style="margin-bottom:6px">${rarityBadge(g.rarity)}${g.isMystery ? html`<span class="badge" style="color:#9fb3c8">Mystery reveal</span>` : ''}${g.availability !== 'always' ? html`<span class="badge" style="color:#ff7ad9">${g.availability}${g.stock !== null ? ` · ${g.stock} left` : ''}</span>` : ''}</div>
          <h2 class="display" style="font-size:24px">${g.name}</h2>
          <p class="text-2">${g.description}</p>
          <div style="font-size:22px;font-weight:800;color:var(--coin);display:flex;gap:8px;align-items:center;margin:10px 0">${coin(24)}${fmt(g.price)} <span class="text-muted" style="font-size:12px;font-weight:500">Shadow Coins</span></div>
          <div class="text-muted" style="font-size:12.5px">Animation: ${g.animation.effects.map((e) => e.type).join(' · ')} · ${(g.animation.duration / 1000).toFixed(1)}s</div>
          <div class="mono text-muted" style="font-size:11px;margin-top:4px">ID ${g.id} · SKU ${g.sku}</div>
        </div></div>`,
      foot: html`<button class="btn" data-prev>${ic('play')} Preview (free)</button><button class="btn gift" data-send ${g.purchasable ? '' : 'disabled'}>${ic('gift')} ${g.purchasable ? 'Send this gift' : g.unavailableReason}</button>`,
    });
    m.foot.querySelector('[data-prev]').onclick = () => playDelivery({ preview: true, gift: g, sender: store.user, message: 'Preview — no coins spent' });
    m.foot.querySelector('[data-send]').onclick = () => { m.close(); openGiftFlow({ giftId: g.id, contextType: 'shop' }); };
  };

  onAction(root, {
    cat: ({ id }) => { f.category = id; root.querySelectorAll('[data-cats] [data-action="cat"]').forEach((b) => b.classList.toggle('active', b.dataset.id === id)); load(); },
    'gift-open': ({ id }) => openDetail(gifts.find((g) => g.id === id)),
  });
  const off = store.on('wallet', (w) => { const b = root.querySelector('[data-bal]'); if (b) b.textContent = fmt(w.balance); });
  await load();
  return off;
}
