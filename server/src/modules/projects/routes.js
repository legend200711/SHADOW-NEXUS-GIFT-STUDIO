import express from 'express';
import multer from 'multer';
import { ah, badRequest, notFound } from '../../core/errors.js';
import { requireAuth } from '../../auth/middleware.js';
import { str } from '../../core/validate.js';
import { newId, now } from '../../core/ids.js';
import { EFFECT_DEFS, effectParams } from '../../../../shared/effect-defs.js';
import { normalizeScene, normMaterial } from '../../../../shared/scene-schema.js';

export function projectRoutes(ctx) {
  const r = express.Router();
  const P = ctx.projects;
  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 300 * 1024 * 1024, files: 1 } });
  r.use(requireAuth);
  r.get('/', ah((req, res) => res.json({ projects: P.list(req.user, { q: req.query.q || '', status: req.query.status || '', sort: req.query.sort || 'updated' }) })));
  r.post('/', ah((req, res) => res.status(201).json({ project: P.create(req.user, req.body ?? {}) })));
  r.post('/import', upload.single('file'), ah((req, res) => {
    if (!req.file) throw badRequest('Choose a .snxproj file.');
    res.status(201).json({ project: P.import(req.user, req.file.buffer) });
  }));
  r.get('/:id', ah((req, res) => res.json({ project: P.get(req.user, req.params.id) })));
  r.put('/:id', ah((req, res) => res.json(P.save(req.user, req.params.id, req.body ?? {}))));
  r.patch('/:id', ah((req, res) => res.json({ project: P.rename(req.user, req.params.id, req.body?.name) })));
  r.delete('/:id', ah((req, res) => res.json(P.remove(req.user, req.params.id))));
  r.post('/:id/restore-template', ah((req, res) => res.json(P.restoreTemplate(req.user, req.params.id))));
  r.post('/:id/duplicate', ah((req, res) => res.status(201).json({ project: P.duplicate(req.user, req.params.id) })));
  r.get('/:id/versions', ah((req, res) => res.json({ versions: P.versions(req.user, req.params.id) })));
  r.get('/:id/versions/:vid', ah((req, res) => res.json({ version: P.version(req.user, req.params.id, req.params.vid) })));
  r.post('/:id/versions/:vid/restore', ah((req, res) => res.json(P.restore(req.user, req.params.id, req.params.vid))));
  r.post('/:id/publish', ah((req, res) => res.json({ project: P.publish(req.user, req.params.id, req.body ?? {}) })));
  r.patch('/:id/gift', ah((req, res) => res.json({ project: P.updateGift(req.user, req.params.id, req.body ?? {}) })));
  r.get('/:id/package', ah((req, res) => {
    const { buffer, filename } = P.package(req.user, req.params.id);
    res.set({ 'Content-Type': 'application/zip' }).attachment(filename).send(buffer);
  }));
  return r;
}

// Preloaded templates (Founder's Hologram Series).
export function templateRoutes(ctx) {
  const r = express.Router();
  r.use(requireAuth);
  r.get('/', (_req, res) => res.json({ templates: ctx.projects.templates() }));
  r.post('/:sku/new', ah((req, res) => res.status(201).json({ project: ctx.projects.fromTemplate(req.user, req.params.sku, req.body ?? {}) })));
  return r;
}

// Effects library: reusable, named effect settings.
const PRESET3D = ['material3d', 'environment3d', 'effect3d', 'animation3d'];
function clean3d(type, c) {
  if (JSON.stringify(c).length > 32768) throw badRequest('Preset is too large.');
  if (type === 'material3d') return normMaterial(c);
  if (type === 'environment3d') { const s = normalizeScene({ environment: c.environment, lights: Array.isArray(c.lights) ? c.lights : undefined }); return { environment: s.environment, lights: s.lights }; }
  if (type === 'effect3d') { const f = normalizeScene({ effects: [c] }).effects[0]; if (!f) throw badRequest('Unknown 3D effect type.'); delete f.id; delete f.target; return f; }
  const tl = normalizeScene({ timeline: c }).timeline;
  return { presets: tl.presets, duration: tl.duration, loop: tl.loop, speed: tl.speed };
}

export function presetRoutes(ctx) {
  const r = express.Router();
  const { db } = ctx;
  const view = (p) => ({ id: p.id, name: p.name, type: p.type, config: JSON.parse(p.config_json), updatedAt: p.updated_at });
  const clean = (body) => {
    const type = body.type;
    if (PRESET3D.includes(type)) return { type, name: str(body.name, 'Preset name', { min: 1, max: 60 }), config: JSON.stringify(clean3d(type, body.config ?? {})) };
    if (!EFFECT_DEFS[type]) throw badRequest('Unknown effect type.');
    const c = body.config ?? {};
    return { type, name: str(body.name, 'Preset name', { min: 1, max: 60 }), config: JSON.stringify({ params: effectParams(type, c.params), place: c.place === 'below' ? 'below' : 'above', blend: typeof c.blend === 'string' ? c.blend.slice(0, 20) : EFFECT_DEFS[type].blend, opacity: Math.min(1, Math.max(0, Number(c.opacity ?? 1))) }) };
  };
  r.use(requireAuth);
  // ?scope=3d lists the 3D studio's presets (materials, environments, effects, animations); the default lists 2D effect presets.
  r.get('/', (req, res) => {
    const three = req.query.scope === '3d';
    const rows = db.all('SELECT * FROM effect_presets WHERE owner_id = ? ORDER BY updated_at DESC', req.user.id).filter((p) => PRESET3D.includes(p.type) === three);
    res.json({ presets: rows.map(view) });
  });
  r.post('/', ah((req, res) => {
    const c = clean(req.body ?? {});
    const id = newId('efp');
    db.run('INSERT INTO effect_presets (id, owner_id, name, type, config_json, created_at, updated_at) VALUES (?,?,?,?,?,?,?)', id, req.user.id, c.name, c.type, c.config, now(), now());
    res.status(201).json({ preset: view(db.get('SELECT * FROM effect_presets WHERE id = ?', id)) });
  }));
  r.put('/:id', ah((req, res) => {
    const p = db.get('SELECT * FROM effect_presets WHERE id = ? AND owner_id = ?', req.params.id, req.user.id);
    if (!p) throw notFound('Preset');
    const c = clean({ type: p.type, ...req.body });
    db.run('UPDATE effect_presets SET name = ?, config_json = ?, updated_at = ? WHERE id = ?', c.name, c.config, now(), p.id);
    res.json({ preset: view(db.get('SELECT * FROM effect_presets WHERE id = ?', p.id)) });
  }));
  r.delete('/:id', (req, res) => res.json({ deleted: db.run('DELETE FROM effect_presets WHERE id = ? AND owner_id = ?', req.params.id, req.user.id).changes > 0 }));
  return r;
}
