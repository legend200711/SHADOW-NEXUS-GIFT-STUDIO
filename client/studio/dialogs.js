// Editor dialogs: export, publish, full preview, versions, artwork picker, background removal, menus.
import { api, auth } from '../js/api.js';
import { html, ic, modal, toast, toastOk, toastError, confirmDialog, timeAgo, setBusy } from '../js/ui.js';
import { store } from '../js/store.js';
import { newDoc, defaultLayer, reidLayer, walkLayers, collectAssetIds, normalizeDoc } from '/shared/project-schema.js';
import { makeEffect, EFFECT_TYPES } from '/shared/effect-defs.js';
import { RARITIES, RARITY_META } from '/shared/rarity.js';
import { recolorDoc } from '/shared/recolor.js';
import { createRenderer, renderToCanvas } from './renderer.js';
import { assets } from './assets.js';
import { exportPNG, exportGIF, exportWebP, exportMP4, frameTimes, exportSize, download, safeName } from './export.js';

export const error = toastError;
const fmtBytes = (n) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

export function sheet({ title, body, foot = '', onClose }) { return modal({ title, body, foot, wide: true, onClose }); }

export function prompt({ title, label, value = '', confirmLabel = 'Save' }) {
  return new Promise((resolve) => {
    let done = false;
    const m = modal({ title, body: html`<label class="field"><span>${label}</span><input data-v value="${value}" maxlength="80"></label>`, foot: html`<button class="btn" data-no>Cancel</button><button class="btn primary" data-yes>${confirmLabel}</button>`, onClose: () => { if (!done) resolve(null); } });
    const inp = m.body.querySelector('[data-v]');
    const ok = () => { done = true; const v = inp.value.trim(); m.close(); resolve(v || null); };
    m.foot.querySelector('[data-no]').onclick = () => m.close();
    m.foot.querySelector('[data-yes]').onclick = ok;
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') ok(); });
    setTimeout(() => { inp.focus(); inp.select(); }, 60);
  });
}

/** Floating menu anchored to a button. items: [label, icon, fn] or null for a divider. */
export function menu(anchor, items) {
  document.querySelector('.pop-menu')?.remove();
  const m = document.createElement('div');
  m.className = 'pop-menu';
  m.innerHTML = String(html`${items.map((it, i) => (it ? html`<button data-i="${i}" ${it[3] ? 'disabled' : ''}>${ic(it[1])}<span>${it[0]}</span></button>` : html`<hr>`))}`);
  document.body.appendChild(m);
  const r = anchor.getBoundingClientRect();
  const mw = m.offsetWidth, mh = m.offsetHeight;
  m.style.left = `${Math.max(8, Math.min(innerWidth - mw - 8, r.right - mw))}px`;
  m.style.top = `${r.bottom + mh + 8 > innerHeight ? Math.max(8, r.top - mh - 6) : r.bottom + 6}px`;
  const close = () => { m.remove(); document.removeEventListener('pointerdown', away, true); };
  const away = (e) => { if (!m.contains(e.target)) close(); };
  setTimeout(() => document.addEventListener('pointerdown', away, true), 0);
  m.addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (!b) return; close(); Promise.resolve(items[b.dataset.i][2]()).catch(toastError); });
  return close;
}

export function pickFiles(E) {
  const inp = document.createElement('input');
  inp.type = 'file'; inp.multiple = true;
  inp.accept = 'image/png,image/jpeg,image/webp,image/gif,.png,.jpg,.jpeg,.webp,.gif';
  inp.onchange = () => { if (inp.files.length) E.importFiles(inp.files).catch(toastError); };
  inp.click();
}

export function addLayerMenu(E, anchor) {
  const D = E.doc;
  menu(anchor, [
    ['Upload images…', 'upload', () => pickFiles(E)],
    ['From artwork library…', 'image', () => artworkPicker(E, { onPick: (list) => E.addLayers(list.map((a, i) => E.imageLayerFor(a, i))) })],
    null,
    ['Text', 't_text', () => { const l = defaultLayer('text', { x: D.width / 2, y: D.height / 2 }); l.text.value = 'Your text'; l.text.size = Math.round(Math.min(D.width, D.height) / 10); E.syncTextSize(l); E.addLayers([l]); E.setTool('text'); }],
    ['Shape', 't_shapes', () => { const s = Math.min(D.width, D.height) * 0.4; E.addLayers([defaultLayer('shape', { name: 'Rectangle', x: D.width / 2, y: D.height / 2, width: s, height: s, shape: { fill: { type: 'solid', color: E.state.color } } })]); }],
    ['Paint layer', 't_brush', () => { const c = document.createElement('canvas'); c.width = D.width; c.height = D.height; E.addLayers([defaultLayer('raster', { name: 'Paint', assetId: assets.putCanvas(c), x: D.width / 2, y: D.height / 2, width: D.width, height: D.height })]); E.setTool('brush'); }],
    ['Empty group', 'folder', () => E.addLayers([defaultLayer('group', { name: 'Group', x: D.width / 2, y: D.height / 2 })])],
    null,
    ['Import layers from another project…', 'import', () => importLayers(E)],
  ]);
}

// ── artwork library picker ────────────────────────────────────────────
export function artworkPicker(E, { title = 'Artwork library', multiple = true, onPick }) {
  const chosen = new Set();
  const m = sheet({
    title,
    body: html`<div class="picker-top"><input type="search" placeholder="Search artwork" data-q aria-label="Search artwork"><button class="btn" data-up>${ic('upload')} Upload</button></div><div class="art-grid" data-grid><div class="loader"></div></div>`,
    foot: html`<span class="muted" data-count></span><button class="btn" data-no>Cancel</button><button class="btn primary" data-yes disabled>Use artwork</button>`,
  });
  const grid = m.body.querySelector('[data-grid]');
  let list = [];
  const draw = () => {
    grid.innerHTML = list.length ? String(html`${list.map((a) => html`<button class="art-tile ${chosen.has(a.id) ? 'sel' : ''}" data-id="${a.id}"><img src="${a.previewUrl ?? a.url}" alt="" loading="lazy"><span>${a.name}</span><small>${a.width}×${a.height}${a.frames > 1 ? ` · ${a.frames}f` : ''}</small></button>`)}`) : String(html`<div class="empty">${ic('image')}<p>No artwork yet — upload PNG, JPG, WebP or GIF files.</p></div>`);
    m.foot.querySelector('[data-yes]').disabled = !chosen.size;
    m.foot.querySelector('[data-count]').textContent = chosen.size ? `${chosen.size} selected` : '';
  };
  const load = async (q = '') => { list = (await api.get(`/assets?q=${encodeURIComponent(q)}`)).assets; draw(); };
  load().catch(toastError);
  let t;
  m.body.querySelector('[data-q]').addEventListener('input', (e) => { clearTimeout(t); t = setTimeout(() => load(e.target.value), 250); });
  m.body.querySelector('[data-up]').onclick = () => {
    const inp = document.createElement('input');
    inp.type = 'file'; inp.multiple = true; inp.accept = 'image/png,image/jpeg,image/webp,image/gif';
    inp.onchange = async () => {
      const files = [...inp.files];
      const up = await assets.upload(files).catch(toastError);
      if (!up) return;
      up.forEach((a, i) => assets.makePreview(a, files[i]));
      up.forEach((a) => chosen.add(a.id));
      await load();
    };
    inp.click();
  };
  grid.addEventListener('click', (e) => {
    const b = e.target.closest('[data-id]');
    if (!b) return;
    if (!multiple) chosen.clear();
    chosen.has(b.dataset.id) ? chosen.delete(b.dataset.id) : chosen.add(b.dataset.id);
    draw();
  });
  m.foot.querySelector('[data-no]').onclick = () => m.close();
  m.foot.querySelector('[data-yes]').onclick = () => { const picked = list.filter((a) => chosen.has(a.id)); m.close(); onPick(picked); };
  void E;
}

// ── import layers from another project ────────────────────────────────
async function importLayers(E) {
  const { projects } = await api.get('/projects');
  const others = projects.filter((p) => p.id !== E.project.id && p.kind !== '3d');
  const m = sheet({ title: 'Import layers from another project', body: others.length ? html`<div class="proj-pick">${others.map((p) => html`<button class="proj-tile" data-id="${p.id}">${p.thumbnailUrl ? html`<img src="${p.thumbnailUrl}" alt="">` : html`<span class="ph-img">${ic('image')}</span>`}<strong>${p.name}</strong><small>${p.stats.layers} layers</small></button>`)}</div>` : html`<p class="muted">You have no other projects yet.</p>` });
  m.body.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-id]');
    if (!b) return;
    const { project } = await api.get(`/projects/${b.dataset.id}`);
    const doc = project.doc;
    m.setBody(html`<p>Choose layers from <strong>${project.name}</strong>. Their animation comes along.</p>
      <div class="imp-list">${[...doc.layers].reverse().map((l) => html`<label class="ctl-chk"><input type="checkbox" value="${l.id}" checked><span>${l.name} <small class="muted">(${l.type})</small></span></label>`)}</div>
      <div class="btnrow"><button class="btn primary" data-go>Import selected</button></div>`);
    m.body.querySelector('[data-go]').onclick = async () => {
      const ids = new Set([...m.body.querySelectorAll('input:checked')].map((x) => x.value));
      const layers = [], tracks = [];
      for (const l of doc.layers.filter((x) => ids.has(x.id))) {
        const { layer, idMap } = reidLayer(l);
        layers.push(layer);
        for (const t of doc.animation.tracks) if (idMap[t.target]) tracks.push({ ...t, id: `tr_${Math.random().toString(36).slice(2, 10)}`, target: idMap[t.target] });
      }
      const kx = E.doc.width / doc.width;
      for (const l of layers) { l.x *= kx; l.y *= kx; l.scaleX *= kx; l.scaleY *= kx; }
      await assets.loadAll(collectAssetIds({ layers }));
      E.addLayers(layers);
      if (tracks.length) E.edit((d) => { d.animation.tracks.push(...tracks.map((t) => ({ ...t, keys: t.keys.map((k) => (t.prop === 'x' || t.prop === 'y' ? { ...k, v: k.v * kx } : k)) }))); });
      m.close();
      toastOk(`Imported ${layers.length} layer${layers.length > 1 ? 's' : ''}`);
    };
  });
}

// ── background removal ────────────────────────────────────────────────
export async function removeBackground(E, layer) {
  if (!layer) return;
  const e = await assets.load(layer.assetId);
  const cr = layer.crop ?? { x: 0, y: 0, w: 1, h: 1 };
  const scale = Math.min(1, 2048 / Math.max(e.w * cr.w, e.h * cr.h));
  const src = document.createElement('canvas');
  src.width = Math.round(e.w * cr.w * scale); src.height = Math.round(e.h * cr.h * scale);
  src.getContext('2d').drawImage(e.img, cr.x * e.w, cr.y * e.h, cr.w * e.w, cr.h * e.h, 0, 0, src.width, src.height);
  const orig = src.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, src.width, src.height);
  const st = { mode: 'edges', tol: 22, feather: 1.5, key: null, choke: 0 };
  const m = sheet({
    title: 'Remove background',
    body: html`<div class="rbg">
      <div class="rbg-prev checker"><canvas data-out></canvas></div>
      <div class="rbg-ctl">
        <div class="seg sm full"><button data-mode="edges" class="active">Auto (from edges)</button><button data-mode="color">Pick a color</button></div>
        <p class="hint" data-hint>Removes the background color connected to the image edges — best for artwork on a plain or studio background.</p>
        <label class="ctl"><span class="ctl-l">Tolerance</span><input type="range" min="1" max="120" value="${st.tol}" data-k="tol"><output>${st.tol}</output></label>
        <label class="ctl"><span class="ctl-l">Soft edge</span><input type="range" min="0" max="6" step="0.5" value="${st.feather}" data-k="feather"><output>${st.feather}</output></label>
        <label class="ctl"><span class="ctl-l">Shrink edge</span><input type="range" min="0" max="4" step="1" value="0" data-k="choke"><output>0</output></label>
        <p class="hint">Your original upload is kept untouched. The result becomes a new paint layer, and “Restore original” brings the original back.</p>
      </div></div>`,
    foot: html`<button class="btn" data-no>Cancel</button><button class="btn primary" data-yes>Apply</button>`,
  });
  const out = m.body.querySelector('[data-out]');
  out.width = src.width; out.height = src.height;
  const ox = out.getContext('2d');
  let result = null;
  const run = () => {
    const W = src.width, H = src.height, d = orig.data;
    const mask = new Float32Array(W * H).fill(1);
    const tl = st.tol * 2.2;
    const dist = (i, c) => Math.max(Math.abs(d[i] - c[0]), Math.abs(d[i + 1] - c[1]), Math.abs(d[i + 2] - c[2]));
    if (st.mode === 'color' && st.key) {
      for (let p = 0; p < W * H; p++) { const dd = dist(p * 4, st.key); if (dd <= tl) mask[p] = 0; else if (dd <= tl * 1.5) mask[p] = (dd - tl) / (tl * 0.5); }
    } else {
      // flood from every edge pixel whose color matches the dominant edge colors
      const seen = new Uint8Array(W * H), stack = [];
      const edge = [];
      for (let x = 0; x < W; x++) edge.push(x, (H - 1) * W + x);
      for (let y = 0; y < H; y++) edge.push(y * W, y * W + W - 1);
      for (const p of edge) {
        if (seen[p] || d[p * 4 + 3] < 10) { seen[p] = 1; mask[p] = 0; continue; }
        const ref = [d[p * 4], d[p * 4 + 1], d[p * 4 + 2]];
        stack.push(p);
        seen[p] = 1;
        while (stack.length) {
          const q = stack.pop();
          mask[q] = 0;
          const x = q % W, y = (q - x) / W;
          for (const n of [x > 0 ? q - 1 : -1, x < W - 1 ? q + 1 : -1, y > 0 ? q - W : -1, y < H - 1 ? q + W : -1]) {
            if (n < 0 || seen[n]) continue;
            const dd = dist(n * 4, ref);
            if (dd <= tl || d[n * 4 + 3] < 10) { seen[n] = 1; stack.push(n); }
            else if (dd <= tl * 1.6) { mask[n] = Math.min(mask[n], (dd - tl) / (tl * 0.6)); }
          }
        }
      }
    }
    // shrink edge (erode) and soften (box blur on the mask)
    let mk2 = mask;
    for (let k = 0; k < st.choke; k++) {
      const n2 = new Float32Array(mk2);
      for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const p = y * W + x; n2[p] = Math.min(mk2[p], mk2[p - 1], mk2[p + 1], mk2[p - W], mk2[p + W]); }
      mk2 = n2;
    }
    if (st.feather > 0) {
      const r = Math.round(st.feather), tmp = new Float32Array(W * H), o2 = new Float32Array(W * H);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let s = 0, n = 0; for (let k = -r; k <= r; k++) { const xx = x + k; if (xx >= 0 && xx < W) { s += mk2[y * W + xx]; n++; } } tmp[y * W + x] = s / n; }
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let s = 0, n = 0; for (let k = -r; k <= r; k++) { const yy = y + k; if (yy >= 0 && yy < H) { s += tmp[yy * W + x]; n++; } } o2[y * W + x] = s / n; }
      mk2 = o2;
    }
    const img = new ImageData(new Uint8ClampedArray(d), W, H);
    for (let p = 0; p < W * H; p++) img.data[p * 4 + 3] = Math.round(img.data[p * 4 + 3] * Math.max(0, Math.min(1, mk2[p])));
    ox.putImageData(img, 0, 0);
    result = img;
  };
  run();
  let timer;
  const rerun = () => { clearTimeout(timer); timer = setTimeout(run, 60); };
  m.body.querySelectorAll('[data-k]').forEach((i) => i.addEventListener('input', () => { st[i.dataset.k] = Number(i.value); i.nextElementSibling.textContent = i.value; rerun(); }));
  m.body.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => {
    st.mode = b.dataset.mode;
    m.body.querySelectorAll('[data-mode]').forEach((x) => x.classList.toggle('active', x === b));
    m.body.querySelector('[data-hint]').textContent = st.mode === 'color' ? 'Tap the preview on the color you want to remove.' : 'Removes the background color connected to the image edges — best for artwork on a plain or studio background.';
    if (st.mode === 'color' && !st.key) { const p = 0; st.key = [orig.data[p], orig.data[p + 1], orig.data[p + 2]]; }
    rerun();
  }));
  out.addEventListener('click', (ev) => {
    if (st.mode !== 'color') return;
    const r = out.getBoundingClientRect();
    const x = Math.floor(((ev.clientX - r.left) / r.width) * out.width), y = Math.floor(((ev.clientY - r.top) / r.height) * out.height);
    const p = (y * out.width + x) * 4;
    st.key = [orig.data[p], orig.data[p + 1], orig.data[p + 2]];
    rerun();
  });
  m.foot.querySelector('[data-no]').onclick = () => m.close();
  m.foot.querySelector('[data-yes]').onclick = () => {
    const c = document.createElement('canvas');
    c.width = result.width; c.height = result.height;
    c.getContext('2d').putImageData(result, 0, 0);
    const id = assets.putCanvas(c);
    E.edit(() => {
      const t = E.find(layer.id).layer;
      if (t.type === 'image') { t.originalAssetId = t.originalAssetId ?? t.assetId; t.type = 'raster'; delete t.crop; delete t.frameMode; }
      t.assetId = id;
    });
    m.close();
    toastOk('Background removed', 'The original upload is untouched.');
  };
}

// ── effect thumbnails (for the effect picker and library) ─────────────
let thumbRenderer = null;
export function effectDemoDoc(type, w = 240, h = 180, params = {}) {
  const doc = newDoc({ width: w, height: h, background: { type: 'color', color: '#070b16' } });
  doc.layers.push(defaultLayer('shape', { name: 'Gift', x: w / 2, y: h / 2 + 6, width: h * 0.42, height: h * 0.42, shape: { kind: 'path', preset: 'gem', d: 'M24 0H76L100 30 50 90 0 30Z', vb: [100, 90], fill: { type: 'linear', color: '#8fe8ff', color2: '#1f6bff', angle: 90 } } }));
  doc.animation.duration = 2400;
  doc.animation.effects.push(makeEffect(type, { seed: 7, params }));
  return normalizeDoc(doc, { effectTypes: EFFECT_TYPES });
}
export function effectThumbs(root, t = 900) {
  thumbRenderer ??= createRenderer({});
  root.querySelectorAll('canvas[data-prev]').forEach((c) => {
    const doc = effectDemoDoc(c.dataset.prev, c.width, c.height);
    thumbRenderer.render(c.getContext('2d'), doc, t, { scale: 1, quality: 0.6 });
  });
}

// ── full preview ──────────────────────────────────────────────────────
export function previewDialog(E) {
  const doc = E.doc;
  let bg = 'dark', raf = 0, t0 = performance.now(), paused = E.state.reducedMotion;
  const m = modal({
    title: 'Preview', wide: true,
    body: html`<div class="pv-stage bg-dark" data-stage><canvas data-c></canvas></div>
      <div class="btnrow"><button class="btn sm" data-pp>${ic(paused ? 'play' : 'pause')} <span>${paused ? 'Play' : 'Pause'}</span></button>
      <div class="seg sm"><button data-bg="dark" class="active">Dark</button><button data-bg="light">Light</button><button data-bg="checker">Transparent</button><button data-bg="chat">In chat</button></div>
      <span class="muted">${doc.width} × ${doc.height} · ${(doc.animation.duration / 1000).toFixed(1)} s · ${doc.animation.loop ? 'loops' : 'plays once'}</span></div>`,
    onClose: () => cancelAnimationFrame(raf),
  });
  const c = m.body.querySelector('[data-c]'), stage = m.body.querySelector('[data-stage]');
  const size = Math.min(620, innerHeight - 260);
  const k = Math.min(size / doc.width, size / doc.height);
  const dpr = Math.min(2, devicePixelRatio || 1);
  c.width = Math.round(doc.width * k * dpr); c.height = Math.round(doc.height * k * dpr);
  c.style.width = `${doc.width * k}px`; c.style.height = `${doc.height * k}px`;
  const ctx = c.getContext('2d');
  const draw = () => {
    const el = paused ? E.state.time : (performance.now() - t0) * doc.animation.speed;
    const t = doc.animation.loop ? el % doc.animation.duration : Math.min(el, doc.animation.duration);
    E.renderer.render(ctx, doc, t, { scale: c.width / doc.width, background: bg === 'checker' ? false : true });
    if (!paused) raf = requestAnimationFrame(draw);
  };
  draw();
  m.body.querySelector('[data-pp]').onclick = (e) => { paused = !paused; t0 = performance.now(); e.currentTarget.innerHTML = String(html`${ic(paused ? 'play' : 'pause')} <span>${paused ? 'Play' : 'Pause'}</span>`); if (!paused) draw(); };
  m.body.querySelectorAll('[data-bg]').forEach((b) => b.addEventListener('click', () => { bg = b.dataset.bg; stage.className = `pv-stage bg-${bg}`; m.body.querySelectorAll('[data-bg]').forEach((x) => x.classList.toggle('active', x === b)); if (paused) draw(); }));
}

// ── export ────────────────────────────────────────────────────────────
export function exportDialog(E) {
  const doc = E.doc;
  const maxW = Math.min(4096, Math.max(doc.width, 256) * 2);
  const st = { format: 'gif', width: Math.min(512, doc.width), transparent: doc.background.type === 'transparent', fps: Math.min(doc.animation.fps, 24), duration: doc.animation.duration, colors: 256, quality: 0.85, time: Math.round(doc.animation.duration * doc.animation.poster), saveToLibrary: false };
  let result = null, abort = null;
  const FORMATS = [['png', 'PNG', 'Still image, full transparency'], ['gif', 'Animated GIF', 'Plays everywhere · 256 colors'], ['webp', 'Animated WebP', 'Smaller, full transparency'], ['mp4', 'MP4 video', 'Preview video (no transparency)'], ['project', 'Project file', 'Editable .snxproj with original artwork']];
  const m = modal({ title: 'Export gift', wide: true, body: '', foot: html`<span class="muted" data-info></span><button class="btn" data-no>Close</button><button class="btn" data-lib disabled>${ic('folder')} Save to library</button><button class="btn" data-render>${ic('play')} Render preview</button><button class="btn primary" data-dl disabled>${ic('download')} Download</button>`, onClose: () => abort?.abort() });
  const drawBody = () => {
    const animated = ['gif', 'webp', 'mp4'].includes(st.format);
    const { w, h } = exportSize(doc, st.width);
    const frames = animated ? frameTimes(doc, { fps: st.fps, duration: st.duration }).length : 1;
    m.setBody(html`<div class="exp">
      <div class="exp-l">
        <div class="fmt-grid">${FORMATS.map(([id, n, d]) => html`<button class="fmt ${st.format === id ? 'active' : ''}" data-fmt="${id}"><strong>${n}</strong><small>${d}</small></button>`)}</div>
        ${st.format === 'project' ? html`<p class="hint">Downloads the editable project: every layer, the animation and effects, plus your <strong>original uploaded artwork</strong> stored separately from edited pixels. Open it again with <em>Gift Library → Import project</em>.</p>` : html`
          <label class="ctl"><span class="ctl-l">Size</span><input type="range" min="64" max="${maxW}" step="8" value="${st.width}" data-k="width"><output>${w} × ${h}</output></label>
          <div class="seg sm">${[128, 256, 512, 1024, 2048].filter((v) => v <= maxW).map((v) => html`<button data-w="${v}" class="${st.width === v ? 'active' : ''}">${v}</button>`)}</div>
          ${st.format !== 'mp4' ? html`<label class="ctl-chk"><input type="checkbox" data-k="transparent" ${st.transparent ? 'checked' : ''}><span>Transparent background</span></label>` : html`<p class="hint">MP4 has no transparency; the canvas background (or dark blue) fills it.</p>`}
          ${animated ? html`
            <label class="ctl"><span class="ctl-l">Frame rate</span><select data-k="fps">${[10, 12, 15, 20, 24, 30, 60].map((v) => html`<option ${v === st.fps ? 'selected' : ''}>${v}</option>`)}</select></label>
            <label class="ctl"><span class="ctl-l">Duration</span><input type="number" min="0.2" max="30" step="0.1" value="${(st.duration / 1000).toFixed(1)}" data-k="duration"> s</label>
            ${st.format === 'gif' ? html`<label class="ctl"><span class="ctl-l">Colors (size)</span><select data-k="colors">${[[256, '256 – best'], [128, '128 – smaller'], [64, '64 – smallest']].map(([v, n]) => html`<option value="${v}" ${v === st.colors ? 'selected' : ''}>${n}</option>`)}</select></label>` : html`<label class="ctl"><span class="ctl-l">Quality (size)</span><input type="range" min="0.4" max="1" step="0.05" value="${st.quality}" data-k="quality"><output>${Math.round(st.quality * 100)}%</output></label>`}
            <p class="hint">${frames} frames.</p>` : html`<label class="ctl"><span class="ctl-l">Frame at</span><input type="range" min="0" max="${doc.animation.duration}" step="10" value="${st.time}" data-k="time"><output>${(st.time / 1000).toFixed(2)} s</output></label>`}`}
      </div>
      <div class="exp-r"><div class="exp-prev checker" data-prev>${st.format === 'project' ? html`<div class="empty">${ic('folder')}<p>Project file</p></div>` : html`<div class="empty">${ic('play')}<p>Tap “Render preview” to see the exact export and its file size.</p></div>`}</div><div class="exp-prog" data-prog hidden><div class="bar"><i data-bar></i></div><span data-msg></span><button class="btn sm" data-cancel>Cancel</button></div></div>
    </div>`);
    result = null;
    m.foot.querySelector('[data-dl]').disabled = st.format !== 'project';
    m.foot.querySelector('[data-lib]').disabled = true;
    m.foot.querySelector('[data-render]').hidden = st.format === 'project';
    m.foot.querySelector('[data-info]').textContent = '';
  };
  drawBody();
  m.body.addEventListener('click', (e) => {
    const f = e.target.closest('[data-fmt]');
    if (f) { st.format = f.dataset.fmt; if (st.format === 'mp4') st.width = Math.min(st.width, 1080); drawBody(); return; }
    const w = e.target.closest('[data-w]');
    if (w) { st.width = Number(w.dataset.w); drawBody(); }
    if (e.target.closest('[data-cancel]')) abort?.abort();
  });
  m.body.addEventListener('change', (e) => {
    const k = e.target.dataset.k;
    if (!k) return;
    st[k] = e.target.type === 'checkbox' ? e.target.checked : k === 'duration' ? Math.round(Number(e.target.value) * 1000) : Number(e.target.value);
    drawBody();
  });
  m.body.addEventListener('input', (e) => {
    const k = e.target.dataset.k;
    if (k === 'width') { st.width = Number(e.target.value); const s = exportSize(doc, st.width); e.target.nextElementSibling.textContent = `${s.w} × ${s.h}`; }
    if (k === 'quality') { st.quality = Number(e.target.value); e.target.nextElementSibling.textContent = `${Math.round(st.quality * 100)}%`; }
    if (k === 'time') { st.time = Number(e.target.value); e.target.nextElementSibling.textContent = `${(st.time / 1000).toFixed(2)} s`; }
  });
  const ext = { png: 'png', gif: 'gif', webp: 'webp', mp4: 'mp4' };
  async function render() {
    const prog = m.body.querySelector('[data-prog]'), bar = m.body.querySelector('[data-bar]'), msg = m.body.querySelector('[data-msg]');
    prog.hidden = false;
    abort = new AbortController();
    const onProgress = (p, text) => { bar.style.width = `${Math.round(p * 100)}%`; msg.textContent = text ?? ''; };
    const btn = m.foot.querySelector('[data-render]');
    setBusy(btn, true, 'Rendering…');
    const started = performance.now();
    try {
      const renderer = createRenderer({});
      await assets.loadAll(collectAssetIds(doc));
      const opts = { width: st.width, fps: st.fps, duration: st.duration, transparent: st.transparent, colors: st.colors, quality: st.quality, onProgress, signal: abort.signal, time: st.time, loop: doc.animation.loop };
      const blob = st.format === 'png' ? await exportPNG(renderer, doc, opts) : st.format === 'gif' ? await exportGIF(renderer, doc, opts) : st.format === 'webp' ? await exportWebP(renderer, doc, opts) : await exportMP4(renderer, doc, opts);
      renderer.dispose();
      const realExt = blob.type === 'video/webm' ? 'webm' : ext[st.format];
      result = { blob, name: `${safeName(E.project.name)}-${exportSize(doc, st.width).w}.${realExt}` };
      const url = URL.createObjectURL(blob);
      const prev = m.body.querySelector('[data-prev]');
      prev.innerHTML = st.format === 'mp4' ? String(html`<video src="${url}" autoplay loop muted playsinline controls></video>`) : String(html`<img src="${url}" alt="Export preview">`);
      m.foot.querySelector('[data-info]').textContent = `${result.name} · ${fmtBytes(blob.size)} · ${((performance.now() - started) / 1000).toFixed(1)} s${blob.type === 'video/webm' ? ' · this browser recorded WebM' : ''}`;
      m.foot.querySelector('[data-dl]').disabled = false;
      m.foot.querySelector('[data-lib]').disabled = false;
      window.__lastExport = { type: blob.type, size: blob.size, name: result.name };
    } catch (err) {
      if (err.name !== 'AbortError') toastError(err);
    } finally {
      setBusy(btn, false);
      prog.hidden = true;
      abort = null;
    }
  }
  m.foot.querySelector('[data-render]').onclick = render;
  m.foot.querySelector('[data-no]').onclick = () => m.close();
  m.foot.querySelector('[data-dl]').onclick = async () => {
    if (st.format === 'project') {
      await E.save({ force: true }).catch(() => {});
      const res = await fetch(`/api/projects/${E.project.id}/package`, { headers: { Authorization: `Bearer ${auth.token}` } });
      if (!res.ok) { toastError(new Error('The project file could not be created.')); return; }
      const blob = await res.blob();
      download(blob, `${safeName(E.project.name)}.snxproj`);
      toastOk('Project file downloaded', fmtBytes(blob.size));
      return;
    }
    if (!result) await render();
    if (result) download(result.blob, result.name);
  };
  m.foot.querySelector('[data-lib]').onclick = async () => {
    if (!result) return;
    const [a] = await assets.upload([new File([result.blob], result.name, { type: result.blob.type })], { kind: 'render' });
    toastOk('Saved to your library', `${a.name} is in Artwork → Exports.`);
  };
}

// ── publish ───────────────────────────────────────────────────────────
export async function publishDialog(E) {
  if (!store.can?.('gifts.manage')) { toast({ title: 'Publishing needs the designer role', body: 'Ask an admin to make you a designer, or save drafts and export files.', kind: 'error' }); return; }
  const g = E.project.gift ?? {};
  const { categories } = await api.get('/gifts/categories');
  const prot = !!g.protected;
  const m = modal({
    title: g.status === 'published' ? 'Publish update' : 'Publish gift',
    body: html`<form class="pubform" data-f>
      <div class="pub-top"><canvas data-thumb width="160" height="160" class="checker"></canvas><div>
        ${prot ? html`<p class="hint warn">${ic('shield')} Founders Collection: name and price are preserved. Your new artwork and animation will replace the live version.</p>` : ''}
        <label class="field"><span>Name</span><input name="name" value="${g.name ?? E.project.name}" maxlength="60" required ${prot ? 'disabled' : ''}></label>
        <div class="grid2"><label class="field"><span>Price (Shadow Coins)</span><input name="price" type="number" min="0" max="1000000" value="${g.price ?? 100}" ${prot ? 'disabled' : ''}></label>
        <label class="field"><span>Rarity</span><select name="rarity">${RARITIES.map((r) => html`<option value="${r}" ${r === (g.rarity ?? 'common') ? 'selected' : ''}>${RARITY_META[r].label}</option>`)}</select></label></div>
      </div></div>
      <label class="field"><span>Category</span><select name="categoryId" ${prot ? 'disabled' : ''}>${categories.filter((c) => c.active !== false || c.id === g.category?.id).map((c) => html`<option value="${c.id}" ${c.id === (g.category?.id ?? 'creations') ? 'selected' : ''}>${c.name}</option>`)}</select></label>
      <label class="field"><span>Description</span><textarea name="description" rows="2" maxlength="400">${g.description ?? ''}</textarea></label>
      <p class="hint">Publishing saves a permanent version of this design and makes it the live gift in the catalog and Testing Lab. Purchases stay simulated with Shadow Coins.</p>
    </form>`,
    foot: html`<button class="btn" data-no>Cancel</button><button class="btn primary" data-yes>${ic('rocket')} Publish</button>`,
  });
  const tc = m.body.querySelector('[data-thumb]');
  E.renderer.render(tc.getContext('2d'), E.doc, E.doc.animation.duration * E.doc.animation.poster, { scale: Math.min(160 / E.doc.width, 160 / E.doc.height) });
  m.foot.querySelector('[data-no]').onclick = () => m.close();
  m.foot.querySelector('[data-yes]').onclick = async (ev) => {
    const btn = ev.currentTarget;
    const f = Object.fromEntries(new FormData(m.body.querySelector('[data-f]')));
    if (f.price !== undefined) f.price = Number(f.price);
    setBusy(btn, true, 'Publishing…');
    try {
      await E.save({ force: true });
      const c = renderToCanvas(E.renderer, E.doc, E.doc.animation.duration * E.doc.animation.poster, { width: 512, background: true });
      const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
      const [thumb] = await assets.upload([new File([blob], `${safeName(f.name ?? E.project.name)}-thumbnail.png`, { type: 'image/png' })], { kind: 'thumbnail' });
      const r = await api.post(`/projects/${E.project.id}/publish`, { baseRevision: E.revision, gift: f, thumbnailAssetId: thumb.id });
      E.project = { ...E.project, ...r.project };
      m.close();
      toastOk('Gift published', 'It is live in the catalog and ready in the Testing Lab.');
      E.refresh();
    } catch (err) { toastError(err); } finally { setBusy(btn, false); }
  };
}

// ── versions ──────────────────────────────────────────────────────────
export async function versionsDialog(E) {
  const { versions } = await api.get(`/projects/${E.project.id}/versions`);
  const KIND = { auto: 'Autosave', manual: 'Saved version', publish: 'Published', restore: 'Restored', import: 'Imported', created: 'Created' };
  const m = sheet({
    title: 'Version history',
    body: html`<p class="hint">Versions are kept automatically every few minutes, whenever you save a named version, and every time you publish.</p>
      <div class="vlist">${versions.map((v) => html`<div class="vrow"><span class="badge k-${v.kind}">${KIND[v.kind] ?? v.kind}</span><strong>${v.label || `Revision ${v.revision}`}</strong><small class="muted">${timeAgo(v.createdAt)} · rev ${v.revision}</small><span class="spacer"></span><button class="btn sm" data-prev="${v.id}">Preview</button><button class="btn sm" data-restore="${v.id}">Restore</button></div>`)}</div>`,
    foot: html`<button class="btn" data-new>${ic('save')} Save current as version…</button>`,
  });
  m.foot.querySelector('[data-new]').onclick = async () => { const label = await prompt({ title: 'Save version', label: 'Version name', value: `Version ${new Date().toLocaleString()}` }); if (label) { await E.save({ version: label }); m.close(); versionsDialog(E); } };
  m.body.addEventListener('click', async (e) => {
    const pv = e.target.closest('[data-prev]'), rs = e.target.closest('[data-restore]');
    if (pv) {
      const { version } = await api.get(`/projects/${E.project.id}/versions/${pv.dataset.prev}`);
      const doc = normalizeDoc(version.doc, { effectTypes: EFFECT_TYPES });
      await assets.loadAll(collectAssetIds(doc));
      const c = renderToCanvas(E.renderer, doc, doc.animation.duration * doc.animation.poster, { width: 320 });
      const row = pv.closest('.vrow');
      row.querySelector('canvas')?.remove();
      c.className = 'vprev checker'; row.appendChild(c);
    }
    if (rs) {
      if (!(await confirmDialog({ title: 'Restore this version?', text: 'Your current design is saved as a version first, so nothing is lost.', confirmLabel: 'Restore' }))) return;
      await E.save({ version: 'Before restore' }).catch(() => {});
      await api.post(`/projects/${E.project.id}/versions/${rs.dataset.restore}/restore`);
      E.dirty = false;
      m.close();
      location.reload();
    }
  });
}

// ── project menu ──────────────────────────────────────────────────────
export function projectMenu(E, anchor) {
  menu(anchor, [
    ['Version history…', 'history', () => versionsDialog(E)],
    ['Save named version…', 'save', async () => { const label = await prompt({ title: 'Save version', label: 'Version name', value: '' }); if (label) await E.save({ version: label }); }],
    null,
    ['Duplicate project', 'copy', async () => { await E.save({ force: true }).catch(() => {}); const { project } = await api.post(`/projects/${E.project.id}/duplicate`); toastOk('Duplicated', project.name); location.hash = `#/editor/${project.id}`; }],
    ['Download project file (.snxproj)', 'download', () => exportDialog(E)],
    ['Import layers from another project…', 'import', () => importLayers(E)],
    ['Recolor & glow…', 'palette', () => recolorDialog(E)],
    ...(E.doc.meta.templateSku ? [
      null,
      ['New gift from the original template', 'plus', () => newFromTemplate(E.doc.meta.templateSku)],
      ['Restore original template…', 'refresh', () => restoreTemplate(E)],
    ] : []),
    null,
    [E.doc.view.grid.show ? 'Hide grid' : 'Show grid', 'grid', () => E.edit((d) => { d.view.grid.show = !d.view.grid.show; })],
    ['Canvas size & background', 'sliders', () => { E.select([]); E.state.tab = 'adjust'; E.refresh(); }],
    ['Keyboard shortcuts', 'info', () => shortcutsDialog()],
    null,
    ['Gift library', 'folder', () => { location.hash = '#/library'; }],
    ['Test in the Testing Lab', 'test', async () => { await E.save({ force: true }).catch(() => {}); location.hash = `#/testlab?gift=${E.project.gift?.id ?? ''}`; }],
  ]);
}
/** Start a separate draft from a pristine preloaded template (the template itself never changes). */
export async function newFromTemplate(sku) {
  try {
    const { project } = await api.post(`/templates/${encodeURIComponent(sku)}/new`, {});
    toastOk('New gift created', `${project.name} — a draft built from the original template.`);
    location.hash = `#/editor/${project.id}`;
  } catch (e) { toastError(e); }
}
async function restoreTemplate(E) {
  if (!(await confirmDialog({ title: 'Restore the original template?', text: 'Your current design is kept in Version history (“Before restoring the original template”), then the gift goes back to its original preloaded artwork, layers and animation. Name, price and rarity stay as they are.', confirmLabel: 'Restore original' }))) return;
  try {
    await E.save({ force: true }).catch(() => {});
    await api.post(`/projects/${E.project.id}/restore-template`);
    E.dirty = false;
    location.reload();
  } catch (e) { toastError(e); }
}

/** Shift every color of the gift (layers, glows, effects, presets) and scale glow, with a live preview. */
export function recolorDialog(E) {
  const st = { hue: 0, saturation: 0, lightness: 0, glow: 1, background: false };
  const SW = [['Blue', 0], ['Violet', 60], ['Pink', 110], ['Red', 160], ['Gold', 220], ['Green', 280]];
  const row = (k, label, min, max, step, unit = '') => html`<label class="ctl"><span class="ctl-l">${label}</span><input type="range" min="${min}" max="${max}" step="${step}" value="${st[k]}" data-k="${k}"><output>${st[k]}${unit}</output></label>`;
  const m = modal({
    title: 'Recolor & glow', wide: true,
    body: html`<div class="recolor">
      <div class="rc-prev checker"><canvas width="360" height="360" data-rc></canvas></div>
      <div class="rc-ctl">
        <p class="hint">Shifts every color in this gift — layer fills, borders, glows, effects and animation presets — together, so the hologram stays consistent.</p>
        <div class="chips">${SW.map(([n, h]) => html`<button class="chip" data-hue="${h}">${n}</button>`)}</div>
        ${row('hue', 'Hue shift', -180, 180, 1, '°')}
        ${row('saturation', 'Saturation', -1, 1, 0.05)}
        ${row('lightness', 'Brightness', -0.6, 0.6, 0.05)}
        ${row('glow', 'Glow strength', 0, 3, 0.05, '×')}
        <label class="ctl-chk"><input type="checkbox" data-k="background"><span>Also recolor the canvas background</span></label>
      </div></div>`,
    foot: html`<button class="btn ghost" data-reset>Reset</button><span class="spacer"></span><button class="btn" data-close2>Cancel</button><button class="btn primary" data-apply>Apply</button>`,
    onClose: () => cancelAnimationFrame(raf),
  });
  const c = m.body.querySelector('[data-rc]'), ctx = c.getContext('2d');
  c.height = Math.round(360 * E.doc.height / E.doc.width);
  let preview = E.doc, raf = 0;
  const t0 = performance.now();
  const update = () => {
    preview = recolorDoc(E.doc, st);
    m.body.querySelectorAll('[data-k]').forEach((i) => {
      if (i.type === 'checkbox') { i.checked = st.background; return; }
      i.value = st[i.dataset.k];
      i.nextElementSibling.textContent = `${st[i.dataset.k]}${i.dataset.k === 'hue' ? '°' : i.dataset.k === 'glow' ? '×' : ''}`;
    });
  };
  const tick = (now) => {
    raf = requestAnimationFrame(tick);
    const a = preview.animation;
    const t = E.state.reducedMotion ? a.duration * a.poster : (now - t0) % a.duration;
    E.renderer.render(ctx, preview, t, { quality: E.state.quality });
  };
  raf = requestAnimationFrame(tick);
  m.body.addEventListener('input', (e) => {
    const k = e.target.dataset.k;
    if (!k) return;
    st[k] = e.target.type === 'checkbox' ? e.target.checked : Number(e.target.value);
    update();
  });
  m.body.addEventListener('click', (e) => { const b = e.target.closest('[data-hue]'); if (b) { st.hue = Number(b.dataset.hue); update(); } });
  m.foot.querySelector('[data-reset]').onclick = () => { Object.assign(st, { hue: 0, saturation: 0, lightness: 0, glow: 1, background: false }); update(); };
  m.foot.querySelector('[data-close2]').onclick = () => m.close();
  m.foot.querySelector('[data-apply]').onclick = () => {
    const opts = { ...st };
    E.edit((d) => { const r = recolorDoc(d, opts); d.layers = r.layers; d.animation = r.animation; d.background = r.background; });
    E.refresh('all');
    m.close();
    toastOk('Colors updated', 'Undo with Ctrl Z if you change your mind.');
  };
}

function shortcutsDialog() {
  const rows = [['Ctrl Z / Ctrl Shift Z', 'Undo / redo'], ['Ctrl S', 'Save'], ['Ctrl C / X / V', 'Copy / cut / paste layers'], ['Ctrl D', 'Duplicate'], ['Ctrl G / Ctrl Shift G', 'Group / ungroup'], ['Delete', 'Delete layer'], ['Arrows (Shift)', 'Nudge 1 px (10 px)'], ['Space', 'Play / pause'], [', and .', 'Previous / next frame'], ['V M T C B E U X G I Z H', 'Tools'], ['Two fingers', 'Pinch to zoom, drag to pan']];
  modal({ title: 'Shortcuts', body: html`<table class="kbd">${rows.map(([k, v]) => html`<tr><td><kbd>${k}</kbd></td><td>${v}</td></tr>`)}</table>` });
}
void walkLayers;
