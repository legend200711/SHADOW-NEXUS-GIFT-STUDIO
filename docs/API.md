# API reference

All endpoints are under `/api` and use JSON. Authenticate with `Authorization: Bearer <token>`. You get a token from `/api/auth/login`, `/register` or `/demo-login`.

Errors use the shape `{ "error": { "code", "message", ...details } }` with standard HTTP statuses: 400 validation, 401 sign-in required, 402 `insufficient_funds`, 403 forbidden, 404, 409 conflict.

## Device lock

When `DEVICE_LOCK=true`, every route except `/api/health` and `/device/enroll` needs the `snx_device` cookie of an approved device. Without it, API routes return `403 { error: { code: "device_not_trusted" } }` and pages return the approval or "Private studio" page. `POST /device/enroll` (form fields `username`, `password`, `label`) approves the current browser using the owner credentials, while fewer than `DEVICE_LIMIT` devices are approved. Admins manage devices with `GET /api/admin/devices` and `DELETE /api/admin/devices/:id`.

## Auth – `/api/auth`
| | |
|---|---|
| `POST /register` | `{ username, displayName?, email?, password }` → `{ token, user }` |
| `POST /login` | `{ username (or email), password }` |
| `POST /demo-login` | `{ username }`: one-click sign-in for seeded test accounts |
| `GET /demo-accounts` | Seeded accounts for the sign-in screen |
| `GET /config` | `{ publicMode, registration, demoLogin }`: what the sign-in screen may offer |
| `GET /me` · `POST /logout` · `POST /password` · `GET /roles` | |

In public mode, `/demo-login` and `/demo-accounts` return 404, `/register` returns 403 unless `ALLOW_REGISTRATION=true`, and repeated failed logins return 429.

## Users – `/api/users`
`GET /?q=` · `GET /online` · `PATCH /me` (displayName, bio, location, website, avatarUrl, coverUrl) · `PUT /me/settings` · `GET /:id` (id or username) · `GET /:id/followers` · `GET /:id/following` · `POST|DELETE /:id/follow` · `GET /:id/posts`

## Social – `/api/social`
`GET /posts?scope=all|following&before=<ISO time>` · `POST /posts { body, imageUrl? }` · `GET|DELETE /posts/:id` · `POST|DELETE /posts/:id/like` · `POST /posts/:id/comments { body }` · `DELETE /comments/:id` · `POST /reports { targetType, targetId, reason }`

## Messages – `/api/messages`
`GET /` (conversations) · `GET /:userId` (thread, marks read) · `POST /:userId { body }`

## Notifications – `/api/notifications`
`GET /?unread=1` · `POST /read { ids? }` (no ids = mark all read) · `DELETE /`

## Gifts – `/api/gifts`
| | |
|---|---|
| `GET /categories` | Active categories with counts |
| `GET /?category=&rarity=&q=&sort=featured\|price-asc\|price-desc\|rarity\|newest\|name\|popular` | Published gifts |
| `GET /:id` | One gift (id or sku) |
| `POST /send` | `{ giftId, recipientId, message?, contextType: profile\|post\|message\|shop, contextId?, idempotencyKey }` → `{ transaction, wallet, duplicate }` |
| `GET /history?direction=sent\|received` | Your gift transactions |
| `GET /transactions/:id` | Receipt (sender, recipient or admin only) |

## Wallet – `/api/wallet`
`GET /` · `GET /transactions?type=` · `POST /daily` · `POST /promo { code }`

Ledger types: `starting_balance`, `daily_reward`, `promo_reward`, `gift_purchase`, `admin_grant`, `admin_deduct`, `refund`, `earnings_conversion`.

## Creator earnings – `/api/earnings` (simulated)
When a gift is sent, its recipient earns `floor(price × CREATOR_SHARE)` (50% by default) in the same database transaction as the purchase. Lab test deliveries and free gifts earn nothing, and a replayed send never earns twice.

| Endpoint | |
|---|---|
| `GET /` | `{ earnings: { available, lifetime, giftsCounted, converted, sharePercent, byDay[14], topGifts, topSupporters, recent } }` |
| `POST /convert` | `{ amount \| all: true, idempotencyKey }` → moves earnings into the wallet 1:1 as an `earnings_conversion` transaction. Returns `{ converted, earnings, wallet, duplicate }`. Asking for more than is available returns 400. A replayed key converts nothing. |

The admin overview (`GET /api/admin/overview`) includes `creatorEarnings: { earned, converted, outstanding, sharePercent, topCreators }`. Gift notifications carry `data.earned`.

## Inventory – `/api/inventory`
`GET /:userId` (respects the owner's privacy setting) · `GET /:userId/showcase` · `GET /:userId/stats` · `GET /:userId/achievements` · `PUT /me/items/:id/favorite { value }` · `PUT /me/items/:id/display { value }` (max 6 displayed)

## Gift Laboratory – `/api/lab` (`lab.access`; writes need `gifts.manage`)
`GET /gifts` (all statuses) · `GET /gifts/:id` · `POST /gifts` · `PATCH /gifts/:id` · `POST /gifts/:id/publish` · `POST /gifts/:id/disable` · `DELETE /gifts/:id` (disables the gift instead if it has already been sent) · `POST /preview` (delivery payload, **no writes**) · `POST /test-delivery { giftId, recipientId, addToInventory? }` (price 0, flagged `is_test`) · `POST /test-notification` · `POST /normalize { animation }`

## Uploads – `/api/uploads/:purpose`
Multipart field `file`. Purposes are `avatar`, `cover` and `post` (PNG/JPEG/WebP/GIF), and `gift` (also SVG; needs `lab.access`). Returns `{ url }`.

## Administration – `/api/admin`
`GET /overview` · `GET /users` · `POST /users { username, displayName?, role, password }` · `PUT /users/:id/password { password }` · `PUT /users/:id/role` · `PUT /users/:id/status` · `GET /gifts` · `GET|POST /categories` · `PUT /categories/:id` · `GET /transactions?kind=gifts|coins&userId=` · `POST /coins/adjust { userId, amount, reason }` · `GET|POST /promo-codes` · `PUT /promo-codes/:code` · `GET /stats/gifts` · `GET /reports` · `POST /reports/:id/resolve` · `GET /posts` · `PUT /posts/:id/hidden { hidden, reason }` · `GET /logs`

## Artwork
`GET /art/gift/:id.svg?size=` · `GET /art/preview.svg?spec=<json>&rarity=` · `GET /art/avatar.svg?seed=&name=` · `GET /art/cover.svg?seed=`

## Realtime – `GET /api/events?token=<token>`
A Server-Sent Events stream. Events: `ready`, `notification` (a notification object), `message` (`{ message, from }`) and `gift`, which carries a delivery payload:

```json
{ "transactionId": "gtx_…", "preview": false, "test": false,
  "gift": { "id": "…", "name": "Storm Orb", "rarity": "rare", "artworkUrl": "/art/gift/….svg", "animation": { "…": "…" } },
  "mysteryBox": null, "sender": { "id": "…", "displayName": "Kai Stormwright" }, "recipient": { "…": "…" },
  "message": "…", "contextType": "profile", "contextId": null, "createdAt": "…" }
```
