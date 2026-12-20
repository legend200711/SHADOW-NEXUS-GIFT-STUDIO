// One-time data migrations for databases created by earlier versions (e.g. the copy on your tablet).
// Each runs once and is recorded in `meta`, so later edits you make (deleting a gift, etc.) are never undone.
import { FOUNDERS_CATEGORY, FOUNDERS_SKUS, GIFTS } from './seed-data.js';

const MIGRATIONS = [
  {
    id: 'catalog:founders-collection-v1',
    run(ctx) {
      const { db } = ctx;
      const c = FOUNDERS_CATEGORY;
      db.run('INSERT OR IGNORE INTO gift_categories (id, name, description, accent, icon, sort_order) VALUES (?,?,?,?,?,?)', c.id, c.name, c.description, c.accent, c.icon, 5);
      let added = 0;
      for (const row of GIFTS.filter((g) => FOUNDERS_SKUS.includes(g[0]))) {
        if (db.get('SELECT 1 FROM gifts WHERE sku = ?', row[0])) continue;
        ctx.catalog.create(null, giftInputFn(row));
        added++;
      }
      return `added ${added} Founder's Collection gift(s)`;
    },
  },
  {
    // Older databases have a CHECK on coin_transactions.type that doesn't allow 'earnings_conversion'.
    // SQLite can't alter a CHECK in place, so the table is rebuilt (SQLite's documented 12-step procedure).
    id: 'wallet:coin-types-v2',
    noTx: true,
    run(ctx) {
      const { db } = ctx;
      const def = db.get("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'coin_transactions'").sql;
      if (def.includes('earnings_conversion')) return 'already up to date';
      const newDef = def.replace(/CREATE TABLE (IF NOT EXISTS )?["`[]?coin_transactions["`\]]?/, 'CREATE TABLE coin_transactions_v2')
        .replace("'refund')", "'refund','earnings_conversion')");
      if (!newDef.includes('earnings_conversion') || !newDef.includes('coin_transactions_v2')) throw new Error('Unexpected coin_transactions definition; migration aborted.');
      const before = db.get('SELECT COUNT(*) n FROM coin_transactions').n;
      db.exec('PRAGMA foreign_keys = OFF');
      try {
        db.tx(() => {
          db.exec(newDef);
          db.exec('INSERT INTO coin_transactions_v2 SELECT * FROM coin_transactions');
          db.exec('DROP TABLE coin_transactions');
          db.exec('ALTER TABLE coin_transactions_v2 RENAME TO coin_transactions');
          db.exec('CREATE INDEX IF NOT EXISTS idx_coin_tx_user ON coin_transactions(user_id, created_at)');
          const after = db.get('SELECT COUNT(*) n FROM coin_transactions').n;
          if (after !== before) throw new Error(`Row count changed during rebuild (${before} → ${after}).`);
          const bad = db.all('PRAGMA foreign_key_check');
          if (bad.length) throw new Error(`Foreign key check failed after rebuild (${bad.length} rows).`);
          mark(db, this.id);
        });
      } finally {
        db.exec('PRAGMA foreign_keys = ON');
      }
      return `rebuilt ledger with ${before} transaction(s)`;
    },
  },
  {
    // Give creators earnings for gifts they received before earnings existed.
    id: 'earnings:backfill-v1',
    run(ctx) {
      const rows = ctx.db.all(`SELECT * FROM gift_transactions WHERE is_test = 0 AND price_paid > 0 ORDER BY created_at`);
      let n = 0;
      for (const t of rows) {
        if (ctx.earnings.creditGift({ giftTransactionId: t.id, recipientId: t.recipient_id, senderId: t.sender_id, giftId: t.gift_id, pricePaid: t.price_paid, createdAt: t.created_at })) n++;
      }
      return `credited earnings for ${n} past gift(s)`;
    },
  },
];

let giftInputFn;
const done = (db, id) => !!db.get('SELECT 1 FROM meta WHERE key = ?', `migration:${id}`);
const mark = (db, id) => db.run('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)', `migration:${id}`, new Date().toISOString());

export function markMigrationsDone(ctx) { for (const m of MIGRATIONS) mark(ctx.db, m.id); }

/** Run pending migrations. Returns a list of human-readable results. */
export async function runMigrations(ctx) {
  giftInputFn ??= (await import('./seed.js')).giftInput;
  const out = [];
  for (const m of MIGRATIONS) {
    if (done(ctx.db, m.id)) continue;
    const result = m.noTx
      ? (() => { const r = m.run(ctx); mark(ctx.db, m.id); return r; })()
      : ctx.db.tx(() => { const r = m.run(ctx); mark(ctx.db, m.id); return r; });
    out.push(`${m.id}: ${result}`);
  }
  return out;
}
