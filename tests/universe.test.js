// The expanded holographic gift universe: 66 preloaded gifts in ten categories, collections with
// seasons, editable prices, duplicate/variation, templates (3D and 2D holographic) and the one-time
// migration of an existing database. Also the quality bar: every gift has its own model, its own
// scene and a real artwork file.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { boot, login, tempDir } from './helpers.js';
import { GIFT_UNIVERSE, UNIVERSE_CATEGORIES, UNIVERSE_COLLECTIONS, universeDoc, universe2dDoc, universeArtwork, universeCutout } from '../shared/gift-universe.js';
import { CREATURES } from '../shared/hologram-presets.js';
import { FOUNDERS } from '../shared/founders.js';
import { inSeason } from '../server/src/modules/catalog/service.js';
import { RETIRED_GIFT_SKUS } from '../server/src/db/seed-data.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

describe('gift universe data (quality control)', () => {
  test('at least 60 individually identifiable gifts, each with its own model and scene', () => {
    assert.ok(GIFT_UNIVERSE.length >= 60, `got ${GIFT_UNIVERSE.length}`);
    assert.equal(new Set(GIFT_UNIVERSE.map((g) => g.sku)).size, GIFT_UNIVERSE.length, 'unique skus');
    assert.equal(new Set(GIFT_UNIVERSE.map((g) => g.name)).size, GIFT_UNIVERSE.length, 'unique names');
    assert.equal(new Set(GIFT_UNIVERSE.map((g) => g.look.kind)).size, GIFT_UNIVERSE.length, 'no two gifts share a model');
    const scenes = new Set();
    for (const g of GIFT_UNIVERSE) {
      const d = universeDoc(g.sku);
      assert.equal(d.kind, '3d', g.sku);
      const main = d.scene.objects.find((o) => o.id === 'ob_gift');
      assert.ok(main && CREATURES[main.creature.kind], `${g.sku}: valid model`);
      assert.ok(d.scene.effects.length >= 1, `${g.sku}: has effects`);
      assert.ok(g.description.length > 20, `${g.sku}: has a description`);
      scenes.add(JSON.stringify({ o: d.scene.objects.map((o) => [o.creature?.kind, o.material.color]), e: d.scene.environment }));
      const d2 = universe2dDoc(g.sku);
      assert.equal(d2.scene.objects.find((o) => o.type === 'image').image.src, universeCutout(g.sku), `${g.sku}: 2D holographic version projects its own cut-out artwork`);
    }
    assert.equal(scenes.size, GIFT_UNIVERSE.length, 'every preview scene is distinct');
  });

  test('every gift has a real, distinct artwork file', () => {
    const sizes = new Map();
    for (const g of GIFT_UNIVERSE) {
      const f = path.join(root, 'client', universeArtwork(g.sku));
      assert.ok(fs.existsSync(f), `missing artwork ${f}`);
      const buf = fs.readFileSync(f);
      assert.ok(buf.length > 4000 && buf.slice(8, 12).toString() === 'WEBP', `${g.sku}: artwork is a real WebP image`);
      const h = buf.toString('base64', 0, 2048);
      assert.ok(!sizes.has(h), `${g.sku} artwork duplicates ${sizes.get(h)}`);
      sizes.set(h, g.sku);
      const cut = path.join(root, 'client', universeCutout(g.sku));
      assert.ok(fs.existsSync(cut) && fs.statSync(cut).size > 2000, `${g.sku}: has a transparent cut-out for its 2D holographic version`);
    }
  });

  test('all ten categories and the collections are covered', () => {
    assert.equal(UNIVERSE_CATEGORIES.length, 10);
    for (const c of UNIVERSE_CATEGORIES) assert.ok(GIFT_UNIVERSE.filter((g) => g.category === c.id).length >= 6, `${c.name} has ≥6 gifts`);
    for (const c of UNIVERSE_COLLECTIONS) assert.ok(GIFT_UNIVERSE.filter((g) => g.collections.includes(c.id)).length >= 4, `${c.name} has ≥4 gifts`);
    for (const id of ['halloween', 'christmas', 'valentines', 'birthday', 'winter', 'summer', 'vip-legendary', 'mythical-creatures', 'green-heart-appreciation']) assert.ok(UNIVERSE_COLLECTIONS.find((c) => c.id === id), id);
  });

  test('season windows, including ones that wrap the new year', () => {
    assert.equal(inSeason('10-01', '11-02', '10-31'), true);
    assert.equal(inSeason('10-01', '11-02', '12-20'), false);
    assert.equal(inSeason('12-01', '02-28', '01-15'), true);
    assert.equal(inSeason('12-01', '02-28', '06-15'), false);
    assert.equal(inSeason(null, null, '06-15'), true);
  });
});

describe('gift universe in the studio', () => {
  let s, admin, designer, member;
  before(async () => {
    s = await boot({ dir: tempDir('snx-universe') });
    admin = await login(s.base, 'nexus_admin');
    designer = await login(s.base, 'aria_designs');
    member = await login(s.base, 'kai_storm');
  });
  after(() => s.close());

  test('a fresh studio has the whole universe, published with 3D documents and artwork; Founders untouched', async () => {
    const { gifts } = await admin.get('/lab/gifts');
    const nx = gifts.filter((g) => g.sku.startsWith('nx-'));
    assert.equal(nx.length, GIFT_UNIVERSE.length);
    for (const g of nx) {
      assert.equal(g.status, 'published');
      assert.ok(g.hasCreatorDoc, g.sku);
      assert.equal(g.artworkUrl, universeArtwork(g.sku));
      assert.equal(g.template, g.sku);
    }
    const founders = gifts.filter((g) => g.category.id === 'founders');
    assert.equal(founders.length, 6);
    for (const f of FOUNDERS) assert.equal(founders.find((g) => g.sku === f.sku).price, f.price, `${f.name} keeps its original price`);
    const shop = (await member.get('/gifts')).gifts.map((g) => g.sku);
    for (const sku of RETIRED_GIFT_SKUS) {
      assert.ok(!shop.includes(sku), `${sku} is out of the shop`);
      assert.equal((await admin.get(`/lab/gifts/${sku}`)).gift.status, 'archived', `${sku} is archived, not deleted`);
    }
    const { collections } = await member.get('/gifts/collections');
    assert.equal(collections.length, UNIVERSE_COLLECTIONS.length);
    const halloween = (await member.get('/gifts?collection=halloween')).gifts;
    assert.ok(halloween.some((g) => g.sku === 'nx-jack-o-lantern') && halloween.every((g) => g.collections.some((c) => c.id === 'halloween')));
  });

  test('every live gift opens in the editor, for designers and members, and has rendered artwork', async () => {
    const { gifts } = await admin.get('/lab/gifts');
    const live = gifts.filter((g) => g.status === 'published');
    assert.ok(live.length > 100);
    for (const g of live) {
      assert.ok(g.hasCreatorDoc, `${g.sku} has an editable design`);
      const d = await designer.post(`/gifts/${g.id}/project`, {});
      assert.ok(d.status < 300, `${g.sku} opens for a designer: ${d.error?.message}`);
      const m = await member.post(`/gifts/${g.id}/project`, {});
      assert.ok(m.status < 300, `${g.sku} opens for a member: ${m.error?.message}`);
      if (!g.protected) assert.equal(d.project.doc.kind, '3d', `${g.sku} is 3D`);
      assert.equal((await fetch(s.base + g.artworkUrl)).status, 200, `${g.sku} artwork`);
    }
  });

  test('the original gifts each have their own 3D model, artwork and a working "restore original"', async () => {
    const { CLASSIC_3D } = await import('../shared/classic3d.js');
    for (const sku of Object.keys(CLASSIC_3D)) assert.ok(fs.statSync(path.join(root, 'client/img/gifts3d/classic', `${sku}.webp`)).size > 4000, `${sku} artwork`);
    const fox = (await designer.get('/lab/gifts/ember-fox')).gift;
    const { project } = await designer.post(`/gifts/${fox.id}/project`, {});
    assert.equal(project.doc.scene.objects.find((o) => o.id === 'ob_gift').creature.kind, 'fox');
    const r = await designer.post(`/projects/${project.id}/restore-template`, {});
    assert.equal(r.project.doc.scene.objects.find((o) => o.id === 'ob_gift').creature.kind, 'fox');
  });

  test('prices, names and rarity are edited in the catalog (not in the scene)', async () => {
    const { gift } = await designer.get('/lab/gifts/nx-blue-diamond');
    const r = await designer.patch(`/lab/gifts/${gift.id}`, { price: 333, name: 'Blue Diamond Deluxe', rarity: 'exclusive' });
    assert.equal(r.gift.price, 333);
    assert.equal(r.gift.name, 'Blue Diamond Deluxe');
    assert.equal((await member.get(`/gifts/${gift.id}`)).gift.price, 333);
    assert.equal((await member.patch(`/lab/gifts/${gift.id}`, { price: 1 })).status, 403, 'members cannot reprice');
  });

  test('collections: create with a season, move gifts in and out, seasonal gifts follow the season', async () => {
    const bad = await designer.post('/lab/collections', { name: 'Bad', season: { start: '13-01', end: '01-01' } });
    assert.equal(bad.status, 400);
    const today = new Date();
    const mmdd = (d) => d.toISOString().slice(5, 10);
    const past = [new Date(today.getTime() - 40 * 864e5), new Date(today.getTime() - 30 * 864e5)];
    const { collection } = await designer.post('/lab/collections', { name: 'Spring Bloom', accent: '#ff9cf2', season: { start: mmdd(past[0]), end: mmdd(past[1]) } });
    assert.equal(collection.id, 'spring-bloom');
    assert.equal(collection.inSeason, false);
    const { gift } = await designer.get('/lab/gifts/nx-lotus');
    await designer.post('/lab/collections/spring-bloom/gifts', { add: [gift.id] });
    let g = (await designer.get(`/lab/gifts/${gift.id}`)).gift;
    assert.ok(g.collections.some((c) => c.id === 'spring-bloom'));
    // seasonal availability: out of season → not purchasable, with the return date
    g = (await designer.patch(`/lab/gifts/${gift.id}`, { availability: 'seasonal' })).gift;
    assert.equal(g.purchasable, false);
    assert.match(g.unavailableReason, /Out of season/);
    await designer.put('/lab/collections/spring-bloom', { name: 'Spring Bloom', season: { start: mmdd(past[0]), end: mmdd(new Date(today.getTime() + 5 * 864e5)) } });
    assert.equal((await designer.get(`/lab/gifts/${gift.id}`)).gift.purchasable, true, 'in season again');
    // move between collections
    g = (await designer.put(`/lab/gifts/${gift.id}/collections`, { collections: ['winter'] })).gift;
    assert.deepEqual(g.collections.map((c) => c.id), ['winter']);
    await designer.post('/lab/collections/winter/gifts', { remove: [gift.id] });
    assert.deepEqual((await designer.get(`/lab/gifts/${gift.id}`)).gift.collections, []);
    // archive a collection
    const arch = await designer.put('/lab/collections/spring-bloom', { name: 'Spring Bloom', active: false });
    assert.equal(arch.collection.active, false);
    assert.ok(!(await member.get('/gifts/collections')).collections.some((c) => c.id === 'spring-bloom'));
  });

  test('duplicate makes an editable draft variation with the same 3D document and collections', async () => {
    const { gift } = await designer.get('/lab/gifts/nx-phoenix');
    const { gift: copy } = await designer.post(`/lab/gifts/${gift.id}/duplicate`, { name: 'Ice Phoenix' });
    assert.equal(copy.status, 'draft');
    assert.equal(copy.name, 'Ice Phoenix');
    assert.ok(copy.hasCreatorDoc);
    assert.deepEqual(copy.collections.map((c) => c.id), gift.collections.map((c) => c.id));
    const { project } = await designer.post(`/gifts/${copy.id}/project`, {});
    assert.equal(project.doc.scene.objects.find((o) => o.id === 'ob_gift').creature.kind, 'phoenix');
  });

  test('every universe gift opens in the 3D editor; restore original and the 2D holographic version work', async () => {
    const { gift } = await designer.get('/lab/gifts/nx-disco-ball');
    const { project } = await designer.post(`/gifts/${gift.id}/project`, {});
    assert.equal(project.doc.kind, '3d');
    const doc = project.doc;
    doc.scene.objects.find((o) => o.id === 'ob_gift').material.color = '#ff0000';
    await designer.put(`/projects/${project.id}`, { doc, baseRevision: project.revision });
    const r = await designer.post(`/projects/${project.id}/restore-template`, {});
    assert.equal(r.project.doc.scene.objects.find((o) => o.id === 'ob_gift').material.color, universeDoc('nx-disco-ball').scene.objects[1].material.color);
    const v2 = await designer.post('/templates/nx-disco-ball/new', { legacy2d: true });
    assert.equal(v2.status, 201);
    const img = v2.project.doc.scene.objects.find((o) => o.type === 'image');
    assert.equal(img.image.src, '/img/gifts3d/holo/nx-disco-ball.webp');
    // a member gets their own copy, still tied to its template
    const mine = await member.post(`/gifts/${gift.id}/project`, {});
    assert.equal(mine.project.doc.meta.templateSku, 'nx-disco-ball');
  });
});

test('an existing database gains the universe once: categories renamed, Music added, edits kept', async () => {
  const { DatabaseSync } = await import('node:sqlite');
  const dir = tempDir('snx-universe-up');
  let s = await boot({ dir });
  await s.close();
  const db = new DatabaseSync(path.join(dir, 'studio.db'));
  db.exec(`DELETE FROM gift_collections; DELETE FROM collections; DELETE FROM gifts WHERE sku LIKE 'nx-%';
    UPDATE gifts SET category_id = 'royal' WHERE category_id = 'music'; DELETE FROM gift_categories WHERE id = 'music';
    UPDATE gift_categories SET name = 'Royal Collection' WHERE id = 'royal'; UPDATE gift_categories SET name = 'My Shadow Picks' WHERE id = 'shadow';
    DELETE FROM meta WHERE key = 'migration:catalog:universe-v1';
    UPDATE gifts SET status = 'published' WHERE sku IN ('phoenix-reborn', 'mystery-orb'); DELETE FROM meta WHERE key = 'migration:catalog:retire-flat-v1';
    UPDATE gifts SET creator_doc_json = NULL, thumbnail_url = NULL WHERE sku IN ('storm-orb', 'ember-fox'); UPDATE gifts SET artwork_url = '/uploads/mine.png' WHERE sku = 'ember-fox';
    DELETE FROM meta WHERE key = 'migration:catalog:classic-3d-v1';`);
  const kept = db.prepare("SELECT price FROM gifts WHERE sku = 'black-cat'").get().price;
  db.close();
  s = await boot({ dir });
  const a = await login(s.base, 'nexus_admin');
  const cats = (await a.get('/gifts/categories')).categories;
  assert.equal(cats.find((c) => c.id === 'royal').name, 'Royalty and Luxury');
  assert.equal(cats.find((c) => c.id === 'music').name, 'Music and Entertainment');
  assert.equal(cats.find((c) => c.id === 'shadow').name, 'My Shadow Picks', 'an admin-renamed category keeps its name');
  const nx = (await a.get('/lab/gifts')).gifts.filter((g) => g.sku.startsWith('nx-'));
  assert.equal(nx.length, GIFT_UNIVERSE.length);
  assert.equal((await a.get('/gifts/black-cat')).gift.price, kept);
  assert.equal((await a.get('/gifts/collections')).collections.length, UNIVERSE_COLLECTIONS.length);
  assert.equal((await a.get('/lab/gifts/phoenix-reborn')).gift.status, 'archived', 'the retired flat-art gifts are archived on upgrade');
  assert.equal((await a.get('/lab/gifts/mystery-orb')).gift.status, 'archived');
  const orb = (await a.get('/lab/gifts/storm-orb')).gift, fox = (await a.get('/lab/gifts/ember-fox')).gift;
  assert.ok(orb.hasCreatorDoc && orb.artworkUrl === '/img/gifts3d/classic/storm-orb.webp', 'an original gift gains its 3D design on upgrade');
  assert.ok(fox.hasCreatorDoc && fox.artworkUrl.startsWith('/uploads/'), 'artwork you uploaded is kept');
  await s.close();
});
