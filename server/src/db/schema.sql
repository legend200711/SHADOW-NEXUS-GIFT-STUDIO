-- Shadow Nexus Gift Studio — local development schema (SQLite).
-- Independent from any production database.
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT);

-- ── Authentication & users ────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS users (
  id            TEXT PRIMARY KEY,
  username      TEXT NOT NULL UNIQUE COLLATE NOCASE,
  email         TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  display_name  TEXT NOT NULL,
  bio           TEXT NOT NULL DEFAULT '',
  location      TEXT NOT NULL DEFAULT '',
  website       TEXT NOT NULL DEFAULT '',
  avatar_url    TEXT,
  cover_url     TEXT,
  role          TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('member','designer','moderator','admin')),
  status        TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended')),
  is_test       INTEGER NOT NULL DEFAULT 1,
  settings_json TEXT NOT NULL DEFAULT '{}',
  created_at    TEXT NOT NULL,
  last_seen_at  TEXT
);

CREATE TABLE IF NOT EXISTS sessions (
  token      TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

-- ── Social graph & content ────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS follows (
  follower_id  TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  following_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at   TEXT NOT NULL,
  PRIMARY KEY (follower_id, following_id),
  CHECK (follower_id <> following_id)
);

CREATE TABLE IF NOT EXISTS posts (
  id            TEXT PRIMARY KEY,
  author_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body          TEXT NOT NULL DEFAULT '',
  image_url     TEXT,
  hidden        INTEGER NOT NULL DEFAULT 0,
  hidden_reason TEXT,
  created_at    TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_posts_author ON posts(author_id, created_at);

CREATE TABLE IF NOT EXISTS post_likes (
  post_id    TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  PRIMARY KEY (post_id, user_id)
);

CREATE TABLE IF NOT EXISTS comments (
  id         TEXT PRIMARY KEY,
  post_id    TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  author_id  TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body       TEXT NOT NULL,
  hidden     INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_comments_post ON comments(post_id, created_at);

CREATE TABLE IF NOT EXISTS messages (
  id                  TEXT PRIMARY KEY,
  sender_id           TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  recipient_id        TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body                TEXT NOT NULL DEFAULT '',
  gift_transaction_id TEXT REFERENCES gift_transactions(id),
  created_at          TEXT NOT NULL,
  read_at             TEXT
);
CREATE INDEX IF NOT EXISTS idx_messages_pair ON messages(sender_id, recipient_id, created_at);

CREATE TABLE IF NOT EXISTS notifications (
  id          TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type        TEXT NOT NULL,
  actor_id    TEXT REFERENCES users(id) ON DELETE SET NULL,
  entity_type TEXT,
  entity_id   TEXT,
  data_json   TEXT NOT NULL DEFAULT '{}',
  is_test     INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL,
  read_at     TEXT
);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, created_at);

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

-- Collections group gifts across categories (Halloween, VIP Legendary, ...). A gift can be in many.
-- season_start/season_end: recurring yearly window as MM-DD (NULL = all year). Gifts whose availability is
-- 'seasonal' (and that have no explicit dates) can be bought only while one of their collections is in season.
CREATE TABLE IF NOT EXISTS collections (
  id           TEXT PRIMARY KEY,
  name         TEXT NOT NULL,
  description  TEXT NOT NULL DEFAULT '',
  accent       TEXT NOT NULL DEFAULT '#2ee6ff',
  icon         TEXT NOT NULL DEFAULT 'gift',
  season_start TEXT,
  season_end   TEXT,
  sort_order   INTEGER NOT NULL DEFAULT 100,
  active       INTEGER NOT NULL DEFAULT 1,
  created_at   TEXT NOT NULL,
  updated_at   TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS gift_collections (
  gift_id       TEXT NOT NULL REFERENCES gifts(id) ON DELETE CASCADE,
  collection_id TEXT NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
  sort_order    INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (gift_id, collection_id)
);
CREATE INDEX IF NOT EXISTS idx_gift_collections_c ON gift_collections(collection_id);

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

-- ── Administration ────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS activity_logs (
  id          TEXT PRIMARY KEY,
  actor_id    TEXT REFERENCES users(id) ON DELETE SET NULL,
  action      TEXT NOT NULL,
  entity_type TEXT,
  entity_id   TEXT,
  details_json TEXT NOT NULL DEFAULT '{}',
  created_at  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_activity_created ON activity_logs(created_at);

CREATE TABLE IF NOT EXISTS moderation_reports (
  id          TEXT PRIMARY KEY,
  reporter_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  entity_type TEXT NOT NULL CHECK (entity_type IN ('post','comment','user','message')),
  entity_id   TEXT NOT NULL,
  reason      TEXT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','resolved','dismissed')),
  resolution  TEXT,
  resolved_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at  TEXT NOT NULL,
  resolved_at TEXT
);

-- ── Trusted devices (DEVICE_LOCK) ────────────────────────────────────
CREATE TABLE IF NOT EXISTS trusted_devices (
  id            TEXT PRIMARY KEY,
  token_hash    TEXT NOT NULL UNIQUE,
  label         TEXT NOT NULL DEFAULT '',
  user_agent    TEXT NOT NULL DEFAULT '',
  created_at    TEXT NOT NULL,
  last_seen_at  TEXT NOT NULL
);

-- ── Creator earnings (SIMULATED) ─────────────────────────────────────
-- Recipients earn a share of every gift they receive. Ledger: +gift rows, -conversion rows.
CREATE TABLE IF NOT EXISTS creator_earnings (
  id                  TEXT PRIMARY KEY,
  user_id             TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type                TEXT NOT NULL CHECK (type IN ('gift','conversion')),
  amount              INTEGER NOT NULL CHECK (amount <> 0),
  gross               INTEGER NOT NULL DEFAULT 0,      -- gift price the share was taken from
  share               REAL NOT NULL DEFAULT 0,
  gift_transaction_id TEXT UNIQUE REFERENCES gift_transactions(id) ON DELETE CASCADE, -- one earning per gift
  sender_id           TEXT,
  gift_id             TEXT,
  idempotency_key     TEXT NOT NULL UNIQUE,
  created_at          TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_earnings_user ON creator_earnings(user_id, created_at);

-- ── Creator studio ──────────────────────────────────────────────────
-- Artwork files are content-addressed and immutable: an upload is never modified or overwritten.
-- Edits (background removal, painting) create NEW derived assets that point back via source_id.
CREATE TABLE IF NOT EXISTS assets (
  id          TEXT PRIMARY KEY,
  owner_id    TEXT REFERENCES users(id) ON DELETE SET NULL,
  kind        TEXT NOT NULL CHECK (kind IN ('original','layer','thumbnail','render')),
  name        TEXT NOT NULL DEFAULT '',
  mime        TEXT NOT NULL,
  ext         TEXT NOT NULL,
  width       INTEGER NOT NULL,
  height      INTEGER NOT NULL,
  frames      INTEGER NOT NULL DEFAULT 1,
  bytes       INTEGER NOT NULL,
  sha256      TEXT NOT NULL,
  file        TEXT NOT NULL,
  source_id   TEXT REFERENCES assets(id) ON DELETE SET NULL,
  preview_id  TEXT REFERENCES assets(id) ON DELETE SET NULL,
  archived    INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_assets_owner ON assets(owner_id, kind, created_at);
CREATE INDEX IF NOT EXISTS idx_assets_sha ON assets(sha256, owner_id, kind);

CREATE TABLE IF NOT EXISTS projects (
  id                 TEXT PRIMARY KEY,
  owner_id           TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  gift_id            TEXT UNIQUE REFERENCES gifts(id) ON DELETE SET NULL,
  name               TEXT NOT NULL,
  doc_json           TEXT NOT NULL,
  revision           INTEGER NOT NULL DEFAULT 1,
  thumbnail_asset_id TEXT REFERENCES assets(id) ON DELETE SET NULL,
  created_at         TEXT NOT NULL,
  updated_at         TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_projects_owner ON projects(owner_id, updated_at);

CREATE TABLE IF NOT EXISTS project_versions (
  id          TEXT PRIMARY KEY,
  project_id  TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  revision    INTEGER NOT NULL,
  kind        TEXT NOT NULL DEFAULT 'auto' CHECK (kind IN ('auto','manual','publish','restore','import','created')),
  label       TEXT NOT NULL DEFAULT '',
  doc_json    TEXT NOT NULL,
  created_by  TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_versions_project ON project_versions(project_id, created_at);

-- Reusable effect settings saved to the effects library.
CREATE TABLE IF NOT EXISTS effect_presets (
  id          TEXT PRIMARY KEY,
  owner_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  type        TEXT NOT NULL,
  config_json TEXT NOT NULL,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_presets_owner ON effect_presets(owner_id, updated_at);
