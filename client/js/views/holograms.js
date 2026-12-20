// Founder's Hologram Series: six preloaded, fully editable hologram gifts with live previews,
// open-in-editor (Simple or Advanced animation), new-from-template and Testing Lab shortcuts.
import { api } from '../api.js';
import { store } from '../store.js';
import { html, ic, onAction, coin, fmt, empty, loader, toastOk, toastError, rarityBadge } from '../ui.js';
import { viewRoot } from './view-root.js';
import { collectAssetIds } from '/shared/project-schema.js';
import { normalizeRarity, RARITY_META } from '/shared/rarity.js';
import { createRenderer } from '../../studio/renderer.js';
import { assets } from '../../studio/assets.js';

export async function render(el) {
  const root = viewRoot(el);
  root.innerHTML = String(loader());
  const renderer = createRenderer({});
  const reduced = !!store.user.settings?.reducedMotion || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canLab = store.can('lab.access');
  const manager = store.can('gifts.manage');
  let list = [];
  try {
    // the series is 3D now; this classic page shows the original 2D concept designs
    list = (await api.get('/templates')).templates.map((t) => ({ ...t, is3d: t.doc?.kind === '3d', doc: t.doc?.kind === '3d' ? (t.legacy2d?.doc ?? t.template) : t.doc })).filter((t) => t.doc?.layers);
    await assets.loadAll(list.flatMap((t) => collectAssetIds(t.doc))).catch(() => {});
  } catch (e) { root.innerHTML = String(empty('info', e.message)); return () => renderer.dispose(); }
  const st = { sel: list[0]?.sku ?? null, playing: !reduced, time: 0, cardsPlaying: new Set(reduced ? [] : list.map((t) => t.sku)) };
  const T = () => list.find((t) => t.sku === st.sel);

  root.innerHTML = String(html`<div class="page-head"><div class="titles"><h1>${ic('sparkle')} Founder's Hologram Series</h1>
      <p>Six preloaded hologram gifts — wolf, black cat, raven, phoenix, reaper and dragon. They are full 3D holograms now: “Edit this gift” opens the 3D studio. The original 2D concept artwork shown here is preserved, and you can start an editable 2D copy of any of them.</p></div>
      <span class="badge solid holo-badge">${ic('check')} All preloaded gifts are fully editable</span></div>
    <div class="holo-page">
      <div class="holo-grid" data-grid>${list.map((t) => card(t))}</div>
      <aside class="holo-side card" data-side></aside>
    </div>`);
  const side = root.querySelector('[data-side]');

  function card(t) {
    const r = normalizeRarity(t.gift?.rarity ?? t.rarity);
    return html`<div class="holo-card ${st.sel === t.sku ? 'sel' : ''}" data-sku="${t.sku}" style="--r:${RARITY_META[r].color}">
      <button class="holo-art" data-action="select" data-sku="${t.sku}" aria-label="Preview ${t.gift?.name ?? t.name}"><canvas width="240" height="240" data-card="${t.sku}"></canvas></button>
      <div class="holo-meta"><strong>${t.gift?.name ?? t.name}</strong>
        <div class="row">${rarityBadge(r)}<span class="holo-price">${coin(14)} ${fmt(t.gift?.price ?? t.price)}</span></div></div>
      <div class="holo-acts">
        <button class="icon-btn sm" data-action="cardplay" data-sku="${t.sku}" aria-label="Play or pause ${t.name}" title="Play / pause">${ic(st.cardsPlaying.has(t.sku) ? 'pause' : 'play')}</button>
        <button class="icon-btn sm" data-action="edit" data-sku="${t.sku}" aria-label="Edit ${t.name}" title="Edit in the artwork editor">${ic('edit')}</button>
        <button class="icon-btn sm" data-action="layers" data-sku="${t.sku}" aria-label="Edit ${t.name} layers and animation" title="Layers & advanced animation">${ic('layers')}</button>
        <button class="icon-btn sm" data-action="fromtpl" data-sku="${t.sku}" aria-label="New gift from the ${t.name} template" title="New gift from this template">${ic('copy')}</button>
      </div></div>`;
  }
  function drawSide() {
    const t = T();
    if (!t) { side.innerHTML = String(empty('gift', 'No hologram gifts are available.')); return; }
    const g = t.gift, r = normalizeRarity(g?.rarity ?? t.rarity), d = t.doc.animation.duration;
    side.innerHTML = String(html`<div class="holo-prev checker" style="--r:${RARITY_META[r].color}"><canvas width="520" height="520" data-big></canvas></div>
      <div class="holo-ph"><h2>${g?.name ?? t.name}</h2><div class="row">${rarityBadge(r)}<span class="holo-price">${coin(16)} ${fmt(g?.price ?? t.price)} SC</span></div></div>
      <div class="holo-transport"><button class="icon-btn" data-action="play" aria-label="${st.playing ? 'Pause' : 'Play'}">${ic(st.playing ? 'pause' : 'play')}</button>
        <input type="range" min="0" max="${d}" step="10" value="${Math.round(st.time)}" data-scrub aria-label="Preview time"><output data-tout>${(st.time / 1000).toFixed(1)}s</output></div>
      <p class="hint">${g?.description ?? t.description}</p>
      <div class="holo-stats"><span>${ic('layers')} ${t.doc.layers.length} layers</span><span>${ic('bolt')} ${t.doc.animation.effects.length} effects</span><span>${ic('film')} ${(d / 1000).toFixed(1)}s ${t.doc.animation.loop ? 'loop' : ''}</span></div>
      <div class="field"><span>Open the animation in</span><div class="seg" role="group" aria-label="Animation mode">
        <button data-action="mode" data-mode="simple" class="${t.doc.animation.mode === 'simple' ? 'active' : ''}">Simple</button>
        <button data-action="mode" data-mode="advanced" class="${t.doc.animation.mode === 'advanced' ? 'active' : ''}">Advanced</button></div></div>
      <button class="btn primary lg block" data-action="edit" data-sku="${t.sku}">${ic('edit')} Edit this gift${t.is3d ? ' in 3D' : ''}</button>
      <div class="btnrow wrap">
        ${t.is3d ? html`<button class="btn" data-action="concept2d" data-sku="${t.sku}">${ic('layers')} Edit the 2D concept</button>` : ''}
        <button class="btn" data-action="fromtpl" data-sku="${t.sku}">${ic('copy')} New gift from template</button>
        ${canLab ? html`<button class="btn" data-action="test" data-sku="${t.sku}">${ic('test')} Test in lab</button>` : ''}
      </div>
      <div class="notice">${ic('shield')}<div><strong>Original templates are preserved</strong><p>${manager
        ? 'Editing changes this catalog gift. The pristine original is kept: use “Restore original template” in the editor’s ⋯ menu, or start a separate gift from the template.'
        : 'You edit your own copy — the catalog gift and its original template stay unchanged.'}</p></div></div>`);
  }
  const refreshCards = () => { root.querySelector('[data-grid]').innerHTML = String(html`${list.map((t) => card(t))}`); };
  drawSide();

  // one animation loop for every card and the big preview (~30 fps)
  let raf = 0, last = 0, prev = performance.now();
  const t0 = performance.now();
  const tick = (now) => {
    raf = requestAnimationFrame(tick);
    if (now - last < 33) return;
    const dt = now - prev; prev = now; last = now;
    for (const t of list) {
      const c = root.querySelector(`canvas[data-card="${t.sku}"]`);
      if (!c) continue;
      const a = t.doc.animation;
      const time = st.cardsPlaying.has(t.sku) ? (now - t0) % a.duration : a.duration * a.poster;
      renderer.render(c.getContext('2d'), t.doc, time, { quality: 0.5 });
    }
    const t = T(), big = side.querySelector('[data-big]');
    if (t && big) {
      if (st.playing) st.time = (st.time + dt) % t.doc.animation.duration;
      renderer.render(big.getContext('2d'), t.doc, st.time, { quality: 1 });
      const sc = side.querySelector('[data-scrub]'), o = side.querySelector('[data-tout]');
      if (st.playing && sc) { sc.value = Math.round(st.time); o.textContent = `${(st.time / 1000).toFixed(1)}s`; }
    }
  };
  raf = requestAnimationFrame(tick);
  side.addEventListener('input', (e) => {
    if (!e.target.matches('[data-scrub]')) return;
    st.playing = false; st.time = Number(e.target.value);
    side.querySelector('[data-tout]').textContent = `${(st.time / 1000).toFixed(1)}s`;
    side.querySelector('[data-action="play"]').innerHTML = String(ic('play'));
  });

  const open = async (sku, mode = null) => {
    const t = list.find((x) => x.sku === sku);
    if (!t) return;
    let id = manager ? t.projectId : null;
    if (!id) {
      if (!t.gift) throw new Error('This hologram gift is not in the catalog.');
      ({ project: { id } } = await api.post(`/gifts/${t.gift.id}/project`, {}));
    }
    if (t.is3d) { location.href = `/#/project/${id}`; return; }
    location.hash = `#/editor/${id}${mode ? `?mode=${mode}` : ''}`;
  };
  // a new draft gift from the original 2D concept, edited in this (classic) editor
  const concept2d = async (sku, mode = null) => {
    const { project } = await api.post(`/templates/${sku}/new`, { legacy2d: true });
    toastOk('2D concept copy created', `${project.name} — the original concept artwork, ready to edit.`);
    location.hash = `#/editor/${project.id}${mode ? `?mode=${mode}` : ''}`;
  };
  onAction(root, {
    select: (d) => { if (st.sel !== d.sku) { st.sel = d.sku; st.time = 0; st.playing = !reduced; refreshCards(); drawSide(); } },
    cardplay: (d) => { st.cardsPlaying.has(d.sku) ? st.cardsPlaying.delete(d.sku) : st.cardsPlaying.add(d.sku); refreshCards(); },
    play: () => { st.playing = !st.playing; drawSide(); },
    edit: (d) => open(d.sku).catch(toastError),
    layers: (d) => (T()?.is3d ? concept2d(d.sku, 'advanced') : open(d.sku, 'advanced')).catch(toastError),
    mode: (d) => (T()?.is3d ? concept2d(st.sel, d.mode) : open(st.sel, d.mode)).catch(toastError),
    concept2d: (d) => concept2d(d.sku).catch(toastError),
    fromtpl: async (d) => {
      try {
        const { project } = await api.post(`/templates/${d.sku}/new`, {});
        toastOk('New gift created', `${project.name} — a draft built from the original template.`);
        if ((project.kind ?? project.doc?.kind) === '3d') location.href = `/#/project/${project.id}`;
        else location.hash = `#/editor/${project.id}`;
      } catch (e) { toastError(e); }
    },
    test: (d) => { const t = list.find((x) => x.sku === d.sku); location.hash = `#/testlab?gift=${t?.gift?.id ?? ''}`; },
  });
  return () => { cancelAnimationFrame(raf); renderer.dispose(); };
}
