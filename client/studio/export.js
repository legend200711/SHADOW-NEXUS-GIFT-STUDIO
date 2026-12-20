// Exporters. Every format renders frames with the same deterministic renderer the editor uses.
//  • PNG            – one frame (transparent or with background)
//  • GIF            – own encoder: median-cut palette, LZW, 1-bit transparency with matte for soft edges
//  • WebP           – animated WebP muxed from the browser's own WebP frames (full alpha)
//  • MP4            – H.264 via WebCodecs + a small MP4 muxer; MediaRecorder fallback
// The editable project file (.snxproj) is produced by the server (originals + project data kept separately).
import { renderToCanvas } from './renderer.js';
import { parseColor } from '/shared/animation-eval.js';

const yieldUI = () => new Promise((r) => setTimeout(r, 0));
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

export function frameTimes(doc, { fps = doc.animation.fps, duration = doc.animation.duration } = {}) {
  const n = Math.max(1, Math.round((duration / 1000) * fps));
  return Array.from({ length: n }, (_, i) => (i * 1000) / fps);
}
export function exportSize(doc, width) {
  const w = Math.max(16, Math.round(width));
  return { w, h: Math.max(16, Math.round((doc.height * w) / doc.width)) };
}
// `renderer` is the 2D renderer, or a function (t, { w, h, background }) → canvas (used by the 3D studio).
function renderFrame(renderer, doc, t, { w, h, background }) {
  if (typeof renderer === 'function') return renderer(t, { w, h, background });
  const d = background ? doc : { ...doc, background: { type: 'transparent' } };
  return renderToCanvas(renderer, d, t, { width: w, height: h, background: true });
}
/** Background flattening color for formats without alpha. */
const flatColor = (doc) => (doc.background.type === 'transparent' ? '#0a1020' : doc.background.color);

// ── PNG ─────────────────────────────────────────────────────────────
export async function exportPNG(renderer, doc, { width, time, transparent }) {
  const { w, h } = exportSize(doc, width);
  const c = renderFrame(renderer, doc, time, { w, h, background: !transparent });
  return new Promise((r) => c.toBlob(r, 'image/png'));
}

// ── GIF ─────────────────────────────────────────────────────────────
function medianCut(samples, maxColors) {
  // samples: Uint8Array RGB triplets
  const n = samples.length / 3;
  let boxes = [{ idx: Uint32Array.from({ length: n }, (_, i) => i) }];
  const range = (b) => {
    let rmin = 255, rmax = 0, gmin = 255, gmax = 0, bmin = 255, bmax = 0;
    for (const i of b.idx) { const r = samples[i * 3], g = samples[i * 3 + 1], bl = samples[i * 3 + 2]; if (r < rmin) rmin = r; if (r > rmax) rmax = r; if (g < gmin) gmin = g; if (g > gmax) gmax = g; if (bl < bmin) bmin = bl; if (bl > bmax) bmax = bl; }
    const rr = rmax - rmin, gr = gmax - gmin, br = bmax - bmin;
    b.ch = rr >= gr && rr >= br ? 0 : gr >= br ? 1 : 2; b.span = Math.max(rr, gr, br);
  };
  boxes.forEach(range);
  while (boxes.length < maxColors) {
    boxes.sort((a, b) => b.span * Math.sqrt(b.idx.length) - a.span * Math.sqrt(a.idx.length));
    const b = boxes[0];
    if (b.span === 0 || b.idx.length < 2) break;
    const ch = b.ch;
    const sorted = Array.from(b.idx).sort((x, y) => samples[x * 3 + ch] - samples[y * 3 + ch]);
    const mid = sorted.length >> 1;
    const a1 = { idx: Uint32Array.from(sorted.slice(0, mid)) }, a2 = { idx: Uint32Array.from(sorted.slice(mid)) };
    range(a1); range(a2);
    boxes.splice(0, 1, a1, a2);
  }
  return boxes.map((b) => {
    let r = 0, g = 0, bl = 0;
    for (const i of b.idx) { r += samples[i * 3]; g += samples[i * 3 + 1]; bl += samples[i * 3 + 2]; }
    const k = b.idx.length || 1;
    return [Math.round(r / k), Math.round(g / k), Math.round(bl / k)];
  });
}
function lzw(indices, minCode) {
  const out = [];
  let cur = 0, bits = 0;
  const emit = (code, size) => { cur |= code << bits; bits += size; while (bits >= 8) { out.push(cur & 255); cur >>>= 8; bits -= 8; } };
  const clear = 1 << minCode, eoi = clear + 1;
  let size = minCode + 1, next = eoi + 1;
  let dict = new Map();
  emit(clear, size);
  let prefix = indices[0];
  for (let i = 1; i < indices.length; i++) {
    const k = indices[i];
    const key = prefix * 4096 + k;
    const hit = dict.get(key);
    if (hit !== undefined) { prefix = hit; continue; }
    emit(prefix, size);
    if (next < 4096) { dict.set(key, next++); if (next > 1 << size && size < 12) size++; }
    else { emit(clear, size); dict = new Map(); size = minCode + 1; next = eoi + 1; }
    prefix = k;
  }
  emit(prefix, size);
  emit(eoi, size);
  if (bits > 0) out.push(cur & 255);
  return out;
}
class ByteWriter {
  constructor() { this.chunks = []; this.buf = new Uint8Array(1 << 16); this.n = 0; }
  byte(b) { if (this.n >= this.buf.length) this.flush(); this.buf[this.n++] = b; }
  bytes(arr) { for (const b of arr) this.byte(b); }
  u16(v) { this.byte(v & 255); this.byte((v >> 8) & 255); }
  str(s) { for (const ch of s) this.byte(ch.charCodeAt(0)); }
  flush() { this.chunks.push(this.buf.slice(0, this.n)); this.n = 0; }
  blob(type) { this.flush(); return new Blob(this.chunks, { type }); }
}

export async function exportGIF(renderer, doc, { width, fps, duration, transparent, colors = 256, loop = true, onProgress = () => {}, signal }) {
  const { w, h } = exportSize(doc, width);
  const times = frameTimes(doc, { fps, duration });
  const matte = parseColor(flatColor(doc));
  // 1) render frames, collect samples for the palette
  const frames = [];
  const sampleBudget = 120000, perFrame = Math.max(500, Math.floor(sampleBudget / times.length));
  const samples = [];
  for (let i = 0; i < times.length; i++) {
    if (signal?.aborted) throw new DOMException('Export cancelled', 'AbortError');
    const c = renderFrame(renderer, doc, times[i], { w, h, background: !transparent });
    const data = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
    // flatten soft alpha onto the matte (GIF has 1-bit transparency)
    for (let p = 0; p < data.length; p += 4) {
      const a = data[p + 3];
      if (a === 255) continue;
      if (transparent && a < 110) { data[p + 3] = 0; continue; }
      const k = a / 255;
      data[p] = data[p] * k + matte[0] * (1 - k); data[p + 1] = data[p + 1] * k + matte[1] * (1 - k); data[p + 2] = data[p + 2] * k + matte[2] * (1 - k); data[p + 3] = 255;
    }
    const step = Math.max(1, Math.floor((w * h) / perFrame));
    for (let p = 0; p < w * h; p += step) { const q = p * 4; if (data[q + 3]) samples.push(data[q], data[q + 1], data[q + 2]); }
    frames.push(data);
    onProgress((i + 1) / times.length * 0.45, `Rendering frame ${i + 1} of ${times.length}`);
    if (i % 2 === 0) await yieldUI();
  }
  const maxC = Math.max(2, Math.min(256, colors) - (transparent ? 1 : 0));
  const palette = samples.length ? medianCut(Uint8Array.from(samples), maxC) : [[0, 0, 0]];
  const transIndex = transparent ? palette.length : -1;
  if (transparent) palette.push([0, 0, 0]);
  let bitsPer = 1;
  while (1 << bitsPer < palette.length) bitsPer++;
  const tableSize = 1 << bitsPer;
  const cache = new Int16Array(32768).fill(-1);
  const nearest = (r, g, b) => {
    const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    const hit = cache[key];
    if (hit >= 0) return hit;
    let best = 0, bd = Infinity;
    for (let i = 0; i < palette.length; i++) {
      if (i === transIndex) continue;
      const [pr, pg, pb] = palette[i];
      const d = (pr - r) * (pr - r) * 2 + (pg - g) * (pg - g) * 4 + (pb - b) * (pb - b) * 3;
      if (d < bd) { bd = d; best = i; }
    }
    cache[key] = best;
    return best;
  };

  // 2) write the file
  const out = new ByteWriter();
  out.str('GIF89a'); out.u16(w); out.u16(h);
  out.byte(0x80 | ((bitsPer - 1) << 4) | (bitsPer - 1)); out.byte(transIndex >= 0 ? transIndex : 0); out.byte(0);
  for (let i = 0; i < tableSize; i++) { const c = palette[i] ?? [0, 0, 0]; out.byte(c[0]); out.byte(c[1]); out.byte(c[2]); }
  if (loop) { out.bytes([0x21, 0xff, 0x0b]); out.str('NETSCAPE2.0'); out.bytes([3, 1, 0, 0, 0]); }
  let acc = 0;
  for (let f = 0; f < frames.length; f++) {
    if (signal?.aborted) throw new DOMException('Export cancelled', 'AbortError');
    const data = frames[f];
    const idx = new Uint8Array(w * h);
    for (let p = 0, q = 0; p < idx.length; p++, q += 4) idx[p] = data[q + 3] === 0 && transIndex >= 0 ? transIndex : nearest(data[q], data[q + 1], data[q + 2]);
    acc += 100 / fps;
    const delay = Math.max(2, Math.round(acc)); acc -= delay;
    out.bytes([0x21, 0xf9, 4, (transparent ? 2 << 2 : 1 << 2) | (transIndex >= 0 ? 1 : 0)]); out.u16(delay); out.byte(transIndex >= 0 ? transIndex : 0); out.byte(0);
    out.byte(0x2c); out.u16(0); out.u16(0); out.u16(w); out.u16(h); out.byte(0);
    const minCode = Math.max(2, bitsPer);
    out.byte(minCode);
    const bytes = lzw(idx, minCode);
    for (let i = 0; i < bytes.length; i += 255) { const n = Math.min(255, bytes.length - i); out.byte(n); for (let j = 0; j < n; j++) out.byte(bytes[i + j]); }
    out.byte(0);
    frames[f] = null;
    onProgress(0.45 + ((f + 1) / frames.length) * 0.55, `Encoding frame ${f + 1} of ${frames.length}`);
    await yieldUI();
  }
  out.byte(0x3b);
  return out.blob('image/gif');
}

// ── animated WebP ───────────────────────────────────────────────────
function riffChunks(buf) {
  const v = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const tag = (o) => String.fromCharCode(buf[o], buf[o + 1], buf[o + 2], buf[o + 3]);
  if (tag(0) !== 'RIFF' || tag(8) !== 'WEBP') throw new Error('This browser did not produce WebP frames.');
  const out = [];
  for (let o = 12; o + 8 <= buf.length;) {
    const id = tag(o), size = v.getUint32(o + 4, true);
    out.push({ id, data: buf.subarray(o + 8, o + 8 + size), raw: buf.subarray(o, o + 8 + size + (size & 1)) });
    o += 8 + size + (size & 1);
  }
  return out;
}
const u24 = (v) => [v & 255, (v >> 8) & 255, (v >> 16) & 255];
const u32 = (v) => [v & 255, (v >> 8) & 255, (v >> 16) & 255, (v >>> 24) & 255];
function chunk(id, payload) {
  const head = new Uint8Array(8);
  for (let i = 0; i < 4; i++) head[i] = id.charCodeAt(i);
  head.set(u32(payload.length), 4);
  const parts = [head, payload];
  if (payload.length & 1) parts.push(new Uint8Array(1));
  return parts;
}
export async function exportWebP(renderer, doc, { width, fps, duration, transparent, quality = 0.85, loop = true, onProgress = () => {}, signal }) {
  const { w, h } = exportSize(doc, width);
  const times = frameTimes(doc, { fps, duration });
  const frameParts = [];
  let acc = 0;
  for (let i = 0; i < times.length; i++) {
    if (signal?.aborted) throw new DOMException('Export cancelled', 'AbortError');
    const c = renderFrame(renderer, doc, times[i], { w, h, background: !transparent });
    const blob = await new Promise((r) => c.toBlob(r, 'image/webp', quality));
    if (!blob || blob.type !== 'image/webp') throw new Error('This browser cannot encode WebP images.');
    const chunks = riffChunks(new Uint8Array(await blob.arrayBuffer()));
    const img = chunks.filter((c2) => c2.id === 'ALPH' || c2.id === 'VP8 ' || c2.id === 'VP8L');
    acc += 1000 / fps;
    const dur = Math.round(acc); acc -= dur;
    const head = new Uint8Array([...u24(0), ...u24(0), ...u24(w - 1), ...u24(h - 1), ...u24(dur), 0x02]);
    const body = new Blob([head, ...img.map((c2) => c2.raw)]);
    const payload = new Uint8Array(await body.arrayBuffer());
    frameParts.push(...chunk('ANMF', payload));
    onProgress((i + 1) / times.length, `Encoding frame ${i + 1} of ${times.length}`);
    if (i % 3 === 0) await yieldUI();
  }
  const vp8x = new Uint8Array([0x12, 0, 0, 0, ...u24(w - 1), ...u24(h - 1)]); // animation + alpha
  const anim = new Uint8Array([0, 0, 0, 0, ...(loop ? [0, 0] : [1, 0])]);
  const body = new Blob(['WEBP', ...chunk('VP8X', vp8x), ...chunk('ANIM', anim), ...frameParts]);
  const size = body.size;
  return new Blob(['RIFF', new Uint8Array(u32(size)), body], { type: 'image/webp' });
}

// ── MP4 (H.264) ─────────────────────────────────────────────────────
const be32 = (v) => [(v >>> 24) & 255, (v >> 16) & 255, (v >> 8) & 255, v & 255];
const be16 = (v) => [(v >> 8) & 255, v & 255];
function box(type, ...parts) {
  const flat = [];
  let len = 8;
  for (const p of parts) { const a = p instanceof Uint8Array ? p : Uint8Array.from(p); flat.push(a); len += a.length; }
  const out = new Uint8Array(len);
  out.set(be32(len), 0);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  let o = 8;
  for (const a of flat) { out.set(a, o); o += a.length; }
  return out;
}
const full = (type, version, flags, ...parts) => box(type, [version, (flags >> 16) & 255, (flags >> 8) & 255, flags & 255], ...parts);
function muxMP4({ w, h, fps, samples, avcC }) {
  const timescale = fps * 1000, delta = 1000;
  const dur = samples.length * delta;
  const matrix = [0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 64, 0, 0, 0];
  const mvhd = full('mvhd', 0, 0, be32(0), be32(0), be32(timescale), be32(dur), be32(0x00010000), be16(0x0100), new Uint8Array(10), matrix, new Uint8Array(24), be32(2));
  const tkhd = full('tkhd', 0, 3, be32(0), be32(0), be32(1), be32(0), be32(dur), new Uint8Array(8), be16(0), be16(0), be16(0), be16(0), matrix, be32(w << 16), be32(h << 16));
  const mdhd = full('mdhd', 0, 0, be32(0), be32(0), be32(timescale), be32(dur), be16(0x55c4), be16(0));
  const hdlr = full('hdlr', 0, 0, be32(0), [...'vide'].map((c) => c.charCodeAt(0)), new Uint8Array(12), [...'VideoHandler'].map((c) => c.charCodeAt(0)), [0]);
  const vmhd = full('vmhd', 0, 1, new Uint8Array(8));
  const dinf = box('dinf', full('dref', 0, 0, be32(1), full('url ', 0, 1)));
  const avc1 = box('avc1', new Uint8Array(6), be16(1), new Uint8Array(16), be16(w), be16(h), be32(0x00480000), be32(0x00480000), be32(0), be16(1), new Uint8Array(32), be16(0x18), be16(0xffff), box('avcC', avcC));
  const stsd = full('stsd', 0, 0, be32(1), avc1);
  const stts = full('stts', 0, 0, be32(1), be32(samples.length), be32(delta));
  const keys = samples.map((s, i) => (s.key ? i + 1 : 0)).filter(Boolean);
  const stss = full('stss', 0, 0, be32(keys.length), ...keys.map(be32));
  const stsc = full('stsc', 0, 0, be32(1), be32(1), be32(samples.length), be32(1));
  const stsz = full('stsz', 0, 0, be32(0), be32(samples.length), ...samples.map((s) => be32(s.data.length)));
  const ftyp = box('ftyp', [...'isom'].map((c) => c.charCodeAt(0)), be32(512), ...['isom', 'iso2', 'avc1', 'mp41'].map((s) => [...s].map((c) => c.charCodeAt(0))));
  const build = (offset) => {
    const stco = full('stco', 0, 0, be32(1), be32(offset));
    const stbl = box('stbl', stsd, stts, stss, stsc, stsz, stco);
    const minf = box('minf', vmhd, dinf, stbl);
    const mdia = box('mdia', mdhd, hdlr, minf);
    const trak = box('trak', tkhd, mdia);
    return box('moov', mvhd, trak);
  };
  const moovLen = build(0).length;
  const moov = build(ftyp.length + moovLen + 8);
  const mdatLen = 8 + samples.reduce((n, s) => n + s.data.length, 0);
  return new Blob([ftyp, moov, new Uint8Array([...be32(mdatLen), ...[...'mdat'].map((c) => c.charCodeAt(0))]), ...samples.map((s) => s.data)], { type: 'video/mp4' });
}
async function pickAvcCodec(w, h, fps, bitrate) {
  for (const codec of ['avc1.640033', 'avc1.640028', 'avc1.4d0028', 'avc1.42E01F', 'avc1.42001f']) {
    const cfg = { codec, width: w, height: h, bitrate, framerate: fps, avc: { format: 'avc' } };
    try { if ((await VideoEncoder.isConfigSupported(cfg)).supported) return cfg; } catch { /* next */ }
  }
  return null;
}
export const canEncodeMP4 = () => typeof VideoEncoder !== 'undefined' || typeof MediaRecorder !== 'undefined';

export async function exportMP4(renderer, doc, { width, fps, duration, quality = 0.8, onProgress = () => {}, signal }) {
  let { w, h } = exportSize(doc, width);
  w -= w % 2; h -= h % 2;
  const times = frameTimes(doc, { fps, duration });
  const bitrate = Math.round(w * h * fps * (0.08 + quality * 0.17));
  const flatDoc = doc.background.type === 'transparent' ? { ...doc, background: { type: 'color', color: flatColor(doc), color2: flatColor(doc), angle: 90 } } : doc;
  const cfg = typeof VideoEncoder !== 'undefined' ? await pickAvcCodec(w, h, fps, bitrate) : null;
  if (!cfg) return exportWithRecorder(renderer, flatDoc, { w, h, fps, times, onProgress, signal });
  const samples = [];
  let avcC = null, failed = null;
  const enc = new VideoEncoder({
    output: (chunk, meta) => {
      if (meta?.decoderConfig?.description && !avcC) avcC = new Uint8Array(meta.decoderConfig.description instanceof ArrayBuffer ? meta.decoderConfig.description : meta.decoderConfig.description.buffer);
      const data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      samples.push({ data, key: chunk.type === 'key' });
    },
    error: (e) => { failed = e; },
  });
  enc.configure(cfg);
  for (let i = 0; i < times.length; i++) {
    if (signal?.aborted) { enc.close(); throw new DOMException('Export cancelled', 'AbortError'); }
    if (failed) throw failed;
    const c = renderFrame(renderer, flatDoc, times[i], { w, h, background: true });
    const frame = new VideoFrame(c, { timestamp: Math.round((i * 1e6) / fps), duration: Math.round(1e6 / fps) });
    enc.encode(frame, { keyFrame: i % (fps * 2) === 0 });
    frame.close();
    while (enc.encodeQueueSize > 4) await new Promise((r) => setTimeout(r, 5));
    onProgress((i + 1) / times.length * 0.95, `Encoding frame ${i + 1} of ${times.length}`);
    if (i % 2 === 0) await yieldUI();
  }
  await enc.flush();
  enc.close();
  if (failed) throw failed;
  if (!avcC) throw new Error('The video encoder did not provide its configuration.');
  onProgress(1, 'Packaging MP4');
  return muxMP4({ w, h, fps, samples, avcC });
}
async function exportWithRecorder(renderer, doc, { w, h, fps, times, onProgress, signal }) {
  const c = mk(w, h);
  const ctx = c.getContext('2d');
  const stream = c.captureStream(0);
  const track = stream.getVideoTracks()[0];
  const type = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find((t) => MediaRecorder.isTypeSupported(t));
  if (!type) throw new Error('Video export is not supported in this browser.');
  const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: Math.round(w * h * fps * 0.2) });
  const parts = [];
  rec.ondataavailable = (e) => e.data.size && parts.push(e.data);
  const done = new Promise((r) => { rec.onstop = r; });
  rec.start();
  for (let i = 0; i < times.length; i++) {
    if (signal?.aborted) { rec.stop(); throw new DOMException('Export cancelled', 'AbortError'); }
    if (typeof renderer === 'function') { ctx.clearRect(0, 0, w, h); ctx.drawImage(renderer(times[i], { w, h, background: true }), 0, 0, w, h); }
    else renderer.render(ctx, doc, times[i], { scale: w / doc.width, background: true });
    track.requestFrame?.();
    onProgress((i + 1) / times.length, `Recording frame ${i + 1} of ${times.length}`);
    await new Promise((r) => setTimeout(r, 1000 / fps));
  }
  rec.stop();
  await done;
  return new Blob(parts, { type: type.split(';')[0] });
}

export function download(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
export const safeName = (s) => (String(s).replace(/[^A-Za-z0-9 _-]+/g, '').trim().replace(/\s+/g, '-') || 'gift').slice(0, 60);
