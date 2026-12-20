// Integration tests for the creator studio API: artwork assets, projects (save, conflicts, versions,
// publish, project files), Founders protection, the testing lab's 90/10 simulation and editor settings.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { boot, login, key, png } from './helpers.js';
import { recolorDoc, shiftColor } from '../shared/recolor.js';
import { templateDoc } from '../shared/holograms.js';

const form = (files, fields = {}) => {
  const f = new FormData();
  for (const [name, buf, type = 'image/png'] of files) f.append('files', new Blob([buf], { type }), name);
  for (const [k, v] of Object.entries(fields)) f.append(k, v);
  return f;
};
const imageDoc = (assetId, extra = {}) => ({
  width: 512, height: 512,
  layers: [{ id: 'ly_art', type: 'image', name: 'Art', assetId, x: 256, y: 256, width: 400, height: 400 }],
  animation: { mode: 'simple', duration: 2000, fps: 30, loop: true, tracks: [], effects: [], simple: [] },
  ...extra,
});

let S, admin, designer, member;
before(async () => {
  S = await boot();
  admin = await login(S.base, 'nexus_admin');
  designer = await login(S.base, 'aria_designs');
  member = await login(S.base, 'kai_storm');
});
after(() => S.close());

describe('artwork assets', () => {
  test('uploads several images at once; originals are content-addressed, served and never duplicated', async () => {
    const a = png(64, 48), b = png(32, 32, [57, 255, 136, 255]);
    const body = await designer.raw('POST', '/assets', form([['a.png', a], ['b.png', b]]));
    assert.equal(body.status, 201);
    assert.equal(body.assets.length, 2);
    const [x, y] = body.assets;
    assert.match(x.id, /^ast_[0-9a-f]{16}$/);
    assert.equal(x.width, 64); assert.equal(x.height, 48);
    assert.equal(x.kind, 'original');
    const file = await fetch(S.base + x.url);
    assert.equal(file.status, 200);
    assert.deepEqual(Buffer.from(await file.arrayBuffer()), a, 'the original bytes are served unchanged');
    // same bytes again → same asset
    const again = await designer.raw('POST', '/assets', form([['copy.png', a]]));
    assert.equal(again.assets[0].id, x.id);
    const { assets } = await designer.get('/assets');
    assert.ok(assets.some((s) => s.id === y.id));
  });
  test('rejects files that are not images and reports them per file', async () => {
    const r = await designer.raw('POST', '/assets', form([['notes.png', Buffer.from('hello world'), 'image/png']]));
    assert.equal(r.status, 400);
  });
});

describe('projects', () => {
  let asset, project;
  before(async () => {
    asset = (await designer.raw('POST', '/assets', form([['hero.png', png(80, 80, [255, 0, 170, 255])]]))).assets[0];
  });

  test('create, save with revisions, reopen with layers intact', async () => {
    const c = await designer.post('/projects', { name: 'Thunder Fox', doc: imageDoc(asset.id) });
    assert.equal(c.status, 201);
    project = c.project;
    assert.equal(project.status, 'draft');
    assert.equal(project.revision, 1);
    const doc = imageDoc(asset.id, { layers: [...imageDoc(asset.id).layers, { id: 'ly_txt', type: 'text', name: 'Title', x: 256, y: 460, width: 300, height: 60, text: { value: 'FOX' } }] });
    const s = await designer.put(`/projects/${project.id}`, { doc, baseRevision: 1 });
    assert.equal(s.status, 200);
    assert.equal(s.revision, 2);
    const g = await designer.get(`/projects/${project.id}`);
    assert.deepEqual(g.project.doc.layers.map((l) => [l.type, l.name]), [['image', 'Art'], ['text', 'Title']]);
    assert.equal(g.project.doc.layers[1].text.value, 'FOX');
  });

  test('a stale save is refused with 409 and changes nothing', async () => {
    const r = await designer.put(`/projects/${project.id}`, { doc: imageDoc(asset.id), baseRevision: 1 });
    assert.equal(r.status, 409);
    assert.equal(r.error.code, 'revision_conflict');
    const g = await designer.get(`/projects/${project.id}`);
    assert.equal(g.project.revision, 2);
    assert.equal(g.project.doc.layers.length, 2);
  });

  test('other users cannot read or overwrite someone else\'s project', async () => {
    assert.equal((await member.get(`/projects/${project.id}`)).status, 404);
    assert.equal((await member.put(`/projects/${project.id}`, { doc: imageDoc(asset.id), baseRevision: 2 })).status, 404);
  });

  test('named versions are kept and can be restored', async () => {
    const v = await designer.put(`/projects/${project.id}`, { doc: imageDoc(asset.id), baseRevision: 2, version: 'Before glow' });
    assert.equal(v.versioned, true);
    const { versions } = await designer.get(`/projects/${project.id}/versions`);
    const named = versions.find((x) => x.label === 'Before glow');
    assert.ok(named);
    await designer.put(`/projects/${project.id}`, { doc: imageDoc(asset.id, { width: 256, height: 256 }), baseRevision: 3 });
    const r = await designer.post(`/projects/${project.id}/versions/${named.id}/restore`);
    assert.equal(r.status, 200);
    const g = await designer.get(`/projects/${project.id}`);
    assert.equal(g.project.doc.width, 512);
  });

  test('duplicate copies the design as a new draft', async () => {
    const d = await designer.post(`/projects/${project.id}/duplicate`);
    assert.equal(d.status, 201);
    assert.notEqual(d.project.id, project.id);
    assert.equal(d.project.status, 'draft');
    const g = await designer.get(`/projects/${d.project.id}`);
    assert.equal(g.project.doc.layers[0].assetId, asset.id);
  });

  test('publishing needs the designer role; it makes the gift live and keeps the editable document', async () => {
    const mp = (await member.post('/projects', { name: 'Member draft', doc: imageDoc(asset.id) })).project;
    assert.equal((await member.post(`/projects/${mp.id}/publish`, { baseRevision: mp.revision, gift: { name: 'Nope', price: 10 } })).status, 403);
    const cur = (await designer.get(`/projects/${project.id}`)).project;
    const p = await designer.post(`/projects/${project.id}/publish`, { baseRevision: cur.revision, gift: { name: 'Thunder Fox', price: 120, rarity: 'legendary', description: 'Crackling fox.' } });
    assert.equal(p.status, 200, JSON.stringify(p.error));
    assert.equal(p.project.status, 'published');
    const gid = p.project.gift.id;
    const { gift } = await member.get(`/gifts/${gid}`);
    assert.equal(gift.name, 'Thunder Fox');
    assert.equal(gift.price, 120);
    assert.equal(gift.rarity, 'legendary');
    assert.ok(gift.hasCreatorDoc);
    const { versions } = await designer.get(`/projects/${project.id}/versions`);
    assert.ok(versions.some((v) => v.kind === 'publish'));
  });

  test('gift details accept every rarity including Exclusive, and reject unknown ones', async () => {
    for (const rarity of ['common', 'uncommon', 'rare', 'epic', 'legendary', 'exclusive']) {
      const r = await designer.patch(`/projects/${project.id}/gift`, { rarity });
      assert.equal(r.status, 200, rarity);
      assert.equal(r.project.gift.rarity, rarity);
    }
    assert.equal((await designer.patch(`/projects/${project.id}/gift`, { rarity: 'mythic' })).status, 400);
  });

  test('project files: download a package with the original artwork and import it as a new project', async () => {
    const res = await designer.raw('GET', `/projects/${project.id}/package`, undefined, { raw: true });
    assert.equal(res.status, 200);
    const buf = Buffer.from(await res.arrayBuffer());
    assert.equal(buf.readUInt32LE(0), 0x04034b50, 'zip file');
    assert.ok(buf.includes(Buffer.from('project.json')));
    assert.ok(buf.includes(Buffer.from(`assets/originals/${asset.id}`)));
    const f = new FormData();
    f.append('file', new Blob([buf], { type: 'application/zip' }), 'fox.snxproj');
    const body = await member.raw('POST', '/projects/import', f);
    assert.equal(body.status, 201, JSON.stringify(body));
    const g = await member.get(`/projects/${body.project.id}`);
    assert.equal(g.project.doc.layers.length, 1);
    const art = await fetch(S.base + `/assets/${g.project.doc.layers[0].assetId}/file`);
    assert.equal(art.status, 200, 'imported artwork is available to the importer');
  });

  test('deleting drafts; a published gift\'s project cannot be deleted', async () => {
    const d = (await designer.post('/projects', { name: 'Scrap', doc: imageDoc(asset.id) })).project;
    assert.equal((await designer.del(`/projects/${d.id}`)).deleted, true);
    assert.equal((await designer.get(`/projects/${d.id}`)).status, 404);
    const r = await designer.del(`/projects/${project.id}`);
    assert.notEqual(r.deleted, true);
    assert.equal((await designer.get(`/projects/${project.id}`)).status, 200);
  });

  test('original uploads stay on disk after the project that used them is gone', async () => {
    const a = (await designer.raw('POST', '/assets', form([['keep.png', png(20, 20, [1, 2, 3, 255])]]))).assets[0];
    const d = (await designer.post('/projects', { name: 'Temp', doc: imageDoc(a.id) })).project;
    await designer.del(`/projects/${d.id}`);
    assert.equal((await fetch(S.base + a.url)).status, 200);
  });
});

describe('Founders Collection', () => {
  test('each Founders gift opens as an editable project; name, price and category stay protected', async () => {
    const { gifts } = await admin.get('/gifts?category=founders');
    assert.equal(gifts.length, 6);
    const cat = gifts.find((g) => g.name === 'Black Cat');
    assert.equal(cat.price, 10);
    const o = await admin.post(`/gifts/${cat.id}/project`, {});
    assert.equal(o.status, 200, JSON.stringify(o.error));
    const p = o.project;
    assert.ok(p.doc.layers.length > 0, 'founder artwork comes as layers');
    assert.equal((await admin.patch(`/projects/${p.id}/gift`, { name: 'Renamed Cat' })).status, 400);
    assert.equal((await admin.patch(`/projects/${p.id}/gift`, { price: 999 })).status, 400);
    const ok = await admin.patch(`/projects/${p.id}/gift`, { description: 'An upgraded Black Cat.' });
    assert.equal(ok.status, 200);
    // artwork & animation may be upgraded and republished; identity stays
    const cur = (await admin.get(`/projects/${p.id}`)).project;
    const doc = { ...cur.doc, animation: { ...cur.doc.animation, effects: [...cur.doc.animation.effects, { id: 'fx_new', type: 'sparks', params: {} }] } };
    const s = await admin.put(`/projects/${p.id}`, { doc, baseRevision: cur.revision });
    const pub = await admin.post(`/projects/${p.id}/publish`, { baseRevision: s.revision, gift: { name: 'Black Cat', price: 10 } });
    assert.equal(pub.status, 200, JSON.stringify(pub.error));
    const { gift } = await admin.get(`/gifts/${cat.id}`);
    assert.equal(gift.name, 'Black Cat'); assert.equal(gift.price, 10); assert.equal(gift.category.id, 'founders');
  });
});

describe('gift testing laboratory', () => {
  test('designers can use the lab; members cannot', async () => {
    assert.equal((await member.get('/testlab/state')).status, 403);
    assert.equal((await designer.get('/testlab/state')).status, 200);
  });
  test('the split is 90% creator / 10% platform', async () => {
    const b = await designer.get('/testlab/breakdown?price=200');
    assert.deepEqual([b.creator, b.platform, b.creatorPercent, b.platformPercent], [180, 20, 90, 10]);
  });
  test('sending deducts the sender, pays the creator 90% and records it all — simulated coins only', async () => {
    await designer.post('/testlab/reset');
    const before = await designer.get('/testlab/state');
    const { gifts } = await designer.get('/gifts?category=founders');
    const wolf = gifts.find((g) => g.name === 'Wolf');
    const r = await designer.post('/testlab/send', { giftId: wolf.id, message: 'test', idempotencyKey: key() });
    assert.equal(r.status, 200, JSON.stringify(r.error));
    assert.deepEqual([r.breakdown.creator, r.breakdown.platform], [90, 10]);
    const st = r.state;
    assert.equal(st.sender.wallet.balance, before.sender.wallet.balance - 100);
    assert.equal(st.creator.earnings.lifetime - before.creator.earnings.lifetime, 90);
    assert.ok(st.creator.notifications.some((n) => n.type === 'gift'));
    assert.equal(st.transactions[0].pricePaid, 100);
    assert.equal(st.transactions[0].earned, 90);
    assert.equal(st.transactions[0].platform, 10);
    const h = await designer.get('/health');
    assert.equal(h.payments, 'simulated');
  });
  test('a draft version can be test-sent before publishing', async () => {
    const a = (await designer.raw('POST', '/assets', form([['d.png', png(16, 16)]]))).assets[0];
    const d = (await designer.post('/projects', { name: 'Draft Gift', doc: imageDoc(a.id), gift: { price: 30 } })).project;
    const r = await designer.post('/testlab/send', { giftId: d.gift.id, docSource: 'draft', idempotencyKey: key() });
    assert.equal(r.status, 200, JSON.stringify(r.error));
    const doc = await designer.get(`/testlab/gift-doc/${d.gift.id}?source=draft`);
    assert.equal(doc.source, 'draft');
    assert.equal(doc.doc.layers[0].assetId, a.id);
  });
});

describe("Founder's Hologram Series", () => {
  const SERIES = { 'holo-wolf': ['Hologram Wolf', 100, 'legendary'], 'holo-black-cat': ['Hologram Black Cat', 10, 'rare'], 'holo-raven': ['Hologram Raven', 50, 'epic'], 'holo-phoenix': ['Hologram Phoenix', 200, 'legendary'], 'holo-reaper': ['Hologram Reaper', 200, 'epic'], 'holo-dragon': ['Hologram Dragon', 500, 'exclusive'] };
  const layerSig = (doc) => doc.scene.objects.map((o) => `${o.type}:${o.name}:${o.creature?.kind ?? o.primitive?.kind ?? ''}:${o.material.color}`).join('|') + '#' + doc.scene.effects.map((f) => f.type).join(',');
  const CREATURE = { 'holo-wolf': 'wolf', 'holo-black-cat': 'cat', 'holo-raven': 'raven', 'holo-phoenix': 'phoenix', 'holo-reaper': 'reaper', 'holo-dragon': 'dragon' };

  test('six preloaded hologram gifts are published with editable animation documents', async () => {
    const { gifts } = await member.get('/gifts?category=holograms');
    assert.equal(gifts.length, 6);
    for (const [sku, [name, price, rarity]] of Object.entries(SERIES)) {
      const g = gifts.find((x) => x.sku === sku);
      assert.ok(g, `${sku} exists`);
      assert.deepEqual([g.name, g.price, g.rarity, g.status, g.protected, g.template], [name, price, rarity, 'published', false, sku]);
      assert.ok(g.hasCreatorDoc, `${name} plays its 3D hologram`);
      assert.match(g.thumbnailUrl, /^\/img\/holograms3d\/holo-[a-z-]+\.webp$/);
      assert.equal((await fetch(S.base + g.thumbnailUrl)).status, 200);
    }
    const { templates } = await designer.get('/templates');
    assert.deepEqual(templates.map((t) => t.sku), Object.keys(SERIES));
    const materials = new Set(), envs = new Set();
    for (const t of templates) {
      assert.equal(t.doc.kind, '3d');
      const c = t.doc.scene.objects.find((o) => o.type === 'creature');
      assert.equal(c?.creature.kind, CREATURE[t.sku], 'its own creature model, not a recolor');
      assert.ok(t.doc.scene.objects.some((o) => o.primitive?.kind === 'platform'), 'energy platform');
      assert.ok(t.doc.scene.effects.length >= 2, '3D effects');
      assert.ok(t.doc.scene.timeline.presets.length >= 1 && t.doc.scene.timeline.tracks.length >= 2, 'Simple presets and Advanced part tracks');
      assert.ok(t.doc.scene.timeline.tracks.some((tr) => tr.target.includes(':')), 'creature part animation');
      assert.equal(t.doc.meta.templateSku, t.sku);
      assert.ok(t.legacy2d?.doc.layers.length >= 6, 'the earlier 2D design is kept as a legacy template');
      materials.add(c.material.preset); envs.add(t.doc.scene.environment.preset);
    }
    assert.equal(materials.size, 6, 'six distinct materials');
    assert.ok(envs.size >= 5, 'distinct lighting environments');
  });

  test('each opens in the editor as layers; rarity and price can be changed and republished', async () => {
    const { gifts } = await admin.get('/gifts?category=holograms');
    for (const g of gifts) {
      const o = await admin.post(`/gifts/${g.id}/project`, {});
      assert.equal(o.status, 200, JSON.stringify(o.error));
      assert.equal(o.project.doc.kind, '3d', `${g.name} opens as a 3D project`);
      assert.ok(o.project.doc.scene.objects.length >= 2);
      assert.equal(o.project.doc.meta.templateSku, g.sku);
    }
    const raven = gifts.find((g) => g.sku === 'holo-raven');
    const p = (await admin.post(`/gifts/${raven.id}/project`, {})).project;
    const u = await admin.patch(`/projects/${p.id}/gift`, { price: 75, rarity: 'legendary', name: 'Storm Raven' });
    assert.equal(u.status, 200, JSON.stringify(u.error));
    const cur = (await admin.get(`/projects/${p.id}`)).project;
    const pub = await admin.post(`/projects/${p.id}/publish`, { baseRevision: cur.revision, gift: { price: 75, rarity: 'legendary', name: 'Storm Raven' } });
    assert.equal(pub.status, 200, JSON.stringify(pub.error));
    const { gift } = await admin.get(`/gifts/${raven.id}`);
    assert.deepEqual([gift.name, gift.price, gift.rarity], ['Storm Raven', 75, 'legendary']);
  });

  test('editing changes the gift, never the template; restore brings the original back', async () => {
    const wolf = (await admin.get('/gifts?category=holograms')).gifts.find((g) => g.sku === 'holo-wolf');
    const p = (await admin.post(`/gifts/${wolf.id}/project`, {})).project;
    const pristine = (await admin.get('/templates')).templates.find((t) => t.sku === 'holo-wolf').template;
    const doc = structuredClone(p.doc);
    doc.scene.effects = doc.scene.effects.slice(1);
    doc.scene.objects.find((o) => o.type === 'creature').material.color = '#ff3df2';
    const s = await admin.put(`/projects/${p.id}`, { doc, baseRevision: p.revision });
    assert.equal(s.status, 200, JSON.stringify(s.error));
    const t2 = (await admin.get('/templates')).templates.find((t) => t.sku === 'holo-wolf');
    assert.equal(layerSig(t2.template), layerSig(pristine), 'template untouched');
    assert.notEqual(layerSig((await admin.get(`/projects/${p.id}`)).project.doc), layerSig(pristine), 'the gift project has the edit');
    const r = await admin.post(`/projects/${p.id}/restore-template`);
    assert.equal(r.status, 200, JSON.stringify(r.error));
    assert.equal(layerSig(r.project.doc), layerSig(pristine));
    const { versions } = await admin.get(`/projects/${p.id}/versions`);
    assert.ok(versions.some((v) => v.label === 'Before restoring the original template'), 'the edited design is kept as a version');
    // a project without a template can't be "restored"
    const a = (await designer.raw('POST', '/assets', form([['x.png', png(8, 8)]]))).assets[0];
    const plain = (await designer.post('/projects', { name: 'Plain', doc: imageDoc(a.id) })).project;
    assert.equal((await designer.post(`/projects/${plain.id}/restore-template`)).status, 400);
  });

  test('new-from-template and duplicate make separate drafts; the series stays six gifts', async () => {
    const n = await designer.post('/templates/holo-dragon/new', {});
    assert.equal(n.status, 201, JSON.stringify(n.error));
    assert.equal(n.project.name, 'Hologram Dragon (custom)');
    assert.equal(n.project.status, 'draft');
    assert.equal(n.project.gift.category.id, 'creations');
    assert.equal(n.project.doc.meta.templateSku, 'holo-dragon');
    assert.equal((await designer.post('/templates/holo-unicorn/new', {})).status, 404);
    const old = await designer.post('/templates/holo-dragon/new', { legacy2d: true });
    assert.equal(old.status, 201, JSON.stringify(old.error));
    assert.ok(old.project.doc.kind !== '3d' && old.project.doc.layers.length >= 6, 'the 2D design can still be started');
    const cat = (await admin.get('/gifts?category=holograms')).gifts.find((g) => g.sku === 'holo-black-cat');
    const p = (await admin.post(`/gifts/${cat.id}/project`, {})).project;
    const d = await admin.post(`/projects/${p.id}/duplicate`);
    assert.equal(d.status, 201, JSON.stringify(d.error));
    assert.equal(d.project.gift.category.id, 'creations');
    assert.equal(d.project.doc.meta.templateSku, 'holo-black-cat');
    assert.equal((await admin.get('/gifts?category=holograms')).gifts.length, 6);
  });

  test('a member opening a hologram gets a personal copy; the catalog gift is unchanged', async () => {
    const phoenix = (await member.get('/gifts?category=holograms')).gifts.find((g) => g.sku === 'holo-phoenix');
    const o = await member.post(`/gifts/${phoenix.id}/project`, {});
    assert.equal(o.status, 200, JSON.stringify(o.error));
    assert.equal(o.project.name, 'Hologram Phoenix (my version)');
    assert.equal(o.project.status, 'draft');
    assert.notEqual(o.project.gift.id, phoenix.id);
    assert.equal(o.project.doc.meta.templateSku, 'holo-phoenix');
    const again = await member.post(`/gifts/${phoenix.id}/project`, {});
    assert.equal(again.project.id, o.project.id, 'the same copy is reopened');
    const doc = structuredClone(o.project.doc);
    doc.scene.effects = [];
    assert.equal((await member.put(`/projects/${o.project.id}`, { doc, baseRevision: o.project.revision })).status, 200);
    assert.equal((await member.post(`/projects/${o.project.id}/restore-template`)).status, 200, 'members can restore their own copy');
    const t = (await member.get('/templates')).templates.find((x) => x.sku === 'holo-phoenix');
    assert.equal(t.gift.price, 200);
    assert.equal(layerSig(t.doc), layerSig(t.template));
  });

  test('recolor & glow shifts every color, keeps alpha and neutrals, scales glow, and leaves the template alone', () => {
    assert.equal(shiftColor('#ff0000', { hue: 120 }), '#00ff00');
    assert.equal(shiftColor('#2ee6ff6e', { hue: 0 }), '#2ee6ff6e');
    assert.equal(shiftColor('#ffffff66', { hue: 90 }), '#ffffff66', 'white stays white');
    assert.equal(shiftColor('not-a-color', { hue: 90 }), 'not-a-color');
    const src = templateDoc('holo-wolf');
    const before = JSON.stringify(src);
    const out = recolorDoc(src, { hue: 120, glow: 2 });
    assert.equal(JSON.stringify(src), before, 'pure: the input is not changed');
    const fig = (d) => d.layers.find((l) => l.name === 'Hologram Wolf');
    assert.notEqual(fig(out).shape.fill.color, fig(src).shape.fill.color);
    assert.equal(fig(out).shape.fill.color.length, 9, 'alpha kept');
    assert.notEqual(fig(out).style.glow.color, fig(src).style.glow.color);
    assert.equal(fig(out).style.glow.size, Math.min(200, fig(src).style.glow.size * 2));
    const fxColors = (d) => JSON.stringify(d.animation.effects.map((f) => f.params.color));
    assert.notEqual(fxColors(out), fxColors(src), 'effect colors follow');
    assert.deepEqual(out.background, src.background);
    const noIds = (j) => j.replace(/"ly_[a-z0-9]+"/g, '"ly"');
    assert.equal(noIds(JSON.stringify(templateDoc('holo-wolf'))), noIds(before), 'templates are rebuilt fresh and identical');
  });

  test('all six play in the testing lab with the 90/10 simulation', async () => {
    await designer.post('/testlab/reset');
    for (const g of (await designer.get('/gifts?category=holograms')).gifts) {
      const before = await designer.get('/testlab/state');
      const r = await designer.post('/testlab/send', { giftId: g.id, idempotencyKey: key() });
      assert.equal(r.status, 200, `${g.name}: ${JSON.stringify(r.error)}`);
      assert.deepEqual([r.breakdown.creator, r.breakdown.platform], [Math.floor(g.price * 0.9), g.price - Math.floor(g.price * 0.9)]);
      assert.equal(r.state.sender.wallet.balance, before.sender.wallet.balance - g.price);
      const d = await designer.get(`/testlab/gift-doc/${g.id}?source=published`);
      assert.equal(d.status, 200);
      assert.ok(d.doc.kind === '3d' && d.doc.scene.effects.length >= 2, `${g.name} plays its 3D hologram`);
    }
  });
});

describe('editor settings', () => {
  test('performance, autosave and image size limits are saved per user and validated', async () => {
    const r = await designer.put('/users/me/settings', { performance: 'high', autosave: false, maxImageSize: 2048, reducedMotion: true });
    assert.equal(r.status, 200, JSON.stringify(r.error));
    const me = await designer.get('/auth/me');
    assert.equal(me.user.settings.performance, 'high');
    assert.equal(me.user.settings.autosave, false);
    assert.equal(me.user.settings.maxImageSize, 2048);
    assert.equal((await designer.put('/users/me/settings', { performance: 'turbo' })).status, 400);
  });
});
