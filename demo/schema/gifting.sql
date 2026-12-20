-- Gifting subsystem schema (SQLite dialect) exported from Shadow Nexus Gift Studio.
-- Foreign keys reference a host "users(id)" table, which you map to your own user table.

-- ── Gift catalog ──────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS gift_categories (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  accent      TEXT NOT NULL DEFAULT '#2ee6ff',
  icon        TEXT NOT NULL DEFAULT 'gift',
  sort_order  INTEGER NOT NULL DEFAULT 0,
  active      INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS gifts (
  id             TEXT PRIMARY KEY,
  sku            TEXT NOT NULL UNIQUE,
  name           TEXT NOT NULL,
  description    TEXT NOT NULL DEFAULT '',
  price          INTEGER NOT NULL CHECK (price >= 0),
  rarity         TEXT NOT NULL CHECK (rarity IN ('common','uncommon','rare','epic','legendary','exclusive')),
  category_id    TEXT NOT NULL REFERENCES gift_categories(id),
  artwork_url    TEXT,                 -- uploaded artwork (overrides procedural art)
  art_json       TEXT NOT NULL DEFAULT '{}', -- procedural SVG art spec (fallback artwork)
  animation_json TEXT NOT NULL DEFAULT '{}', -- legacy animation engine config
  status         TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft','published','archived')),
  availability   TEXT NOT NULL DEFAULT 'always' CHECK (availability IN ('always','limited','seasonal')),
  stock          INTEGER CHECK (stock IS NULL OR stock >= 0),
  available_from TEXT,
  available_until TEXT,
  is_mystery     INTEGER NOT NULL DEFAULT 0,
  mystery_pool_json TEXT,              -- JSON array of gift ids revealed by a mystery gift
  thumbnail_url  TEXT,                 -- rendered thumbnail of the published creator project
  creator_doc_json TEXT,               -- published snapshot of the editable project (what plays when sent)
  published_revision INTEGER,
  published_at   TEXT,
  protected      INTEGER NOT NULL DEFAULT 0, -- 1 = Founders Collection: name, SKU, price, category are preserved
  created_by     TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at     TEXT NOT NULL,
  updated_at     TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_gifts_category ON gifts(category_id, status);

-- ── Shadow Coin wallet (simulated currency — no real money) ────────────
CREATE TABLE IF NOT EXISTS wallets (
  user_id         TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  balance         INTEGER NOT NULL DEFAULT 0 CHECK (balance >= 0),
  lifetime_earned INTEGER NOT NULL DEFAULT 0,
  lifetime_spent  INTEGER NOT NULL DEFAULT 0,
  updated_at      TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS coin_transactions (
  id              TEXT PRIMARY KEY,
  user_id         TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type            TEXT NOT NULL CHECK (type IN ('starting_balance','daily_reward','promo_reward','gift_purchase','admin_grant','admin_deduct','refund','earnings_conversion')),
  amount          INTEGER NOT NULL CHECK (amount <> 0),
  balance_after   INTEGER NOT NULL CHECK (balance_after >= 0),
  idempotency_key TEXT NOT NULL UNIQUE,  -- prevents duplicate transactions
  reference_type  TEXT,
  reference_id    TEXT,
  description     TEXT NOT NULL DEFAULT '',
  created_at      TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_coin_tx_user ON coin_transactions(user_id, created_at);

CREATE TABLE IF NOT EXISTS promo_codes (
  code            TEXT PRIMARY KEY COLLATE NOCASE,
  amount          INTEGER NOT NULL CHECK (amount > 0),
  description     TEXT NOT NULL DEFAULT '',
  max_redemptions INTEGER,
  redemptions     INTEGER NOT NULL DEFAULT 0,
  active          INTEGER NOT NULL DEFAULT 1,
  expires_at      TEXT,
  created_at      TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS promo_redemptions (
  code       TEXT NOT NULL REFERENCES promo_codes(code) ON DELETE CASCADE,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  PRIMARY KEY (code, user_id)
);

-- ── Gifting ───────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS gift_transactions (
  id                  TEXT PRIMARY KEY,
  gift_id             TEXT NOT NULL REFERENCES gifts(id),
  revealed_gift_id    TEXT REFERENCES gifts(id),   -- for mystery gifts
  sender_id           TEXT NOT NULL REFERENCES users(id),
  recipient_id        TEXT NOT NULL REFERENCES users(id),
  price_paid          INTEGER NOT NULL CHECK (price_paid >= 0),
  message             TEXT NOT NULL DEFAULT '',
  context_type        TEXT NOT NULL CHECK (context_type IN ('profile','post','message','shop','lab')),
  context_id          TEXT,
  coin_transaction_id TEXT REFERENCES coin_transactions(id),
  idempotency_key     TEXT NOT NULL UNIQUE,
  is_test             INTEGER NOT NULL DEFAULT 0,
  created_at          TEXT NOT NULL,
  CHECK (sender_id <> recipient_id)
);

CREATE INDEX IF NOT EXISTS idx_gift_tx_recipient ON gift_transactions(recipient_id, created_at);

CREATE INDEX IF NOT EXISTS idx_gift_tx_sender ON gift_transactions(sender_id, created_at);

CREATE INDEX IF NOT EXISTS idx_gift_tx_context ON gift_transactions(context_type, context_id);

CREATE TABLE IF NOT EXISTS inventory_items (
  id                  TEXT PRIMARY KEY,
  owner_id            TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  gift_id             TEXT NOT NULL REFERENCES gifts(id),
  gift_transaction_id TEXT NOT NULL UNIQUE REFERENCES gift_transactions(id),
  favorite            INTEGER NOT NULL DEFAULT 0,
  displayed           INTEGER NOT NULL DEFAULT 0,
  received_at         TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_inventory_owner ON inventory_items(owner_id, received_at);

CREATE TABLE IF NOT EXISTS user_achievements (
  user_id        TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  achievement_id TEXT NOT NULL,
  unlocked_at    TEXT NOT NULL,
  PRIMARY KEY (user_id, achievement_id)
);
