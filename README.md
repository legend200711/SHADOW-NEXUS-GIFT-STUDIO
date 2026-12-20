# Shadow Nexus Gift Studio

A standalone social network and virtual-gifting **development studio**, built as a **tablet-native gifting control center** for Android tablets (8–14″, landscape first, portrait supported, touch-only). You can design, test and tune collectible gifts and their animations here, then export the finished gift system for integration somewhere else.

- Social layer: profiles, cover and avatar pictures, bios, follows, posts with images, likes, comments, direct messages, notifications and online status.
- Gifting: 10 categories plus the **Founder's Collection** (6 limited-edition gifts, 500 of each) — 45 gifts in all, sent from profiles, posts, conversations or the shop, with a select → preview → message → confirm flow.
- Animation engine: 10 independently configurable effects. Gifts arrive live through Server-Sent Events. A reduced-motion mode is included.
- Simulated wallet (**Shadow Coins**, SC): starting balance, daily rewards with streaks, promo codes, history. Balances never go negative and transactions are never duplicated.
- **Simulated creator earnings**: whoever receives a gift earns a share of its price (50% by default), with a Creator Earnings page (14-day chart, top gifts, top supporters) and a 1:1 conversion into Shadow Coins. No payouts and no real money.
- Inventory: received gifts, favorites, a profile showcase, collection stats and 15 achievements.
- **Gift Laboratory** for designers: create and edit gifts, upload artwork, use a procedural art editor, edit animations visually, set speed, test deliveries and notifications, compare 8″ and 11″ tablets in landscape and portrait side by side, and publish or disable gifts. Previews never spend coins.
- **Administration** with role-based permissions: users, roles, suspensions, gifts, categories, transactions, coin adjustments, promo codes, moderation, gift statistics and activity logs.

**Live animation demo:** <https://legend200711.github.io/SHADOW-NEXUS-GIFT-STUDIO/>. This static GitHub Pages build lets you browse all 45 gifts and play their animations. Accounts, the wallet and live gifting need the full studio below.

> **Isolation.** This project is completely independent. It has no Firebase, Cloudflare or other cloud dependency and no shared configuration. Its only external code comes from two npm packages (`express`, `multer`). It uses its own local SQLite database file, and it has no code path to any Shadow Nexus Social service. Every account is a test account (`@test.nexus.local`). Coins are simulated, and nothing in the code handles real money. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md#isolation).

---

## Quick start

Requirements: **Node.js 22.13 or newer**. The database is Node's built-in `node:sqlite`, so no native modules need compiling.

```bash
npm install
cp .env.example .env      # optional – every setting has a safe default
npm start                 # http://localhost:4180
```

On first start the server creates `data/studio.db` and seeds the demo data. Open <http://localhost:4180> and pick any demo account on the sign-in screen, or sign in with a username and the shared test password **`nexus123`**.

| Command | What it does |
|---|---|
| `npm start` | Run the studio (port 4180 by default) |
| `npm run dev` | Run with auto-restart on file changes |
| `npm run seed` | Seed the local DB if it is empty |
| `npm run reset` | **Delete** the local DB and uploads, then reseed from scratch |
| `npm run create-user -- --username <name> [...]` | Create another test account ([details](#creating-demo-users)) |
| `npm run backup` / `npm run restore -- <folder>` | Back up the database and uploads (safe while running) / restore a backup (studio stopped) |
| `npm run export` | Export the gift system to `dist/gift-system-export/` ([details](docs/INTEGRATION.md)) |
| `npm run build:pages` | Rebuild the static GitHub Pages demo in `demo/` (plus the root `index.html` redirect) from the pristine seeded catalog |
| `npm test` | Full test suite: API, persistence and browser end-to-end |
| `npm run test:api` / `npm run test:e2e` | Run only the API tests or only the browser tests |

### Configuration (`.env`)

| Variable | Default | Meaning |
|---|---|---|
| `PORT` / `HOST` | `4180` / `127.0.0.1` | Where the server listens |
| `STUDIO_DB_PATH` | `./data/studio.db` | Local SQLite file (`:memory:` for throwaway runs) |
| `STUDIO_UPLOAD_DIR` | `./data/uploads` | Uploaded avatars, covers, post images and gift artwork |
| `STARTING_BALANCE` | `5000` | Coins given to each new account |
| `CREATOR_SHARE` | `0.5` | Share of a received gift's price credited as creator earnings (0–1) |
| `DAILY_REWARD` | `250` | Base daily reward (+25 per streak day, up to +150) |
| `SESSION_TTL_HOURS` | `168` | How long a sign-in lasts |
| `AUTO_SEED` | `true` | Seed demo data when the DB is empty |
| `STUDIO_PUBLIC` | `false` | **Public hosting mode**: demo login off, shared demo password disabled, registration closed ([details](docs/DEPLOY.md)) |
| `OWNER_USERNAME` / `OWNER_PASSWORD` | – | Owner admin account created at first start in public mode (password: 12+ characters, keep it secret) |
| `OWNER_RESET_PASSWORD` | `false` | Re-apply `OWNER_PASSWORD` at the next start (account recovery) |
| `ALLOW_REGISTRATION` | `true` locally, `false` in public mode | Whether anyone can create a member account |
| `DEVICE_LOCK` / `DEVICE_LIMIT` | `false` / `1` | **Device lock**: only approved devices can open the studio at all ([details](docs/DEPLOY.md#device-lock-only-your-tablet)) |
| `DEVICE_RESET` | `false` | Remove every approved device at the next start (lost or reset device) |

---

## Tablet-only interface

The interface is designed only for Android tablets:

- **Landscape:** a persistent full sidebar with labels, a full-screen dashboard and a side-by-side Gift Lab (editor | live preview).
- **Portrait:** a persistent rail with icons and short labels. The Lab stacks the preview above the editor.
- Tested at the common Android tablet sizes in CSS pixels: 962×601 (8″), 1280×800 (10–11″), 1480×924 (12–14″) and their portrait versions.
- Touch targets are at least 48 px, body text is 16 px, and hover effects are replaced by press feedback.
- When the on-screen keyboard opens, the layout shrinks to fit and the focused field scrolls into view.
- Gift animations are capped in size so they never take over a large screen.
- Phone-sized screens get a "Designed for tablets" notice. You can still continue past it.
- In Chrome, **⋮ → Add to Home screen** installs it full-screen, without the browser bar.

## Running it on an Android tablet

The whole studio can run on an Android tablet inside the free **Termux** app, with all data stored on the tablet. There's no hosting and no cost; you open it at `http://localhost:4180` in the tablet's browser. A setup script, start/stop/backup scripts and home-screen widget shortcuts are included. See **[docs/ANDROID.md](docs/ANDROID.md)**.

## Hosting it online

To use the full studio from anywhere, with the Gift Laboratory, admin, uploads and live gifting, deploy it to a Node host with a persistent disk. This repo includes a Render Blueprint (`render.yaml`) and a `Dockerfile` for Docker hosts such as Fly.io or Railway. Hosted copies run in **public mode**: there's no one-click demo login, the shared demo password is disabled, you sign in with your own owner admin account, and you invite people from Administration → Users. The Render setup also turns on **device lock**, so the studio opens only on the one device you approve, such as your tablet. Step-by-step instructions are in **[docs/DEPLOY.md](docs/DEPLOY.md)**.

## Demo accounts

Every account uses the password **`nexus123`** when running locally. In public mode that password is disabled, and the admin gives each account its own password.

| Username | Role | Notes |
|---|---|---|
| `nexus_admin` | admin | All permissions |
| `vex_moderator` | moderator | Admin dashboard: users, moderation, logs, stats (no coin or gift management) |
| `aria_designs` | designer | Gift Laboratory access |
| `kai_storm`, `luna_shade`, `orion_blaze`, `mira_bloom`, `zane_volt`, `sable_night`, `ember_quinn`, `nova_rivers`, `rook_hollow`, `ivy_lumen` | member | Regular users with posts, follows, messages, gifts and inventories |

Promo codes to try on the Wallet page: `WELCOME500`, `NEXUSLAUNCH`, `STORM250`. Each code works once per account.

### Creating demo users

- **In the UI:** use "Create account" on the sign-in page. New accounts are members and get the starting balance.
- **From the CLI:**
  ```bash
  npm run create-user -- --username test_pilot --name "Test Pilot" --role designer --coins 12000 --bio "QA account"
  ```
  `--role` is one of `member|designer|moderator|admin`. `--password` defaults to `nexus123`. The email is always `<username>@test.nexus.local`.
- **Change a role later:** go to Administration → Users, signed in as `nexus_admin`.

---

## Testing gifting

1. **Live two-user test.** Open the studio in two browser profiles, or one normal window and one private window, so each has its own sign-in. Sign in as `kai_storm` in one and `luna_shade` in the other.
2. As Kai, open **Explore → Luna** and click **Send gift**. Choose a category, then a gift (the preview plays without charging), add a message and confirm.
3. Kai's balance drops by the gift price and a receipt appears. **Luna's window plays the delivery animation immediately**, and her notification badge and toast update. The gift is now in **Luna → Inventory**.
4. Try the other entry points: the gift button on a post (the gift goes to the post's author), the gift button inside a **Messages** conversation, and **Send** on any Gift Marketplace card.
5. Try the edge cases. Spend a balance down to see the *insufficient coins* message. Double-click **Confirm** to check that only one transaction is created. Open a **Mystery Gift** to see a weighted reveal.
6. **Gift Laboratory** (as `aria_designs`): edit a gift's art and animation, then use **Play** (no coins spent), *Test & QA → Test delivery* (sends a zero-cost, test-flagged delivery to any account), *Test notification*, and **Devices** for a phone vs. desktop comparison. Publish or disable gifts from there.
7. **Accessibility:** Settings → *Reduced motion* replaces all motion with a fade. The system `prefers-reduced-motion` setting is also respected. You can also set animation intensity and speed, and turn full-screen reveals off.

The automated suite does the same things headlessly (see [docs/TESTING.md](docs/TESTING.md)):

```bash
npm test      # 63 tests: API + wallet integrity + RBAC + realtime + persistence + public mode + device lock + Playwright UI flows
```

---

## Exporting the gift system

```bash
npm run export                     # → dist/gift-system-export/
npm run export -- --include-disabled --out ./my-export
npm run export -- --fresh          # pristine seeded catalog, ignoring local edits
```

The export contains `catalog.json` (every category and gift with its art and animation configuration), rendered `artwork/`, the dependency-free animation `engine/` with `engine.css`, the `shared/` modules, `schema/gifting.sql`, `animation-schema.json`, a standalone `demo.html`, a checksum `manifest.json`, and `INTEGRATION.md`. See [docs/INTEGRATION.md](docs/INTEGRATION.md).

---

## Documentation

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): module layout, data model, roles and permissions, wallet guarantees, realtime, isolation
- [docs/API.md](docs/API.md): REST and Server-Sent Events reference
- [docs/ANIMATION.md](docs/ANIMATION.md): animation engine, effect schema, presets, accessibility, custom effects
- [docs/ANDROID.md](docs/ANDROID.md): running the studio on an Android tablet (Termux), backups
- [docs/DEPLOY.md](docs/DEPLOY.md): hosting the full studio online (Render, Docker), public mode, day-to-day admin
- [docs/TESTING.md](docs/TESTING.md): automated and manual test plan
- [docs/INTEGRATION.md](docs/INTEGRATION.md): using the exported gift system in another app

Fonts (Orbitron, Inter) are bundled locally under the SIL Open Font License, so the app makes no third-party requests when it runs.
