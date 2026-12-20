// Artwork library: every uploaded original (never modified), exported renders, archive.
import { api } from '../api.js';
import { html, ic, onAction, empty, loader, toastOk, toastError, modal, timeAgo } from '../ui.js';
import { viewRoot } from './view-root.js';
import { newDoc, defaultLayer } from '/shared/project-schema.js';
import { assets } from '../../studio/assets.js';

const TABS = [['original', 'Uploads'], ['render', 'Exports'], ['archived', 'Archived']];
const fmtBytes = (n) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

export async function render(el) {
  const root = viewRoot(el);
  const st = { tab: 'original', q: '', sel: new Set() };
  let list = [];
  root.innerHTML = String(html`<div class="page-head"><div class="titles"><h1>Artwork</h1><p>Your original uploads are stored untouched — editing always works on copies, so they can never be overwritten.</p></div>
    <div class="row"><button class="btn primary" data-action="upload">${ic('upload')} Upload artwork</button></div></div>
    <div class="drop-zone big" data-drop>${ic('upload')}<p>Drop PNG, JPG, WebP or GIF files here, or tap “Upload artwork”. You can choose many at once.</p><div class="up-prog" data-prog hidden><div class="bar"><i data-bar></i></div><span data-msg></span></div></div>
    <div class="lib-bar"><div class="tabs">${TABS.map(([v, n]) => html`<button class="tab" data-action="tab" data-v="${v}">${n}</button>`)}</div>
      <input class="input" type="search" placeholder="Search artwork" data-q aria-label="Search artwork"><span class="spacer"></span><span class="muted" data-selinfo></span>
      <button class="btn" data-action="newgift" disabled>${ic('plus')} New gift from selected</button></div>
    <div data-grid>${loader()}</div>`);
  const grid = root.querySelector('[data-grid]');
  const draw = () => {
    root.querySelectorAll('[data-action=tab]').forEach((b) => b.classList.toggle('active', b.dataset.v === st.tab));
    root.querySelector('[data-action=newgift]').disabled = !st.sel.size;
    root.querySelector('[data-selinfo]').textContent = st.sel.size ? `${st.sel.size} selected` : '';
    grid.innerHTML = String(list.length ? html`<div class="art-grid lg">${list.map((a) => html`<div class="art-tile ${st.sel.has(a.id) ? 'sel' : ''}" data-id="${a.id}">
      <button class="art-img checker" data-action="toggle" data-id="${a.id}" aria-label="Select ${a.name}"><img src="${a.previewUrl ?? a.url}" alt="" loading="lazy"></button>
      <span title="${a.name}">${a.name}</span><small>${a.width}×${a.height} · ${a.ext.toUpperCase()}${a.frames > 1 ? ` · ${a.frames} frames` : ''} · ${fmtBytes(a.bytes)}</small>
      <div class="art-acts"><button class="icon-btn xs" data-action="info" data-id="${a.id}" aria-label="Details">${ic('info')}</button>
        <a class="icon-btn xs" href="${a.url}?download=1" aria-label="Download original">${ic('download')}</a>
        <button class="icon-btn xs" data-action="archive" data-id="${a.id}" aria-label="${a.archived ? 'Restore' : 'Archive'}">${ic(a.archived ? 'refresh' : 'folder')}</button></div></div>`)}</div>`
      : empty('image', st.tab === 'render' ? 'Exports you save to the library appear here.' : st.tab === 'archived' ? 'Nothing archived.' : 'No artwork yet — upload your first images.'));
  };
  const load = async () => {
    const qs = st.tab === 'archived' ? 'archived=1' : `kind=${st.tab}`;
    list = (await api.get(`/assets?${qs}&q=${encodeURIComponent(st.q)}`)).assets;
    draw();
  };
  await load().catch((e) => { grid.innerHTML = String(empty('info', e.message)); });
  async function upload(files) {
    files = [...files].filter((f) => /^image\/(png|jpe?g|webp|gif)$/.test(f.type));
    if (!files.length) { toastError(new Error('Choose PNG, JPG, WebP or GIF files.')); return; }
    const prog = root.querySelector('[data-prog]'), bar = root.querySelector('[data-bar]'), msg = root.querySelector('[data-msg]');
    prog.hidden = false; msg.textContent = `Uploading ${files.length} file${files.length > 1 ? 's' : ''}…`;
    try {
      const up = await assets.upload(files, { onProgress: (p) => { bar.style.width = `${Math.round(p * 100)}%`; } });
      msg.textContent = 'Making previews…';
      await Promise.all(up.map((a, i) => (a.previewUrl ? null : assets.makePreview(a, files[i]))));
      toastOk(`Uploaded ${up.length} file${up.length > 1 ? 's' : ''}`, up.skipped?.length ? `${up.skipped.length} skipped: ${up.skipped.map((s) => s.name ?? s.message).join(', ')}` : 'Originals are stored untouched.');
      st.tab = 'original';
      await load();
    } catch (e) { toastError(e); } finally { prog.hidden = true; bar.style.width = '0'; }
  }
  const drop = root.querySelector('[data-drop]');
  drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('on'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('on'));
  drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('on'); upload(e.dataTransfer.files); });
  let t;
  root.querySelector('[data-q]').addEventListener('input', (e) => { clearTimeout(t); t = setTimeout(() => { st.q = e.target.value; load().catch(toastError); }, 250); });
  onAction(root, {
    upload: () => { const inp = document.createElement('input'); inp.type = 'file'; inp.multiple = true; inp.accept = 'image/png,image/jpeg,image/webp,image/gif'; inp.onchange = () => upload(inp.files); inp.click(); },
    tab: (d) => { st.tab = d.v; st.sel.clear(); load().catch(toastError); },
    toggle: (d) => { st.sel.has(d.id) ? st.sel.delete(d.id) : st.sel.add(d.id); draw(); },
    archive: async (d) => { const a = list.find((x) => x.id === d.id); await api.patch(`/assets/${d.id}`, { archived: !a.archived }); toastOk(a.archived ? 'Restored' : 'Archived', a.archived ? '' : 'Archived artwork stays available to projects that use it.'); await load(); },
    info: async (d) => {
      const { asset: a, usage } = await api.get(`/assets/${d.id}`);
      const m = modal({ title: a.name, body: html`<div class="art-info"><div class="checker"><img src="${a.url}" alt=""></div><div>
        <p><strong>${a.width} × ${a.height}</strong> · ${a.mime} · ${fmtBytes(a.bytes)}${a.frames > 1 ? ` · ${a.frames} frames` : ''}</p><p class="muted">Uploaded ${timeAgo(a.createdAt)} · original, never modified</p>
        <label class="field"><span>Name</span><input class="input" value="${a.name}" data-name maxlength="120"></label>
        <p><strong>Used in</strong></p>${usage.length ? html`<ul class="plain">${usage.map((u) => html`<li><a href="#/editor/${u.projectId}">${u.name}</a></li>`)}</ul>` : html`<p class="muted">Not used in any project yet.</p>`}</div></div>`,
        foot: html`<a class="btn" href="${a.url}?download=1">${ic('download')} Download original</a><button class="btn primary" data-save>Save name</button>` });
      m.foot.querySelector('[data-save]').onclick = async () => { await api.patch(`/assets/${a.id}`, { name: m.body.querySelector('[data-name]').value }); m.close(); await load(); };
    },
    newgift: async () => {
      const chosen = list.filter((a) => st.sel.has(a.id));
      const big = chosen.reduce((m2, a) => Math.max(m2, a.width, a.height), 0);
      const S = big > 1400 ? 2048 : 1024;
      const doc = newDoc({ width: S, height: S });
      chosen.forEach((a, i) => { const fit = Math.min((S * 0.8) / a.width, (S * 0.8) / a.height, 1); doc.layers.push(defaultLayer('image', { name: a.name.replace(/\.[a-z0-9]+$/i, '').slice(0, 60), assetId: a.id, originalAssetId: a.id, x: S / 2 + i * 24, y: S / 2 + i * 24, width: Math.round(a.width * fit), height: Math.round(a.height * fit) })); });
      doc.meta.source = 'artwork';
      const name = chosen.length === 1 ? chosen[0].name.replace(/\.[a-z0-9]+$/i, '').slice(0, 60) : 'New gift';
      const { project } = await api.post('/projects', { name, doc, gift: { name } });
      location.hash = `#/editor/${project.id}`;
    },
  });
}
