// Premium full-screen reveal: dimmed backdrop, rotating rays and a cinematic collectible card.
export default function reveal(stage, p, scene, { duration }) {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const d = stage.delivery, g = stage.gift;
  stage.layer.classList.add('nge-dim');
  stage.layer.style.setProperty('--backdrop', p.backdrop);
  stage.back.style.pointerEvents = 'auto';
  stage.back.addEventListener('click', () => stage.triggerSkip());

  const rays = document.createElement('div');
  rays.className = 'nge-rays';
  rays.style.setProperty('--ray', p.rayColor);
  if (p.rays) stage.back.appendChild(rays);

  const title = p.title === 'rarity' ? stage.rarity.label : p.title === 'name' ? g.name : '';
  const card = stage.card;
  card.classList.add('nge-reveal');
  if (scene.types.has('legendary')) card.classList.add('nge-rise');
  const info = card.querySelector('.nge-card-info');
  if (title) info.insertAdjacentHTML('afterbegin', `<div class="nge-reveal-title">${esc(title)}</div>`);
  if (p.title === 'rarity') info.querySelector('.nge-card-rarity')?.classList.add('nge-sub');
  card.insertAdjacentHTML('beforeend', '<div class="nge-reveal-hint">Tap to continue</div>');
  setTimeout(() => scene.showCard(), 250);

  let time = 0;
  return {
    update(t) { time = t; rays.style.opacity = String(Math.min(1, t / 500) * Math.max(0, Math.min(1, (duration - t) / 600))); },
    draw() {},
    destroy() { rays.remove(); },
  };
}
