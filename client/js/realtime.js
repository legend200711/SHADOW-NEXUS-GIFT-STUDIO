// Server-Sent Events: live notifications, messages and gift deliveries (with animation).
import { auth } from './api.js';
import { store } from './store.js';
import { playDelivery } from './gift-player.js';
import { toast } from './ui.js';

let es = null;

const NOTIF_TEXT = {
  like: (n) => `${n.actor?.displayName ?? 'Someone'} liked your post`,
  comment: (n) => `${n.actor?.displayName ?? 'Someone'} commented: ${n.data.excerpt ?? ''}`,
  follow: (n) => `${n.actor?.displayName ?? 'Someone'} started following you`,
  achievement: (n) => `Achievement unlocked: ${n.data.name}`,
  coins: (n) => `You received ${n.data.amount} Shadow Coins`,
  system: (n) => n.data.text ?? 'System notification',
};

export function connectRealtime() {
  disconnectRealtime();
  if (!auth.token) return;
  es = new EventSource(`/api/events?token=${encodeURIComponent(auth.token)}`);
  es.addEventListener('ready', () => store.emit('realtime', true));
  es.addEventListener('notification', (e) => {
    const n = JSON.parse(e.data);
    store.patchUser({ unreadNotifications: (store.user.unreadNotifications ?? 0) + 1 });
    store.emit('notification', n);
    if (n.type === 'gift' || n.type === 'message') return; // gifts animate; messages toast below
    const text = NOTIF_TEXT[n.type]?.(n);
    if (text) toast({ title: n.isTest ? 'Test notification' : 'Notification', body: text, image: n.actor?.avatarUrl, iconName: n.type === 'achievement' ? 'trophy' : 'bell', onClick: () => (location.hash = '#/notifications') });
  });
  es.addEventListener('message', (e) => {
    const { message, from } = JSON.parse(e.data);
    store.emit('message', message);
    if (message.senderId === store.user.id) return;
    const viewing = location.hash === `#/messages/${message.senderId}`;
    if (!viewing) {
      store.patchUser({ unreadMessages: (store.user.unreadMessages ?? 0) + 1 });
      if (!message.gift) toast({ title: from.displayName, body: message.body, image: from.avatarUrl, iconName: 'message', onClick: () => (location.hash = `#/messages/${message.senderId}`) });
    }
  });
  es.addEventListener('gift', (e) => {
    const d = JSON.parse(e.data);
    store.emit('gift:received', d);
    toast({ title: d.test ? 'Test gift delivery' : `${d.sender.displayName} sent you a gift!`, body: `${d.gift.name}${d.message ? ` — “${d.message}”` : ''}`, image: d.gift.artworkUrl, kind: 'success', onClick: () => (location.hash = '#/inventory') });
    playDelivery(d);
  });
  es.onerror = () => store.emit('realtime', false);
}

export function disconnectRealtime() { es?.close(); es = null; }
