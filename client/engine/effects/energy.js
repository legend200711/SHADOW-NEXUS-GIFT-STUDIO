// Neon-green energy: expanding pulse rings, orbiting sparks with trails, and a breathing core glow.
import { rand } from '../stage.js';

export default function energy(stage, p, scene, { duration }) {
  const R = 220 * p.radius * stage.scale;
  const period = (duration * 0.7) / p.rings;
  const orbiters = Array.from({ length: Math.round(p.orbiters * Math.min(1.5, p.intensity)) }, () => ({
    r: rand(0.35, 0.6) * R, a: rand(0, Math.PI * 2), v: rand(0.002, 0.005) * (Math.random() < 0.5 ? -1 : 1), tilt: rand(0.35, 1), trail: [],
  }));
  let time = 0;
  return {
    update(t, dt) {
      time = t;
      for (const o of orbiters) {
        o.a += o.v * dt;
        o.trail.push([stage.cx + Math.cos(o.a) * o.r, stage.cy + Math.sin(o.a) * o.r * o.tilt]);
        if (o.trail.length > 14) o.trail.shift();
      }
    },
    draw(ctx) {
      const fade = Math.min(1, time / 250) * Math.min(1, (duration - time) / 500);
      if (fade <= 0) return;
      ctx.globalCompositeOperation = 'lighter';
      // core
      const pulse = 1 + 0.12 * Math.sin(time / 140);
      const cs = R * 1.1 * pulse;
      ctx.globalAlpha = 0.55 * fade;
      ctx.drawImage(stage.sprite(p.color, 128), stage.cx - cs / 2, stage.cy - cs / 2, cs, cs);
      // rings
      for (let i = 0; i < p.rings * 2; i++) {
        const start = i * period * 0.5;
        const lt = time - start;
        if (lt < 0 || lt > 1100) continue;
        const k = lt / 1100;
        const r = 20 * stage.scale + k * R;
        ctx.strokeStyle = p.color;
        ctx.globalAlpha = (1 - k) * 0.25 * fade; ctx.lineWidth = 10 * stage.scale; ctx.beginPath(); ctx.arc(stage.cx, stage.cy, r, 0, Math.PI * 2); ctx.stroke();
        ctx.globalAlpha = (1 - k) * 0.9 * fade; ctx.lineWidth = 2 * stage.scale; ctx.beginPath(); ctx.arc(stage.cx, stage.cy, r, 0, Math.PI * 2); ctx.stroke();
      }
      // orbiters
      for (const o of orbiters) {
        o.trail.forEach(([x, y], i) => {
          const s = (4 + i) * stage.scale * 1.6;
          ctx.globalAlpha = (i / o.trail.length) * 0.8 * fade;
          ctx.drawImage(stage.sprite(p.color), x - s / 2, y - s / 2, s, s);
        });
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    },
  };
}
