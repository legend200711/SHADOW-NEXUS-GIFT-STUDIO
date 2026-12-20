import { api } from '../api.js';
import { store } from '../store.js';
import { html, ic, formData, toastOk, toastError, setBusy } from '../ui.js';
import { viewRoot } from './view-root.js';

const sw = (name, label, checked, hint = '') => html`<label class="row between setrow"><span><strong>${label}</strong>${hint ? html`<br><small class="text-muted">${hint}</small>` : ''}</span><span class="switch"><input type="checkbox" name="${name}" ${checked ? 'checked' : ''}><span class="track"></span></span></label>`;
const choice = (name, label, value, options, hint = '') => html`<label class="field setrow"><span>${label}</span><select class="select" name="${name}">${options.map(([v, t]) => html`<option value="${v}" ${String(v) === String(value) ? 'selected' : ''}>${t}</option>`)}</select>${hint ? html`<small>${hint}</small>` : ''}</label>`;

export async function render(el) {
  const root = viewRoot(el);
  const s = store.user.settings;
  root.innerHTML = String(html`<div class="page-head"><div class="titles"><h1>Settings</h1><p>Editor performance, motion and your test account.</p></div></div>
    <div class="grid grid-2">
      <form class="card" data-form="editor">
        <div class="card-head">${ic('sliders')}<h3>Editor & performance</h3></div>
        ${choice('performance', 'Rendering quality', s.performance ?? 'balanced', [['battery', 'Battery saver — lighter effects while playing'], ['balanced', 'Balanced (recommended)'], ['high', 'High — full effects everywhere']], 'Exports always render at full quality.')}
        ${choice('maxImageSize', 'Largest image kept in memory', s.maxImageSize ?? 4096, [[1024, '1024 px — older tablets'], [2048, '2048 px'], [4096, '4096 px — sharpest']], 'Big uploads are shown downscaled in the editor to save memory. Originals are always stored at full size.')}
        ${sw('autosave', 'Autosave projects', s.autosave !== false, 'Saves a few seconds after each change. Unsaved changes are also kept on this tablet for crash recovery.')}
        ${sw('reducedMotion', 'Reduced motion', s.reducedMotion, 'Animations do not start playing on their own; press play to preview them. Your system preference is also respected.')}
        <button class="btn primary">Save</button>
      </form>
      <form class="card" data-form="password">
        <div class="card-head">${ic('user')}<h3>Account</h3></div>
        <p class="text-2 small">Signed in as <strong>@${store.user.username}</strong> · role <strong>${store.user.role}</strong></p>
        <div class="form-grid"><label class="field"><span>Current password</span><input class="input" type="password" name="current" required autocomplete="current-password"></label><label class="field"><span>New password</span><input class="input" type="password" name="next" minlength="${store.config?.publicMode ? 10 : 6}" required autocomplete="new-password"></label></div>
        <button class="btn">Change password</button>
      </form>
      <div class="card">
        <div class="card-head">${ic('info')}<h3>About this studio</h3></div>
        <ul class="text-2 small plain">
          <li>Independent project with its own local SQLite database and artwork folder${store.config?.publicMode ? ' on this server' : ''}.</li>
          <li>Not connected to Shadow Nexus Social, Firebase or Cloudflare, and uses no production credentials.</li>
          <li>All accounts are test accounts. Shadow Coins, purchases and creator earnings (90% creator / 10% platform) are simulated — no real money.</li>
          <li>Your permissions: ${store.user.permissions.length ? store.user.permissions.join(', ') : 'standard member'}</li>
        </ul>
      </div>
    </div>`);
  root.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = e.target.querySelector('button');
    setBusy(btn, true);
    try {
      if (e.target.dataset.form === 'password') { await api.post('/auth/password', formData(e.target)); e.target.reset(); toastOk('Password changed'); }
      else {
        const f = formData(e.target);
        f.maxImageSize = Number(f.maxImageSize);
        const { settings } = await api.put('/users/me/settings', f);
        store.user.settings = settings; toastOk('Settings saved', 'They apply the next time you open the editor.');
      }
    } catch (err) { toastError(err); }
    setBusy(btn, false);
  });
}
