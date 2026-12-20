// Editing tools. Each tool: { cursor, down(E,p,drag), move, up, cancel, overlay(E,ctx,view), options(E,el), activate, deactivate }.
// p = { x, y (document units), sx, sy (screen px), pressure, shift, alt, ctrl }.
import { html, ic, toast, toastOk } from '../js/ui.js';
import { defaultLayer, findLayer, walkLayers, uid, LIMITS, FONT_FAMILIES } from '/shared/project-schema.js';
import { SHAPE_LIBRARY, SHAPE_NAMES } from '/shared/shape-library.js';
import { parseColor, toHex } from '/shared/animation-eval.js';
import { layerSize } from './renderer.js';
import { assets } from './assets.js';
import { HANDLES } from './canvas-view.js';

const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
const lerp = (a, b, u) => a + (b - a) * u;

// ── shared helpers ────────────────────────────────────────────────────
/** Local box of a layer (origin = its position). */
export function localBox(E, l) {
  if (l.type === 'group') return E.renderer.groupBounds(l);
  const { w, h } = layerSize(l);
  return { x0: -w / 2, y0: -h / 2, x1: w / 2, y1: h / 2 };
}
/** Move a layer by (dx,dy) in its parent space, shifting every position keyframe too (crop, canvas resize, align). */
export function shiftLayer(doc, id, dx, dy) {
  const l = findLayer(doc, id)?.layer;
  if (!l) return;
  l.x += dx; l.y += dy;
  for (const t of doc.animation.tracks) if (t.target === id && (t.prop === 'x' || t.prop === 'y')) for (const k of t.keys) k.v += t.prop === 'x' ? dx : dy;
}
function insertAbove(E, layer) {
  const p = E.primary() && E.find(E.primary().id);
  if (p) p.list.splice(p.index + 1, 0, layer); else E.doc.layers.push(layer);
}
/** Options bar renderer that only rebuilds when its key changes (keeps focus while typing). */
function bar(el, key, content, bind) {
  if (el.dataset.key === key) return;
  el.dataset.key = key;
  el.innerHTML = String(content);
  bind?.(el);
}
const btn = (action, label, icon = null, extra = '') => html`<button class="opt-btn ${extra}" data-opt="${action}">${icon ? ic(icon) : ''}<span>${label}</span></button>`;
function onOpt(el, handlers) {
  el.onclick = (e) => { const b = e.target.closest('[data-opt]'); if (b && handlers[b.dataset.opt]) handlers[b.dataset.opt](b.dataset, b); };
}
const pathFor = (m) => { const p = new Path2D(); if (m.shape === 'ellipse') p.ellipse(m.x + m.w / 2, m.y + m.h / 2, Math.abs(m.w / 2), Math.abs(m.h / 2), 0, 0, Math.PI * 2); else p.rect(m.x, m.y, m.w, m.h); return p; };
const normRect = (a, b) => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) });

/** Pixel canvas of an image/raster layer (cropped) as a new canvas. */
async function layerPixels(l) {
  const e = await assets.load(l.assetId);
  const cr = l.crop ?? { x: 0, y: 0, w: 1, h: 1 };
  const c = mk(e.w * cr.w, e.h * cr.h);
  c.getContext('2d').drawImage(e.img, cr.x * e.w, cr.y * e.h, cr.w * e.w, cr.h * e.h, 0, 0, c.width, c.height);
  return c;
}
/** Turn an image layer into an editable paint layer. The original upload is kept and can be restored. */
export async function rasterize(E, id) {
  const l = E.find(id)?.layer;
  if (!l || l.type !== 'image') return;
  const c = await layerPixels(l);
  const nid = assets.putCanvas(c);
  E.edit(() => {
    const t = E.find(id).layer;
    t.type = 'raster'; t.originalAssetId = t.originalAssetId ?? t.assetId; t.assetId = nid;
    delete t.crop; delete t.frameMode;
  });
  toastOk('Converted to a paint layer', 'The original upload is kept untouched; use “Restore original” to go back.');
}
/** Pixels of the composited artwork of one layer inside a document rect. */
function snapshotLayer(E, l, rect) {
  const D = E.doc;
  const tmp = { ...D, layers: [l], animation: { ...D.animation, effects: [], tracks: D.animation.tracks.filter((t) => t.target === l.id) }, background: { type: 'transparent' } };
  const full = mk(D.width, D.height);
  E.renderer.render(full.getContext('2d'), tmp, E.state.time, { scale: 1, background: false, effects: false });
  const out = mk(rect.w, rect.h);
  out.getContext('2d').drawImage(full, -rect.x, -rect.y);
  return out;
}

// ── paint target (brush, eraser, bucket on pixels) ──────────────────────
function paintTarget(E, { create = true } = {}) {
  const l = E.primary();
  if (l?.type === 'raster') {
    if (l.locked) { toast({ title: 'Layer is locked', body: 'Unlock it in the Layers panel to paint.', kind: 'error' }); return null; }
    if (!l.visible) { toast({ title: 'Layer is hidden', kind: 'error' }); return null; }
    return { layer: l, created: false };
  }
  if (!create) return null;
  const D = E.doc;
  const c = mk(D.width, D.height);
  const id = assets.putCanvas(c);
  const nl = defaultLayer('raster', { name: 'Paint', assetId: id, x: D.width / 2, y: D.height / 2, width: D.width, height: D.height });
  insertAbove(E, nl);
  E.state.sel = [nl.id];
  if (l && l.type !== 'raster') toast({ title: 'Painting on a new layer', body: `“${l.name}” stays untouched. Convert it to a paint layer in Properties to paint on it directly.`, timeout: 3500 });
  return { layer: nl, created: true };
}
/** Copy the layer's pixels into a fresh working canvas (so undo keeps the old pixels) and point the layer at it. */
function workingCanvas(E, l) {
  const e = assets.get(l.assetId);
  if (!e && l.assetId) { toast({ title: 'Still loading this layer…', kind: 'error' }); return null; }
  const c = e ? mk(e.w, e.h) : mk(l.width, l.height);
  if (e) c.getContext('2d').drawImage(e.img, 0, 0);
  const old = l.assetId;
  const id = assets.putCanvas(c);
  l.assetId = id;
  if (assets.isLocal(old)) assets.freeze(old);
  return c;
}
/** Matrix: document point → layer pixel. */
function pixelMatrix(E, l, canvas) {
  const hit = E.renderer.layerMatrix(E.doc, l.id, E.state.time);
  const { w, h } = layerSize(l);
  return new DOMMatrix().scale(canvas.width / w, canvas.height / h).translate(w / 2, h / 2).multiply(hit.m.inverse());
}
const brushSprites = new Map();
function brushSprite(r, hardness, color) {
  const key = `${Math.round(r * 4)}|${hardness}|${color}`;
  if (brushSprites.has(key)) return brushSprites.get(key);
  const s = Math.ceil(r * 2) + 2;
  const c = mk(s, s), x = c.getContext('2d');
  const [R, G, B] = parseColor(color);
  const g = x.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, r);
  g.addColorStop(0, `rgba(${R},${G},${B},1)`);
  g.addColorStop(Math.min(0.99, Math.max(0.01, hardness)), `rgba(${R},${G},${B},1)`);
  g.addColorStop(1, `rgba(${R},${G},${B},0)`);
  x.fillStyle = g; x.fillRect(0, 0, s, s);
  if (brushSprites.size > 60) brushSprites.clear();
  brushSprites.set(key, c);
  return c;
}

function paintTool(kind) {
  const cfg = (E) => (kind === 'eraser' ? E.state.eraser : E.state.brush);
  return {
    cursor: 'crosshair',
    down(E, p, d) {
      E.begin();
      const t = paintTarget(E, { create: kind === 'brush' });
      if (!t) { d.dead = true; E.end(); if (kind === 'eraser') toast({ title: 'Select a paint layer to erase', body: 'Erasing works on paint layers. Convert an image to a paint layer first (Properties → Convert to paint layer).', kind: 'error' }); return; }
      const l = E.find(t.layer.id).layer;
      const work = workingCanvas(E, l);
      if (!work) { d.dead = true; E.cancel(); return; }
      d.layer = l; d.work = work;
      d.base = mk(work.width, work.height); d.base.getContext('2d').drawImage(work, 0, 0);
      d.stroke = mk(work.width, work.height);
      d.M = pixelMatrix(E, l, work);
      d.scale = Math.sqrt(Math.abs(d.M.a * d.M.d - d.M.b * d.M.c));
      d.lastP = null; d.carry = 0;
      stamp(E, d, p);
      composite(E, d);
    },
    move(E, p, d) { if (!d.dead) { stamp(E, d, p); d.needs = true; composite(E, d); } },
    up(E, _p, d) { if (d.dead) return; composite(E, d); E.renderer.forget(d.layer.id); E.end(); },
    cancel(E, d) { if (!d.dead) E.renderer.forget(d.layer?.id); },
    overlay(E, ctx, view) {
      const h = E.state.hover;
      if (!h) return;
      const r = (cfg(E).size / 2) * E.state.zoom;
      ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(h.sx, h.sy, Math.max(2, r), 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.beginPath(); ctx.arc(h.sx, h.sy, Math.max(2, r) + 1, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
      void view;
    },
    options(E, el) {
      const c = cfg(E);
      bar(el, `${kind}|${c.size}|${c.hardness}|${c.opacity}|${c.pressure}|${E.state.color}`, html`
        <span class="opt-title">${kind === 'eraser' ? 'Eraser' : 'Brush'}</span>
        <label class="opt-range">Size <input type="range" min="1" max="400" value="${c.size}" data-k="size"><output>${c.size}</output></label>
        <label class="opt-range">Hardness <input type="range" min="0" max="1" step="0.05" value="${c.hardness}" data-k="hardness"><output>${Math.round(c.hardness * 100)}%</output></label>
        <label class="opt-range">Opacity <input type="range" min="0.05" max="1" step="0.05" value="${c.opacity}" data-k="opacity"><output>${Math.round(c.opacity * 100)}%</output></label>
        ${kind === 'brush' ? html`<label class="opt-check"><input type="checkbox" data-k="pressure" ${c.pressure ? 'checked' : ''}> Pen pressure</label>` : ''}
        ${E.state.marquee ? html`<span class="opt-note">Painting is limited to the selection</span>` : ''}
        ${kind === 'brush' ? btn('newlayer', 'New paint layer', 'plus') : ''}`, (root) => {
        root.querySelectorAll('[data-k]').forEach((inp) => inp.addEventListener('input', () => {
          c[inp.dataset.k] = inp.type === 'checkbox' ? inp.checked : Number(inp.value);
          const o = inp.parentElement.querySelector('output');
          if (o) o.textContent = inp.dataset.k === 'size' ? inp.value : `${Math.round(inp.value * 100)}%`;
          el.dataset.key = '';
        }));
        onOpt(root, { newlayer: () => { E.edit(() => { E.state.sel = []; paintTarget(E); }); E.refresh(); } });
      });
    },
  };
  function stamp(E, d, p) {
    const c = cfg(E);
    const pt = d.M.transformPoint(new DOMPoint(p.x, p.y));
    const pr = kind === 'brush' && c.pressure ? 0.2 + 0.8 * (p.pressure ?? 1) : 1;
    const r = Math.max(0.5, (c.size / 2) * d.scale * pr);
    const spr = brushSprite(r, c.hardness, kind === 'eraser' ? '#000000' : E.state.color.slice(0, 7));
    const sx = d.stroke.getContext('2d');
    const put = (x, y) => sx.drawImage(spr, x - spr.width / 2, y - spr.height / 2);
    if (!d.lastP) put(pt.x, pt.y);
    else {
      const dx = pt.x - d.lastP.x, dy = pt.y - d.lastP.y, dist = Math.hypot(dx, dy);
      const step = Math.max(0.6, r * 0.18);
      let u = step - d.carry;
      while (u <= dist) { put(d.lastP.x + (dx * u) / dist, d.lastP.y + (dy * u) / dist); u += step; }
      d.carry = dist - (u - step);
    }
    d.lastP = pt;
  }
  function composite(E, d) {
    const x = d.work.getContext('2d');
    x.save();
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.globalCompositeOperation = 'copy';
    x.drawImage(d.base, 0, 0);
    x.globalCompositeOperation = kind === 'eraser' ? 'destination-out' : 'source-over';
    if (E.state.marquee) { x.setTransform(d.M); x.clip(pathFor(E.state.marquee)); x.setTransform(1, 0, 0, 1, 0, 0); }
    x.globalAlpha = cfg(E).opacity;
    x.drawImage(d.stroke, 0, 0);
    x.restore();
    E.renderer.forget(d.layer.id);
  }
}

// ── move / transform ─────────────────────────────────────────────────
function snapTargets(E, exclude) {
  const D = E.doc, xs = [0, D.width / 2, D.width], ys = [0, D.height / 2, D.height];
  for (const g of D.view.guides) (g.axis === 'v' ? xs : ys).push(g.pos);
  for (const l of D.layers) {
    if (exclude.has(l.id) || !l.visible) continue;
    const b = E.view.layerBox(l.id);
    if (!b) continue;
    const pts = b.corners.map((c) => E.view.toDoc(c.x, c.y));
    const x0 = Math.min(...pts.map((q) => q.x)), x1 = Math.max(...pts.map((q) => q.x)), y0 = Math.min(...pts.map((q) => q.y)), y1 = Math.max(...pts.map((q) => q.y));
    xs.push(x0, (x0 + x1) / 2, x1); ys.push(y0, (y0 + y1) / 2, y1);
  }
  return { xs, ys };
}
function selectionDocBox(E, ids) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const id of ids) {
    const b = E.view.layerBox(id);
    if (!b) continue;
    for (const c of b.corners) { const q = E.view.toDoc(c.x, c.y); x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); }
  }
  return { x0, y0, x1, y1 };
}

function moveDown(E, p, d, { allowMarquee = false } = {}) {
  const S = E.state;
  // 1) transform handles
  const h = E.view.handleAt(p.sx, p.sy);
  if (h) {
    const l = E.primary();
    const hit = E.renderer.layerMatrix(E.doc, l.id, S.time);
    const al = hit.layer;
    d.mode = h.kind; d.id = l.id; d.l0 = { x: al.x, y: al.y, rotation: al.rotation, scaleX: al.scaleX, scaleY: al.scaleY };
    d.M0 = hit.parent.translate(al.x, al.y).rotate(al.rotation);
    d.P0 = new DOMMatrix().translate(al.x, al.y).rotate(al.rotation);
    if (h.kind === 'scale') {
      const b = localBox(E, al);
      const u = (h.hx + 1) / 2, v = (h.hy + 1) / 2;
      d.hx = h.hx; d.hy = h.hy;
      d.H0 = { x: lerp(b.x0, b.x1, u) * al.scaleX, y: lerp(b.y0, b.y1, v) * al.scaleY };
      d.A = { x: lerp(b.x0, b.x1, 1 - u) * al.scaleX, y: lerp(b.y0, b.y1, 1 - v) * al.scaleY };
    } else {
      const c = d.M0.transformPoint(new DOMPoint(0, 0));
      d.c = c; d.a0 = Math.atan2(p.y - c.y, p.x - c.x);
    }
    E.begin(); E.interacting = true;
    return;
  }
  // 2) guides
  const tol = 10 / S.zoom;
  const g = E.doc.view.guides.find((gd) => Math.abs((gd.axis === 'v' ? p.x : p.y) - gd.pos) < tol);
  const hitL = E.view.layerAt(p.x, p.y, { deep: p.ctrl });
  if (g && !hitL) { d.mode = 'guide'; d.guide = g.id; S.guideDrag = g.id; E.begin(); return; }
  // 3) layers
  if (hitL) {
    const id = p.ctrl ? hitL.layer.id : hitL.top.id;
    if (p.shift) { E.select(S.sel.includes(id) ? S.sel.filter((x) => x !== id) : [...S.sel, id]); }
    else if (!S.sel.includes(id) && !S.sel.some((sid) => containsLayer(E, sid, id))) E.select([id]);
  } else if (!insideSelection(E, p)) {
    if (allowMarquee) { d.mode = 'marquee'; return; }
    E.select([]);
    return;
  }
  const ids = S.sel.filter((id) => !E.find(id)?.layer.locked);
  if (!ids.length) return;
  d.mode = 'move';
  d.items = ids.map((id) => {
    const hit = E.renderer.layerMatrix(E.doc, id, S.time);
    return { id, x: hit.layer.x, y: hit.layer.y, inv: hit.parent.inverse() };
  });
  d.box = selectionDocBox(E, ids);
  d.targets = E.doc.view.snap ? snapTargets(E, new Set(ids)) : null;
  E.begin(); E.interacting = true;
}
const containsLayer = (E, gid, id) => { const g = E.find(gid)?.layer; let f = false; if (g?.children) walkLayers(g.children, (c) => { if (c.id === id) f = true; }); return f; };
function insideSelection(E, p) {
  for (const id of E.state.sel) {
    const b = E.view.layerBox(id);
    if (!b) continue;
    const q = b.hit.m.inverse().transformPoint(new DOMPoint(p.x, p.y));
    if (q.x >= b.b.x0 && q.x <= b.b.x1 && q.y >= b.b.y0 && q.y <= b.b.y1) return true;
  }
  return false;
}
function moveMove(E, p, d) {
  const S = E.state;
  if (d.mode === 'guide') {
    E.update((doc) => { const g = doc.view.guides.find((x) => x.id === d.guide); if (g) g.pos = Math.round(g.axis === 'v' ? p.x : p.y); });
    return;
  }
  if (d.mode === 'move') {
    let dx = p.x - d.start.x, dy = p.y - d.start.y;
    S.snapLines = [];
    if (d.targets) {
      const tol = 8 / S.zoom;
      const bx = [d.box.x0, (d.box.x0 + d.box.x1) / 2, d.box.x1].map((v) => v + dx), by = [d.box.y0, (d.box.y0 + d.box.y1) / 2, d.box.y1].map((v) => v + dy);
      let best = null;
      for (const t of d.targets.xs) for (const v of bx) if (Math.abs(t - v) < tol && (!best || Math.abs(t - v) < Math.abs(best.d))) best = { d: t - v, pos: t };
      if (best) { dx += best.d; S.snapLines.push({ axis: 'v', pos: best.pos }); }
      best = null;
      for (const t of d.targets.ys) for (const v of by) if (Math.abs(t - v) < tol && (!best || Math.abs(t - v) < Math.abs(best.d))) best = { d: t - v, pos: t };
      if (best) { dy += best.d; S.snapLines.push({ axis: 'h', pos: best.pos }); }
    }
    E.update((doc) => {
      for (const it of d.items) {
        const a = it.inv.transformPoint(new DOMPoint(d.start.x, d.start.y)), b = it.inv.transformPoint(new DOMPoint(d.start.x + dx, d.start.y + dy));
        E.setProp(doc, it.id, 'x', Math.round((it.x + b.x - a.x) * 100) / 100);
        E.setProp(doc, it.id, 'y', Math.round((it.y + b.y - a.y) * 100) / 100);
      }
    });
    return;
  }
  if (d.mode === 'rotate') {
    let r = d.l0.rotation + ((Math.atan2(p.y - d.c.y, p.x - d.c.x) - d.a0) * 180) / Math.PI;
    if (p.shift) r = Math.round(r / 15) * 15;
    else if (E.doc.view.snap) { const s = Math.round(r / 45) * 45; if (Math.abs(s - r) < 3) r = s; }
    E.update((doc) => E.setProp(doc, d.id, 'rotation', Math.round(r * 10) / 10));
    return;
  }
  if (d.mode === 'scale') {
    const q = d.M0.inverse().transformPoint(new DOMPoint(p.x, p.y));
    let kx = d.hx ? (q.x - d.A.x) / (d.H0.x - d.A.x || 1) : 1;
    let ky = d.hy ? (q.y - d.A.y) / (d.H0.y - d.A.y || 1) : 1;
    const corner = d.hx && d.hy;
    const prop = corner && (S.proportional !== p.shift);
    if (prop || E.hasTrack(d.id, 'scale')) {
      const vx = d.H0.x - d.A.x, vy = d.H0.y - d.A.y;
      const k = corner ? ((q.x - d.A.x) * vx + (q.y - d.A.y) * vy) / (vx * vx + vy * vy || 1) : d.hx ? kx : ky;
      kx = ky = k;
    }
    const clampK = (k) => (Math.abs(k) < 0.01 ? (k < 0 ? -0.01 : 0.01) : k);
    kx = clampK(kx); ky = clampK(ky);
    const O = d.P0.transformPoint(new DOMPoint(d.A.x * (1 - kx), d.A.y * (1 - ky)));
    E.update((doc) => {
      const l = findLayer(doc, d.id).layer;
      if (E.hasTrack(d.id, 'scale')) E.setProp(doc, d.id, 'scale', Math.abs(d.l0.scaleX * kx));
      else { l.scaleX = d.l0.scaleX * kx; l.scaleY = d.l0.scaleY * ky; }
      E.setProp(doc, d.id, 'x', Math.round(O.x * 100) / 100);
      E.setProp(doc, d.id, 'y', Math.round(O.y * 100) / 100);
    });
  }
}
function moveUp(E, p, d) {
  const S = E.state;
  E.interacting = false;
  if (d.mode === 'guide') {
    const g = E.doc.view.guides.find((x) => x.id === d.guide);
    const v = g?.axis === 'v' ? p.x : p.y, max = g?.axis === 'v' ? E.doc.width : E.doc.height;
    if (g && (v < -20 / S.zoom || v > max + 20 / S.zoom)) E.update((doc) => { doc.view.guides = doc.view.guides.filter((x) => x.id !== d.guide); });
    S.guideDrag = null;
  }
  E.end();
  E.refresh('all');
}

const transformOptions = (E, el) => {
  const l = E.primary();
  bar(el, `tr|${l?.id}|${E.state.proportional}|${E.doc.view.snap}|${E.state.tool}`, html`
    <span class="opt-title">${E.state.tool === 'move' ? 'Move' : 'Transform'}</span>
    <label class="opt-check"><input type="checkbox" data-k="proportional" ${E.state.proportional ? 'checked' : ''}> Keep proportions</label>
    <label class="opt-check"><input type="checkbox" data-k="snap" ${E.doc.view.snap ? 'checked' : ''}> Snap</label>
    ${l ? html`${btn('flipH', 'Flip H', 'flip')}${btn('flipV', 'Flip V', 'flip', 'rot90')}${btn('rotL', '−90°', 'rotate', 'mirror')}${btn('rotR', '+90°', 'rotate')}
      ${btn('center', 'Center', 'grid')}${btn('fit', 'Fit canvas', 't_transform')}${btn('reset', 'Reset', 'refresh')}` : html`<span class="opt-note">Tap a layer to select it. Drag handles to scale, the round handle to rotate. Two fingers zoom and pan.</span>`}`, (root) => {
    root.querySelector('[data-k=proportional]').onchange = (e) => { E.state.proportional = e.target.checked; };
    root.querySelector('[data-k=snap]').onchange = (e) => E.edit((doc) => { doc.view.snap = e.target.checked; });
    onOpt(root, {
      flipH: () => E.edit(() => E.selected().forEach((x) => { x.scaleX *= -1; })),
      flipV: () => E.edit(() => E.selected().forEach((x) => { x.scaleY *= -1; })),
      rotL: () => E.edit((doc) => E.selected().forEach((x) => E.setProp(doc, x.id, 'rotation', x.rotation - 90))),
      rotR: () => E.edit((doc) => E.selected().forEach((x) => E.setProp(doc, x.id, 'rotation', x.rotation + 90))),
      center: () => E.edit((doc) => E.selected().forEach((x) => { const h = E.find(x.id); if (h.parent) return; shiftLayer(doc, x.id, doc.width / 2 - x.x, doc.height / 2 - x.y); })),
      fit: () => E.edit((doc) => E.selected().forEach((x) => {
        const b = localBox(E, x), w = b.x1 - b.x0, h = b.y1 - b.y0;
        const k = Math.min(doc.width / w, doc.height / h);
        x.scaleX = Math.sign(x.scaleX) * k; x.scaleY = Math.sign(x.scaleY) * k; x.rotation = 0;
        if (!E.find(x.id).parent) shiftLayer(doc, x.id, doc.width / 2 - x.x, doc.height / 2 - x.y);
      })),
      reset: () => E.edit(() => E.selected().forEach((x) => { x.scaleX = 1; x.scaleY = 1; x.rotation = 0; })),
    });
  });
};

// ── crop ─────────────────────────────────────────────────────────────
function cropInit(E) {
  const l = E.primary();
  const S = E.state;
  if (S.cropMode === 'layer' && l && (l.type === 'image' || l.type === 'raster') && !l.locked) {
    const { w, h } = layerSize(l);
    S.crop = { mode: 'layer', id: l.id, x0: -w / 2, y0: -h / 2, x1: w / 2, y1: h / 2, ratio: null };
  } else S.crop = { mode: 'canvas', x0: 0, y0: 0, x1: E.doc.width, y1: E.doc.height, ratio: null };
}
function cropMatrix(E) {
  const c = E.state.crop;
  if (c.mode === 'canvas') return new DOMMatrix();
  return E.renderer.layerMatrix(E.doc, c.id, E.state.time)?.m ?? new DOMMatrix();
}
const cropPts = (c) => HANDLES.map(([hx, hy]) => ({ hx, hy, x: lerp(c.x0, c.x1, (hx + 1) / 2), y: lerp(c.y0, c.y1, (hy + 1) / 2) }));
async function applyCrop(E) {
  const c = E.state.crop;
  if (!c) return;
  const x0 = Math.min(c.x0, c.x1), x1 = Math.max(c.x0, c.x1), y0 = Math.min(c.y0, c.y1), y1 = Math.max(c.y0, c.y1);
  if (c.mode === 'canvas') {
    const W = Math.round(x1 - x0), H = Math.round(y1 - y0);
    if (W < LIMITS.minSize || H < LIMITS.minSize) { toast({ title: 'Crop area is too small', kind: 'error' }); return; }
    E.edit((doc) => {
      for (const l of doc.layers) shiftLayer(doc, l.id, -Math.round(x0), -Math.round(y0));
      for (const g of doc.view.guides) g.pos -= g.axis === 'v' ? Math.round(x0) : Math.round(y0);
      doc.width = Math.min(LIMITS.maxSize, W); doc.height = Math.min(LIMITS.maxSize, H);
    });
    E.view.fit();
    toastOk(`Canvas cropped to ${W} × ${Math.round(y1 - y0)}`);
  } else {
    const l = E.find(c.id)?.layer;
    if (!l) return;
    const { w, h } = layerSize(l);
    const r = { x0: Math.max(-w / 2, x0), x1: Math.min(w / 2, x1), y0: Math.max(-h / 2, y0), y1: Math.min(h / 2, y1) };
    if (r.x1 - r.x0 < 2 || r.y1 - r.y0 < 2) return;
    const center = new DOMMatrix().translate(l.x, l.y).rotate(l.rotation).scale(l.scaleX, l.scaleY).transformPoint(new DOMPoint((r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2));
    let newId = null;
    if (l.type === 'raster') {
      const e = await assets.load(l.assetId);
      const kx = e.w / w, ky = e.h / h;
      const cv = mk((r.x1 - r.x0) * kx, (r.y1 - r.y0) * ky);
      cv.getContext('2d').drawImage(e.img, -(r.x0 + w / 2) * kx, -(r.y0 + h / 2) * ky);
      newId = assets.putCanvas(cv);
    }
    E.edit((doc) => {
      const t = findLayer(doc, c.id).layer;
      if (t.type === 'image') {
        const cr = t.crop ?? { x: 0, y: 0, w: 1, h: 1 };
        t.crop = { x: cr.x + ((r.x0 + w / 2) / w) * cr.w, y: cr.y + ((r.y0 + h / 2) / h) * cr.h, w: ((r.x1 - r.x0) / w) * cr.w, h: ((r.y1 - r.y0) / h) * cr.h };
      } else t.assetId = newId;
      t.width = r.x1 - r.x0; t.height = r.y1 - r.y0;
      shiftLayer(doc, t.id, center.x - t.x, center.y - t.y);
    });
    toastOk('Layer cropped', l.type === 'image' ? 'The original upload is untouched — use “Restore original” to undo the crop at any time.' : '');
  }
  E.state.crop = null;
  cropInit(E);
  E.refresh();
}

// ── flood fill ───────────────────────────────────────────────────────
function floodFill(canvas, px, py, rgba, tol, mask) {
  const W = canvas.width, H = canvas.height;
  px = Math.floor(px); py = Math.floor(py);
  if (px < 0 || py < 0 || px >= W || py >= H) return 0;
  const x = canvas.getContext('2d', { willReadFrequently: true });
  const img = x.getImageData(0, 0, W, H), d = img.data;
  const i0 = (py * W + px) * 4;
  const t = [d[i0], d[i0 + 1], d[i0 + 2], d[i0 + 3]];
  const tl = tol * 2.55;
  const same = (i) => Math.abs(d[i] - t[0]) <= tl && Math.abs(d[i + 1] - t[1]) <= tl && Math.abs(d[i + 2] - t[2]) <= tl && Math.abs(d[i + 3] - t[3]) <= tl;
  const seen = new Uint8Array(W * H);
  const stack = [px, py];
  let n = 0;
  while (stack.length) {
    const y = stack.pop(), x0 = stack.pop();
    let xl = x0;
    while (xl >= 0 && !seen[y * W + xl] && same((y * W + xl) * 4) && (!mask || mask(xl, y))) xl--;
    xl++;
    let up = false, dn = false;
    for (let xx = xl; xx < W; xx++) {
      const k = y * W + xx;
      if (seen[k] || !same(k * 4) || (mask && !mask(xx, y))) break;
      seen[k] = 1; n++;
      const i = k * 4;
      d[i] = rgba[0]; d[i + 1] = rgba[1]; d[i + 2] = rgba[2]; d[i + 3] = rgba[3];
      if (y > 0) { const ku = k - W; const ok = !seen[ku] && same(ku * 4); if (ok && !up) { stack.push(xx, y - 1); up = true; } else if (!ok) up = false; }
      if (y < H - 1) { const kd = k + W; const ok = !seen[kd] && same(kd * 4); if (ok && !dn) { stack.push(xx, y + 1); dn = true; } else if (!ok) dn = false; }
    }
  }
  x.putImageData(img, 0, 0);
  return n;
}

// ── tool table ───────────────────────────────────────────────────────
export const TOOLS = {
  select: {
    cursor: 'crosshair',
    down(E, p, d) { d.origin = p; E.state.marquee = null; },
    move(E, p, d) { const r = normRect(d.origin, p); E.state.marquee = r.w * E.state.zoom > 3 ? { ...r, shape: E.state.marqueeShape } : null; },
    up(E, p, d) {
      const S = E.state;
      if (!S.marquee) { // a tap selects the layer under the finger
        const h = E.view.layerAt(p.x, p.y, { deep: p.ctrl });
        E.select(h ? [p.ctrl ? h.layer.id : h.top.id] : [], { add: p.shift });
        return;
      }
      const m = S.marquee;
      const ids = E.doc.layers.filter((l) => {
        if (!l.visible || l.locked) return false;
        const b = selectionDocBox(E, [l.id]);
        return b.x1 >= m.x && b.x0 <= m.x + m.w && b.y1 >= m.y && b.y0 <= m.y + m.h;
      }).map((l) => l.id);
      if (ids.length && !S.sel.length) E.select(ids); else E.refresh();
      void d;
    },
    options(E, el) {
      const S = E.state, l = E.primary();
      bar(el, `sel|${S.marqueeShape}|${!!S.marquee}|${l?.id}|${l?.type}`, html`
        <span class="opt-title">Selection</span>
        <div class="seg sm"><button data-opt="shape" data-v="rect" class="${S.marqueeShape === 'rect' ? 'active' : ''}">Rectangle</button><button data-opt="shape" data-v="ellipse" class="${S.marqueeShape === 'ellipse' ? 'active' : ''}">Ellipse</button></div>
        ${btn('all', 'Select all layers', 'layers')}
        ${S.marquee ? html`${btn('none', 'Deselect', 'x')}${btn('cropCanvas', 'Crop canvas to selection', 't_crop')}
          ${l && ['image', 'raster', 'shape', 'text'].includes(l.type) ? btn('copyNew', 'Copy to new layer', 'copy') : ''}
          ${l?.type === 'raster' ? btn('clear', 'Erase selected pixels', 't_eraser') : ''}
          ${l?.type === 'raster' ? btn('fill', 'Fill selection', 't_bucket') : ''}` : html`<span class="opt-note">Drag to draw a selection. It limits painting, filling and erasing.</span>`}`, (root) => onOpt(root, {
        shape: (dd) => { S.marqueeShape = dd.v; if (S.marquee) S.marquee.shape = dd.v; el.dataset.key = ''; E.refresh(); },
        all: () => E.select(E.doc.layers.map((x) => x.id)),
        none: () => { S.marquee = null; el.dataset.key = ''; E.refresh(); },
        cropCanvas: () => { const m = S.marquee; S.crop = { mode: 'canvas', x0: m.x, y0: m.y, x1: m.x + m.w, y1: m.y + m.h }; S.marquee = null; applyCrop(E); },
        copyNew: () => {
          const m = S.marquee, r = { x: Math.round(m.x), y: Math.round(m.y), w: Math.max(1, Math.round(m.w)), h: Math.max(1, Math.round(m.h)) };
          const c = snapshotLayer(E, l, r);
          if (m.shape === 'ellipse') { const x = c.getContext('2d'); x.globalCompositeOperation = 'destination-in'; x.beginPath(); x.ellipse(r.w / 2, r.h / 2, r.w / 2, r.h / 2, 0, 0, Math.PI * 2); x.fill(); }
          const id = assets.putCanvas(c);
          E.addLayers([defaultLayer('raster', { name: `${l.name} (piece)`.slice(0, 80), assetId: id, x: r.x + r.w / 2, y: r.y + r.h / 2, width: r.w, height: r.h })]);
          S.marquee = null;
        },
        clear: () => pixelOp(E, (x) => { x.globalCompositeOperation = 'destination-out'; x.fill(pathFor(S.marquee)); }),
        fill: () => pixelOp(E, (x) => { x.fillStyle = S.color; x.fill(pathFor(S.marquee)); }),
      }));
    },
  },
  move: { cursor: 'move', down: (E, p, d) => moveDown(E, p, d), move: (E, p, d) => d.mode && moveMove(E, p, d), up: (E, p, d) => d.mode && moveUp(E, p, d), cancel: (E) => { E.interacting = false; }, options: transformOptions },
  transform: { cursor: 'default', down: (E, p, d) => moveDown(E, p, d), move: (E, p, d) => d.mode && moveMove(E, p, d), up: (E, p, d) => d.mode && moveUp(E, p, d), cancel: (E) => { E.interacting = false; }, options: transformOptions },

  crop: {
    cursor: 'crosshair',
    activate(E) { const l = E.primary(); E.state.cropMode = l && (l.type === 'image' || l.type === 'raster') ? 'layer' : 'canvas'; cropInit(E); },
    deactivate(E) { E.state.crop = null; },
    down(E, p, d) {
      const S = E.state;
      if (!S.crop) cropInit(E);
      const M = cropMatrix(E);
      const q = M.inverse().transformPoint(new DOMPoint(p.x, p.y));
      const c = S.crop;
      const tol = 18 / S.zoom / Math.sqrt(Math.abs(M.a * M.d - M.b * M.c) || 1);
      const h = cropPts(c).find((pt) => Math.hypot(pt.x - q.x, pt.y - q.y) < tol);
      d.c0 = { ...c }; d.q0 = q; d.M = M;
      if (h) { d.mode = 'edge'; d.hx = h.hx; d.hy = h.hy; }
      else if (q.x > Math.min(c.x0, c.x1) && q.x < Math.max(c.x0, c.x1) && q.y > Math.min(c.y0, c.y1) && q.y < Math.max(c.y0, c.y1)) d.mode = 'pan';
      else { d.mode = 'new'; }
    },
    move(E, p, d) {
      const S = E.state, c = S.crop, c0 = d.c0;
      const q = d.M.inverse().transformPoint(new DOMPoint(p.x, p.y));
      const dx = q.x - d.q0.x, dy = q.y - d.q0.y;
      if (d.mode === 'pan') { c.x0 = c0.x0 + dx; c.x1 = c0.x1 + dx; c.y0 = c0.y0 + dy; c.y1 = c0.y1 + dy; }
      else if (d.mode === 'new') { c.x0 = d.q0.x; c.y0 = d.q0.y; c.x1 = q.x; c.y1 = q.y; }
      else { if (d.hx < 0) c.x0 = c0.x0 + dx; if (d.hx > 0) c.x1 = c0.x1 + dx; if (d.hy < 0) c.y0 = c0.y0 + dy; if (d.hy > 0) c.y1 = c0.y1 + dy; }
      if (c.ratio && d.mode !== 'pan') {
        const w = c.x1 - c.x0, h = Math.sign(c.y1 - c.y0 || 1) * Math.abs(w) / c.ratio;
        if (d.mode === 'edge' && d.hy < 0 && !d.hx) c.y0 = c.y1 - h; else c.y1 = c.y0 + h;
      }
    },
    up() {},
    dbl: (E) => applyCrop(E),
    overlay(E, ctx, view) {
      const c = E.state.crop;
      if (!c) return;
      const M = cropMatrix(E);
      const sp = (x, y) => { const q = M.transformPoint(new DOMPoint(x, y)); return view.toScreen(q.x, q.y); };
      const pts = [sp(c.x0, c.y0), sp(c.x1, c.y0), sp(c.x1, c.y1), sp(c.x0, c.y1)];
      ctx.save();
      ctx.beginPath(); ctx.rect(0, 0, view.size.w, view.size.h);
      pts.forEach((pt, i) => (i ? ctx.lineTo(pt.x, pt.y) : ctx.moveTo(pt.x, pt.y))); ctx.closePath();
      ctx.fillStyle = 'rgba(3,6,14,.62)'; ctx.fill('evenodd');
      ctx.beginPath(); pts.forEach((pt, i) => (i ? ctx.lineTo(pt.x, pt.y) : ctx.moveTo(pt.x, pt.y))); ctx.closePath();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 1;
      for (const u of [1 / 3, 2 / 3]) {
        const a = sp(lerp(c.x0, c.x1, u), c.y0), b = sp(lerp(c.x0, c.x1, u), c.y1); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        const a2 = sp(c.x0, lerp(c.y0, c.y1, u)), b2 = sp(c.x1, lerp(c.y0, c.y1, u)); ctx.beginPath(); ctx.moveTo(a2.x, a2.y); ctx.lineTo(b2.x, b2.y); ctx.stroke();
      }
      ctx.fillStyle = '#ffffff';
      for (const h of cropPts(c)) { const s = sp(h.x, h.y); ctx.fillRect(s.x - 7, s.y - 7, 14, 14); }
      ctx.restore();
    },
    options(E, el) {
      const S = E.state, c = S.crop, l = E.primary();
      const canLayer = l && (l.type === 'image' || l.type === 'raster');
      const w = c ? Math.round(Math.abs(c.x1 - c.x0)) : 0, h = c ? Math.round(Math.abs(c.y1 - c.y0)) : 0;
      bar(el, `crop|${c?.mode}|${c?.ratio}|${l?.id}|${w}x${h}`, html`
        <span class="opt-title">Crop</span>
        <div class="seg sm"><button data-opt="mode" data-v="canvas" class="${c?.mode === 'canvas' ? 'active' : ''}">Canvas</button><button data-opt="mode" data-v="layer" class="${c?.mode === 'layer' ? 'active' : ''}" ${canLayer ? '' : 'disabled'} title="${canLayer ? '' : 'Select an image layer first'}">Selected image</button></div>
        <div class="seg sm">${[['free', 'Free'], ['1', '1:1'], ['1.7778', '16:9'], ['0.5625', '9:16'], ['1.3333', '4:3']].map(([v, t]) => html`<button data-opt="ratio" data-v="${v}" class="${String(c?.ratio ?? 'free') === v ? 'active' : ''}">${t}</button>`)}</div>
        <span class="opt-note">${w} × ${h}</span>
        ${btn('apply', 'Apply crop', 'check', 'primary')}${btn('reset', 'Reset', 'refresh')}`, (root) => onOpt(root, {
        mode: (dd) => { S.cropMode = dd.v; cropInit(E); E.refresh(); },
        ratio: (dd) => { if (!S.crop) return; S.crop.ratio = dd.v === 'free' ? null : Number(dd.v); if (S.crop.ratio) { const cc = S.crop; cc.y1 = cc.y0 + Math.abs(cc.x1 - cc.x0) / cc.ratio; } E.refresh(); },
        apply: () => applyCrop(E),
        reset: () => { cropInit(E); E.refresh(); },
      }));
    },
  },

  brush: paintTool('brush'),
  eraser: paintTool('eraser'),

  shapes: {
    cursor: 'crosshair',
    down(E, p, d) {
      const S = E.state, lib = S.shape.preset ? SHAPE_LIBRARY[S.shape.preset] : null;
      E.begin();
      const shape = lib ? { kind: 'path', preset: S.shape.preset, d: lib.d, vb: lib.vb, rule: lib.rule ?? 'nonzero' } : { kind: S.shape.kind === 'rounded' ? 'rect' : S.shape.kind, radius: S.shape.kind === 'rounded' ? 40 : 0, sides: S.shape.kind === 'star' ? 5 : 6, inner: 0.45 };
      const l = defaultLayer('shape', {
        name: lib ? lib.label : { rect: 'Rectangle', rounded: 'Rounded rectangle', ellipse: 'Ellipse', polygon: 'Polygon', star: 'Star', line: 'Line' }[S.shape.kind],
        x: p.x, y: p.y, width: 1, height: 1, shape: { ...shape, fill: { type: 'solid', color: S.color, color2: S.color2, angle: 90 }, line: { width: 0, color: S.color2 } },
      });
      if (S.shape.kind === 'line' && !lib) { l.height = 8; l.shape.line = { width: 8, color: S.color }; }
      insertAbove(E, l);
      S.sel = [l.id];
      d.id = l.id; d.ratio = lib ? lib.vb[0] / lib.vb[1] : null;
    },
    move(E, p, d) {
      E.update((doc) => {
        const l = findLayer(doc, d.id).layer, s = d.start;
        if (l.shape.kind === 'line') {
          const len = Math.hypot(p.x - s.x, p.y - s.y);
          l.width = Math.max(1, len); l.x = (s.x + p.x) / 2; l.y = (s.y + p.y) / 2;
          l.rotation = (Math.atan2(p.y - s.y, p.x - s.x) * 180) / Math.PI;
          return;
        }
        let w = Math.abs(p.x - s.x), h = Math.abs(p.y - s.y);
        if (p.shift || d.ratio || E.state.proportional && ['polygon', 'star'].includes(l.shape.kind)) {
          const r = d.ratio ?? 1;
          if (w / r > h) h = w / r; else w = h * r;
        }
        l.width = Math.max(1, w); l.height = Math.max(1, h);
        l.x = s.x + (Math.sign(p.x - s.x) * l.width) / 2; l.y = s.y + (Math.sign(p.y - s.y) * l.height) / 2;
      });
    },
    up(E, p, d) {
      const l = E.find(d.id)?.layer;
      if (l && l.width * E.state.zoom < 6 && l.shape.kind !== 'line') {
        const r = d.ratio ?? 1, s = Math.min(E.doc.width, E.doc.height) * 0.3;
        E.update(() => { l.width = r >= 1 ? s : s * r; l.height = r >= 1 ? s / r : s; l.x = p.x; l.y = p.y; });
      }
      E.end();
      E.select([d.id]);
      E.setTool('move');
    },
    options(E, el) {
      const S = E.state;
      bar(el, `shape|${S.shape.kind}|${S.shape.preset}`, html`
        <span class="opt-title">Shapes</span>
        <div class="seg sm">${[['rect', 'Rectangle'], ['rounded', 'Rounded'], ['ellipse', 'Ellipse'], ['polygon', 'Polygon'], ['star', 'Star'], ['line', 'Line']].map(([k, t]) => html`<button data-opt="kind" data-v="${k}" class="${!S.shape.preset && S.shape.kind === k ? 'active' : ''}">${t}</button>`)}</div>
        <div class="shape-lib">${SHAPE_NAMES.map((n) => html`<button data-opt="preset" data-v="${n}" class="${S.shape.preset === n ? 'active' : ''}" title="${SHAPE_LIBRARY[n].label}" aria-label="${SHAPE_LIBRARY[n].label}"><svg viewBox="0 0 ${SHAPE_LIBRARY[n].vb[0]} ${SHAPE_LIBRARY[n].vb[1]}"><path d="${SHAPE_LIBRARY[n].d}" fill-rule="${SHAPE_LIBRARY[n].rule ?? 'nonzero'}"/></svg></button>`)}</div>
        <span class="opt-note">Drag on the canvas · uses the primary color</span>`, (root) => onOpt(root, {
        kind: (dd) => { S.shape = { kind: dd.v, preset: null }; el.dataset.key = ''; E.refresh(); },
        preset: (dd) => { S.shape = { kind: 'path', preset: dd.v }; el.dataset.key = ''; E.refresh(); },
      }));
    },
  },

  text: {
    cursor: 'text',
    down() {},
    up(E, p) {
      const h = E.view.layerAt(p.x, p.y, { deep: true });
      if (h?.layer.type === 'text') { E.select([h.layer.id]); focusText(E); return; }
      const l = defaultLayer('text', { name: 'Text', x: p.x, y: p.y });
      l.text.value = 'Your text';
      l.text.size = Math.round(Math.min(E.doc.width, E.doc.height) / 10);
      l.text.fill = { type: 'solid', color: E.state.color, color2: E.state.color2, angle: 90 };
      E.syncTextSize(l);
      E.addLayers([l]);
      focusText(E, true);
    },
    options(E, el) {
      const l = E.primary();
      if (l?.type !== 'text') { bar(el, 'text|none', html`<span class="opt-title">Text</span><span class="opt-note">Tap the canvas to add text, or tap a text layer to edit it.</span>`); return; }
      const t = l.text;
      bar(el, `text|${l.id}|${t.family}|${t.weight}|${t.align}|${t.italic}|${t.uppercase}`, html`
        <span class="opt-title">Text</span>
        <textarea class="opt-text" data-k="value" rows="1" aria-label="Text content">${t.value}</textarea>
        <select data-k="family" aria-label="Font">${FONT_FAMILIES.map((f) => html`<option ${f === t.family ? 'selected' : ''}>${f}</option>`)}</select>
        <label class="opt-num">Size <input type="number" min="4" max="2000" value="${Math.round(t.size)}" data-k="size"></label>
        <select data-k="weight" aria-label="Weight">${[[300, 'Light'], [400, 'Regular'], [600, 'Semibold'], [700, 'Bold'], [900, 'Black']].map(([v, n]) => html`<option value="${v}" ${v === t.weight ? 'selected' : ''}>${n}</option>`)}</select>
        <div class="seg sm">${['left', 'center', 'right'].map((a) => html`<button data-opt="align" data-v="${a}" class="${t.align === a ? 'active' : ''}">${a[0].toUpperCase() + a.slice(1)}</button>`)}</div>
        <button class="opt-btn ${t.italic ? 'active' : ''}" data-opt="italic"><em>I</em></button>
        <button class="opt-btn ${t.uppercase ? 'active' : ''}" data-opt="upper">AA</button>`, (root) => {
        const set = (fn, key) => E.edit(() => { const x = E.find(l.id).layer; fn(x.text); E.syncTextSize(x); }, { key, source: 'panel' });
        const ta = root.querySelector('[data-k=value]');
        ta.addEventListener('input', () => set((x) => { x.value = ta.value || ' '; }, `txt${l.id}`));
        root.querySelector('[data-k=family]').onchange = (e) => set((x) => { x.family = e.target.value; });
        root.querySelector('[data-k=size]').oninput = (e) => set((x) => { x.size = Math.max(4, Number(e.target.value) || 4); }, `tsz${l.id}`);
        root.querySelector('[data-k=weight]').onchange = (e) => set((x) => { x.weight = Number(e.target.value); });
        onOpt(root, {
          align: (dd) => set((x) => { x.align = dd.v; }),
          italic: () => set((x) => { x.italic = !x.italic; }),
          upper: () => set((x) => { x.uppercase = !x.uppercase; }),
        });
      });
    },
  },

  bucket: {
    cursor: 'crosshair',
    down() {},
    async up(E, p) {
      const S = E.state;
      // the selected layer wins when the tap is inside it (like other editors); otherwise the topmost layer under the tap
      const sel = E.primary();
      const inSel = sel && sel.type !== 'group' && sel.visible && (() => { const b = E.view.layerBox(sel.id); if (!b) return false; const q = b.hit.m.inverse().transformPoint(new DOMPoint(p.x, p.y)); return q.x >= b.b.x0 && q.x <= b.b.x1 && q.y >= b.b.y0 && q.y <= b.b.y1; })();
      const l = inSel ? sel : E.view.layerAt(p.x, p.y, { deep: true })?.layer ?? null;
      if (!l) { E.edit((doc) => { doc.background = { ...doc.background, type: 'color', color: S.color.slice(0, 7) }; }); toastOk('Background filled'); return; }
      if (l.locked) { toast({ title: 'Layer is locked', kind: 'error' }); return; }
      if (l.type === 'shape') { E.edit(() => { E.find(l.id).layer.shape.fill = { ...l.shape.fill, type: 'solid', color: S.color }; }); return; }
      if (l.type === 'text') { E.edit(() => { E.find(l.id).layer.text.fill = { ...l.text.fill, type: 'solid', color: S.color }; }); return; }
      if (l.type === 'image') {
        toast({ title: 'Filling a copy of the image', body: 'The image becomes a paint layer; its original upload stays untouched.', timeout: 3500 });
        await rasterize(E, l.id);
      }
      const target = E.find(l.id).layer;
      E.select([target.id]);
      E.begin();
      const work = workingCanvas(E, target);
      if (!work) { E.cancel(); return; }
      const M = pixelMatrix(E, target, work);
      const q = M.transformPoint(new DOMPoint(p.x, p.y));
      let mask = null;
      if (S.marquee) {
        const inv = M.inverse(), m = S.marquee, ell = m.shape === 'ellipse';
        mask = (x, y) => { const dp = inv.transformPoint(new DOMPoint(x + 0.5, y + 0.5)); if (ell) { const u = (dp.x - m.x - m.w / 2) / (m.w / 2), v = (dp.y - m.y - m.h / 2) / (m.h / 2); return u * u + v * v <= 1; } return dp.x >= m.x && dp.x <= m.x + m.w && dp.y >= m.y && dp.y <= m.y + m.h; };
      }
      const [r, g, b, a] = parseColor(S.color);
      floodFill(work, q.x, q.y, [r, g, b, Math.round(a * 255)], S.tolerance, mask);
      E.renderer.forget(target.id);
      E.end();
    },
    options(E, el) {
      bar(el, `bucket|${E.state.tolerance}`, html`<span class="opt-title">Paint bucket</span>
        <label class="opt-range">Tolerance <input type="range" min="0" max="100" value="${E.state.tolerance}" data-k="tol"><output>${E.state.tolerance}</output></label>
        <span class="opt-note">Tap pixels to flood-fill · tap a shape or text to recolor it · tap empty canvas to fill the background</span>`, (root) => {
        const i = root.querySelector('[data-k=tol]');
        i.oninput = () => { E.state.tolerance = Number(i.value); i.nextElementSibling.textContent = i.value; };
      });
    },
  },

  picker: {
    cursor: 'crosshair',
    down(E, p) { pick(E, p); },
    move(E, p) { pick(E, p); },
    up() {},
    options(E, el) { bar(el, 'picker', html`<span class="opt-title">Color picker</span><span class="opt-note">Tap or drag over the artwork to pick a color</span>`); },
  },

  zoom: {
    cursor: 'zoom-in',
    down() {},
    up(E, p, d) { if (Math.hypot(p.sx - d.start.sx, p.sy - d.start.sy) < 8) E.view.zoomBy(E.state.zoomOut || p.alt ? 1 / 1.6 : 1.6, p.sx, p.sy); },
    options(E, el) {
      bar(el, `zoom|${E.state.zoomOut}`, html`<span class="opt-title">Zoom</span>
        <div class="seg sm"><button data-opt="dir" data-v="in" class="${E.state.zoomOut ? '' : 'active'}">Zoom in</button><button data-opt="dir" data-v="out" class="${E.state.zoomOut ? 'active' : ''}">Zoom out</button></div>
        ${btn('fit', 'Fit to screen', 'fullscreen')}${btn('one', 'Actual size', 't_zoom')}<span class="opt-note">Pinch with two fingers anywhere to zoom smoothly</span>`, (root) => onOpt(root, {
        dir: (dd) => { E.state.zoomOut = dd.v === 'out'; el.dataset.key = ''; E.refresh(); },
        fit: () => E.view.fit(), one: () => E.view.setZoom(1),
      }));
    },
  },

  hand: {
    cursor: 'grab', pausesPlayback: false,
    down(E, p, d) { d.px = E.state.panX; d.py = E.state.panY; },
    move(E, p, d) { E.state.panX = d.px + p.sx - d.start.sx; E.state.panY = d.py + p.sy - d.start.sy; },
    up() {},
    options(E, el) { bar(el, 'hand', html`<span class="opt-title">Hand</span><span class="opt-note">Drag to move around the canvas</span>${btn('fit', 'Fit to screen', 'fullscreen')}`, (root) => onOpt(root, { fit: () => E.view.fit() })); },
  },
};

function pick(E, p) {
  const c = E.view.sample(p.x, p.y);
  if (!c || c.a === 0) return;
  E.setColor(toHex([c.r, c.g, c.b]));
}
function focusText(E, selectAll = false) {
  setTimeout(() => {
    const ta = E.root.querySelector('[data-options] [data-k=value]');
    if (ta) { ta.focus(); if (selectAll) ta.select(); }
  }, 30);
}
async function pixelOp(E, fn) {
  const l = E.primary();
  if (l?.type !== 'raster' || !E.state.marquee) return;
  E.begin();
  const work = workingCanvas(E, l);
  if (!work) { E.cancel(); return; }
  const x = work.getContext('2d');
  x.save(); x.setTransform(pixelMatrix(E, l, work)); fn(x); x.restore();
  E.renderer.forget(l.id);
  E.end();
}

/** Add guides at the canvas center (View menu). */
export function addGuide(E, axis, pos) {
  E.edit((doc) => { doc.view.guides.push({ id: uid('gd'), axis, pos: Math.round(pos ?? (axis === 'v' ? doc.width / 2 : doc.height / 2)) }); });
}
