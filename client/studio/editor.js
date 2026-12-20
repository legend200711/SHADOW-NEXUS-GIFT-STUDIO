// The gift editor workspace: state, undo/redo, autosave + crash recovery, saving/publishing, and the layout
// that hosts the canvas (canvas-view.js), tools (tools.js), right panel (panels.js) and timeline (timeline.js).
import { api } from '../js/api.js';
import { html, ic, raw, toast, toastOk, toastError, confirmDialog } from '../js/ui.js';
import { store } from '../js/store.js';
import { normalizeDoc, findLayer, walkLayers, collectAssetIds, remapAssets, cloneDoc, reidLayer, LAYER_PROPS, defaultLayer } from '/shared/project-schema.js';
import { EFFECT_TYPES } from '/shared/effect-defs.js';
import { setKey, keyTimes, docTime } from '/shared/animation-eval.js';
import { applySimplePresets } from '/shared/animation-presets.js';
import { createRenderer, renderToCanvas, layerSize } from './renderer.js';
import { assets } from './assets.js';
import { recovery } from './recovery.js';
import { createCanvasView } from './canvas-view.js';
import { TOOLS } from './tools.js';
import { createPanels } from './panels.js';
import { createTimeline } from './timeline.js';
import * as dialogs from './dialogs.js';

const HISTORY_LIMIT = 120;
const AUTOSAVE_MS = 4000;
let clipboard = null; // copied layers survive switching projects in this tab
const norm = (d) => normalizeDoc(d, { effectTypes: EFFECT_TYPES });

export const TOOL_LIST = [
  ['select', 't_select', 'Selection', 'M'], ['move', 't_move', 'Move', 'V'], ['transform', 't_transform', 'Transform', 'T'],
  ['crop', 't_crop', 'Crop', 'C'], ['brush', 't_brush', 'Brush', 'B'], ['eraser', 't_eraser', 'Eraser', 'E'],
  ['shapes', 't_shapes', 'Shapes', 'U'], ['text', 't_text', 'Text', 'X'], ['bucket', 't_bucket', 'Paint bucket', 'G'],
  ['picker', 't_picker', 'Color picker', 'I'], ['zoom', 't_zoom', 'Zoom', 'Z'], ['hand', 't_hand', 'Hand (pan)', 'H'],
];

export async function openEditor(root, projectId, { mode = null } = {}) {
  const { project } = await api.get(`/projects/${projectId}`);
  // 3D gifts are edited in the 3D studio
  if (project.doc?.kind === '3d') { location.replace(`/#/project/${project.id}`); return () => {}; }
  const prefs = store.user?.settings ?? {};
  const E = {
    root, project, doc: norm(project.doc), revision: project.revision,
    dirty: false, saving: false, savedAt: Date.now(), saveError: null, conflict: false,
    state: {
      sel: [], tool: 'move', time: 0, playing: false, zoom: 1, panX: 0, panY: 0, fitted: false,
      color: '#2ee6ff', color2: '#ffffff', recent: ['#2ee6ff', '#39ff88', '#ffffff', '#000000', '#1f6bff', '#ffcf5a', '#ff3df2', '#b45cff'],
      brush: { size: 28, hardness: 0.7, opacity: 1, pressure: true }, eraser: { size: 40, hardness: 0.8, opacity: 1 },
      shape: { kind: 'rect', preset: null }, tolerance: 32, autoKey: false, panel: 'layers', timelineOpen: true,
      marquee: null, marqueeShape: 'rect', crop: null, zoomOut: false, proportional: true, snap: true,
      quality: prefs.performance === 'battery' ? 0.45 : prefs.performance === 'high' ? 1 : 0.75,
      reducedMotion: !!prefs.reducedMotion || matchMedia('(prefers-reduced-motion: reduce)').matches,
      keySel: null,
    },
    history: [], future: [],
  };
  const S = E.state;
  E.renderer = createRenderer({ onNeedsRedraw: () => E.requestRender() });
  assets.setMaxDimension(Math.min(prefs.maxImageSize ?? 4096, Math.max(1024, Math.max(E.doc.width, E.doc.height) * 1.5)));

  // ── layout ─────────────────────────────────────────────────────────
  root.innerHTML = String(html`<div class="ws" data-editor>
    <header class="ws-top">
      <a class="icon-btn" href="#/home" title="Studio home" aria-label="Studio home">${ic('home')}</a>
      <input class="ws-name" data-name value="${project.name}" aria-label="Project name" maxlength="80">
      <span class="ws-status" data-status></span>
      <span class="ws-sep"></span>
      <button class="icon-btn" data-action="undo" title="Undo (Ctrl+Z)" aria-label="Undo">${ic('undo')}</button>
      <button class="icon-btn" data-action="redo" title="Redo (Ctrl+Shift+Z)" aria-label="Redo">${ic('redo')}</button>
      <span class="ws-sep"></span>
      <div class="seg" role="group" aria-label="Animation mode"><button data-action="mode" data-mode="simple">Simple</button><button data-action="mode" data-mode="advanced">Advanced</button></div>
      <span class="spacer"></span>
      <button class="btn ghost" data-action="preview" title="Full preview">${ic('play')}<span>Preview</span></button>
      <button class="btn ghost" data-action="save" title="Save now (Ctrl+S)">${ic('save')}<span>Save</span></button>
      <button class="btn" data-action="export">${ic('download')}<span>Export</span></button>
      <button class="btn primary" data-action="publish">${ic('rocket')}<span>Publish</span></button>
      <button class="icon-btn" data-action="menu" title="More" aria-label="More options">${ic('dots')}</button>
      <button class="icon-btn" data-action="fullscreen" title="Full screen" aria-label="Full screen">${ic('fullscreen')}</button>
    </header>
    <div class="ws-body">
      <nav class="ws-tools" aria-label="Tools">${TOOL_LIST.map(([id, icon, label, key]) => html`<button class="tool" data-action="tool" data-tool="${id}" title="${label} (${key})" aria-label="${label}">${ic(icon)}</button>`)}
        <div class="ws-swatch" title="Colors"><input type="color" data-color="color" aria-label="Primary color"><input type="color" data-color="color2" aria-label="Secondary color"></div></nav>
      <div class="ws-center">
        <div class="ws-options" data-options></div>
        <div class="ws-stage" data-stage><canvas data-view aria-label="Canvas"></canvas>
          <div class="ws-zoom"><button class="icon-btn sm" data-action="zoom-out" aria-label="Zoom out">−</button><button class="zoom-val" data-action="zoom-fit" data-zoomval title="Fit to screen">100%</button><button class="icon-btn sm" data-action="zoom-in" aria-label="Zoom in">+</button><button class="icon-btn sm" data-action="zoom-100" title="Actual size">1:1</button></div>
          <div class="ws-drop" data-drop>Drop images to add them as layers</div>
        </div>
      </div>
      <aside class="ws-panel" data-panel></aside>
    </div>
    <footer class="ws-timeline" data-timeline></footer>
  </div>`);
  const $ = (s) => root.querySelector(s);
  const ws = $('[data-editor]');

  // ── selection & lookups ──────────────────────────────────────────────
  E.find = (id) => findLayer(E.doc, id);
  E.selected = () => S.sel.map((id) => E.find(id)?.layer).filter(Boolean);
  E.primary = () => E.selected()[0] ?? null;
  E.select = (ids, { add = false } = {}) => {
    ids = (Array.isArray(ids) ? ids : [ids]).filter(Boolean);
    S.sel = add ? [...new Set([...S.sel, ...ids])] : ids;
    S.keySel = null;
    E.refresh('selection');
  };

  // ── history ─────────────────────────────────────────────────────────
  let pendingBefore = null, coalesceKey = null, coalesceAt = 0;
  const snap = () => JSON.stringify({ doc: E.doc, sel: S.sel });
  function pushHistory(before) {
    E.history.push(before);
    if (E.history.length > HISTORY_LIMIT) E.history.shift();
    E.future = [];
  }
  /** One undoable change. opts.key coalesces rapid edits of the same control into one step. */
  // Keyframes land at the playhead, so editing in Advanced mode freezes playback first.
  const holdPlayhead = () => { if (S.playing && E.doc.animation.mode === 'advanced') E.pause(); };
  E.edit = (fn, { key = null, source = null, regen = false } = {}) => {
    holdPlayhead();
    const now = performance.now();
    const before = snap();
    if (!(key && key === coalesceKey && now - coalesceAt < 900)) pushHistory(before);
    coalesceKey = key; coalesceAt = now;
    fn(E.doc);
    if (regen || E.doc.animation.mode === 'simple') applySimplePresets(E.doc);
    E.changed(source);
  };
  E.begin = () => { holdPlayhead(); pendingBefore = snap(); coalesceKey = null; };
  E.update = (fn) => { fn(E.doc); E.requestRender(); };
  E.end = () => {
    if (pendingBefore === null) return;
    if (pendingBefore !== snap()) { pushHistory(pendingBefore); E.changed(); }
    pendingBefore = null;
  };
  E.cancel = () => { if (pendingBefore) { const s = JSON.parse(pendingBefore); E.doc = s.doc; pendingBefore = null; E.requestRender(); } };
  function restore(s) {
    const st = JSON.parse(s);
    E.doc = st.doc; S.sel = st.sel.filter((id) => E.find(id));
    E.renderer.clear();
    E.changed();
    E.refresh('all');
  }
  E.undo = () => { if (!E.history.length) return; E.future.push(snap()); restore(E.history.pop()); coalesceKey = null; };
  E.redo = () => { if (!E.future.length) return; E.history.push(snap()); restore(E.future.pop()); coalesceKey = null; };

  // ── change tracking, autosave & recovery ─────────────────────────────
  let saveTimer = null, recoverTimer = null, lastThumbAt = 0;
  E.seq = 0;
  E.changed = (source = null) => {
    E.dirty = true;
    E.seq++;
    E.requestRender();
    E.refresh(source === 'panel' ? 'nopanel' : source === 'timeline' ? 'notimeline' : 'all');
    clearTimeout(recoverTimer);
    recoverTimer = setTimeout(saveRecovery, 1500);
    scheduleSave();
  };
  function scheduleSave() {
    clearTimeout(saveTimer);
    if (prefs.autosave !== false) saveTimer = setTimeout(() => { if (E.interacting) scheduleSave(); else E.save().catch(() => scheduleRetry()); }, AUTOSAVE_MS);
  }
  let retryTimer = null;
  function scheduleRetry() { clearTimeout(retryTimer); if (!E.conflict) retryTimer = setTimeout(() => E.save().catch(() => scheduleRetry()), 15000); }
  async function saveRecovery() {
    if (!E.dirty) return;
    const localBlobs = {};
    for (const id of collectAssetIds(E.doc)) if (assets.isLocal(id)) localBlobs[id] = await assets.localBlob(id);
    await recovery.save({ projectId: E.project.id, name: E.project.name, revision: E.revision, doc: E.doc, localBlobs });
  }

  async function makeThumbnail(size = 256) {
    const c = renderToCanvas(E.renderer, E.doc, E.doc.animation.duration * E.doc.animation.poster, { width: size, background: true });
    const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
    const [a] = await assets.upload([new File([blob], 'thumbnail.png', { type: 'image/png' })], { kind: 'thumbnail' });
    return a.id;
  }

  /** Upload any local paint pixels, then PUT the document. */
  // One save at a time: a save requested while another runs waits for it, then runs with the newest document,
  // so callers such as Publish and project download always get what is on screen.
  let inflight = null, queued = null;
  E.save = (opts = {}) => {
    if (inflight) {
      queued ??= inflight.catch(() => {}).then(() => { queued = null; return E.save({ ...opts, force: true }); });
      return queued;
    }
    inflight = doSave(opts).finally(() => { inflight = null; });
    return inflight;
  };
  async function doSave({ version = null, force = false } = {}) {
    if (!E.dirty && !version && !force) return;
    if (E.conflict) return;
    E.saving = true; E.saveError = null; renderStatus();
    try {
      const seq0 = E.seq;
      const snapshot = cloneDoc(E.doc);
      const locals = collectAssetIds(snapshot).filter(assets.isLocal);
      const sourceIds = {};
      walkLayers(snapshot.layers, (l) => { if (assets.isLocal(l.assetId) && l.originalAssetId && !assets.isLocal(l.originalAssetId)) sourceIds[l.assetId] = l.originalAssetId; });
      const map = await assets.uploadLocals(locals, { sourceIds });
      const docOut = remapAssets(snapshot, map);
      let thumbnailAssetId;
      if (version || Date.now() - lastThumbAt > 30000) { thumbnailAssetId = await makeThumbnail().catch(() => undefined); lastThumbAt = Date.now(); }
      const r = await api.put(`/projects/${E.project.id}`, { doc: docOut, baseRevision: E.revision, name: E.project.name, thumbnailAssetId, version });
      E.revision = r.revision;
      E.project = { ...E.project, ...r.project };
      // keep editing with the uploaded ids (local pixels stay cached for undo)
      remapAssets(E.doc, map);
      if (E.seq === seq0) { E.dirty = false; recovery.clear(E.project.id); }
      E.savedAt = Date.now();
      if (version) toastOk('Version saved', typeof version === 'string' ? version : '');
    } catch (e) {
      E.saveError = e.message;
      if (e.code === 'revision_conflict') {
        E.conflict = true;
        toast({ title: 'Project changed elsewhere', body: 'Your changes are kept on this device. Reload to merge them manually.', kind: 'error', timeout: 9000 });
      }
      throw e;
    } finally {
      E.saving = false; renderStatus();
    }
  }

  E.publish = () => dialogs.publishDialog(E);

  function renderStatus() {
    const el = $('[data-status]');
    if (!el) return;
    const st = E.conflict ? ['err', 'Conflict — reload'] : E.saveError ? ['err', 'Not saved — retrying'] : E.saving ? ['busy', 'Saving…'] : E.dirty ? ['busy', 'Unsaved changes'] : ['ok', 'All changes saved'];
    el.className = `ws-status ${st[0]}`;
    el.textContent = st[1];
    el.title = E.saveError ?? '';
  }

  // ── animation helpers ───────────────────────────────────────────────
  /** Change an animatable property: keyframed tracks get a key at the playhead; otherwise the base value changes. */
  E.setProp = (doc, target, prop, value) => {
    const has = doc.animation.tracks.some((t) => t.target === target && t.prop === prop);
    if (target === 'root') { if (has || S.autoKey) setKey(doc, 'root', prop, S.time, value); return; }
    const l = findLayer(doc, target)?.layer;
    if (!l) return;
    if (has || (S.autoKey && LAYER_PROPS[prop])) {
      const v = prop === 'scale' ? value / Math.abs(l.scaleX || 1) : value;
      setKey(doc, target, prop, S.time, v);
      if (doc.animation.mode === 'simple') doc.animation.mode = 'advanced';
      return;
    }
    if (prop === 'scale') { const k = value / Math.abs(l.scaleX || 1); l.scaleX *= k; l.scaleY *= k; }
    else if (prop === 'tint') l.tint.amount = value;
    else if (prop === 'tintColor') l.tint.color = value;
    else l[prop] = value;
  };
  E.hasTrack = (target, prop) => E.doc.animation.tracks.some((t) => t.target === target && t.prop === prop);

  // ── playback ────────────────────────────────────────────────────────
  let playStart = 0, playFrom = 0, raf = 0;
  E.setTime = (t) => { S.time = Math.max(0, Math.min(E.doc.animation.duration, t)); E.requestRender(); E.timeline?.updateTime(); };
  E.play = () => {
    if (S.playing) return;
    S.playing = true; playStart = performance.now(); playFrom = S.time >= E.doc.animation.duration - 1 ? 0 : S.time;
    E.refresh('transport');
    const step = () => {
      if (!S.playing) return;
      const elapsed = (performance.now() - playStart) * E.doc.animation.speed + playFrom;
      if (!E.doc.animation.loop && elapsed >= E.doc.animation.duration) { E.setTime(E.doc.animation.duration); E.pause(); return; }
      S.time = docTime({ ...E.doc.animation, speed: 1 }, elapsed);
      E.view.draw();
      E.timeline?.updateTime();
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  };
  E.pause = () => { S.playing = false; cancelAnimationFrame(raf); E.refresh('transport'); E.requestRender(); };
  E.togglePlay = () => (S.playing ? E.pause() : E.play());
  E.jumpKey = (dir) => {
    const ts = keyTimes(E.doc);
    const t = dir > 0 ? ts.find((x) => x > S.time + 1) : [...ts].reverse().find((x) => x < S.time - 1);
    E.setTime(t ?? (dir > 0 ? E.doc.animation.duration : 0));
  };

  // ── layer operations ────────────────────────────────────────────────
  E.addLayers = (layers, { select = true } = {}) => {
    E.edit((doc) => {
      const p = E.primary() && E.find(E.primary().id);
      if (p && p.layer.type !== 'group') p.list.splice(p.index + 1, 0, ...layers);
      else if (p?.layer.type === 'group') p.layer.children.push(...layers);
      else doc.layers.push(...layers);
    }, { regen: true });
    if (select) E.select(layers.map((l) => l.id));
  };
  E.removeSelected = () => {
    const ids = new Set(S.sel);
    if (!ids.size) return;
    E.edit((doc) => {
      const strip = (list) => list.filter((l) => { if (ids.has(l.id)) return false; if (l.children) l.children = strip(l.children); return true; });
      doc.layers = strip(doc.layers);
      doc.animation.tracks = doc.animation.tracks.filter((t) => !ids.has(t.target));
      doc.animation.effects.forEach((f) => { if (ids.has(f.target)) f.target = 'all'; });
    });
    E.select([]);
  };
  E.duplicateSelected = () => {
    const sel = E.selected();
    if (!sel.length) return;
    const copies = [];
    E.edit((doc) => {
      for (const l of sel) {
        const hit = findLayer(doc, l.id);
        const { layer, idMap } = reidLayer(hit.layer);
        layer.name = `${l.name} copy`.slice(0, 80);
        layer.x += 24; layer.y += 24;
        hit.list.splice(hit.index + 1, 0, layer);
        for (const t of doc.animation.tracks.filter((x) => idMap[x.target])) doc.animation.tracks.push({ ...JSON.parse(JSON.stringify(t)), id: `tr_${Math.random().toString(36).slice(2, 10)}`, target: idMap[t.target] });
        copies.push(layer.id);
      }
    });
    E.select(copies);
  };
  E.copy = () => { const sel = E.selected(); if (sel.length) { clipboard = JSON.stringify(sel); toastOk(`Copied ${sel.length} layer${sel.length > 1 ? 's' : ''}`); } };
  E.cut = () => { E.copy(); E.removeSelected(); };
  E.paste = () => {
    if (!clipboard) return;
    const layers = JSON.parse(clipboard).map((l) => { const { layer } = reidLayer(l); layer.x += 30; layer.y += 30; return layer; });
    E.addLayers(layers);
  };
  E.reorder = (dir) => {
    const sel = E.primary();
    if (!sel) return;
    E.edit(() => {
      const hit = E.find(sel.id);
      const list = hit.list, i = hit.index;
      const j = dir === 'top' ? list.length - 1 : dir === 'bottom' ? 0 : i + (dir === 'up' ? 1 : -1);
      if (j < 0 || j >= list.length || j === i) return;
      const [l] = list.splice(i, 1);
      list.splice(j, 0, l);
    });
  };
  E.moveLayer = (id, targetId, where) => {
    // drag & drop in the layers panel: where = 'above' | 'below' | 'into'
    if (id === targetId) return;
    E.edit((doc) => {
      const src = findLayer(doc, id);
      let inside = false;
      walkLayers([src.layer], (l) => { if (l.id === targetId) inside = true; });
      if (inside) return;
      const [l] = src.list.splice(src.index, 1);
      const dst = findLayer(doc, targetId);
      if (where === 'into' && dst.layer.type === 'group') dst.layer.children.push(l);
      else dst.list.splice(where === 'above' ? dst.index + 1 : dst.index, 0, l);
    });
  };
  E.groupSelected = () => {
    const sel = E.selected();
    if (sel.length < 1) return;
    const g = defaultLayer('group', { name: 'Group' });
    E.edit((doc) => {
      const hits = sel.map((l) => findLayer(doc, l.id));
      const list = hits[0].list;
      const same = hits.filter((h) => h.list === list).sort((a, b) => a.index - b.index);
      const insertAt = same[same.length - 1].index;
      const members = same.map((h) => h.layer);
      // group pivot at the centre of its members
      const xs = members.map((m) => m.x), ys = members.map((m) => m.y);
      g.x = (Math.min(...xs) + Math.max(...xs)) / 2; g.y = (Math.min(...ys) + Math.max(...ys)) / 2;
      g.width = 100; g.height = 100;
      for (const m of members) { m.x -= g.x; m.y -= g.y; }
      g.children = members;
      const keep = list.filter((l) => !members.includes(l));
      const pos = list.slice(0, insertAt + 1).filter((l) => !members.includes(l)).length;
      keep.splice(pos, 0, g);
      list.splice(0, list.length, ...keep);
      const b = E.renderer.groupBounds(g);
      g.width = Math.max(1, b.x1 - b.x0); g.height = Math.max(1, b.y1 - b.y0);
    });
    E.select([g.id]);
  };
  E.ungroup = () => {
    const g = E.primary();
    if (g?.type !== 'group') return;
    const ids = g.children.map((c) => c.id);
    E.edit((doc) => {
      const hit = findLayer(doc, g.id);
      const m = new DOMMatrix().translate(g.x, g.y).rotate(g.rotation).scale(g.scaleX, g.scaleY);
      const kids = g.children.map((c) => {
        const k = { ...findLayer(doc, c.id).layer };
        const p = m.transformPoint(new DOMPoint(k.x, k.y));
        k.x = p.x; k.y = p.y; k.rotation += g.rotation; k.scaleX *= g.scaleX; k.scaleY *= g.scaleY; k.opacity *= g.opacity;
        return k;
      });
      hit.list.splice(hit.index, 1, ...kids);
      doc.animation.tracks = doc.animation.tracks.filter((t) => t.target !== g.id);
    });
    E.select(ids);
  };
  E.rename = (id, name) => E.edit(() => { const h = E.find(id); if (h) h.layer.name = name.slice(0, 80) || h.layer.name; });
  E.toggle = (id, key) => E.edit(() => { const h = E.find(id); if (h) h.layer[key] = !h.layer[key]; });
  E.syncTextSize = (l) => { const s = layerSize(l); l.width = s.w; l.height = s.h; };

  /** Upload files (originals are stored untouched) and add them as image layers. */
  E.importFiles = async (files) => {
    files = [...files].filter((f) => /^image\/(png|jpe?g|webp|gif)$/.test(f.type) || /\.(png|jpe?g|webp|gif)$/i.test(f.name));
    if (!files.length) { toast({ title: 'No supported images', body: 'Use PNG, JPG, WebP or GIF.', kind: 'error' }); return; }
    const t = toast({ title: `Uploading ${files.length} image${files.length > 1 ? 's' : ''}…`, timeout: 2500 });
    void t;
    const list = await assets.upload(files);
    list.forEach((a, i) => assets.makePreview(a, files[i]));
    E.addLayers(list.map((a, i) => E.imageLayerFor(a, i)));
    toastOk(`Added ${list.length} image layer${list.length > 1 ? 's' : ''}`, list.skipped?.length ? `${list.skipped.length} skipped` : 'Originals are kept untouched in your artwork library.');
  };
  E.imageLayerFor = (a, i = 0) => {
    const D = E.doc, fit = Math.min((D.width * 0.7) / a.width, (D.height * 0.7) / a.height, 1);
    return defaultLayer('image', { name: a.name.replace(/\.[a-z0-9]+$/i, '').slice(0, 60) || 'Image', assetId: a.id, originalAssetId: a.id, x: D.width / 2 + i * 30, y: D.height / 2 + i * 30, width: Math.round(a.width * fit), height: Math.round(a.height * fit) });
  };

  // ── refresh plumbing ────────────────────────────────────────────────
  let rq = 0;
  E.requestRender = () => { if (!rq) rq = requestAnimationFrame(() => { rq = 0; E.view.draw(); }); };
  E.refresh = (what = 'all') => {
    if (what === 'transport') { E.timeline.renderTransport(); return; }
    if (what !== 'nopanel') E.panels.render();
    if (what !== 'notimeline') E.timeline.render();
    renderChrome();
    E.requestRender();
  };
  function renderChrome() {
    root.querySelectorAll('[data-tool]').forEach((b) => b.classList.toggle('active', b.dataset.tool === S.tool));
    root.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('active', b.dataset.mode === E.doc.animation.mode));
    $('[data-action=undo]').disabled = !E.history.length;
    $('[data-action=redo]').disabled = !E.future.length;
    $('[data-color=color]').value = S.color.slice(0, 7);
    $('[data-color=color2]').value = S.color2.slice(0, 7);
    ws.classList.toggle('tl-closed', !S.timelineOpen);
    TOOLS[S.tool]?.options?.(E, $('[data-options]'));
    renderStatus();
  }
  E.setTool = (t) => { TOOLS[S.tool]?.deactivate?.(E); S.tool = t; TOOLS[t]?.activate?.(E); renderChrome(); E.requestRender(); };
  E.setColor = (c, which = 'color') => {
    S[which] = c;
    S.recent = [c, ...S.recent.filter((x) => x !== c)].slice(0, 12);
    renderChrome();
    E.panels.render();
  };
  E.dialogs = dialogs;

  // ── wire up modules ─────────────────────────────────────────────────
  E.view = createCanvasView(E, $('[data-stage]'), $('[data-view]'));
  E.panels = createPanels(E, $('[data-panel]'));
  E.timeline = createTimeline(E, $('[data-timeline]'));

  const actions = {
    undo: () => E.undo(), redo: () => E.redo(),
    tool: (d) => E.setTool(d.tool),
    mode: (d) => E.timeline.setMode(d.mode),
    save: () => E.save({ force: true }).then(() => toastOk('Saved')).catch(toastError),
    export: () => dialogs.exportDialog(E),
    publish: () => E.publish(),
    preview: () => dialogs.previewDialog(E),
    menu: (_d, el) => dialogs.projectMenu(E, el),
    fullscreen: () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.().catch(() => {})),
    'zoom-in': () => E.view.zoomBy(1.25), 'zoom-out': () => E.view.zoomBy(0.8), 'zoom-fit': () => E.view.fit(), 'zoom-100': () => E.view.setZoom(1),
  };
  const onClick = async (e) => {
    const el = e.target.closest('[data-action]');
    if (!el || !ws.contains(el) || !actions[el.dataset.action] || el.closest('[data-panel],[data-timeline],[data-options]')) return;
    e.preventDefault();
    try { await actions[el.dataset.action](el.dataset, el, e); } catch (err) { toastError(err); }
  };
  ws.addEventListener('click', onClick);
  root.querySelectorAll('[data-color]').forEach((inp) => inp.addEventListener('input', () => E.setColor(inp.value, inp.dataset.color)));
  const nameEl = $('[data-name]');
  nameEl.addEventListener('change', () => { E.project.name = nameEl.value.trim() || E.project.name; nameEl.value = E.project.name; E.dirty = true; E.save().catch(() => {}); });

  // keyboard (tablets with keyboards)
  const keymap = Object.fromEntries(TOOL_LIST.map(([id, , , k]) => [k.toLowerCase(), id]));
  const onKey = (e) => {
    if (e.target.closest('input, textarea, select, [contenteditable]') || document.querySelector('.modal-backdrop')) return;
    const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    if (mod && k === 'z') { e.preventDefault(); e.shiftKey ? E.redo() : E.undo(); return; }
    if (mod && k === 'y') { e.preventDefault(); E.redo(); return; }
    if (mod && k === 's') { e.preventDefault(); actions.save(); return; }
    if (mod && k === 'c') { e.preventDefault(); E.copy(); return; }
    if (mod && k === 'x') { e.preventDefault(); E.cut(); return; }
    if (mod && k === 'v') { if (clipboard) { e.preventDefault(); E.paste(); } return; }
    if (mod && k === 'd') { e.preventDefault(); E.duplicateSelected(); return; }
    if (mod && k === 'g') { e.preventDefault(); e.shiftKey ? E.ungroup() : E.groupSelected(); return; }
    if (mod && k === 'a') { e.preventDefault(); E.select(E.doc.layers.map((l) => l.id)); return; }
    if (k === 'delete' || k === 'backspace') { e.preventDefault(); E.removeSelected(); return; }
    if (k === ' ') { e.preventDefault(); E.togglePlay(); return; }
    if (k.startsWith('arrow') && S.sel.length) {
      e.preventDefault();
      const d = e.shiftKey ? 10 : 1, dx = k === 'arrowleft' ? -d : k === 'arrowright' ? d : 0, dy = k === 'arrowup' ? -d : k === 'arrowdown' ? d : 0;
      E.edit((doc) => { for (const l of E.selected()) { E.setProp(doc, l.id, 'x', l.x + dx); E.setProp(doc, l.id, 'y', l.y + dy); } }, { key: 'nudge' });
      return;
    }
    if (k === ',' ) { E.setTime(S.time - 1000 / E.doc.animation.fps); return; }
    if (k === '.') { E.setTime(S.time + 1000 / E.doc.animation.fps); return; }
    if (!mod && keymap[k]) E.setTool(keymap[k]);
    if (k === 'escape') { S.marquee = null; S.crop = null; E.requestRender(); }
  };
  document.addEventListener('keydown', onKey);
  // paste images from the clipboard
  const onPaste = (e) => {
    if (e.target.closest('input, textarea')) return;
    const files = [...(e.clipboardData?.files ?? [])];
    if (files.length) { e.preventDefault(); E.importFiles(files).catch(toastError); }
  };
  document.addEventListener('paste', onPaste);
  // save when the tablet switches apps or the tab closes
  const onHide = () => { if (document.visibilityState === 'hidden' && E.dirty) { saveRecovery(); E.save().catch(() => {}); } };
  document.addEventListener('visibilitychange', onHide);
  const onUnload = (e) => { if (E.dirty) { saveRecovery(); e.preventDefault(); e.returnValue = ''; } };
  window.addEventListener('beforeunload', onUnload);

  // ── initial load ────────────────────────────────────────────────────
  await assets.loadAll(collectAssetIds(E.doc));
  E.refresh('all');
  E.view.fit();
  if (mode) history.replaceState(null, '', `#/editor/${E.project.id}`); // a reload should not switch the mode again
  if ((mode === 'simple' || mode === 'advanced') && mode !== E.doc.animation.mode) await E.timeline.setMode(mode);
  if (E.doc.animation.mode === 'simple' && !S.reducedMotion && E.doc.animation.effects.length) E.play();
  // Advanced mode opens on the poster frame, so gifts with an entrance animation are visible while editing.
  else if (E.doc.animation.mode === 'advanced' && E.doc.animation.tracks.length) E.setTime(Math.round(E.doc.animation.duration * E.doc.animation.poster));

  // crash recovery prompt
  const rec = await recovery.get(E.project.id);
  if (rec && rec.revision === E.revision && JSON.stringify(rec.doc) !== JSON.stringify(E.doc)) {
    const ok = await confirmDialog({ title: 'Recover unsaved changes?', text: `This device has changes to “${rec.name}” from ${new Date(rec.savedAt).toLocaleString()} that never reached the studio (for example the app was closed). Recover them?`, confirmLabel: 'Recover changes' });
    if (ok) {
      for (const [id, blob] of Object.entries(rec.localBlobs ?? {})) if (blob) assets.restoreLocal(id, blob);
      await assets.loadAll(collectAssetIds(rec.doc));
      pushHistory(snap());
      E.doc = norm(rec.doc);
      E.renderer.clear();
      E.changed();
      toastOk('Changes recovered', 'They will be saved now.');
    } else recovery.clear(E.project.id);
  } else if (rec && rec.revision !== E.revision) recovery.clear(E.project.id);

  // test hook (used by the automated tests)
  window.__studioEditor = E;

  return () => {
    E.pause();
    if (E.dirty) { saveRecovery(); E.save().catch(() => {}); }
    clearTimeout(saveTimer); clearTimeout(recoverTimer);
    document.removeEventListener('keydown', onKey);
    document.removeEventListener('paste', onPaste);
    document.removeEventListener('visibilitychange', onHide);
    window.removeEventListener('beforeunload', onUnload);
    E.view.dispose(); E.renderer.dispose();
    if (window.__studioEditor === E) delete window.__studioEditor;
  };
}
void raw;
