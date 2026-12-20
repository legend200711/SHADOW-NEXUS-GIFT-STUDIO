// Identify an uploaded file by its bytes (never by its name or claimed type) and read its dimensions.
// Supports PNG (incl. APNG), JPEG (with EXIF orientation), WebP (lossy, lossless, animated) and GIF; MP4/WebM for renders.
const u16be = (b, o) => b.readUInt16BE(o);
const u32be = (b, o) => b.readUInt32BE(o);

function png(b) {
  if (b.length < 24 || b.toString('ascii', 12, 16) !== 'IHDR') return null;
  let frames = 1;
  for (let o = 8; o + 8 <= b.length;) {
    const len = u32be(b, o), type = b.toString('ascii', o + 4, o + 8);
    if (type === 'acTL' && o + 12 <= b.length) { frames = u32be(b, o + 8); break; }
    if (type === 'IDAT' || type === 'IEND') break;
    o += 12 + len;
  }
  return { mime: 'image/png', ext: 'png', width: u32be(b, 16), height: u32be(b, 20), frames };
}

function exifOrientation(b, o, end) {
  if (b.toString('ascii', o, o + 4) !== 'Exif') return 1;
  const t = o + 6;
  const le = b.toString('ascii', t, t + 2) === 'II';
  const r16 = (x) => (le ? b.readUInt16LE(x) : b.readUInt16BE(x));
  const r32 = (x) => (le ? b.readUInt32LE(x) : b.readUInt32BE(x));
  const ifd = t + r32(t + 4);
  if (ifd + 2 > end) return 1;
  const n = r16(ifd);
  for (let i = 0; i < n; i++) {
    const e = ifd + 2 + i * 12;
    if (e + 12 > end) break;
    if (r16(e) === 0x0112) return r16(e + 8);
  }
  return 1;
}

function jpeg(b) {
  let o = 2, orientation = 1;
  while (o + 4 < b.length) {
    if (b[o] !== 0xff) { o++; continue; }
    const m = b[o + 1];
    if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) { o += 2; continue; }
    const len = u16be(b, o + 2);
    if (m === 0xe1) orientation = exifOrientation(b, o + 4, Math.min(b.length, o + 2 + len));
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) {
      let h = u16be(b, o + 5), w = u16be(b, o + 7);
      if (orientation >= 5 && orientation <= 8) [w, h] = [h, w];
      return { mime: 'image/jpeg', ext: 'jpg', width: w, height: h, frames: 1 };
    }
    o += 2 + len;
  }
  return null;
}

function webp(b) {
  let frames = 0, out = null;
  for (let o = 12; o + 8 <= b.length;) {
    const type = b.toString('ascii', o, o + 4), len = b.readUInt32LE(o + 4), d = o + 8;
    if (type === 'VP8X' && !out) out = { width: 1 + b.readUIntLE(d + 4, 3), height: 1 + b.readUIntLE(d + 7, 3) };
    else if (type === 'VP8 ' && !out) out = { width: b.readUInt16LE(d + 6) & 0x3fff, height: b.readUInt16LE(d + 8) & 0x3fff };
    else if (type === 'VP8L' && !out) { const v = b.readUInt32LE(d + 1); out = { width: (v & 0x3fff) + 1, height: ((v >> 14) & 0x3fff) + 1 }; }
    else if (type === 'ANMF') frames++;
    o = d + len + (len & 1);
  }
  return out && { mime: 'image/webp', ext: 'webp', ...out, frames: Math.max(1, frames) };
}

function gif(b) {
  const width = b.readUInt16LE(6), height = b.readUInt16LE(8);
  let o = 13, frames = 0;
  if (b[10] & 0x80) o += 3 * (1 << ((b[10] & 7) + 1));
  const skipBlocks = () => { while (o < b.length && b[o] !== 0) o += b[o] + 1; o++; };
  while (o < b.length) {
    const c = b[o];
    if (c === 0x3b) break;
    if (c === 0x21) { o += 2; skipBlocks(); continue; }
    if (c === 0x2c) {
      frames++;
      const f = b[o + 9];
      o += 10;
      if (f & 0x80) o += 3 * (1 << ((f & 7) + 1));
      o++; skipBlocks(); continue;
    }
    break;
  }
  return { mime: 'image/gif', ext: 'gif', width, height, frames: Math.max(1, frames) };
}

export function imageInfo(b) {
  if (!Buffer.isBuffer(b) || b.length < 16) return null;
  if (b[0] === 0x89 && b.toString('ascii', 1, 4) === 'PNG') return png(b);
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return jpeg(b);
  if (b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') return webp(b);
  if (b.toString('ascii', 0, 4) === 'GIF8') return gif(b);
  return null;
}

/** Video renders (exported previews saved to the library). Dimensions are reported by the client. */
export function videoInfo(b) {
  if (b.length >= 12 && b.toString('ascii', 4, 8) === 'ftyp') return { mime: 'video/mp4', ext: 'mp4' };
  if (b.length >= 4 && b.readUInt32BE(0) === 0x1a45dfa3) return { mime: 'video/webm', ext: 'webm' };
  return null;
}

/**
 * Identify a 3D model: binary glTF 2.0 (.glb) or self-contained JSON glTF 2.0 (.gltf with embedded data: URIs).
 * Returns { mime, ext, width: 0, height: 0, frames: 1 } or null; throws { reason } for a glTF that can't be used on its own.
 */
export function modelInfo(b) {
  if (b.length >= 20 && b.toString('ascii', 0, 4) === 'glTF') {
    const version = b.readUInt32LE(4), total = b.readUInt32LE(8);
    if (version !== 2) return { invalid: `This GLB is glTF version ${version}; only glTF 2.0 models are supported.` };
    if (total > b.length) return { invalid: 'This GLB file is incomplete (it is shorter than its header says).' };
    return { mime: 'model/gltf-binary', ext: 'glb', width: 0, height: 0, frames: 1 };
  }
  const head = b.toString('utf8', 0, Math.min(b.length, 64)).trimStart();
  if (!head.startsWith('{')) return null;
  let j;
  try { j = JSON.parse(b.toString('utf8')); } catch { return null; }
  if (!j || typeof j !== 'object' || !j.asset) return null;
  if (String(j.asset.version ?? '').split('.')[0] !== '2') return { invalid: 'Only glTF 2.0 models are supported.' };
  const ext = [...(j.buffers ?? []), ...(j.images ?? [])].map((x) => x?.uri).filter((u) => u && !String(u).startsWith('data:'));
  if (ext.length) return { invalid: `This .gltf needs ${ext.length} separate file${ext.length > 1 ? 's' : ''} (${ext.slice(0, 3).join(', ')}). Export it as a single .glb, or as .gltf with embedded resources.` };
  return { mime: 'model/gltf+json', ext: 'gltf', width: 0, height: 0, frames: 1 };
}
