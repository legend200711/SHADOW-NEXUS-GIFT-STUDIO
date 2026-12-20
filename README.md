# Shadow Nexus Gift Creator Studio

A professional **artwork and animated virtual-gift creation studio** for Android tablets (8–14″, landscape, touch). Upload artwork, build it up with layers and tools, bring it to life with blue lightning, flames and particles, then export it or publish it and test it with simulated Shadow Coins. It is an art studio first, not a social network.

**New: the 3D Holographic Gift Production Lab** opens at `/`. It is a real-time Three.js studio with a 3D viewport, assets and layers on the left, properties and labs on the right, and a keyframe timeline at the bottom. It works through a 10-step workflow: Create, Import, Customize, Materials, Lighting, Effects, Animate, Gift info, Preview, Save/export.

- **3D content:** import GLB/GLTF models and turn photos or 2D artwork into holographic images.
- **Labs:** a Material Lab (8 hologram presets and your own), a Lighting Lab (7 environments), an Effects Lab (15 effects) and Simple or Advanced animation, with tracks for objects, creature parts, lights, effects and the camera.
- **Preview Lab:** entrance and exit, a phone recipient view, a performance meter and simulated gifting.
- **Export Center:** PNG, GIF, WebP, MP4, GLB/GLTF with baked animation, the project file, and export profiles.
- **Six 3D gifts:** Wolf, Black Cat, Raven, Phoenix, Reaper and Dragon, each a distinct creature.
- **Holographic gift universe:** 66 more preloaded gifts in ten categories: Hearts and Appreciation, Flowers and Nature, Animals and Companions, Royalty and Luxury, Music and Entertainment, Dark Fantasy and Supernatural, Celebrations and Everyday Gifts, Elements and Energy, Seasonal Collections, and Legendary and Exclusive Collections. Each gift has its own procedural 3D model (no two share one), its own scene, and its own rendered artwork. A 2D holographic version projects a transparent cut-out of the same gift.
- **Collections:** Halloween, Christmas, Valentine's Day, Birthday, Winter, Summer, VIP Legendary, Mythical Creatures and Green Heart Appreciation, plus any you create. A gift can be in several collections. A collection can have a yearly season (for example Oct 1 – Nov 2): gifts set to *Seasonal* are on sale only while one of their collections is in season.
- **Gift catalog:** filter by category, collection, rarity and status. For any gift you can edit the name, description, rarity, Shadow Coin price, category, availability and collections; open it in the 3D editor (artwork, materials, recolor, lighting, particles, animation); duplicate it as a variation; make a 2D holographic version; archive or restore it; and export it. Prices are stored with the gift and edited only in the catalog, never in a scene. The Founders Collection keeps its original names and prices.

The 2D studio described below is still available at `/classic.html`: it is the **2D artwork editor** and hosts the Testing Lab and Administration. See [docs/ARCHITECTURE-3D.md](docs/ARCHITECTURE-3D.md).

- **Photoshop-style editor:** a tool bar on the left (Selection, Move, Transform, Crop, Brush, Eraser, Shapes, Text, Paint bucket, Color picker, Zoom, Hand), the canvas in the middle (pinch zoom, transparency checkerboard, grid, guides, safe area, snapping), panels on the right (Layers, Properties, Style, Color, Effects, Gift) and an animation timeline at the bottom. Undo/redo (120 steps), copy/paste, and layers you can duplicate, rename, lock, hide, reorder and group.
- **Artwork upload:** PNG, JPG/JPEG, WebP and GIF from the Android file picker, several at a time, or by drag-and-drop or paste. Crop, resize, rotate and flip. Background removal, transparency, replace image, import layers from other projects, and combining several images. **Your original uploads are never changed or overwritten.** Edits are made on copies, and the original can always be restored.
- **Simple animation mode:** 8 tap-to-apply presets: Blue Lightning, Blue Flames, Neon Glow, Magical Particles, Floating Gift, Energy Explosion, Legendary Entrance and Shadow Reveal. Each has color, speed and intensity controls, and you can stack overlays with one motion preset.
- **Advanced animation mode:** keyframes on multiple tracks for position, scale, rotation, opacity and color on every layer and on the whole gift. Easing, loop, speed, scrubbing, auto-key, and effects with their own time ranges.
- **Effects library:** 14 effects you can combine and save as presets, with live previews: lightning, blue flames, green energy, smoke, mist, sparks, glowing outlines, particle explosions, magical energy, holographic, light rays, floating particles, flash and shadow reveal.
- **Exports:** PNG, animated GIF, animated WebP, MP4 preview video, and the editable project file (`.snxproj`, with the original artwork packaged separately). You can set resolution, transparency, frame rate, duration, size and quality, and render a preview with the file size before you download.
- **Gift Library:** All, Drafts, Published, Archived and catalog gifts, with category groups, search, filters and sorting. You can duplicate, edit, delete drafts, preview, archive or restore, download project files and keep version history. Every saved gift reopens in the editor with its layers intact.
- **Founder's Hologram Series:** six preloaded hologram gifts: Hologram Wolf (100 SC, Legendary), Black Cat (10, Rare), Raven (50, Epic), Phoenix (200, Legendary), Reaper (200, Epic) and Dragon (500, Exclusive). Each has original vector holographic artwork (translucent glowing body, projector base, light beam), blue energy effects and Simple-mode animation presets. The **Hologram Gifts** page previews them live and opens any of them in the editor in Simple or Advanced mode. Everything stays editable: replace or add artwork, use *Recolor & glow*, add effects, change rarity and price, duplicate, start a *New gift from template*, and save versions. The pristine templates are kept in code, so *Restore original template* always works. Members get their own copy, and all six play in the Testing Lab from the start.
- **Original Founders Collection:** Black Cat (10 SC), Wolf (100), Grim Reaper (200), Shadow Lightning (25), Blue Flame (50) and STAY LEGENDARY (300). Each opens as an editable project. The name, price and category are protected; the artwork and animation can be upgraded.
- **Gift Testing Lab:** two demo accounts with simulated balances. Send any published gift, or the latest draft, and watch it arrive live. Automatic checks cover the transaction, the sender deduction, **90% creator / 10% platform** earnings, delivery, the notification and the animation. No real money, purchases or payouts.
- **Built for tablets:** touch and pen input (with pressure), smooth pinch zoom, autosave plus crash recovery (unsaved changes are kept on the device and offered back), reduced motion, and a performance setting that caps image sizes and lightens effects while playing.

> **Isolation.** This project is completely independent. It has no Firebase, Cloudflare or other cloud dependency and no shared configuration with Shadow Nexus Social. Its only external code comes from two npm packages (`express`, `multer`). It uses its own local SQLite database and its own local artwork folder. Every account is a test account (`@test.nexus.local`). Shadow Coins are simulated, and nothing in the code handles real money. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md#isolation).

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
| `npm run build:app` | Rebuild the 3D studio (`studio3d/` → `client/app`, run `npm install` in `studio3d/` once). The built app is committed, so this is only needed after changing its source |
| `npm test` | Full test suite: API, persistence and browser end-to-end (2D and 3D) |
| `npm run test:api` / `npm run test:e2e` | Run only the API tests or only the browser tests |

### Configuration (`.env`)

| Variable | Default | Meaning |
|---|---|---|
| `PORT` / `HOST` | `4180` / `127.0.0.1` | Where the server listens |
| `STUDIO_DB_PATH` | `./data/studio.db` | Local SQLite file (`:memory:` for throwaway runs) |
| `STUDIO_UPLOAD_DIR` | `./data/uploads` | Avatars and legacy uploads |
| `STUDIO_ASSET_DIR` | `./data/assets` | Artwork library: original uploads (never modified), edited layer pixels, thumbnails and saved exports |
| `ASSET_MAX_MB` | `40` | Largest single artwork upload |
| `STARTING_BALANCE` | `5000` | Coins given to each new account |
| `CREATOR_SHARE` | `0.9` | Creator share of a gift's price in the simulation: 90% creator / 10% platform |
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

- **Studio pages** (Home, Gift Library, Artwork, Effects Library, Testing Lab, Settings) keep a persistent sidebar: full labels in landscape, a rail in portrait.
- **The editor** takes the full screen: tools on the left, canvas in the middle, panels on the right and the timeline at the bottom, which you can collapse. Tap **⛶** for browser full screen.
- **Gestures:** one finger or the pen uses the current tool, two fingers pinch-zoom and pan, and a double tap applies a crop. A keyboard is optional; shortcuts are under ⋯ → Keyboard shortcuts.
- Tested at the common Android tablet sizes in CSS pixels: 962×601 (8″), 1280×800 (10–11″) and 1480×924 (12–14″), plus their portrait versions.
- Phone-sized screens get a "Designed for tablets" notice.
- In Chrome, **⋮ → Add to Home screen** installs it full-screen, without the browser bar.

See **[docs/EDITOR.md](docs/EDITOR.md)** for a guide to every tool, panel, animation mode and export option.

## Running it on an Android tablet

The whole studio can run on an Android tablet inside the free **Termux** app, with all data stored on the tablet. There's no hosting and no cost; you open it at `http://localhost:4180` in the tablet's browser. A setup script, start/stop/backup scripts and home-screen widget shortcuts are included. See **[docs/ANDROID.md](docs/ANDROID.md)**.

## Hosting it online

To use the full studio from anywhere, with the editor, artwork library, Testing Lab and admin, deploy it to a Node host with a persistent disk. This repo includes a Render Blueprint (`render.yaml`) and a `Dockerfile` for Docker hosts such as Fly.io or Railway. Hosted copies run in **public mode**: there's no one-click demo login, the shared demo password is disabled, you sign in with your own owner admin account, and you invite people from Administration → Users. The Render setup also turns on **device lock**, so the studio opens only on the one device you approve, such as your tablet. Step-by-step instructions are in **[docs/DEPLOY.md](docs/DEPLOY.md)**.

## Demo accounts

Every account uses the password **`nexus123`** when running locally. In public mode that password is disabled, and the admin gives each account its own password.

| Username | Role | Notes |
|---|---|---|
| `nexus_admin` | admin | Everything, including Administration and the Founders Collection |
| `aria_designs` | designer | Create, publish and test gifts in the Testing Lab |
| `vex_moderator` | moderator | Administration: users, moderation, logs, stats |
| `kai_storm` and the other members | member | Create and export their own artwork and drafts (publishing and the lab need the designer role) |
| `demo_sender`, `demo_creator` | test-lab | The two simulated accounts used by the Testing Lab (reset their balances there) |

### Creating demo users

- **In the UI:** use "Create account" on the sign-in page. New accounts are members and get the starting balance.
- **From the CLI:**
  ```bash
  npm run create-user -- --username test_pilot --name "Test Pilot" --role designer --coins 12000 --bio "QA account"
  ```
  `--role` is one of `member|designer|moderator|admin`. `--password` defaults to `nexus123`. The email is always `<username>@test.nexus.local`.
- **Change a role later:** go to Administration → Users, signed in as `nexus_admin`.

---

## Making and testing a gift

1. Sign in as `aria_designs` and tap **New gift**. Choose a canvas size, or **Start from artwork** to pick images from the tablet.
2. In the editor, arrange the layers with **Move**, paint with **Brush**, add **Text** and **Shapes**, and remove a plain background with **Properties → Remove background**.
3. In the timeline, tap **Blue Lightning** and **Floating Gift**. Switch to **Advanced** to add keyframes (for example, Rotation at 0 s and 1.5 s).
4. Use **Export** to render a GIF, WebP, MP4 or PNG preview, check its size and download it. **Project file** downloads the editable `.snxproj`.
5. Tap **Publish**, set the price and rarity, and confirm. Then open **Testing Lab**, choose the gift and tap **Send**. The recipient pane plays the animation, and the checklist confirms the deduction, the 90/10 earnings, delivery and the notification.

The automated suite does all of this headlessly (see [docs/TESTING.md](docs/TESTING.md)):

```bash
npm test      # 96 tests: API, projects and assets, 3D documents and models, testing lab, persistence, public mode, device lock, and Playwright flows for the 2D editor and the 3D studio (real WebGL via SwiftShader)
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

- [docs/ARCHITECTURE-3D.md](docs/ARCHITECTURE-3D.md): the 3D studio: rendering pipeline, scene documents, Founder's Hologram Series, the gift universe and collections, storage, saving, versions, recovery and backups
- [docs/EDITOR.md](docs/EDITOR.md): the editor: tools, layers, panels, animation modes, effects, exports, autosave and recovery
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): module layout, data model, roles and permissions, wallet guarantees, realtime, isolation
- [docs/API.md](docs/API.md): REST and Server-Sent Events reference
- [docs/ANIMATION.md](docs/ANIMATION.md): animation engine, effect schema, presets, accessibility, custom effects
- [docs/ANDROID.md](docs/ANDROID.md): running the studio on an Android tablet (Termux), backups
- [docs/DEPLOY.md](docs/DEPLOY.md): hosting the full studio online (Render, Docker), public mode, day-to-day admin
- [docs/TESTING.md](docs/TESTING.md): automated and manual test plan
- [docs/INTEGRATION.md](docs/INTEGRATION.md): using the exported gift system in another app

Fonts (Orbitron, Inter) are bundled locally under the SIL Open Font License, so the app makes no third-party requests when it runs.
