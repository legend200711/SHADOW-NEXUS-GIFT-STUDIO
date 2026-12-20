// Blue lightning: branching bolts via midpoint displacement, multi-pass glow, optional screen flash.
import { rand } from '../stage.js';

function makeBolt(x1, y1, x2, y2, disp, branchChance, depth = 0) {
  let pts = [[x1, y1], [x2, y2]];
  let d = disp;
  for (let k = 0; k < 6; k++) {
    const next = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
      const mx = (ax + bx) / 2, my = (ay + by) / 2;
      const len = Math.hypot(bx - ax, by - ay) || 1;
      const off = rand(-d, d);
      next.push([mx + (-(by - ay) / len) * off, my + ((bx - ax) / len) * off], pts[i + 1]);
    }
    pts = next;
    d *= 0.55;
  }
  const branches = [];
  if (depth < 2) {
    for (let i = 4; i < pts.length - 4; i += 3) {
      if (Math.random() < branchChance * 0.25) {
        const [sx, sy] = pts[i];
        const ang = Math.atan2(y2 - y1, x2 - x1) + rand(-0.9, 0.9);
        const len = Math.hypot(x2 - x1, y2 - y1) * rand(0.15, 0.35);
        branches.push(makeBolt(sx, sy, sx + Math.cos(ang) * len, sy + Math.sin(ang) * len, disp * 0.4, branchChance, depth + 1));
      }
    }
  }
  return { pts, branches, depth };
}

function strokeBolt(ctx, b, color, thick, alpha) {
  const path = () => { ctx.beginPath(); b.pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); };
  const t = thick / (b.depth + 1);
  ctx.strokeStyle = color; ctx.globalAlpha = 0.12 * alpha; ctx.lineWidth = t * 7; path(); ctx.stroke();
  ctx.globalAlpha = 0.45 * alpha; ctx.lineWidth = t * 2.6; path(); ctx.stroke();
  ctx.strokeStyle = '#ffffff'; ctx.globalAlpha = 0.95 * alpha; ctx.lineWidth = Math.max(0.6, t * 0.8); path(); ctx.stroke();
  b.branches.forEach((c) => strokeBolt(ctx, c, color, thick, alpha * 0.8));
}

export default function lightning(stage, p, scene, { duration }) {
  const window = duration * 0.65;
  const strikes = Array.from({ length: p.flicker }, (_, i) => (window / p.flicker) * i + rand(0, 120));
  const bolts = [];
  let flash = 0, next = 0;
  const boltCount = Math.max(1, Math.round(p.bolts * Math.min(1.3, p.intensity)));
  const strike = () => {
    for (let i = 0; i < boltCount; i++) {
      const edge = Math.floor(rand(0, 4));
      const sx = edge === 1 ? stage.w + 10 : edge === 3 ? -10 : rand(0, stage.w);
      const sy = edge === 0 ? -10 : edge === 2 ? stage.h + 10 : rand(0, stage.h * 0.6);
      const r = 40 * stage.scale;
      bolts.push({ b: makeBolt(sx, Math.min(sy, stage.h * 0.2 + rand(-40, 40)), stage.cx + rand(-r, r), stage.cy + rand(-r, r), 90 * stage.scale, p.branches), age: 0, life: rand(160, 320) });
    }
    if (p.flash && p.intensity > 0.6) flash = 1;
  };
  return {
    update(t, dt) {
      while (next < strikes.length && t >= strikes[next]) { strike(); next++; }
      bolts.forEach((b) => (b.age += dt));
      for (let i = bolts.length - 1; i >= 0; i--) if (bolts[i].age > bolts[i].life) bolts.splice(i, 1);
      flash = Math.max(0, flash - dt / 160);
    },
    draw(ctx) {
      if (flash > 0) { ctx.globalAlpha = flash * 0.22; ctx.fillStyle = p.color; ctx.fillRect(0, 0, stage.w, stage.h); }
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      for (const b of bolts) {
        const k = 1 - b.age / b.life;
        strokeBolt(ctx, b.b, p.color, p.thickness * stage.scale + 0.4, k * (Math.random() < 0.15 ? 0.4 : 1));
      }
      if (bolts.length) { const s = 220 * stage.scale; ctx.globalAlpha = 0.5; ctx.drawImage(stage.sprite(p.color, 128), stage.cx - s / 2, stage.cy - s / 2, s, s); }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    },
  };
}
