# Integrating the exported gift system

`npm run export` writes a self-contained bundle to `dist/gift-system-export/`. It is built from the studio's local database, so gifts you created or edited in the Gift Laboratory are included. Add `--include-disabled` to export draft and disabled gifts too.

```
gift-system-export/
├── catalog.json            categories, rarities and every gift (price, rarity, availability, art spec, animation config, artwork path)
├── artwork/                512 px SVG for each gift (+ custom/ for uploaded artwork)
├── animation-schema.json   effect parameters, ranges and presets (for building editors or validators)
├── engine/                 Nexus Gift Animation Engine (ES modules) + engine.css
├── shared/                 rarity.js, animation-schema.js, gift-art.js (used by the engine; gift-art can render artwork at runtime)
├── assets/                 self-hosted fonts used by the gift card (optional)
├── schema/gifting.sql      tables for categories, gifts, wallets, coin ledger, promo codes, gift transactions, inventory, achievements
├── demo.html               standalone animation demo for every exported gift
└── manifest.json           file list with SHA-256 checksums
```

To try it, serve the folder over HTTP and open `demo.html`:

```bash
cd dist/gift-system-export && python3 -m http.server 8080   # → http://localhost:8080/demo.html
```

## 1. Playing gift animations

```html
<link rel="stylesheet" href="/gift-system/engine/engine.css">
<script type="module">
  import { NexusGiftEngine } from '/gift-system/engine/nexus-gift-engine.js';
  const engine = new NexusGiftEngine({ reducedMotion: 'auto' });

  const catalog = await (await fetch('/gift-system/catalog.json')).json();
  const gift = catalog.gifts.find((g) => g.sku === 'storm-orb');

  engine.play({
    gift: { name: gift.name, rarity: gift.rarity, artworkUrl: '/gift-system/' + gift.artwork, animation: gift.animation },
    sender: { displayName: 'Kai' },
    message: 'For you!',
  });
</script>
```

Keep `engine/` and `shared/` side by side in the same folder, because the engine imports `../shared/…`. Passing the user's accessibility preferences (`reducedMotion`, `intensity`, `allowFullscreen`, `speed`) is described in [ANIMATION.md](ANIMATION.md).

## 2. Data model

`schema/gifting.sql` uses the SQLite dialect, and its foreign keys point to a host `users(id)` table. When you move it to another database:
- keep `wallets.balance` with a `CHECK (balance >= 0)` (or an equivalent constraint)
- keep a **unique** `idempotency_key` on both `coin_transactions` and `gift_transactions`
- send a gift as **one** database transaction: debit the wallet, add the coin ledger row, add the gift transaction, add the inventory item, decrement stock. `server/src/modules/gifting/service.js` and `wallet/service.js` are the reference implementation.

## 3. Server-side flow to replicate

1. Check the gift is purchasable: published, inside its availability window, and in stock.
2. Reject gifts to yourself, and check that the context (post or conversation) belongs to the recipient.
3. Build the idempotency key on the server from the authenticated sender and a client key: `gift:<sender>:<clientKey>`. Replaying the same key returns the original transaction and charges nothing.
4. Debit the wallet, or return `402 insufficient_funds` without changing anything.
5. For a mystery gift, pick a gift from `mysteryPool` by weight and record both the box and the revealed gift.
6. Create the inventory item and the notification, then push a **delivery payload** to the recipient (format in [API.md](API.md#realtime--get-apieventstokentoken)) and play it with the engine.

## 4. Before going beyond simulation

This prototype uses **simulated coins only**. Before you connect it to anything real (production users, payments or app-store purchases), do all of the following:
- review the system for security and compliance
- add a proper payment provider with server-side receipt validation
- add the rules your jurisdiction requires for virtual currency and loot-box style mystery items, such as showing odds and age limits

Moving the system to another platform is a separate, deliberate step. Nothing in this export connects to any existing service.
