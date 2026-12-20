// Effects Library: live previews of every effect, adjustable, saved as reusable presets, applied to projects.
import { api } from '../api.js';
import { store } from '../store.js';
import { html, ic, onAction, empty, toastOk, toastError, modal, confirmDialog } from '../ui.js';
import { viewRoot } from './view-root.js';
import { EFFECT_DEFS, EFFECT_GROUPS, effectParams, makeEffect, EFFECT_TYPES } from '/shared/effect-defs.js';
import { normalizeDoc } from '/shared/project-schema.js';
import { createRenderer } from '../../studio/renderer.js';
import { effectDemoDoc } from '../../studio/dialogs.js';

export async function render(el) {
  const root = viewRoot(el);
  const renderer = createRenderer({});
  const reduced = !!store.user.settings?.reducedMotion || matchMedia('(prefers-reduced-motion: reduce)').matches;
  let presets = [];
  const st = { type: null, params: {}, presetId: null, name: '' };
  root.innerHTML = String(html`<div class="page-head"><div class="titles"><h1>Effects Library</h1><p>Lightning, blue flames, energy, smoke, particles, holograms and more. Adjust any effect, save it as a preset, and reuse it in every gift.</p></div></div>
    <div class="fxlib">
      <div class="fxlib-list" data-list></div>
      <aside class="fxlib-detail card" data-detail><div class="empty">${ic('bolt')}<p>Pick an effect to preview and adjust it.</p></div></aside>
    </div>`);
  const listEl = root.querySelector('[data-list]'), detail = root.querySelector('[data-detail]');
  const drawList = () => {
    listEl.innerHTML = String(html`${presets.length ? html`<h3 class="sec-title">My presets</h3><div class="fxgrid">${presets.map((p) => html`<button class="fxcard ${st.presetId === p.id ? 'sel' : ''}" data-action="preset" data-id="${p.id}"><canvas width="200" height="150" data-prev="${p.type}" data-pid="${p.id}"></canvas><strong>${p.name}</strong><small>${EFFECT_DEFS[p.type]?.label ?? p.type}</small></button>`)}</div>` : ''}
      ${EFFECT_GROUPS.map((g) => html`<h3 class="sec-title">${g}</h3><div class="fxgrid">${Object.entries(EFFECT_DEFS).filter(([, d]) => d.group === g).map(([k, d]) => html`<button class="fxcard ${st.type === k && !st.presetId ? 'sel' : ''}" data-action="pick" data-type="${k}"><canvas width="200" height="150" data-prev="${k}"></canvas><strong>${d.label}</strong><small>${d.desc}</small></button>`)}</div>`)}`);
    docs.clear();
  };
  const docs = new Map();
  const docFor = (c) => {
    const key = c.dataset.pid ?? c.dataset.prev;
    if (!docs.has(key)) { const p = c.dataset.pid ? presets.find((x) => x.id === c.dataset.pid) : null; docs.set(key, effectDemoDoc(c.dataset.prev, c.width, c.height, p?.params ?? {})); }
    return docs.get(key);
  };
  let big = null, bigDoc = null;
  const drawDetail = () => {
    if (!st.type) return;
    const def = EFFECT_DEFS[st.type], p = effectParams(st.type, st.params);
    detail.innerHTML = String(html`<div class="fxd-prev checker"><canvas data-big width="480" height="360"></canvas></div>
      <div class="fxd-head"><h2>${st.presetId ? st.name : def.label}</h2><small class="muted">${def.group} · ${def.place === 'below' ? 'behind the art' : 'in front of the art'}</small></div>
      <p class="hint">${def.desc}</p>
      <div class="fxd-params">${Object.entries(def.params).map(([k, d]) => {
        const v = p[k];
        if (d.type === 'color') return html`<label class="ctl ctl-c"><span class="ctl-l">${d.label}</span><input type="color" value="${String(v).slice(0, 7)}" data-p="${k}"><code>${v}</code></label>`;
        if (d.type === 'bool') return html`<label class="ctl-chk"><input type="checkbox" data-p="${k}" ${v ? 'checked' : ''}><span>${d.label}</span></label>`;
        if (d.type === 'select') return html`<label class="ctl ctl-s"><span class="ctl-l">${d.label}</span><select data-p="${k}">${d.options.map(([o, t]) => html`<option value="${o}" ${o === v ? 'selected' : ''}>${t}</option>`)}</select></label>`;
        return html`<label class="ctl"><span class="ctl-l">${d.label}</span><input type="range" min="${d.min}" max="${d.max}" step="${d.step}" value="${v}" data-p="${k}"><output>${Math.round(v * 100) / 100}</output></label>`;
      })}</div>
      <div class="btnrow wrap"><button class="btn primary" data-action="apply">${ic('plus')} Add to a gift…</button><button class="btn" data-action="save">${ic('save')} ${st.presetId ? 'Update preset' : 'Save as preset'}</button>
        <button class="btn ghost" data-action="reset">Reset</button>${st.presetId ? html`<button class="btn danger" data-action="delpreset">${ic('trash')} Delete preset</button>` : ''}</div>`);
    big = detail.querySelector('[data-big]');
    bigDoc = effectDemoDoc(st.type, 480, 360, st.params);
  };
  const loadPresets = async () => { presets = (await api.get('/presets')).presets; drawList(); };
  drawList();
  loadPresets().catch(() => {});

  // one animation loop for every visible preview (~30 fps, paused when reduced motion is on)
  let raf = 0, last = 0;
  const t0 = performance.now();
  const visible = new Set();
  const io = new IntersectionObserver((es) => es.forEach((e) => (e.isIntersecting ? visible.add(e.target) : visible.delete(e.target))));
  const observe = () => { io.disconnect(); visible.clear(); listEl.querySelectorAll('canvas[data-prev]').forEach((c) => io.observe(c)); };
  observe();
  const tick = (now) => {
    raf = requestAnimationFrame(tick);
    if (now - last < 33) return;
    last = now;
    const t = reduced ? 900 : (now - t0) % 2400;
    for (const c of visible) renderer.render(c.getContext('2d'), docFor(c), t, { scale: 1, quality: 0.5 });
    if (big && bigDoc) renderer.render(big.getContext('2d'), bigDoc, t, { scale: 1, quality: 1 });
    if (reduced) { cancelAnimationFrame(raf); raf = 0; }
  };
  raf = requestAnimationFrame(tick);
  const kick = () => { if (!raf) raf = requestAnimationFrame(tick); };
  const mo = new MutationObserver(() => { observe(); kick(); });
  mo.observe(listEl, { childList: true });

  detail.addEventListener('input', (e) => {
    const k = e.target.dataset.p;
    if (!k) return;
    const d = EFFECT_DEFS[st.type].params[k];
    st.params[k] = e.target.type === 'checkbox' ? e.target.checked : d.type === 'range' || d.type === 'int' ? Number(e.target.value) : e.target.value;
    const o = e.target.parentElement.querySelector('output, code');
    if (o) o.textContent = typeof st.params[k] === 'number' ? Math.round(st.params[k] * 100) / 100 : st.params[k];
    bigDoc = effectDemoDoc(st.type, 480, 360, st.params);
    kick();
  });
  detail.addEventListener('change', (e) => { if (e.target.tagName === 'SELECT' || e.target.type === 'checkbox') detail.dispatchEvent(new Event('input')); });

  onAction(root, {
    pick: (d) => { st.type = d.type; st.params = {}; st.presetId = null; drawList(); drawDetail(); kick(); },
    preset: (d) => { const p = presets.find((x) => x.id === d.id); st.type = p.type; st.params = { ...p.params }; st.presetId = p.id; st.name = p.name; drawList(); drawDetail(); kick(); },
    reset: () => { st.params = st.presetId ? { ...presets.find((x) => x.id === st.presetId).params } : {}; drawDetail(); kick(); },
    save: async () => {
      const { prompt } = await import('../../studio/dialogs.js');
      const params = effectParams(st.type, st.params);
      if (st.presetId) { await api.put(`/presets/${st.presetId}`, { name: st.name, type: st.type, params }); toastOk('Preset updated'); }
      else {
        const name = await prompt({ title: 'Save effect preset', label: 'Preset name', value: `My ${EFFECT_DEFS[st.type].label}` });
        if (!name) return;
        const { preset } = await api.post('/presets', { name, type: st.type, params, blend: EFFECT_DEFS[st.type].blend, place: EFFECT_DEFS[st.type].place });
        st.presetId = preset?.id ?? null; st.name = name;
        toastOk('Preset saved', 'It appears under “Add effect” in the editor.');
      }
      await loadPresets(); drawDetail(); kick();
    },
    delpreset: async () => { if (!(await confirmDialog({ title: 'Delete this preset?', text: 'Gifts that already use it keep their effect.', confirmLabel: 'Delete', danger: true }))) return; await api.del(`/presets/${st.presetId}`); st.presetId = null; await loadPresets(); drawDetail(); },
    apply: async () => {
      const { projects } = await api.get('/projects');
      const m = modal({ title: 'Add this effect to a gift', wide: true, body: projects.length ? html`<div class="proj-pick">${projects.filter((p) => p.status !== 'archived' && p.kind !== '3d').map((p) => html`<button class="proj-tile" data-id="${p.id}">${p.thumbnailUrl || p.gift?.artworkUrl ? html`<img src="${p.thumbnailUrl || p.gift.artworkUrl}" alt="">` : html`<span class="ph-img">${ic('image')}</span>`}<strong>${p.name}</strong><small>${p.stats.effects} effects</small></button>`)}</div>` : empty('image', 'Create a gift first.') });
      m.body.addEventListener('click', async (e) => {
        const b = e.target.closest('[data-id]');
        if (!b) return;
        try {
          const { project } = await api.get(`/projects/${b.dataset.id}`);
          const doc = normalizeDoc(project.doc, { effectTypes: EFFECT_TYPES });
          const fx = makeEffect(st.type, { params: effectParams(st.type, st.params), ...(st.presetId ? { name: st.name } : {}) });
          doc.animation.effects.push(fx);
          await api.put(`/projects/${project.id}`, { doc, baseRevision: project.revision });
          m.close();
          toastOk(`Added to ${project.name}`, 'Open the gift to adjust timing and placement.');
          location.hash = `#/editor/${project.id}`;
        } catch (err) { toastError(err); }
      });
    },
  });
  return () => { cancelAnimationFrame(raf); io.disconnect(); mo.disconnect(); renderer.dispose(); };
}
