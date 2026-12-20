// Gift Laboratory: create/edit gifts, design artwork, compose animations, QA deliveries — never spends coins.
import { api } from '../api.js';
import { store } from '../store.js';
import { html, raw, ic, coin, fmt, onAction, empty, loader, toastOk, toastError, toast, confirmDialog, setBusy, rarityBadge, RARITY_COLORS, esc } from '../ui.js';
import { viewRoot } from './view-root.js';
import { NexusGiftEngine } from '../../engine/nexus-gift-engine.js';
import { EFFECTS, COMMON_PARAMS, PRESETS, normalizeAnimation, normalizeEffect } from '../../shared/animation-schema.js';
import { ICON_NAMES, FRAMES, normalizeArt } from '../../shared/gift-art.js';
import { RARITIES } from '../../shared/rarity.js';
import { invalidateCatalog } from '../components/gift-send.js';
import { playDelivery } from '../gift-player.js';

const clone = (o) => JSON.parse(JSON.stringify(o));
const blank = (categoryId) => ({
  id: null, name: 'New Gift', description: '', price: 100, rarity: 'rare', category: { id: categoryId }, status: 'draft', availability: 'always', stock: null,
  availableFrom: null, availableUntil: null, isMystery: false, mysteryPool: [], artworkUrl: null, hasCustomArtwork: false,
  art: normalizeArt({ icon: 'giftbox' }), animation: normalizeAnimation({ effects: [{ type: 'fly' }, { type: 'particles' }] }),
});

export async function render(el, { giftId } = {}) {
  const root = viewRoot(el);
  const [{ categories }, { users }] = await Promise.all([api.get('/admin/categories').catch(() => api.get('/gifts/categories')), api.get('/users')]);
  let gifts = [];
  let draft = null, dirty = false, tab = 'details', listFilter = { q: '', status: '' };
  let previewEngine = null, deviceEngines = [];
  const canEdit = store.can('gifts.manage');

  root.innerHTML = String(html`<div class="page-head"><div class="titles"><h1>${ic('flask')} Gift Laboratory</h1><p>Design, animate and test gifts. Previews and test deliveries never spend coins.</p></div>
      ${canEdit ? html`<button class="btn primary" data-action="new">${ic('plus')} New gift</button>` : ''}</div>
    <div class="lab" data-lab><div class="lab-scrim" data-action="picker-close"></div><aside class="card lab-list" data-list aria-label="Choose a gift"></aside><section data-editor>${loader()}</section></div>`);
  const picker = (open) => {
    root.querySelector('[data-lab]').classList.toggle('picker-open', open);
    if (open) setTimeout(() => root.querySelector('[data-lq]')?.focus({ preventScroll: true }), 280);
  };

  // ── Gift list ──────────────────────────────────────────────────────
  const drawList = () => {
    const items = gifts.filter((g) => (!listFilter.status || g.status === listFilter.status) && (!listFilter.q || g.name.toLowerCase().includes(listFilter.q.toLowerCase())));
    root.querySelector('[data-list]').innerHTML = String(html`
      <div class="picker-head">${ic('flask')}<h3>Choose a gift</h3><button class="icon-btn" data-action="picker-close" aria-label="Close gift list">${ic('x')}</button></div>
      <input class="input" data-lq placeholder="Search ${gifts.length} gifts…" value="${listFilter.q}" aria-label="Search gifts">
      <div class="chips" style="margin-top:10px">${['', 'published', 'draft', 'disabled'].map((s) => html`<button class="chip ${listFilter.status === s ? 'active' : ''}" data-action="lstatus" data-s="${s}">${s || 'All'}</button>`)}</div>
      <div class="items">${items.map((g) => html`<button class="lab-item ${draft?.id === g.id ? 'active' : ''}" data-action="select" data-id="${g.id}"><img src="${g.artworkUrl}" alt=""><span class="names"><strong>${g.name}</strong><small class="text-muted">${coin(12)} ${fmt(g.price)} · ${g.category.name}</small></span><span class="badge status-${g.status}">${g.status}</span></button>`)}</div>`);
    const q = root.querySelector('[data-lq]');
    q.oninput = (e) => { listFilter.q = e.target.value; const pos = e.target.selectionStart; drawList(); const n = root.querySelector('[data-lq]'); n.focus(); n.setSelectionRange(pos, pos); };
  };
  const loadList = async () => { gifts = (await api.get('/lab/gifts')).gifts; drawList(); };

  // ── Editor ─────────────────────────────────────────────────────────
  const artUrl = () => draft.artworkUrl && draft.hasCustomArtwork ? draft.artworkUrl : `/art/preview.svg?spec=${encodeURIComponent(JSON.stringify(draft.art))}&rarity=${draft.rarity}`;
  const delivery = (extra = {}) => ({ preview: true, gift: { id: draft.id, name: draft.name, rarity: draft.rarity, artworkUrl: artUrl(), animation: draft.animation }, sender: store.user, message: 'Gift Lab preview — no coins spent', ...extra });
  const markDirty = () => { dirty = true; const s = root.querySelector('[data-dirty]'); if (s) s.hidden = false; root.querySelectorAll('[data-idle-art], [data-idle-art-bar]').forEach((img) => { img.src = artUrl(); }); };

  const field = (label, control, cls = '') => html`<label class="field ${cls}"><span>${label}</span>${control}</label>`;

  const detailsTab = () => html`<div class="form-grid">
    ${field('Name', html`<input class="input" data-f="name" value="${draft.name}" maxlength="60">`)}
    ${field('Price (Shadow Coins)', html`<input class="input" type="number" min="0" max="1000000" data-f="price" value="${draft.price}">`)}
    ${field('Description', html`<textarea class="textarea" data-f="description" maxlength="400">${draft.description}</textarea>`, 'full')}
    ${field('Rarity', html`<select class="select" data-f="rarity">${RARITIES.map((r) => html`<option value="${r}" ${draft.rarity === r ? 'selected' : ''}>${r}</option>`)}</select>`)}
    ${field('Category', html`<select class="select" data-f="categoryId">${categories.map((c) => html`<option value="${c.id}" ${draft.category.id === c.id ? 'selected' : ''}>${c.name}</option>`)}</select>`)}
    ${field('Status', html`<select class="select" data-f="status">${['draft', 'published', 'disabled'].map((s) => html`<option value="${s}" ${draft.status === s ? 'selected' : ''}>${s}</option>`)}</select>`)}
    ${field('Availability', html`<select class="select" data-f="availability">${['always', 'limited', 'seasonal'].map((s) => html`<option value="${s}" ${draft.availability === s ? 'selected' : ''}>${s}</option>`)}</select>`)}
    ${field('Stock (limited only, blank = unlimited)', html`<input class="input" type="number" min="0" data-f="stock" value="${draft.stock ?? ''}">`)}
    ${field('Available from', html`<input class="input" type="datetime-local" data-f="availableFrom" value="${draft.availableFrom ? draft.availableFrom.slice(0, 16) : ''}">`)}
    ${field('Available until', html`<input class="input" type="datetime-local" data-f="availableUntil" value="${draft.availableUntil ? draft.availableUntil.slice(0, 16) : ''}">`)}
    <div class="field full"><label class="check"><span class="switch"><input type="checkbox" data-f="isMystery" ${draft.isMystery ? 'checked' : ''}><span class="track"></span></span> Mystery gift — reveals a random gift from the pool (weighted by rarity)</label></div>
    ${draft.isMystery ? html`<div class="field full"><span>Mystery pool (${draft.mysteryPool.length} selected)</span><div class="chips" style="max-height:180px;overflow:auto">${gifts.filter((g) => !g.isMystery && g.id !== draft.id).map((g) => html`<button type="button" class="chip ${draft.mysteryPool.includes(g.id) ? 'active' : ''}" style="--c:${RARITY_COLORS[g.rarity]}" data-action="pool" data-id="${g.id}"><span class="swatch"></span>${g.name}</button>`)}</div></div>` : ''}
    ${draft.id ? html`<div class="field full"><span>Identifiers</span><div class="mono text-muted">ID ${draft.id} · SKU ${draft.sku}</div></div>` : ''}
  </div>`;

  const artTab = () => html`<div class="grid grid-2">
    <div class="stack">
      <div class="field"><span>Artwork source</span><div class="tabs"><button type="button" class="tab ${!draft.hasCustomArtwork ? 'active' : ''}" data-action="artmode" data-m="proc">Procedural SVG</button><button type="button" class="tab ${draft.hasCustomArtwork ? 'active' : ''}" data-action="artmode" data-m="upload">Uploaded image</button></div></div>
      ${draft.hasCustomArtwork ? html`<div class="field"><span>Upload artwork (PNG, JPG, WebP, GIF or SVG · max 5 MB)</span><label class="btn" style="cursor:pointer">${ic('upload')} Choose file<input type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml" data-upload hidden></label>
          ${draft.artworkUrl ? html`<small class="mono">${draft.artworkUrl}</small>` : html`<small>No file uploaded yet — procedural art is used until you upload.</small>`}</div>` : html`
        <div class="field"><span>Icon</span><div class="icon-picker">${ICON_NAMES.map((n) => html`<button type="button" class="${draft.art.icon === n ? 'active' : ''}" data-action="icon" data-icon="${n}" title="${n}"><img loading="lazy" src="/art/preview.svg?spec=${encodeURIComponent(JSON.stringify({ ...draft.art, icon: n, sparkles: false }))}&rarity=${draft.rarity}" alt="${n}"></button>`)}</div></div>
        <div class="row wrap">${['primary', 'secondary', 'glow', 'background'].map((k) => html`<label class="field"><span>${k}</span><input class="input" type="color" data-art="${k}" value="${draft.art[k].slice(0, 7)}"></label>`)}</div>
        <div class="row wrap"><label class="field" style="flex:1"><span>Frame</span><select class="select" data-art="frame">${FRAMES.map((f) => html`<option ${draft.art.frame === f ? 'selected' : ''}>${f}</option>`)}</select></label>
          <label class="check" style="margin-top:20px"><span class="switch"><input type="checkbox" data-art="sparkles" ${draft.art.sparkles ? 'checked' : ''}><span class="track"></span></span> Sparkles</label></div>`}
    </div>
    <div class="card tight" style="display:grid;place-items:center;background:radial-gradient(circle,#101a35,#04060c 70%)"><img data-art-prev src="${artUrl()}" alt="Artwork preview" style="width:min(280px,100%)"><div class="row" style="margin-top:8px">${rarityBadge(draft.rarity)}<strong>${draft.name}</strong></div></div>
  </div>`;

  const paramControl = (ei, key, p, value) => {
    const id = `p-${ei}-${key}`;
    if (p.type === 'number') return html`<div class="param-row"><label for="${id}">${p.label}<output>${value}</output></label><input class="input" type="range" id="${id}" min="${p.min}" max="${p.max}" step="${p.step}" value="${value}" data-ei="${ei}" data-k="${key}"></div>`;
    if (p.type === 'color') return html`<div class="param-row"><label for="${id}">${p.label}</label><input class="input" type="color" id="${id}" value="${String(value).slice(0, 7)}" data-ei="${ei}" data-k="${key}"></div>`;
    if (p.type === 'select') return html`<div class="param-row"><label for="${id}">${p.label}</label><select class="select" id="${id}" data-ei="${ei}" data-k="${key}">${p.options.map((o) => html`<option ${o === value ? 'selected' : ''}>${o}</option>`)}</select></div>`;
    return html`<div class="param-row"><label class="check"><span class="switch"><input type="checkbox" ${value ? 'checked' : ''} data-ei="${ei}" data-k="${key}"><span class="track"></span></span>${p.label}</label></div>`;
  };

  const collapsed = new Set();
  const animTab = () => {
    const a = draft.animation;
    return html`<div class="stack">
      <div class="grid grid-3">
        <div class="param-row"><label>Duration (ms)<output>${a.duration}</output></label><input class="input" type="range" min="800" max="15000" step="100" value="${a.duration}" data-anim="duration"></div>
        <div class="param-row"><label>Playback speed<output>${a.speed}×</output></label><input class="input" type="range" min="0.25" max="3" step="0.05" value="${a.speed}" data-anim="speed"></div>
        <div class="param-row"><label>Landing placement</label><select class="select" data-anim="placement"><option ${a.placement === 'center' ? 'selected' : ''}>center</option><option ${a.placement === 'toast' ? 'selected' : ''}>toast</option></select></div>
      </div>
      <div class="row wrap"><select class="select" data-preset style="width:auto" aria-label="Preset"><option value="">Apply a preset…</option>${Object.keys(PRESETS).map((k) => html`<option>${k}</option>`)}</select>
        <span class="spacer"></span><select class="select" data-add style="width:auto" aria-label="Effect to add">${Object.entries(EFFECTS).map(([k, e]) => html`<option value="${k}">${e.label}</option>`)}</select><button type="button" class="btn sm" data-action="add-effect">${ic('plus')} Add effect</button></div>
      ${a.effects.map((e, i) => {
        const def = EFFECTS[e.type];
        return html`<div class="effect-item ${collapsed.has(i) ? 'collapsed' : ''} ${e.enabled ? '' : 'disabled'}">
          <header data-action="collapse" data-i="${i}"><span style="color:var(--blue)">${ic('sparkle')}</span><strong>${def.label}</strong><small class="text-muted" style="flex:2">${def.description}</small>
            <button type="button" class="btn sm ghost" data-action="move" data-i="${i}" data-d="-1" aria-label="Move up" ${i === 0 ? 'disabled' : ''}>${ic('up')}</button>
            <button type="button" class="btn sm ghost" data-action="move" data-i="${i}" data-d="1" aria-label="Move down" ${i === a.effects.length - 1 ? 'disabled' : ''}>${ic('down')}</button>
            <button type="button" class="btn sm ghost" data-action="solo" data-i="${i}" title="Preview this effect alone">${ic('play')}</button>
            <button type="button" class="btn sm ghost" data-action="remove-effect" data-i="${i}" aria-label="Remove effect">${ic('trash')}</button></header>
          <div class="params">${Object.entries({ ...COMMON_PARAMS, ...def.params }).map(([k, p]) => paramControl(i, k, p, e[k]))}</div></div>`;
      })}
      <details><summary class="text-muted" style="cursor:pointer">View animation JSON</summary><pre class="mono card tight" style="white-space:pre-wrap;max-height:260px;overflow:auto">${JSON.stringify(a, null, 2)}</pre></details>
    </div>`;
  };

  const testTab = () => html`<div class="stack">
    <div class="notice">${ic('info')}<div>Tests use your <strong>current unsaved settings</strong>. To watch a live delivery, open a second browser window (or a private window), sign in as the recipient, then send a test delivery.</div></div>
    <div class="grid grid-2">
      <div class="card tight"><div class="card-head">${ic('play')}<h3>Preview mode</h3></div><p class="text-2" style="font-size:13px">Plays locally. No coins, no database writes.</p>
        <div class="row wrap"><button type="button" class="btn primary" data-action="play-stage">${ic('play')} Preview here</button><button type="button" class="btn" data-action="play-full">${ic('monitor')} Full-screen</button><button type="button" class="btn" data-action="play-reduced">Reduced-motion version</button></div></div>
      <div class="card tight"><div class="card-head">${ic('send')}<h3>Test gift delivery</h3></div>
        <div class="stack" style="--gap:10px">
          <select class="select" data-t="recipient" aria-label="Test recipient">${users.filter((u) => u.id !== store.user.id).map((u) => html`<option value="${u.id}">${u.displayName} (@${u.username})${u.online ? ' · online' : ''}</option>`)}</select>
          <input class="input" data-t="message" placeholder="Test message (optional)" maxlength="280">
          <label class="check"><span class="switch"><input type="checkbox" data-t="inventory"><span class="track"></span></span> Also add to recipient's inventory</label>
          <button type="button" class="btn gift" data-action="test-delivery" ${draft.id ? '' : 'disabled'}>${ic('gift')} Send test delivery (free)</button>
          ${draft.id ? '' : html`<small class="text-muted">Save the gift first to test deliveries.</small>`}
          <div data-delivery-result class="text-2" style="font-size:13px"></div></div></div>
      <div class="card tight"><div class="card-head">${ic('bell')}<h3>Test notification</h3></div>
        <div class="stack" style="--gap:10px">
          <select class="select" data-t="nrecipient" aria-label="Notification recipient"><option value="${store.user.id}">Myself</option>${users.filter((u) => u.id !== store.user.id).map((u) => html`<option value="${u.id}">${u.displayName}</option>`)}</select>
          <select class="select" data-t="ntype" aria-label="Notification type">${['gift', 'achievement', 'coins', 'like', 'comment', 'follow', 'system'].map((t) => html`<option>${t}</option>`)}</select>
          <input class="input" data-t="ntext" placeholder="Custom text (system type)" maxlength="200">
          <button type="button" class="btn" data-action="test-notification">${ic('bell')} Send test notification</button></div></div>
    </div></div>`;

  const DEVICES = [['t-land8', '8″ landscape · 962×601'], ['t-land11', '11″ landscape · 1280×800'], ['t-port11', '11″ portrait · 800×1280']];
  const devicesTab = () => html`<div class="stack">
    <div class="row wrap"><p class="text-2" style="margin:0;flex:1">Compare how the animation scales across tablet sizes and orientations, side by side.</p><button type="button" class="btn primary" data-action="play-devices">${ic('play')} Play on all</button></div>
    <div class="devices">${DEVICES.map(([k, label]) => html`<div class="device ${k}"><div class="frame"><div class="screen" data-device="${k}"><div class="fake-ui"><i style="width:40%"></i><i></i><i style="width:70%"></i></div></div></div><small class="text-muted">${ic('monitor')} ${label}</small></div>`)}</div></div>`;

  const drawEditor = () => {
    const ed = root.querySelector('[data-editor]');
    const bar = html`<div class="card lab-bar">${draft ? html`<img src="${artUrl()}" alt="" data-idle-art-bar>` : ic('flask')}
      <div class="who"><strong>${draft ? (draft.id ? draft.name : 'New gift') : 'No gift selected'}</strong><span class="text-muted">${draft ? html`${draft.category?.name ?? ''} · ${coin(14)} ${fmt(draft.price)} · ${gifts.length} gifts in the lab` : 'Pick a gift to start'}</span></div>
      <button class="btn primary" data-action="picker-open" data-testid="lab-choose">${ic('box')} Choose gift</button></div>`;
    if (!draft) { ed.innerHTML = String(html`${bar}<div class="card">${empty('flask', 'Select a gift to edit, or create a new one.')}</div>`); return; }
    ed.innerHTML = String(html`${bar}<div class="lab-editor">
      <div class="card">
        <div class="row wrap" style="margin-bottom:14px"><h2 style="margin:0">${draft.id ? draft.name : 'New gift'}</h2><span class="badge status-${draft.status}">${draft.status}</span><span class="badge test" data-dirty ${dirty ? '' : 'hidden'}>unsaved</span><span class="spacer"></span>
          ${canEdit ? html`${draft.id && draft.status !== 'published' ? html`<button class="btn sm green" data-action="publish">${ic('check')} Publish</button>` : ''}${draft.id && draft.status === 'published' ? html`<button class="btn sm danger" data-action="disable">Disable</button>` : ''}
          <button class="btn sm primary" data-action="save">${ic('check')} Save</button>${draft.id ? html`<button class="btn sm ghost" data-action="delete" aria-label="Delete gift">${ic('trash')}</button>` : ''}` : html`<span class="text-muted">Read-only (no gifts.manage permission)</span>`}</div>
        <div class="tabs" style="margin-bottom:16px">${[['details', 'Details'], ['art', 'Artwork'], ['anim', 'Animation'], ['test', 'Test & QA'], ['devices', 'Devices']].map(([k, l]) => html`<button class="tab ${tab === k ? 'active' : ''}" data-action="tab" data-tab="${k}">${l}</button>`)}</div>
        <div data-tab-body>${tab === 'details' ? detailsTab() : tab === 'art' ? artTab() : tab === 'anim' ? animTab() : tab === 'test' ? testTab() : devicesTab()}</div>
      </div>
      <aside class="card lab-preview">
        <div class="card-head">${ic('eye')}<h3>Live preview</h3><span class="spacer"></span><span class="badge">no coins</span></div>
        <div class="preview-stage" data-stage><div class="idle"><img data-idle-art src="${artUrl()}" alt=""></div></div>
        <div class="row wrap" style="margin-top:12px"><button class="btn primary" data-action="play-stage" style="flex:1">${ic('play')} Play</button><button class="btn" data-action="play-full" title="Full-screen preview">${ic('monitor')}</button><button class="btn" data-action="stop" title="Stop">${ic('x')}</button></div>
        <div class="param-row" style="margin-top:12px"><label>Preview speed multiplier<output data-ps-out>1×</output></label><input class="input" type="range" min="0.25" max="3" step="0.25" value="1" data-ps></div>
        <div class="row between" style="margin-top:12px;font-size:13px"><span>${rarityBadge(draft.rarity)}</span><span>${coin(14)} ${fmt(draft.price)}</span><span class="text-muted">${draft.animation.effects.length} effects</span></div>
      </aside></div>`);
    previewEngine = new NexusGiftEngine({ container: root.querySelector('[data-stage]'), reducedMotion: false, allowFullscreen: true });
  };

  const select = async (id) => {
    if (dirty && !(await confirmDialog({ title: 'Discard changes?', text: 'You have unsaved changes to this gift.', confirmLabel: 'Discard', danger: true }))) return false;
    const { gift } = await api.get(`/lab/gifts/${id}`);
    draft = clone(gift); dirty = false;
    history.replaceState(null, '', `#/lab/${id}`);
    picker(false);
    drawList(); drawEditor();
    return true;
  };

  const payload = () => ({
    name: draft.name, description: draft.description, price: draft.price, rarity: draft.rarity, categoryId: draft.category.id, status: draft.status,
    availability: draft.availability, stock: draft.stock, availableFrom: draft.availableFrom ? new Date(draft.availableFrom).toISOString() : null,
    availableUntil: draft.availableUntil ? new Date(draft.availableUntil).toISOString() : null, isMystery: draft.isMystery, mysteryPool: draft.mysteryPool,
    art: draft.art, animation: draft.animation, artworkUrl: draft.hasCustomArtwork ? draft.artworkUrl : null,
  });

  const save = async (extra = {}) => {
    const body = { ...payload(), ...extra };
    const { gift } = draft.id ? await api.patch(`/lab/gifts/${draft.id}`, body) : await api.post('/lab/gifts', body);
    draft = clone(gift); dirty = false; invalidateCatalog();
    history.replaceState(null, '', `#/lab/${gift.id}`);
    await loadList(); drawEditor();
    return gift;
  };

  const playStage = (overrides = {}) => {
    root.querySelector('[data-idle-art]')?.closest('.idle')?.setAttribute('hidden', '');
    const speed = Number(root.querySelector('[data-ps]')?.value ?? 1);
    return previewEngine.play(delivery(), { speed, ...overrides }).then(() => root.querySelector('[data-stage] .idle')?.removeAttribute('hidden'));
  };

  // ── Events ─────────────────────────────────────────────────────────
  root.addEventListener('input', (e) => {
    const t = e.target;
    if (!draft) return;
    if (t.dataset.ps !== undefined) { root.querySelector('[data-ps-out]').textContent = `${t.value}×`; return; }
    if (t.dataset.f) {
      const k = t.dataset.f;
      if (k === 'isMystery') return;
      if (k === 'categoryId') draft.category = { id: t.value };
      else if (k === 'price') draft.price = Number(t.value);
      else if (k === 'stock') draft.stock = t.value === '' ? null : Number(t.value);
      else draft[k] = t.value || (k.startsWith('available') ? null : '');
      markDirty();
    } else if (t.dataset.art) {
      draft.art[t.dataset.art] = t.type === 'checkbox' ? t.checked : t.value;
      markDirty();
      const p = root.querySelector('[data-art-prev]'); if (p) p.src = artUrl();
    } else if (t.dataset.anim) {
      draft.animation[t.dataset.anim] = t.type === 'range' ? Number(t.value) : t.value;
      const out = t.parentElement.querySelector('output'); if (out) out.textContent = t.dataset.anim === 'speed' ? `${t.value}×` : t.value;
      markDirty();
    } else if (t.dataset.ei !== undefined) {
      const eff = draft.animation.effects[Number(t.dataset.ei)];
      eff[t.dataset.k] = t.type === 'checkbox' ? t.checked : t.type === 'range' ? Number(t.value) : t.value;
      const out = t.parentElement.querySelector('output'); if (out) out.textContent = t.value;
      if (t.dataset.k === 'enabled') t.closest('.effect-item').classList.toggle('disabled', !t.checked);
      markDirty();
    }
  });
  root.addEventListener('change', async (e) => {
    const t = e.target;
    if (!draft) return;
    if (t.dataset.f === 'isMystery') { draft.isMystery = t.checked; markDirty(); drawEditor(); }
    if (t.dataset.f === 'rarity' || t.dataset.f === 'name') { const p = root.querySelector('[data-idle-art]'); if (p) p.src = artUrl(); }
    if (t.matches('[data-preset]') && t.value) { draft.animation = normalizeAnimation({ ...draft.animation, ...clone(PRESETS[t.value]), speed: draft.animation.speed }); markDirty(); drawEditor(); toastOk(`Preset "${t.value}" applied`); }
    if (t.matches('[data-upload]') && t.files[0]) {
      try { const { url } = await api.upload('gift', t.files[0]); draft.artworkUrl = url; draft.hasCustomArtwork = true; markDirty(); drawEditor(); toastOk('Artwork uploaded', 'Save the gift to keep it.'); } catch (err) { toastError(err); }
    }
  });

  onAction(root, {
    new: async () => {
      if (dirty && !(await confirmDialog({ title: 'Discard changes?', text: 'You have unsaved changes.', confirmLabel: 'Discard', danger: true }))) return;
      draft = blank(categories[0]?.id); dirty = true; tab = 'details'; picker(false); drawList(); drawEditor();
    },
    select: ({ id }) => select(id),
    lstatus: ({ s }) => { listFilter.status = s; drawList(); },
    tab: ({ tab: t }) => { tab = t; drawEditor(); },
    pool: ({ id }) => { draft.mysteryPool = draft.mysteryPool.includes(id) ? draft.mysteryPool.filter((x) => x !== id) : [...draft.mysteryPool, id]; markDirty(); drawEditor(); },
    artmode: ({ m }) => { draft.hasCustomArtwork = m === 'upload'; markDirty(); drawEditor(); },
    icon: ({ icon }) => { draft.art.icon = icon; markDirty(); drawEditor(); },
    'add-effect': () => { draft.animation.effects.push(normalizeEffect({ type: root.querySelector('[data-add]').value })); markDirty(); drawEditor(); },
    'remove-effect': ({ i }, _el, e) => { e.stopPropagation(); draft.animation.effects.splice(Number(i), 1); markDirty(); drawEditor(); },
    move: ({ i, d }, _el, e) => { e.stopPropagation(); const a = draft.animation.effects, x = Number(i), y = x + Number(d); [a[x], a[y]] = [a[y], a[x]]; markDirty(); drawEditor(); },
    collapse: ({ i }) => { const n = Number(i); collapsed.has(n) ? collapsed.delete(n) : collapsed.add(n); root.querySelectorAll('.effect-item')[n]?.classList.toggle('collapsed'); },
    solo: ({ i }, _el, e) => { e.stopPropagation(); const eff = draft.animation.effects[Number(i)]; previewEngine.play(delivery(), { animation: { ...draft.animation, effects: [{ ...eff, enabled: true, delay: 0 }] } }); },
    'picker-open': () => picker(true),
    'picker-close': () => picker(false),
    'play-stage': () => playStage(),
    'play-full': () => playDelivery(delivery()),
    'play-reduced': () => playDelivery(delivery(), { reducedMotion: true }),
    stop: () => { previewEngine?.stop(); deviceEngines.forEach((d) => d.stop()); },
    'play-devices': () => {
      deviceEngines.forEach((d) => d.stop());
      deviceEngines = DEVICES.map(([k]) => new NexusGiftEngine({ container: root.querySelector(`[data-device="${k}"]`), reducedMotion: false }));
      deviceEngines.forEach((d) => d.play(delivery()));
    },
    save: async (_d, btn) => { setBusy(btn, true); try { await save(); toastOk('Gift saved'); } catch (err) { setBusy(btn, false); throw err; } },
    publish: async () => { await save({ status: 'published' }); toastOk('Gift published', 'It is now available in the marketplace.'); },
    disable: async () => { await save({ status: 'disabled' }); toastOk('Gift disabled', 'It is hidden from the marketplace.'); },
    delete: async () => {
      if (!(await confirmDialog({ title: 'Delete gift', text: `Delete "${draft.name}"? Gifts with transaction history are disabled instead of deleted.`, confirmLabel: 'Delete', danger: true }))) return;
      const res = await api.del(`/lab/gifts/${draft.id}`);
      toastOk(res.deleted ? 'Gift deleted' : 'Gift disabled (has transaction history)');
      draft = null; dirty = false; invalidateCatalog(); await loadList(); drawEditor();
    },
    'test-delivery': async (_d, btn) => {
      setBusy(btn, true);
      try {
        const res = await api.post('/lab/test-delivery', { giftId: draft.id, recipientId: root.querySelector('[data-t="recipient"]').value, message: root.querySelector('[data-t="message"]').value, addToInventory: root.querySelector('[data-t="inventory"]').checked, animation: draft.animation });
        root.querySelector('[data-delivery-result]').innerHTML = String(html`✓ Delivered to <strong>${res.transaction.recipient.displayName}</strong> — ${res.liveConnections ? html`<span class="text-green">${res.liveConnections} live session(s) played the animation</span>` : 'recipient is offline (notification stored)'}. Transaction <span class="mono">${res.transaction.id}</span> (test, 0 coins).`);
        toastOk('Test delivery sent');
      } finally { setBusy(btn, false); }
    },
    'test-notification': async () => {
      await api.post('/lab/test-notification', { recipientId: root.querySelector('[data-t="nrecipient"]').value, type: root.querySelector('[data-t="ntype"]').value, text: root.querySelector('[data-t="ntext"]').value || undefined });
      toastOk('Test notification sent');
    },
  });

  await loadList();
  if (giftId) { try { await select(giftId); } catch { drawEditor(); } } else if (gifts[0]) await select(gifts[0].id); else drawEditor();
  return () => { previewEngine?.stop(); deviceEngines.forEach((d) => d.stop()); };
}
