// Integration tests for the 3D studio's server side: GLB/GLTF model uploads, 3D project documents
// (save, reload, versions, kind protection), 3D presets, the 3D Founder's Hologram Series and the
// upgrade of an existing database's 2D hologram gifts to 3D (with the 2D designs kept as versions).
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { boot, login, tempDir, png } from './helpers.js';
import { normalizeScene, defaultObject, defaultEffect } from '../shared/scene-schema.js';
import { HOLOGRAMS_3D } from '../shared/holograms3d.js';

const form = (files) => {
  const f = new FormData();
  for (const [name, buf, type] of files) f.append('files', new Blob([buf], { type }), name);
  return f;
};
/** A minimal valid glTF 2.0 binary: one triangle. */
function glb() {
  const pos = Buffer.alloc(36);
  [0, 0, 0, 1, 0, 0, 0, 1, 0].forEach((v, i) => pos.writeFloatLE(v, i * 4));
  const json = {
    asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, name: 'tri' }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
    accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [0, 0, 0], max: [1, 1, 0] }],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: 36 }], buffers: [{ byteLength: 36 }],
  };
  let j = Buffer.from(JSON.stringify(json));
  if (j.length % 4) j = Buffer.concat([j, Buffer.alloc(4 - (j.length % 4), 0x20)]);
  const chunk = (type, data) => { const h = Buffer.alloc(8); h.writeUInt32LE(data.length, 0); h.write(type, 4, 'ascii'); return Buffer.concat([h, data]); };
  const body = Buffer.concat([chunk('JSON', j), chunk('BIN\0', pos)]);
  const head = Buffer.alloc(12); head.write('glTF', 0, 'ascii'); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + body.length, 8);
  return Buffer.concat([head, body]);
}
const doc3d = (scene) => ({ kind: '3d', scene: normalizeScene(scene), width: 1024, height: 1024, background: { type: 'transparent' }, layers: [], meta: { source: 'blank' } });

let S, designer, admin;
before(async () => {
  S = await boot();
  designer = await login(S.base, 'aria_designs');
  admin = await login(S.base, 'nexus_admin');
});
after(() => S.close());

describe('3D model assets', () => {
  test('a GLB uploads, is served unchanged and listed under media=model (not with images)', async () => {
    const bytes = glb();
    const r = await designer.raw('POST', '/assets', form([['triangle.glb', bytes, 'model/gltf-binary']]));
    assert.equal(r.status, 201, JSON.stringify(r.error));
    const a = r.assets[0];
    assert.equal(a.ext, 'glb'); assert.equal(a.mime, 'model/gltf-binary');
    const file = await fetch(S.base + a.url);
    assert.deepEqual(Buffer.from(await file.arrayBuffer()), bytes);
    assert.ok((await designer.get('/assets?media=model')).assets.some((x) => x.id === a.id));
    assert.ok(!(await designer.get('/assets')).assets.some((x) => x.id === a.id), 'models are not mixed into the image list');
  });
  test('broken and unsupported models are rejected with a clear reason', async () => {
    const trunc = glb().subarray(0, 40);
    const r1 = await designer.raw('POST', '/assets', form([['cut.glb', trunc, 'model/gltf-binary']]));
    assert.equal(r1.status, 400); assert.match(JSON.stringify(r1.error), /incomplete/);
    const v1 = Buffer.from(JSON.stringify({ asset: { version: '1.0' } }));
    const r2 = await designer.raw('POST', '/assets', form([['old.gltf', v1, 'model/gltf+json']]));
    assert.equal(r2.status, 400); assert.match(JSON.stringify(r2.error), /2\.0/);
    const ext = Buffer.from(JSON.stringify({ asset: { version: '2.0' }, buffers: [{ uri: 'scene.bin', byteLength: 4 }] }));
    const r3 = await designer.raw('POST', '/assets', form([['split.gltf', ext, 'model/gltf+json']]));
    assert.equal(r3.status, 400); assert.match(JSON.stringify(r3.error), /single \.glb|embedded/);
  });
});

describe('3D projects', () => {
  let model, image;
  before(async () => {
    model = (await designer.raw('POST', '/assets', form([['tri2.glb', glb(), 'model/gltf-binary']]))).assets[0];
    image = (await designer.raw('POST', '/assets', form([['art.png', png(64, 64), 'image/png']]))).assets[0];
  });
  test('a 3D scene saves and reloads intact, with its model and image references checked', async () => {
    const scene = {
      objects: [defaultObject('model', { id: 'ob_mdl', name: 'Tri', model: { assetId: model.id } }), defaultObject('image', { id: 'ob_img', image: { assetId: image.id } }), defaultObject('creature', { id: 'ob_crt', creature: { kind: 'raven' } })],
      effects: [defaultEffect('energyWaves')],
      timeline: { duration: 3000, tracks: [{ id: 'tr_1', target: 'ob_crt:head', prop: 'rotation.y', keys: [{ t: 0, v: 0 }, { t: 1500, v: 30, ease: 'easeInOut' }] }] },
    };
    const c = await designer.post('/projects', { name: '3D test', doc: doc3d(scene) });
    assert.equal(c.status, 201, JSON.stringify(c.error));
    const got = (await designer.get(`/projects/${c.project.id}`)).project;
    assert.equal(got.kind, '3d');
    assert.equal(got.doc.kind, '3d');
    assert.deepEqual(got.doc.scene.objects.map((o) => o.id), ['ob_mdl', 'ob_img', 'ob_crt']);
    assert.equal(got.doc.scene.objects[0].model.assetId, model.id);
    assert.equal(got.doc.scene.timeline.tracks[0].keys[1].v, 30);
    // edit + save with optimistic concurrency
    const d = got.doc; d.scene.objects[2].material.preset = 'neonGreen';
    const s1 = await designer.put(`/projects/${got.id}`, { doc: d, baseRevision: got.revision, version: 'Green' });
    assert.equal(s1.status, 200, JSON.stringify(s1.error));
    const stale = await designer.put(`/projects/${got.id}`, { doc: d, baseRevision: got.revision });
    assert.equal(stale.status, 409);
    assert.equal((await designer.get(`/projects/${got.id}`)).project.doc.scene.objects[2].material.preset, 'neonGreen');
    // a missing asset is refused, not silently saved
    const bad = structuredClone(d); bad.scene.objects[0].model.assetId = 'ast_0000000000000000';
    assert.equal((await designer.put(`/projects/${got.id}`, { doc: bad, baseRevision: s1.revision })).status, 400);
  });
  test('a 3D project file (.snxproj) carries its models and images to a new project', async () => {
    const scene = { objects: [defaultObject('model', { id: 'ob_mdl', model: { assetId: model.id } }), defaultObject('image', { id: 'ob_img', image: { assetId: image.id } })] };
    const p = (await designer.post('/projects', { name: 'Package 3D', doc: doc3d(scene) })).project;
    const res = await designer.raw('GET', `/projects/${p.id}/package`, undefined, { raw: true });
    assert.equal(res.status, 200);
    const zip = Buffer.from(await res.arrayBuffer());
    const f = new FormData(); f.append('file', new Blob([zip], { type: 'application/zip' }), 'p.snxproj');
    const imp = await admin.raw('POST', '/projects/import', f);
    assert.equal(imp.status, 201, JSON.stringify(imp.error));
    const got = (await admin.get(`/projects/${imp.project.id}`)).project.doc;
    assert.equal(got.kind, '3d');
    const mid = got.scene.objects.find((o) => o.type === 'model').model.assetId;
    assert.ok(mid, 'model reference kept');
    const file = await fetch(S.base + `/assets/${mid}`).catch(() => null);
    const list = (await admin.get('/assets?media=model')).assets;
    assert.ok(list.some((a) => a.id === mid) || file?.status === 200, 'the model was imported into the asset library');
  });
  test('a 3D project cannot be overwritten by a 2D document (or the reverse)', async () => {
    const p = (await designer.post('/projects', { name: 'Kind guard', doc: doc3d({}) })).project;
    const flat = { width: 512, height: 512, layers: [], animation: { mode: 'simple', duration: 2000, fps: 30, loop: true, tracks: [], effects: [], simple: [] } };
    const r = await designer.put(`/projects/${p.id}`, { doc: flat, baseRevision: p.revision });
    assert.equal(r.status, 400); assert.match(r.error.message, /3D studio/);
    assert.equal((await designer.get(`/projects/${p.id}`)).project.doc.kind, '3d', 'the 3D scene is untouched');
    const p2 = (await designer.post('/projects', { name: 'Flat', doc: flat })).project;
    assert.equal((await designer.put(`/projects/${p2.id}`, { doc: doc3d({}), baseRevision: p2.revision })).status, 400);
  });
  test('the six 3D Founder\'s Hologram templates are distinct creatures and can start new gifts (3D or the 2D concept)', async () => {
    const { templates } = await designer.get('/templates');
    assert.equal(templates.length, 6);
    const kinds = templates.map((t) => t.doc.scene.objects.find((o) => o.type === 'creature').creature.kind);
    assert.deepEqual(new Set(kinds).size, 6, 'six different creature kinds');
    assert.ok(templates.every((t) => t.legacy2d?.doc?.layers?.length), 'each keeps its original 2D concept');
    const n3 = await designer.post('/templates/holo-phoenix/new', {});
    assert.equal(n3.status, 201); assert.equal(n3.project.doc.kind, '3d');
    const n2 = await designer.post('/templates/holo-phoenix/new', { legacy2d: true });
    assert.equal(n2.status, 201); assert.notEqual(n2.project.doc.kind, '3d'); assert.match(n2.project.name, /2D/);
    assert.equal(HOLOGRAMS_3D.length, 6);
  });
});

describe('3D presets', () => {
  test('materials, environments, effects and animations are saved per user, separately from 2D presets', async () => {
    const m = await designer.post('/presets', { name: 'My cyan', type: 'material3d', config: { preset: 'electricBlue', color: '#00ffee', glow: 1.4 } });
    assert.equal(m.status, 201, JSON.stringify(m.error));
    const e = await designer.post('/presets', { name: 'My room', type: 'environment3d', config: { environment: { preset: 'neonNexus' } } });
    assert.equal(e.status, 201, JSON.stringify(e.error));
    const f = await designer.post('/presets', { name: 'My waves', type: 'effect3d', config: { type: 'energyWaves', intensity: 0.7 } });
    assert.equal(f.status, 201, JSON.stringify(f.error));
    const bad = await designer.post('/presets', { name: 'Nope', type: 'effect3d', config: { type: 'notAnEffect' } });
    assert.equal(bad.status, 400);
    const three = (await designer.get('/presets?scope=3d')).presets.map((p) => p.name);
    assert.ok(['My cyan', 'My room', 'My waves'].every((n) => three.includes(n)));
    assert.ok(!(await designer.get('/presets')).presets.some((p) => p.name === 'My cyan'), '2D list excludes 3D presets');
    assert.ok(!(await admin.get('/presets?scope=3d')).presets.some((p) => p.name === 'My cyan'), 'presets are private');
  });
});

test('an existing database\'s 2D hologram gifts are upgraded to 3D once, with the 2D designs kept as versions', async () => {
  const { DatabaseSync } = await import('node:sqlite');
  const { templateDoc } = await import('../shared/holograms.js');
  const dir = tempDir('snx-3d-upgrade');
  let s = await boot({ dir });
  const a0 = await login(s.base, 'nexus_admin');
  const rg = (await a0.get('/gifts?category=holograms')).gifts.find((g) => g.sku === 'holo-raven');
  const opened = await a0.post(`/gifts/${rg.id}/project`, {});
  assert.ok(opened.project?.id, JSON.stringify(opened.error));
  await s.close();
  // turn it back into a database from before the 3D upgrade
  const db = new DatabaseSync(path.join(dir, 'studio.db'));
  const gifts = db.prepare("SELECT id, sku FROM gifts WHERE category_id = 'holograms'").all();
  assert.equal(gifts.length, 6);
  for (const g of gifts) {
    const d2 = JSON.stringify(templateDoc(g.sku));
    db.prepare('UPDATE gifts SET creator_doc_json = ?, thumbnail_url = ? WHERE id = ?').run(d2, `/img/holograms/${g.sku}.webp`, g.id);
    db.prepare('UPDATE projects SET doc_json = ? WHERE gift_id = ?').run(d2, g.id);
  }
  db.prepare("DELETE FROM meta WHERE key = 'migration:catalog:holograms-3d-v1'").run();
  db.close();

  s = await boot({ dir });
  try {
  const a = await login(s.base, 'nexus_admin');
  const holos = (await a.get('/gifts?category=holograms')).gifts;
  assert.ok(holos.every((g) => /\/img\/holograms3d\//.test(g.thumbnailUrl)), '3D thumbnails');
  const raven = { id: opened.project.id };
  assert.ok(raven.id, 'the raven project exists');
  assert.equal((await a.get(`/projects/${raven.id}`)).project.doc.kind, '3d');
  const vs = (await a.get(`/projects/${raven.id}/versions`)).versions;
  const old = vs.find((v) => /2D hologram design/.test(v.label));
  assert.ok(old, 'the 2D design is kept as a version');
  const v = (await a.get(`/projects/${raven.id}/versions/${old.id}`)).version;
  assert.ok(v.doc.layers.length > 0 && v.doc.kind !== '3d');
  const doc = (await a.get(`/testlab/gift-doc/${holos[0].id}?source=published`)).doc;
  assert.equal(doc.kind, '3d', 'the published gift document is 3D');
  const count = vs.length;
  await s.close();
  // runs once only
  s = await boot({ dir });
  const a2 = await login(s.base, 'nexus_admin');
  assert.equal((await a2.get(`/projects/${raven.id}/versions`)).versions.length, count);
  } finally { await s.close(); }
});
