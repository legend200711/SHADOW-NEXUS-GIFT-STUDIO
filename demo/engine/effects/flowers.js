// Magical flowers: blooms unfold around the gift; petals drift down.
import { rand, ease } from '../stage.js';

export default function flowers(stage, p, scene, { duration }) {
  const n = Math.min(40, Math.round(p.count * Math.min(1.4, p.intensity)));
  const blooms = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2 + rand(-0.3, 0.3);
    const r = rand(110, 300) * stage.scale;
    return { x: stage.cx + Math.cos(a) * r * 1.3, y: stage.cy + Math.sin(a) * r * 0.85, born: rand(0, duration * 0.45), size: rand(14, 30) * stage.scale, rot: rand(0, Math.PI), spin: rand(-0.0006, 0.0006) };
  });
  const petals = p.drift ? Array.from({ length: Math.round(n * 2.5) }, () => ({ x: rand(0, stage.w), born: rand(0, duration * 0.7), v: rand(0.04, 0.1) * stage.scale, s: rand(4, 9) * stage.scale, r: rand(0, 6), vr: rand(-0.004, 0.004), sway: rand(10, 40) })) : [];
  let time = 0;
  const drawBloom = (ctx, b, k) => {
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.rot + time * b.spin);
    const s = b.size * ease.outBack(Math.min(1, k));
    for (let i = 0; i < p.petals; i++) {
      ctx.rotate((Math.PI * 2) / p.petals);
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.ellipse(0, -s * 0.6, s * 0.32, s * 0.62, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = p.color2; ctx.beginPath(); ctx.arc(0, 0, s * 0.28, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  };
  return {
    update(t) { time = t; },
    draw(ctx) {
      const out = Math.max(0, Math.min(1, (duration - time) / 600));
      ctx.shadowColor = p.color; ctx.shadowBlur = 16;
      for (const b of blooms) {
        const a = time - b.born;
        if (a < 0) continue;
        ctx.globalAlpha = Math.min(1, a / 250) * out * 0.95;
        drawBloom(ctx, b, a / 700);
      }
      ctx.shadowBlur = 0;
      for (const q of petals) {
        const a = time - q.born;
        if (a < 0) continue;
        const y = -10 + a * q.v;
        if (y > stage.h + 10) continue;
        ctx.globalAlpha = 0.8 * out;
        ctx.fillStyle = p.color;
        ctx.save(); ctx.translate(q.x + Math.sin(a / 500) * q.sway, y); ctx.rotate(q.r + a * q.vr);
        ctx.beginPath(); ctx.ellipse(0, 0, q.s, q.s * 0.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      }
      // sparkle
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 12; i++) {
        const b = blooms[(i * 7 + Math.floor(time / 300)) % blooms.length];
        if (!b || time < b.born) continue;
        const s = 26 * stage.scale * (0.5 + 0.5 * Math.sin(time / 90 + i));
        ctx.globalAlpha = 0.6 * out;
        ctx.drawImage(stage.sprite(p.color2), b.x - s / 2, b.y - s / 2, s, s);
      }
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
    },
  };
}
