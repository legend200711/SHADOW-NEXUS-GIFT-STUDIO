// Legendary appearance: portal ring, rotating light beams, aura, shockwave; the creature rises from the portal.
import { ease } from '../stage.js';

export default function legendary(stage, p, scene, { duration }) {
  const ownsCard = scene.controller === 'legendary';
  const rise = Math.min(1600, duration * 0.35);
  const portalY = stage.cy + 120 * stage.scale;
  let time = 0;
  scene.legendaryRise = rise;
  if (ownsCard) { stage.card.classList.add('nge-legendary'); scene.showCard(); }
  return {
    update(t) {
      time = t;
      if (ownsCard) {
        const k = ease.outCubic(Math.min(1, t / rise));
        const s = 0.3 + (p.scale * 0.75 - 0.3) * k;
        stage.card.style.transform = `translate(-50%, -50%) translateY(${(1 - k) * 150 * stage.scale}px) scale(${s})`;
        stage.card.style.opacity = Math.min(1, t / 300);
      }
    },
    draw(ctx) {
      const fadeIn = Math.min(1, time / 400), fadeOut = Math.max(0, Math.min(1, (duration - time) / 700));
      const f = fadeIn * fadeOut;
      ctx.globalCompositeOperation = 'lighter';
      // aura
      const as = 420 * stage.scale * (1 + 0.06 * Math.sin(time / 200));
      ctx.globalAlpha = 0.55 * f; ctx.drawImage(stage.sprite(p.aura, 128), stage.cx - as / 2, stage.cy - as / 2, as, as);
      // beams
      const n = Math.round(p.beams * Math.min(1.3, p.intensity));
      const L = Math.hypot(stage.w, stage.h) * 0.7;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + time / 2400;
        const width = (0.05 + 0.03 * Math.sin(time / 300 + i)) ;
        const g = ctx.createLinearGradient(stage.cx, stage.cy, stage.cx + Math.cos(a) * L, stage.cy + Math.sin(a) * L);
        g.addColorStop(0, p.aura + 'aa'); g.addColorStop(1, p.aura + '00');
        ctx.fillStyle = g; ctx.globalAlpha = 0.35 * f;
        ctx.beginPath(); ctx.moveTo(stage.cx, stage.cy);
        ctx.lineTo(stage.cx + Math.cos(a - width) * L, stage.cy + Math.sin(a - width) * L);
        ctx.lineTo(stage.cx + Math.cos(a + width) * L, stage.cy + Math.sin(a + width) * L);
        ctx.closePath(); ctx.fill();
      }
      // portal
      if (p.portal) {
        const pk = Math.min(1, time / 500);
        const rx = 150 * stage.scale * pk, ry = 34 * stage.scale * pk;
        for (let i = 0; i < 3; i++) {
          ctx.strokeStyle = i === 2 ? '#ffffff' : p.aura; ctx.globalAlpha = (i === 0 ? 0.2 : i === 1 ? 0.5 : 0.8) * f;
          ctx.lineWidth = (i === 0 ? 14 : i === 1 ? 5 : 1.5) * stage.scale;
          ctx.beginPath(); ctx.ellipse(stage.cx, portalY, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
        }
      }
      // shockwave when the creature has fully risen
      if (p.shockwave) {
        const st = time - rise;
        if (st > 0 && st < 900) {
          const k = st / 900;
          ctx.strokeStyle = p.aura; ctx.globalAlpha = (1 - k) * f; ctx.lineWidth = (8 - k * 6) * stage.scale;
          ctx.beginPath(); ctx.arc(stage.cx, stage.cy, (60 + k * Math.max(stage.w, stage.h) * 0.6), 0, Math.PI * 2); ctx.stroke();
        }
      }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    },
  };
}
