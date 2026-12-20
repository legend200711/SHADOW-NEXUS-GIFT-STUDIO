// Browser end-to-end tests for the 3D Gift Creator Studio (the app at /), on Android-tablet
// viewports with real WebGL (SwiftShader in headless Chromium): library, the 10-step workflow,
// Material/Effects/Animation labs, save & reload, export, simulated gifting, portrait drawers.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { boot, tempDir } from './helpers.js';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];

let S, browser;
const errors = [];
before(async () => {
  assert.ok(fs.existsSync(new URL('../client/app/index.html', import.meta.url)), 'build the 3D app first: cd studio3d && npm run build');
  S = await boot();
  browser = await chromium.launch({ args: GL });
});
after(async () => { await browser?.close(); await S?.close(); });

async function signIn(viewport = { width: 1280, height: 800 }) {
  const ctx = await browser.newContext({ viewport, hasTouch: true, acceptDownloads: true });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(S.base + '/');
  await page.locator('.login button', { hasText: 'admin' }).first().click();
  await page.waitForSelector('.gcard');
  return page;
}
const api = async (page, p) => {
  const tok = await page.evaluate(() => localStorage.getItem('snx-studio-token'));
  return (await fetch(S.base + '/api' + p, { headers: { Authorization: 'Bearer ' + tok } })).json();
};
const step = (page, name) => page.locator('.step', { hasText: name }).click();

test('3D studio: template → materials, effects, keyframes → save, reload, export PNG and GLB, simulated gift', { timeout: 240000 }, async () => {
  const page = await signIn();
  assert.ok(await page.locator('.gcard', { hasText: 'Hologram Dragon' }).count() >= 1, 'the 3D Founder\'s Hologram Series is in the library');
  await page.click('text=New gift');
  await page.locator('.dialog .gcard', { hasText: 'Hologram Raven' }).click();
  await page.waitForSelector('.steps');
  await page.waitForSelector('.viewport canvas');
  const pid = page.url().match(/project\/(prj_[0-9a-f]+)/)[1];
  assert.equal(await page.locator('.step').count(), 10, 'ten workflow steps');

  await step(page, 'Materials');
  await page.locator('.preset', { hasText: 'Neon Green' }).click();
  await step(page, 'Effects');
  await page.locator('.side.right button', { hasText: 'Energy Waves' }).click();
  await step(page, 'Animate');
  const sel = page.locator('.tl-head select').first();
  const head = (await sel.locator('option').allTextContents()).find((o) => /› head/.test(o));
  assert.ok(head, 'creature parts are animatable');
  await sel.selectOption({ label: head });
  await page.locator('.tl-head select').nth(1).selectOption({ label: 'Rotate Z' });
  const k0 = await page.locator('.tl-key').count();
  await page.click('text=Add key at playhead');
  assert.equal(await page.locator('.tl-key').count(), k0 + 1);
  await page.keyboard.press('Control+z');
  assert.equal(await page.locator('.tl-key').count(), k0, 'undo');
  await page.keyboard.press('Control+Shift+z');
  assert.equal(await page.locator('.tl-key').count(), k0 + 1, 'redo');

  await page.click('.topbar button:has-text("Save")');
  await page.waitForSelector('.savestate:has-text("Saved")');
  await page.reload();
  await page.waitForSelector('.viewport canvas');
  const sc = (await api(page, `/projects/${pid}`)).project.doc.scene;
  assert.equal(sc.objects.find((o) => o.type === 'creature').material.preset, 'neonGreen');
  assert.ok(sc.effects.some((f) => f.type === 'energyWaves'));
  assert.ok(sc.timeline.tracks.some((t) => /:head$/.test(t.target)));

  await step(page, 'Save / export');
  for (const [fmt, magic] of [['PNG', '\x89PNG'], ['GLB', 'glTF']]) {
    await page.locator('.page button', { hasText: new RegExp(`^${fmt}$`) }).click();
    await page.locator('.page button.primary', { hasText: 'Export' }).click();
    await page.waitForSelector('text=Download', { timeout: 120000 });
    const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('button', { hasText: /^Download$/ }).click()]);
    const file = path.join(tempDir('snx-3d-dl'), 'out'); await dl.saveAs(file);
    const buf = fs.readFileSync(file);
    assert.equal(buf.subarray(0, 4).toString('latin1'), magic, `${fmt} file`);
    assert.ok(buf.length > 5000, `${fmt} has content (${buf.length} bytes)`);
    await page.click('text=Back to live view');
  }

  await step(page, 'Preview');
  await page.locator('button', { hasText: 'Send to the creator' }).click();
  await page.waitForSelector('text=Gift delivered (simulation)');
  await page.context().close();
});

test('3D studio on a portrait tablet: panels become drawers, one at a time', { timeout: 120000 }, async () => {
  const page = await signIn({ width: 800, height: 1280 });
  await page.locator('.gcard', { hasText: 'Hologram Wolf' }).first().click();
  await page.waitForSelector('.viewport canvas');
  const open = async () => [await page.locator('.side.left:not(.closed)').count(), await page.locator('.side.right:not(.closed)').count()];
  assert.deepEqual(await open(), [0, 1], 'only the step panel starts open');
  await page.locator('button[aria-label="Open scene panel"]').click();
  assert.deepEqual(await open(), [1, 0], 'opening one drawer closes the other');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  assert.ok(overflow <= 0, 'no horizontal overflow');
  await page.context().close();
});

test('gift catalog: filter by collection, edit the price in settings, open a universe gift in 3D', { timeout: 120000 }, async () => {
  const page = await signIn({ width: 800, height: 1280 });
  await page.goto(S.base + '/#/library/catalog/mythical-creatures');
  await page.waitForFunction(() => document.querySelectorAll('.gcard').length === 6 && document.body.innerText.includes('Celestial Unicorn'), null, { timeout: 15000 }); // the six mythical creatures
  await page.locator('button[aria-label="Settings and price for Celestial Unicorn"]').click();
  await page.locator('.dialog label', { hasText: 'Price' }).locator('input').fill('480');
  await page.locator('.dialog button', { hasText: /^Save$/ }).click();
  await page.waitForSelector('.gcard:has-text("Celestial Unicorn") .price:has-text("480")');
  const g = (await api(page, '/gifts/nx-celestial-unicorn')).gift;
  assert.equal(g.price, 480, 'the price is stored with the gift');
  await page.locator('.gcard', { hasText: 'Celestial Unicorn' }).locator('button', { hasText: 'Edit 3D' }).click();
  await page.waitForSelector('.viewport canvas');
  const p = (await api(page, '/projects')).projects?.find((x) => x.name === 'Celestial Unicorn');
  assert.ok(p && p.kind === '3d', 'the universe gift opens as a 3D project');
  await page.context().close();
});

test('gift catalog for a member account: the live shop catalog, read-only, no permission errors', { timeout: 90000 }, async () => {
  const ctx = await browser.newContext({ viewport: { width: 800, height: 1280 } });
  const page = await ctx.newPage();
  const mine = [];
  page.on('pageerror', (e) => mine.push(e.message));
  await page.goto(S.base + '/#/library/catalog');
  await page.locator('.login input').nth(0).fill('kai_storm'); // a member: no test-lab access
  await page.locator('.login input').nth(1).fill('nexus123');
  await page.locator('.login button', { hasText: 'Sign in' }).click();
  await page.waitForFunction(() => document.querySelectorAll('.gcard').length > 60, null, { timeout: 15000 });
  assert.equal(await page.locator('.toast.error').count(), 0, 'no "permission" errors');
  assert.equal(await page.locator('select[aria-label="Status"]').count(), 0, 'no draft/archived filter for members');
  assert.equal(await page.locator('button[aria-label^="Settings and price for"]').count(), 0, 'members cannot reprice');
  await page.selectOption('select[aria-label="Collection"]', 'halloween');
  await page.waitForFunction(() => document.querySelectorAll('.gcard').length === 6, null, { timeout: 15000 });
  assert.deepEqual(mine, []);
  await ctx.close();
});

test('the 3D studio raised no page or console errors', () => {
  assert.deepEqual(errors, []);
});
