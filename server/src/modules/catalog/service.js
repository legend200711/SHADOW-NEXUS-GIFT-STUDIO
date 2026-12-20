import { hologramBySku } from '../../../../shared/holograms.js';
import { universeBySku } from '../../../../shared/gift-universe.js';
import { CLASSIC_3D } from '../../../../shared/classic3d.js';
import { newId, now } from '../../core/ids.js';
import { badRequest, conflict, notFound } from '../../core/errors.js';
import { str, int, oneOf } from '../../core/validate.js';
import { RARITIES, RARITY_META, normalizeRarity } from '../../../../shared/rarity.js';
import { normalizeArt } from '../../../../shared/gift-art.js';
import { normalizeAnimation } from '../../../../shared/animation-schema.js';

export const STATUSES = ['draft', 'published', 'archived'];
const PROTECTED_FIELDS = { name: 'name', sku: 'sku', price: 'price', category_id: 'category' };
const AVAIL = ['always', 'limited', 'seasonal'];
const MMDD = /^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$/;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const mmddLabel = (d) => `${MONTHS[Number(d.slice(0, 2)) - 1]} ${Number(d.slice(3))}`;
/** Is today (MM-DD) inside a yearly window? Windows may wrap the new year (12-01 → 02-28). */
export function inSeason(start, end, today = new Date().toISOString().slice(5, 10)) {
  if (!start || !end) return true;
  return start <= end ? today >= start && today <= end : today >= start || today <= end;
}
const isTemplateSku = (sku) => !!(hologramBySku(sku) || universeBySku(sku) || CLASSIC_3D[sku]);

export function makeCatalog(ctx) {
  const { db } = ctx;

  function availabilityOf(g) {
    if (g.status !== 'published') return { purchasable: false, reason: g.status === 'draft' ? 'Not yet published' : 'Archived' };
    const t = now();
    if (g.available_from && g.available_from > t) return { purchasable: false, reason: 'Coming soon' };
    if (g.available_until && g.available_until < t) return { purchasable: false, reason: 'No longer available' };
    if (g.availability === 'limited' && g.stock !== null && g.stock <= 0) return { purchasable: false, reason: 'Sold out' };
    if (g.availability === 'seasonal' && !g.available_from && !g.available_until) {
      // Seasonal gifts follow their collections' yearly windows (e.g. Halloween: Oct 1 – Nov 2).
      const seasons = db.all("SELECT c.name, c.season_start s, c.season_end e FROM gift_collections gc JOIN collections c ON c.id = gc.collection_id WHERE gc.gift_id = ? AND c.active = 1 AND c.season_start IS NOT NULL AND c.season_end IS NOT NULL", g.id);
      if (seasons.length && !seasons.some((x) => inSeason(x.s, x.e))) return { purchasable: false, reason: `Out of season — returns ${mmddLabel(seasons[0].s)} (${seasons[0].name})` };
    }
    return { purchasable: true, reason: null };
  }

  const artUrl = (g) => g.thumbnail_url || g.artwork_url || `/art/gift/${g.id}.svg?v=${encodeURIComponent(g.updated_at)}`;
  const projectOf = (giftId) => db.get('SELECT id, owner_id, revision, updated_at FROM projects WHERE gift_id = ?', giftId);

  const collectionsOf = (giftId) => db.all('SELECT c.id, c.name, c.accent FROM gift_collections gc JOIN collections c ON c.id = gc.collection_id WHERE gc.gift_id = ? ORDER BY c.sort_order, c.name', giftId);

  function view(g, { admin = false } = {}) {
    const cat = db.get('SELECT id, name, accent FROM gift_categories WHERE id = ?', g.category_id);
    const a = availabilityOf(g);
    const out = {
      id: g.id, sku: g.sku, name: g.name, description: g.description, price: g.price,
      rarity: normalizeRarity(g.rarity), rarityLabel: RARITY_META[normalizeRarity(g.rarity)].label,
      category: cat, artworkUrl: artUrl(g), hasCustomArtwork: !!(g.artwork_url || g.thumbnail_url), thumbnailUrl: g.thumbnail_url ?? null,
      projectId: projectOf(g.id)?.id ?? null, hasCreatorDoc: !!g.creator_doc_json, publishedRevision: g.published_revision ?? null,
      publishedAt: g.published_at ?? null, protected: !!g.protected, template: isTemplateSku(g.sku) ? g.sku : null, collections: collectionsOf(g.id),
      art: JSON.parse(g.art_json), animation: normalizeAnimation(g.animation_json),
      status: g.status, availability: g.availability, stock: g.stock,
      availableFrom: g.available_from, availableUntil: g.available_until,
      isMystery: !!g.is_mystery, purchasable: a.purchasable, unavailableReason: a.reason,
      updatedAt: g.updated_at,
    };
    if (admin) {
      out.mysteryPool = g.mystery_pool_json ? JSON.parse(g.mystery_pool_json) : [];
      out.createdAt = g.created_at;
      out.stats = db.get('SELECT COUNT(*) AS sent, COALESCE(SUM(price_paid),0) AS revenue FROM gift_transactions WHERE gift_id = ? AND is_test = 0', g.id);
    }
    return out;
  }

  const row = (id) => db.get('SELECT * FROM gifts WHERE id = ? OR sku = ?', id, id);

  function parseInput(input, existing) {
    const out = {};
    const has = (k) => k in input;
    if (!existing || has('name')) out.name = str(input.name, 'Name', { min: 2, max: 60 });
    if (!existing || has('description')) out.description = str(input.description ?? '', 'Description', { max: 400 });
    if (!existing || has('price')) out.price = int(input.price, 'Price', { min: 0, max: 1_000_000 });
    if (!existing || has('rarity')) out.rarity = oneOf(input.rarity, 'Rarity', RARITIES);
    if (!existing || has('categoryId')) {
      out.category_id = str(input.categoryId, 'Category', { min: 1 });
      if (!db.get('SELECT 1 FROM gift_categories WHERE id = ?', out.category_id)) throw badRequest('Unknown category.');
    }
    if (has('sku')) out.sku = str(input.sku, 'SKU', { min: 3, max: 60, pattern: /^[a-z0-9-]+$/ });
    if (has('status')) out.status = oneOf(input.status, 'Status', STATUSES);
    if (has('availability')) out.availability = oneOf(input.availability, 'Availability', AVAIL);
    if (has('stock')) out.stock = input.stock === null || input.stock === '' ? null : int(input.stock, 'Stock', { min: 0, max: 1_000_000 });
    if (has('availableFrom')) out.available_from = input.availableFrom || null;
    if (has('availableUntil')) out.available_until = input.availableUntil || null;
    if (has('artworkUrl')) out.artwork_url = input.artworkUrl ? str(input.artworkUrl, 'Artwork', { max: 300, pattern: /^\/(uploads|art|assets|img\/gifts3d)\// }) : null;
    if (has('thumbnailUrl')) out.thumbnail_url = input.thumbnailUrl ? str(input.thumbnailUrl, 'Thumbnail', { max: 300, pattern: /^\/(assets\/|img\/(holograms(3d)?|gifts3d)\/)/ }) : null;
    if (has('art')) out.art_json = JSON.stringify(normalizeArt(input.art));
    if (has('animation')) out.animation_json = JSON.stringify(normalizeAnimation(input.animation));
    if (has('isMystery')) out.is_mystery = input.isMystery ? 1 : 0;
    if (has('mysteryPool')) {
      const pool = Array.isArray(input.mysteryPool) ? input.mysteryPool.filter((id) => db.get('SELECT 1 FROM gifts WHERE id = ?', id)) : [];
      out.mystery_pool_json = JSON.stringify(pool);
    }
    for (const k of ['available_from', 'available_until']) if (out[k] && Number.isNaN(Date.parse(out[k]))) throw badRequest('Invalid date.');
    if (existing?.protected) {
      // Founders Collection: the original identity is preserved; artwork and animation can still be upgraded.
      for (const [col, label] of Object.entries(PROTECTED_FIELDS)) {
        if (col in out && out[col] !== existing[col]) throw badRequest(`${existing.name} is part of the Founders Collection: its ${label} is preserved and can't be changed.`);
      }
    }
    return out;
  }

  const api = {
    view,
    availabilityOf,
    row,
    summary(id) {
      const g = row(id);
      return g ? { id: g.id, name: g.name, rarity: normalizeRarity(g.rarity), price: g.price, status: g.status, artworkUrl: artUrl(g), animation: normalizeAnimation(g.animation_json), isMystery: !!g.is_mystery, hasCreatorDoc: !!g.creator_doc_json, publishedRevision: g.published_revision ?? null, protected: !!g.protected } : null;
    },

    /** The published creator-project snapshot of a gift (what plays when it is sent), or null. */
    creatorDoc(id) {
      const g = row(id);
      return g?.creator_doc_json ? JSON.parse(g.creator_doc_json) : null;
    },

    categories({ includeInactive = false } = {}) {
      return db.all(`SELECT c.*, (SELECT COUNT(*) FROM gifts g WHERE g.category_id = c.id AND g.status = 'published') AS gift_count
        FROM gift_categories c ${includeInactive ? '' : 'WHERE active = 1'} ORDER BY sort_order, name`)
        .map((c) => ({ id: c.id, name: c.name, description: c.description, accent: c.accent, icon: c.icon, sortOrder: c.sort_order, active: !!c.active, giftCount: c.gift_count }));
    },

    list({ category, collection, rarity, q, sort = 'featured', includeAll = false, status } = {}) {
      const where = [];
      const p = [];
      if (!includeAll) where.push("g.status = 'published'", '(SELECT active FROM gift_categories WHERE id = g.category_id) = 1');
      if (status) { where.push('g.status = ?'); p.push(status); }
      if (category) { where.push('g.category_id = ?'); p.push(category); }
      if (collection) { where.push('g.id IN (SELECT gift_id FROM gift_collections WHERE collection_id = ?)'); p.push(collection); }
      if (rarity) { where.push('g.rarity = ?'); p.push(rarity); }
      if (q) { where.push('(g.name LIKE ? OR g.description LIKE ?)'); p.push(`%${q}%`, `%${q}%`); }
      const order = {
        featured: "(SELECT sort_order FROM gift_categories WHERE id = g.category_id), g.price",
        'price-asc': 'g.price ASC', 'price-desc': 'g.price DESC', newest: 'g.created_at DESC', name: 'g.name ASC',
        rarity: "CASE g.rarity WHEN 'exclusive' THEN 0 WHEN 'legendary' THEN 1 WHEN 'epic' THEN 2 WHEN 'rare' THEN 3 WHEN 'uncommon' THEN 4 ELSE 5 END, g.price DESC",
        popular: '(SELECT COUNT(*) FROM gift_transactions WHERE gift_id = g.id) DESC',
      }[sort] ?? 'g.price';
      return db.all(`SELECT g.* FROM gifts g ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY ${order}`, ...p).map((g) => view(g, { admin: includeAll }));
    },

    get(id, { admin = false } = {}) {
      const g = row(id);
      if (!g || (!admin && g.status !== 'published')) throw notFound('Gift');
      return view(g, { admin });
    },

    create(actorId, input) {
      const f = parseInput(input, null);
      const id = newId('gft');
      const sku = f.sku ?? `${f.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}-${id.slice(-4)}`;
      if (db.get('SELECT 1 FROM gifts WHERE sku = ?', sku)) throw conflict('SKU already exists.');
      const t = input.createdAt ?? now();
      db.run(`INSERT INTO gifts (id, sku, name, description, price, rarity, category_id, artwork_url, art_json, animation_json, status, availability, stock,
              available_from, available_until, is_mystery, mystery_pool_json, created_by, created_at, updated_at)
              VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        id, sku, f.name, f.description, f.price, f.rarity, f.category_id, f.artwork_url ?? null,
        f.art_json ?? JSON.stringify(normalizeArt({})), f.animation_json ?? JSON.stringify(normalizeAnimation({})),
        f.status ?? 'draft', f.availability ?? 'always', f.stock ?? null, f.available_from ?? null, f.available_until ?? null,
        f.is_mystery ?? 0, f.mystery_pool_json ?? null, actorId, t, t);
      ctx.activity.log(actorId, 'gift.create', 'gift', id, { name: f.name });
      return view(row(id), { admin: true });
    },

    update(actorId, id, input) {
      const g = row(id);
      if (!g) throw notFound('Gift');
      const f = parseInput(input, g);
      if (f.sku && f.sku !== g.sku && db.get('SELECT 1 FROM gifts WHERE sku = ?', f.sku)) throw conflict('SKU already exists.');
      const keys = Object.keys(f);
      if (keys.length) {
        db.run(`UPDATE gifts SET ${keys.map((k) => `${k} = ?`).join(', ')}, updated_at = ? WHERE id = ?`, ...keys.map((k) => f[k]), now(), g.id);
        const details = { fields: keys };
        if ('price' in f && f.price !== g.price) details.price = { from: g.price, to: f.price };
        if ('status' in f && f.status !== g.status) details.status = { from: g.status, to: f.status };
        ctx.activity.log(actorId, 'gift.update', 'gift', g.id, details);
      }
      return view(row(g.id), { admin: true });
    },

    remove(actorId, id) {
      const g = row(id);
      if (!g) throw notFound('Gift');
      if (g.protected) throw badRequest(`${g.name} is part of the Founders Collection: it can be archived but not deleted.`);
      const used = db.get('SELECT COUNT(*) n FROM gift_transactions WHERE gift_id = ? OR revealed_gift_id = ?', g.id, g.id).n;
      if (used) {
        db.run("UPDATE gifts SET status = 'archived', updated_at = ? WHERE id = ?", now(), g.id);
        ctx.activity.log(actorId, 'gift.archive', 'gift', g.id, { reason: 'has transactions; archived instead of deleted' });
        return { deleted: false, archived: true };
      }
      db.run('DELETE FROM gifts WHERE id = ?', g.id);
      ctx.activity.log(actorId, 'gift.delete', 'gift', g.id, { name: g.name });
      return { deleted: true };
    },

    /** Copy a gift (its published creator document, artwork, collections) into a new draft: a variation to edit. */
    duplicate(actorId, id, input = {}) {
      const g = row(id);
      if (!g) throw notFound('Gift');
      const name = str(input.name || `${g.name} (variation)`.slice(0, 60), 'Name', { min: 2, max: 60 });
      const categoryId = input.categoryId ?? (g.protected ? 'creations' : g.category_id);
      const copy = api.create(actorId, {
        name, description: g.description, price: input.price ?? g.price, rarity: g.rarity, categoryId, status: 'draft',
        art: JSON.parse(g.art_json), animation: JSON.parse(g.animation_json), availability: g.availability,
      });
      db.run('UPDATE gifts SET creator_doc_json = ?, thumbnail_url = ?, artwork_url = ?, published_revision = ?, published_at = ? WHERE id = ?',
        g.creator_doc_json, g.thumbnail_url, g.artwork_url, g.creator_doc_json ? 0 : null, g.creator_doc_json ? now() : null, copy.id);
      db.run('INSERT OR IGNORE INTO gift_collections (gift_id, collection_id, sort_order) SELECT ?, collection_id, sort_order FROM gift_collections WHERE gift_id = ?', copy.id, g.id);
      ctx.activity.log(actorId, 'gift.duplicate', 'gift', copy.id, { from: g.id });
      return view(row(copy.id), { admin: true });
    },

    // Collections (admin): group gifts across categories, with an optional yearly season window.
    collections({ includeInactive = false } = {}) {
      return db.all(`SELECT c.*, (SELECT COUNT(*) FROM gift_collections gc JOIN gifts g ON g.id = gc.gift_id WHERE gc.collection_id = c.id AND g.status = 'published') AS gift_count,
          (SELECT COUNT(*) FROM gift_collections gc WHERE gc.collection_id = c.id) AS total_count
        FROM collections c ${includeInactive ? '' : 'WHERE active = 1'} ORDER BY sort_order, name`)
        .map((c) => ({ id: c.id, name: c.name, description: c.description, accent: c.accent, icon: c.icon, season: c.season_start && c.season_end ? { start: c.season_start, end: c.season_end, label: `${mmddLabel(c.season_start)} – ${mmddLabel(c.season_end)}` } : null,
          inSeason: inSeason(c.season_start, c.season_end), sortOrder: c.sort_order, active: !!c.active, giftCount: c.gift_count, totalCount: c.total_count }));
    },

    saveCollection(actorId, input, id = null) {
      const name = str(input.name, 'Name', { min: 2, max: 40 });
      const description = str(input.description ?? '', 'Description', { max: 200 });
      const accent = str(input.accent ?? '#2ee6ff', 'Accent', { pattern: /^#[0-9a-fA-F]{3,8}$/ });
      const icon = str(input.icon ?? 'gift', 'Icon', { max: 30 });
      const sortOrder = int(input.sortOrder ?? 100, 'Sort order', { min: 0, max: 10000 });
      const active = input.active === undefined ? 1 : (input.active ? 1 : 0);
      const season = input.season ?? null;
      let s0 = null, s1 = null;
      if (season && (season.start || season.end)) {
        if (!MMDD.test(season.start ?? '') || !MMDD.test(season.end ?? '')) throw badRequest('Season dates must be MM-DD (for example 10-01).');
        [s0, s1] = [season.start, season.end];
      }
      const t = now();
      if (id) {
        if (!db.get('SELECT 1 FROM collections WHERE id = ?', id)) throw notFound('Collection');
        db.run('UPDATE collections SET name=?, description=?, accent=?, icon=?, season_start=?, season_end=?, sort_order=?, active=?, updated_at=? WHERE id=?', name, description, accent, icon, s0, s1, sortOrder, active, t, id);
        ctx.activity.log(actorId, 'collection.update', 'collection', id);
      } else {
        id = input.id ? str(input.id, 'Id', { min: 2, max: 40, pattern: /^[a-z0-9-]+$/ }) : name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
        if (!id || id.length < 2) throw badRequest('Choose a collection name with letters or numbers.');
        if (db.get('SELECT 1 FROM collections WHERE id = ?', id)) throw conflict('Collection already exists.');
        db.run('INSERT INTO collections (id, name, description, accent, icon, season_start, season_end, sort_order, active, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)', id, name, description, accent, icon, s0, s1, sortOrder, active, t, t);
        ctx.activity.log(actorId, 'collection.create', 'collection', id);
      }
      return api.collections({ includeInactive: true }).find((c) => c.id === id);
    },

    /** Add (or remove) gifts to a collection. */
    collectionGifts(actorId, collectionId, { add = [], remove = [] } = {}) {
      if (!db.get('SELECT 1 FROM collections WHERE id = ?', collectionId)) throw notFound('Collection');
      if (!Array.isArray(add) || !Array.isArray(remove) || add.length + remove.length > 500) throw badRequest('Give lists of gift ids to add or remove.');
      db.tx(() => {
        for (const gid of add) { const g = row(gid); if (!g) throw notFound('Gift'); db.run('INSERT OR IGNORE INTO gift_collections (gift_id, collection_id) VALUES (?,?)', g.id, collectionId); }
        for (const gid of remove) { const g = row(gid); if (g) db.run('DELETE FROM gift_collections WHERE gift_id = ? AND collection_id = ?', g.id, collectionId); }
      });
      if (add.length || remove.length) ctx.activity.log(actorId, 'collection.gifts', 'collection', collectionId, { added: add.length, removed: remove.length });
      return api.collections({ includeInactive: true }).find((c) => c.id === collectionId);
    },

    /** Replace the set of collections a gift belongs to. */
    setGiftCollections(actorId, giftId, ids) {
      const g = row(giftId);
      if (!g) throw notFound('Gift');
      if (!Array.isArray(ids) || ids.length > 50) throw badRequest('Give a list of collection ids.');
      for (const c of ids) if (!db.get('SELECT 1 FROM collections WHERE id = ?', c)) throw badRequest(`Unknown collection: ${c}`);
      db.tx(() => {
        db.run('DELETE FROM gift_collections WHERE gift_id = ?', g.id);
        for (const c of new Set(ids)) db.run('INSERT INTO gift_collections (gift_id, collection_id) VALUES (?,?)', g.id, c);
      });
      ctx.activity.log(actorId, 'gift.collections', 'gift', g.id, { collections: ids });
      return view(row(g.id), { admin: true });
    },

    // Category management (admin)
    saveCategory(actorId, input, id = null) {
      const name = str(input.name, 'Name', { min: 2, max: 40 });
      const description = str(input.description ?? '', 'Description', { max: 200 });
      const accent = str(input.accent ?? '#2ee6ff', 'Accent', { pattern: /^#[0-9a-fA-F]{3,8}$/ });
      const icon = str(input.icon ?? 'giftbox', 'Icon', { max: 30 });
      const sortOrder = int(input.sortOrder ?? 100, 'Sort order', { min: 0, max: 10000 });
      const active = input.active === undefined ? 1 : (input.active ? 1 : 0);
      if (id) {
        if (!db.get('SELECT 1 FROM gift_categories WHERE id = ?', id)) throw notFound('Category');
        db.run('UPDATE gift_categories SET name=?, description=?, accent=?, icon=?, sort_order=?, active=? WHERE id=?', name, description, accent, icon, sortOrder, active, id);
        ctx.activity.log(actorId, 'category.update', 'category', id);
      } else {
        id = input.id ? str(input.id, 'Id', { min: 2, max: 40, pattern: /^[a-z0-9-]+$/ }) : name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
        if (db.get('SELECT 1 FROM gift_categories WHERE id = ?', id)) throw conflict('Category already exists.');
        db.run('INSERT INTO gift_categories (id, name, description, accent, icon, sort_order, active) VALUES (?,?,?,?,?,?,?)', id, name, description, accent, icon, sortOrder, active);
        ctx.activity.log(actorId, 'category.create', 'category', id);
      }
      return api.categories({ includeInactive: true }).find((c) => c.id === id);
    },
  };
  return api;
}
