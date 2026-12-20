// Shared studio helpers: create a new gift, open any gift in the editor (converting legacy catalog gifts),
// and the tiles used by Home and the Gift Library.
import { api } from './api.js';
import { html, ic, modal, toastError, setBusy, coin, fmt, timeAgo, rarityBadge } from './ui.js';
import { newDoc, defaultLayer, normalizeDoc } from '/shared/project-schema.js';
import { EFFECT_TYPES } from '/shared/effect-defs.js';
import { RARITY_META, normalizeRarity } from '/shared/rarity.js';
import { assets } from '../studio/assets.js';

export const SIZE_PRESETS = [
  ['1024x1024', 'Square gift', '1024 × 1024 — standard gift artwork'],
  ['2048x2048', 'Square HD', '2048 × 2048 — extra detail'],
  ['1080x1920', 'Full-screen portrait', '1080 × 1920 — full-screen entrances'],
  ['1920x1080', 'Full-screen landscape', '1920 × 1080 — banners and reveals'],
  ['512x512', 'Sticker', '512 × 512 — small and light'],
];

/** "New gift" dialog: size preset, optional artwork upload. Opens the editor. */
export function newGiftDialog({ files = null } = {}) {
  let picked = files ? [...files] : [];
  const m = modal({
    title: 'New gift',
    wide: true,
    body: html`<form class="newgift" data-f>
      <label class="field"><span>Gift name</span><input class="input" name="name" value="Untitled gift" maxlength="60" required></label>
      <div class="field"><span>Canvas</span><div class="size-grid">${SIZE_PRESETS.map(([v, n, d], i) => html`<label class="size-opt"><input type="radio" name="size" value="${v}" ${i === 0 ? 'checked' : ''}><span><strong>${n}</strong><small>${d}</small></span></label>`)}
        <label class="size-opt"><input type="radio" name="size" value="custom"><span><strong>Custom</strong><small><input class="input sm" type="number" name="cw" value="1200" min="64" max="4096" aria-label="Width"> × <input class="input sm" type="number" name="ch" value="1200" min="64" max="4096" aria-label="Height"></small></span></label></div></div>
      <div class="field"><span>Start from</span>
        <div class="drop-zone" data-drop><input type="file" multiple accept="image/png,image/jpeg,image/webp,image/gif" data-file hidden>
          ${ic('upload')}<p data-files>${picked.length ? `${picked.length} image${picked.length > 1 ? 's' : ''} ready` : 'Tap to choose artwork (PNG, JPG, WebP, GIF) — or start with a blank canvas'}</p></div></div>
    </form>`,
    foot: html`<button class="btn" data-no>Cancel</button><button class="btn primary" data-yes>${ic('plus')} Create & open editor</button>`,
  });
  const f = m.body.querySelector('[data-f]');
  const fileInp = m.body.querySelector('[data-file]');
  const label = m.body.querySelector('[data-files]');
  m.body.querySelector('[data-drop]').addEventListener('click', () => fileInp.click());
  fileInp.addEventListener('change', () => { picked = [...fileInp.files]; label.textContent = picked.length ? `${picked.length} image${picked.length > 1 ? 's' : ''} ready: ${picked.map((x) => x.name).join(', ')}` : 'Blank canvas'; if (picked.length === 1) f.name.value = picked[0].name.replace(/\.[a-z0-9]+$/i, '').slice(0, 60); });
  m.foot.querySelector('[data-no]').onclick = () => m.close();
  m.foot.querySelector('[data-yes]').onclick = async (e) => {
    const btn = e.currentTarget;
    setBusy(btn, true, 'Creating…');
    try {
      const fd = new FormData(f);
      let [w, h] = String(fd.get('size')).split('x').map(Number);
      if (fd.get('size') === 'custom') { w = Number(fd.get('cw')); h = Number(fd.get('ch')); }
      w = Math.max(64, Math.min(4096, Math.round(w || 1024))); h = Math.max(64, Math.min(4096, Math.round(h || 1024)));
      const doc = newDoc({ width: w, height: h });
      if (picked.length) {
        const list = await assets.upload(picked);
        list.forEach((a, i) => assets.makePreview(a, picked[i]));
        list.forEach((a, i) => {
          const fit = Math.min((w * 0.8) / a.width, (h * 0.8) / a.height, 1);
          doc.layers.push(defaultLayer('image', { name: a.name.replace(/\.[a-z0-9]+$/i, '').slice(0, 60) || 'Artwork', assetId: a.id, originalAssetId: a.id, x: w / 2 + i * 24, y: h / 2 + i * 24, width: Math.round(a.width * fit), height: Math.round(a.height * fit) }));
        });
        doc.meta.source = 'artwork';
      }
      const name = String(fd.get('name')).trim() || 'Untitled gift';
      const { project } = await api.post('/projects', { name, doc, gift: { name } });
      m.close();
      location.hash = `#/editor/${project.id}`;
    } catch (err) { toastError(err); setBusy(btn, false); }
  };
}

/** Open a catalog gift in the editor. Gifts without an editable source are converted from their artwork first. */
export async function openGift(g) {
  if (g.projectId) { location.hash = `#/editor/${g.projectId}`; return; }
  try {
    const { project } = await api.post(`/gifts/${g.id}/project`, {});
    location.hash = `#/editor/${project.id}`;
  } catch (e) {
    if (!e.details?.needsConversion) throw e;
    const doc = await legacyDoc(g);
    const { project } = await api.post(`/gifts/${g.id}/project`, { doc });
    location.hash = `#/editor/${project.id}`;
  }
}
/** Turn an older catalog gift (generated SVG or uploaded picture) into an editable layer document. */
async function legacyDoc(g) {
  const url = g.artworkUrl || `/art/gift/${g.id}.svg`;
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.src = url;
  await img.decode();
  const S = 1024;
  const c = document.createElement('canvas');
  c.width = S; c.height = S;
  const k = Math.min(S / (img.naturalWidth || S), S / (img.naturalHeight || S));
  const w = (img.naturalWidth || S) * k, h = (img.naturalHeight || S) * k;
  c.getContext('2d').drawImage(img, (S - w) / 2, (S - h) / 2, w, h);
  const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
  const [a] = await assets.upload([new File([blob], `${g.name}.png`, { type: 'image/png' })]);
  const doc = newDoc({ width: S, height: S });
  doc.layers.push(defaultLayer('image', { name: g.name, assetId: a.id, originalAssetId: a.id, x: S / 2, y: S / 2, width: S, height: S }));
  doc.meta.source = 'legacy';
  return normalizeDoc(doc, { effectTypes: EFFECT_TYPES });
}

export const statusBadge = (s) => html`<span class="badge solid st-${s}">${s}</span>`;
export function projectTile(p, { actions = true } = {}) {
  const g = p.gift;
  const r = normalizeRarity(g?.rarity ?? 'common');
  return html`<div class="ptile" data-project="${p.id}" style="--r:${RARITY_META[r].color}">
    <button class="ptile-art checker" data-action="open-project" data-id="${p.id}" aria-label="Open ${p.name}">${p.thumbnailUrl || g?.artworkUrl ? html`<img src="${p.thumbnailUrl || g.artworkUrl}" alt="" loading="lazy">` : ic('image')}</button>
    <div class="ptile-meta"><strong title="${p.name}">${p.name}</strong>
      <div class="ptile-row">${statusBadge(p.status)}${g ? rarityBadge(r) : ''}${g?.protected ? html`<span class="badge solid founders">Founders</span>` : ''}</div>
      <small class="muted">${g ? html`${coin(14)} ${fmt(g.price)} · ` : ''}${p.stats.layers} layers · ${timeAgo(p.updatedAt)}${p.unpublishedChanges && p.status === 'published' ? ' · unpublished edits' : ''}</small></div>
    ${actions ? html`<button class="icon-btn sm ptile-more" data-action="project-menu" data-id="${p.id}" aria-label="More actions for ${p.name}">${ic('dots')}</button>` : ''}
  </div>`;
}
export function giftTile(g) {
  const r = normalizeRarity(g.rarity);
  return html`<div class="ptile" style="--r:${RARITY_META[r].color}">
    <button class="ptile-art checker" data-action="open-gift" data-id="${g.id}" aria-label="Open ${g.name} in the editor"><img src="${g.thumbnailUrl || g.artworkUrl}" alt="" loading="lazy"></button>
    <div class="ptile-meta"><strong>${g.name}</strong><div class="ptile-row">${statusBadge(g.status)}${rarityBadge(r)}${g.protected ? html`<span class="badge solid founders">Founders</span>` : ''}</div>
      <small class="muted"><span class="nowrap">${coin(14)} ${fmt(g.price)}</span> · ${g.category?.name ?? ''}${!g.hasCreatorDoc && !g.projectId ? ' · will be converted to layers' : ''}</small></div>
  </div>`;
}

/** Actions menu for a project tile (Home and Gift Library). */
export async function projectMenu(anchor, p, { onChange } = {}) {
  const { menu, prompt } = await import('../studio/dialogs.js');
  const { confirmDialog, toastOk } = await import('./ui.js');
  const { auth } = await import('./api.js');
  const { download, safeName } = await import('../studio/export.js');
  const draft = p.status === 'draft';
  menu(anchor, [
    ['Open in editor', 'edit', () => { location.hash = `#/editor/${p.id}`; }],
    ['Duplicate', 'copy', async () => { const { project } = await api.post(`/projects/${p.id}/duplicate`); toastOk('Duplicated', project.name); onChange?.(); }],
    ['Rename', 'edit', async () => { const name = await prompt({ title: 'Rename project', label: 'Name', value: p.name }); if (name) { await api.patch(`/projects/${p.id}`, { name }); onChange?.(); } }],
    ['Download project file', 'download', async () => { const res = await fetch(`/api/projects/${p.id}/package`, { headers: { Authorization: `Bearer ${auth.token}` } }); if (!res.ok) throw new Error('Could not build the project file.'); download(await res.blob(), `${safeName(p.name)}.snxproj`); }],
    ['Test in the Testing Lab', 'test', () => { location.hash = `#/testlab?gift=${p.gift?.id ?? ''}`; }, !p.gift],
    null,
    p.status === 'archived'
      ? ['Restore from archive', 'refresh', async () => { await api.patch(`/projects/${p.id}/gift`, { status: 'draft' }); toastOk('Restored as a draft'); onChange?.(); }]
      : draft
        ? ['Delete draft', 'trash', async () => { if (!(await confirmDialog({ title: `Delete “${p.name}”?`, text: 'The draft and its versions are deleted. Uploaded artwork stays in your Artwork library.', confirmLabel: 'Delete', danger: true }))) return; const r = await api.del(`/projects/${p.id}`); toastOk(r.deleted ? 'Draft deleted' : 'Archived', r.message ?? ''); onChange?.(); }, p.gift?.protected]
        : ['Archive', 'folder', async () => { if (!(await confirmDialog({ title: `Archive “${p.name}”?`, text: 'It leaves the catalog but nothing is deleted; restore it any time.', confirmLabel: 'Archive' }))) return; await api.patch(`/projects/${p.id}/gift`, { status: 'archived' }); toastOk('Archived'); onChange?.(); }, p.gift?.protected],
  ]);
}

/** Import a .snxproj package. */
export function importProject() {
  const inp = document.createElement('input');
  inp.type = 'file'; inp.accept = '.snxproj,application/zip';
  inp.onchange = async () => {
    const f = inp.files[0];
    if (!f) return;
    try {
      const fd = new FormData();
      fd.append('file', f);
      const { project } = await api.post('/projects/import', fd);
      location.hash = `#/editor/${project.id}`;
    } catch (e) { toastError(e); }
  };
  inp.click();
}
