import { api } from '../api.js';
import { store } from '../store.js';
import { html, ic, formData, toastOk, toastError, setBusy } from '../ui.js';
import { viewRoot } from './view-root.js';
import { applySettings, playDelivery } from '../gift-player.js';

const sw = (name, label, checked, hint = '') => html`<label class="row between" style="padding:10px 0;border-bottom:1px solid var(--border)"><span><strong style="font-weight:600">${label}</strong>${hint ? html`<br><small class="text-muted">${hint}</small>` : ''}</span><span class="switch"><input type="checkbox" name="${name}" ${checked ? 'checked' : ''}><span class="track"></span></span></label>`;

export async function render(el) {
  const root = viewRoot(el);
  const s = store.user.settings;
  root.innerHTML = String(html`<div class="page-head"><div class="titles"><h1>Settings</h1><p>Accessibility, notifications, privacy and your test account.</p></div></div>
    <div class="grid grid-2">
      <form class="card" data-form="anim">
        <div class="card-head">${ic('sparkle')}<h3>Gift animations &amp; accessibility</h3></div>
        ${sw('reducedMotion', 'Reduced motion', s.reducedMotion, 'Replace motion, particles and flashes with a calm fade. (Your system preference is also respected.)')}
        ${sw('fullscreenReveals', 'Premium full-screen reveals', s.fullscreenReveals, 'Allow legendary gifts to take over the screen.')}
        <label class="field" style="padding:10px 0;border-bottom:1px solid var(--border)"><span>Effect intensity</span><select class="select" name="animationIntensity">${['low', 'normal', 'high'].map((v) => html`<option ${s.animationIntensity === v ? 'selected' : ''}>${v}</option>`)}</select><small>Low reduces particle counts and disables screen flashes.</small></label>
        <div class="param-row" style="padding:10px 0"><label>Animation speed<output data-sp>${s.animationSpeed}×</output></label><input class="input" type="range" name="animationSpeed" min="0.25" max="3" step="0.25" value="${s.animationSpeed}"></div>
        <div class="row"><button class="btn primary">Save</button><button type="button" class="btn" data-test>${ic('play')} Test animation</button></div>
      </form>
      <div class="stack">
        <form class="card" data-form="notif">
          <div class="card-head">${ic('bell')}<h3>Notifications</h3></div>
          ${sw('notifyGifts', 'Gift deliveries', s.notifyGifts, 'Live animations always play when you are online.')}
          ${sw('notifyLikes', 'Likes', s.notifyLikes)}${sw('notifyComments', 'Comments', s.notifyComments)}${sw('notifyFollows', 'New followers', s.notifyFollows)}${sw('notifyMessages', 'Direct messages', s.notifyMessages)}
          <button class="btn primary" style="margin-top:12px">Save</button>
        </form>
        <form class="card" data-form="privacy">
          <div class="card-head">${ic('lock')}<h3>Privacy</h3></div>
          ${sw('showInventoryPublicly', 'Show my gift collection publicly', s.showInventoryPublicly, 'Your profile showcase is always visible.')}
          <button class="btn primary" style="margin-top:12px">Save</button>
        </form>
      </div>
      <form class="card" data-form="password">
        <div class="card-head">${ic('user')}<h3>Account</h3></div>
        <p class="text-2" style="font-size:13.5px">Signed in as <strong>@${store.user.username}</strong> (${store.user.email}) · role <strong>${store.user.role}</strong></p>
        <div class="form-grid"><label class="field"><span>Current password</span><input class="input" type="password" name="current" required autocomplete="current-password"></label><label class="field"><span>New password</span><input class="input" type="password" name="next" minlength="${store.config?.publicMode ? 10 : 6}" required autocomplete="new-password"></label></div>
        <button class="btn" style="margin-top:12px">Change password</button>
      </form>
      <div class="card">
        <div class="card-head">${ic('info')}<h3>About this studio</h3></div>
        <ul class="text-2" style="font-size:13.5px;padding-left:18px;margin:0">
          <li>Standalone project — its own SQLite database${store.config?.publicMode ? " on this server" : ""}.</li>
          <li>Not connected to Shadow Nexus Social, Firebase or Cloudflare.</li>
          <li>All accounts are test accounts; Shadow Coins are simulated.</li>
          <li>Permissions: ${store.user.permissions.length ? store.user.permissions.join(', ') : 'standard member'}</li>
        </ul>
      </div>
    </div>`);

  root.querySelector('[name="animationSpeed"]').addEventListener('input', (e) => (root.querySelector('[data-sp]').textContent = `${e.target.value}×`));
  root.querySelector('[data-test]').addEventListener('click', async () => {
    const f = formData(root.querySelector('[data-form="anim"]'));
    const { gifts } = await api.get('/gifts?category=legendary&sort=price-asc');
    const g = gifts[0];
    playDelivery({ preview: true, gift: g, sender: store.user, message: 'Testing your animation settings' }, { reducedMotion: f.reducedMotion ? true : undefined, allowFullscreen: f.fullscreenReveals, intensity: f.animationIntensity, speed: f.animationSpeed });
  });
  root.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = e.target.querySelector('button:not([type=button])');
    setBusy(btn, true);
    try {
      if (e.target.dataset.form === 'password') {
        await api.post('/auth/password', formData(e.target)); e.target.reset(); toastOk('Password changed');
      } else {
        const { settings } = await api.put('/users/me/settings', formData(e.target));
        store.user.settings = settings; applySettings(settings); toastOk('Settings saved');
      }
    } catch (err) { toastError(err); }
    setBusy(btn, false);
  });
}
