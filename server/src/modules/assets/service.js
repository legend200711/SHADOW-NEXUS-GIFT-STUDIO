// Artwork storage. Files are content-addressed (sha256) and written once: an original upload is never modified,
// overwritten or deleted (only archived). Edits produce new derived assets that point back to their source.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { newId, now } from '../../core/ids.js';
import { badRequest, notFound } from '../../core/errors.js';
import { imageInfo, videoInfo, modelInfo } from './image-info.js';

export const ASSET_KINDS = ['original', 'layer', 'thumbnail', 'render'];
const MAX_DIM = 16384;

export function makeAssets(ctx) {
  const { db, config } = ctx;
  const dir = config.assetDir;

  const view = (a) => a && ({
    id: a.id, kind: a.kind, name: a.name, mime: a.mime, ext: a.ext, width: a.width, height: a.height, frames: a.frames,
    bytes: a.bytes, url: `/assets/${a.id}/file`, previewUrl: a.preview_id ? `/assets/${a.preview_id}/file` : null,
    sourceId: a.source_id, archived: !!a.archived, createdAt: a.created_at,
  });
  const row = (id) => db.get('SELECT * FROM assets WHERE id = ?', id);

  const api = {
    view, row,
    filePath: (a) => path.join(dir, a.file),

    /** Store bytes as an asset. Identical bytes for the same owner and kind return the existing asset. */
    store(ownerId, { buffer, name = '', kind = 'original', sourceId = null, width, height }) {
      if (!ASSET_KINDS.includes(kind)) throw badRequest('Unknown asset kind.');
      if (!buffer?.length) throw badRequest('Empty file.');
      if (buffer.length > config.assetMaxBytes) throw badRequest(`File is too large (max ${Math.round(config.assetMaxBytes / 1048576)} MB).`);
      let info = imageInfo(buffer);
      if (!info && kind === 'render') {
        const v = videoInfo(buffer);
        if (v) info = { ...v, width: Math.max(0, Number(width) | 0), height: Math.max(0, Number(height) | 0), frames: 1 };
      }
      if (!info && kind === 'original') {
        const m = modelInfo(buffer);
        if (m?.invalid) throw badRequest(m.invalid);
        if (m) {
          if (buffer.length > config.modelMaxBytes) throw badRequest(`3D model is too large (max ${Math.round(config.modelMaxBytes / 1048576)} MB). Reduce texture sizes or polygon count.`);
          info = m;
        }
      }
      if (!info) throw badRequest('Unsupported file. Upload PNG, JPG, WebP or GIF images, or GLB / GLTF 3D models.');
      if (info.mime.startsWith('image/') && (!info.width || !info.height || info.width > MAX_DIM || info.height > MAX_DIM)) throw badRequest(`Image dimensions must be between 1 and ${MAX_DIM} pixels.`);
      if (sourceId && !row(sourceId)) throw badRequest('Unknown source asset.');
      const sha = crypto.createHash('sha256').update(buffer).digest('hex');
      const dupe = db.get('SELECT * FROM assets WHERE sha256 = ? AND owner_id IS ? AND kind = ? ORDER BY created_at LIMIT 1', sha, ownerId, kind);
      if (dupe) {
        if (dupe.archived) db.run('UPDATE assets SET archived = 0 WHERE id = ?', dupe.id);
        return view(row(dupe.id));
      }
      const file = `${kind}/${sha.slice(0, 2)}/${sha}.${info.ext}`;
      const abs = path.join(dir, file);
      fs.mkdirSync(path.dirname(abs), { recursive: true });
      try { fs.writeFileSync(abs, buffer, { flag: 'wx' }); } catch (e) { if (e.code !== 'EEXIST') throw e; }
      const id = `ast_${crypto.randomBytes(8).toString('hex')}`;
      const clean = String(name).replace(/[\u0000-\u001f]/g, '').slice(0, 120) || `${kind}.${info.ext}`;
      db.run(`INSERT INTO assets (id, owner_id, kind, name, mime, ext, width, height, frames, bytes, sha256, file, source_id, created_at)
              VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, id, ownerId, kind, clean, info.mime, info.ext, info.width, info.height, info.frames ?? 1, buffer.length, sha, file, sourceId, now());
      return view(row(id));
    },

    get(id) { const a = row(id); if (!a) throw notFound('Artwork'); return view(a); },

    list(ownerId, { kind = 'original', q = '', archived = false, limit = 200, all = false, media = 'image' } = {}) {
      const where = ['kind = ?', 'archived = ?'];
      const p = [kind, archived ? 1 : 0];
      // media: 'image' (default, so 2D pickers never see models), 'model', or 'any'
      if (media === 'image') where.push("mime NOT LIKE 'model/%'");
      else if (media === 'model') where.push("mime LIKE 'model/%'");
      if (!all) { where.push('owner_id IS ?'); p.push(ownerId); }
      if (q) { where.push('name LIKE ?'); p.push(`%${q}%`); }
      return db.all(`SELECT * FROM assets WHERE ${where.join(' AND ')} ORDER BY created_at DESC LIMIT ?`, ...p, Math.min(500, limit)).map(view);
    },

    update(id, { name, archived }) {
      const a = row(id);
      if (!a) throw notFound('Artwork');
      if (typeof name === 'string') db.run('UPDATE assets SET name = ? WHERE id = ?', name.slice(0, 120), id);
      if (archived !== undefined) db.run('UPDATE assets SET archived = ? WHERE id = ?', archived ? 1 : 0, id);
      return view(row(id));
    },

    setPreview(id, previewId) { db.run('UPDATE assets SET preview_id = ? WHERE id = ?', previewId, id); return view(row(id)); },

    /** Where an asset is used (project names). */
    usage(id) {
      return db.all('SELECT id, name FROM projects WHERE doc_json LIKE ?', `%"${id}"%`).map((p) => ({ projectId: p.id, name: p.name }));
    },

    /** Remove unreferenced derived files older than an hour. Originals and renders are never removed. */
    collectGarbage() {
      const cutoff = new Date(Date.now() - 3600e3).toISOString();
      const candidates = db.all("SELECT * FROM assets WHERE kind IN ('layer','thumbnail') AND created_at < ?", cutoff);
      if (!candidates.length) return 0;
      const blobs = [
        ...db.all('SELECT doc_json d FROM projects'), ...db.all('SELECT doc_json d FROM project_versions'),
        ...db.all('SELECT creator_doc_json d FROM gifts WHERE creator_doc_json IS NOT NULL'),
      ].map((r) => r.d).join('\n');
      const used = new Set([
        ...db.all('SELECT thumbnail_asset_id i FROM projects WHERE thumbnail_asset_id IS NOT NULL').map((r) => r.i),
        ...db.all('SELECT preview_id i FROM assets WHERE preview_id IS NOT NULL').map((r) => r.i),
        ...db.all("SELECT thumbnail_url u FROM gifts WHERE thumbnail_url LIKE '/assets/%'").map((r) => r.u.split('/')[2]),
        ...db.all("SELECT artwork_url u FROM gifts WHERE artwork_url LIKE '/assets/%'").map((r) => r.u.split('/')[2]),
      ]);
      let n = 0;
      for (const a of candidates) {
        if (used.has(a.id) || blobs.includes(a.id)) continue;
        db.run('DELETE FROM assets WHERE id = ?', a.id);
        if (!db.get('SELECT 1 FROM assets WHERE file = ?', a.file)) fs.rmSync(path.join(dir, a.file), { force: true });
        n++;
      }
      return n;
    },
  };
  return api;
}
