/**
 * Nexus Gift Animation Engine
 * ---------------------------------------------------------------------------
 * A reusable, dependency-free engine that plays configurable gift animations
 * either full-screen (container = document.body) or inside any element
 * (e.g. device previews in the Gift Laboratory).
 *
 *   import { NexusGiftEngine } from './engine/nexus-gift-engine.js';
 *   const engine = new NexusGiftEngine({ reducedMotion: 'auto' });
 *   await engine.play({ gift: { name, rarity, artworkUrl, animation }, sender, message });
 *
 * Every effect is a plugin registered with registerEffect(type, factory).
 * Accessibility: reduced motion ('auto' follows prefers-reduced-motion) swaps all
 * motion for a simple opacity fade; full-screen reveals can be disabled.
 */
import { normalizeAnimation } from '../shared/animation-schema.js';
import { RARITY_META } from '../shared/rarity.js';
import { createStage } from './stage.js';
import fly from './effects/fly.js';
import particles from './effects/particles.js';
import lightning from './effects/lightning.js';
import energy from './effects/energy.js';
import flames from './effects/flames.js';
import boxExplode from './effects/box-explode.js';
import hearts from './effects/hearts.js';
import flowers from './effects/flowers.js';
import legendary from './effects/legendary.js';
import reveal from './effects/reveal.js';

const registry = new Map();
export function registerEffect(type, factory) { registry.set(type, factory); }
export const registeredEffects = () => [...registry.keys()];
Object.entries({ fly, particles, lightning, energy, flames, boxExplode, hearts, flowers, legendary, reveal }).forEach(([k, f]) => registerEffect(k, f));

// Which effect "owns" the gift card's entrance, by priority.
const CONTROLLERS = ['reveal', 'boxExplode', 'legendary', 'fly'];
const INTENSITY = { low: 0.45, normal: 1, high: 1.4 };

export class NexusGiftEngine {
  constructor(options = {}) {
    this.opts = { container: null, reducedMotion: 'auto', intensity: 'normal', allowFullscreen: true, speed: 1, onStart: null, onEnd: null, ...options };
    this.queue = [];
    this.playing = false;
    this.current = null;
  }

  setOptions(o) { Object.assign(this.opts, o); }

  isReducedMotion() {
    const r = this.opts.reducedMotion;
    if (r === true || r === false) return r;
    return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  /** Queue a delivery. Resolves when its animation has finished (or was skipped). */
  play(delivery, overrides = {}) {
    return new Promise((resolve) => {
      this.queue.push({ delivery, overrides, resolve });
      this._next();
    });
  }

  /** Stop the current animation and clear the queue. */
  stop() {
    this.queue.splice(0).forEach((q) => q.resolve({ skipped: true }));
    this.current?.finish(true);
  }

  skip() { this.current?.finish(true); }

  async _next() {
    if (this.playing) return;
    const item = this.queue.shift();
    if (!item) return;
    this.playing = true;
    let result = { skipped: false };
    try { result = await this._run(item.delivery, item.overrides); } catch (e) { console.error('[NexusGiftEngine]', e); }
    this.playing = false;
    item.resolve(result);
    this._next();
  }

  async _run(delivery, overrides) {
    const gift = delivery.gift ?? {};
    const cfg = normalizeAnimation(overrides.animation ?? gift.animation ?? {});
    const speed = cfg.speed * (overrides.speed ?? this.opts.speed ?? 1);
    const reduced = overrides.reducedMotion ?? this.isReducedMotion();
    const allowFullscreen = overrides.allowFullscreen ?? this.opts.allowFullscreen;
    const intensity = INTENSITY[overrides.intensity ?? this.opts.intensity] ?? 1;
    const container = overrides.container ?? this.opts.container ?? document.body;

    const effects = cfg.effects.filter((e) => e.enabled !== false && registry.has(e.type) && (allowFullscreen || e.type !== 'reveal'));
    const types = new Set(effects.map((e) => e.type));
    const controller = CONTROLLERS.find((c) => types.has(c)) ?? 'pop';
    const revealCfg = effects.find((e) => e.type === 'reveal');
    const T = Math.max(cfg.duration, revealCfg ? revealCfg.delay + revealCfg.hold + 1400 : 0);

    const stage = await createStage({ container, delivery, rarity: RARITY_META[gift.rarity] ?? RARITY_META.common, placement: cfg.placement, intensity });
    this.opts.onStart?.(delivery);

    return new Promise((resolve) => {
      let raf = 0, last = performance.now(), t = 0, finished = false;
      const scene = { controller, types, duration: T, stage, reduced, cardShown: false, showCard: () => showCard() };
      const instances = effects.map((e) => ({ cfg: e, inst: null }));

      const showCard = () => {
        if (scene.cardShown) return;
        scene.cardShown = true;
        stage.card.classList.add('nge-in');
      };

      const finish = (skipped = false) => {
        if (finished) return;
        finished = true;
        cancelAnimationFrame(raf);
        document.removeEventListener('keydown', onKey);
        stage.layer.classList.add('nge-out');
        setTimeout(() => {
          instances.forEach((i) => i.inst?.destroy?.());
          stage.destroy();
          this.current = null;
          this.opts.onEnd?.(delivery, { skipped });
          resolve({ skipped });
        }, reduced ? 250 : 380);
      };
      const onKey = (e) => { if (e.key === 'Escape') finish(true); };
      document.addEventListener('keydown', onKey);
      stage.onSkip(() => finish(true));
      this.current = { finish };

      // ── Reduced motion: no movement, no particles — a calm fade of the gift card. ──
      if (reduced) {
        stage.layer.classList.add('nge-reduced');
        if (revealCfg) stage.layer.classList.add('nge-dim');
        showCard();
        setTimeout(() => finish(false), Math.min(4000, Math.max(2200, T * 0.6)));
        return;
      }

      if (controller === 'pop') setTimeout(showCard, 60);

      const frame = (now) => {
        const dt = Math.min(48, now - last) * speed;
        last = now;
        t += dt;
        stage.clear();
        for (const i of instances) {
          const lt = t - i.cfg.delay;
          if (lt < 0) continue;
          if (!i.inst) i.inst = registry.get(i.cfg.type)(stage, { ...i.cfg, intensity: i.cfg.intensity * intensity }, scene, { duration: Math.max(400, T - i.cfg.delay) });
          i.inst.update?.(lt, dt);
          i.inst.draw?.(stage.ctx);
        }
        if (!scene.cardShown && t > T * 0.55) showCard(); // safety: the gift is always shown
        if (t >= T - 450) stage.card.classList.add('nge-leaving');
        if (t >= T) return finish(false);
        raf = requestAnimationFrame(frame);
      };
      raf = requestAnimationFrame(frame);
    });
  }
}

export default NexusGiftEngine;
