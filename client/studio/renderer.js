// Deterministic document renderer: frame = f(document, time). Used by the editor canvas, previews,
// the effects library, the testing lab and every exporter, so what you see is exactly what you export.
import { compositeOp, FONT_STACKS } from '/shared/project-schema.js';
import { polygonPath } from '/shared/shape-library.js';
import { evaluate, animatedLayer, activeEffects, rgba } from '/shared/animation-eval.js';
import { effectParams } from '/shared/effect-defs.js';
import { assets } from './assets.js';
import { EFFECT_RENDERERS } from './effects.js';

const mkCanvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; };
const MAX_CACHE_PX = 4096;

export function filterString(f, px = 1) {
  if (!f) return 'none';
  const parts = [];
  if (f.brightness !== 100) parts.push(`brightness(${f.brightness}%)`);
  if (f.contrast !== 100) parts.push(`contrast(${f.contrast}%)`);
  if (f.saturate !== 100) parts.push(`saturate(${f.saturate}%)`);
  if (f.hue) parts.push(`hue-rotate(${f.hue}deg)`);
  if (f.grayscale) parts.push(`grayscale(${f.grayscale}%)`);
  if (f.sepia) parts.push(`sepia(${f.sepia}%)`);
  if (f.invert) parts.push(`invert(${f.invert}%)`);
  if (f.blur) parts.push(`blur(${(f.blur * px).toFixed(2)}px)`);
  return parts.length ? parts.join(' ') : 'none';
}

function makeFill(ctx, fill, w, h) {
  if (fill.type === 'none') return null;
  if (fill.type === 'solid') return fill.color;
  if (fill.type === 'radial') {
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.max(w, h) / 2);
    g.addColorStop(0, fill.color); g.addColorStop(1, fill.color2);
    return g;
  }
  const a = ((fill.angle - 90) * Math.PI) / 180; // 90° = top → bottom
  const dx = Math.cos(a + Math.PI / 2) * w / 2, dy = Math.sin(a + Math.PI / 2) * h / 2;
  const g = ctx.createLinearGradient(w / 2 - dx, h / 2 - dy, w / 2 + dx, h / 2 + dy);
  g.addColorStop(0, fill.color); g.addColorStop(1, fill.color2);
  return g;
}

/** Path for a shape layer in a w×h box (origin top-left). */
export function shapePath(s, w, h) {
  const p = new Path2D();
  switch (s.kind) {
    case 'ellipse': p.ellipse(w / 2, h / 2, w / 2, h / 2, 0, 0, Math.PI * 2); break;
    case 'polygon': p.addPath(new Path2D(polygonPath(w, h, s.sides))); break;
    case 'star': p.addPath(new Path2D(polygonPath(w, h, s.sides, s.inner))); break;
    case 'line': p.moveTo(0, h / 2); p.lineTo(w, h / 2); break;
    case 'path': {
      if (!s.d) break;
      const [vw, vh] = s.vb ?? [100, 100];
      p.addPath(new Path2D(s.d), new DOMMatrix().scale(w / vw, h / vh));
      break;
    }
    default: if (s.radius > 0 && p.roundRect) p.roundRect(0, 0, w, h, Math.min(s.radius, w / 2, h / 2)); else p.rect(0, 0, w, h);
  }
  return p;
}

const measureCtx = mkCanvas(4, 4).getContext('2d');
export function textFont(t, size = t.size) { return `${t.italic ? 'italic ' : ''}${t.weight} ${size}px ${FONT_STACKS[t.family] ?? t.family}`; }
/** Measured text box in document units. */
export function measureText(t) {
  measureCtx.font = textFont(t);
  if ('letterSpacing' in measureCtx) measureCtx.letterSpacing = `${t.letterSpacing}px`;
  const lines = (t.uppercase ? t.value.toUpperCase() : t.value).split('\n');
  const widths = lines.map((l) => measureCtx.measureText(l || ' ').width);
  const lh = t.size * t.lineHeight;
  return { w: Math.max(4, ...widths) + Math.abs(t.letterSpacing) + t.line.width * 2 + t.size * 0.1, h: Math.max(4, lh * lines.length + t.line.width * 2), lines, widths, lh };
}

/** Intrinsic (local, unscaled) box of a layer. */
export function layerSize(l) {
  if (l.type === 'text') { const m = measureText(l.text); return { w: m.w, h: m.h }; }
  return { w: l.width, h: l.height };
}

function stylePad(l) {
  const s = l.style;
  let p = 0;
  if (s.glow.enabled) p = Math.max(p, s.glow.size * 1.6);
  if (s.shadow.enabled) p = Math.max(p, s.shadow.blur * 1.4 + Math.max(Math.abs(s.shadow.x), Math.abs(s.shadow.y)));
  if (s.stroke.enabled) p = Math.max(p, s.stroke.width + 2);
  if (l.filters.blur) p = Math.max(p, l.filters.blur * 2.5);
  if (l.type === 'shape' && l.shape.line.width) p = Math.max(p, l.shape.line.width);
  return Math.ceil(p);
}

const SOLID_MASK = { type: 'solid', color: '#ffffff', color2: '#ffffff', angle: 0 };
const alphaOf = (c) => (typeof c === 'string' && c.length === 9 ? parseInt(c.slice(7), 16) / 255 : 1);
/** Shape/text layers whose fill lets the background show through (translucent colors or no fill). */
function translucentFill(l) {
  const f = l.type === 'shape' ? l.shape?.fill : l.type === 'text' ? l.text?.fill : null;
  if (!f) return false;
  if (f.type === 'none') return l.type === 'shape' && l.shape.kind !== 'line';
  return alphaOf(f.color) < 0.98 || (f.type !== 'solid' && alphaOf(f.color2) < 0.98);
}
function silhouette(src, color) {
  const c = mkCanvas(src.width, src.height);
  const x = c.getContext('2d');
  x.drawImage(src, 0, 0);
  x.globalCompositeOperation = 'source-in';
  x.fillStyle = color;
  x.fillRect(0, 0, c.width, c.height);
  return c;
}

export function createRenderer({ onNeedsRedraw = null } = {}) {
  const cache = new Map(); // layerId -> { key, canvas, pad, w, h, r }
  const off = assets.onLoad(() => { onNeedsRedraw?.(); });
  let missing = false;

  /** Base pixels of a layer at r px per document unit (no style, no transform). */
  function baseContent(l, w, h, r, t) {
    const c = mkCanvas(w * r, h * r);
    const x = c.getContext('2d');
    x.scale(r, r);
    if (l.type === 'image' || l.type === 'raster') {
      const e = assets.get(l.assetId);
      if (!e) { missing = !!l.assetId; return c; }
      const img = l.frameMode === 'first' ? e.img : assets.frameAt(e, t);
      const cr = l.crop ?? { x: 0, y: 0, w: 1, h: 1 };
      x.imageSmoothingQuality = 'high';
      x.drawImage(img, cr.x * e.w, cr.y * e.h, cr.w * e.w, cr.h * e.h, 0, 0, w, h);
    } else if (l.type === 'shape') {
      const s = l.shape;
      const path = shapePath(s, w, h);
      const fill = s.kind === 'line' ? null : makeFill(x, s.fill, w, h);
      if (fill) { x.fillStyle = fill; x.fill(path, s.rule); }
      const lw = s.kind === 'line' ? Math.max(1, s.line.width || h) : s.line.width;
      if (lw > 0) {
        x.strokeStyle = s.kind === 'line' && !s.line.width ? (makeFill(x, s.fill, w, h) ?? s.line.color) : s.line.color;
        x.lineWidth = lw; x.lineJoin = 'round'; x.lineCap = 'round';
        x.save(); if (s.kind !== 'line') x.clip(path, s.rule); x.lineWidth = s.kind === 'line' ? lw : lw * 2; x.stroke(path); x.restore();
      }
    } else if (l.type === 'text') {
      const t2 = l.text, m = measureText(t2);
      x.font = textFont(t2);
      if ('letterSpacing' in x) x.letterSpacing = `${t2.letterSpacing}px`;
      x.textBaseline = 'middle';
      x.textAlign = t2.align;
      const ax = t2.align === 'left' ? t2.line.width : t2.align === 'right' ? w - t2.line.width : w / 2;
      const top = (h - m.lh * m.lines.length) / 2;
      x.fillStyle = makeFill(x, t2.fill, w, h) ?? 'transparent';
      x.lineJoin = 'round';
      m.lines.forEach((line, i) => {
        const y = top + m.lh * (i + 0.5);
        if (t2.line.width > 0) { x.strokeStyle = t2.line.color; x.lineWidth = t2.line.width * 2; x.strokeText(line, ax, y); }
        if (t2.fill.type !== 'none') x.fillText(line, ax, y);
      });
    }
    if (l.tint.amount > 0) {
      x.setTransform(1, 0, 0, 1, 0, 0);
      x.globalCompositeOperation = 'source-atop';
      x.globalAlpha = l.tint.amount;
      x.fillStyle = l.tint.color;
      x.fillRect(0, 0, c.width, c.height);
    }
    return c;
  }

  /** Styled, filtered content of a layer, cached. Returns { canvas, pad, w, h } in document units. */
  function content(l, r, t) {
    const { w, h } = layerSize(l);
    const maxSide = Math.max(w, h) + 2 * stylePad(l);
    r = Math.min(r, MAX_CACHE_PX / maxSide);
    r = 1.25 ** Math.ceil(Math.log(r) / Math.log(1.25)); // bucket so zooming doesn't rebuild every frame
    r = Math.min(r, MAX_CACHE_PX / maxSide);
    const e = (l.type === 'image' || l.type === 'raster') ? assets.get(l.assetId) : null;
    const frame = e?.frames && l.frameMode !== 'first' ? e.frames.indexOf(assets.frameAt(e, t)) : 0;
    const key = JSON.stringify([l.type, l.assetId, e ? 1 : 0, frame, l.crop, l.shape, l.text, w, h, l.style, l.filters, l.tint, r]);
    const hit = cache.get(l.id);
    if (hit?.key === key) return hit;
    const pad = stylePad(l);
    const base = baseContent(l, w, h, r, t);
    const out = mkCanvas((w + pad * 2) * r, (h + pad * 2) * r);
    const x = out.getContext('2d');
    const P = pad * r;
    const s = l.style;
    if (s.shadow.enabled) {
      const sil = silhouette(base, rgba(s.shadow.color, s.shadow.opacity));
      x.filter = s.shadow.blur ? `blur(${s.shadow.blur * r * 0.5}px)` : 'none';
      x.drawImage(sil, P + s.shadow.x * r, P + s.shadow.y * r);
      x.filter = 'none';
    }
    if (s.glow.enabled) {
      const sil = silhouette(base, s.glow.color);
      x.globalAlpha = s.glow.opacity;
      x.filter = `blur(${Math.max(0.5, s.glow.size * r * 0.5)}px)`;
      for (let i = 0; i < Math.max(1, Math.round(s.glow.strength * 2)); i++) x.drawImage(sil, P, P);
      x.filter = 'none';
      x.globalAlpha = 1;
    }
    if (s.stroke.enabled && s.stroke.width > 0) {
      const sil = silhouette(base, s.stroke.color);
      const rad = s.stroke.width * r;
      x.globalAlpha = s.stroke.opacity;
      const n = rad > 6 ? 24 : 16;
      for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; x.drawImage(sil, P + Math.cos(a) * rad, P + Math.sin(a) * rad); }
      x.globalAlpha = 1;
    }
    // A see-through shape or text (e.g. a hologram) must not show its own glow, border or shadow through
    // its body: cut the exact solid shape out of those effects before drawing the content on top.
    if ((s.shadow.enabled || s.glow.enabled || s.stroke.enabled) && translucentFill(l)) {
      const solid = l.type === 'shape' ? { ...l, shape: { ...l.shape, fill: SOLID_MASK } } : { ...l, text: { ...l.text, fill: SOLID_MASK } };
      x.globalCompositeOperation = 'destination-out';
      x.drawImage(baseContent(solid, w, h, r, t), P, P);
      x.globalCompositeOperation = 'source-over';
    }
    x.filter = filterString(l.filters, r);
    x.drawImage(base, P, P);
    x.filter = 'none';
    const entry = { key, canvas: out, pad, w, h, r };
    cache.set(l.id, entry);
    return entry;
  }

  function applyTransform(ctx, l) {
    ctx.translate(l.x, l.y);
    if (l.rotation) ctx.rotate((l.rotation * Math.PI) / 180);
    ctx.scale(l.scaleX, l.scaleY);
  }

  function drawLayers(ctx, layers, ev, t, scale, opts) {
    for (const base of layers) {
      if (!base.visible || opts.hide?.has(base.id)) continue;
      const l = animatedLayer(base, ev.layers[base.id]);
      if (l.opacity <= 0) continue;
      ctx.save();
      applyTransform(ctx, l);
      const m = ctx.getTransform();
      const pxPerUnit = Math.sqrt(m.a * m.a + m.b * m.b) || scale;
      if (l.type === 'group') {
        const plain = l.opacity === 1 && l.blend === 'normal' && !l.style.glow.enabled && !l.style.shadow.enabled && !l.style.stroke.enabled && filterString(l.filters) === 'none' && !l.tint.amount;
        if (plain) drawLayers(ctx, l.children, ev, t, scale, opts);
        else {
          const cv = ctx.canvas;
          const tmp = mkCanvas(cv.width, cv.height);
          const tx = tmp.getContext('2d');
          tx.setTransform(m);
          drawLayers(tx, l.children, ev, t, scale, opts);
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.globalAlpha *= l.opacity;
          ctx.globalCompositeOperation = compositeOp(l.blend);
          ctx.filter = filterString(l.filters, pxPerUnit);
          if (l.style.glow.enabled) {
            const sil = silhouette(tmp, l.style.glow.color);
            const f = ctx.filter;
            ctx.filter = `blur(${l.style.glow.size * pxPerUnit * 0.5}px)`;
            ctx.drawImage(sil, 0, 0);
            ctx.filter = f;
          }
          ctx.drawImage(tmp, 0, 0);
        }
      } else {
        const c = content(l, pxPerUnit, t);
        ctx.globalAlpha *= l.opacity;
        ctx.globalCompositeOperation = compositeOp(l.blend);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(c.canvas, -c.w / 2 - c.pad, -c.h / 2 - c.pad, c.w + c.pad * 2, c.h + c.pad * 2);
      }
      ctx.restore();
    }
  }

  function drawBackground(ctx, doc, W, H) {
    const b = doc.background;
    if (b.type === 'transparent') return;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = b.type === 'gradient' ? makeFill(ctx, { type: 'linear', color: b.color, color2: b.color2, angle: b.angle }, W, H) : b.color;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  /** Union of the visible layers' boxes (document units, before the root transform). */
  function artBounds(doc, layers, ev, m = new DOMMatrix(), out = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }) {
    for (const base of layers) {
      if (!base.visible) continue;
      const l = animatedLayer(base, ev.layers[base.id]);
      const lm = m.translate(l.x, l.y).rotate(l.rotation).scale(l.scaleX, l.scaleY);
      if (l.type === 'group') { artBounds(doc, l.children, ev, lm, out); continue; }
      const { w, h } = layerSize(l);
      for (const [px, py] of [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]]) {
        const p = lm.transformPoint(new DOMPoint(px, py));
        out.x0 = Math.min(out.x0, p.x); out.y0 = Math.min(out.y0, p.y); out.x1 = Math.max(out.x1, p.x); out.y1 = Math.max(out.y1, p.y);
      }
    }
    return out;
  }

  /**
   * Render the document at time t into ctx (sized doc.width*scale × doc.height*scale unless opts.size given).
   * opts: { scale, background, effects, quality (0.2–1), hide:Set, transparentBg }
   */
  function render(ctx, doc, t, opts = {}) {
    const scale = opts.scale ?? ctx.canvas.width / doc.width;
    const W = doc.width * scale, H = doc.height * scale;
    missing = false;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    if (opts.background !== false) drawBackground(ctx, doc, W, H);
    const ev = evaluate(doc, t);
    const art = mkCanvas(W, H);
    const ax = art.getContext('2d');
    ax.setTransform(scale, 0, 0, scale, 0, 0);
    drawLayers(ax, doc.layers, ev, t, scale, opts);
    const R = ev.root;
    const rootM = new DOMMatrix().translate(doc.width / 2 + R.x, doc.height / 2 + R.y).rotate(R.rotation).scale(R.scale).translate(-doc.width / 2, -doc.height / 2);
    const fxList = opts.effects === false ? [] : activeEffects(doc, t);
    const b = artBounds(doc, doc.layers, ev);
    const box = Number.isFinite(b.x0) ? { x: b.x0, y: b.y0, w: b.x1 - b.x0, h: b.y1 - b.y0 } : { x: doc.width * 0.3, y: doc.height * 0.3, w: doc.width * 0.4, h: doc.height * 0.4 };
    box.cx = box.x + box.w / 2; box.cy = box.y + box.h / 2;
    const targetCache = new Map();
    const envFor = (a) => {
      let tb = box, sil = art;
      if (a.fx.target !== 'all') {
        if (!targetCache.has(a.fx.target)) {
          const find = (ls) => { for (const l of ls) { if (l.id === a.fx.target) return l; if (l.children) { const f = find(l.children); if (f) return f; } } return null; };
          const tl = find(doc.layers);
          if (tl) {
            const tc = mkCanvas(W, H), tx = tc.getContext('2d');
            tx.setTransform(scale, 0, 0, scale, 0, 0);
            drawLayers(tx, [tl], ev, t, scale, {});
            const bb = artBounds(doc, [tl], ev);
            targetCache.set(a.fx.target, { sil: tc, box: Number.isFinite(bb.x0) ? { x: bb.x0, y: bb.y0, w: bb.x1 - bb.x0, h: bb.y1 - bb.y0, cx: (bb.x0 + bb.x1) / 2, cy: (bb.y0 + bb.y1) / 2 } : box });
          } else targetCache.set(a.fx.target, { sil: art, box });
        }
        ({ sil, box: tb } = targetCache.get(a.fx.target));
      }
      return { t: a.local, p: a.p, dur: a.dur, time: t, docW: doc.width, docH: doc.height, box: tb, silhouette: sil, scale, quality: opts.quality ?? 1, seed: a.fx.seed, params: effectParams(a.fx.type, a.fx.params) };
    };
    const runFx = (place) => {
      for (const a of fxList) {
        if (a.fx.place !== place) continue;
        const fn = EFFECT_RENDERERS[a.fx.type];
        if (!fn) continue;
        ctx.save();
        ctx.setTransform(new DOMMatrix([scale, 0, 0, scale, 0, 0]).multiply(rootM));
        ctx.globalAlpha = a.fx.opacity * R.opacity;
        ctx.globalCompositeOperation = compositeOp(a.fx.blend);
        try { fn(ctx, envFor(a)); } catch (e) { console.warn('effect failed', a.fx.type, e); }
        ctx.restore();
      }
    };
    runFx('below');
    ctx.save();
    ctx.setTransform(new DOMMatrix([scale, 0, 0, scale, 0, 0]).multiply(rootM));
    ctx.globalAlpha = Math.max(0, Math.min(1, R.opacity));
    ctx.drawImage(art, 0, 0, doc.width, doc.height);
    ctx.restore();
    runFx('above');
    ctx.restore();
    return { missing, box, root: R, rootMatrix: rootM };
  }

  return {
    render,
    /** Matrix from a layer's local space (origin at its center) to document space, at time t, including the root motion. */
    layerMatrix(doc, layerId, t, { withRoot = true } = {}) {
      const ev = evaluate(doc, t);
      const R = ev.root;
      let m = withRoot ? new DOMMatrix().translate(doc.width / 2 + R.x, doc.height / 2 + R.y).rotate(R.rotation).scale(R.scale).translate(-doc.width / 2, -doc.height / 2) : new DOMMatrix();
      const walk = (ls, mm) => {
        for (const base of ls) {
          const l = animatedLayer(base, ev.layers[base.id]);
          const lm = mm.translate(l.x, l.y).rotate(l.rotation).scale(l.scaleX, l.scaleY);
          if (l.id === layerId) return { m: lm, layer: l, parent: mm };
          if (l.children) { const f = walk(l.children, lm); if (f) return f; }
        }
        return null;
      };
      return walk(doc.layers, m);
    },
    /** Box of a group's children in the group's local space. */
    groupBounds(group) {
      const out = artBounds(null, group.children, { layers: {} });
      return Number.isFinite(out.x0) ? out : { x0: -50, y0: -50, x1: 50, y1: 50 };
    },
    clear() { cache.clear(); },
    forget(id) { cache.delete(id); },
    dispose() { off(); cache.clear(); },
  };
}

/** Render one frame to a new canvas (thumbnails, exports). */
export function renderToCanvas(renderer, doc, t, { width = doc.width, height = null, background = true } = {}) {
  const scale = width / doc.width;
  const c = mkCanvas(width, height ?? Math.round(doc.height * scale));
  renderer.render(c.getContext('2d'), doc, t, { scale, background });
  return c;
}
