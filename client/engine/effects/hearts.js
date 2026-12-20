// Floating hearts that rise and sway.
import { rand } from '../stage.js';

function heartPath(ctx, x, y, s) {
  ctx.beginPath();
  ctx.moveTo(x, y + s * 0.35);
  ctx.bezierCurveTo(x - s * 1.1, y - s * 0.35, x - s * 0.45, y - s * 1.05, x, y - s * 0.45);
  ctx.bezierCurveTo(x + s * 0.45, y - s * 1.05, x + s * 1.1, y - s * 0.35, x, y + s * 0.35);
  ctx.closePath();
}

export default function hearts(stage, p, scene, { duration }) {
  const total = Math.min(120, Math.round(p.count * p.intensity));
  const list = Array.from({ length: total }, (_, i) => ({
    born: (i / total) * duration * 0.7 + rand(0, 200),
    x: stage.cx + rand(-0.45, 0.45) * Math.min(stage.w, 900 * stage.scale),
    y0: stage.h + 30,
    v: rand(0.12, 0.26) * p.rise * stage.scale,
    s: rand(10, 22) * p.size * stage.scale,
    sway: rand(0.6, 1.6), ph: rand(0, 6),
    c: Math.random() < 0.6 ? p.color : p.color2,
  }));
  let time = 0;
  return {
    update(t) { time = t; },
    draw(ctx) {
      for (const h of list) {
        const a = time - h.born;
        if (a < 0) continue;
        const y = h.y0 - a * h.v;
        if (y < -40) continue;
        const x = h.x + Math.sin(a / 380 + h.ph) * 22 * h.sway * stage.scale;
        const k = Math.min(1, a / 300) * Math.min(1, (y + 40) / (stage.h * 0.5));
        ctx.globalAlpha = Math.max(0, k) * 0.9;
        ctx.shadowColor = h.c; ctx.shadowBlur = 14;
        ctx.fillStyle = h.c;
        heartPath(ctx, x, y, h.s * (1 + 0.08 * Math.sin(a / 120)));
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.globalAlpha *= 0.6; ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.ellipse(x - h.s * 0.38, y - h.s * 0.45, h.s * 0.14, h.s * 0.09, -0.6, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1; ctx.shadowBlur = 0;
    },
  };
}
