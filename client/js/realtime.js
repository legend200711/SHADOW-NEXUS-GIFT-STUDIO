// Server-Sent Events for the signed-in creator. The Testing Lab opens its own streams for the demo accounts.
import { auth } from './api.js';
import { store } from './store.js';

let es = null;

export function connectRealtime() {
  disconnectRealtime();
  if (!auth.token) return;
  es = new EventSource(`/api/events?token=${encodeURIComponent(auth.token)}`);
  es.addEventListener('ready', () => store.emit('realtime', true));
  es.addEventListener('notification', (e) => store.emit('notification', JSON.parse(e.data)));
  es.addEventListener('gift', (e) => store.emit('gift:received', JSON.parse(e.data)));
  es.onerror = () => store.emit('realtime', false);
}

export function disconnectRealtime() { es?.close(); es = null; }
