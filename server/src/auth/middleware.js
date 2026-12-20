import { unauthorized, forbidden } from '../core/errors.js';
import { can } from './permissions.js';
import { now } from '../core/ids.js';

export function authMiddleware(ctx) {
  let lastTouch = new Map();
  return (req, _res, next) => {
    const header = req.get('authorization') || '';
    const t = header.startsWith('Bearer ') ? header.slice(7) : req.query.token;
    const user = ctx.auth.userForToken(t);
    req.user = user;
    req.token = t;
    if (user) {
      // Online status heartbeat (throttled to one write / 20s per user).
      const last = lastTouch.get(user.id) ?? 0;
      if (Date.now() - last > 20_000) {
        lastTouch.set(user.id, Date.now());
        ctx.db.run('UPDATE users SET last_seen_at = ? WHERE id = ?', now(), user.id);
      }
    }
    next();
  };
}

export const requireAuth = (req, _res, next) => (req.user ? next() : next(unauthorized()));

export const requirePermission = (perm) => (req, _res, next) => {
  if (!req.user) return next(unauthorized());
  if (!can(req.user, perm)) return next(forbidden());
  next();
};
