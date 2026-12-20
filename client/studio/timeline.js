// Bottom timeline: playback transport, Simple mode (one-tap animation presets) and Advanced mode
// (multi-track keyframes for every layer and the whole gift, effect bars, easing, scrubbing).
import { html, ic, confirmDialog, toastError } from '../js/ui.js';
import { LAYER_PROPS, ROOT_PROPS, EASINGS_LIST, EASING_LABELS, findLayer, walkLayers, uid, LIMITS } from '/shared/project-schema.js';
import { SIMPLE_PRESETS, SIMPLE_PRESET_IDS, presetConfig, togglePreset, detachSimple } from '/shared/animation-presets.js';
import { sampleTrack } from '/shared/animation-eval.js';
import { EFFECT_DEFS } from '/shared/effect-defs.js';

const fmtT = (ms) => `${(ms / 1000).toFixed(2)}s`;

export function createTimeline(E, el) {
  const S = E.state;
  const A = () => E.doc.animation;
  const pct = (t) => `${(Math.max(0, Math.min(A().duration, t)) / A().duration) * 100}%`;

  function transport() {
    const a = A();
    return html`<div class="tl-bar">
      <button class="icon-btn" data-tl="play" aria-label="${S.playing ? 'Pause' : 'Play'}" title="Play / pause (Space)">${ic(S.playing ? 'pause' : 'play')}</button>
      <button class="icon-btn sm" data-tl="stop" aria-label="Stop" title="Stop">${ic('stop')}</button>
      <button class="icon-btn sm" data-tl="prevkey" aria-label="Previous keyframe" title="Previous keyframe">${ic('prev')}</button>
      <button class="icon-btn sm" data-tl="prevframe" aria-label="Previous frame" title="Previous frame (,)">‹</button>
      <button class="icon-btn sm" data-tl="nextframe" aria-label="Next frame" title="Next frame (.)">›</button>
      <button class="icon-btn sm" data-tl="nextkey" aria-label="Next keyframe" title="Next keyframe">${ic('next')}</button>
      <span class="tl-time" data-time>${fmtT(S.time)} / ${fmtT(a.duration)}</span>
      <span class="tl-sep"></span>
      <button class="tl-tog ${a.loop ? 'on' : ''}" data-tl="loop" title="Loop">${ic('repeat')}<span>Loop</span></button>
      <label class="tl-f">Speed <select data-tlf="speed">${[0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3].map((v) => html`<option value="${v}" ${v === a.speed ? 'selected' : ''}>${v}×</option>`)}</select></label>
      <label class="tl-f">Length <input type="number" min="${LIMITS.minDuration / 1000}" max="${LIMITS.maxDuration / 1000}" step="0.1" value="${(a.duration / 1000).toFixed(1)}" data-tlf="duration">s</label>
      <label class="tl-f">FPS <select data-tlf="fps">${[12, 15, 24, 30, 48, 60].map((v) => html`<option ${v === a.fps ? 'selected' : ''}>${v}</option>`)}</select></label>
      ${a.mode === 'advanced' ? html`<button class="tl-tog ${S.autoKey ? 'on rec' : ''}" data-tl="autokey" title="Auto-key: moving, scaling or rotating a layer records keyframes at the playhead">${ic('key')}<span>Auto-key</span></button>` : ''}
      <button class="tl-tog ${S.reducedMotion ? 'on' : ''}" data-tl="reduced" title="Reduced motion: pauses automatic playback">${ic('eyeoff')}<span>Reduced motion</span></button>
      <span class="spacer"></span>
      <button class="icon-btn sm" data-tl="collapse" aria-label="${S.timelineOpen ? 'Collapse' : 'Expand'} timeline">${ic(S.timelineOpen ? 'down' : 'up')}</button>
    </div>`;
  }

  // ── simple mode ─────────────────────────────────────────────────────
  function simpleBody() {
    const a = A();
    const on = new Map(a.simple.presets.map((p) => [p.id, p]));
    const custom = a.tracks.filter((t) => t.src !== 'simple').length + a.effects.filter((f) => f.src !== 'simple').length;
    return html`<div class="tl-simple">
      <div class="scrub" data-scrub><div class="scrub-fill" data-fill style="width:${pct(S.time)}"></div></div>
      <div class="presets">${SIMPLE_PRESET_IDS.map((id) => {
        const def = SIMPLE_PRESETS[id], p = on.get(id), c = p ? presetConfig(p) : null;
        return html`<div class="preset ${p ? 'on' : ''} k-${def.kind}" data-preset="${id}">
          <button class="preset-head" data-tl="preset" aria-pressed="${!!p}"><span class="pv pv-${id}"></span><strong>${def.label}</strong><small>${def.kind === 'motion' ? 'Motion' : 'Overlay'}</small></button>
          ${p ? html`<div class="preset-ctl">
            ${def.colors.map((_, i) => html`<label title="${def.colorLabels[i]}"><input type="color" value="${i ? c.color2 : c.color}" data-pp="${i ? 'color2' : 'color'}"><span>${def.colorLabels[i]}</span></label>`)}
            <label class="r">Speed <input type="range" min="0.25" max="3" step="0.05" value="${c.speed}" data-pp="speed"></label>
            <label class="r">Intensity <input type="range" min="0" max="2" step="0.05" value="${c.intensity}" data-pp="intensity"></label>
          </div>` : html`<p>${def.desc}</p>`}
        </div>`;
      })}</div>
      <p class="tl-hint">Tap presets to combine them — overlays stack, one motion at a time. ${custom ? html`<strong>${custom} custom animation item${custom > 1 ? 's' : ''}</strong> from Advanced mode also play.` : ''} Switch to <button class="linkbtn" data-tl="toadv">Advanced</button> for keyframes.</p>
    </div>`;
  }

  // ── advanced mode ───────────────────────────────────────────────────
  function rowsModel() {
    const a = A(), rows = [];
    const rootTracks = a.tracks.filter((t) => t.target === 'root');
    rows.push({ kind: 'head', target: 'root', label: 'Whole gift', icon: 'gift' });
    for (const t of rootTracks) rows.push({ kind: 'track', track: t, label: ROOT_PROPS[t.prop].label, meta: ROOT_PROPS[t.prop] });
    const ids = new Set(a.tracks.map((t) => t.target));
    walkLayers(E.doc.layers, (l) => {
      if (!ids.has(l.id) && !S.sel.includes(l.id)) return;
      rows.push({ kind: 'head', target: l.id, label: l.name, icon: 'layers', sel: S.sel.includes(l.id) });
      for (const t of a.tracks.filter((x) => x.target === l.id)) rows.push({ kind: 'track', track: t, label: LAYER_PROPS[t.prop].label, meta: LAYER_PROPS[t.prop] });
    });
    if (a.effects.length) {
      rows.push({ kind: 'head', target: 'fx', label: 'Effects', icon: 'bolt' });
      for (const f of a.effects) rows.push({ kind: 'fx', fx: f, label: f.name });
    }
    return rows;
  }
  function addPropMenu(target) {
    const props = target === 'root' ? ROOT_PROPS : LAYER_PROPS;
    const have = new Set(A().tracks.filter((t) => t.target === target).map((t) => t.prop));
    return html`<select class="addprop" data-addprop="${target}" aria-label="Animate a property"><option value="">+ Animate…</option>${Object.entries(props).filter(([k]) => !have.has(k)).map(([k, m]) => html`<option value="${k}">${m.label}</option>`)}</select>`;
  }
  function advancedBody() {
    const a = A(), rows = rowsModel();
    const ticks = [];
    const step = a.duration <= 2000 ? 250 : a.duration <= 6000 ? 500 : a.duration <= 15000 ? 1000 : 2000;
    for (let t = 0; t <= a.duration + 1; t += step) ticks.push(html`<span class="tick ${t % 1000 === 0 ? 'major' : ''}" style="left:${pct(t)}">${t % 1000 === 0 || step < 1000 && t % 500 === 0 ? `${t / 1000}s` : ''}</span>`);
    const ks = S.keySel ? A().tracks.find((t) => t.id === S.keySel.track) : null;
    const key = ks?.keys[S.keySel.i];
    return html`<div class="tl-adv">
      <div class="tl-labels">
        <div class="tl-corner">${key ? keyEditor(ks, key) : html`<span class="muted">Tap a ◆ to edit it</span>`}</div>
        ${rows.map((r) => r.kind === 'head' ? html`<div class="tl-lab head ${r.sel ? 'sel' : ''}">${ic(r.icon)}<span>${r.label}</span>${r.target !== 'fx' ? addPropMenu(r.target) : ''}</div>`
          : r.kind === 'track' ? html`<div class="tl-lab"><span>${r.label}</span><button class="icon-btn xs" data-tl="addkey" data-track="${r.track.id}" title="Add keyframe at playhead" aria-label="Add keyframe">${ic('key')}</button><button class="icon-btn xs" data-tl="deltrack" data-track="${r.track.id}" title="Remove this animation" aria-label="Remove track">${ic('x')}</button></div>`
          : html`<div class="tl-lab fx ${r.fx.id === S.fxSel ? 'sel' : ''}"><span data-tl="fxsel" data-fx="${r.fx.id}">${r.label}</span></div>`)}
      </div>
      <div class="tl-area" data-area>
        <div class="tl-ruler" data-scrub>${ticks}</div>
        ${rows.map((r) => r.kind === 'head' ? html`<div class="tl-row head"></div>`
          : r.kind === 'track' ? html`<div class="tl-row" data-row="${r.track.id}">${r.track.keys.map((k, i) => html`<span class="kd ${S.keySel?.track === r.track.id && S.keySel.i === i ? 'sel' : ''} e-${k.ease}" data-key="${i}" data-track="${r.track.id}" style="left:${pct(k.t)}" title="${fmtT(k.t)} · ${r.meta.type === 'color' ? k.v : Math.round(k.v * 100) / 100} · ${EASING_LABELS[k.ease]}"></span>`)}</div>`
          : html`<div class="tl-row fx"><span class="fxbar ${r.fx.enabled ? '' : 'off'} ${r.fx.id === S.fxSel ? 'sel' : ''}" data-fxbar="${r.fx.id}" style="left:${pct(r.fx.start)};width:calc(${pct(r.fx.end ?? a.duration)} - ${pct(r.fx.start)})" title="${EFFECT_DEFS[r.fx.type]?.label ?? r.fx.type}"><i data-edge="l"></i><b>${r.fx.name}</b><i data-edge="r"></i></span></div>`)}
        <div class="playhead" data-playhead style="left:${pct(S.time)}"></div>
      </div>
    </div>`;
  }
  function keyEditor(tr, k) {
    const meta = tr.target === 'root' ? ROOT_PROPS[tr.prop] : LAYER_PROPS[tr.prop];
    return html`<div class="kedit">
      <label>At <input type="number" step="0.01" min="0" max="${A().duration / 1000}" value="${(k.t / 1000).toFixed(2)}" data-kf="t">s</label>
      ${meta.type === 'color' ? html`<input type="color" value="${k.v}" data-kf="v" aria-label="Value">` : html`<label>${meta.label.split(' ').pop()} <input type="number" step="${tr.prop === 'opacity' || tr.prop === 'tint' || tr.prop === 'scale' ? 0.05 : 1}" value="${Math.round(k.v * 100) / 100}" data-kf="v"></label>`}
      <select data-kf="ease" aria-label="Easing to the next keyframe">${EASINGS_LIST.map((e) => html`<option value="${e}" ${e === k.ease ? 'selected' : ''}>${EASING_LABELS[e]}</option>`)}</select>
      <button class="icon-btn xs danger" data-tl="delkey" aria-label="Delete keyframe">${ic('trash')}</button>
    </div>`;
  }

  function render() {
    const a = A();
    el.innerHTML = String(html`${transport()}<div class="tl-body">${S.timelineOpen ? (a.mode === 'simple' ? simpleBody() : advancedBody()) : ''}</div>`);
  }
  function renderTransport() {
    const b = el.querySelector('[data-tl=play]');
    if (b) { b.innerHTML = String(ic(S.playing ? 'pause' : 'play')); b.setAttribute('aria-label', S.playing ? 'Pause' : 'Play'); }
  }
  function updateTime() {
    const t = el.querySelector('[data-time]');
    if (t) t.textContent = `${fmtT(S.time)} / ${fmtT(A().duration)}`;
    const ph = el.querySelector('[data-playhead]');
    if (ph) ph.style.left = pct(S.time);
    const f = el.querySelector('[data-fill]');
    if (f) f.style.width = pct(S.time);
  }

  async function setMode(mode) {
    const a = A();
    if (a.mode === mode) return;
    if (mode === 'advanced') {
      E.edit((doc) => { detachSimple(doc); doc.animation.mode = 'advanced'; });
    } else {
      const hand = a.tracks.length + a.effects.length;
      if (hand && !(await confirmDialog({ title: 'Switch to Simple mode?', text: 'Your keyframes and effects are kept and keep playing. Simple presets you add will play on top of them.', confirmLabel: 'Switch' }))) return;
      E.edit((doc) => { doc.animation.mode = 'simple'; }, { regen: true });
    }
    E.refresh();
  }

  // ── events ──────────────────────────────────────────────────────────
  const acts = {
    play: () => E.togglePlay(),
    stop: () => { E.pause(); E.setTime(0); },
    prevkey: () => E.jumpKey(-1), nextkey: () => E.jumpKey(1),
    prevframe: () => E.setTime(S.time - 1000 / A().fps), nextframe: () => E.setTime(S.time + 1000 / A().fps),
    loop: () => E.edit((doc) => { doc.animation.loop = !doc.animation.loop; }),
    autokey: () => { S.autoKey = !S.autoKey; render(); },
    reduced: () => { S.reducedMotion = !S.reducedMotion; if (S.reducedMotion) E.pause(); render(); },
    collapse: () => { S.timelineOpen = !S.timelineOpen; E.refresh(); setTimeout(() => E.view.draw(), 50); },
    toadv: () => setMode('advanced'),
    preset: (_d, b) => {
      const id = b.closest('[data-preset]').dataset.preset;
      E.edit((doc) => { doc.animation.simple.presets = togglePreset(doc.animation.simple.presets, id); }, { regen: true });
      if (!S.playing && !S.reducedMotion) E.play();
    },
    addkey: (d) => {
      const tr = A().tracks.find((t) => t.id === d.track);
      if (!tr) return;
      const meta = tr.target === 'root' ? ROOT_PROPS[tr.prop] : LAYER_PROPS[tr.prop];
      const v = sampleTrack(tr, S.time, meta.type);
      E.edit(() => {
        const t = Math.round(S.time);
        const i = tr.keys.findIndex((k) => Math.abs(k.t - t) < 1);
        if (i < 0) { tr.keys.push({ t, v, ease: 'easeInOut' }); tr.keys.sort((a, b) => a.t - b.t); }
        delete tr.src;
        S.keySel = { track: tr.id, i: tr.keys.findIndex((k) => Math.abs(k.t - t) < 1) };
      });
    },
    deltrack: (d) => { E.edit((doc) => { doc.animation.tracks = doc.animation.tracks.filter((t) => t.id !== d.track); }); S.keySel = null; },
    delkey: () => {
      const ks = S.keySel;
      if (!ks) return;
      E.edit((doc) => {
        const tr = doc.animation.tracks.find((t) => t.id === ks.track);
        if (!tr) return;
        tr.keys.splice(ks.i, 1);
        if (!tr.keys.length) doc.animation.tracks = doc.animation.tracks.filter((t) => t !== tr);
      });
      S.keySel = null; E.refresh();
    },
    fxsel: (d) => { S.fxSel = d.fx; S.tab = 'effects'; E.refresh(); },
  };
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-tl]');
    if (!b || !acts[b.dataset.tl]) return;
    e.preventDefault();
    Promise.resolve(acts[b.dataset.tl](b.dataset, b, e)).catch(toastError);
  });
  el.addEventListener('change', (e) => {
    const t = e.target;
    if (t.dataset.tlf) {
      const k = t.dataset.tlf, v = Number(t.value);
      if (!Number.isFinite(v)) return;
      E.edit((doc) => {
        const a = doc.animation;
        if (k === 'duration') {
          a.duration = Math.round(Math.max(LIMITS.minDuration, Math.min(LIMITS.maxDuration, v * 1000)));
          for (const f of a.effects) { if (f.start >= a.duration) f.start = 0; if (f.end !== null && f.end > a.duration) f.end = null; }
        } else a[k] = v;
      }, { regen: k === 'duration' });
      if (S.time > A().duration) E.setTime(A().duration);
      return;
    }
    if (t.dataset.addprop !== undefined && t.value) {
      const target = t.dataset.addprop, prop = t.value;
      E.edit((doc) => {
        let v;
        if (target === 'root') v = ROOT_PROPS[prop].def;
        else {
          const l = E.renderer.layerMatrix(doc, target, S.time)?.layer ?? findLayer(doc, target).layer;
          v = prop === 'scale' ? 1 : prop === 'tint' ? l.tint.amount : prop === 'tintColor' ? l.tint.color : l[prop];
        }
        const tr = { id: uid('tr'), target, prop, keys: [{ t: Math.round(S.time), v, ease: 'easeInOut' }] };
        doc.animation.tracks.push(tr);
        S.keySel = { track: tr.id, i: 0 };
      });
      return;
    }
    if (t.dataset.kf) applyKey(t, true);
  });
  el.addEventListener('input', (e) => {
    const t = e.target;
    if (t.dataset.pp) {
      const id = t.closest('[data-preset]').dataset.preset, k = t.dataset.pp;
      E.edit((doc) => { const p = doc.animation.simple.presets.find((x) => x.id === id); if (p) p[k] = t.type === 'range' ? Number(t.value) : t.value; }, { key: `pp:${id}:${k}`, regen: true, source: 'timeline' });
      return;
    }
    if (t.dataset.kf === 'v' && t.type === 'color') applyKey(t, false);
  });
  function applyKey(t, rerender) {
    const ks = S.keySel;
    if (!ks) return;
    E.edit((doc) => {
      const tr = doc.animation.tracks.find((x) => x.id === ks.track);
      const k = tr?.keys[ks.i];
      if (!k) return;
      if (t.dataset.kf === 't') {
        const nt = Math.round(Math.max(0, Math.min(doc.animation.duration, Number(t.value) * 1000)));
        if (tr.keys.some((o, i) => i !== ks.i && Math.abs(o.t - nt) < 1)) return;
        k.t = nt; tr.keys.sort((a, b) => a.t - b.t); ks.i = tr.keys.indexOf(k);
      } else if (t.dataset.kf === 'v') k.v = t.type === 'color' ? t.value : Number(t.value);
      else k.ease = t.value;
      delete tr.src;
    }, { key: rerender ? null : `kv:${ks.track}:${ks.i}`, source: rerender ? null : 'timeline' });
  }

  // scrubbing, key dragging and effect bar dragging
  let drag = null;
  el.addEventListener('pointerdown', (e) => {
    const scrub = e.target.closest('[data-scrub]');
    const keyEl = e.target.closest('[data-key]');
    const bar = e.target.closest('[data-fxbar]');
    const area = el.querySelector('[data-area]') ?? el.querySelector('[data-scrub]');
    const rowEl = e.target.closest('.tl-row');
    if (!scrub && !keyEl && !bar && !rowEl) return;
    const box = (scrub ?? area).getBoundingClientRect();
    const timeAt = (x) => Math.max(0, Math.min(A().duration, ((x - box.left) / box.width) * A().duration));
    e.preventDefault();
    el.setPointerCapture?.(e.pointerId);
    if (keyEl) {
      const trId = keyEl.dataset.track, i = Number(keyEl.dataset.key);
      S.keySel = { track: trId, i };
      const tr = A().tracks.find((t) => t.id === trId);
      E.setTime(tr.keys[i].t);
      E.begin();
      drag = { kind: 'key', tr: trId, timeAt, x0: e.clientX, moved: false };
      E.refresh();
      return;
    }
    if (bar) {
      const id = bar.dataset.fxbar, edge = e.target.dataset.edge ?? null;
      const f = A().effects.find((x) => x.id === id);
      S.fxSel = id;
      E.begin();
      drag = { kind: 'fx', id, edge, t0: timeAt(e.clientX), start: f.start, end: f.end ?? A().duration, timeAt };
      return;
    }
    if (S.playing) E.pause();
    drag = { kind: 'scrub', timeAt };
    E.setTime(timeAt(e.clientX));
  });
  el.addEventListener('pointermove', (e) => {
    if (!drag) return;
    if (drag.kind === 'scrub') { E.setTime(drag.timeAt(e.clientX)); return; }
    if (drag.kind === 'key') {
      if (Math.abs(e.clientX - drag.x0) < 4 && !drag.moved) return;
      drag.moved = true;
      let t = Math.round(drag.timeAt(e.clientX));
      const fpsStep = 1000 / A().fps;
      t = Math.round(Math.round(t / fpsStep) * fpsStep);
      E.update((doc) => {
        const tr = doc.animation.tracks.find((x) => x.id === drag.tr);
        const k = tr.keys[S.keySel.i];
        if (tr.keys.some((o) => o !== k && Math.abs(o.t - t) < 1)) return;
        k.t = Math.min(doc.animation.duration, t);
        tr.keys.sort((a, b) => a.t - b.t);
        S.keySel.i = tr.keys.indexOf(k);
        delete tr.src;
      });
      E.setTime(t);
      const kEl = el.querySelector(`[data-track="${drag.tr}"].kd.sel`);
      if (kEl) kEl.style.left = pct(t);
      return;
    }
    if (drag.kind === 'fx') {
      const dt = drag.timeAt(e.clientX) - drag.t0, D = A().duration;
      E.update((doc) => {
        const f = doc.animation.effects.find((x) => x.id === drag.id);
        const len = drag.end - drag.start;
        if (drag.edge === 'l') f.start = Math.round(Math.max(0, Math.min(drag.end - 50, drag.start + dt)));
        else if (drag.edge === 'r') { const en = Math.round(Math.max(drag.start + 50, Math.min(D, drag.end + dt))); f.end = en >= D - 1 ? null : en; }
        else { const s = Math.round(Math.max(0, Math.min(D - len, drag.start + dt))); f.start = s; f.end = drag.end >= D - 1 && s + len >= D - 1 ? null : s + len; }
        delete f.src;
      });
      const b = el.querySelector(`[data-fxbar="${drag.id}"]`), f = A().effects.find((x) => x.id === drag.id);
      if (b && f) { b.style.left = pct(f.start); b.style.width = `calc(${pct(f.end ?? D)} - ${pct(f.start)})`; }
    }
  });
  const end = () => {
    if (!drag) return;
    const d = drag; drag = null;
    if (d.kind === 'key' || d.kind === 'fx') { E.end(); E.refresh(); }
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);

  return { render, renderTransport, updateTime, setMode };
}
