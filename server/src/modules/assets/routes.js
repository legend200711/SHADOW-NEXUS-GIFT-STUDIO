import express from 'express';
import multer from 'multer';
import { ah, badRequest, notFound } from '../../core/errors.js';
import { requireAuth } from '../../auth/middleware.js';

export function assetRoutes(ctx) {
  const r = express.Router();
  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: Math.max(ctx.config.assetMaxBytes, ctx.config.modelMaxBytes), files: 20 } });
  r.use(requireAuth);
  r.post('/', upload.array('files', 20), ah((req, res) => {
    if (!req.files?.length) throw badRequest('Choose at least one image or 3D model.');
    const kind = req.body.kind || 'original';
    const out = [], errors = [];
    for (const f of req.files) {
      try { out.push(ctx.assets.store(req.user.id, { buffer: f.buffer, name: f.originalname, kind, sourceId: req.body.sourceId || null, width: req.body.width, height: req.body.height })); }
      catch (e) { if (!e.status) throw e; errors.push({ name: f.originalname, message: e.message }); }
    }
    if (!out.length) throw badRequest(errors[0]?.message ?? 'Upload failed.', { errors });
    res.status(201).json({ assets: out, errors });
  }));
  r.get('/', ah((req, res) => res.json({ assets: ctx.assets.list(req.user.id, { kind: req.query.kind || 'original', q: req.query.q || '', archived: req.query.archived === '1', media: ['image', 'model', 'any'].includes(req.query.media) ? req.query.media : 'image' }) })));
  r.get('/:id', ah((req, res) => res.json({ asset: ctx.assets.get(req.params.id), usage: ctx.assets.usage(req.params.id) })));
  r.patch('/:id', ah((req, res) => res.json({ asset: ctx.assets.update(req.params.id, req.body ?? {}) })));
  r.post('/:id/preview', upload.single('file'), ah((req, res) => {
    const a = ctx.assets.row(req.params.id);
    if (!a) throw notFound('Artwork');
    if (!req.file) throw badRequest('No preview file.');
    const p = ctx.assets.store(a.owner_id, { buffer: req.file.buffer, name: `${a.name} (preview)`, kind: 'thumbnail', sourceId: a.id });
    res.json({ asset: ctx.assets.setPreview(a.id, p.id) });
  }));
  return r;
}

/** GET /assets/:id/file — immutable, cacheable. Ids are unguessable (64 random bits). */
export function assetFileRoute(ctx) {
  const r = express.Router();
  r.get('/:id/file', (req, res, next) => {
    if (!/^ast_[0-9a-f]{16}$/.test(req.params.id)) return next();
    const a = ctx.assets.row(req.params.id);
    if (!a) return next(notFound('Artwork'));
    res.set({ 'Content-Type': a.mime, 'Cache-Control': 'public, max-age=31536000, immutable', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'", 'Cross-Origin-Resource-Policy': 'same-origin' });
    if (req.query.download) res.attachment(a.name.includes('.') ? a.name : `${a.name}.${a.ext}`);
    res.sendFile(ctx.assets.filePath(a), (e) => { if (e && !res.headersSent) next(notFound('Artwork file')); });
  });
  return r;
}
