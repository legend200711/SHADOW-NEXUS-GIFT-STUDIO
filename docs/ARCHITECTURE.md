# Architecture

```
shadow-nexus-gift-studio/
├── server/                  Backend (Node 22, Express, node:sqlite)
│   ├── index.js             startServer(): config → DB → seed → HTTP
│   └── src/
│       ├── config.js        .env loader + defaults (independent of any other project)
│       ├── app.js           createContext() wires services; createApp() mounts routes
│       ├── core/            errors, validation, ids, activity log, realtime (SSE) hub
│       ├── db/              schema.sql, connection (transactions), seed + seed-data
│       ├── auth/            passwords (scrypt), sessions, roles & permissions, middleware
│       └── modules/
│           ├── users/          profiles, settings, follows, presence
│           ├── social/         posts, likes, comments, reports
│           ├── messages/       direct messages
│           ├── notifications/  creation, preference gating, realtime push
│           ├── catalog/        gift categories & gifts, availability, procedural art routes
│           ├── gifting/        send pipeline, mystery boxes, delivery payloads, history
│           ├── wallet/         simulated coin ledger, daily rewards, promo codes
│           ├── inventory/      received gifts, favorites, showcase, stats, achievements
│           ├── lab/            Gift Laboratory: previews, test deliveries/notifications
│           ├── admin/          management, moderation, statistics, logs
│           └── uploads/        image uploads (multer) with purpose-based rules
├── shared/                  ESM used by BOTH server and browser
│   ├── rarity.js            rarity tiers & colours
│   ├── gift-art.js          procedural SVG gift artwork (icons × frames × colours)
│   └── animation-schema.js  effect schema, presets, normalizeAnimation()
├── client/                  Frontend (vanilla ES modules, no build step)
│   ├── index.html, css/     theme, layout (tablet landscape / portrait), components, engine, tablet.css (touch sizing)
│   ├── engine/              Nexus Gift Animation Engine + 10 effect plugins
│   └── js/                  router, API client, store, realtime, UI kit, views/, components/
├── scripts/                 seed / reset, create-demo-user, export-gift-system
├── tests/                   node:test API + persistence tests, Playwright E2E tests
└── data/                    (git-ignored) local database + uploads
```

Each backend module is a small service factory, `makeX(ctx)`, plus a router. Services call each other only through the shared `ctx`. For example, `gifting` uses `wallet`, `catalog`, `inventory` and `notifications`. You can swap a module or move it to another app without touching the others.

## Data model

Defined in `server/src/db/schema.sql`. SQLite runs in WAL mode with foreign keys on.

- **Social:** `users`, `sessions`, `follows`, `posts`, `post_likes`, `comments`, `messages`, `notifications`, `moderation_reports`
- **Gifting:** `gift_categories`, `gifts` (art spec JSON, animation JSON, rarity, price, availability window, stock, mystery pool), `gift_transactions`, `inventory_items`, `user_achievements`
- **Wallet:** `wallets` (`CHECK (balance >= 0)`), `coin_transactions` (`UNIQUE idempotency_key`), `promo_codes`, `promo_redemptions`
- **Creator earnings (simulated):** `creator_earnings`, a signed ledger: `+gift` rows (`UNIQUE gift_transaction_id`) and `−conversion` rows (`UNIQUE idempotency_key`). The available balance is the sum of those rows, and a conversion can never exceed it.
- **Ops:** `activity_logs`, `meta`

### Upgrading existing databases

`server/src/db/migrations.js` runs once per database at startup, and each completed step is recorded in `meta` as `migration:<id>`. A step never runs twice, so your later edits (for example, deleting a gift) are never undone. A freshly seeded database marks them all as done.

- `catalog:founders-collection-v1` adds the Founder's Collection category and any missing Founder's gifts.
- `wallet:coin-types-v2` rebuilds `coin_transactions` so its type check allows `earnings_conversion`. SQLite can't change a CHECK in place, so the table is copied into a new one. The copy is verified by row count and `PRAGMA foreign_key_check` before it is committed, and rolled back otherwise.
- `earnings:backfill-v1` credits creator earnings for gifts received before earnings existed.

## Wallet guarantees

The wallet is a ledger. Every balance change is a row in `coin_transactions`, and the change and the row are written in the same database transaction.

1. **Never negative.** `wallet.apply()` checks the balance and returns `402 insufficient_funds` if it is too low. The `CHECK (balance >= 0)` constraint is a second, database-level guard.
2. **Never duplicated.** Every movement carries an idempotency key:
   - starting balance: `start:<user>`
   - daily reward: `daily:<user>:<UTC date>`
   - promo code: `promo:<user>:<code>`
   - gift purchase: `gift:<sender>:<client key>`
   - earnings conversion: `convert:<user>:<client key>`

   A unique index makes a replayed request return the original transaction (`duplicate: true`) and charge nothing. The client creates the gift key once per confirmation screen, so double-clicks and network retries are both safe.
3. **Atomic gifting.** One transaction covers the debit, the gift transaction, the inventory item, stock decrement and achievements. If any step fails, the whole send rolls back.
4. **Simulated only.** No payment provider exists anywhere in the code. Coins come only from the starting balance, daily rewards, promo codes, admin adjustments and converted (simulated) creator earnings.

The tests check all four, including 10 concurrent sends that try to overspend a balance and a replayed request after a restart.

## Roles & permissions

`server/src/auth/permissions.js`

| Permission | member | designer | moderator | admin |
|---|:-:|:-:|:-:|:-:|
| social, gifting, wallet, inventory | ✓ | ✓ | ✓ | ✓ |
| `lab.access`, `gifts.manage` | | ✓ | | ✓ |
| `admin.access`, `users.view`, `moderation.manage`, `logs.view` | | | ✓ | ✓ |
| `stats.view` | | ✓ | ✓ | ✓ |
| `users.manage`, `coins.manage`, `categories.manage`, `transactions.view` | | | | ✓ |

The **server** enforces these with `requirePermission()` on every route, and any request without the permission gets a 403. The client uses the same permission list only to hide navigation and show an "Access restricted" screen. Suspending a user revokes all of their sessions. Admins cannot change their own role or suspend themselves.

## Realtime

`GET /api/events?token=…` opens a Server-Sent Events stream for the signed-in user. The server pushes `notification`, `message` and `gift` events (the gift event carries a delivery payload, which the recipient's engine plays). If a recipient has no stream open, they see the gift in their notifications and inventory the next time they sign in. A user counts as online while a stream is open, or for two minutes after their last request.

## Frontend

The frontend is a hash-routed single-page app with lazily imported views. Every route declares the permission it needs. Rendering uses an auto-escaping `html` tagged template, so user content is never inserted as raw HTML, and events are handled by delegated `data-action` handlers. The layout is tablet-only and keyed on orientation. Landscape gets a persistent full sidebar (228 px on 8″, 248 px on 10–11″, 280 px on 12–14″). Portrait gets a persistent rail with icons and short labels. There is no phone layout: a screen whose short side is under 560 CSS px (measured from `screen`, so split-screen and the keyboard never trigger it) gets a "Designed for tablets" notice. The viewport uses `interactive-widget=resizes-content` and `dvh` units, and a focus handler keeps the focused field visible when the keyboard opens. A web app manifest (`client/manifest.webmanifest`) lets Chrome install it full-screen.

## Isolation

- **New, standalone codebase.** It does not import, reference or read any other project, and it was built without touching the existing Shadow Nexus Social project.
- **No cloud services.** There is no Firebase, Cloudflare, analytics or CDN. The only outbound code is `express` and `multer` from npm. Fonts are self-hosted.
- **Own configuration.** `.env` and `.env.example` hold only local settings: port, database path, upload directory and economy defaults. There are no credentials or keys.
- **Own database.** A local SQLite file, `data/studio.db`, which `npm run reset` deletes and rebuilds.
- **Test accounts only.** Seeded and CLI-created accounts use `@test.nexus.local` emails and a shared test password.
- **Independently deployable.** `npm install && npm start` on any host with Node 22. For a hosted copy, use public mode (`STUDIO_PUBLIC=true`), as described in [DEPLOY.md](DEPLOY.md).
