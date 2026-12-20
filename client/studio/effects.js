// Effect renderers. Each is stateless: it draws effect state computed from (time, seed, params) only, so any frame
// can be rendered in any order (scrubbing, looping, exporting). ctx is in document units with the gift's root motion
// applied. env: { t, p, dur, time, docW, docH, box{x,y,w,h,cx,cy}, silhouette (canvas, whole doc), scale, quality, seed, params }
import { hash01, rng, rgba, parseColor } from '/shared/animation-eval.js';

const TAU = Math.PI * 2;
const sprites = new Map();
/** Soft round sprite (radial gradient) for particles. */
function sprite(color, hard = 0) {
  const k = `${color}|${hard}`;
  let c = sprites.get(k);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, rgba(color, 1));
  g.addColorStop(Math.min(0.9, 0.15 + hard * 0.6), rgba(color, hard ? 0.9 : 0.55));
  g.addColorStop(1, rgba(color, 0));
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  sprites.set(k, c);
  if (sprites.size > 200) sprites.delete(sprites.keys().next().value);
  return c;
}
const dot = (ctx, img, x, y, r, a = 1) => { if (r <= 0 || a <= 0) return; const ga = ctx.globalAlpha; ctx.globalAlpha = ga * Math.min(1, a); ctx.drawImage(img, x - r, y - r, r * 2, r * 2); ctx.globalAlpha = ga; };
const radius = (b) => Math.max(b.w, b.h) / 2;
const unit = (e) => (Math.min(e.docW, e.docH) / 1024) * e.params.size;
const n = (e, count) => Math.max(1, Math.round(count * e.quality));
const mixColor = (a, b, t) => { const A = parseColor(a), B = parseColor(b); return `rgb(${A[0] + (B[0] - A[0]) * t | 0},${A[1] + (B[1] - A[1]) * t | 0},${A[2] + (B[2] - A[2]) * t | 0})`; };

function tinted(e, color) {
  const s = e.silhouette;
  const c = document.createElement('canvas');
  c.width = s.width; c.height = s.height;
  const x = c.getContext('2d');
  x.drawImage(s, 0, 0);
  x.globalCompositeOperation = 'source-in';
  x.fillStyle = color;
  x.fillRect(0, 0, c.width, c.height);
  return c;
}

function boltPath(r, x0, y0, x1, y1, disp, depth) {
  let pts = [[x0, y0], [x1, y1]];
  for (let d = 0; d < depth; d++) {
    const next = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1], [bx, by] = pts[i];
      const len = Math.hypot(bx - ax, by - ay);
      const off = (r() - 0.5) * disp * len;
      next.push([(ax + bx) / 2 - ((by - ay) / len) * off, (ay + by) / 2 + ((bx - ax) / len) * off], [bx, by]);
    }
    pts = next;
  }
  return pts;
}
function strokePts(ctx, pts, w, color, alpha) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.lineWidth = w; ctx.strokeStyle = color; ctx.globalAlpha = alpha; ctx.stroke();
}

export const EFFECT_RENDERERS = {
  lightning(ctx, e) {
    const P = e.params, b = e.box, R = radius(b), u = unit(e);
    const time = e.t * P.speed, epoch = Math.floor(time / 140);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    let struck = false;
    for (let i = 0; i < P.bolts; i++) {
      const h = hash01(e.seed, epoch, i);
      if (h < 0.42) continue;
      struck = true;
      const r = rng(Math.floor(h * 1e9));
      let x0, y0, x1, y1;
      if (P.mode === 'arc') {
        const a0 = r() * TAU, a1 = a0 + (0.6 + r()) * 1.6;
        x0 = b.cx + Math.cos(a0) * R * 0.9; y0 = b.cy + Math.sin(a0) * R * 0.9; x1 = b.cx + Math.cos(a1) * R * 0.9; y1 = b.cy + Math.sin(a1) * R * 0.9;
      } else if (P.mode === 'storm') {
        const a = r() * TAU;
        x0 = b.cx + Math.cos(a) * R * 2.4; y0 = b.cy + Math.sin(a) * R * 2.4; x1 = b.cx + (r() - 0.5) * b.w * 0.5; y1 = b.cy + (r() - 0.5) * b.h * 0.5;
      } else {
        x0 = b.cx + (r() - 0.5) * b.w * 1.6; y0 = b.y - R * (0.8 + r()); x1 = b.cx + (r() - 0.5) * b.w * 0.6; y1 = b.cy + (r() - 0.3) * b.h * 0.4;
      }
      const pts = boltPath(r, x0, y0, x1, y1, 0.55, 6);
      const w = P.thickness * u * (0.7 + P.intensity * 0.5);
      const fade = 1 - ((time % 140) / 140) * 0.6;
      strokePts(ctx, pts, w * 5, P.color, 0.18 * P.intensity * fade);
      strokePts(ctx, pts, w * 2.2, P.color, 0.55 * fade);
      strokePts(ctx, pts, w, P.core, 0.95 * fade);
      const branches = Math.round(P.branches * 4);
      for (let k = 0; k < branches; k++) {
        const s = pts[Math.floor(r() * pts.length * 0.7) + 1] ?? pts[1];
        const a = Math.atan2(y1 - y0, x1 - x0) + (r() - 0.5) * 1.8, len = R * (0.2 + r() * 0.45);
        const bp = boltPath(r, s[0], s[1], s[0] + Math.cos(a) * len, s[1] + Math.sin(a) * len, 0.6, 4);
        strokePts(ctx, bp, w * 1.6, P.color, 0.4 * fade);
        strokePts(ctx, bp, w * 0.6, P.core, 0.8 * fade);
      }
    }
    if (P.flash && struck && time % 140 < 35) { ctx.globalAlpha = 0.07 * P.intensity; ctx.fillStyle = P.color; ctx.fillRect(-e.docW, -e.docH, e.docW * 3, e.docH * 3); }
    ctx.globalAlpha = 1;
  },

  blueFlames(ctx, e) {
    const P = e.params, b = e.box, R = radius(b), u = unit(e);
    const count = n(e, P.density), life = 900 / P.speed;
    const outer = sprite(P.color), core = sprite(P.core);
    for (let i = 0; i < count; i++) {
      const off = hash01(e.seed, i, 1), age = (e.t + off * life) % life, k = age / life;
      let x, y;
      const h = hash01(e.seed, i, 2);
      if (P.source === 'ring') { const a = h * TAU; x = b.cx + Math.cos(a) * R * 0.8; y = b.cy + Math.sin(a) * R * 0.8; }
      else if (P.source === 'outline') { const a = h * TAU; x = b.cx + Math.cos(a) * b.w * 0.45; y = b.cy + Math.sin(a) * b.h * 0.45; }
      else { x = b.x + b.w * (0.1 + h * 0.8); y = b.y + b.h * 0.92; }
      const rise = k * R * 1.3 * P.height;
      x += Math.sin(k * 6 + h * 20 + e.t * 0.004) * 10 * u * P.size;
      y -= rise;
      const size = (1 - k) * (34 + hash01(e.seed, i, 3) * 30) * u * P.intensity;
      dot(ctx, outer, x, y, size * 1.6, (1 - k) * 0.55);
      if (k < 0.55) dot(ctx, core, x, y, size * 0.7, (1 - k / 0.55) * 0.9);
    }
  },

  greenEnergy(ctx, e) {
    const P = e.params, b = e.box, R = radius(b), u = unit(e);
    for (let k = 0; k < P.rings; k++) {
      const ph = (e.t * P.speed / 1500 + k / P.rings) % 1;
      ctx.beginPath();
      ctx.ellipse(b.cx, b.cy, R * (0.55 + ph * 0.9), R * (0.55 + ph * 0.9) * 0.92, 0, 0, TAU);
      ctx.strokeStyle = k % 2 ? P.color2 : P.color;
      ctx.globalAlpha = (1 - ph) * 0.7 * P.intensity;
      ctx.lineWidth = (6 - ph * 4) * u;
      ctx.shadowColor = P.color; ctx.shadowBlur = 18 * e.scale * u;
      ctx.stroke();
    }
    ctx.shadowBlur = 0; ctx.globalAlpha = 1;
    const sp = sprite(P.color, 0.3), sp2 = sprite(P.color2, 0.3);
    for (let i = 0; i < P.orbiters; i++) {
      const a = e.t * P.speed * 0.0016 * (1 + hash01(e.seed, i) * 0.5) + (i / P.orbiters) * TAU;
      const rr = R * (0.72 + 0.12 * Math.sin(e.t * 0.002 + i));
      dot(ctx, i % 2 ? sp2 : sp, b.cx + Math.cos(a) * rr, b.cy + Math.sin(a) * rr * 0.9, (5 + 4 * hash01(e.seed, i, 4)) * u, 0.9 * P.intensity);
    }
  },

  smoke(ctx, e) {
    const P = e.params, b = e.box, R = radius(b), u = unit(e);
    const life = 3200 / P.speed, img = sprite(P.color, 0);
    for (let i = 0; i < n(e, P.density); i++) {
      const off = hash01(e.seed, i, 1), age = (e.t + off * life) % life, k = age / life;
      const x = b.cx + (hash01(e.seed, i, 2) - 0.5) * b.w * 0.9 * P.spread + Math.sin(k * 4 + i) * 30 * u;
      const y = b.y + b.h * 0.85 - k * R * 1.4 * P.rise;
      const size = (60 + k * 160) * u * (0.6 + hash01(e.seed, i, 3) * 0.8);
      dot(ctx, img, x, y, size, Math.sin(k * Math.PI) * 0.35 * P.intensity);
    }
  },

  mist(ctx, e) {
    const P = e.params, u = unit(e), img = sprite(P.color, 0);
    const band = P.position === 'top' ? [0, P.height] : P.position === 'middle' ? [0.5 - P.height / 2, 0.5 + P.height / 2] : P.position === 'full' ? [0, 1] : [1 - P.height, 1];
    const W = e.docW * 1.4;
    for (let i = 0; i < n(e, P.density); i++) {
      const sp = (0.02 + hash01(e.seed, i, 1) * 0.03) * P.speed;
      const x = ((hash01(e.seed, i, 2) * W + e.t * sp) % W) - e.docW * 0.2;
      const y = e.docH * (band[0] + (band[1] - band[0]) * hash01(e.seed, i, 3)) + Math.sin(e.t * 0.0007 + i) * 12 * u;
      dot(ctx, img, x, y, (180 + hash01(e.seed, i, 4) * 220) * u, 0.22 * P.intensity * (0.6 + 0.4 * Math.sin(e.t * 0.001 + i * 2)));
    }
  },

  sparks(ctx, e) {
    const P = e.params, b = e.box, R = radius(b), u = unit(e);
    const T = e.t / 1000, life = 1.1 / Math.sqrt(P.speed), rate = P.rate * e.quality;
    const first = Math.max(0, Math.floor((T - life) * rate)), last = Math.floor(T * rate);
    ctx.lineCap = 'round';
    for (let i = first; i <= last; i++) {
      const age = (T - i / rate) * P.speed;
      if (age < 0 || age > life * P.speed) continue;
      let x0 = b.cx, y0 = b.cy;
      const h1 = hash01(e.seed, i, 1), h2 = hash01(e.seed, i, 2);
      if (P.from === 'base') { x0 = b.x + b.w * h1; y0 = b.y + b.h * 0.95; }
      if (P.from === 'outline') { const a = h1 * TAU; x0 = b.cx + Math.cos(a) * b.w * 0.45; y0 = b.cy + Math.sin(a) * b.h * 0.45; }
      const a = -Math.PI / 2 + (h2 - 0.5) * 2.4 * P.spread;
      const v = R * (1.1 + hash01(e.seed, i, 3) * 1.4);
      const g = R * 2.4 * P.gravity;
      const x = x0 + Math.cos(a) * v * age, y = y0 + Math.sin(a) * v * age + 0.5 * g * age * age;
      const vx = Math.cos(a) * v, vy = Math.sin(a) * v + g * age;
      const k = age / (life * P.speed), len = 0.03;
      ctx.globalAlpha = (1 - k) * P.intensity;
      ctx.strokeStyle = P.color; ctx.lineWidth = 3.2 * u;
      ctx.beginPath(); ctx.moveTo(x - vx * len, y - vy * len); ctx.lineTo(x, y); ctx.stroke();
      ctx.strokeStyle = P.color2; ctx.lineWidth = 1.3 * u; ctx.stroke();
    }
    ctx.globalAlpha = 1;
  },

  glowOutline(ctx, e) {
    const P = e.params;
    const pulse = 1 - P.pulse * 0.5 * (1 + Math.sin((e.t * P.speed * TAU) / 1100));
    const sil = tinted(e, P.color);
    ctx.filter = `blur(${Math.max(0.5, P.width * e.scale * 0.5 * P.size)}px)${P.cycleHue ? ` hue-rotate(${(e.t * 0.12 * P.speed) % 360}deg)` : ''}`;
    const passes = Math.max(1, Math.round(P.intensity * 2));
    ctx.globalAlpha *= Math.min(1, pulse * P.intensity + 0.15);
    for (let i = 0; i < passes; i++) ctx.drawImage(sil, 0, 0, e.docW, e.docH);
    ctx.filter = 'none';
  },

  particleExplosion(ctx, e) {
    const P = e.params, b = e.box, R = radius(b), u = unit(e);
    const age = ((e.t - P.at * e.dur) / 1000) * P.speed;
    if (age < 0) return;
    const c1 = sprite(P.color, 0.25), c2 = sprite(P.color2, 0.25), white = sprite('#ffffff', 0.4);
    const count = n(e, P.count);
    for (let i = 0; i < count; i++) {
      const life = 0.7 + hash01(e.seed, i, 1) * 1.1;
      if (age > life) continue;
      const a = hash01(e.seed, i, 2) * TAU, sp = R * (1.2 + hash01(e.seed, i, 3) * 2.6) * P.power;
      const dist = (sp * (1 - Math.exp(-2.6 * age))) / 2.6;
      const x = b.cx + Math.cos(a) * dist, y = b.cy + Math.sin(a) * dist + 0.5 * R * 1.5 * P.gravity * age * age;
      const k = age / life;
      dot(ctx, i % 3 ? c1 : c2, x, y, (4 + hash01(e.seed, i, 4) * 9) * u * (1 - k * 0.6), (1 - k) * P.intensity);
      if (i % 5 === 0) dot(ctx, white, x, y, 2.5 * u, (1 - k));
    }
    if (P.shockwave && age < 0.7) {
      ctx.beginPath();
      ctx.arc(b.cx, b.cy, R * (0.4 + age * 3.2), 0, TAU);
      ctx.lineWidth = 14 * u * (1 - age / 0.7);
      ctx.strokeStyle = P.color;
      ctx.globalAlpha = (1 - age / 0.7) * 0.8 * P.intensity;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  },

  magicEnergy(ctx, e) {
    const P = e.params, b = e.box, R = radius(b) * P.radius, u = unit(e);
    ctx.lineCap = 'round';
    const star = sprite('#ffffff', 0.5);
    for (let s = 0; s < P.swirls; s++) {
      const tilt = (s / P.swirls) * Math.PI;
      const pts = [];
      for (let k = 0; k < 36; k++) {
        const a = e.t * P.speed * 0.0024 + (s * TAU) / P.swirls - k * 0.07;
        const rr = R * (0.85 + 0.12 * Math.sin(a * 3 + s));
        const ex = Math.cos(a) * rr, ey = Math.sin(a) * rr * 0.38;
        pts.push([b.cx + ex * Math.cos(tilt) - ey * Math.sin(tilt), b.cy + ex * Math.sin(tilt) + ey * Math.cos(tilt)]);
      }
      for (let k = 1; k < pts.length; k++) {
        const f = 1 - k / pts.length;
        ctx.beginPath(); ctx.moveTo(...pts[k - 1]); ctx.lineTo(...pts[k]);
        ctx.strokeStyle = mixColor(P.color, P.color2, k / pts.length);
        ctx.lineWidth = (2 + 7 * f) * u;
        ctx.globalAlpha = f * 0.85 * P.intensity;
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      if (P.sparkle) for (let k = 0; k < 6; k++) dot(ctx, star, pts[k * 3][0] + (hash01(e.seed, s, k + Math.floor(e.t / 90)) - 0.5) * 16 * u, pts[k * 3][1] + (hash01(e.seed, k, s) - 0.5) * 16 * u, (5 - k * 0.6) * u, P.intensity);
    }
  },

  holographic(ctx, e) {
    const P = e.params, W = e.silhouette.width, H = e.silhouette.height;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const x = c.getContext('2d');
    const shift = ((e.t * P.speed) / 2200) % 1;
    const g = x.createLinearGradient(-W + shift * 2 * W, 0, shift * 2 * W, H);
    for (let i = 0; i <= 6; i++) g.addColorStop(i / 6, [P.color, '#ffffff', P.color2, P.color, '#ffffff', P.color2, P.color][i]);
    x.globalAlpha = 0.55 * P.shimmer;
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.globalAlpha = 1;
    if (P.scanlines) {
      x.fillStyle = rgba(P.color, 0.35);
      const step = Math.max(3, Math.round(6 * e.scale));
      const o = Math.floor((e.t * 0.05 * P.speed) % step);
      for (let y = o; y < H; y += step) x.fillRect(0, y, W, Math.max(1, step / 3));
    }
    x.globalCompositeOperation = 'destination-in';
    x.drawImage(e.silhouette, 0, 0);
    ctx.globalAlpha *= Math.min(1, P.intensity);
    ctx.drawImage(c, 0, 0, e.docW, e.docH);
    const epoch = Math.floor(e.t * P.speed / 180);
    if (P.glitch > 0 && hash01(e.seed, epoch) < P.glitch * 0.5) {
      const sil = tinted(e, P.color2), r = rng(e.seed + epoch);
      for (let i = 0; i < 4; i++) {
        const sy = r() * H, sh = H * (0.03 + r() * 0.08), dx = (r() - 0.5) * 0.06 * e.docW;
        ctx.globalAlpha = 0.6 * P.intensity;
        ctx.drawImage(sil, 0, sy, W, sh, dx, (sy / H) * e.docH, e.docW, (sh / H) * e.docH);
      }
    }
    ctx.globalAlpha = 1;
  },

  lightRays(ctx, e) {
    const P = e.params, b = e.box, R = radius(b);
    const len = R * 2.3 * P.length, base = (e.t / 1000) * P.spin * P.speed;
    for (let i = 0; i < P.rays; i++) {
      const a = base + (i / P.rays) * TAU + hash01(e.seed, i) * 0.3;
      const wdt = (0.05 + hash01(e.seed, i, 2) * 0.09) * (1 + P.size * 0.2);
      const g = ctx.createRadialGradient(b.cx, b.cy, R * 0.2, b.cx, b.cy, len);
      g.addColorStop(0, rgba(P.color, 0.75)); g.addColorStop(1, rgba(P.color, 0));
      ctx.fillStyle = g;
      ctx.globalAlpha = P.intensity * (0.45 + 0.35 * Math.sin(e.t * 0.002 * P.speed + i * 1.7));
      ctx.beginPath(); ctx.moveTo(b.cx, b.cy);
      ctx.arc(b.cx, b.cy, len, a - wdt, a + wdt);
      ctx.closePath(); ctx.fill();
    }
    ctx.globalAlpha = 1;
  },

  floatingParticles(ctx, e) {
    const P = e.params, b = e.box, R = radius(b), u = unit(e);
    const c1 = sprite(P.color, 0.35), c2 = sprite(P.color2, 0.35), life = 4200 / P.speed;
    const canvas = P.area === 'canvas';
    for (let i = 0; i < n(e, P.count); i++) {
      const off = hash01(e.seed, i, 1), age = (e.t + off * life) % life, k = age / life;
      const x0 = canvas ? hash01(e.seed, i, 2) * e.docW : b.cx + (hash01(e.seed, i, 2) - 0.5) * R * 2.6;
      const y0 = canvas ? e.docH : b.y + b.h + R * 0.2;
      const rise = canvas ? e.docH * 1.1 : R * 2.4;
      const x = x0 + Math.sin(k * TAU * (0.6 + hash01(e.seed, i, 3)) + i) * 24 * u * P.sway, y = y0 - k * rise;
      dot(ctx, i % 2 ? c2 : c1, x, y, (3 + hash01(e.seed, i, 4) * 6) * u, Math.sin(k * Math.PI) * P.intensity);
    }
  },

  shadowReveal(ctx, e) {
    const P = e.params, b = e.box;
    const p = Math.min(1, e.p * P.speed);
    const eased = 1 - (1 - p) ** 2;
    const W = e.silhouette.width, H = e.silhouette.height, s = W / e.docW;
    const mask = document.createElement('canvas');
    mask.width = W; mask.height = H;
    const m = mask.getContext('2d');
    const soft = P.softness;
    let g;
    const X0 = b.x * s, Y0 = b.y * s, X1 = (b.x + b.w) * s, Y1 = (b.y + b.h) * s;
    if (P.direction === 'radial') {
      g = m.createRadialGradient(b.cx * s, b.cy * s, 0, b.cx * s, b.cy * s, Math.max(b.w, b.h) * s * 0.75);
    } else {
      const d = { up: [0, Y1, 0, Y0], down: [0, Y0, 0, Y1], left: [X1, 0, X0, 0], right: [X0, 0, X1, 0] }[P.direction] ?? [0, Y1, 0, Y0];
      g = m.createLinearGradient(...d);
    }
    const edge = eased * (1 + soft) - soft;
    const stop = (v) => Math.max(0, Math.min(1, v));
    // transparent (revealed) before the edge, dark after it
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(stop(edge), 'rgba(0,0,0,0)');
    g.addColorStop(stop(edge + soft), 'rgba(0,0,0,1)');
    g.addColorStop(1, 'rgba(0,0,0,1)');
    m.fillStyle = g; m.fillRect(0, 0, W, H);
    m.globalCompositeOperation = 'source-in';
    m.fillStyle = P.color; m.fillRect(0, 0, W, H);
    m.globalCompositeOperation = 'destination-in';
    m.filter = `blur(${8 * e.scale}px)`;
    m.drawImage(e.silhouette, 0, 0);
    m.filter = 'none';
    ctx.drawImage(mask, 0, 0, e.docW, e.docH);
    if (p < 1) {
      // glowing edge band
      const band = document.createElement('canvas');
      band.width = W; band.height = H;
      const bx = band.getContext('2d');
      const g2 = P.direction === 'radial' ? bx.createRadialGradient(b.cx * s, b.cy * s, 0, b.cx * s, b.cy * s, Math.max(b.w, b.h) * s * 0.75) : bx.createLinearGradient(...({ up: [0, Y1, 0, Y0], down: [0, Y0, 0, Y1], left: [X1, 0, X0, 0], right: [X0, 0, X1, 0] }[P.direction] ?? [0, Y1, 0, Y0]));
      g2.addColorStop(stop(edge - 0.04), 'rgba(0,0,0,0)'); g2.addColorStop(stop(edge + soft / 2), 'rgba(0,0,0,1)'); g2.addColorStop(stop(edge + soft + 0.04), 'rgba(0,0,0,0)');
      bx.fillStyle = g2; bx.fillRect(0, 0, W, H);
      bx.globalCompositeOperation = 'source-in'; bx.fillStyle = P.edge; bx.fillRect(0, 0, W, H);
      bx.globalCompositeOperation = 'destination-in'; bx.drawImage(e.silhouette, 0, 0);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha *= P.intensity;
      ctx.filter = `blur(${3 * e.scale}px)`;
      ctx.drawImage(band, 0, 0, e.docW, e.docH);
      ctx.filter = 'none';
      ctx.drawImage(band, 0, 0, e.docW, e.docH);
    }
  },

  flash(ctx, e) {
    const P = e.params, b = e.box;
    const d = (e.p - P.at) / Math.max(0.01, P.length);
    if (d < 0 || d > 1) return;
    const a = (d < 0.15 ? d / 0.15 : (1 - d) ** 2 / 0.7225) * P.intensity;
    const g = ctx.createRadialGradient(b.cx, b.cy, 0, b.cx, b.cy, Math.max(e.docW, e.docH));
    g.addColorStop(0, rgba(P.color, Math.min(1, a))); g.addColorStop(0.5, rgba(P.color, Math.min(1, a * 0.5))); g.addColorStop(1, rgba(P.color, 0));
    ctx.fillStyle = g;
    ctx.fillRect(-e.docW, -e.docH, e.docW * 3, e.docH * 3);
  },
};
