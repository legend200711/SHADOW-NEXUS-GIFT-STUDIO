// Stage = the layer an animation is drawn on: a DPR-aware canvas + DOM hosts + the gift card.
const loadImage = (src) => new Promise((resolve) => {
  if (!src) return resolve(null);
  const img = new Image();
  const timer = setTimeout(() => resolve(img.complete ? img : null), 2000);
  img.onload = () => { clearTimeout(timer); resolve(img); };
  img.onerror = () => { clearTimeout(timer); resolve(null); };
  img.src = src;
});

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const spriteCache = new Map();

/** A soft radial glow sprite (cached) for additive particle rendering. */
export function glowSprite(color, size = 64) {
  const key = `${color}|${size}`;
  if (spriteCache.has(key)) return spriteCache.get(key);
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.18, color);
  grad.addColorStop(0.5, color + '55');
  grad.addColorStop(1, color + '00');
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  spriteCache.set(key, c);
  return c;
}

export async function createStage({ container, delivery, rarity, placement, intensity }) {
  const fixed = container === document.body;
  const layer = document.createElement('div');
  layer.className = `nge-layer ${fixed ? 'nge-fixed' : 'nge-contained'}`;
  layer.setAttribute('role', 'dialog');
  layer.setAttribute('aria-live', 'polite');
  const gift = delivery.gift ?? {};
  layer.setAttribute('aria-label', `${delivery.sender?.displayName ?? 'Someone'} sent you ${gift.name ?? 'a gift'}`);
  const back = document.createElement('div'); back.className = 'nge-back';
  const canvas = document.createElement('canvas'); canvas.className = 'nge-canvas';
  const dom = document.createElement('div'); dom.className = 'nge-dom';
  layer.append(back, canvas, dom);
  container.appendChild(layer);

  // Layout size (ignores CSS transforms), so scaled-down device previews size the gift as the real device would.
  const w = Math.max(200, layer.clientWidth), h = Math.max(200, layer.clientHeight);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);

  const img = await loadImage(gift.artworkUrl);
  // Capped so a gift never overwhelms a large (12–14") tablet screen.
  const scale = Math.max(0.45, Math.min(1.2, Math.min(w, h) / 720));
  const toast = placement === 'toast';
  const cx = toast ? w - 150 * scale - 20 : w / 2;
  const cy = toast ? h - 150 * scale - 20 : h / 2;

  const card = document.createElement('div');
  card.className = `nge-card nge-r-${gift.rarity ?? 'common'}${delivery.preview ? ' nge-preview' : ''}`;
  card.style.setProperty('--r', rarity.color);
  card.style.setProperty('--rg', rarity.glow);
  card.style.setProperty('--s', scale);
  card.style.left = `${cx}px`;
  card.style.top = `${cy}px`;
  const mystery = delivery.mysteryBox ? `<div class="nge-card-tag">Revealed from ${esc(delivery.mysteryBox.name)}</div>` : '';
  card.innerHTML = `
    <div class="nge-card-art">${img ? `<img src="${esc(gift.artworkUrl)}" alt="">` : '<div class="nge-card-fallback">🎁</div>'}</div>
    <div class="nge-card-info">
      <div class="nge-card-rarity">${esc(rarity.label)}${delivery.test ? ' · TEST' : ''}${delivery.preview ? ' · PREVIEW' : ''}</div>
      <div class="nge-card-name">${esc(gift.name ?? 'Gift')}</div>
      ${mystery}
      <div class="nge-card-from">from <strong>${esc(delivery.sender?.displayName ?? 'Someone')}</strong>${delivery.recipient ? ` to <strong>${esc(delivery.recipient.displayName)}</strong>` : ''}</div>
      ${delivery.message ? `<div class="nge-card-msg">“${esc(delivery.message)}”</div>` : ''}
    </div>`;
  dom.appendChild(card);

  let skipHandler = null;
  card.addEventListener('click', () => skipHandler?.());

  return {
    layer, back, canvas, dom, ctx, card, img, w, h, cx, cy, scale, dpr, rarity, intensity, delivery, gift,
    clear() { ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.clearRect(0, 0, w, h); },
    sprite: glowSprite,
    onSkip(fn) { skipHandler = fn; },
    triggerSkip() { skipHandler?.(); },
    destroy() { layer.remove(); },
  };
}

// Shared math helpers for effects
export const rand = (a, b) => a + Math.random() * (b - a);
export const clamp01 = (v) => Math.max(0, Math.min(1, v));
export const ease = {
  outCubic: (t) => 1 - Math.pow(1 - t, 3),
  inOutCubic: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  outBack: (t) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); },
  outBounce: (t) => { const n = 7.5625, d = 2.75; if (t < 1 / d) return n * t * t; if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75; if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375; return n * (t -= 2.625 / d) * t + 0.984375; },
};
