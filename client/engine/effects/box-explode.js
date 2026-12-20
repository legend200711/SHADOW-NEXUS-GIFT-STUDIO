// Exploding gift box: a wrapped box shakes, the lid blasts off, confetti shards scatter, the gift appears.
import { rand } from '../stage.js';

export default function boxExplode(stage, p, scene, { duration }) {
  const shake = Math.min(p.shake, duration * 0.5);
  const S = 110 * stage.scale;
  const ownsCard = scene.controller === 'boxExplode';
  const colors = [p.ribbonColor, p.boxColor, '#ffffff', stage.rarity.color, stage.rarity.glow];
  let burst = false, burstAt = 0, time = 0;
  const shards = [], lid = { x: 0, y: 0, vx: rand(-0.15, 0.15), vy: -0.7, r: 0, vr: rand(-0.01, 0.01) };

  const doBurst = () => {
    burst = true; burstAt = time;
    const n = Math.round(p.shards * p.intensity);
    for (let i = 0; i < n; i++) {
      const a = rand(0, Math.PI * 2), v = rand(0.2, 0.75) * stage.scale;
      shards.push({ x: stage.cx, y: stage.cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.3 * stage.scale, r: rand(0, 6), vr: rand(-0.02, 0.02), w: rand(5, 12) * stage.scale, h: rand(3, 7) * stage.scale, c: colors[i % colors.length], life: rand(1200, 2200) });
    }
    if (ownsCard) scene.showCard();
  };

  const drawBox = (ctx, ox, oy) => {
    const x = stage.cx - S / 2 + ox, y = stage.cy - S / 2 + oy + S * 0.12;
    ctx.fillStyle = p.boxColor; ctx.strokeStyle = stage.rarity.color; ctx.lineWidth = 2;
    ctx.shadowColor = stage.rarity.color; ctx.shadowBlur = 24;
    ctx.fillRect(x, y, S, S * 0.88); ctx.strokeRect(x, y, S, S * 0.88);
    ctx.shadowBlur = 0;
    ctx.fillStyle = p.ribbonColor; ctx.fillRect(x + S * 0.43, y, S * 0.14, S * 0.88);
  };
  const drawLid = (ctx, ox, oy, rot) => {
    ctx.save();
    ctx.translate(stage.cx + ox, stage.cy - S * 0.38 + oy); ctx.rotate(rot);
    ctx.fillStyle = p.boxColor; ctx.strokeStyle = stage.rarity.color; ctx.lineWidth = 2;
    ctx.fillRect(-S * 0.58, -S * 0.12, S * 1.16, S * 0.24); ctx.strokeRect(-S * 0.58, -S * 0.12, S * 1.16, S * 0.24);
    ctx.fillStyle = p.ribbonColor; ctx.fillRect(-S * 0.07, -S * 0.12, S * 0.14, S * 0.24);
    ctx.beginPath(); ctx.ellipse(-S * 0.16, -S * 0.2, S * 0.16, S * 0.09, -0.4, 0, Math.PI * 2); ctx.ellipse(S * 0.16, -S * 0.2, S * 0.16, S * 0.09, 0.4, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  };

  return {
    update(t, dt) {
      time = t;
      if (!burst && t >= shake) doBurst();
      if (burst) {
        lid.vy += 0.0016 * dt; lid.x += lid.vx * dt; lid.y += lid.vy * dt * stage.scale; lid.r += lid.vr * dt;
        for (const s of shards) { s.vy += 0.0009 * dt * stage.scale; s.x += s.vx * dt; s.y += s.vy * dt; s.r += s.vr * dt; s.life -= dt; }
      }
    },
    draw(ctx) {
      if (!burst) {
        const k = time / Math.max(1, shake);
        const amp = 2 + k * 7;
        const ox = Math.sin(time / 28) * amp * stage.scale, oy = Math.cos(time / 37) * amp * 0.4 * stage.scale;
        const g = 160 * stage.scale * (0.8 + k);
        ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.25 + k * 0.5;
        ctx.drawImage(stage.sprite(stage.rarity.color, 128), stage.cx - g, stage.cy - g, g * 2, g * 2);
        ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
        drawBox(ctx, ox, oy); drawLid(ctx, ox, oy, Math.sin(time / 40) * 0.05 * k);
        return;
      }
      const a = time - burstAt;
      if (a < 500) {
        ctx.globalAlpha = 1 - a / 500; drawBox(ctx, 0, a * 0.1 * stage.scale);
        ctx.globalCompositeOperation = 'lighter';
        const s = (80 + a * 0.9) * stage.scale;
        ctx.drawImage(stage.sprite('#ffffff', 128), stage.cx - s, stage.cy - s, s * 2, s * 2);
        ctx.globalCompositeOperation = 'source-over';
      }
      ctx.globalAlpha = Math.max(0, 1 - a / 1400); drawLid(ctx, lid.x, lid.y, lid.r);
      for (const s of shards) {
        if (s.life <= 0) continue;
        ctx.globalAlpha = Math.min(1, s.life / 400);
        ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.r); ctx.fillStyle = s.c; ctx.fillRect(-s.w / 2, -s.h / 2, s.w, s.h * Math.abs(Math.cos(s.r * 2))); ctx.restore();
      }
      ctx.globalAlpha = 1;
    },
  };
}
