import { newId, now } from './ids.js';

export function makeActivity(ctx) {
  return {
    log(actorId, action, entityType = null, entityId = null, details = {}) {
      ctx.db.run('INSERT INTO activity_logs (id, actor_id, action, entity_type, entity_id, details_json, created_at) VALUES (?,?,?,?,?,?,?)',
        newId('log'), actorId, action, entityType, entityId, JSON.stringify(details), now());
    },
  };
}
