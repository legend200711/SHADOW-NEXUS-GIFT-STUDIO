# Testing

```bash
npm test          # everything (serially): API + persistence + browser E2E
npm run test:api  # API, wallet integrity, RBAC, realtime, persistence, public mode, device lock (~4 s)
npm run test:e2e  # Playwright UI flows (~30 s)
```

Every test run starts its own server on a random port, with a fresh **temporary** database and upload folder that are deleted afterwards. Tests never touch `data/studio.db`. The E2E tests use Playwright's Chromium. Install it once with `npx playwright install chromium` if your machine doesn't have it.

## What is covered

**API (`tests/api.test.js`)**: 34 tests
- **Platform:** the server reports standalone mode with simulated payments. The seed has ≥10 demo users and ≥30 gifts across all 10 categories, and every gift has an id, name, description, price, rarity, artwork, animation, category and availability. Artwork renders as SVG.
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
6. Lab preview and device comparison play, the gift card is sized differently on phone and desktop, and the designer's balance is unchanged.
7. Turning on reduced motion makes test playback fade-only, with the canvas hidden.
8. On an iPhone 13 viewport: the bottom navigation shows, the sidebar is off-canvas, the drawer opens, and 10 routes have no horizontal overflow.
9. No uncaught page errors in any of the above.

## Manual checklist

| Area | How |
|---|---|
| Multi-user live gifting | Two browser profiles (Kai and Luna), as described in the README |
| Responsive layout | Resize from desktop to tablet (≤1100 px: icon sidebar) to mobile (≤720 px: drawer and bottom navigation) |
| Animations | Gift Laboratory → pick a gift → Play, at each intensity and at 0.5×/2× speed |
| Reduced motion | Settings → Reduced motion, or the OS "reduce motion" setting |
| Upload artwork | Lab → Artwork → Upload (PNG/WebP/SVG). Profile → Edit → avatar or cover. Feed composer → image |
| Admin | `nexus_admin`: change a role, suspend a user (their sessions end), adjust coins, create a promo code, hide a post, view logs |
| Moderator limits | `vex_moderator`: reports and posts work; coin, role and gift management are hidden and return 403 |
| Persistence | Send a gift, stop the server with `Ctrl+C`, run `npm start`, and the gift is still there |
| Reset | `npm run reset` restores the pristine demo data |
