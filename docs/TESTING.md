# Testing

```bash
npm test          # everything (serially): API + persistence + browser E2E
npm run test:api  # API, wallet integrity, RBAC, realtime, persistence, public mode, device lock (~4 s)
npm run test:e2e  # Playwright UI flows (~30 s)
```

Every test run starts its own server on a random port, with a fresh **temporary** database and upload folder that are deleted afterwards. Tests never touch `data/studio.db`. The E2E tests use Playwright's Chromium. Install it once with `npx playwright install chromium` if your machine doesn't have it.

## What is covered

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

**Browser E2E (`tests/e2e.test.js`)**, using two real browser contexts:
1. Kai sends Luna a Storm Orb from her profile through the 3-step flow. Kai's balance pill drops by 180. Luna's window **plays the delivery animation live**, showing the sender's message, and her notification badge goes up. The gift appears in her inventory and notifications.
2. Create a post, like it, comment on it, and send a gift from the post; the post's gift counter updates.
3. Send a message and a gift inside a conversation.
4. Claim the daily reward in the wallet: the balance and history update, and the button turns off.
5. A member has no Lab or Admin navigation, and `#/admin` and `#/lab` show "Access restricted". An admin sees the user table.
6. Lab preview and the tablet comparison (8″ landscape, 11″ landscape, 11″ portrait) play, the gift card is sized for each tablet, and the designer's balance is unchanged.
7. Turning on reduced motion makes test playback fade-only, with the canvas hidden.
8. **Tablet layouts** at 962×601, 1280×800, 1480×924, 601×962, 800×1280 and 924×1480 (touch enabled):
   - the sidebar is persistent, with full labels in landscape and short labels in portrait
   - on 11 routes there is no horizontal overflow and no visible button, field, tab or nav item shorter than 40 px
   - body text is 16 px
9. Gift Lab: the slide-over gift picker searches and selects. The preview sits beside the editor in landscape (including 8″) and above it in portrait.
10. On-screen keyboard: with the gift dialog open, the viewport shrinks to 380 px tall, and the focused message field and the dialog both stay fully visible.
11. Creator earnings: *Convert all* moves the seeded earnings into the coin balance, and the wallet shows *Earnings converted*.
12. A phone-sized screen (Pixel 7) gets the *Designed for tablets* notice, which can be dismissed.
13. No uncaught page errors in any of the above.

## Manual checklist

| Area | How |
|---|---|
| Multi-user live gifting | Two browser profiles (Kai and Luna), as described in the README |
| Tablet layout | On the tablet, rotate between landscape (full sidebar, Lab side by side) and portrait (icon rail, Lab stacked). Open a text field and check that it stays above the keyboard |
| Animations | Gift Laboratory → pick a gift → Play, at each intensity and at 0.5×/2× speed |
| Reduced motion | Settings → Reduced motion, or the OS "reduce motion" setting |
| Upload artwork | Lab → Artwork → Upload (PNG/WebP/SVG). Profile → Edit → avatar or cover. Feed composer → image |
| Admin | `nexus_admin`: change a role, suspend a user (their sessions end), adjust coins, create a promo code, hide a post, view logs |
| Moderator limits | `vex_moderator`: reports and posts work; coin, role and gift management are hidden and return 403 |
| Persistence | Send a gift, stop the server with `Ctrl+C`, run `npm start`, and the gift is still there |
| Reset | `npm run reset` restores the pristine demo data |
