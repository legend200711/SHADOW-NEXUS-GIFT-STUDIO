// Device lock: only approved devices (default: one) can reach the studio at all.
// A device is approved once by entering the OWNER credentials on it; it then holds a
// long-lived, HttpOnly cookie. Every other request gets a "private studio" page (or a 403 for the API).
import crypto from 'node:crypto';
import express from 'express';
import { verifyPassword } from './passwords.js';
import { makeLoginLimiter } from './rate-limit.js';
import { newId, now } from '../core/ids.js';

const COOKIE = 'snx_device';
const MAX_AGE_S = 400 * 24 * 3600;               // browsers cap cookie lifetime at ~400 days
const REFRESH_MS = 7 * 24 * 3600e3;              // re-issue the cookie weekly so it never expires in use
const OPEN = [/^\/api\/health$/, /^\/device\/enroll$/, /^\/assets\/(favicon\.svg|fonts\.css|fonts\/[\w.-]+\.woff2)$/];
const sha = (t) => crypto.createHash('sha256').update(t).digest('hex');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function readCookie(req, name) {
  for (const part of String(req.headers.cookie ?? '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return null;
}

export function makeDeviceLock(ctx) {
  const { db, config } = ctx;
  const limit = Math.max(1, Number(config.deviceLimit) || 1);
  const limiter = makeLoginLimiter({ max: 5 });
  const count = () => db.get('SELECT COUNT(*) n FROM trusted_devices').n;

  const setCookie = (req, res, token) => res.append('Set-Cookie',
    `${COOKIE}=${encodeURIComponent(token)}; Max-Age=${MAX_AGE_S}; Path=/; HttpOnly; SameSite=Strict${req.secure ? '; Secure' : ''}`);

  function deviceFor(req) {
    const t = readCookie(req, COOKIE);
    return t ? db.get('SELECT * FROM trusted_devices WHERE token_hash = ?', sha(t)) : null;
  }

  const page = (status, { title, body, form = false, error = '' }) => `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(title)}</title>
<link rel="icon" href="/assets/favicon.svg"><link rel="stylesheet" href="/assets/fonts.css">
<style>*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;color:#e8f1ff;font:15px/1.5 Inter,system-ui,sans-serif;
background:radial-gradient(900px 500px at 20% -10%,rgba(31,107,255,.22),transparent 60%),radial-gradient(700px 400px at 100% 100%,rgba(57,255,136,.1),transparent 60%),#04060c}
.card{width:100%;max-width:420px;padding:28px;border-radius:20px;border:1px solid rgba(90,170,255,.2);background:rgba(8,13,25,.92);box-shadow:0 0 50px rgba(46,230,255,.1)}
h1{font-family:Orbitron,sans-serif;font-size:19px;letter-spacing:.05em;margin:12px 0 8px}p{color:#b8c7e0;margin:0 0 14px}
label{display:block;font-size:13px;font-weight:600;margin:12px 0 6px}input{width:100%;height:44px;padding:0 12px;border-radius:12px;border:1px solid rgba(90,170,255,.25);background:#04060c;color:#e8f1ff;font:inherit;font-size:16px}
input:focus{outline:2px solid #2ee6ff;outline-offset:1px}button{margin-top:18px;width:100%;height:46px;border:0;border-radius:12px;font:700 15px Inter,sans-serif;color:#04121a;background:linear-gradient(90deg,#2ee6ff,#39ff88);cursor:pointer}
.err{color:#ff8fab;background:rgba(255,77,141,.1);border:1px solid rgba(255,77,141,.3);padding:10px 12px;border-radius:10px;font-size:14px}small{color:#7d8eac}</style></head>
<body><main class="card"><img src="/assets/favicon.svg" width="40" height="40" alt="">
<h1>${esc(title)}</h1>${error ? `<p class="err" role="alert">${esc(error)}</p>` : ''}${body}
${form ? `<form method="post" action="/device/enroll"><label for="u">Owner username</label><input id="u" name="username" autocomplete="username" autocapitalize="none" required>
<label for="p">Owner password</label><input id="p" type="password" name="password" autocomplete="current-password" required>
<label for="l">Name this device <small>(optional)</small></label><input id="l" name="label" maxlength="40" placeholder="My tablet">
<button>Approve this device</button></form>` : ''}</main></body></html>`;

  function gatePage(req, res, status = 403, error = '') {
    const full = count() >= limit;
    res.status(status).type('html').set('Cache-Control', 'no-store').send(page(status, full
      ? { title: 'Private studio', error, body: '<p>This studio is locked to its approved device. Nothing here is available from this browser.</p>' }
      : { title: 'Approve this device', error, form: true, body: `<p>This studio only opens on approved devices${limit === 1 ? ' (one device)' : ` (up to ${limit})`}. Sign in with the owner account to approve <strong>this</strong> browser.</p>` }));
  }

  const router = express.Router();
  router.get('/device/enroll', (req, res) => (deviceFor(req) ? res.redirect(303, '/') : gatePage(req, res, 200)));
  router.post('/device/enroll', express.urlencoded({ extended: false, limit: '4kb' }), (req, res) => {
    const { username = '', password = '', label = '' } = req.body ?? {};
    try { limiter.check(req.ip, username); } catch (e) { return gatePage(req, res, 429, e.message); }
    if (count() >= limit) return gatePage(req, res, 403);
    const owner = db.get("SELECT * FROM users WHERE username = ? AND role = 'admin' AND status = 'active'", String(config.ownerUsername));
    if (!owner || String(username).trim().toLowerCase() !== owner.username.toLowerCase() || !verifyPassword(String(password), owner.password_hash)) {
      limiter.fail(req.ip, username);
      return gatePage(req, res, 401, 'Incorrect owner username or password.');
    }
    limiter.succeed(req.ip, username);
    const token = crypto.randomBytes(32).toString('base64url');
    const id = newId('dev');
    db.run('INSERT INTO trusted_devices (id, token_hash, label, user_agent, created_at, last_seen_at) VALUES (?,?,?,?,?,?)',
      id, sha(token), String(label).trim().slice(0, 40) || 'Owner device', String(req.headers['user-agent'] ?? '').slice(0, 200), now(), now());
    ctx.activity.log(owner.id, 'device.enroll', 'device', id);
    setCookie(req, res, token);
    res.redirect(303, '/');
  });

  function middleware(req, res, next) {
    if (OPEN.some((re) => re.test(req.path))) return next();
    const d = deviceFor(req);
    if (d) {
      req.device = d;
      if (Date.now() - Date.parse(d.last_seen_at) > REFRESH_MS) {
        db.run('UPDATE trusted_devices SET last_seen_at = ? WHERE id = ?', now(), d.id);
        setCookie(req, res, readCookie(req, COOKIE));
      }
      return next();
    }
    if (req.path.startsWith('/api/')) return res.status(403).json({ error: { code: 'device_not_trusted', message: 'This device is not approved for this studio.' } });
    if (req.method !== 'GET' && req.method !== 'HEAD') return res.status(403).end();
    return gatePage(req, res);
  }

  return {
    router, middleware, limit,
    list: (currentId) => db.all('SELECT id, label, user_agent, created_at, last_seen_at FROM trusted_devices ORDER BY created_at')
      .map((d) => ({ id: d.id, label: d.label, userAgent: d.user_agent, createdAt: d.created_at, lastSeenAt: d.last_seen_at, current: d.id === currentId })),
    revoke(actorId, id) { const r = db.run('DELETE FROM trusted_devices WHERE id = ?', id); ctx.activity.log(actorId, 'device.revoke', 'device', id); return { removed: r.changes > 0 }; },
    reset() { return db.run('DELETE FROM trusted_devices').changes; },
  };
}
