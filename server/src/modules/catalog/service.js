import { hologramBySku } from '../../../../shared/holograms.js';
import { newId, now } from '../../core/ids.js';
import { badRequest, conflict, notFound } from '../../core/errors.js';
import { str, int, oneOf } from '../../core/validate.js';
import { RARITIES, RARITY_META, normalizeRarity } from '../../../../shared/rarity.js';
import { normalizeArt } from '../../../../shared/gift-art.js';
import { normalizeAnimation } from '../../../../shared/animation-schema.js';

export const STATUSES = ['draft', 'published', 'archived'];
const PROTECTED_FIELDS = { name: 'name', sku: 'sku', price: 'price', category_id: 'category' };
const AVAIL = ['always', 'limited', 'seasonal'];

export function makeCatalog(ctx) {
  const { db } = ctx;

  function availabilityOf(g) {
    if (g.status !== 'published') return { purchasable: false, reason: g.status === 'draft' ? 'Not yet published' : 'Archived' };
    const t = now();
    if (g.available_from && g.available_from > t) return { purchasable: false, reason: 'Coming soon' };
    if (g.available_until && g.available_until < t) return { purchasable: false, reason: 'No longer available' };
    if (g.availability === 'limited' && g.stock !== null && g.stock <= 0) return { purchasable: false, reason: 'Sold out' };
    return { purchasable: true, reason: null };
  }

  const artUrl = (g) => g.thumbnail_url || g.artwork_url || `/art/gift/${g.id}.svg?v=${encodeURIComponent(g.updated_at)}`;
  const projectOf = (giftId) => db.get('SELECT id, owner_id, revision, updated_at FROM projects WHERE gift_id = ?', giftId);

  function view(g, { admin = false } = {}) {
    const cat = db.get('SELECT id, name, accent FROM gift_categories WHERE id = ?', g.category_id);
    const a = availabilityOf(g);
    const out = {
      id: g.id, sku: g.sku, name: g.name, description: g.description, price: g.price,
      rarity: normalizeRarity(g.rarity), rarityLabel: RARITY_META[normalizeRarity(g.rarity)].label,
      category: cat, artworkUrl: artUrl(g), hasCustomArtwork: !!(g.artwork_url || g.thumbnail_url), thumbnailUrl: g.thumbnail_url ?? null,
      projectId: projectOf(g.id)?.id ?? null, hasCreatorDoc: !!g.creator_doc_json, publishedRevision: g.published_revision ?? null,
      publishedAt: g.published_at ?? null, protected: !!g.protected, template: hologramBySku(g.sku) ? g.sku : null,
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
    if (has('artworkUrl')) out.artwork_url = input.artworkUrl ? str(input.artworkUrl, 'Artwork', { max: 300, pattern: /^\/(uploads|art|assets)\// }) : null;
    if (has('thumbnailUrl')) out.thumbnail_url = input.thumbnailUrl ? str(input.thumbnailUrl, 'Thumbnail', { max: 300, pattern: /^\/(assets\/|img\/holograms(3d)?\/)/ }) : null;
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

    list({ category, rarity, q, sort = 'featured', includeAll = false, status } = {}) {
      const where = [];
      const p = [];
      if (!includeAll) where.push("g.status = 'published'", '(SELECT active FROM gift_categories WHERE id = g.category_id) = 1');
      if (status) { where.push('g.status = ?'); p.push(status); }
      if (category) { where.push('g.category_id = ?'); p.push(category); }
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
