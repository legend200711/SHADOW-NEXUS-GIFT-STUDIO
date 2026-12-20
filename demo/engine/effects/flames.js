// Blue flames: additive flame particles rising from an ellipse around the gift.
import { rand } from '../stage.js';

const mix = (a, b, k) => {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const ch = (s) => Math.round((((pa >> s) & 255) * (1 - k)) + (((pb >> s) & 255) * k));
  return `#${((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, '0')}`;
};

export default function flames(stage, p, scene, { duration }) {
  const list = [];
  const rx = 175 * stage.scale, ry = 46 * stage.scale;
  const baseY = stage.cy + 150 * stage.scale; // around the base of the gift card
  const rate = (p.density * p.intensity) / 160; // particles per ms
  const steps = 6;
  const palette = Array.from({ length: steps }, (_, i) => mix(p.color.slice(0, 7), p.color2.slice(0, 7), i / (steps - 1)));
  let acc = 0, time = 0;
  return {
    update(t, dt) {
      time = t;
      if (t < duration * 0.85) {
        acc += rate * dt;
        while (acc >= 1) {
          acc--;
          const a = rand(0, Math.PI * 2);
          list.push({ x: stage.cx + Math.cos(a) * rx * rand(0.55, 1.05), y: baseY + Math.sin(a) * ry, vy: -rand(0.12, 0.3) * p.height * stage.scale, vx: rand(-0.02, 0.02), age: 0, life: rand(500, 1100) * p.height, size: rand(18, 38) * stage.scale });
        }
      }
      for (const q of list) { q.age += dt; q.x += q.vx * dt + Math.sin((q.age + q.y) / 80) * 0.15; q.y += q.vy * dt; }
      for (let i = list.length - 1; i >= 0; i--) if (list[i].age > list[i].life) list.splice(i, 1);
    },
    draw(ctx) {
      ctx.globalCompositeOperation = 'lighter';
      for (const q of list) {
        const k = q.age / q.life;
        const s = q.size * (1 - k * 0.7);
        ctx.globalAlpha = Math.min(1, (1 - k) * 1.2) * 0.7;
        ctx.drawImage(stage.sprite(palette[Math.min(steps - 1, Math.floor(k * steps))]), q.x - s / 2, q.y - s / 2, s, s);
      }
      const fade = Math.min(1, time / 300) * Math.max(0, Math.min(1, (duration - time) / 600));
      ctx.globalAlpha = 0.35 * fade;
      const s = rx * 3;
      ctx.drawImage(stage.sprite(p.color2.slice(0, 7), 128), stage.cx - s / 2, baseY - s / 2.4, s, s / 1.2);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    },
  };
}
