// Editable gift projects: the layered document, its revisions/versions, publishing to the catalog and
// .snxproj packages (project + every source and derived asset, kept separately).
import { newId, now } from '../../core/ids.js';
import { badRequest, conflict, forbidden, notFound } from '../../core/errors.js';
import { str, int, oneOf } from '../../core/validate.js';
import { can } from '../../auth/permissions.js';
import { normalizeDoc, collectAssetIds, remapAssets, newDoc, ASSET_RE } from '../../../../shared/project-schema.js';
import { EFFECT_TYPES } from '../../../../shared/effect-defs.js';
import { RARITIES } from '../../../../shared/rarity.js';
import { founderBySku } from '../../../../shared/founders.js';
import { HOLOGRAMS, hologramBySku, templateDoc as templateDoc2d } from '../../../../shared/holograms.js';
import { HOLOGRAMS_3D, hologram3dBySku, template3dDoc } from '../../../../shared/holograms3d.js';
// the Founder's Hologram Series is 3D; the earlier 2D designs stay available as legacy templates
import { universeBySku, universeDoc, universe2dDoc } from '../../../../shared/gift-universe.js';
// the gift universe (shared/gift-universe.js) adds 66 more preloaded templates, each with a 2D holographic variant
import { CLASSIC_3D, classic3dDoc } from '../../../../shared/classic3d.js';
const isTemplate = (sku) => !!(hologramBySku(sku) || universeBySku(sku) || CLASSIC_3D[sku]);
const templateDoc = (sku, { legacy2d = false } = {}) => (CLASSIC_3D[sku] ? classic3dDoc(sku) : universeBySku(sku) ? (legacy2d ? universe2dDoc(sku) : universeDoc(sku)) : legacy2d ? templateDoc2d(sku) : template3dDoc(sku));
import { zipRead, zipWrite } from './zip.js';
import fs from 'node:fs';
import crypto from 'node:crypto';

const MAX_DOC_BYTES = 6 * 1024 * 1024;
const KEEP_VERSIONS = 30;
const AUTO_VERSION_EVERY_MS = 10 * 60e3;

export function makeProjects(ctx) {
  const { db } = ctx;
  const norm = (doc) => normalizeDoc(doc, { effectTypes: EFFECT_TYPES });
  const row = (id) => db.get('SELECT * FROM projects WHERE id = ?', id);

  function access(user, id) {
    const p = row(id);
    if (!p || (p.owner_id !== user.id && !can(user, 'gifts.manage'))) throw notFound('Project');
    return p;
  }

  function checkDoc(doc) {
    const json = JSON.stringify(doc);
    if (json.length > MAX_DOC_BYTES) throw badRequest('Project is too large.');
    for (const id of collectAssetIds(doc)) {
      if (!ASSET_RE.test(id)) throw badRequest('Some layer pixels have not been uploaded yet. Try saving again.');
      if (!db.get('SELECT 1 FROM assets WHERE id = ?', id)) throw badRequest(`A layer refers to missing artwork (${id}).`);
    }
    return json;
  }

  function addVersion(p, json, kind, userId, label = '') {
    db.run('INSERT INTO project_versions (id, project_id, revision, kind, label, doc_json, created_by, created_at) VALUES (?,?,?,?,?,?,?,?)',
      newId('ver'), p.id, p.revision, kind, label, json, userId, now());
    // Keep the newest versions; publish snapshots are always kept.
    const extra = db.all("SELECT id FROM project_versions WHERE project_id = ? AND kind <> 'publish' ORDER BY created_at DESC, rowid DESC LIMIT -1 OFFSET ?", p.id, KEEP_VERSIONS);
    for (const v of extra) db.run('DELETE FROM project_versions WHERE id = ?', v.id);
  }

  function view(p, { withDoc = false } = {}) {
    const g = p.gift_id ? ctx.catalog.row(p.gift_id) : null;
    const doc = JSON.parse(p.doc_json);
    const out = {
      id: p.id, name: p.name, revision: p.revision, createdAt: p.created_at, updatedAt: p.updated_at,
      owner: ctx.users.summaryById(p.owner_id),
      thumbnailUrl: p.thumbnail_asset_id ? `/assets/${p.thumbnail_asset_id}/file` : null,
      gift: g ? ctx.catalog.view(g, { admin: true }) : null,
      status: g?.status ?? 'draft',
      unpublishedChanges: g ? g.status !== 'published' || g.published_revision !== p.revision : true,
      kind: doc.kind === '3d' ? '3d' : '2d',
      stats: doc.kind === '3d'
        ? { kind: '3d', objects: doc.scene.objects.length, creatures: doc.scene.objects.filter((o) => o.type === 'creature').map((o) => o.creature.kind), models: doc.scene.objects.filter((o) => o.type === 'model').length, images: doc.scene.objects.filter((o) => o.type === 'image').length, lights: doc.scene.lights.length, effects: doc.scene.effects.length, tracks: doc.scene.timeline.tracks.length, duration: doc.scene.timeline.duration, mode: doc.scene.timeline.mode, environment: doc.scene.environment.preset, material: doc.scene.objects.find((o) => o.type !== 'primitive')?.material.preset ?? null }
        : { kind: '2d', width: doc.width, height: doc.height, layers: countLayers(doc.layers), duration: doc.animation.duration, effects: doc.animation.effects.length, mode: doc.animation.mode },
    };
    if (withDoc) out.doc = doc;
    return out;
  }
  const countLayers = (ls) => ls.reduce((n, l) => n + 1 + (l.children ? countLayers(l.children) : 0), 0);

  function giftFields(input = {}, existing = null) {
    const out = {};
    const has = (k) => k in input;
    if (has('name')) out.name = str(input.name, 'Gift name', { min: 2, max: 60 });
    if (has('description')) out.description = str(input.description ?? '', 'Description', { max: 400 });
    if (has('price')) out.price = int(input.price, 'Shadow Coin price', { min: 0, max: 1_000_000 });
    if (has('rarity')) out.rarity = oneOf(input.rarity, 'Rarity', RARITIES);
    if (has('categoryId')) out.categoryId = input.categoryId;
    if (has('sku') && input.sku && input.sku !== existing?.sku) out.sku = input.sku;
    return out;
  }

  const api = {
    view, row,

    list(user, { q = '', status = '', sort = 'updated', limit = 200 } = {}) {
      const where = [];
      const p = [];
      if (!can(user, 'gifts.manage')) { where.push('p.owner_id = ?'); p.push(user.id); }
      if (q) { where.push('(p.name LIKE ? OR g.name LIKE ? OR g.sku LIKE ?)'); p.push(`%${q}%`, `%${q}%`, `%${q}%`); }
      if (status) { where.push("COALESCE(g.status, 'draft') = ?"); p.push(status); }
      const order = { updated: 'p.updated_at DESC', name: 'p.name COLLATE NOCASE', created: 'p.created_at DESC', price: 'g.price DESC' }[sort] ?? 'p.updated_at DESC';
      return db.all(`SELECT p.* FROM projects p LEFT JOIN gifts g ON g.id = p.gift_id ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY ${order} LIMIT ?`, ...p, Math.min(500, limit)).map((r) => view(r));
    },

    get(user, id) { return view(access(user, id), { withDoc: true }); },

    /** New project + its draft gift. */
    create(user, input = {}) {
      const doc = norm(input.doc ?? newDoc({ width: input.width ?? 1024, height: input.height ?? 1024 }));
      const json = checkDoc(doc);
      const name = str(input.name || 'Untitled gift', 'Project name', { min: 1, max: 80 });
      return db.tx(() => {
        let giftId = input.giftId ?? null;
        if (giftId) {
          const g = ctx.catalog.row(giftId);
          if (!g) throw notFound('Gift');
          if (db.get('SELECT 1 FROM projects WHERE gift_id = ?', g.id)) throw conflict('That gift already has a project.');
          giftId = g.id;
        } else {
          const gi = input.gift ?? {};
          giftId = ctx.catalog.create(user.id, {
            name: gi.name ?? name, description: gi.description ?? '', price: gi.price ?? 100, rarity: gi.rarity ?? 'common',
            categoryId: gi.categoryId ?? 'creations', status: 'draft', art: {}, animation: {},
          }).id;
        }
        const id = newId('prj');
        const t = now();
        db.run('INSERT INTO projects (id, owner_id, gift_id, name, doc_json, revision, created_at, updated_at) VALUES (?,?,?,?,?,1,?,?)', id, user.id, giftId, name, json, t, t);
        addVersion(row(id), json, input.versionKind ?? 'created', user.id, input.versionLabel ?? 'Created');
        ctx.activity.log(user.id, 'project.create', 'project', id, { name, source: doc.meta.source });
        return view(row(id), { withDoc: true });
      });
    },

    /** Save. baseRevision must match (optimistic concurrency); a stale save gets 409 and nothing is lost. */
    save(user, id, { doc, baseRevision, name, thumbnailAssetId, version } = {}, { allowKindChange = false } = {}) {
      return db.tx(() => {
        const p = access(user, id);
        if (Number(baseRevision) !== p.revision) throw Object.assign(conflict('This project was changed elsewhere. Reload it to get the latest version.', 'revision_conflict'), { details: { revision: p.revision, updatedAt: p.updated_at } });
        // a 3D project is never silently overwritten by a 2D document (or the reverse) — e.g. an older client
        const was3d = JSON.parse(p.doc_json)?.kind === '3d', is3d = doc?.kind === '3d';
        if (was3d !== is3d && !allowKindChange) throw badRequest(was3d ? 'This is a 3D project: open it in the 3D studio to edit it.' : 'This is a 2D artwork project: open it in the 2D artwork editor to edit it.', { reason: 'project_kind_mismatch' });
        const d = norm(doc);
        const json = checkDoc(d);
        const t = now();
        const nm = name ? str(name, 'Project name', { min: 1, max: 80 }) : p.name;
        if (thumbnailAssetId && !db.get('SELECT 1 FROM assets WHERE id = ?', thumbnailAssetId)) throw badRequest('Unknown thumbnail.');
        db.run('UPDATE projects SET doc_json = ?, name = ?, revision = revision + 1, thumbnail_asset_id = COALESCE(?, thumbnail_asset_id), updated_at = ? WHERE id = ?', json, nm, thumbnailAssetId ?? null, t, p.id);
        const np = row(p.id);
        const last = db.get('SELECT created_at FROM project_versions WHERE project_id = ? ORDER BY created_at DESC LIMIT 1', p.id);
        let versioned = false;
        if (version || !last || Date.now() - Date.parse(last.created_at) > AUTO_VERSION_EVERY_MS) {
          addVersion(np, json, version ? 'manual' : 'auto', user.id, typeof version === 'string' ? version.slice(0, 80) : '');
          versioned = true;
        }
        return { revision: np.revision, updatedAt: np.updated_at, versioned, project: view(np) };
      });
    },

    rename(user, id, name) {
      const p = access(user, id);
      db.run('UPDATE projects SET name = ?, updated_at = ? WHERE id = ?', str(name, 'Project name', { min: 1, max: 80 }), now(), p.id);
      return view(row(p.id));
    },

    duplicate(user, id) {
      const p = access(user, id);
      const g = p.gift_id ? ctx.catalog.row(p.gift_id) : null;
      const doc = JSON.parse(p.doc_json);
      doc.meta.source = 'duplicate';
      return api.create(user, {
        name: `${p.name} copy`, doc, versionLabel: `Duplicated from ${p.name}`,
        gift: g ? { name: `${g.name} copy`.slice(0, 60), description: g.description, price: g.price, rarity: g.rarity, categoryId: g.protected || g.category_id === 'holograms' ? 'creations' : g.category_id } : undefined,
      });
    },

    /** Delete a draft (project + draft gift). Gifts with history or published gifts are archived instead. */
    remove(user, id) {
      return db.tx(() => {
        const p = access(user, id);
        const g = p.gift_id ? ctx.catalog.row(p.gift_id) : null;
        if (g && g.status !== 'draft') throw badRequest('Only drafts can be deleted. Archive a published gift instead.');
        if (g?.protected) throw badRequest('Founders Collection gifts cannot be deleted.');
        const used = g ? db.get('SELECT COUNT(*) n FROM gift_transactions WHERE gift_id = ?1 OR revealed_gift_id = ?1', g.id).n : 0;
        if (used) {
          ctx.catalog.update(user.id, g.id, { status: 'archived' });
          return { deleted: false, archived: true, message: 'This draft has test-lab history, so it was archived instead of deleted.' };
        }
        db.run('DELETE FROM projects WHERE id = ?', p.id);
        if (g) db.run('DELETE FROM gifts WHERE id = ?', g.id);
        ctx.activity.log(user.id, 'project.delete', 'project', p.id, { name: p.name });
        return { deleted: true };
      });
    },

    versions(user, id) {
      const p = access(user, id);
      return db.all('SELECT id, revision, kind, label, created_at, length(doc_json) bytes FROM project_versions WHERE project_id = ? ORDER BY created_at DESC, rowid DESC', p.id)
        .map((v) => ({ id: v.id, revision: v.revision, kind: v.kind, label: v.label, createdAt: v.created_at, bytes: v.bytes }));
    },
    version(user, id, versionId) {
      const p = access(user, id);
      const v = db.get('SELECT * FROM project_versions WHERE id = ? AND project_id = ?', versionId, p.id);
      if (!v) throw notFound('Version');
      return { id: v.id, revision: v.revision, kind: v.kind, label: v.label, createdAt: v.created_at, doc: JSON.parse(v.doc_json) };
    },
    restore(user, id, versionId) {
      const v = api.version(user, id, versionId);
      const p = row(id);
      const r = api.save(user, id, { doc: v.doc, baseRevision: p.revision }, { allowKindChange: true });
      db.tx(() => addVersion(row(id), JSON.stringify(norm(v.doc)), 'restore', user.id, `Restored revision ${v.revision}`));
      return { ...r, project: api.get(user, id) };
    },

    /** Publish the saved revision to the catalog: the gift then plays exactly this document when sent. */
    publish(user, id, { baseRevision, gift = {}, thumbnailAssetId } = {}) {
      if (!can(user, 'gifts.manage')) throw forbidden('Publishing gifts needs the designer or admin role.');
      return db.tx(() => {
        const p = access(user, id);
        if (Number(baseRevision) !== p.revision) throw conflict('Save the project before publishing.', 'revision_conflict');
        let g = p.gift_id ? ctx.catalog.row(p.gift_id) : null;
        if (!g) {
          g = ctx.catalog.row(ctx.catalog.create(user.id, { name: p.name, price: 100, rarity: 'common', categoryId: 'creations', status: 'draft' }).id);
          db.run('UPDATE projects SET gift_id = ? WHERE id = ?', g.id, p.id);
        }
        const f = giftFields(gift, g);
        const thumbUrl = thumbnailAssetId ? (ctx.assets.row(thumbnailAssetId) ? `/assets/${thumbnailAssetId}/file` : null) : g.thumbnail_url;
        ctx.catalog.update(user.id, g.id, { ...f, status: 'published', ...(thumbUrl ? { thumbnailUrl: thumbUrl } : {}) });
        db.run('UPDATE gifts SET creator_doc_json = ?, published_revision = ?, published_at = ? WHERE id = ?', p.doc_json, p.revision, now(), g.id);
        if (thumbnailAssetId) db.run('UPDATE projects SET thumbnail_asset_id = ? WHERE id = ?', thumbnailAssetId, p.id);
        addVersion(p, p.doc_json, 'publish', user.id, `Published${f.name ? ` as ${f.name}` : ''}`);
        ctx.activity.log(user.id, 'gift.publish', 'gift', g.id, { project: p.id, revision: p.revision });
        return view(row(p.id), { withDoc: true });
      });
    },

    /** Update gift information (name, price, rarity, …) without publishing. */
    updateGift(user, id, gift = {}) {
      if (!can(user, 'gifts.manage')) throw forbidden('Editing gift details needs the designer or admin role.');
      const p = access(user, id);
      if (!p.gift_id) throw badRequest('This project has no gift.');
      const g = ctx.catalog.row(p.gift_id);
      const f = giftFields(gift, g);
      if (gift.status) f.status = oneOf(gift.status, 'Status', ['draft', 'published', 'archived']);
      if (f.status === 'published' && !g.creator_doc_json) throw badRequest('Publish the project first.');
      ctx.catalog.update(user.id, g.id, f);
      return view(row(p.id));
    },

    /** The preloaded templates (Founder's Hologram Series) with their live gifts and pristine documents. */
    templates() {
      return HOLOGRAMS_3D.map((h) => {
        const g = db.get('SELECT * FROM gifts WHERE sku = ?', h.sku);
        return {
          sku: h.sku, name: h.name, description: h.description, price: h.price, rarity: h.rarity, creature: h.creature, identity: h.identity,
          gift: g ? ctx.catalog.view(g, { admin: true }) : null,
          projectId: g ? db.get('SELECT id FROM projects WHERE gift_id = ?', g.id)?.id ?? null : null,
          doc: g?.creator_doc_json ? JSON.parse(g.creator_doc_json) : h.build(),
          template: h.build(),
          legacy2d: hologramBySku(h.sku) ? { name: hologramBySku(h.sku).name, doc: templateDoc2d(h.sku) } : null,
        };
      });
    },

    /** A brand-new draft gift from a pristine template; the template and the live gift are untouched. */
    fromTemplate(user, sku, { name, legacy2d = false } = {}) {
      const u = universeBySku(sku);
      const h = u ? { name: u.name, description: u.description, price: u.price, rarity: u.rarity, build: () => (legacy2d ? universe2dDoc(sku) : universeDoc(sku)) } : legacy2d ? hologramBySku(sku) : hologram3dBySku(sku);
      if (!h) throw notFound('Template');
      const nm = str(name || `${h.name} (${legacy2d ? '2D ' : ''}custom)`.slice(0, 60), 'Gift name', { min: 2, max: 60 });
      const out = api.create(user, { name: nm, doc: h.build(), gift: { name: nm, description: h.description, price: h.price, rarity: h.rarity, categoryId: 'creations' }, versionLabel: `From template: ${h.name}${legacy2d && u ? ' (2D holographic)' : ''}` });
      return api.get(user, out.id);
    },

    /** Put the original template back as a new revision. The current design is kept in the version history. */
    restoreTemplate(user, id) {
      return db.tx(() => {
        const p = access(user, id);
        const cur = JSON.parse(p.doc_json);
        const sku = cur.meta?.templateSku;
        if (!sku || !isTemplate(sku)) throw badRequest('This project was not made from a preloaded template.');
        addVersion(p, p.doc_json, 'manual', user.id, 'Before restoring the original template');
        const json = checkDoc(norm(templateDoc(sku, { legacy2d: universeBySku(sku) ? cur.meta?.source === 'universe-2d' : cur.kind !== '3d' })));
        db.run('UPDATE projects SET doc_json = ?, revision = revision + 1, updated_at = ? WHERE id = ?', json, now(), p.id);
        const np = row(p.id);
        addVersion(np, json, 'restore', user.id, 'Original template');
        return { revision: np.revision, project: view(np, { withDoc: true }) };
      });
    },

    /** The project for a catalog gift, created on first open (founders and published gifts start from their snapshot). */
    forGift(user, giftId, { doc: clientDoc } = {}) {
      const g = ctx.catalog.row(giftId);
      if (!g) throw notFound('Gift');
      if (!can(user, 'gifts.manage')) {
        // Members can't change catalog gifts, but every published gift still opens in the editor as their own copy.
        if (!g.creator_doc_json || g.status !== 'published') throw forbidden('Editing catalog gifts needs the designer or admin role.');
        const name = `${g.name} (my version)`.slice(0, 60);
        const mine = db.get("SELECT p.id FROM projects p JOIN gifts gg ON gg.id = p.gift_id WHERE p.owner_id = ? AND p.name = ? AND gg.status = 'draft' ORDER BY p.created_at DESC LIMIT 1", user.id, name);
        if (mine) return api.get(user, mine.id);
        const doc = norm(JSON.parse(g.creator_doc_json));
        if (isTemplate(g.sku)) doc.meta.templateSku = g.sku;
        const out = api.create(user, { name, doc, gift: { name, description: g.description, price: g.price, rarity: g.rarity, categoryId: 'creations' }, versionLabel: `Copy of ${g.name}` });
        return api.get(user, out.id);
      }
      const existing = db.get('SELECT id FROM projects WHERE gift_id = ?', g.id);
      if (existing) return api.get(user, existing.id);
      let doc = g.creator_doc_json ? JSON.parse(g.creator_doc_json) : null;
      if (!doc && g.protected) doc = founderBySku(g.sku)?.build() ?? null;
      if (!doc && isTemplate(g.sku)) doc = templateDoc(g.sku);
      if (!doc && clientDoc) { doc = clientDoc; doc.meta = { ...(doc.meta ?? {}), source: 'legacy' }; }
      if (!doc) throw badRequest('This gift has no editable source yet.', { needsConversion: true });
      const out = api.create(user, { name: g.name, doc, giftId: g.id, versionLabel: g.protected ? 'Founders original' : isTemplate(g.sku) ? 'Original template' : 'Imported from catalog' });
      if (g.creator_doc_json && g.status === 'published') db.run('UPDATE gifts SET published_revision = 1 WHERE id = ?', g.id);
      return api.get(user, out.id);
    },

    /** .snxproj: project.json + manifest.json + assets/<id>.<ext> (originals and derived kept separately). */
    package(user, id) {
      const p = access(user, id);
      const doc = JSON.parse(p.doc_json);
      const g = p.gift_id ? ctx.catalog.row(p.gift_id) : null;
      const files = [];
      const assets = [];
      for (const aid of collectAssetIds(doc)) {
        const a = ctx.assets.row(aid);
        if (!a) continue;
        const file = `assets/${a.kind === 'original' ? 'originals' : 'derived'}/${a.id}.${a.ext}`;
        files.push({ name: file, data: fs.readFileSync(ctx.assets.filePath(a)) });
        assets.push({ id: a.id, kind: a.kind, name: a.name, mime: a.mime, file, sha256: a.sha256, sourceId: a.source_id, width: a.width, height: a.height });
      }
      if (p.thumbnail_asset_id) {
        const t = ctx.assets.row(p.thumbnail_asset_id);
        if (t) files.push({ name: `thumbnail.${t.ext}`, data: fs.readFileSync(ctx.assets.filePath(t)) });
      }
      const manifest = {
        format: 'shadow-nexus-gift-project', version: 1, exportedAt: now(), project: { name: p.name, revision: p.revision },
        gift: g ? { sku: g.sku, name: g.name, description: g.description, price: g.price, rarity: g.rarity, categoryId: g.category_id, status: g.status } : null,
        assets,
      };
      const buf = zipWrite([{ name: 'manifest.json', data: JSON.stringify(manifest, null, 2) }, { name: 'project.json', data: JSON.stringify(doc) }, ...files]);
      return { buffer: buf, filename: `${p.name.replace(/[^A-Za-z0-9 _-]+/g, '').trim() || 'project'}.snxproj` };
    },

    import(user, buffer) {
      let entries;
      try { entries = zipRead(buffer); } catch (e) { throw badRequest(`Not a valid project package: ${e.message}`); }
      let manifest, doc;
      try { manifest = JSON.parse(entries.get('manifest.json')); doc = JSON.parse(entries.get('project.json')); } catch { throw badRequest('Package is missing project.json or manifest.json.'); }
      if (manifest?.format !== 'shadow-nexus-gift-project') throw badRequest('This is not a Shadow Nexus gift project package.');
      const map = {};
      const list = [...(manifest.assets ?? [])].sort((a, b) => (a.kind === 'original' ? -1 : 0) - (b.kind === 'original' ? -1 : 0));
      for (const a of list) {
        const data = entries.get(a.file);
        if (!data || !ASSET_RE.test(a.id)) continue;
        if (a.sha256 && crypto.createHash('sha256').update(data).digest('hex') !== a.sha256) throw badRequest(`Artwork ${a.name} is damaged (checksum mismatch).`);
        const kind = ['original', 'layer'].includes(a.kind) ? a.kind : 'layer';
        map[a.id] = ctx.assets.store(user.id, { buffer: data, name: a.name, kind, sourceId: a.sourceId && map[a.sourceId] ? map[a.sourceId].id : null }).id;
      }
      remapAssets(doc, map);
      doc.meta = { ...(doc.meta ?? {}), source: 'import' };
      const gi = manifest.gift ?? {};
      const categoryId = gi.categoryId && gi.categoryId !== 'founders' && db.get('SELECT 1 FROM gift_categories WHERE id = ?', gi.categoryId) ? gi.categoryId : 'creations';
      return api.create(user, {
        name: manifest.project?.name ?? gi.name ?? 'Imported gift', doc, versionKind: 'import', versionLabel: 'Imported package',
        gift: { name: gi.name ?? manifest.project?.name ?? 'Imported gift', description: gi.description ?? '', price: Number.isInteger(gi.price) ? gi.price : 100, rarity: RARITIES.includes(gi.rarity) ? gi.rarity : 'common', categoryId },
      });
    },
  };
  return api;
}
