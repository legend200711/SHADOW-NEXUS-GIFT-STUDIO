// Small in-memory limiter for failed sign-ins (per client IP and per username).
import { AppError } from '../core/errors.js';

export function makeLoginLimiter({ max = 10, windowMs = 15 * 60_000 } = {}) {
  const hits = new Map(); // key -> { n, reset }
  const keys = (ip, username) => [`ip:${ip}`, `user:${String(username ?? '').toLowerCase()}`];
  const live = (k) => { const h = hits.get(k); if (h && h.reset < Date.now()) { hits.delete(k); return null; } return h; };
  return {
    check(ip, username) {
      for (const k of keys(ip, username)) {
        const h = live(k);
        if (h && h.n >= max) throw new AppError(429, 'too_many_attempts', `Too many failed sign-in attempts. Try again in ${Math.ceil((h.reset - Date.now()) / 60_000)} min.`);
      }
    },
    fail(ip, username) {
      for (const k of keys(ip, username)) { const h = live(k) ?? { n: 0, reset: Date.now() + windowMs }; h.n++; hits.set(k, h); }
      if (hits.size > 50_000) hits.clear(); // memory guard
    },
    succeed(ip, username) { hits.delete(`user:${String(username ?? '').toLowerCase()}`); },
  };
}
