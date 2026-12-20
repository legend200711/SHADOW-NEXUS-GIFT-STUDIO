// Deterministic animation: frame = f(scene document, time). Keyframe tracks (Advanced mode) and
// Simple presets combine into per-object / per-light / per-effect overrides. Used by the editor,
// preview lab and every exporter, so what you see is exactly what you export.
import { sampleTrack, EASINGS } from '@shared/animation-eval.js';
import { EFFECT3D_DEFS } from '@shared/hologram-presets.js';

const TAU = Math.PI * 2;
/** Loop-friendly sine: whole number of cycles per duration, so loops are seamless. */
const cyc = (t, D, period) => { const n = Math.max(1, Math.round(D / period)); return Math.sin((t / D) * n * TAU); };

export function presetEffects(tl) {
  const out = [];
  const D = tl.duration;
  for (const p of tl.presets) {
    const c = p.color;
    const fx = (type, o = {}) => ({ id: `fx_preset_${p.id}_${type}`, type, name: EFFECT3D_DEFS[type].label, enabled: true, target: null, color: c ?? EFFECT3D_DEFS[type].color, color2: EFFECT3D_DEFS[type].color2, intensity: p.intensity, speed: p.speed, size: 1, count: EFFECT3D_DEFS[type].count, offset: [0, 0, 0], start: 0, end: null, seed: 7 + out.length * 131, virtual: true, ...o });
    if (p.id === 'lightning') out.push(fx('blueLightning'));
    if (p.id === 'flames') out.push(fx('blueFlames'));
    if (p.id === 'energyPulse') out.push(fx('energyRings', { count: 3 }));
    if (p.id === 'particleBurst') out.push(fx('energyExplosion', { repeat: D }), fx('magicalParticles', { intensity: p.intensity * 0.7 }));
    if (p.id === 'legendaryEntrance') out.push(fx('lightRays', { color: c ?? '#ffe7a0', end: D }), fx('sparks', { start: Math.round(D * 0.12), color: c ?? '#ffd27a' }), fx('energyExplosion', { start: Math.round(D * 0.08), end: Math.round(D * 0.7), color: c ?? '#fff1c4' }));
    if (p.id === 'glowing') out.push(fx('floatingParticles', { intensity: p.intensity * 0.6, count: 80 }));
  }
  return out;
}

/** The material's "particle aura": a soft cloud of motes in the hologram color around each hologram object. */
export function auraEffects(scene) {
  return scene.objects.filter((o) => o.visible && o.type !== 'group' && o.material.mode === 'hologram' && o.material.particles > 0.02 && !(o.type === 'primitive' && o.primitive.kind === 'platform'))
    .map((o, i) => ({ id: `fx_aura_${o.id}`, type: 'floatingParticles', name: 'Particle aura', enabled: true, target: o.id, color: o.material.color, color2: o.material.accent, intensity: 0.35 + o.material.particles * 0.8, speed: 0.7, size: 0.8, count: Math.round(20 + 90 * o.material.particles), offset: [0, 0, 0], start: 0, end: null, seed: 901 + i * 37, virtual: true }));
}

/** Root (whole gift) transform + material multipliers from Simple presets. */
function presetRoot(tl, t) {
  const D = tl.duration;
  const r = { y: 0, ry: 0, rz: 0, scale: 1, opacity: 1, glow: 1 };
  for (const p of tl.presets) {
    const k = p.intensity, s = p.speed;
    if (p.id === 'floating') { r.y += 0.12 * k * cyc(t, D, 2200 / s); r.rz += 1.5 * k * cyc(t + D / 4, D, 4400 / s); }
    if (p.id === 'rotating') r.ry += 360 * Math.max(1, Math.round(s)) * (t / D);
    if (p.id === 'glowing') r.glow *= 1 + 0.55 * k * (0.5 + 0.5 * cyc(t, D, 1800 / s));
    if (p.id === 'energyPulse') { const q = Math.max(0, cyc(t, D, 1200 / s)); r.scale *= 1 + 0.05 * k * q; r.glow *= 1 + 0.9 * k * q; }
    if (p.id === 'particleBurst') { const ph = (t % D) / D; r.glow *= 1 + 1.4 * k * Math.max(0, 1 - ph * 6); }
    if (p.id === 'legendaryEntrance') {
      const e = Math.min(1, t / (D * 0.35));
      const back = EASINGS.backOut(e);
      r.scale *= 0.15 + 0.85 * back; r.opacity *= Math.min(1, e * 2.5); r.ry += (1 - EASINGS.easeOut(e)) * -540; r.y += (1 - EASINGS.easeOut(e)) * -0.4;
      r.glow *= 1 + 2.5 * Math.max(0, 1 - Math.abs(e - 0.3) * 4);
    }
  }
  return r;
}

const num = (track, t) => sampleTrack(track, t, 'number');
const col = (track, t) => sampleTrack(track, t, 'color');

/**
 * Evaluate the scene at time t (ms).
 * Returns { root, objects: Map<id, {position, rotation, scale, opacity, glow, emission, scanlines, distortion, color, parts}>, lights: Map, effects: [...active], camera }
 */
export function evaluateScene(scene, t) {
  const tl = scene.timeline;
  const root = presetRoot(tl, t);
  const objects = new Map(), lights = new Map(), fxOver = new Map();
  for (const o of scene.objects) objects.set(o.id, { position: [...o.position], rotation: [...o.rotation], scale: [...o.scale], opacity: o.opacity, glow: 1, color: null, parts: {} });
  for (const l of scene.lights) lights.set(l.id, { intensity: l.intensity, color: l.color, position: [...l.position] });
  const camera = { orbit: 0, distance: 0, height: 0, fov: scene.camera.fov };
  for (const tr of tl.tracks) {
    const [tid, part] = tr.target.split(':');
    if (tid === 'camera') { if (tr.prop in camera) camera[tr.prop] = num(tr, t); continue; }
    const o = objects.get(tid);
    if (o) {
      if (part) { const v = num(tr, t), ax = { 'rotation.x': 0, 'rotation.y': 1, 'rotation.z': 2 }[tr.prop]; if (ax != null) (o.parts[part] ??= [0, 0, 0])[ax] = v; continue; }
      const [a, b] = tr.prop.split('.');
      if ((a === 'position' || a === 'rotation') && b) o[a]['xyz'.indexOf(b)] = num(tr, t);
      else if (a === 'scale') { const s = num(tr, t); o.scale = o.scale.map(() => s); }
      else if (a === 'opacity') o.opacity = num(tr, t);
      else if (a === 'material' && b === 'color') o.color = col(tr, t);
      else if (a === 'material' && b === 'glow') o.glow = num(tr, t);
      else if (a === 'material') o[b] = num(tr, t);
      continue;
    }
    const l = lights.get(tid);
    if (l) { const [a, b] = tr.prop.split('.'); if (a === 'position' && b) l.position['xyz'.indexOf(b)] = num(tr, t); else if (a === 'color') l.color = col(tr, t); else if (a === 'intensity') l.intensity = num(tr, t); continue; }
    if (tid.startsWith('fx_')) { const f = fxOver.get(tid) ?? {}; f[tr.prop] = tr.prop === 'color' ? col(tr, t) : num(tr, t); fxOver.set(tid, f); }
  }
  const effects = [...scene.effects, ...presetEffects(tl), ...auraEffects(scene)].filter((f) => f.enabled && t >= f.start && (f.end == null || t < f.end)).map((f) => (fxOver.has(f.id) ? { ...f, ...fxOver.get(f.id) } : f));
  return { root, objects, lights, effects, camera };
}

/** Keyframe times of a target (for timeline diamonds). */
export const trackFor = (scene, target, prop) => scene.timeline.tracks.find((t) => t.target === target && t.prop === prop);
