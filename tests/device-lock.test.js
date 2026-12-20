// Device lock: only approved devices can reach anything; approval needs the owner login; limit enforced.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { boot, tempDir } from './helpers.js';
import { startServer } from '../server/index.js';

const OWNER = { ownerUsername: 'studio_owner', ownerPassword: 'correct-horse-battery' };
const OPTS = { publicMode: true, allowRegistration: false, deviceLock: true, deviceLimit: 1, ...OWNER };
let S, dir, replacement;
before(async () => { dir = tempDir('snx-lock'); S = await boot({ dir, ...OPTS }); });
after(async () => { await S?.close(); });

// A "device" = a cookie jar.
function device() {
  let cookie = '';
  const req = async (method, p, { json, form, redirect = 'manual' } = {}) => {
    const headers = {};
    if (cookie) headers.Cookie = cookie;
    let body;
    if (json) { headers['Content-Type'] = 'application/json'; body = JSON.stringify(json); }
    if (form) { headers['Content-Type'] = 'application/x-www-form-urlencoded'; body = new URLSearchParams(form).toString(); }
    const res = await fetch(S.base + p, { method, headers, body, redirect });
    const set = res.headers.getSetCookie?.() ?? [];
    for (const c of set) if (c.startsWith('snx_device=')) cookie = c.split(';')[0];
    return res;
  };
  return { req, get cookie() { return cookie; }, set cookie(v) { cookie = v; } };
}
const enroll = (d, password = OWNER.ownerPassword, username = OWNER.ownerUsername) => d.req('POST', '/device/enroll', { form: { username, password, label: 'Test tablet' } });

test('refuses to start device lock without public mode', async () => {
  const d = tempDir('snx-lock-bad');
  await assert.rejects(startServer({ port: 0, host: '127.0.0.1', dbPath: path.join(d, 'db'), uploadDir: path.join(d, 'u'), quiet: true, deviceLock: true, publicMode: false }), /public mode/);
});

test('an unapproved device can reach nothing but the approval page and health check', async () => {
  const d = device();
  for (const p of ['/', '/#/admin', '/js/main.js', '/art/gift/storm-orb.svg', '/uploads/x.png', '/shared/rarity.js']) {
    const r = await d.req('GET', p);
    assert.equal(r.status, 403, p);
    assert.match(await r.text(), /Approve this device/, p);
  }
  for (const p of ['/api/gifts', '/api/auth/config', '/api/auth/demo-accounts']) {
    const r = await d.req('GET', p);
    assert.equal(r.status, 403, p);
    assert.equal((await r.json()).error.code, 'device_not_trusted');
  }
  assert.equal((await d.req('POST', '/api/auth/login', { json: OWNER })).status, 403, 'even correct credentials are refused on an unapproved device');
  const h = await d.req('GET', '/api/health');
  assert.equal(h.status, 200);
  assert.deepEqual(await h.json(), { ok: true }, 'health reveals nothing');
  const e = await d.req('GET', '/device/enroll');
  assert.equal(e.status, 200);
  assert.match(await e.text(), /Approve this device/);
});

test('approval needs the owner login; then the device has full access', async () => {
  const d = device();
  const bad = await enroll(d, 'wrong-password');
  assert.equal(bad.status, 401);
  assert.equal(d.cookie, '');
  const ok = await enroll(d);
  assert.equal(ok.status, 303);
  assert.match(d.cookie, /^snx_device=/);
  assert.equal((await d.req('GET', '/')).status, 200);
  assert.equal((await d.req('GET', '/js/main.js')).status, 200);
  const cfg = await (await d.req('GET', '/api/auth/config')).json();
  assert.equal(cfg.deviceLock, true);
  const login = await d.req('POST', '/api/auth/login', { json: { username: OWNER.ownerUsername, password: OWNER.ownerPassword } });
  assert.equal(login.status, 200);
  S.ownerToken = (await login.json()).token;
  S.tablet = d;
});

test('once the limit is reached nobody else can approve a device, even with the owner password', async () => {
  const other = device();
  const r = await enroll(other);
  assert.equal(r.status, 403);
  assert.match(await r.text(), /Private studio/);
  assert.equal(other.cookie, '');
  const page = await other.req('GET', '/');
  assert.doesNotMatch(await page.text(), /<form/, 'no sign-in form is offered when the studio is full');
  const fake = device(); fake.cookie = 'snx_device=forged-token';
  assert.equal((await fake.req('GET', '/api/gifts')).status, 403, 'forged cookie rejected');
});

test('the approved device lists and removes devices; removal cuts access immediately', async () => {
  const t = S.tablet;
  const auth = { Authorization: `Bearer ${S.ownerToken}`, Cookie: t.cookie };
  const list = await (await fetch(S.base + '/api/admin/devices', { headers: auth })).json();
  assert.equal(list.devices.length, 1);
  assert.equal(list.devices[0].current, true);
  assert.equal(list.devices[0].label, 'Test tablet');
  // a bearer token alone (stolen token, other device) is not enough
  assert.equal((await fetch(S.base + '/api/admin/devices', { headers: { Authorization: auth.Authorization } })).status, 403);
  const del = await fetch(S.base + `/api/admin/devices/${list.devices[0].id}`, { method: 'DELETE', headers: auth });
  assert.equal((await del.json()).removed, true);
  assert.equal((await t.req('GET', '/api/auth/config')).status, 403);
  replacement = device();
  assert.equal((await enroll(replacement)).status, 303, 'a slot is free again');
});

test('approval survives a restart; DEVICE_RESET clears all devices', async () => {
  await S.close();
  S = await boot({ dir, ...OPTS });
  assert.equal((await replacement.req('GET', '/api/auth/config')).status, 200, 'approved device still works after restart');
  assert.equal((await device().req('GET', '/api/auth/config')).status, 403);
  await S.close();
  S = await boot({ dir, ...OPTS, deviceReset: true });
  assert.equal((await replacement.req('GET', '/api/auth/config')).status, 403, 'reset removed the old approval');
  const d = device();
  assert.equal((await enroll(d)).status, 303);
  assert.equal((await d.req('GET', '/api/auth/config')).status, 200);
});
