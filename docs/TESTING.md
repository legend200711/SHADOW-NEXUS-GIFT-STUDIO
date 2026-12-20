# Testing

```bash
npm test          # everything (serially): 96 tests — API + creator studio + 3D studio + persistence + browser E2E (2D and 3D)
npm run test:api  # API, studio projects/assets/testing lab, wallet integrity, RBAC, realtime, persistence, public mode, device lock
npm run test:e2e  # Playwright flows on tablet viewports: 2D editor (/classic.html) and 3D studio (/) (~1–2 min)
```

Every test run starts its own server on a random port, with a fresh **temporary** database, upload folder and artwork folder. Tests never touch `data/studio.db` or `data/assets`. The E2E tests use Playwright's Chromium. Install it once with `npx playwright install chromium` if your machine doesn't have it.

## What is covered

**3D studio API (`tests/studio3d.test.js`)**: 8 tests
- **Models:**
  - GLB upload, served byte-for-byte and listed separately from images
  - truncated GLB, glTF 1.0 and `.gltf` files with external files rejected with clear reasons
- **3D projects:**
  - scenes (model, image and creature objects; effects; part keyframes) save and reload intact
  - stale saves give 409, and missing assets are refused
  - a 3D project can't be overwritten by a 2D document, or the reverse
  - `.snxproj` packages carry their models to a new project
- **Templates:** the six templates are distinct creatures with their 2D concepts kept, and new gifts can be made in 3D or from the 2D concept.
- **3D presets:** material, environment and effect presets are private and separate from 2D presets; invalid ones are rejected.
- **Upgrade:**
  - an older database's 2D hologram gifts become 3D once
  - the 2D designs are kept as versions
  - the thumbnails switch to the 3D renders

**Gift universe (`tests/universe.test.js`)**: 10 tests
- **Quality control:**
  - at least 60 gifts, each with a unique name, its own model and a distinct preview scene
  - every gift has effects, a description, and a real WebP artwork and cut-out with no duplicate images
  - the ten categories have at least 6 gifts each, and every collection has at least 4
- **Seasons:** windows work, including ones that wrap the new year.
- **Studio:**
  - a fresh studio has every gift published with a 3D document and artwork, and the Founders keep their original prices
  - prices, names and rarity are edited in the catalog (members can't)
  - collections can be created with a season, gifts moved in and out, seasonal gifts go off sale out of season, and a collection can be archived
  - duplicating a gift gives a draft variation
  - restoring the original template works, the 2D holographic version is created, and members get their own copy
- **Migration:** an older database gains the universe once. Categories are renamed unless an admin renamed them, and existing prices are kept.

**3D studio browser flows (`tests/e2e3d.test.js`)**: 4 tests, with real WebGL via SwiftShader
- **Gift catalog:** filter by collection, change a price in Gift settings (stored with the gift), open a universe gift in 3D.
- **Full workflow:** Library → new gift from the Raven template → the 10-step workflow → Neon Green material → Energy Waves → a keyframe on the raven's head, with undo/redo → save, reload and check what persisted → PNG and GLB exports (checked by file signature) → simulated gift delivery.
- **Portrait tablet:** panels become one-at-a-time drawers, with no horizontal overflow.
- **Errors:** no page or console errors.


**API (`tests/api.test.js`)**: 35 tests
- **Platform:** the server reports standalone mode with simulated payments. The seed has ≥10 demo users and ≥30 gifts across all 10 categories plus the Founder's Collection (6 limited gifts, stock 500 each), and every gift has an id, name, description, price, rarity, artwork, animation, category and availability. Artwork renders as SVG.
- **Auth:** every demo account can log in independently, wrong passwords are rejected, registration creates a test account with the starting balance, and unauthenticated API calls are refused.
- **Social:**
  - create a post, like it and comment on it, and the author is notified
  - empty posts are rejected, and only the author or a moderator can delete a post
  - follow and unfollow
  - direct messages with unread counts
  - profile editing and online status
- **Gifting & wallet:**
  - a gift from a profile debits the sender exactly and reaches the recipient's inventory and notifications
  - a gift on a post goes to the post's author and shows on the post
  - a gift in a conversation appears in the conversation
  - **a duplicate transaction key never charges twice**
  - **insufficient funds returns a 402, changes nothing, and the balance never goes negative**
  - **10 concurrent purchases cannot overdraw a wallet**
  - self-gifts, disabled gifts and over-long messages are rejected
  - limited stock goes down and sells out
  - a mystery gift reveals a gift from its pool
  - the daily reward works once per day, and each promo code once per user
- **Inventory:** favorites, a showcase limited to 6, stats, and the first-gift achievement.
- **Gift Laboratory:**
  - previews spend no coins and write nothing
  - a designer can create a gift, edit its price, rarity and animation, publish it and disable it
  - test deliveries are free, flagged as tests, and notify the recipient
  - SVG artwork upload is allowed for designers only
- **RBAC:**
  - members get 403 on lab and admin endpoints
  - designers can use the lab but not the admin dashboard
  - moderators can moderate and read logs, but cannot manage coins, users or the lab
  - a report lets a moderator hide the post
  - an admin can grant coins, change roles, and suspend and restore users; suspension revokes sessions and blocks login, and admins cannot demote themselves
  - an admin can view statistics and activity logs
- **Realtime:** a recipient with an open SSE stream receives the live `gift` event.

**Creator earnings (in `api.test.js`)**: the recipient earns exactly the share. Replays and Lab test deliveries earn nothing. Converting more than is available is refused, an exact conversion moves coins 1:1 and shows in the wallet, a replayed conversion is a no-op, and *convert all* empties earnings. The admin totals add up.

**Upgrade (`tests/persistence.test.js`)**: takes a database, turns it back into the earlier format (old ledger rule, no earnings table, no Founder's gifts), and restarts. Checks that balances are untouched, the ledger was rebuilt with every row and clean foreign keys, the 6 Founder's gifts were added, past gifts were credited as earnings and conversions work, and nothing runs a second time.

**Persistence (`tests/persistence.test.js`)**: creates posts, gifts and wallet activity, restarts the server on the same DB file, and checks that everything is still there. Replaying a gift's idempotency key *after* the restart still returns `duplicate`.

**Public mode (`tests/public-mode.test.js`)**:
- the server refuses to start without a valid owner username and a 12+ character password
- `/health` and `/auth/config` report public mode
- demo login and demo accounts return 404, the shared demo password returns 401, and registration returns 403
- the owner signs in as admin and the demo content is present
- the admin can create accounts and set passwords (minimum length enforced; members get 403; admins can't set their own password this way)
- failed sign-ins return 429 after 10 attempts
- the owner password survives a restart and is reset only when `ownerResetPassword` is set

**Device lock (`tests/device-lock.test.js`)**:
- the server refuses to start device lock without public mode
- an unapproved device gets only the approval page for pages, scripts, art, uploads and shared modules; `device_not_trusted` for the API, even with correct login credentials; and a bare `{ok:true}` health check
- approval with a wrong password fails, and the owner login approves the device and gives full access
- once the limit is reached, a second device can't be approved even with the owner password; it sees no form, and a forged cookie is rejected
- the device list marks the current device; a bearer token without the device cookie is refused; removing a device cuts its access and frees the slot
- approvals survive a restart, and `DEVICE_RESET` clears them

**Creator studio API (`tests/studio.test.js`)**: 25 tests
- **Artwork:** several images upload at once. Originals are content-addressed (the same bytes give the same asset), are served byte-for-byte unchanged, and non-images are rejected. Originals stay on disk after the project that used them is deleted.
- **Projects:**
  - create, save and reopen with every layer intact
  - a stale save gets `409 revision_conflict` and changes nothing
  - other users can't read or overwrite a project
  - named versions are kept and restorable, and duplicate makes a new draft
  - publishing needs the designer role, makes the gift live and keeps the editable document
  - every rarity from Common to Exclusive is accepted and unknown ones are rejected
  - a `.snxproj` package includes the original artwork and imports into another account
  - drafts can be deleted, but a published gift's project cannot
- **Founders Collection:** the six gifts at their original prices open as editable projects. Name and price changes are refused, the description, artwork and animation can be upgraded and republished, and the identity stays the same.
- **Founder's Hologram Series:**
  - all six gifts are published at their prices and rarities, with layered documents, holographic effects, Simple presets and bundled thumbnails
  - each opens in the editor as layers; price, rarity and name can be changed and republished
  - edits never change the template, and *restore* brings the original back and keeps the edited design as a version
  - new-from-template and duplicate make separate Studio Creations drafts, and the series stays six gifts
  - a member gets a personal copy
  - recolor & glow is pure and shifts every color
  - all six send in the lab with the exact 90/10 split
  - `tests/persistence.test.js` checks that the series is added to an existing database
- **Testing lab:** members are refused. The breakdown is 90/10, and a send deducts the sender, credits the creator exactly 90%, notifies them and records the transaction with a platform share of 10%. A draft can be test-sent and its document played back.
- **Settings:** rendering quality, autosave and largest image size are saved per user and validated.

**Browser E2E (`tests/e2e.test.js`)**: Chromium with touch on Android tablet viewports (962×601, 1280×800, 1480×924, 601×962, 800×1280)
1. Studio pages (Home, Library, Hologram Gifts, Artwork, Effects, Testing Lab, Settings) on every tablet size: persistent sidebar, touch-sized navigation, no horizontal overflow.
2. The editor workspace fills 8″, 11″ and 14″ landscape screens: the sidebar is hidden, there is no page scroll, all 12 tools are present, and the canvas, panels and timeline are on screen.
3. New gift → upload two images through the file picker → brush stroke (new paint layer) → rectangle → text → undo/redo → duplicate and delete a layer → Blue Lightning preset → save. Paint pixels are uploaded (no `local_` ids remain), and after a reload the same layers and effects reopen.
4. Advanced mode: animate rotation and type a value at 1.5 s, which writes a keyframe, and the diamonds are drawn. The effects library lists every effect and adding Smoke works. PNG, GIF (looping), WebP (animated), MP4 and project exports are rendered and downloaded, their file signatures are checked, and the project zip contains `assets/originals/`.
5. Publish at 200 SC as Exclusive → Testing Lab → send. The 90/10 split is shown, and all six checks pass (transaction, deduction, earnings, delivery, notification, animation frames).
6. All six Founders gifts are listed. Wolf opens as layers and its name is locked in the Gift panel.
7. Hologram Gifts: six live previews are drawn. Raven opens in Advanced mode with its layers, effects and keyframes. *Recolor & glow* changes it, *Restore original template* brings it back, and Dragon passes all six Testing Lab checks.
8. Members can't open the Testing Lab or Administration.
9. A phone-sized screen gets the *Designed for tablets* notice.
10. No uncaught page errors in any of the above.

## Manual checklist

| Area | How |
|---|---|
| Pen & touch | On the tablet: draw with a finger and with a stylus (pressure), pinch-zoom while drawing (the stroke is cancelled, not smeared), two-finger pan |
| Uploads | + → Upload images… → pick several PNG/JPG/WebP/GIF files from the Android picker. Artwork → drop zone |
| Background removal | Select an image on a plain background → Properties → Remove background → Auto, then Pick a color; Restore original brings it back |
| Animation | Simple: combine Blue Flames + Legendary Entrance and adjust their colors. Advanced: keyframes on two layers with different easings, scrub the ruler, drag a diamond |
| Exports | Export each format at 512 px and open the files in the tablet's gallery or files app |
| Recovery | Turn on airplane mode in a hosted copy, or stop the server, make a change, close the tab, restart and reopen: you're offered "Recover unsaved changes" |
| Founders | Open STAY LEGENDARY, upgrade its effects, publish it, and check that the name, price and category stay the same |
| Testing Lab | Send a draft version, then the published version; reset balances |
| Reduced motion | Settings → Reduced motion: the editor doesn't autoplay and effect previews are still |
| Persistence | Stop the server with `Ctrl+C`, run `npm start`, and every project, version and artwork file is still there |
| Reset | `npm run reset` restores the pristine demo data |
