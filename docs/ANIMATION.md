# Nexus Gift Animation Engine

`client/engine/` is a dependency-free ES-module engine. It plays a gift *delivery* either full-screen or inside any element, such as the Gift Laboratory's device frames.

```js
import { NexusGiftEngine } from './engine/nexus-gift-engine.js';

const engine = new NexusGiftEngine({
  container: null,          // null/document.body = full-screen overlay; or any positioned element
  reducedMotion: 'auto',    // 'auto' follows prefers-reduced-motion; true forces the fade-only mode
  intensity: 'normal',      // 'low' | 'normal' | 'high'  (scales particle counts, bolts, etc.)
  allowFullscreen: true,    // false downgrades reveal/legendary to an in-place card
  speed: 1,                 // global playback multiplier (on top of the gift's own speed)
  onStart: (delivery) => {}, onEnd: (delivery) => {},
});

await engine.play({
  gift: { name: 'Storm Orb', rarity: 'rare', artworkUrl: '/art/gift/storm-orb.svg', animation },
  sender: { displayName: 'Kai' }, recipient: { displayName: 'Luna' }, message: 'For you!',
  preview: false, test: false, mysteryBox: null,
});
engine.skip(); engine.stop();
```

Deliveries **queue**, so several gifts arriving at once play one after another. Clicking the card or pressing <kbd>Esc</kbd> skips the current one. Each animation draws on a DPR-aware canvas plus a DOM card, and the layer is removed once it finishes.

The engine sizes the gift from the container's layout size: `scale = clamp(min(w, h) / 720, 0.45, 1.2)`. The 1.2 cap keeps a gift from overwhelming a 12–14″ tablet. Because the Laboratory's device frames lay out at real tablet resolutions (962×601, 1280×800 and 800×1280) and are only shrunk visually, the comparison you see there matches what each device would show.

## Animation config

Each gift stores an animation config. Configs are validated and clamped by `normalizeAnimation()` in `shared/animation-schema.js`, on the server when saving and in the browser when playing.

```json
{
  "duration": 3200,          // 800–15000 ms base timeline
  "speed": 1,                // 0.25–3
  "placement": "center",     // center | toast
  "effects": [
    { "type": "lightning", "bolts": 6, "color": "#4cc9ff", "delay": 0, "intensity": 1, "enabled": true },
    { "type": "fly", "path": "straight", "from": "top" },
    { "type": "particles", "count": 80 }
  ]
}
```

Every effect accepts `enabled`, `delay` (ms) and `intensity` (0.1–2) on top of its own parameters:

| type | Effect | Main parameters |
|---|---|---|
| `fly` | Flying gift | path (arc/straight/spiral/bounce), from, size, spin, trail, trailColor |
| `particles` | Glowing particles | count, color, color2, size, spread, gravity |
| `lightning` | Blue lightning | bolts, color, thickness, branches, flicker (strikes), flash |
| `energy` | Neon-green energy | color, rings, orbiters, radius |
| `flames` | Blue flames | color, color2, height, density |
| `boxExplode` | Exploding gift box | boxColor, ribbonColor, shards, shake |
| `hearts` | Floating hearts | count, color, color2, size, rise |
| `flowers` | Magical flowers | count, color, color2, petals, drift |
| `legendary` | Legendary appearance | aura, beams, portal, scale, shockwave |
| `reveal` | Premium full-screen reveal | title (rarity/name/none), backdrop, rays, rayColor, hold |

At most 12 effects per gift. Unknown types are dropped, and out-of-range values are clamped. If you remove every effect, the config falls back to a simple `fly`.

**Presets:** Simple Fly, Storm Strike, Neon Surge, Heart Shower, Blooming Garden, Surprise Box, Blue Inferno, Legendary Rising (`PRESETS`).

The Gift Laboratory builds its editor controls straight from `EFFECTS`, so a parameter you add to the schema shows up in the editor automatically.

## Accessibility & restraint

- **Reduced motion:** the canvas is hidden and the card simply fades in and out. No flashes, particles or movement. This comes from the user's setting or from `prefers-reduced-motion`.
- **Intensity:** *low* roughly halves particle counts and turns screen flashes off.
- **Full-screen reveals** can be turned off per user, which downgrades them to an in-place card.
- Screen flashes are short and low-opacity, and animations end on their own (most within 3–5 s).
- The overlay has `role="dialog"` and an `aria-label`, such as "Kai sent you Storm Orb".

## Writing a custom effect

An effect is a factory, `(stage, params, scene, { duration }) => { update(t, dt), draw(ctx) }`, that the engine calls once its `delay` has passed. On each animation frame the engine calls `update` and then `draw`. `t` is the ms since the effect started, and `dt` is the ms since the last frame. The timeline length comes from the gift's `duration` and `speed`. `params` already has the effect's `intensity` multiplied by the user's intensity setting.

```js
import { registerEffect } from './engine/nexus-gift-engine.js';

registerEffect('snow', (stage, p, scene, { duration }) => {
  // stage: { ctx, w, h, cx, cy, scale, rarity, card, sprite(color, size) … }
  // scene: shared state between effects, e.g. scene.showCard() to reveal the gift card now
  const flakes = Array.from({ length: Math.round(80 * p.intensity) }, () => ({ x: Math.random() * stage.w, y: -10, v: 0.05 + Math.random() * 0.1 }));
  return {
    update(t, dt) { for (const f of flakes) f.y += f.v * dt * stage.scale; },
    draw(ctx) {
      ctx.globalCompositeOperation = 'lighter';
      for (const f of flakes) ctx.drawImage(stage.sprite('#ffffff'), f.x - 6, f.y - 6, 12, 12);
      ctx.globalCompositeOperation = 'source-over';
    },
  };
});
```

The engine clears the canvas before every frame and removes the layer at the end, so an effect has nothing to clean up. To make your effect editable (and accepted by `normalizeAnimation`), add a matching entry to `EFFECTS` in `shared/animation-schema.js`.
