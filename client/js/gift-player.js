// App-wide gift animation player, configured from the member's accessibility settings.
import { NexusGiftEngine } from '../engine/nexus-gift-engine.js';
import { store } from './store.js';

export const engine = new NexusGiftEngine({ reducedMotion: 'auto' });

export function applySettings(settings = {}) {
  engine.setOptions({
    reducedMotion: settings.reducedMotion ? true : 'auto',
    intensity: settings.animationIntensity ?? 'normal',
    allowFullscreen: settings.fullscreenReveals !== false,
    speed: settings.animationSpeed ?? 1,
  });
  document.body.classList.toggle('reduce-motion', !!settings.reducedMotion);
}

store.on('user', (u) => u && applySettings(u.settings));

/** Play a delivery payload (from the API or the realtime stream). */
export function playDelivery(delivery, overrides) {
  store.emit('gift:playing', delivery);
  return engine.play(delivery, overrides);
}
