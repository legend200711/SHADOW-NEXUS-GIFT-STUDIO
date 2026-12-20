// One-time data migrations for databases created by earlier versions (e.g. the copy on your tablet).
// Each runs once and is recorded in `meta`, so later edits you make (deleting a gift, etc.) are never undone.
import { ensureHolograms, upgradeHologramsTo3d } from '../modules/catalog/holograms.js';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ensureFounders } from '../modules/catalog/founders.js';
import { ensureUniverse } from '../modules/catalog/universe.js';
import { retireGifts } from '../modules/catalog/retire.js';
import { ensureClassic3d } from '../modules/catalog/classic3d.js';
import { RETIRED_GIFT_SKUS } from './seed-data.js';

const here = path.dirname(fileURLToPath(import.meta.url));

// SQLite can't alter a CHECK constraint or add several constrained columns in place, so a table is rebuilt
// (SQLite's documented 12-step procedure): create the new table, copy, drop, rename, verify.
function rebuildTable(db, { table, newDef, copySql, indexes = [] }) {
  const before = db.get(`SELECT COUNT(*) n FROM ${table}`).n;
  db.exec('PRAGMA foreign_keys = OFF');
  try {
    db.tx(() => {
      db.exec(newDef);
      db.exec(copySql);
      db.exec(`DROP TABLE ${table}`);
      db.exec(`ALTER TABLE ${table}_next RENAME TO ${table}`);
      for (const ix of indexes) db.exec(ix);
      const after = db.get(`SELECT COUNT(*) n FROM ${table}`).n;
      if (after !== before) throw new Error(`Row count changed during rebuild of ${table} (${before} → ${after}).`);
      const bad = db.all('PRAGMA foreign_key_check');
      if (bad.length) throw new Error(`Foreign key check failed after rebuilding ${table} (${bad.length} rows).`);
    });
  } finally {
    db.exec('PRAGMA foreign_keys = ON');
  }
  return before;
}

/** The CREATE TABLE statement for `table` from schema.sql, renamed to `${table}_next`. */
function schemaDefinition(table) {
  const sql = fs.readFileSync(path.join(here, 'schema.sql'), 'utf8');
  const m = sql.match(new RegExp(`CREATE TABLE IF NOT EXISTS ${table} \\([\\s\\S]*?\\n\\);`));
  if (!m) throw new Error(`No definition for ${table} in schema.sql`);
  return m[0].replace(`CREATE TABLE IF NOT EXISTS ${table} (`, `CREATE TABLE ${table}_next (`);
}

const MIGRATIONS = [
  {
    // Superseded by catalog:founders-v2 (kept so databases that already ran it stay consistent).
    id: 'catalog:founders-collection-v1',
    run: () => 'superseded by catalog:founders-v2',
  },
  {
    // Older databases have a CHECK on coin_transactions.type that doesn't allow 'earnings_conversion'.
    id: 'wallet:coin-types-v2',
    noTx: true,
    run(ctx) {
      const { db } = ctx;
      const def = db.get("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'coin_transactions'").sql;
      if (def.includes('earnings_conversion')) return 'already up to date';
      const newDef = def.replace(/CREATE TABLE (IF NOT EXISTS )?["`[]?coin_transactions["`\]]?/, 'CREATE TABLE coin_transactions_next')
        .replace("'refund')", "'refund','earnings_conversion')");
      if (!newDef.includes('earnings_conversion') || !newDef.includes('coin_transactions_next')) throw new Error('Unexpected coin_transactions definition; migration aborted.');
      const n = rebuildTable(db, {
        table: 'coin_transactions', newDef, copySql: 'INSERT INTO coin_transactions_next SELECT * FROM coin_transactions',
        indexes: ['CREATE INDEX IF NOT EXISTS idx_coin_tx_user ON coin_transactions(user_id, created_at)'],
      });
      return `rebuilt ledger with ${n} transaction(s)`;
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
  {
    // Creator studio: rarity "mythic" → "exclusive", status "disabled" → "archived", and the columns that link a
    // gift to its published editable project.
    id: 'catalog:gifts-v3',
    noTx: true,
    run(ctx) {
      const { db } = ctx;
      const def = db.get("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'gifts'").sql;
      if (def.includes("'exclusive'") && def.includes('creator_doc_json')) return 'already up to date';
      const cols = 'id, sku, name, description, price, rarity, category_id, artwork_url, art_json, animation_json, status, availability, stock, available_from, available_until, is_mystery, mystery_pool_json, created_by, created_at, updated_at';
      const n = rebuildTable(db, {
        table: 'gifts', newDef: schemaDefinition('gifts'),
        copySql: `INSERT INTO gifts_next (${cols}) SELECT id, sku, name, description, price,
          CASE rarity WHEN 'mythic' THEN 'exclusive' ELSE rarity END, category_id, artwork_url, art_json, animation_json,
          CASE status WHEN 'disabled' THEN 'archived' ELSE status END, availability, stock, available_from, available_until,
          is_mystery, mystery_pool_json, created_by, created_at, updated_at FROM gifts`,
        indexes: ['CREATE INDEX IF NOT EXISTS idx_gifts_category ON gifts(category_id, status)'],
      });
      return `rebuilt catalog with ${n} gift(s)`;
    },
  },
  {
    // The original six Founders gifts (Black Cat, Wolf, Grim Reaper, Shadow Lightning, Blue Flame, STAY LEGENDARY)
    // replace the placeholder founders an earlier version invented.
    id: 'catalog:founders-v2',
    run(ctx) {
      const admin = ctx.db.get("SELECT id FROM users WHERE role = 'admin' ORDER BY created_at LIMIT 1");
      const r = ensureFounders(ctx, { actorId: admin?.id ?? null });
      return `founders: ${r.created} added, ${r.updated} kept, ${r.removed} placeholder(s) removed, ${r.retired} archived`;
    },
  },
  {
    // Founder's Hologram Series: Wolf, Black Cat, Raven, Phoenix, Reaper and Dragon, preloaded and editable.
    id: 'catalog:holograms-v1',
    run(ctx) {
      const admin = ctx.db.get("SELECT id FROM users WHERE role = 'admin' ORDER BY created_at LIMIT 1");
      const r = ensureHolograms(ctx, { actorId: admin?.id ?? null });
      return `hologram series: ${r.created} added, ${r.kept} kept`;
    },
  },
  {
    // The hologram series becomes real 3D gifts. Earlier 2D designs are kept in each project's version history.
    id: 'catalog:holograms-3d-v1',
    run(ctx) {
      const r = upgradeHologramsTo3d(ctx);
      return `hologram series 3D: ${r.upgraded} upgraded, ${r.skipped} already 3D`;
    },
  },
  {
    // The expanded holographic gift universe: ten categories (renamed in place, plus Music and Entertainment),
    // seasonal and special collections, and 66 preloaded, editable 3D gifts. Existing gifts are untouched.
    id: 'catalog:universe-v1',
    run(ctx) {
      const admin = ctx.db.get("SELECT id FROM users WHERE role = 'admin' ORDER BY created_at LIMIT 1");
      const r = ensureUniverse(ctx, { actorId: admin?.id ?? null });
      return `gift universe: ${r.created} gifts added, ${r.kept} kept, ${r.renamed} categories updated, ${r.collections} collections added`;
    },
  },
  {
    // Six original flat-art demo gifts leave the catalog (archived; owners keep them, admins can restore them).
    id: 'catalog:retire-flat-v1',
    run(ctx) {
      const admin = ctx.db.get("SELECT id FROM users WHERE role = 'admin' ORDER BY created_at LIMIT 1");
      return `retired gifts: ${retireGifts(ctx, RETIRED_GIFT_SKUS, { actorId: admin?.id ?? null }).archived} archived`;
    },
  },
  {
    // The original catalog gifts had only a flat 2D badge and no editable source, so "Edit 3D" failed on them.
    // Each gets its own 3D design and artwork; gifts you already designed are kept as they are.
    id: 'catalog:classic-3d-v1',
    run(ctx) {
      const r = ensureClassic3d(ctx);
      return `original gifts in 3D: ${r.upgraded} upgraded, ${r.kept} already had a design`;
    },
  },
  {
    // Two demo accounts for the gift testing laboratory.
    id: 'testlab:accounts-v1',
    run(ctx) {
      const r = ctx.testlab.ensureAccounts();
      return r.created ? `created ${r.created} demo account(s)` : 'demo accounts present';
    },
  },
];

const done = (db, id) => !!db.get('SELECT 1 FROM meta WHERE key = ?', `migration:${id}`);
const mark = (db, id) => db.run('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)', `migration:${id}`, new Date().toISOString());

export function markMigrationsDone(ctx) { for (const m of MIGRATIONS) mark(ctx.db, m.id); }

/** Run pending migrations. Returns a list of human-readable results. */
export async function runMigrations(ctx) {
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
