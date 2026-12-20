// The editor canvas: zoom/pan (wheel, pinch, buttons), checkerboard transparency, grid & guides, selection
// handles, marquee and crop overlays, and routing of pointer input to the active tool.
import { walkLayers } from '/shared/project-schema.js';
import { layerSize } from './renderer.js';
import { TOOLS } from './tools.js';

const HANDLE = 22; // touch-friendly handle size (CSS px)
export const HANDLES = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]];

export function createCanvasView(E, stage, canvas) {
  const S = E.state;
  const ctx = canvas.getContext('2d');
  let dpr = 1, cw = 0, ch = 0;
  const art = document.createElement('canvas');
  const actx = art.getContext('2d', { willReadFrequently: false });
  let artScale = 1;
  let checker = null;

  function resize() {
    const r = stage.getBoundingClientRect();
    dpr = Math.min(2, window.devicePixelRatio || 1);
    cw = r.width; ch = r.height;
    canvas.width = Math.max(1, Math.round(cw * dpr)); canvas.height = Math.max(1, Math.round(ch * dpr));
    canvas.style.width = `${cw}px`; canvas.style.height = `${ch}px`;
    if (!S.fitted) fit(); else draw();
  }
  const ro = new ResizeObserver(resize);
  ro.observe(stage);

  function fit() {
    if (!cw) return;
    const pad = 40;
    const z = Math.min((cw - pad * 2) / E.doc.width, (ch - pad * 2) / E.doc.height);
    S.zoom = Math.max(0.02, Math.min(32, z));
    S.panX = (cw - E.doc.width * S.zoom) / 2; S.panY = (ch - E.doc.height * S.zoom) / 2;
    S.fitted = true;
    draw();
  }
  function setZoom(z, cx = cw / 2, cy = ch / 2) {
    z = Math.max(0.02, Math.min(32, z));
    const dx = (cx - S.panX) / S.zoom, dy = (cy - S.panY) / S.zoom;
    S.zoom = z;
    S.panX = cx - dx * z; S.panY = cy - dy * z;
    draw();
  }
  const zoomBy = (k, cx, cy) => setZoom(S.zoom * k, cx, cy);
  const toDoc = (sx, sy) => ({ x: (sx - S.panX) / S.zoom, y: (sy - S.panY) / S.zoom });
  const toScreen = (x, y) => ({ x: x * S.zoom + S.panX, y: y * S.zoom + S.panY });
  const local = (e) => { const r = canvas.getBoundingClientRect(); return { sx: e.clientX - r.left, sy: e.clientY - r.top }; };

  function checkerPattern() {
    if (checker) return checker;
    const c = document.createElement('canvas');
    c.width = c.height = 16;
    const x = c.getContext('2d');
    x.fillStyle = '#2a3040'; x.fillRect(0, 0, 16, 16);
    x.fillStyle = '#353c4f'; x.fillRect(0, 0, 8, 8); x.fillRect(8, 8, 8, 8);
    checker = ctx.createPattern(c, 'repeat');
    return checker;
  }

  /** The selection box of a layer in screen space (4 corners) plus its matrix. */
  function layerBox(id) {
    const hit = E.renderer.layerMatrix(E.doc, id, S.time);
    if (!hit) return null;
    const l = hit.layer;
    let b;
    if (l.type === 'group') b = E.renderer.groupBounds(l);
    else { const { w, h } = layerSize(l); b = { x0: -w / 2, y0: -h / 2, x1: w / 2, y1: h / 2 }; }
    const pt = (u, v) => { const p = hit.m.transformPoint(new DOMPoint(b.x0 + (b.x1 - b.x0) * u, b.y0 + (b.y1 - b.y0) * v)); return toScreen(p.x, p.y); };
    return { hit, b, corners: [pt(0, 0), pt(1, 0), pt(1, 1), pt(0, 1)], pt };
  }
  /** Screen position of transform handles for the primary selection. */
  function handles() {
    const l = E.primary();
    if (!l || S.sel.length !== 1 || l.locked) return null;
    const box = layerBox(l.id);
    if (!box) return null;
    const list = HANDLES.map(([hx, hy]) => ({ hx, hy, ...box.pt((hx + 1) / 2, (hy + 1) / 2) }));
    const top = box.pt(0.5, 0), c = box.pt(0.5, 0.5);
    const dx = top.x - c.x, dy = top.y - c.y, len = Math.hypot(dx, dy) || 1;
    const rot = { x: top.x + (dx / len) * 44, y: top.y + (dy / len) * 44 };
    return { box, list, rot, top };
  }
  function handleAt(sx, sy) {
    const h = handles();
    if (!h) return null;
    if (Math.hypot(sx - h.rot.x, sy - h.rot.y) < HANDLE) return { kind: 'rotate' };
    for (const p of h.list) if (Math.hypot(sx - p.x, sy - p.y) < HANDLE * 0.75) return { kind: 'scale', hx: p.hx, hy: p.hy };
    return null;
  }

  /** Topmost visible, unlocked layer under a document point. Returns { layer, top } (top = its top-level ancestor). */
  function layerAt(x, y, { deep = false } = {}) {
    const order = [];
    walkLayers(E.doc.layers, (l, parent) => { order.push({ l, parent }); if (!l.visible) return false; });
    const topOf = (id) => E.doc.layers.find((t) => t.id === id || containsId(t, id));
    for (let i = order.length - 1; i >= 0; i--) {
      const { l } = order[i];
      if (!l.visible || l.type === 'group') continue;
      const hit = E.renderer.layerMatrix(E.doc, l.id, S.time);
      if (!hit) continue;
      const q = hit.m.inverse().transformPoint(new DOMPoint(x, y));
      const { w, h } = layerSize(l);
      if (Math.abs(q.x) <= w / 2 && Math.abs(q.y) <= h / 2) {
        if (l.type === 'image' || l.type === 'raster') { // ignore fully transparent pixels
          const a = alphaAt(x, y);
          if (a !== null && a < 8 && !insideOtherwise(l)) continue;
        }
        const top = topOf(l.id);
        if (!deep && top.locked) continue;
        if (deep && l.locked) continue;
        return { layer: l, top };
      }
    }
    return null;
  }
  const insideOtherwise = (l) => l.style.stroke.enabled || l.style.glow.enabled;
  const containsId = (g, id) => { let f = false; if (g.children) walkLayers(g.children, (c) => { if (c.id === id) f = true; }); return f; };
  function alphaAt(x, y) {
    try {
      const px = Math.floor(x * artScale), py = Math.floor(y * artScale);
      if (px < 0 || py < 0 || px >= art.width || py >= art.height) return null;
      return actx.getImageData(px, py, 1, 1).data[3];
    } catch { return null; }
  }
  /** Color of the rendered artwork at a document point (color picker). */
  function sample(x, y) {
    const px = Math.floor(x * artScale), py = Math.floor(y * artScale);
    if (px < 0 || py < 0 || px >= art.width || py >= art.height) return null;
    const d = actx.getImageData(px, py, 1, 1).data;
    return { r: d[0], g: d[1], b: d[2], a: d[3] };
  }

  // ── drawing ─────────────────────────────────────────────────────────
  function draw() {
    if (!cw) return;
    const D = E.doc;
    // Render the artwork at (about) the on-screen resolution, capped to keep big documents fast.
    const want = S.zoom * dpr * (S.playing ? Math.max(0.5, S.quality) : 1);
    const cap = Math.min(1, 4096 / Math.max(D.width, D.height));
    artScale = Math.max(0.05, Math.min(want, cap * 2, cap * 4));
    artScale = Math.min(artScale, 4096 / Math.max(D.width, D.height));
    const aw = Math.max(1, Math.round(D.width * artScale)), ah = Math.max(1, Math.round(D.height * artScale));
    if (art.width !== aw || art.height !== ah) { art.width = aw; art.height = ah; }
    const hide = TOOLS[S.tool]?.hide?.(E) ?? null;
    E.renderer.render(actx, D, S.time, { scale: artScale, background: true, quality: S.quality, effects: S.reducedMotion && !S.playing ? true : true, hide });

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cw, ch);
    const x0 = S.panX, y0 = S.panY, w = D.width * S.zoom, h = D.height * S.zoom;
    // canvas shadow + transparency checkerboard
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = 24;
    ctx.fillStyle = checkerPattern();
    ctx.fillRect(x0, y0, w, h);
    ctx.restore();
    ctx.imageSmoothingEnabled = S.zoom < 4;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(art, x0, y0, w, h);

    // effects may draw outside the canvas bounds; dim that area so the export frame is clear
    ctx.save();
    ctx.strokeStyle = 'rgba(46,230,255,.35)'; ctx.lineWidth = 1;
    ctx.strokeRect(x0 - 0.5, y0 - 0.5, w + 1, h + 1);
    ctx.restore();

    const view = D.view;
    if (view.grid.show) {
      const step = view.grid.size * S.zoom;
      if (step >= 6) {
        ctx.save();
        ctx.beginPath();
        for (let gx = view.grid.size; gx < D.width; gx += view.grid.size) { const sx = Math.round(x0 + gx * S.zoom) + 0.5; ctx.moveTo(sx, y0); ctx.lineTo(sx, y0 + h); }
        for (let gy = view.grid.size; gy < D.height; gy += view.grid.size) { const sy = Math.round(y0 + gy * S.zoom) + 0.5; ctx.moveTo(x0, sy); ctx.lineTo(x0 + w, sy); }
        ctx.strokeStyle = 'rgba(160,190,255,.16)'; ctx.lineWidth = 1; ctx.stroke();
        ctx.restore();
      }
    }
    if (view.safeArea) {
      ctx.save(); ctx.setLineDash([6, 6]); ctx.strokeStyle = 'rgba(57,255,136,.45)';
      ctx.strokeRect(x0 + w * 0.1, y0 + h * 0.1, w * 0.8, h * 0.8); ctx.restore();
    }
    for (const g of view.guides) {
      ctx.save();
      ctx.strokeStyle = g.id === S.guideDrag ? '#ffffff' : 'rgba(255,61,242,.85)'; ctx.lineWidth = 1;
      ctx.beginPath();
      if (g.axis === 'v') { const sx = Math.round(x0 + g.pos * S.zoom) + 0.5; ctx.moveTo(sx, 0); ctx.lineTo(sx, ch); }
      else { const sy = Math.round(y0 + g.pos * S.zoom) + 0.5; ctx.moveTo(0, sy); ctx.lineTo(cw, sy); }
      ctx.stroke(); ctx.restore();
    }
    if (S.snapLines?.length) {
      ctx.save(); ctx.strokeStyle = '#39ff88'; ctx.setLineDash([4, 4]); ctx.lineWidth = 1;
      for (const s of S.snapLines) {
        ctx.beginPath();
        if (s.axis === 'v') { const sx = Math.round(x0 + s.pos * S.zoom) + 0.5; ctx.moveTo(sx, 0); ctx.lineTo(sx, ch); }
        else { const sy = Math.round(y0 + s.pos * S.zoom) + 0.5; ctx.moveTo(0, sy); ctx.lineTo(cw, sy); }
        ctx.stroke();
      }
      ctx.restore();
    }

    // selection outlines
    const showHandles = ['move', 'transform', 'select'].includes(S.tool) && !S.playing;
    for (const id of S.sel) {
      const box = layerBox(id);
      if (!box) continue;
      ctx.save();
      ctx.beginPath();
      box.corners.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.closePath();
      ctx.strokeStyle = box.hit.layer.locked ? 'rgba(255,176,46,.8)' : '#2ee6ff'; ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();
    }
    if (showHandles && S.tool !== 'select') {
      const h = handles();
      if (h) {
        ctx.save();
        ctx.strokeStyle = '#2ee6ff'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(h.top.x, h.top.y); ctx.lineTo(h.rot.x, h.rot.y); ctx.stroke();
        ctx.fillStyle = '#0b1020';
        ctx.beginPath(); ctx.arc(h.rot.x, h.rot.y, 9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#2ee6ff'; ctx.beginPath(); ctx.arc(h.rot.x, h.rot.y, 3.5, 0, Math.PI * 2); ctx.fill();
        for (const p of h.list) {
          ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#1f6bff';
          ctx.beginPath(); ctx.rect(p.x - 6, p.y - 6, 12, 12); ctx.fill(); ctx.stroke();
        }
        ctx.restore();
      }
    }
    // marquee
    if (S.marquee) {
      const m = S.marquee, a = toScreen(m.x, m.y);
      ctx.save();
      ctx.lineWidth = 1; ctx.setLineDash([6, 4]);
      ctx.lineDashOffset = -(performance.now() / 60) % 10;
      ctx.beginPath();
      if (m.shape === 'ellipse') ctx.ellipse(a.x + (m.w * S.zoom) / 2, a.y + (m.h * S.zoom) / 2, Math.abs(m.w * S.zoom) / 2, Math.abs(m.h * S.zoom) / 2, 0, 0, Math.PI * 2);
      else ctx.rect(a.x, a.y, m.w * S.zoom, m.h * S.zoom);
      ctx.strokeStyle = '#000'; ctx.stroke();
      ctx.strokeStyle = '#fff'; ctx.lineDashOffset += 5; ctx.stroke();
      ctx.restore();
    }
    TOOLS[S.tool]?.overlay?.(E, ctx, api);
    const zv = E.root.querySelector('[data-zoomval]');
    if (zv) zv.textContent = `${Math.round(S.zoom * 100)}%`;
  }

  // ── input ───────────────────────────────────────────────────────────
  const pointers = new Map();
  let gesture = null; // two-finger pinch/pan
  let active = null;  // tool drag in progress
  const ptInfo = (e) => {
    const { sx, sy } = local(e);
    const d = toDoc(sx, sy);
    return { ...d, sx, sy, pressure: e.pointerType === 'pen' || (e.pointerType === 'touch' && e.pressure > 0 && e.pressure !== 0.5) ? e.pressure || 0.5 : 1, pointerType: e.pointerType, shift: e.shiftKey, alt: e.altKey, ctrl: e.ctrlKey || e.metaKey, button: e.button, time: e.timeStamp };
  };
  function startGesture() {
    const [a, b] = [...pointers.values()];
    gesture = { d: Math.hypot(a.sx - b.sx, a.sy - b.sy), cx: (a.sx + b.sx) / 2, cy: (a.sy + b.sy) / 2, zoom: S.zoom, panX: S.panX, panY: S.panY };
  }
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    const p = ptInfo(e);
    pointers.set(e.pointerId, p);
    if (pointers.size === 2) {
      // a second finger turns any stroke into a pinch-zoom
      if (active) { active.tool.cancel?.(E, active); E.cancel(); active = null; }
      startGesture();
      return;
    }
    if (pointers.size > 2 || e.button === 1 || e.button === 2) {
      if (e.button === 1) active = { tool: TOOLS.hand, pan: true };
      else return;
    }
    const tool = e.button === 1 ? TOOLS.hand : TOOLS[S.tool];
    if (!tool) return;
    if (S.playing && tool.pausesPlayback !== false) E.pause();
    active = { tool, start: p, last: p, pid: e.pointerId };
    try { tool.down?.(E, p, active); } catch (err) { console.error(err); active = null; }
    draw();
  });
  canvas.addEventListener('pointermove', (e) => {
    const p = ptInfo(e);
    if (pointers.has(e.pointerId)) pointers.set(e.pointerId, p);
    if (gesture && pointers.size >= 2) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a.sx - b.sx, a.sy - b.sy), cx = (a.sx + b.sx) / 2, cy = (a.sy + b.sy) / 2;
      const z = Math.max(0.02, Math.min(32, gesture.zoom * (d / Math.max(1, gesture.d))));
      const dx = (gesture.cx - gesture.panX) / gesture.zoom, dy = (gesture.cy - gesture.panY) / gesture.zoom;
      S.zoom = z; S.panX = cx - dx * z; S.panY = cy - dy * z;
      E.requestRender();
      return;
    }
    S.hover = p;
    if (active && active.pid === e.pointerId) {
      const events = e.getCoalescedEvents?.() ?? [e];
      for (const ce of events.length ? events : [e]) {
        const cp = ptInfo(ce);
        try { active.tool.move?.(E, cp, active); } catch (err) { console.error(err); }
        active.last = cp;
      }
      E.requestRender();
    } else if (TOOLS[S.tool]?.hover) { TOOLS[S.tool].hover(E, p); E.requestRender(); }
    canvas.style.cursor = cursorFor(p);
  });
  const finish = (e, cancelled = false) => {
    pointers.delete(e.pointerId);
    if (gesture) { if (pointers.size < 2) gesture = null; return; }
    if (active && active.pid === e.pointerId) {
      const a = active; active = null;
      try { cancelled ? (a.tool.cancel?.(E, a), E.cancel()) : a.tool.up?.(E, ptInfo(e), a); } catch (err) { console.error(err); }
      S.snapLines = null;
      E.requestRender();
    }
  };
  canvas.addEventListener('pointerup', (e) => finish(e));
  canvas.addEventListener('pointercancel', (e) => finish(e, true));
  canvas.addEventListener('pointerleave', () => { S.hover = null; E.requestRender(); });
  canvas.addEventListener('dblclick', (e) => { const p = ptInfo(e); TOOLS[S.tool]?.dbl?.(E, p); });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const { sx, sy } = local(e);
    if (e.ctrlKey || e.metaKey || !e.shiftKey && Math.abs(e.deltaY) > 0 && !e.deltaX && e.deltaMode === 0 && Math.abs(e.deltaY) >= 50) zoomBy(Math.exp(-e.deltaY * 0.0022), sx, sy);
    else { S.panX -= e.deltaX; S.panY -= e.deltaY; draw(); }
  }, { passive: false });

  function cursorFor(p) {
    const t = S.tool;
    if (['move', 'transform'].includes(t)) { const h = handleAt(p.sx, p.sy); if (h) return h.kind === 'rotate' ? 'grab' : 'nwse-resize'; return 'move'; }
    return TOOLS[t]?.cursor ?? 'default';
  }

  // drag & drop files onto the canvas
  const drop = stage.querySelector('[data-drop]');
  stage.addEventListener('dragover', (e) => { if ([...(e.dataTransfer?.types ?? [])].includes('Files')) { e.preventDefault(); drop.classList.add('on'); } });
  stage.addEventListener('dragleave', (e) => { if (e.target === stage || e.target === drop) drop.classList.remove('on'); });
  stage.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('on'); if (e.dataTransfer?.files?.length) E.importFiles(e.dataTransfer.files).catch((err) => E.dialogs.error?.(err)); });

  // marching ants
  const ants = setInterval(() => { if (S.marquee) E.requestRender(); }, 120);

  const api = { draw, fit, setZoom, zoomBy, toDoc, toScreen, layerAt, layerBox, handles, handleAt, sample, get dpr() { return dpr; }, get size() { return { w: cw, h: ch }; }, dispose() { ro.disconnect(); clearInterval(ants); } };
  resize();
  return api;
}
