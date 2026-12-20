// Studio Home: start a new gift, continue recent work, the Founders Collection, recovery notices.
import { api } from '../api.js';
import { store } from '../store.js';
import { html, ic, onAction, fmt, empty, loader, toastError } from '../ui.js';
import { viewRoot } from './view-root.js';
import { newGiftDialog, openGift, projectTile, giftTile, projectMenu, importProject } from '../studio-common.js';
import { recovery } from '../../studio/recovery.js';

export async function render(el, _params, query) {
  const root = viewRoot(el);
  root.innerHTML = String(loader());
  const load = async () => {
    const [{ projects }, founders, rec, art, holos] = await Promise.all([
      api.get('/projects?sort=updated'),
      api.get('/gifts?category=founders&sort=price-asc').then((r) => r.gifts).catch(() => []),
      recovery.all().catch(() => []),
      api.get('/assets').then((r) => r.assets).catch(() => []),
      api.get('/gifts?category=holograms&sort=price-asc').then((r) => r.gifts).catch(() => []),
    ]);
    const known = new Map(projects.map((p) => [p.id, p]));
    const pending = rec.filter((r) => known.has(r.projectId));
    const count = (s) => projects.filter((p) => p.status === s).length;
    root.innerHTML = String(html`
      <section class="hero-create">
        <div class="hc-text"><h1 class="display">Create a gift</h1><p>Upload artwork, design it with layers, bring it to life with lightning, flames and particles, then publish and test it.</p>
          <div class="row wrap"><button class="btn primary lg" data-action="new">${ic('plus')} New gift</button><button class="btn lg" data-action="upload">${ic('upload')} Start from artwork</button><button class="btn lg ghost" data-action="import">${ic('import')} Import project file</button></div></div>
        <div class="hc-stats">
          <div class="stat"><span>Projects</span><strong>${fmt(projects.length)}</strong></div>
          <div class="stat" style="--c:var(--warning)"><span>Drafts</span><strong>${fmt(count('draft'))}</strong></div>
          <div class="stat" style="--c:var(--green)"><span>Published</span><strong>${fmt(count('published'))}</strong></div>
          <div class="stat" style="--c:var(--violet)"><span>Artwork files</span><strong>${fmt(art.length)}</strong></div>
        </div>
      </section>
      ${pending.length ? html`<div class="notice warn">${ic('history')}<div><strong>Unsaved changes found on this tablet</strong><p>${pending.map((r) => known.get(r.projectId).name).join(', ')} — open ${pending.length > 1 ? 'them' : 'it'} to recover.</p></div>${pending.map((r) => html`<a class="btn sm" href="#/editor/${r.projectId}">Recover ${known.get(r.projectId).name}</a>`)}</div>` : ''}
      <section><div class="sec-head"><h2>Continue working</h2><span class="spacer"></span><a class="btn ghost sm" href="#/library">All gifts ${ic('next')}</a></div>
        ${projects.length ? html`<div class="ptile-grid">${projects.slice(0, 8).map((p) => projectTile(p))}</div>` : empty('image', 'No projects yet. Create your first gift above.')}</section>
      <section><div class="sec-head"><h2>${ic('shield')} Original Founders Collection</h2><span class="spacer"></span><small class="muted">Identities preserved · artwork & animation upgradeable</small></div>
        ${founders.length ? html`<div class="ptile-grid founders-row">${founders.map((g) => giftTile(g))}</div>` : empty('gift', 'The Founders Collection is not available.')}</section>
      ${holos.length ? html`<section><div class="sec-head"><h2>${ic('sparkle')} Founder's Hologram Series</h2><span class="spacer"></span><a class="btn ghost sm" href="#/holograms">Open the series ${ic('next')}</a></div>
        <div class="ptile-grid founders-row holo-row">${holos.map((g) => giftTile(g))}</div></section>` : ''}`);
  };
  await load().catch((e) => { root.innerHTML = String(empty('info', e.message)); });
  onAction(root, {
    new: () => newGiftDialog(),
    upload: () => {
      const inp = document.createElement('input');
      inp.type = 'file'; inp.multiple = true; inp.accept = 'image/png,image/jpeg,image/webp,image/gif';
      inp.onchange = () => inp.files.length && newGiftDialog({ files: inp.files });
      inp.click();
    },
    import: () => importProject(),
    'open-project': (d) => { location.hash = `#/editor/${d.id}`; },
    'open-gift': async (d) => {
      const { gift } = await api.get(`/gifts/${d.id}`);
      if (gift.template) { location.hash = '#/holograms'; return; }
      if (!store.can('gifts.manage')) { location.hash = '#/library'; return; }
      await openGift(gift);
    },
    'project-menu': async (d, btn) => { const { projects } = await api.get('/projects'); const p = projects.find((x) => x.id === d.id); if (p) projectMenu(btn, p, { onChange: () => load().catch(toastError) }); },
  });
  if (query.new) { newGiftDialog(); history.replaceState(null, '', '#/home'); }
}
