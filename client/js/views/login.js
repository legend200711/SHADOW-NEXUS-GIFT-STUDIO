import { api } from '../api.js';
import { html, ic, avatar, roleBadge, formData, toastError, setBusy } from '../ui.js';
import { brandMark } from '../icons.js';
import { raw } from '../ui.js';
import { store } from '../store.js';

export async function renderLogin(el, { onSignedIn }) {
  let mode = 'login';
  const cfg = store.config ?? {};
  let accounts = [];
  if (cfg.demoLogin !== false) { try { accounts = (await api.get('/auth/demo-accounts')).accounts; } catch { /* server may be starting */ } }
  const giftArt = ['azure-storm-dragon', 'shadow-wolf-alpha', 'phoenix-reborn', 'storm-orb', 'spirit-lotus', 'royal-crown'];

  const render = () => {
    el.innerHTML = String(html`<div class="auth">
      <section class="auth-art">
        <div class="row" style="margin-bottom:24px">${raw(brandMark())}<span class="brand-name display" style="font-weight:900;letter-spacing:.14em">SHADOW NEXUS<small style="display:block;color:var(--green);font-size:10px;letter-spacing:.32em">GIFT STUDIO</small></span></div>
        <h1>Where every gift <span class="gradient-text">ignites</span> the Nexus.</h1>
        <p class="text-2" style="max-width:520px">A professional tablet studio for creating artwork and animated virtual gifts — layers, effects, a keyframe timeline, exports and a testing lab with simulated Shadow Coins. Independent, local and test-only.</p>
        <div class="gift-float" aria-hidden="true">${giftArt.map((s) => html`<img src="/art/gift/${s}.svg" alt="" onerror="this.remove()">`)}</div>
        <div class="notice" style="margin-top:30px;max-width:520px">${ic('lock')}<div>${cfg.publicMode
          ? html`<strong>Private studio.</strong> Sign-in is by invitation from the studio admin. Coins are simulated, and no production services are connected.`
          : html`<strong>Isolated sandbox.</strong> Local database, test accounts only, simulated coins. No production services are connected.`}</div></div>
      </section>
      <section class="auth-panel"><div class="auth-box card glow-card">
        ${cfg.registration !== false ? html`<div class="tabs" style="margin-bottom:18px" role="tablist">
          <button class="tab ${mode === 'login' ? 'active' : ''}" data-mode="login" role="tab">Sign in</button>
          <button class="tab ${mode === 'register' ? 'active' : ''}" data-mode="register" role="tab">Create test account</button>
        </div>` : html`<h2 class="display" style="font-size:16px;margin:0 0 16px">Sign in</h2>`}
        ${mode === 'login' ? html`
          <form class="stack" data-form="login">
            <label class="field"><span>Username or email</span><input class="input" name="username" autocomplete="username" required></label>
            <label class="field"><span>Password</span><input class="input" type="password" name="password" autocomplete="current-password" required></label>
            <button class="btn primary lg">${ic('bolt')} Sign in</button>
          </form>` : html`
          <form class="stack" data-form="register">
            <div class="form-grid">
              <label class="field"><span>Username</span><input class="input" name="username" pattern="[A-Za-z0-9_]{3,24}" title="3–24 letters, numbers or _" required></label>
              <label class="field"><span>Display name</span><input class="input" name="displayName" maxlength="40" required></label>
            </div>
            <label class="field"><span>Email <small>(optional, test only)</small></span><input class="input" type="email" name="email" placeholder="you@test.nexus.local"></label>
            <label class="field"><span>Password</span><input class="input" type="password" name="password" minlength="6" autocomplete="new-password" required></label>
            <button class="btn primary lg">${ic('sparkle')} Create account &amp; claim 5,000 test coins</button>
          </form>`}
        ${cfg.demoLogin !== false ? html`<div class="section-title" style="margin:22px 0 10px"><h2 style="font-size:11px">Quick demo login</h2><span class="line"></span></div>
        <p class="text-muted" style="font-size:12.5px;margin-top:-4px">All demo accounts use the password <span class="kbd mono">nexus123</span>.</p>
        <div class="demo-accounts">${accounts.map((a) => html`<button class="demo-account" data-demo="${a.username}">${avatar({ avatarUrl: a.avatar_url || `/art/avatar.svg?seed=${a.username}&name=${encodeURIComponent(a.display_name)}`, displayName: a.display_name }, 32)}<span class="names"><strong>${a.display_name}</strong>${a.role !== 'member' ? roleBadge(a.role) : html`<small class="text-muted">@${a.username}</small>`}</span></button>`)}</div>` : ''}
      </div></section></div>`);
  };
  render();

  el.onclick = async (e) => {
    const t = e.target.closest('[data-mode],[data-demo]');
    if (!t) return;
    if (t.dataset.mode) { mode = t.dataset.mode; return render(); }
    try { setBusy(t, true); const res = await api.post('/auth/demo-login', { username: t.dataset.demo }); el.onclick = null; el.onsubmit = null; onSignedIn(res); } catch (err) { setBusy(t, false); toastError(err); }
  };
  el.onsubmit = async (e) => {
    e.preventDefault();
    const btn = e.target.querySelector('button');
    setBusy(btn, true, 'Please wait…');
    try {
      const res = await api.post(e.target.dataset.form === 'login' ? '/auth/login' : '/auth/register', formData(e.target));
      el.onclick = null; el.onsubmit = null;
      onSignedIn(res);
    } catch (err) { setBusy(btn, false); toastError(err); }
  };
}
