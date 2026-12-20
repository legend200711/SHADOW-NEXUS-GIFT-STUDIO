// Browser end-to-end tests (Playwright, pre-installed Chromium). Two live users, real UI, real animations,
// on Android tablet viewports (the studio is tablet-only).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { boot } from './helpers.js';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');

let S, browser;
const pageErrors = [];
before(async () => { S = await boot(); browser = await chromium.launch(); });
after(async () => { await browser?.close(); await S?.close(); });

// Common Android tablet sizes in CSS pixels (8" / 10–11" / 12–14"), landscape and portrait.
const TABLETS = { land8: [962, 601], land11: [1280, 800], land14: [1480, 924], port8: [601, 962], port11: [800, 1280], port14: [924, 1480] };
const tablet = (name) => { const [width, height] = TABLETS[name]; return { viewport: { width, height }, screen: { width, height }, hasTouch: true, isMobile: true }; };

async function signIn(username, contextOpts = tablet('land11')) {
  const ctx = await browser.newContext(contextOpts);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => pageErrors.push(`${username}: ${e.message}`));
  await page.goto(S.base + '/');
  await page.click(`[data-demo="${username}"]`);
  await page.waitForSelector('.hero');
  return page;
}
const balanceOf = async (page) => Number((await page.textContent('[data-balance] span')).replace(/,/g, ''));

test('sender gifts recipient from their profile; recipient gets live animation, notification and inventory', async () => {
  const luna = await signIn('luna_shade');
  const kai = await signIn('kai_storm');
  await luna.waitForTimeout(400); // SSE connected
  const b0 = await balanceOf(kai);
  const badge0 = Number(await luna.getAttribute('.topbar a[href="#/notifications"] .dot', 'data-count'));

  await kai.goto(S.base + '/#/u/luna_shade');
  await kai.click('[data-action="gift"]');
  await kai.waitForSelector('.modal .gift-card');
  await kai.click('.modal .chip:has-text("Lightning Collection")');
  await kai.click('.modal .gift-card:has-text("Storm Orb")');
  await kai.click('.modal [data-next]');
  await kai.fill('.modal [data-message]', 'E2E thunder for you');
  await kai.click('.modal [data-review]');
  await kai.waitForSelector('.modal .confirm-box');
  assert.match(await kai.textContent('.modal .confirm-box'), /Luna Shade/);
  await kai.click('.modal [data-confirm]');

  // Sender: animation plays locally, balance drops by the price (180)
  await kai.waitForSelector('.nge-layer');
  await kai.waitForFunction((b) => Number(document.querySelector('[data-balance] span').textContent.replace(/,/g, '')) === b - 180, b0);

  // Recipient: live animation overlay with the sender's message + badge increment
  await luna.waitForSelector('.nge-layer .nge-card', { timeout: 5000 });
  assert.match(await luna.textContent('.nge-layer'), /Storm Orb[\s\S]*Kai Stormwright[\s\S]*E2E thunder for you/);
  await luna.waitForFunction((n) => Number(document.querySelector('.topbar a[href="#/notifications"] .dot').dataset.count) > n, badge0);
  await luna.waitForSelector('.nge-layer', { state: 'detached', timeout: 10000 });

  await luna.goto(S.base + '/#/inventory');
  await luna.waitForSelector('.gift-card');
  assert.match(await luna.textContent('.gift-grid .gift-card'), /Storm Orb/);
  await luna.goto(S.base + '/#/notifications');
  await luna.waitForSelector('.notif');
  assert.match(await luna.textContent('.notif'), /Kai Stormwright sent you Storm Orb/);
  await luna.context().close(); await kai.context().close();
});

test('create a post, like and comment, gift directly from the post', async () => {
  const orion = await signIn('orion_blaze');
  await orion.goto(S.base + '/#/feed');
  await orion.fill('[data-composer] textarea', 'E2E post from Orion 🔥');
  await orion.click('[data-post-btn]');
  await orion.waitForSelector('.post:has-text("E2E post from Orion")');

  const mira = await signIn('mira_bloom');
  await mira.goto(S.base + '/#/feed');
  const post = mira.locator('.post', { hasText: 'E2E post from Orion' });
  await post.locator('[data-action="post-like"]').click();
  await mira.waitForFunction(() => document.querySelector('.post [data-action="post-like"]').getAttribute('aria-pressed') === 'true');
  await post.locator('[data-action="post-comments"]').click();
  await post.locator('input[name="body"]').fill('Love it!');
  await post.locator('[data-comment-form] button').click();
  await mira.waitForSelector('.post .comment:has-text("Love it!")');
  await mira.locator('.post', { hasText: 'E2E post from Orion' }).locator('[data-action="post-gift"]').click();
  await mira.click('.modal .gift-card:has-text("Spark Heart")');
  await mira.click('.modal [data-next]');
  await mira.click('.modal [data-review]');
  await mira.click('.modal [data-confirm]');
  await mira.waitForSelector('.post:has-text("E2E post from Orion") .post-gifts');
  assert.match(await mira.textContent('.post:has-text("E2E post from Orion") .post-gifts'), /1\s*gift/);
  await orion.context().close(); await mira.context().close();
});

test('gift sent inside a private message conversation', async () => {
  const zane = await signIn('zane_volt');
  await zane.goto(S.base + '/#/messages');
  await zane.waitForSelector('.convo');
  await zane.click('.convo:has-text("Orion Blaze")');
  await zane.waitForSelector('[data-compose]');
  await zane.fill('[data-compose] textarea', 'Hello from E2E');
  await zane.press('[data-compose] textarea', 'Enter');
  await zane.waitForSelector('.msg.mine:has-text("Hello from E2E")');
  await zane.click('.thread-head [data-action="gift"]');
  await zane.click('.modal .gift-card:has-text("Static Bolt")');
  await zane.click('.modal [data-next]');
  await zane.click('.modal [data-review]');
  await zane.click('.modal [data-confirm]');
  await zane.waitForSelector('.msg.gift-msg:has-text("Static Bolt")');
  await zane.context().close();
});

test('wallet: daily reward updates balance and history', async () => {
  const nova = await signIn('nova_rivers');
  await nova.goto(S.base + '/#/wallet');
  await nova.waitForSelector('[data-testid="wallet-balance"]');
  const b0 = Number((await nova.textContent('[data-testid="wallet-balance"]')).replace(/,/g, ''));
  await nova.click('[data-action="daily"]');
  await nova.waitForFunction((b) => Number(document.querySelector('[data-testid="wallet-balance"]').textContent.replace(/,/g, '')) === b + 250, b0);
  assert.match(await nova.textContent('[data-testid="tx-table"] tbody tr'), /Daily reward/);
  assert.equal(await nova.isDisabled('[data-action="daily"]'), true);
  await nova.context().close();
});

test('members cannot access administration or the lab', async () => {
  const ivy = await signIn('ivy_lumen');
  assert.equal(await ivy.locator('.sidebar a[href="#/admin"]').count(), 0);
  assert.equal(await ivy.locator('.sidebar a[href="#/lab"]').count(), 0);
  await ivy.goto(S.base + '/#/admin');
  await ivy.waitForSelector('text=Access restricted');
  await ivy.goto(S.base + '/#/lab');
  await ivy.waitForSelector('text=Access restricted');
  await ivy.context().close();
  const admin = await signIn('nexus_admin');
  await admin.goto(S.base + '/#/admin/users');
  await admin.waitForSelector('.table td:has-text("@kai_storm")');
  await admin.context().close();
});

test('Gift Lab preview plays without spending coins; tablet size comparison renders', async () => {
  const aria = await signIn('aria_designs');
  const b0 = await balanceOf(aria);
  await aria.goto(S.base + '/#/lab/storm-orb');
  await aria.waitForSelector('[data-stage]');
  await aria.click('.lab-preview [data-action="play-stage"]');
  await aria.waitForSelector('[data-stage] .nge-layer canvas');
  await aria.click('[data-action="tab"][data-tab="devices"]');
  await aria.click('[data-action="play-devices"]');
  for (const d of ['t-land8', 't-land11', 't-port11']) await aria.waitForSelector(`[data-device="${d}"] .nge-card`);
  const [smallW, largeW] = await Promise.all(['t-land8', 't-land11'].map((d) => aria.$eval(`[data-device="${d}"] .nge-card`, (e) => e.offsetWidth)));
  assert.ok(smallW < largeW, `gift card is sized for each tablet (${smallW} < ${largeW})`);
  await aria.goto(S.base + '/#/wallet');
  await aria.waitForSelector('[data-testid="wallet-balance"]');
  assert.equal(Number((await aria.textContent('[data-testid="wallet-balance"]')).replace(/,/g, '')), b0);
  await aria.context().close();
});

test('reduced-motion setting replaces motion with a fade', async () => {
  const rook = await signIn('rook_hollow');
  await rook.goto(S.base + '/#/settings');
  await rook.locator('label', { has: rook.locator('[name="reducedMotion"]') }).click();
  assert.equal(await rook.isChecked('[name="reducedMotion"]'), true);
  await rook.click('[data-form="anim"] button.primary');
  await rook.waitForSelector('text=Settings saved');
  await rook.click('[data-test]');
  await rook.waitForSelector('.nge-layer.nge-reduced');
  assert.equal(await rook.$eval('.nge-layer .nge-canvas', (c) => getComputedStyle(c).display), 'none');
  await rook.context().close();
});

test('tablet layouts: persistent sidebar, touch-sized controls, no horizontal overflow (8–14", both orientations)', async () => {
  for (const name of Object.keys(TABLETS)) {
    const page = await signIn('sable_night', tablet(name));
    const portrait = name.startsWith('port');
    for (const r of ['dashboard', 'feed', 'shop', 'inventory', 'wallet', 'earnings', 'messages', 'u/sable_night', 'notifications', 'settings', 'explore']) {
      await page.goto(S.base + '/#/' + r);
      await page.waitForTimeout(350);
      const m = await page.evaluate(() => {
        const sb = document.querySelector('.sidebar').getBoundingClientRect();
        const visible = (e) => { const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };
        const small = [...document.querySelectorAll('#main .btn, #main .input, #main .select, #main .tab, .nav-link, .icon-btn')]
          .filter(visible).filter((e) => e.getBoundingClientRect().height < 40).map((e) => e.className + ':' + Math.round(e.getBoundingClientRect().height));
        return { overflow: document.documentElement.scrollWidth - window.innerWidth, sbLeft: sb.left, sbWidth: sb.width, small, fontSize: parseFloat(getComputedStyle(document.body).fontSize) };
      });
      assert.ok(m.overflow <= 1, `${name} ${r} overflows horizontally by ${m.overflow}px`);
      assert.equal(m.sbLeft, 0, `${name}: sidebar is persistent`);
      assert.ok(portrait ? m.sbWidth >= 96 : m.sbWidth >= 220, `${name}: sidebar width ${m.sbWidth}`);
      assert.deepEqual(m.small, [], `${name} ${r}: controls smaller than 40px`);
      assert.ok(m.fontSize >= 16);
    }
    const labels = await page.$eval('.nav-link[href="#/shop"]', (a) => ({ full: getComputedStyle(a.querySelector('.l-full')).display, short: getComputedStyle(a.querySelector('.l-short')).display }));
    assert.equal(labels.full === 'none', portrait, `${name}: ${portrait ? 'short' : 'full'} labels`);
    assert.equal(await page.isVisible('.tablet-only'), false);
    await page.context().close();
  }
});

test('Gift Lab: gift picker, editor and preview side by side in landscape, stacked in portrait', async () => {
  for (const [name, side] of [['land11', true], ['land8', true], ['port8', false]]) {
    const aria = await signIn('aria_designs', tablet(name));
    await aria.goto(S.base + '/#/lab');
    await aria.waitForSelector('.lab-preview [data-stage]');
    await aria.click('[data-testid="lab-choose"]');
    await aria.waitForSelector('.lab.picker-open .lab-item');
    await aria.fill('[data-lq]', 'genesis');
    await aria.click('.lab-item:has-text("Genesis Storm")');
    await aria.waitForSelector('.lab:not(.picker-open)');
    await aria.waitForSelector('.lab-bar strong:has-text("Genesis Storm")');
    const [ed, pv] = await Promise.all(['.lab-editor > .card', '.lab-preview'].map((sel) => aria.$eval(sel, (e) => e.getBoundingClientRect().toJSON())));
    if (side) assert.ok(pv.left >= ed.right && Math.abs(pv.top - ed.top) < 2, `${name}: preview beside editor`);
    else assert.ok(pv.bottom <= ed.top + 1, `${name}: preview above editor`);
    await aria.context().close();
  }
});

test('on-screen keyboard: the focused field stays visible and dialogs fit the shrunken viewport', async () => {
  const kai = await signIn('kai_storm');
  await kai.goto(S.base + '/#/u/luna_shade');
  await kai.click('[data-action="gift"]');
  await kai.waitForSelector('.modal .gift-card');
  await kai.click('.modal .gift-card:has-text("Storm Orb")');
  await kai.click('.modal [data-next]');
  // Simulate the keyboard: Android resizes the layout viewport (interactive-widget=resizes-content).
  await kai.setViewportSize({ width: 1280, height: 380 });
  const field = kai.locator('.modal [data-message]');
  await field.focus();
  await kai.waitForTimeout(700);
  const r = await field.evaluate((e) => { const b = e.getBoundingClientRect(); const m = document.querySelector('.modal').getBoundingClientRect(); return { top: b.top, bottom: b.bottom, mTop: m.top, mBottom: m.bottom, h: innerHeight }; });
  assert.ok(r.top >= 0 && r.bottom <= r.h, `focused field visible (${r.top}–${r.bottom} of ${r.h})`);
  assert.ok(r.mTop >= 0 && r.mBottom <= r.h, 'dialog fits above the keyboard');
  await kai.context().close();
});

test('creator earnings page converts earnings into Shadow Coins', async () => {
  const luna = await signIn('luna_shade');
  const b0 = await balanceOf(luna);
  await luna.goto(S.base + '/#/earnings');
  await luna.waitForSelector('[data-testid="earnings-available"]');
  const avail = Number((await luna.textContent('[data-testid="earnings-available"]')).replace(/,/g, ''));
  assert.ok(avail > 0, 'seeded gifts earned something');
  await luna.click('[data-action="convert-all"]');
  await luna.waitForFunction(() => document.querySelector('[data-testid="earnings-available"]')?.textContent.trim() === '0');
  assert.equal(await balanceOf(luna), b0 + avail);
  await luna.goto(S.base + '/#/wallet');
  await luna.waitForSelector('[data-testid="tx-table"] td:has-text("Earnings converted")');
  await luna.context().close();
});

test('phone-sized screens get the tablet-only notice', async () => {
  const ctx = await browser.newContext({ ...devices['Pixel 7'] });
  const page = await ctx.newPage();
  await page.goto(S.base + '/');
  await page.waitForSelector('.tablet-only');
  assert.match(await page.textContent('.tablet-only'), /Designed for tablets/);
  await page.click('.tablet-only [data-ok]');
  assert.equal(await page.isVisible('.tablet-only'), false);
  await ctx.close();
});

test('no uncaught page errors occurred', () => {
  assert.deepEqual(pageErrors, []);
});
