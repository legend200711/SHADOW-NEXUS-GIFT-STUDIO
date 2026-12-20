// Browser end-to-end tests (Playwright, pre-installed Chromium) for the Gift Creator Studio on Android
// tablet viewports: the editor workspace, uploads, tools, save & reopen, animation, effects, exports,
// publishing, the testing lab and the Founders Collection.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { boot, png, tempDir } from './helpers.js';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');

let S, browser, files;
const pageErrors = [];
before(async () => {
  S = await boot();
  browser = await chromium.launch();
  const dir = tempDir('snx-e2e-files');
  files = { a: path.join(dir, 'storm.png'), b: path.join(dir, 'flare.png') };
  fs.writeFileSync(files.a, png(300, 300, [31, 107, 255, 255]));
  fs.writeFileSync(files.b, png(160, 120, [57, 255, 136, 200]));
});
after(async () => { await browser?.close(); await S?.close(); });

// Common Android tablet sizes in CSS pixels (8" / 10–11" / 12–14"), landscape and portrait.
const TABLETS = { land8: [962, 601], land11: [1280, 800], land14: [1480, 924], port8: [601, 962], port11: [800, 1280] };
const tablet = (name) => { const [width, height] = TABLETS[name]; return { viewport: { width, height }, screen: { width, height }, hasTouch: true, isMobile: true, acceptDownloads: true }; };

async function signIn(username, contextOpts = tablet('land11')) {
  const ctx = await browser.newContext(contextOpts);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => pageErrors.push(`${username}: ${e.message}`));
  await page.goto(S.base + '/classic.html');
  await page.click(`[data-demo="${username}"]`);
  await page.waitForSelector('.hero-create');
  return page;
}
const editorReady = (page) => page.waitForFunction(() => window.__studioEditor?.view && !document.querySelector('.ws-host .loader'), null, { timeout: 15000 });
const doc = (page) => page.evaluate(() => { const E = window.__studioEditor; return { layers: E.doc.layers.map((l) => `${l.type}:${l.name}`), history: E.history.length, mode: E.doc.animation.mode, effects: E.doc.animation.effects.length, tracks: E.doc.animation.tracks.length, dirty: E.dirty }; });
async function stageCenter(page) {
  const r = await page.$eval('[data-stage]', (el) => { const b = el.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; });
  return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
}
async function drag(page, x0, y0, x1, y1) {
  await page.mouse.move(x0, y0); await page.mouse.down();
  await page.mouse.move(x1, y1, { steps: 8 }); await page.mouse.up();
  await page.waitForTimeout(150);
}

test('studio pages on tablets: persistent sidebar, no horizontal overflow (8–14", both orientations)', async () => {
  for (const name of Object.keys(TABLETS)) {
    const page = await signIn('aria_designs', tablet(name));
    for (const r of ['home', 'library', 'holograms', 'artwork', 'effects', 'testlab', 'settings']) {
      await page.goto(S.base + '/classic.html#/' + r);
      await page.waitForTimeout(400);
      const m = await page.evaluate(() => {
        const sb = document.querySelector('.sidebar').getBoundingClientRect();
        const nav = [...document.querySelectorAll('.nav-link')].filter((e) => e.getBoundingClientRect().height < 40);
        return { overflow: document.documentElement.scrollWidth - window.innerWidth, sbLeft: sb.left, sbWidth: sb.width, smallNav: nav.length, fontSize: parseFloat(getComputedStyle(document.body).fontSize) };
      });
      assert.ok(m.overflow <= 1, `${name} ${r} overflows horizontally by ${m.overflow}px`);
      assert.equal(m.sbLeft, 0, `${name}: sidebar is persistent`);
      assert.ok(m.sbWidth >= 96, `${name}: sidebar width ${m.sbWidth}`);
      assert.equal(m.smallNav, 0, `${name}: navigation is touch-sized`);
      assert.ok(m.fontSize >= 16);
    }
    await page.context().close();
  }
});

test('editor workspace fills the tablet screen: tools, canvas, panels and timeline (landscape 8–14")', async () => {
  const page = await signIn('aria_designs', tablet('land11'));
  await page.click('.hero-create .btn.primary');
  await page.fill('.modal input[name=name]', 'Layout check');
  await page.click('.modal [data-yes]');
  await editorReady(page);
  const url = page.url();
  for (const name of ['land8', 'land11', 'land14']) {
    const [width, height] = TABLETS[name];
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(400);
    const m = await page.evaluate(() => {
      const box = (s) => document.querySelector(s)?.getBoundingClientRect();
      return {
        sidebarHidden: getComputedStyle(document.querySelector('.sidebar')).display === 'none',
        overflowX: document.documentElement.scrollWidth - innerWidth, overflowY: document.documentElement.scrollHeight - innerHeight,
        tools: document.querySelectorAll('.ws-tools .tool').length, stage: box('[data-stage]'), panel: box('[data-panel]'), timeline: box('[data-timeline]'),
      };
    });
    assert.ok(m.sidebarHidden, `${name}: the editor uses the full screen`);
    assert.ok(m.overflowX <= 1 && m.overflowY <= 1, `${name}: no page scroll (${m.overflowX}, ${m.overflowY})`);
    assert.equal(m.tools, 12);
    assert.ok(m.stage.width > width * 0.4 && m.stage.height > 200, `${name}: canvas area ${m.stage.width}×${m.stage.height}`);
    assert.ok(m.panel.right <= width + 1 && m.timeline.bottom <= height + 1, `${name}: panels on screen`);
  }
  assert.match(url, /#\/editor\/prj_/);
  await page.context().close();
});

test('create a gift from uploads, edit with the tools, undo/redo, save and reopen with layers intact', async () => {
  const page = await signIn('aria_designs');
  await page.click('.hero-create .btn.primary');
  await page.fill('.modal input[name=name]', 'E2E Storm');
  await page.click('.modal [data-yes]');
  await editorReady(page);
  // multiple uploads through the Android file picker
  page.once('filechooser', (fc) => fc.setFiles([files.a, files.b]));
  await page.click('.layers .ph .icon-btn');
  await page.click('.pop-menu button:has-text("Upload")');
  await page.waitForFunction(() => window.__studioEditor.doc.layers.length === 2, null, { timeout: 15000 });
  let d = await doc(page);
  assert.deepEqual(d.layers, ['image:storm', 'image:flare']);
  const c = await stageCenter(page);
  // brush → new paint layer; shape; text
  await page.click('[data-tool=brush]');
  await drag(page, c.x - 80, c.y - 40, c.x + 60, c.y + 20);
  await page.click('[data-tool=shapes]');
  await drag(page, c.x + 30, c.y + 30, c.x + 110, c.y + 90);
  await page.click('[data-tool=text]');
  await page.mouse.click(c.x - 60, c.y + 100);
  await page.fill('.ws-options textarea', 'LEGEND');
  await page.waitForTimeout(300);
  d = await doc(page);
  assert.deepEqual(d.layers.map((l) => l.split(':')[0]).sort(), ['image', 'image', 'raster', 'shape', 'text']);
  const text = await page.evaluate(() => window.__studioEditor.doc.layers.find((l) => l.type === 'text').text.value);
  assert.equal(text, 'LEGEND');
  // undo the text layer creation and redo it
  const n = d.layers.length;
  while ((await doc(page)).layers.length === n) await page.click('[data-action=undo]');
  assert.equal((await doc(page)).layers.length, n - 1);
  while ((await doc(page)).layers.length < n) await page.click('[data-action=redo]');
  // layer operations
  await page.click('[data-tool=move]');
  await page.click('.lrow:has-text("Rectangle") .lr-name');
  await page.click('[data-act=dup]');
  assert.equal((await doc(page)).layers.length, n + 1);
  await page.click('[data-act=del]');
  assert.equal((await doc(page)).layers.length, n);
  // simple animation preset + style glow
  await page.click('.preset:has-text("Blue Lightning") .preset-head');
  d = await doc(page);
  assert.ok(d.effects >= 1, 'preset adds its effects');
  await page.click('[data-action=save]');
  await page.waitForFunction(() => !window.__studioEditor.dirty && !window.__studioEditor.saving, null, { timeout: 15000 });
  const before = await doc(page);
  // the local paint layer was uploaded: no local_ ids remain
  assert.equal(await page.evaluate(() => JSON.stringify(window.__studioEditor.doc).includes('local_')), false);
  await page.reload();
  await editorReady(page);
  const after = await doc(page);
  assert.deepEqual(after.layers, before.layers);
  assert.equal(after.effects, before.effects);
  await page.context().close();
});

test('advanced timeline keyframes, effects library, exports (PNG, GIF, WebP, MP4, project file)', async () => {
  const page = await signIn('aria_designs');
  await page.click('.hero-create .btn.primary');
  await page.click('.modal [data-yes]');
  await editorReady(page);
  page.once('filechooser', (fc) => fc.setFiles([files.a]));
  await page.click('.layers .ph .icon-btn');
  await page.click('.pop-menu button:has-text("Upload")');
  await page.waitForFunction(() => window.__studioEditor.doc.layers.length === 1, null, { timeout: 15000 });
  // advanced mode: animate rotation with two keys
  await page.click('[data-mode=advanced]');
  const id = await page.evaluate(() => window.__studioEditor.doc.layers[0].id);
  await page.evaluate((lid) => window.__studioEditor.select([lid]), id);
  await page.selectOption(`.addprop[data-addprop="${id}"]`, 'rotation');
  await page.evaluate(() => { window.__studioEditor.pause(); window.__studioEditor.setTime(1500); });
  await page.click('.ptabs button:has-text("Properties")');
  await page.fill('[data-path="rotation"]', '90');
  await page.press('[data-path="rotation"]', 'Enter');
  const keys = await page.evaluate((lid) => window.__studioEditor.doc.animation.tracks.find((t) => t.target === lid && t.prop === 'rotation').keys.map((k) => [k.t, k.v]), id);
  assert.ok(keys.length >= 2 && keys.some(([t, v]) => t === 1500 && v === 90), JSON.stringify(keys));
  assert.equal(await page.$$eval('.kd', (k) => k.length) >= 2, true, 'keyframe diamonds drawn');
  // effects library picker
  await page.click('.ptabs button:has-text("Effects")');
  await page.click('button:has-text("Add effect")');
  await page.waitForSelector('.fxcard');
  assert.ok((await page.$$('.fxcard')).length >= 12, 'effects library lists every effect');
  await page.click('.fxcard:has-text("Smoke")');
  assert.ok(await page.evaluate(() => window.__studioEditor.doc.animation.effects.some((e) => e.type === 'smoke')));
  // exports
  await page.click('[data-action=export]');
  const sig = { png: [0x89, 0x50, 0x4e, 0x47], gif: [0x47, 0x49, 0x46, 0x38], webp: [0x52, 0x49, 0x46, 0x46], mp4: null };
  for (const f of ['png', 'gif', 'webp', 'mp4']) {
    await page.click(`[data-fmt=${f}]`);
    await page.click('.modal [data-w="128"]');
    await page.evaluate(() => (window.__lastExport = null));
    await page.click('.modal [data-render]');
    await page.waitForFunction(() => window.__lastExport, null, { timeout: 90000 });
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('.modal [data-dl]')]);
    const buf = fs.readFileSync(await dl.path());
    assert.ok(buf.length > 200, `${f} export has content`);
    if (sig[f]) assert.deepEqual([...buf.subarray(0, 4)], sig[f], `${f} signature`);
    else assert.ok(buf.subarray(4, 8).toString() === 'ftyp' || buf.subarray(0, 4).toString('hex') === '1a45dfa3', 'MP4 (or WebM fallback) container');
    if (f === 'gif') assert.ok(buf.includes(Buffer.from('NETSCAPE2.0')), 'looping animated GIF');
    if (f === 'webp') assert.ok(buf.includes(Buffer.from('ANMF')), 'animated WebP frames');
  }
  await page.click('[data-fmt=project]');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('.modal [data-dl]')]);
  const zip = fs.readFileSync(await dl.path());
  assert.equal(zip.readUInt32LE(0), 0x04034b50);
  assert.ok(zip.includes(Buffer.from('assets/originals/')), 'original artwork is packaged separately');
  await page.context().close();
});

test('publish a gift and test it in the lab: deduction, 90/10 earnings, delivery, notification and animation', async () => {
  const page = await signIn('aria_designs');
  await page.click('.hero-create .btn.primary');
  await page.fill('.modal input[name=name]', 'Lab Fox');
  await page.click('.modal [data-yes]');
  await editorReady(page);
  page.once('filechooser', (fc) => fc.setFiles([files.a]));
  await page.click('.layers .ph .icon-btn');
  await page.click('.pop-menu button:has-text("Upload")');
  await page.waitForFunction(() => window.__studioEditor.doc.layers.length === 1, null, { timeout: 15000 });
  await page.click('.preset:has-text("Neon Glow") .preset-head');
  await page.click('[data-action=publish]');
  await page.fill('.modal [name=price]', '200');
  await page.selectOption('.modal [name=rarity]', 'exclusive');
  await page.click('.modal [data-yes]');
  await page.waitForFunction(() => window.__studioEditor.project.status === 'published', null, { timeout: 20000 });
  const giftId = await page.evaluate(() => window.__studioEditor.project.gift.id);
  await page.goto(S.base + '/classic.html#/testlab');
  await page.waitForSelector('[data-f=giftId]');
  await page.selectOption('[data-f=giftId]', giftId);
  await page.waitForTimeout(300);
  assert.match(await page.textContent('.ls-split'), /180[\s\S]*20/, 'shows the 90/10 split');
  await page.click('[data-action=send]');
  await page.waitForFunction(() => document.querySelectorAll('.lab-checks li.wait').length === 0 && document.querySelectorAll('.lab-checks li').length >= 6, null, { timeout: 20000 });
  const checks = await page.$$eval('.lab-checks li', (ls) => ls.map((l) => [l.className, l.textContent.trim()]));
  for (const [cls, txt] of checks) assert.equal(cls, 'ok', txt);
  assert.ok(await page.evaluate(() => window.__labPlayed?.frames > 10), 'the gift animation played on the recipient pane');
  await page.context().close();
});

test('Founders Collection opens in the editor with its identity protected', async () => {
  const page = await signIn('nexus_admin');
  const names = await page.$$eval('.founders-row .ptile strong', (s) => s.map((x) => x.textContent));
  for (const n of ['Black Cat', 'Wolf', 'Grim Reaper', 'Shadow Lightning', 'Blue Flame', 'STAY LEGENDARY']) assert.ok(names.includes(n), `${n} listed`);
  await page.click('.founders-row .ptile:has-text("Wolf") .ptile-art');
  await editorReady(page);
  const d = await doc(page);
  assert.ok(d.layers.length >= 2, 'the founder artwork opens as editable layers');
  await page.click('.ptabs button:has-text("Gift")');
  assert.equal(await page.$eval('.giftform [data-g=name], .giftform input[name=name]', (i) => i.disabled), true, 'name is protected');
  await page.context().close();
});

test("Founder's Hologram Series: six live previews, opens in the editor (Advanced), recolor, restore, lab send", async () => {
  const page = await signIn('nexus_admin');
  await page.goto(S.base + '/classic.html#/holograms');
  await page.waitForSelector('.holo-card canvas');
  const names = await page.$$eval('.holo-card strong', (s) => s.map((x) => x.textContent));
  assert.deepEqual(names, ['Hologram Wolf', 'Hologram Black Cat', 'Hologram Raven', 'Hologram Phoenix', 'Hologram Reaper', 'Hologram Dragon']);
  await page.waitForTimeout(600);
  // every preview actually draws something
  const drawn = await page.$$eval('.holo-card canvas', (cs) => cs.map((c) => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 16) if (d[i] > 20) n++; return n; }));
  for (const n of drawn) assert.ok(n > 500, 'hologram preview rendered');
  await page.click('.holo-card[data-sku="holo-raven"] .holo-art');
  assert.match(await page.textContent('.holo-side h2'), /Hologram Raven/);
  await page.click('.holo-side [data-mode="advanced"]');
  await editorReady(page);
  let d = await doc(page);
  assert.equal(d.mode, 'advanced');
  assert.ok(d.layers.includes('shape:Hologram Raven') && d.layers.length >= 7, 'opens with its editable layers');
  assert.ok(d.effects >= 3 && d.tracks >= 1, 'effects and keyframes are editable');
  assert.ok(!page.url().includes('mode='), 'the mode request is consumed');
  // recolor & glow
  const before = await page.evaluate(() => window.__studioEditor.doc.layers.find((l) => l.name === 'Hologram Raven').style.glow.color);
  await page.click('[data-editor] [data-action="menu"]');
  await page.click('.pop-menu button:has-text("Recolor")');
  await page.click('.recolor [data-hue="110"]');
  await page.click('.modal [data-apply]');
  const after = await page.evaluate(() => window.__studioEditor.doc.layers.find((l) => l.name === 'Hologram Raven').style.glow.color);
  assert.notEqual(after, before, 'recolored');
  await page.evaluate(() => window.__studioEditor.save({ force: true }));
  // restore the original template
  await page.click('[data-editor] [data-action="menu"]');
  await page.click('.pop-menu button:has-text("Restore original template")');
  await page.click('.modal [data-yes]');
  await page.waitForTimeout(500);
  await editorReady(page);
  const restored = await page.evaluate(() => window.__studioEditor.doc.layers.find((l) => l.name === 'Hologram Raven').style.glow.color);
  assert.equal(restored, before, 'original template restored');
  // test it in the lab straight away
  await page.goto(S.base + '/classic.html#/holograms');
  await page.waitForSelector('.holo-card');
  await page.click('.holo-card[data-sku="holo-dragon"] .holo-art');
  await page.click('.holo-side [data-action="test"]');
  await page.waitForSelector('[data-action=send]');
  assert.match(await page.$eval('[data-f=giftId]', (s) => s.selectedOptions[0].textContent), /Hologram Dragon · 500/);
  await page.click('[data-action=send]');
  await page.waitForFunction(() => document.querySelectorAll('.lab-checks li.wait').length === 0 && document.querySelectorAll('.lab-checks li').length >= 6, null, { timeout: 20000 });
  const checks = await page.$$eval('.lab-checks li', (ls) => ls.map((l) => [l.className, l.textContent.trim()]));
  for (const [cls, txt] of checks) assert.equal(cls, 'ok', txt);
  await page.context().close();
});

test('members cannot open the testing lab or administration', async () => {
  const page = await signIn('kai_storm');
  for (const r of ['testlab', 'admin']) {
    await page.goto(S.base + '/classic.html#/' + r);
    await page.waitForTimeout(400);
    assert.match(await page.textContent('#main'), /permission|not allowed|access/i, r);
  }
  await page.context().close();
});

test('phone-sized screens get the tablet-only notice', async () => {
  const ctx = await browser.newContext({ ...devices['Pixel 7'] });
  const page = await ctx.newPage();
  await page.goto(S.base + '/classic.html');
  await page.waitForSelector('.tablet-only');
  assert.match(await page.textContent('.tablet-only'), /Designed for tablets/);
  await ctx.close();
});

test('no uncaught page errors occurred', () => {
  assert.deepEqual(pageErrors, []);
});
