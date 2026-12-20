// Tiny in-process realtime hub using Server-Sent Events.
// Delivers notifications, messages and live gift deliveries to connected clients.
const clients = new Map(); // userId -> Set<res>

export function subscribe(userId, res) {
  if (!clients.has(userId)) clients.set(userId, new Set());
  clients.get(userId).add(res);
  return () => {
    const set = clients.get(userId);
    if (!set) return;
    set.delete(res);
    if (!set.size) clients.delete(userId);
  };
}

export function publish(userId, event, payload) {
  const set = clients.get(userId);
  if (!set) return 0;
  const frame = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of set) res.write(frame);
  return set.size;
}

export function broadcast(event, payload) {
  for (const userId of clients.keys()) publish(userId, event, payload);
}

export const isConnected = (userId) => clients.has(userId);
export const connectedUserIds = () => [...clients.keys()];
