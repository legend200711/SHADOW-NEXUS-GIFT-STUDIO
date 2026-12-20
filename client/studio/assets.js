// Client-side artwork store: uploads, decoding (downscaled to what the canvas needs), animated GIF/WebP frames,
// local (not yet uploaded) paint bitmaps and memory-bounded caching.
import { auth } from '../js/api.js';

const cache = new Map();   // id -> { status, img, w, h, frames?, durations?, total, used, bytes }
const pending = new Map(); // id -> Promise
const local = new Map();   // local_xxx -> { blob?, canvas? }
const uploaded = new Map(); // local_xxx -> ast_xxx
const listeners = new Set();
let maxDim = 4096;
const MEMORY_BUDGET = 320 * 1024 * 1024; // decoded pixels kept in memory

const notify = (id) => listeners.forEach((fn) => { try { fn(id); } catch (e) { console.error(e); } });
const localId = () => `local_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;

async function decode(blob, type) {
  // Animated GIF / WebP: decode every frame (capped) with WebCodecs where available.
  if ((type === 'image/gif' || type === 'image/webp') && 'ImageDecoder' in window) {
    try {
      const dec = new ImageDecoder({ data: blob.stream(), type });
      await dec.tracks.ready;
      const track = dec.tracks.selectedTrack;
      if (track?.animated && track.frameCount > 1) {
        const frames = [], durations = [];
        const n = Math.min(track.frameCount, 150);
        let w = 0, h = 0;
        for (let i = 0; i < n; i++) {
          const { image } = await dec.decode({ frameIndex: i });
          if (!w) { const s = Math.min(1, 1024 / Math.max(image.displayWidth, image.displayHeight)); w = Math.round(image.displayWidth * s); h = Math.round(image.displayHeight * s); }
          frames.push(await createImageBitmap(image, { resizeWidth: w, resizeHeight: h, resizeQuality: 'high' }));
          durations.push(Math.max(20, (image.duration ?? 100000) / 1000));
          image.close();
        }
        dec.close();
        return { img: frames[0], frames, durations, total: durations.reduce((a, b) => a + b, 0), w, h };
      }
      dec.close();
    } catch { /* fall back to a still image */ }
  }
  const probe = await createImageBitmap(blob);
  let { width: w, height: h } = probe;
  const s = Math.min(1, maxDim / Math.max(w, h));
  if (s < 1) {
    probe.close();
    w = Math.round(w * s); h = Math.round(h * s);
    return { img: await createImageBitmap(blob, { resizeWidth: w, resizeHeight: h, resizeQuality: 'high' }), w, h };
  }
  return { img: probe, w, h };
}

function evict(keep = new Set()) {
  let bytes = 0;
  const entries = [...cache.entries()].filter(([, e]) => e.status === 'ready').sort((a, b) => b[1].used - a[1].used);
  for (const [id, e] of entries) {
    bytes += e.bytes;
    if (bytes > MEMORY_BUDGET && !keep.has(id) && !(e.img instanceof HTMLCanvasElement)) {
      for (const f of e.frames ?? [e.img]) f.close?.();
      cache.delete(id);
    }
  }
}

export const assets = {
  onLoad(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  setMaxDimension(n) { maxDim = Math.max(512, Math.min(4096, n)); },
  url: (id) => `/assets/${id}/file`,

  /** Synchronous lookup for the renderer; starts loading if needed. */
  get(id) {
    if (!id) return null;
    const e = cache.get(id);
    if (e?.status === 'ready') { e.used = performance.now(); return e; }
    if (!e) assets.load(id).catch(() => {});
    return null;
  },
  isLoading: (id) => cache.get(id)?.status === 'loading',

  load(id) {
    if (cache.get(id)?.status === 'ready') return Promise.resolve(cache.get(id));
    if (pending.has(id)) return pending.get(id);
    cache.set(id, { status: 'loading' });
    const p = (async () => {
      let blob;
      const l = local.get(id);
      if (l?.canvas) { const e = { status: 'ready', img: l.canvas, w: l.canvas.width, h: l.canvas.height, used: performance.now(), bytes: l.canvas.width * l.canvas.height * 4 }; cache.set(id, e); return e; }
      if (l?.blob) blob = l.blob;
      else {
        const res = await fetch(assets.url(id));
        if (!res.ok) throw new Error(`Artwork ${id} could not be loaded (${res.status}).`);
        blob = await res.blob();
      }
      const d = await decode(blob, blob.type);
      const e = { status: 'ready', ...d, used: performance.now(), bytes: d.w * d.h * 4 * (d.frames?.length ?? 1) };
      cache.set(id, e);
      evict();
      notify(id);
      return e;
    })().catch((err) => { cache.set(id, { status: 'error', error: err }); notify(id); throw err; }).finally(() => pending.delete(id));
    pending.set(id, p);
    return p;
  },
  /** Load every asset a document needs. */
  loadAll(ids) { return Promise.allSettled(ids.map((id) => assets.load(id))); },
  keepOnly(ids) { evict(new Set(ids)); },

  /** Register a live canvas as a local asset (paint layers before upload). Returns its id. */
  putCanvas(canvas, id = localId()) {
    local.set(id, { canvas });
    cache.set(id, { status: 'ready', img: canvas, w: canvas.width, h: canvas.height, used: performance.now(), bytes: canvas.width * canvas.height * 4 });
    notify(id);
    return id;
  },
  /** Freeze a local canvas into a compressed blob (keeps undo history cheap). */
  async freeze(id) {
    const l = local.get(id);
    if (!l?.canvas) return;
    const canvas = l.canvas;
    l.blob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
    if (local.get(id) === l && cache.get(id)?.img === canvas) { delete l.canvas; cache.delete(id); }
  },
  isLocal: (id) => typeof id === 'string' && id.startsWith('local_'),
  localBlob: async (id) => { const l = local.get(id); if (!l) return null; return l.blob ?? new Promise((r) => l.canvas.toBlob(r, 'image/png')); },
  restoreLocal(id, blob) { if (!local.has(id)) local.set(id, { blob }); },
  uploadedId: (id) => uploaded.get(id) ?? null,

  /** Upload local bitmaps referenced by a document; returns { local → ast } for every one. */
  async uploadLocals(ids, { sourceIds = {} } = {}) {
    const map = {};
    for (const id of ids) {
      if (!assets.isLocal(id)) continue;
      if (uploaded.has(id)) { map[id] = uploaded.get(id); continue; }
      const blob = await assets.localBlob(id);
      if (!blob) throw new Error('A paint layer is missing its pixels; it cannot be saved.');
      const [a] = await assets.upload([new File([blob], 'layer.png', { type: 'image/png' })], { kind: 'layer', sourceId: sourceIds[id] });
      uploaded.set(id, a.id);
      map[id] = a.id;
    }
    return map;
  },

  /** Multipart upload to /api/assets. Returns asset records. */
  async upload(files, { kind = 'original', sourceId = null, onProgress = null, extra = {} } = {}) {
    const fd = new FormData();
    fd.append('kind', kind);
    if (sourceId) fd.append('sourceId', sourceId);
    for (const [k, v] of Object.entries(extra)) fd.append(k, v);
    for (const f of files) fd.append('files', f);
    const res = await new Promise((resolve, reject) => {
      const x = new XMLHttpRequest();
      x.open('POST', '/api/assets');
      if (auth.token) x.setRequestHeader('Authorization', `Bearer ${auth.token}`);
      x.upload.onprogress = (e) => onProgress?.(e.loaded / Math.max(1, e.total));
      x.onload = () => { let b = {}; try { b = JSON.parse(x.responseText); } catch { /* */ } resolve({ status: x.status, body: b }); };
      x.onerror = () => reject(new Error('Upload failed. Check that the studio is running.'));
      x.send(fd);
    });
    if (res.status >= 300) throw new Error(res.body?.error?.message ?? `Upload failed (${res.status}).`);
    if (res.body.errors?.length) console.warn('Some files were skipped:', res.body.errors);
    res.body.assets.skipped = res.body.errors ?? [];
    return res.body.assets;
  },

  /** Small preview for the artwork library, so the grid never decodes full-size originals. */
  async makePreview(asset, file) {
    try {
      const bmp = await createImageBitmap(file, { resizeWidth: Math.min(384, asset.width), resizeQuality: 'medium' });
      const c = new OffscreenCanvas(bmp.width, bmp.height);
      c.getContext('2d').drawImage(bmp, 0, 0);
      bmp.close();
      const blob = await c.convertToBlob({ type: 'image/webp', quality: 0.82 });
      const fd = new FormData();
      fd.append('file', new File([blob], 'preview.webp', { type: 'image/webp' }));
      await fetch(`/api/assets/${asset.id}/preview`, { method: 'POST', headers: { Authorization: `Bearer ${auth.token}` }, body: fd });
    } catch (e) { console.warn('preview failed', e); }
  },

  /** Pick the frame of an animated asset at time t (ms). */
  frameAt(e, t) {
    if (!e.frames) return e.img;
    let x = ((t % e.total) + e.total) % e.total;
    for (let i = 0; i < e.frames.length; i++) { x -= e.durations[i]; if (x < 0) return e.frames[i]; }
    return e.frames[e.frames.length - 1];
  },
  newLocalId: localId,
};
