// Flying gift: the gift card (or, if another effect owns the card, a canvas ghost) flies along a path to its landing spot.
import { rand, ease } from '../stage.js';

const START = {
  'bottom-left': (w, h) => [-0.1 * w, 1.15 * h], 'bottom-right': (w, h) => [1.1 * w, 1.15 * h],
  left: (w, h) => [-0.15 * w, 0.5 * h], right: (w, h) => [1.15 * w, 0.5 * h],
  top: (w, h) => [0.5 * w, -0.2 * h], bottom: (w, h) => [0.5 * w, 1.2 * h],
};

export default function fly(stage, p, scene, { duration }) {
  const [sx, sy] = START[p.from](stage.w, stage.h);
  const ex = stage.cx, ey = stage.cy;
  const flight = Math.min(1300, duration * 0.42);
  const ownsCard = scene.controller === 'fly';
  const trail = [];
  let impact = -1, pos = [sx, sy], k = 0, time = 0;

  const at = (u) => {
    if (p.path === 'straight') { const e = ease.outCubic(u); return [sx + (ex - sx) * e, sy + (ey - sy) * e]; }
    if (p.path === 'bounce') { const e = ease.outBounce(u); return [sx + (ex - sx) * ease.outCubic(u), sy + (ey - sy) * e]; }
    if (p.path === 'spiral') {
      const e = ease.outCubic(u), r = (1 - e) * 160 * stage.scale, a = u * Math.PI * 5;
      return [sx + (ex - sx) * e + Math.cos(a) * r, sy + (ey - sy) * e + Math.sin(a) * r];
    }
    // arc: quadratic bezier with a high control point
    const e = ease.inOutCubic(u), cx = (sx + ex) / 2, cy = Math.min(sy, ey) - stage.h * 0.35;
    return [(1 - e) ** 2 * sx + 2 * (1 - e) * e * cx + e * e * ex, (1 - e) ** 2 * sy + 2 * (1 - e) * e * cy + e * e * ey];
  };

  if (ownsCard) {
    stage.card.classList.add('nge-flying');
    scene.showCard();
  }

  return {
    update(t, dt) {
      time = t;
      k = Math.min(1, t / flight);
      pos = at(k);
      if (k < 1 && p.trail) for (let i = 0; i < 2; i++) trail.push({ x: pos[0] + rand(-6, 6), y: pos[1] + rand(-6, 6), age: 0, life: rand(350, 700), s: rand(10, 26) * stage.scale });
      trail.forEach((q) => (q.age += dt));
      for (let i = trail.length - 1; i >= 0; i--) if (trail[i].age > trail[i].life) trail.splice(i, 1);
      if (k >= 1 && impact < 0) impact = t;
      const size = p.size * (0.35 + 0.65 * ease.outCubic(k));
      const rot = (1 - ease.outCubic(k)) * p.spin * 360;
      if (ownsCard) {
        stage.card.style.transform = `translate(-50%, -50%) translate(${pos[0] - ex}px, ${pos[1] - ey}px) scale(${size}) rotate(${rot}deg)`;
        if (k >= 1) stage.card.classList.remove('nge-flying');
      }
    },
    draw(ctx) {
      ctx.globalCompositeOperation = 'lighter';
      for (const q of trail) { const a = 1 - q.age / q.life; ctx.globalAlpha = a * 0.8; const s = q.s * (0.5 + a); ctx.drawImage(stage.sprite(p.trailColor), q.x - s / 2, q.y - s / 2, s, s); }
      ctx.globalCompositeOperation = 'source-over';
      if (!ownsCard && stage.img && k < 1) {
        const s = 120 * stage.scale * p.size * (0.4 + 0.6 * k);
        ctx.globalAlpha = 1; ctx.drawImage(stage.img, pos[0] - s / 2, pos[1] - s / 2, s, s);
      }
      if (impact >= 0) {
        const it = (time - impact) / 600;
        if (it < 1) {
          ctx.globalAlpha = (1 - it) * 0.9; ctx.strokeStyle = p.trailColor; ctx.lineWidth = 3 * stage.scale;
          ctx.beginPath(); ctx.arc(ex, ey, (40 + it * 160) * stage.scale, 0, Math.PI * 2); ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
    },
  };
}
