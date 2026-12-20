import { html, ic } from '../ui.js';
export function renderForbidden(el, route) {
  el.innerHTML = String(html`<div class="card" style="max-width:560px;margin:40px auto;text-align:center">
    <div style="color:var(--danger)">${ic('lock')}</div>
    <h1 style="font-size:1.4rem">Access restricted</h1>
    <p class="text-2">${route.title} requires additional permissions. Your account role does not include access to this area.</p>
    <a class="btn primary" href="#/dashboard">Back to dashboard</a></div>`);
}
