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
│           ├── assets/         artwork library: content-addressed originals, derived layers, thumbnails, renders
│           ├── projects/       editable gift projects, revisions, versions, publish, .snxproj packages, presets
│           ├── testlab/        two simulated accounts, 90/10 test sends, draft playback
│           ├── lab/            legacy Gift Laboratory API (previews, test deliveries)
│           ├── admin/          management, moderation, statistics, logs
│           └── uploads/        image uploads (multer) with purpose-based rules
├── shared/                  ESM used by BOTH server and browser
│   ├── rarity.js            rarity tiers & colours
│   ├── project-schema.js    the editable gift document: layers, animation tracks, effects; normalizeDoc()
│   ├── animation-eval.js    keyframe evaluation + easings (frame = f(document, time))
│   ├── animation-presets.js the 8 Simple-mode presets → tracks + effects
│   ├── effect-defs.js       the 14 effects and their parameters
│   ├── founders.js          the original Founders Collection designs
│   ├── holograms.js         Founder's Hologram Series templates (pristine originals; restore / new-from-template)
│   ├── recolor.js           Recolor & glow: shift every color in a document, scale glow
│   ├── gift-art.js          procedural SVG gift artwork (older catalog gifts)
│   └── animation-schema.js  effect schema, presets, normalizeAnimation()
├── client/                  Frontend (vanilla ES modules, no build step)
│   ├── img/holograms/       pre-rendered hologram poster frames (scripts/hologram-thumbnails.cjs)
│   ├── index.html, css/     theme, layout (tablet landscape / portrait), components, engine, tablet.css (touch sizing)
│   ├── engine/              Nexus Gift Animation Engine + 10 effect plugins
│   ├── studio/              the editor: editor.js (state, history, autosave), canvas-view, tools, panels, timeline,
│   │                        renderer + effects (Canvas 2D), export (PNG/GIF/WebP/MP4 encoders), dialogs, assets, recovery
│   └── js/                  router, API client, store, realtime, UI kit, views/ (home, library, holograms, artwork, effects, testlab…)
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

## Creator studio

- **The document** (`shared/project-schema.js`) is plain JSON: canvas size and background, a layer tree (image, paint, shape, text, group) with transform, opacity, blend, style and filters, and `animation` (`mode`, `duration`, `fps`, `loop`, `tracks[{ target, prop, keys[{ t, v, ease }] }]`, `effects[]`, `simple[]`). The server normalizes every saved document, so a malformed one can never be stored.
- **Rendering is deterministic.** `renderer.js` draws a frame as a pure function of the document and the time. Effects are stateless and seeded (`mulberry32`). The canvas, the preview, every export and the Testing Lab therefore show the same pixels.
- **Never destructive.** Uploads are stored once under their SHA-256 hash and never modified. Cropping is a normalized rectangle on the layer. Background removal and painting produce *derived* PNGs that keep `originalAssetId`. While editing, paint pixels live in memory as `local_*` ids and are uploaded when saving. Unused derived files (not originals) are garbage-collected at startup.
- **Saving.** Saves are optimistic-concurrency `PUT`s with `baseRevision`. Autosave runs after 4 s idle and on app hide. One save runs at a time, and later requests queue behind it. Recovery copies of unsaved documents and local pixels go to IndexedDB. Versions are added automatically every few minutes, on publish and on demand.
- **Exports** are encoded in the browser without libraries: a median-cut palette and LZW for GIF, `canvas.toBlob('image/webp')` frames muxed into an animated RIFF/ANMF file, WebCodecs H.264 with a small MP4 (ISO-BMFF) muxer (falling back to MediaRecorder WebM), and a zip writer on the server for `.snxproj`.
- **Publishing** copies the document into the catalog gift (`creator_doc_json`, `published_revision`), so a later draft edit never changes the live gift until you publish again. The Testing Lab can play either version.
- **Economy.** `CREATOR_SHARE` defaults to 0.9: a gift's price is split 90% to the creator and 10% to the platform, in simulated Shadow Coins only.

## Frontend

The frontend is a hash-routed single-page app with lazily imported views (Home, Gift Library, Artwork, Effects Library, Testing Lab, Administration, Settings, and the full-screen editor at `#/editor/:projectId`). Every route declares the permission it needs. Rendering uses an auto-escaping `html` tagged template, so user content is never inserted as raw HTML, and events are handled by delegated `data-action` handlers. The layout is tablet-only and keyed on orientation. Landscape gets a persistent full sidebar (228 px on 8″, 248 px on 10–11″, 280 px on 12–14″). Portrait gets a persistent rail with icons and short labels. There is no phone layout: a screen whose short side is under 560 CSS px (measured from `screen`, so split-screen and the keyboard never trigger it) gets a "Designed for tablets" notice. The viewport uses `interactive-widget=resizes-content` and `dvh` units, and a focus handler keeps the focused field visible when the keyboard opens. A web app manifest (`client/manifest.webmanifest`) lets Chrome install it full-screen.

## Isolation

- **New, standalone codebase.** It does not import, reference or read any other project, and it was built without touching the existing Shadow Nexus Social project.
- **No cloud services.** There is no Firebase, Cloudflare, analytics or CDN. The only outbound code is `express` and `multer` from npm. Fonts are self-hosted.
- **Own configuration.** `.env` and `.env.example` hold only local settings: port, database path, upload directory and economy defaults. There are no credentials or keys.
- **Own database and storage.** A local SQLite file, `data/studio.db`, and a local artwork folder, `data/assets`. `npm run reset` deletes and rebuilds both.
- **Test accounts only.** Seeded and CLI-created accounts use `@test.nexus.local` emails and a shared test password.
- **Independently deployable.** `npm install && npm start` on any host with Node 22. For a hosted copy, use public mode (`STUDIO_PUBLIC=true`), as described in [DEPLOY.md](DEPLOY.md).
