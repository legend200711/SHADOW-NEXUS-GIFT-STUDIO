// Global app state + a tiny event bus.
const listeners = new Map();
export const store = {
  user: null,
  config: { publicMode: false, registration: true, demoLogin: true }, // from /api/auth/config
  permissions: [],
  on(evt, fn) { if (!listeners.has(evt)) listeners.set(evt, new Set()); listeners.get(evt).add(fn); return () => listeners.get(evt)?.delete(fn); },
  emit(evt, data) { listeners.get(evt)?.forEach((fn) => { try { fn(data); } catch (e) { console.error(e); } }); },
  can(perm) { return this.permissions.includes(perm); },
  setUser(user) {
    this.user = user;
    this.permissions = user?.permissions ?? [];
    this.emit('user', user);
  },
  patchUser(patch) { this.user = { ...this.user, ...patch }; this.emit('user', this.user); },
  setWallet(wallet) { if (this.user) { this.user.wallet = wallet; this.emit('wallet', wallet); } },
};
