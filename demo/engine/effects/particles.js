// Glowing particles: an initial burst plus a gentle trickle, additive-blended glow sprites.
import { rand } from '../stage.js';

export default function particles(stage, p, scene, { duration }) {
  const total = Math.min(500, Math.round(p.count * p.intensity));
  const list = [];
  const spawn = (n) => {
    for (let i = 0; i < n; i++) {
      const a = rand(0, Math.PI * 2);
      const v = rand(0.05, 0.32) * p.spread * stage.scale;
      list.push({ x: stage.cx + rand(-10, 10), y: stage.cy + rand(-10, 10), vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.05 * stage.scale, life: rand(1100, 2400), age: 0, size: p.size * rand(0.6, 1.6) * stage.scale, color: Math.random() < 0.65 ? p.color : p.color2, tw: rand(0, 6) });
    }
  };
  spawn(Math.round(total * 0.65));
  let trickle = total - Math.round(total * 0.65);
  return {
    update(t, dt) {
      if (trickle > 0 && t < duration * 0.5) { const n = Math.min(trickle, Math.ceil((dt / (duration * 0.5)) * total * 0.35) + 0); spawn(n); trickle -= n; }
      for (const q of list) {
        q.age += dt;
        q.vy += p.gravity * 0.01 * dt * stage.scale;
        q.vx *= 0.995; q.vy *= 0.995;
        q.x += q.vx * dt; q.y += q.vy * dt;
      }
      for (let i = list.length - 1; i >= 0; i--) if (list[i].age > list[i].life) list.splice(i, 1);
    },
    draw(ctx) {
      ctx.globalCompositeOperation = 'lighter';
      for (const q of list) {
        const k = 1 - q.age / q.life;
        const s = q.size * 8 * (0.6 + 0.4 * Math.sin(q.age / 90 + q.tw));
        ctx.globalAlpha = Math.max(0, k);
        ctx.drawImage(stage.sprite(q.color), q.x - s / 2, q.y - s / 2, s, s);
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    },
  };
}
