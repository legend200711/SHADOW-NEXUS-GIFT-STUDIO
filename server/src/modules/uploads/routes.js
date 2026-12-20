// Local file uploads (images only) stored under data/uploads. No cloud storage.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { Router } from 'express';
import multer from 'multer';
import { ah, badRequest } from '../../core/errors.js';
import { requireAuth, requirePermission } from '../../auth/middleware.js';

const TYPES = { 'image/png': '.png', 'image/jpeg': '.jpg', 'image/gif': '.gif', 'image/webp': '.webp', 'image/svg+xml': '.svg' };
const PURPOSES = ['avatar', 'cover', 'post', 'gift'];

export function uploadRoutes(ctx) {
  const r = Router();
  fs.mkdirSync(ctx.config.uploadDir, { recursive: true });
  const upload = multer({
    storage: multer.diskStorage({
      destination: (req, _file, cb) => {
        const dir = path.join(ctx.config.uploadDir, req.params.purpose);
        fs.mkdirSync(dir, { recursive: true });
        cb(null, dir);
      },
      filename: (_req, file, cb) => cb(null, `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${TYPES[file.mimetype]}`),
    }),
    limits: { fileSize: ctx.config.maxUploadBytes, files: 1 },
    fileFilter: (_req, file, cb) => (TYPES[file.mimetype] ? cb(null, true) : cb(badRequest('Only PNG, JPEG, GIF, WebP or SVG images are allowed.'))),
  });

  r.post('/:purpose', requireAuth, (req, res, next) => {
    if (!PURPOSES.includes(req.params.purpose)) return next(badRequest('Unknown upload type.'));
    if (req.params.purpose === 'gift') return requirePermission('lab.access')(req, res, next);
    // SVG allowed only for gift artwork (designers); members upload raster images.
    next();
  }, upload.single('file'), ah((req, res) => {
    if (!req.file) throw badRequest('No file received.');
    if (req.file.mimetype === 'image/svg+xml' && req.params.purpose !== 'gift') {
      fs.unlinkSync(req.file.path);
      throw badRequest('SVG uploads are only allowed for gift artwork.');
    }
    const url = `/uploads/${req.params.purpose}/${req.file.filename}`;
    ctx.activity.log(req.user.id, 'upload', req.params.purpose, url, { bytes: req.file.size });
    res.status(201).json({ url, bytes: req.file.size, type: req.file.mimetype });
  }));
  return r;
}
