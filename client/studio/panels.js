// Right-hand panel: Layers list + tabs for layer properties, style (shadow/border/glow/filters), color,
// effects and gift information. Every control edits the document through E.edit (undoable, autosaved).
import { api } from '../js/api.js';
import { html, ic, raw, toast, toastOk, toastError, confirmDialog } from '../js/ui.js';
import { store } from '../js/store.js';
import { BLEND_MODES, BLEND_LABELS, LAYER_TYPE_LABELS, FILL_TYPES, FONT_FAMILIES, FILTER_DEFS, defaultFilters, defaultLayer, findLayer, walkLayers, LAYER_PROPS, uid } from '/shared/project-schema.js';
import { EFFECT_DEFS, EFFECT_GROUPS, makeEffect, effectParams } from '/shared/effect-defs.js';
import { RARITIES, RARITY_META } from '/shared/rarity.js';
import { parseColor, toHex, sampleTrack } from '/shared/animation-eval.js';
import { SIMPLE_PRESETS } from '/shared/animation-presets.js';
import { layerSize } from './renderer.js';
import { assets } from './assets.js';
import { rasterize } from './tools.js';

const TYPE_ICON = { image: 'image', raster: 't_brush', shape: 't_shapes', text: 't_text', group: 'folder' };
const TABS = [['adjust', 'sliders', 'Properties'], ['style', 'wand', 'Style'], ['color', 'palette', 'Color'], ['effects', 'bolt', 'Effects'], ['gift', 'gift', 'Gift']];
const PALETTE = ['#2ee6ff', '#1f6bff', '#39ff88', '#b6ff3d', '#b45cff', '#ff3df2', '#ff5c7a', '#ffb02e', '#ffcf5a', '#ffffff', '#9fb3c8', '#5b6788', '#1b2a5c', '#0a1020', '#000000', '#8fe8ff'];
const fmtN = (v, d = 0) => (Math.round(v * 10 ** d) / 10 ** d).toString();

export function createPanels(E, el) {
  const S = E.state;
  S.tab ??= 'adjust';
  let categories = null, presets = null;
  const loadCats = () => categories ?? api.get('/gifts/categories').then((r) => { categories = r.categories; render(); }).catch(() => { categories = []; });
  const loadPresets = () => presets ?? api.get('/presets').then((r) => { presets = r.presets; render(); }).catch(() => { presets = []; });

  // ── value plumbing ──────────────────────────────────────────────────
  const getPath = (o, path) => path.split('.').reduce((a, k) => a?.[k], o);
  const setPath = (o, path, v) => { const ks = path.split('.'); const last = ks.pop(); const t = ks.reduce((a, k) => a[k], o); t[last] = v; };
  /** Animated value of a layer at the playhead (what the canvas shows). */
  const live = (l) => E.renderer.layerMatrix(E.doc, l.id, S.time)?.layer ?? l;

  function applyLayer(path, value, key) {
    const ids = S.sel.slice();
    E.edit((doc) => {
      for (const id of ids) {
        const l = findLayer(doc, id)?.layer;
        if (!l) continue;
        if (path === 'W' || path === 'H') {
          const { w, h } = layerSize(l), cur = live(l);
          const k = path === 'W' ? value / (w * Math.abs(cur.scaleX)) : value / (h * Math.abs(cur.scaleY));
          if (!Number.isFinite(k) || k <= 0) continue;
          if (E.hasTrack(id, 'scale') || S.proportional) E.setProp(doc, id, 'scale', Math.abs(cur.scaleX) * k);
          else if (path === 'W') l.scaleX *= k; else l.scaleY *= k;
        } else if (['x', 'y', 'rotation', 'opacity', 'tint', 'tintColor'].includes(path)) E.setProp(doc, id, path, value);
        else if (path.startsWith('text.') && l.type !== 'text') continue;
        else if (path.startsWith('shape.') && l.type !== 'shape') continue;
        else {
          setPath(l, path, value);
          if (path.startsWith('text.')) E.syncTextSize(l);
        }
      }
    }, { key, source: 'panel' });
  }

  // ── keyframe toggles ────────────────────────────────────────────────
  function keyButton(l, prop) {
    const tr = E.doc.animation.tracks.find((t) => t.target === l.id && t.prop === prop);
    const at = tr?.keys.some((k) => Math.abs(k.t - S.time) < 1);
    return html`<button class="kf ${tr ? 'has' : ''} ${at ? 'on' : ''}" data-act="key" data-prop="${prop}" title="${at ? 'Remove keyframe here' : 'Add keyframe at the playhead'}" aria-label="Keyframe ${LAYER_PROPS[prop].label}">${ic('key')}</button>`;
  }
  function toggleKey(prop) {
    const l = E.primary();
    if (!l) return;
    E.edit((doc) => {
      const tr = doc.animation.tracks.find((t) => t.target === l.id && t.prop === prop);
      const i = tr ? tr.keys.findIndex((k) => Math.abs(k.t - S.time) < 1) : -1;
      if (i >= 0) { tr.keys.splice(i, 1); if (!tr.keys.length) doc.animation.tracks = doc.animation.tracks.filter((t) => t !== tr); return; }
      const cur = live(l);
      const v = prop === 'scale' ? (tr ? sampleTrack(tr, S.time) : 1) : prop === 'tint' ? cur.tint.amount : prop === 'tintColor' ? cur.tint.color : cur[prop];
      if (doc.animation.mode === 'simple') { doc.animation.mode = 'advanced'; }
      const t = Math.round(S.time);
      if (!tr) doc.animation.tracks.push({ id: uid('tr'), target: l.id, prop, keys: [{ t, v, ease: 'easeInOut' }] });
      else { tr.keys.push({ t, v, ease: 'easeInOut' }); tr.keys.sort((a, b) => a.t - b.t); delete tr.src; }
    });
  }

  // ── control builders ────────────────────────────────────────────────
  const slider = (path, label, v, min, max, step = 1, { unit = '', disp = null, kf = null } = {}) => html`<label class="ctl">
    <span class="ctl-l">${label}</span><input type="range" min="${min}" max="${max}" step="${step}" value="${v}" data-path="${path}" data-num>
    <input class="ctl-v" type="number" min="${min}" max="${max}" step="${step}" value="${disp ?? fmtN(v, step < 1 ? 2 : 0)}" data-path="${path}" data-num aria-label="${label}">${unit ? html`<span class="ctl-u">${unit}</span>` : ''}${kf ?? ''}</label>`;
  const num = (path, label, v, { step = 1, kf = null, min = -100000, max = 100000 } = {}) => html`<label class="ctl-n"><span>${label}</span><input type="number" step="${step}" min="${min}" max="${max}" value="${fmtN(v, step < 1 ? 2 : 1)}" data-path="${path}" data-num>${kf ?? ''}</label>`;
  const colorCtl = (path, label, v) => html`<label class="ctl ctl-c"><span class="ctl-l">${label}</span><input type="color" value="${v.slice(0, 7)}" data-path="${path}"><code>${v}</code></label>`;
  const check = (path, label, v) => html`<label class="ctl-chk"><input type="checkbox" data-path="${path}" ${v ? 'checked' : ''} data-bool><span>${label}</span></label>`;
  const select = (path, label, v, options) => html`<label class="ctl ctl-s"><span class="ctl-l">${label}</span><select data-path="${path}">${options.map(([o, t]) => html`<option value="${o}" ${String(o) === String(v) ? 'selected' : ''}>${t}</option>`)}</select></label>`;
  const section = (title, body, { open = true, toggle = null, id = title } = {}) => html`<details class="psec" ${open ? 'open' : ''} data-sec="${id}"><summary>${toggle ?? ''}<span>${title}</span></summary><div class="psec-b">${body}</div></details>`;
  const openSecs = new Map();

  // ── layers list ─────────────────────────────────────────────────────
  function layerRows() {
    const rows = [];
    const walk = (list, depth) => {
      for (let i = list.length - 1; i >= 0; i--) {
        const l = list[i];
        rows.push(html`<div class="lrow ${S.sel.includes(l.id) ? 'sel' : ''} ${l.visible ? '' : 'hidden'} ${l.locked ? 'locked' : ''}" data-lid="${l.id}" draggable="false" style="--d:${depth}">
          ${l.type === 'group' ? html`<button class="lr-tw" data-act="collapse" aria-label="${l.collapsed ? 'Expand' : 'Collapse'} group">${l.collapsed ? '▸' : '▾'}</button>` : html`<span class="lr-tw"></span>`}
          <span class="lr-ic">${ic(TYPE_ICON[l.type])}</span>
          <span class="lr-name" data-act="select">${l.name}</span>
          ${E.doc.animation.tracks.some((t) => t.target === l.id) ? html`<span class="lr-anim" title="Animated">${ic('film')}</span>` : ''}
          <button class="lr-b" data-act="vis" aria-label="${l.visible ? 'Hide' : 'Show'} ${l.name}">${ic(l.visible ? 'eye' : 'eyeoff')}</button>
          <button class="lr-b" data-act="lock" aria-label="${l.locked ? 'Unlock' : 'Lock'} ${l.name}">${ic(l.locked ? 'lock' : 'unlock')}</button>
          <span class="lr-grip" data-grip aria-label="Drag to reorder">⋮⋮</span>
        </div>`);
        if (l.type === 'group' && !l.collapsed) walk(l.children, depth + 1);
      }
    };
    walk(E.doc.layers, 0);
    return rows;
  }
  function layersSection() {
    const one = E.primary();
    return html`<div class="layers">
      <div class="ph"><strong>${ic('layers')} Layers</strong><span class="spacer"></span>
        <button class="icon-btn sm" data-act="addmenu" title="Add layer" aria-label="Add layer">${ic('plus')}</button></div>
      <div class="lrows" data-rows>${E.doc.layers.length ? layerRows() : html`<div class="lempty">${ic('image')}<p>No layers yet</p><button class="btn primary sm" data-act="upload">${ic('upload')} Upload artwork</button></div>`}</div>
      <div class="lfoot">
        <button class="icon-btn sm" data-act="dup" title="Duplicate (Ctrl+D)" aria-label="Duplicate" ${one ? '' : 'disabled'}>${ic('copy')}</button>
        <button class="icon-btn sm" data-act="group" title="Group (Ctrl+G)" aria-label="Group" ${one ? '' : 'disabled'}>${ic('group')}</button>
        <button class="icon-btn sm" data-act="ungroup" title="Ungroup" aria-label="Ungroup" ${one?.type === 'group' ? '' : 'disabled'}>${ic('merge')}</button>
        <button class="icon-btn sm" data-act="up" title="Move up" aria-label="Move layer up" ${one ? '' : 'disabled'}>${ic('up')}</button>
        <button class="icon-btn sm" data-act="down" title="Move down" aria-label="Move layer down" ${one ? '' : 'disabled'}>${ic('down')}</button>
        <button class="icon-btn sm" data-act="rename" title="Rename" aria-label="Rename" ${one ? '' : 'disabled'}>${ic('edit')}</button>
        <button class="icon-btn sm danger" data-act="del" title="Delete" aria-label="Delete layer" ${one ? '' : 'disabled'}>${ic('trash')}</button>
      </div>
    </div>`;
  }

  // ── properties tab ──────────────────────────────────────────────────
  function adjustTab() {
    const l = E.primary();
    if (!l) return canvasProps();
    const c = live(l);
    const { w, h } = layerSize(l);
    const multi = S.sel.length > 1;
    const parts = [];
    parts.push(html`<div class="pinfo"><span class="badge">${LAYER_TYPE_LABELS[l.type]}</span>${multi ? html`<span>${S.sel.length} layers selected</span>` : ''}${l.locked ? html`<span class="badge warn">Locked</span>` : ''}</div>`);
    parts.push(section('Layer', html`
      ${slider('opacity', 'Opacity', Math.round(c.opacity * 100) / 100, 0, 1, 0.01, { disp: Math.round(c.opacity * 100), unit: '%', kf: keyButton(l, 'opacity') })}
      ${select('blend', 'Blending', l.blend, BLEND_MODES.map((b) => [b, BLEND_LABELS[b] ?? b]))}`));
    parts.push(section('Transform', html`<div class="grid2">
      ${num('x', 'X', c.x, { kf: keyButton(l, 'x') })}${num('y', 'Y', c.y, { kf: keyButton(l, 'y') })}
      ${num('W', 'W', w * Math.abs(c.scaleX), { min: 1, kf: keyButton(l, 'scale') })}${num('H', 'H', h * Math.abs(c.scaleY), { min: 1 })}
      ${num('rotation', 'Angle', c.rotation, { step: 0.5, kf: keyButton(l, 'rotation') })}</div>
      <label class="ctl-chk"><input type="checkbox" data-act="prop" ${S.proportional ? 'checked' : ''}><span>Keep proportions</span></label>
      <div class="btnrow"><button class="btn sm" data-act="flipH">${ic('flip')} Flip H</button><button class="btn sm" data-act="flipV">${ic('flip')} Flip V</button><button class="btn sm" data-act="center">Center</button></div>`));
    if (l.type === 'image' || l.type === 'raster') parts.push(imageProps(l));
    if (l.type === 'shape') parts.push(shapeProps(l));
    if (l.type === 'text') parts.push(textProps(l));
    parts.push(section('Color overlay', html`
      ${slider('tint', 'Amount', c.tint.amount, 0, 1, 0.01, { disp: Math.round(c.tint.amount * 100), unit: '%', kf: keyButton(l, 'tint') })}
      ${colorCtl('tintColor', 'Color', c.tint.color)}`, { open: l.tint.amount > 0 || E.hasTrack(l.id, 'tint') }));
    return parts;
  }
  function canvasProps() {
    const D = E.doc;
    return html`<div class="pinfo muted">Nothing selected — canvas settings</div>
      ${section('Canvas', html`<div class="grid2">
        <label class="ctl-n"><span>Width</span><input type="number" value="${D.width}" min="64" max="4096" data-doc="width"></label>
        <label class="ctl-n"><span>Height</span><input type="number" value="${D.height}" min="64" max="4096" data-doc="height"></label></div>
        <p class="hint">Changing the size keeps your layers centered. Crop the canvas with the crop tool.</p>`)}
      ${backgroundSection()}
      ${section('View', html`${check('view.grid.show', 'Show grid', D.view.grid.show)}
        <label class="ctl-n"><span>Grid size</span><input type="number" value="${D.view.grid.size}" min="4" max="1024" data-doc="view.grid.size"></label>
        ${check('view.snap', 'Snap to guides, center and layers', D.view.snap)}${check('view.safeArea', 'Show safe area', D.view.safeArea)}
        <div class="btnrow"><button class="btn sm" data-act="guideV">+ Vertical guide</button><button class="btn sm" data-act="guideH">+ Horizontal guide</button>${D.view.guides.length ? html`<button class="btn sm" data-act="guidesClear">Clear guides</button>` : ''}</div>
        <p class="hint">Drag a guide with the Move tool; drag it off the canvas to remove it.</p>`)}`;
  }
  function backgroundSection() {
    const b = E.doc.background;
    return section('Background', html`
      <div class="seg sm full">${[['transparent', 'Transparent'], ['color', 'Color'], ['gradient', 'Gradient']].map(([v, t]) => html`<button data-act="bg" data-v="${v}" class="${b.type === v ? 'active' : ''}">${t}</button>`)}</div>
      ${b.type !== 'transparent' ? html`${colorCtl('bg.color', b.type === 'gradient' ? 'From' : 'Color', b.color)}${b.type === 'gradient' ? html`${colorCtl('bg.color2', 'To', b.color2)}${slider('bg.angle', 'Angle', b.angle, -180, 180, 1, { unit: '°' })}` : ''}` : html`<p class="hint">Transparent backgrounds are kept in PNG, GIF, WebP and project exports.</p>`}`);
  }
  function imageProps(l) {
    const e = assets.get(l.assetId);
    const orig = l.originalAssetId;
    const changed = l.type === 'raster' ? !!orig : !!l.crop || (l.assetId !== orig);
    return section(l.type === 'image' ? 'Image' : 'Paint layer', html`
      ${e ? html`<p class="hint">${e.w} × ${e.h} px${e.frames ? html` · animated, ${e.frames.length} frames` : ''}</p>` : ''}
      ${l.type === 'image' && e?.frames ? select('frameMode', 'Animation', l.frameMode, [['animate', 'Play its frames'], ['first', 'First frame only']]) : ''}
      <div class="btnrow wrap">
        ${l.type === 'image' ? html`<button class="btn sm" data-act="replace">${ic('refresh')} Replace image</button>` : ''}
        <button class="btn sm" data-act="removebg">${ic('wand')} Remove background</button>
        ${l.type === 'image' ? html`<button class="btn sm" data-act="rasterize">${ic('t_brush')} Convert to paint layer</button>` : ''}
        ${changed && orig ? html`<button class="btn sm" data-act="restore">${ic('history')} Restore original</button>` : ''}
        ${l.type === 'image' ? html`<button class="btn sm" data-act="natural">Original size</button>` : ''}
        ${l.type === 'raster' ? html`<button class="btn sm" data-act="clearpx">Clear pixels</button>` : ''}
      </div>
      <p class="hint">Uploaded originals are never changed or overwritten — edits create new pixels and the original can always be restored.</p>`);
  }
  function fillCtl(prefix, f, label) {
    return html`<div class="fill">
      ${select(`${prefix}.type`, label, f.type, FILL_TYPES.map((t) => [t, { solid: 'Solid', linear: 'Linear gradient', radial: 'Radial gradient', none: 'None' }[t]]))}
      ${f.type !== 'none' ? colorCtl(`${prefix}.color`, f.type === 'solid' ? 'Color' : 'From', f.color) : ''}
      ${f.type === 'linear' || f.type === 'radial' ? colorCtl(`${prefix}.color2`, 'To', f.color2) : ''}
      ${f.type === 'linear' ? slider(`${prefix}.angle`, 'Angle', f.angle, -180, 180, 1, { unit: '°' }) : ''}</div>`;
  }
  function shapeProps(l) {
    const s = l.shape;
    return section('Shape', html`
      ${s.kind !== 'path' ? select('shape.kind', 'Kind', s.kind, [['rect', 'Rectangle'], ['ellipse', 'Ellipse'], ['polygon', 'Polygon'], ['star', 'Star'], ['line', 'Line']]) : html`<p class="hint">Library shape: ${s.preset ?? 'custom path'}</p>`}
      ${s.kind === 'rect' ? slider('shape.radius', 'Corner radius', s.radius, 0, Math.round(Math.min(l.width, l.height) / 2), 1) : ''}
      ${s.kind === 'polygon' || s.kind === 'star' ? slider('shape.sides', s.kind === 'star' ? 'Points' : 'Sides', s.sides, 3, 24, 1) : ''}
      ${s.kind === 'star' ? slider('shape.inner', 'Inner radius', s.inner, 0.05, 0.95, 0.01) : ''}
      ${fillCtl('shape.fill', s.fill, 'Fill')}
      ${slider('shape.line.width', 'Outline', s.line.width, 0, 100, 1, { unit: 'px' })}
      ${s.line.width > 0 ? colorCtl('shape.line.color', 'Outline color', s.line.color) : ''}`);
  }
  function textProps(l) {
    const t = l.text;
    return section('Text', html`
      <textarea class="ptext" data-path="text.value" rows="3" aria-label="Text">${t.value}</textarea>
      ${select('text.family', 'Font', t.family, FONT_FAMILIES.map((f) => [f, f]))}
      ${slider('text.size', 'Size', t.size, 4, 600, 1, { unit: 'px' })}
      ${select('text.weight', 'Weight', t.weight, [[300, 'Light'], [400, 'Regular'], [600, 'Semibold'], [700, 'Bold'], [900, 'Black']])}
      ${select('text.align', 'Align', t.align, [['left', 'Left'], ['center', 'Center'], ['right', 'Right']])}
      ${slider('text.letterSpacing', 'Letter spacing', t.letterSpacing, -20, 100, 1, { unit: 'px' })}
      ${slider('text.lineHeight', 'Line height', t.lineHeight, 0.6, 3, 0.05)}
      ${check('text.italic', 'Italic', t.italic)}${check('text.uppercase', 'All caps', t.uppercase)}
      ${fillCtl('text.fill', t.fill, 'Fill')}
      ${slider('text.line.width', 'Outline', t.line.width, 0, 40, 1, { unit: 'px' })}
      ${t.line.width > 0 ? colorCtl('text.line.color', 'Outline color', t.line.color) : ''}`);
  }

  // ── style tab ───────────────────────────────────────────────────────
  function styleTab() {
    const l = E.primary();
    if (!l) return html`<div class="pempty">${ic('wand')}<p>Select a layer to add shadows, borders, glow and filters.</p></div>`;
    const s = l.style, f = l.filters;
    const tog = (path, v) => html`<input type="checkbox" data-path="${path}" data-bool ${v ? 'checked' : ''} aria-label="Enable">`;
    return html`
      ${section('Drop shadow', html`${colorCtl('style.shadow.color', 'Color', s.shadow.color)}${slider('style.shadow.opacity', 'Opacity', s.shadow.opacity, 0, 1, 0.01)}
        ${slider('style.shadow.blur', 'Blur', s.shadow.blur, 0, 120, 1, { unit: 'px' })}${slider('style.shadow.x', 'Offset X', s.shadow.x, -200, 200, 1, { unit: 'px' })}${slider('style.shadow.y', 'Offset Y', s.shadow.y, -200, 200, 1, { unit: 'px' })}`, { open: s.shadow.enabled, toggle: tog('style.shadow.enabled', s.shadow.enabled) })}
      ${section('Border', html`${colorCtl('style.stroke.color', 'Color', s.stroke.color)}${slider('style.stroke.width', 'Width', s.stroke.width, 0, 64, 0.5, { unit: 'px' })}${slider('style.stroke.opacity', 'Opacity', s.stroke.opacity, 0, 1, 0.01)}`, { open: s.stroke.enabled, toggle: tog('style.stroke.enabled', s.stroke.enabled) })}
      ${section('Glow', html`${colorCtl('style.glow.color', 'Color', s.glow.color)}${slider('style.glow.size', 'Size', s.glow.size, 0, 150, 1, { unit: 'px' })}${slider('style.glow.strength', 'Strength', s.glow.strength, 0, 4, 0.1)}${slider('style.glow.opacity', 'Opacity', s.glow.opacity, 0, 1, 0.01)}`, { open: s.glow.enabled, toggle: tog('style.glow.enabled', s.glow.enabled) })}
      ${section('Filters', html`${Object.entries(FILTER_DEFS).map(([k, d]) => slider(`filters.${k}`, d.label, f[k], d.min, d.max, 1, { unit: d.unit }))}
        <div class="btnrow"><button class="btn sm" data-act="filtersReset">Reset filters</button></div>`, { open: JSON.stringify(f) !== JSON.stringify(defaultFilters()) })}
      <div class="btnrow wrap"><button class="btn sm" data-act="copyStyle">${ic('copy')} Copy style</button>${S.styleClip ? html`<button class="btn sm" data-act="pasteStyle">Paste style</button>` : ''}<button class="btn sm" data-act="clearStyle">Clear style</button></div>`;
  }

  // ── color tab ───────────────────────────────────────────────────────
  function colorTab() {
    const [r, g, b, a] = parseColor(S.color);
    const l = E.primary();
    const targets = l ? [l.type === 'shape' && ['shape.fill.color', 'Shape fill'], l.type === 'text' && ['text.fill.color', 'Text color'], ['style.glow.color', 'Glow'], ['style.stroke.color', 'Border'], ['tintColor', 'Color overlay']].filter(Boolean) : [];
    return html`
      <div class="colorbox">
        <div class="swpair"><button class="sw big" style="background:${S.color}" data-act="pickcolor" data-which="color" aria-label="Primary color"></button><button class="sw small" style="background:${S.color2}" data-act="pickcolor" data-which="color2" aria-label="Secondary color"></button><button class="icon-btn sm" data-act="swap" title="Swap colors" aria-label="Swap colors">⇄</button></div>
        <label class="ctl-n"><span>Hex</span><input value="${S.color}" data-hex maxlength="9" spellcheck="false"></label>
      </div>
      ${[['r', 'Red', r], ['g', 'Green', g], ['b', 'Blue', b]].map(([k, n, v]) => html`<label class="ctl"><span class="ctl-l">${n}</span><input type="range" min="0" max="255" value="${v}" data-rgb="${k}"><output>${v}</output></label>`)}
      <label class="ctl"><span class="ctl-l">Alpha</span><input type="range" min="0" max="1" step="0.01" value="${a}" data-rgb="a"><output>${Math.round(a * 100)}%</output></label>
      <div class="ph2">Palette</div>
      <div class="swatches">${PALETTE.map((c) => html`<button class="sw" style="background:${c}" data-act="setcolor" data-c="${c}" aria-label="${c}"></button>`)}</div>
      <div class="ph2">Recent</div>
      <div class="swatches">${S.recent.map((c) => html`<button class="sw" style="background:${c}" data-act="setcolor" data-c="${c}" aria-label="${c}"></button>`)}</div>
      ${targets.length ? html`<div class="ph2">Apply to “${l.name}”</div><div class="btnrow wrap">${targets.map(([p, n]) => html`<button class="btn sm" data-act="applycolor" data-p="${p}">${n}</button>`)}</div>` : ''}
      ${backgroundSection()}`;
  }

  // ── effects tab ─────────────────────────────────────────────────────
  function effectsTab() {
    loadPresets();
    const fx = E.doc.animation.effects;
    const sel = fx.find((f) => f.id === S.fxSel);
    return html`
      <div class="ph"><strong>Effects on this gift</strong><span class="spacer"></span><button class="btn sm primary" data-act="fxadd">${ic('plus')} Add effect</button></div>
      <div class="fxlist">${fx.length ? fx.map((f, i) => html`<div class="fxrow ${f.id === S.fxSel ? 'sel' : ''} ${f.enabled ? '' : 'off'}" data-fx="${f.id}">
        <input type="checkbox" data-act="fxtoggle" ${f.enabled ? 'checked' : ''} aria-label="Enable ${f.name}">
        <span class="fx-name" data-act="fxsel">${f.name}${f.src === 'simple' ? html`<small> · preset</small>` : ''}</span>
        <small class="fx-place">${f.place === 'below' ? 'behind' : 'front'}</small>
        <button class="lr-b" data-act="fxup" aria-label="Draw later" ${i === fx.length - 1 ? 'disabled' : ''}>${ic('up')}</button>
        <button class="lr-b" data-act="fxdown" aria-label="Draw earlier" ${i === 0 ? 'disabled' : ''}>${ic('down')}</button></div>`) : html`<p class="hint">No effects yet. Add lightning, flames, energy, smoke, particles and more — or pick a preset in the timeline’s Simple mode.</p>`}</div>
      ${sel ? effectEditor(sel) : ''}`;
  }
  function effectEditor(f) {
    const def = EFFECT_DEFS[f.type];
    const p = effectParams(f.type, f.params);
    const D = E.doc.animation.duration;
    const layers = [];
    walkLayers(E.doc.layers, (l) => { layers.push([l.id, l.name]); });
    const owned = f.src === 'simple';
    return html`<div class="fxedit">
      <div class="ph"><strong>${def?.label ?? f.type}</strong><span class="spacer"></span>
        <button class="icon-btn sm" data-act="fxseed" title="New random variation" aria-label="New variation">${ic('refresh')}</button>
        <button class="icon-btn sm" data-act="fxdup" title="Duplicate" aria-label="Duplicate effect">${ic('copy')}</button>
        <button class="icon-btn sm" data-act="fxsave" title="Save as reusable preset" aria-label="Save preset">${ic('save')}</button>
        <button class="icon-btn sm danger" data-act="fxdel" title="Remove" aria-label="Remove effect">${ic('trash')}</button></div>
      ${owned ? html`<p class="hint warn">Made by the “${SIMPLE_PRESETS[(f.id.match(/^fx_([a-zA-Z]+)\d+$/) ?? [])[1]]?.label ?? 'Simple'}” preset. Changing it here detaches it from the preset so it stays exactly as you set it.</p>` : ''}
      <p class="hint">${def?.desc ?? ''}</p>
      <label class="ctl-n full"><span>Name</span><input value="${f.name}" data-fxf="name" maxlength="60"></label>
      ${Object.entries(def?.params ?? {}).map(([k, d]) => {
        const v = p[k];
        if (d.type === 'color') return html`<label class="ctl ctl-c"><span class="ctl-l">${d.label}</span><input type="color" value="${String(v).slice(0, 7)}" data-fxp="${k}"><code>${v}</code></label>`;
        if (d.type === 'bool') return html`<label class="ctl-chk"><input type="checkbox" data-fxp="${k}" ${v ? 'checked' : ''}><span>${d.label}</span></label>`;
        if (d.type === 'select') return html`<label class="ctl ctl-s"><span class="ctl-l">${d.label}</span><select data-fxp="${k}">${d.options.map(([o, t]) => html`<option value="${o}" ${o === v ? 'selected' : ''}>${t}</option>`)}</select></label>`;
        return html`<label class="ctl"><span class="ctl-l">${d.label}</span><input type="range" min="${d.min}" max="${d.max}" step="${d.step}" value="${v}" data-fxp="${k}"><output>${fmtN(v, d.step < 1 ? 2 : 0)}</output></label>`;
      })}
      <div class="ph2">Timing & placement</div>
      <div class="grid2">
        <label class="ctl-n"><span>Starts (s)</span><input type="number" step="0.1" min="0" max="${D / 1000}" value="${fmtN(f.start / 1000, 2)}" data-fxf="start"></label>
        <label class="ctl-n"><span>Ends (s)</span><input type="number" step="0.1" min="0" max="${D / 1000}" value="${f.end === null ? '' : fmtN(f.end / 1000, 2)}" placeholder="end" data-fxf="end"></label></div>
      <label class="ctl ctl-s"><span class="ctl-l">Applies to</span><select data-fxf="target"><option value="all">Whole gift</option>${layers.map(([id, n]) => html`<option value="${id}" ${f.target === id ? 'selected' : ''}>${n}</option>`)}</select></label>
      <label class="ctl ctl-s"><span class="ctl-l">Layer</span><select data-fxf="place"><option value="above" ${f.place === 'above' ? 'selected' : ''}>In front of the art</option><option value="below" ${f.place === 'below' ? 'selected' : ''}>Behind the art</option></select></label>
      <label class="ctl ctl-s"><span class="ctl-l">Blending</span><select data-fxf="blend">${BLEND_MODES.map((b) => html`<option value="${b}" ${f.blend === b ? 'selected' : ''}>${BLEND_LABELS[b] ?? b}</option>`)}</select></label>
      <label class="ctl"><span class="ctl-l">Opacity</span><input type="range" min="0" max="1" step="0.01" value="${f.opacity}" data-fxf="opacity"><output>${Math.round(f.opacity * 100)}%</output></label>
    </div>`;
  }
  function fxPicker() {
    const groups = EFFECT_GROUPS.map((g) => [g, Object.entries(EFFECT_DEFS).filter(([, d]) => d.group === g)]);
    const m = E.dialogs.sheet({
      title: 'Add an effect',
      body: html`<div class="fxpick">${groups.map(([g, list]) => html`<h4>${g}</h4><div class="fxgrid">${list.map(([k, d]) => html`<button class="fxcard" data-type="${k}"><canvas width="120" height="90" data-prev="${k}"></canvas><strong>${d.label}</strong><small>${d.desc}</small></button>`)}</div>`)}
        ${presets?.length ? html`<h4>My saved effect presets</h4><div class="fxgrid">${presets.map((p) => html`<button class="fxcard" data-preset="${p.id}"><strong>${p.name}</strong><small>${EFFECT_DEFS[p.type]?.label ?? p.type}</small></button>`)}</div>` : ''}</div>`,
    });
    E.dialogs.effectThumbs(m.el);
    m.el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-type],[data-preset]');
      if (!b) return;
      const f = b.dataset.type ? makeEffect(b.dataset.type) : (() => { const p = presets.find((x) => x.id === b.dataset.preset); return makeEffect(p.type, { name: p.name, params: p.params, blend: p.blend ?? undefined, place: p.place ?? undefined }); })();
      if (S.sel.length === 1) f.target = S.sel[0];
      E.edit((doc) => { doc.animation.effects.push(f); });
      S.fxSel = f.id; S.tab = 'effects';
      m.close();
      E.refresh();
      if (!S.playing && !S.reducedMotion) E.play();
    });
  }
  function editFx(fn, key) {
    E.edit((doc) => { const f = doc.animation.effects.find((x) => x.id === S.fxSel); if (f) { fn(f); delete f.src; } }, { key, source: key ? 'panel' : null });
  }

  // ── gift tab ────────────────────────────────────────────────────────
  function giftTab() {
    loadCats();
    const g = E.project.gift;
    const canManage = store.can?.('gifts.manage');
    if (!g) return html`<p class="hint">This project is not linked to a gift yet. Publishing creates one.</p>`;
    const prot = g.protected;
    const dis = (k) => (!canManage || (prot && ['name', 'price', 'categoryId'].includes(k)) ? 'disabled' : '');
    return html`<form class="giftform" data-giftform>
      ${prot ? html`<p class="hint warn">${ic('shield')} Original Founders Collection gift — its name, price and identity are preserved. Artwork and animation can be upgraded freely.</p>` : ''}
      <div class="ginfo"><span>ID</span><code>${g.id}</code></div>
      <div class="ginfo"><span>Status</span><span class="badge st-${g.status}">${g.status}</span>${E.project.unpublishedChanges && g.status === 'published' ? html`<small>unpublished changes</small>` : ''}</div>
      <label class="ctl-n full"><span>Name</span><input name="name" value="${g.name}" maxlength="60" ${dis('name')}></label>
      <label class="ctl-n full"><span>Description</span><textarea name="description" rows="3" maxlength="400" ${dis('description')}>${g.description ?? ''}</textarea></label>
      <label class="ctl ctl-s"><span class="ctl-l">Category</span><select name="categoryId" ${dis('categoryId')}>${(categories ?? [{ id: g.category?.id, name: g.category?.name ?? g.category?.id }]).map((c) => html`<option value="${c.id}" ${c.id === g.category?.id ? 'selected' : ''}>${c.name}</option>`)}</select></label>
      <label class="ctl-n full"><span>Price (Shadow Coins)</span><input name="price" type="number" min="0" max="1000000" value="${g.price}" ${dis('price')}></label>
      <label class="ctl ctl-s"><span class="ctl-l">Rarity</span><select name="rarity" ${dis('rarity')}>${RARITIES.map((r) => html`<option value="${r}" ${r === g.rarity ? 'selected' : ''}>${RARITY_META[r]?.label ?? r}</option>`)}</select></label>
      ${canManage ? html`<div class="btnrow wrap"><button class="btn primary sm" type="submit">${ic('save')} Save details</button>
        ${g.status === 'archived' ? html`<button class="btn sm" type="button" data-act="gstatus" data-v="draft">Restore from archive</button>` : !prot ? html`<button class="btn sm" type="button" data-act="gstatus" data-v="archived">Archive</button>` : ''}
        ${g.status === 'published' && !prot ? html`<button class="btn sm" type="button" data-act="gstatus" data-v="draft">Unpublish</button>` : ''}</div>`
        : html`<p class="hint">Only designers and admins can edit gift details.</p>`}
      <div class="ginfo"><span>Thumbnail</span>${g.thumbnailUrl || g.artworkUrl ? html`<img class="gthumb" src="${g.thumbnailUrl || g.artworkUrl}" alt="">` : html`<small>made when you publish</small>`}</div>
      <p class="hint">Publishing makes this version of the artwork and animation the live gift. The editable project stays here and can be reopened any time.</p>
    </form>`;
  }

  // ── render ──────────────────────────────────────────────────────────
  function render() {
    const scroll = el.querySelector('[data-tabbody]')?.scrollTop ?? 0;
    const lscroll = el.querySelector('[data-rows]')?.scrollTop ?? 0;
    el.querySelectorAll('details[data-sec]').forEach((d) => openSecs.set(`${S.tab}:${d.dataset.sec}`, d.open));
    const body = { adjust: adjustTab, style: styleTab, color: colorTab, effects: effectsTab, gift: giftTab }[S.tab]();
    el.innerHTML = String(html`${layersSection()}
      <div class="ptabs" role="tablist">${TABS.map(([id, icon, label]) => html`<button role="tab" class="${S.tab === id ? 'active' : ''}" data-act="tab" data-tab="${id}" aria-selected="${S.tab === id}">${ic(icon)}<span>${label}</span></button>`)}</div>
      <div class="ptab-body" data-tabbody>${body}</div>`);
    el.querySelectorAll('details[data-sec]').forEach((d) => { const k = `${S.tab}:${d.dataset.sec}`; if (openSecs.has(k)) d.open = openSecs.get(k); });
    el.querySelector('[data-tabbody]').scrollTop = scroll;
    const rows = el.querySelector('[data-rows]');
    if (rows) rows.scrollTop = lscroll;
  }

  // ── events ──────────────────────────────────────────────────────────
  const onInput = (e) => {
    const t = e.target;
    if (t.dataset.path && !t.closest('[data-giftform]')) {
      let v = t.dataset.bool !== undefined ? t.checked : t.dataset.num !== undefined ? Number(t.value) : t.value;
      let path = t.dataset.path;
      if (t.dataset.num !== undefined && !Number.isFinite(v)) return;
      if (path.startsWith('bg.')) { E.edit((doc) => { doc.background[path.slice(3)] = v; }, { key: path, source: 'panel' }); syncPair(t); return; }
      if (path.startsWith('view.')) { E.edit((doc) => { setPath(doc, path, v); }, { key: path, source: 'panel' }); return; }
      if (path === 'opacity' && t.type === 'number') v = v / 100;
      if (path === 'tint' && t.type === 'number') v = v / 100;
      if (['text.weight', 'shape.sides'].includes(path)) v = Number(v);
      applyLayer(path, v, `${path}:${S.sel.join()}`);
      syncPair(t);
      if (t.type === 'checkbox' || t.tagName === 'SELECT') render();
      return;
    }
    if (t.dataset.doc) {
      const v = Number(t.value);
      if (!Number.isFinite(v)) return;
      if (t.dataset.doc === 'width' || t.dataset.doc === 'height') return; // applied on change
      E.edit((doc) => setPath(doc, t.dataset.doc, Math.max(4, v)), { key: t.dataset.doc, source: 'panel' });
      return;
    }
    if (t.dataset.fxp) {
      const d = EFFECT_DEFS[E.doc.animation.effects.find((x) => x.id === S.fxSel)?.type]?.params[t.dataset.fxp];
      const v = t.type === 'checkbox' ? t.checked : d?.type === 'range' || d?.type === 'int' ? Number(t.value) : t.value;
      editFx((f) => { f.params[t.dataset.fxp] = v; }, `fxp:${S.fxSel}:${t.dataset.fxp}`);
      const o = t.parentElement.querySelector('output, code');
      if (o) o.textContent = typeof v === 'number' ? fmtN(v, d.step < 1 ? 2 : 0) : v;
      return;
    }
    if (t.dataset.fxf) {
      const k = t.dataset.fxf;
      if (k === 'name') { editFx((f) => { f.name = t.value.slice(0, 60) || f.name; }, `fxn:${S.fxSel}`); return; }
      if (k === 'opacity') { editFx((f) => { f.opacity = Number(t.value); }, `fxo:${S.fxSel}`); t.nextElementSibling.textContent = `${Math.round(t.value * 100)}%`; return; }
      if (e.type !== 'change') return;
      editFx((f) => {
        if (k === 'start') f.start = Math.max(0, Math.round(Number(t.value) * 1000) || 0);
        else if (k === 'end') f.end = t.value === '' ? null : Math.max(f.start + 50, Math.round(Number(t.value) * 1000));
        else f[k] = t.value;
      });
      return;
    }
    if (t.dataset.rgb) {
      const [r, g, b, a] = parseColor(S.color);
      const c = { r, g, b, a, [t.dataset.rgb]: Number(t.value) };
      const hex = toHex([c.r, c.g, c.b]) + (c.a < 1 ? Math.round(c.a * 255).toString(16).padStart(2, '0') : '');
      S.color = hex;
      t.nextElementSibling.textContent = t.dataset.rgb === 'a' ? `${Math.round(c.a * 100)}%` : t.value;
      el.querySelector('[data-hex]').value = hex;
      el.querySelector('.sw.big').style.background = hex;
      E.root.querySelector('[data-color=color]').value = hex.slice(0, 7);
      return;
    }
    if (t.matches('[data-hex]') && /^#([0-9a-f]{6}|[0-9a-f]{8})$/i.test(t.value)) { S.color = t.value.toLowerCase(); E.root.querySelector('[data-color=color]').value = S.color.slice(0, 7); }
  };
  function syncPair(t) {
    const lab = t.closest('label');
    if (!lab) return;
    const other = [...lab.querySelectorAll('input[data-path]')].find((x) => x !== t);
    if (other) other.value = t.type === 'range' && other.type === 'number' && ['opacity', 'tint'].includes(t.dataset.path) ? Math.round(t.value * 100) : t.type === 'number' && ['opacity', 'tint'].includes(t.dataset.path) ? t.value / 100 : t.value;
    const code = lab.querySelector('code');
    if (code && t.type === 'color') code.textContent = t.value;
  }
  el.addEventListener('input', onInput);
  el.addEventListener('change', (e) => {
    const t = e.target;
    if (t.dataset.fxf && !['name', 'opacity'].includes(t.dataset.fxf)) onInput(e);
    if (t.dataset.doc === 'width' || t.dataset.doc === 'height') {
      const v = Math.max(64, Math.min(4096, Math.round(Number(t.value))));
      if (!Number.isFinite(v)) return;
      E.edit((doc) => {
        const dx = t.dataset.doc === 'width' ? (v - doc.width) / 2 : 0, dy = t.dataset.doc === 'height' ? (v - doc.height) / 2 : 0;
        for (const l of doc.layers) { l.x += dx; l.y += dy; for (const tr of doc.animation.tracks) if (tr.target === l.id && (tr.prop === 'x' || tr.prop === 'y')) for (const k of tr.keys) k.v += tr.prop === 'x' ? dx : dy; }
        doc[t.dataset.doc] = v;
      });
      E.view.fit();
    }
    if (t.matches('[data-hex]')) E.setColor(S.color);
    if (t.dataset.rgb) E.setColor(S.color);
    if (t.dataset.act === 'prop') S.proportional = t.checked;
    if (t.dataset.act === 'fxtoggle') { const id = t.closest('[data-fx]').dataset.fx; E.edit((doc) => { const f = doc.animation.effects.find((x) => x.id === id); f.enabled = t.checked; }); }
  });
  el.addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.target.closest('[data-giftform]');
    if (!form) return;
    const fd = Object.fromEntries(new FormData(form));
    if (fd.price !== undefined) fd.price = Number(fd.price);
    try {
      const r = await api.patch(`/projects/${E.project.id}/gift`, fd);
      E.project = { ...E.project, ...r.project };
      toastOk('Gift details saved');
      render();
    } catch (err) { toastError(err); }
  });

  const acts = {
    tab: (d) => { S.tab = d.tab; render(); },
    select: (_d, b, e) => {
      const id = b.closest('[data-lid]').dataset.lid;
      if (e.shiftKey || e.ctrlKey || e.metaKey || S.multi) E.select(S.sel.includes(id) ? S.sel.filter((x) => x !== id) : [...S.sel, id]);
      else E.select([id]);
    },
    vis: (_d, b) => E.toggle(b.closest('[data-lid]').dataset.lid, 'visible'),
    lock: (_d, b) => E.toggle(b.closest('[data-lid]').dataset.lid, 'locked'),
    collapse: (_d, b) => { const l = E.find(b.closest('[data-lid]').dataset.lid)?.layer; if (l) { l.collapsed = !l.collapsed; render(); } },
    addmenu: (_d, b) => E.dialogs.addLayerMenu(E, b),
    upload: () => E.dialogs.pickFiles(E),
    dup: () => E.duplicateSelected(),
    group: () => E.groupSelected(),
    ungroup: () => E.ungroup(),
    up: () => E.reorder('up'),
    down: () => E.reorder('down'),
    del: async () => { if (S.sel.length > 1 && !(await confirmDialog({ title: `Delete ${S.sel.length} layers?`, text: 'You can undo this.', confirmLabel: 'Delete', danger: true }))) return; E.removeSelected(); },
    rename: () => { const l = E.primary(); if (l) startRename(l.id); },
    key: (d) => toggleKey(d.prop),
    flipH: () => E.edit(() => E.selected().forEach((x) => { x.scaleX *= -1; })),
    flipV: () => E.edit(() => E.selected().forEach((x) => { x.scaleY *= -1; })),
    center: () => E.edit((doc) => E.selected().forEach((x) => { if (!E.find(x.id).parent) { const dx = doc.width / 2 - x.x, dy = doc.height / 2 - x.y; x.x += dx; x.y += dy; for (const tr of doc.animation.tracks) if (tr.target === x.id && (tr.prop === 'x' || tr.prop === 'y')) for (const k of tr.keys) k.v += tr.prop === 'x' ? dx : dy; } })),
    bg: (d) => E.edit((doc) => { doc.background.type = d.v; }),
    guideV: () => E.edit((doc) => { doc.view.guides.push({ id: uid('gd'), axis: 'v', pos: Math.round(doc.width / 2) }); }),
    guideH: () => E.edit((doc) => { doc.view.guides.push({ id: uid('gd'), axis: 'h', pos: Math.round(doc.height / 2) }); }),
    guidesClear: () => E.edit((doc) => { doc.view.guides = []; }),
    replace: () => E.dialogs.artworkPicker(E, { title: 'Replace image', multiple: false, onPick: ([a]) => {
      const l = E.primary();
      E.edit(() => {
        const t = E.find(l.id).layer;
        const w = t.width * 1;
        t.assetId = a.id; t.originalAssetId = a.id; t.crop = null;
        t.width = w; t.height = Math.round((w * a.height) / a.width);
      });
      toastOk('Image replaced', 'Position, size, style and animation were kept.');
    } }),
    restore: () => {
      const l = E.primary();
      E.edit(() => {
        const t = E.find(l.id).layer;
        if (t.type === 'raster') { t.type = 'image'; t.crop = null; t.frameMode = 'animate'; }
        t.assetId = t.originalAssetId; t.crop = null;
      });
      assets.load(l.originalAssetId).then((e) => E.edit(() => { const t = E.find(l.id).layer; t.height = Math.round((t.width * e.h) / e.w); }, { key: `restore${l.id}` })).catch(() => {});
      toastOk('Original artwork restored');
    },
    natural: async () => {
      const l = E.primary();
      const a = await api.get(`/assets/${l.originalAssetId ?? l.assetId}`).catch(() => null);
      if (!a?.asset) return;
      E.edit(() => { const t = E.find(l.id).layer; const cr = t.crop ?? { w: 1, h: 1 }; t.width = Math.round(a.asset.width * cr.w); t.height = Math.round(a.asset.height * cr.h); t.scaleX = Math.sign(t.scaleX); t.scaleY = Math.sign(t.scaleY); });
    },
    rasterize: () => rasterize(E, E.primary().id),
    removebg: () => E.dialogs.removeBackground(E, E.primary()),
    clearpx: () => {
      const l = E.primary();
      const e = assets.get(l.assetId);
      const c = document.createElement('canvas'); c.width = e?.w ?? l.width; c.height = e?.h ?? l.height;
      const id = assets.putCanvas(c);
      E.edit(() => { E.find(l.id).layer.assetId = id; });
    },
    filtersReset: () => E.edit(() => E.selected().forEach((x) => { x.filters = defaultFilters(); })),
    copyStyle: () => { const l = E.primary(); S.styleClip = JSON.stringify({ style: l.style, filters: l.filters, tint: l.tint, blend: l.blend, opacity: l.opacity }); toastOk('Style copied'); render(); },
    pasteStyle: () => { const s = JSON.parse(S.styleClip); E.edit(() => E.selected().forEach((x) => { Object.assign(x, JSON.parse(JSON.stringify(s))); })); },
    clearStyle: () => E.edit(() => E.selected().forEach((x) => { const d = defaultLayer(x.type); x.style = d.style; x.filters = d.filters; x.tint = d.tint; })),
    pickcolor: (d) => { const inp = E.root.querySelector(`[data-color=${d.which}]`); inp?.click(); },
    swap: () => { const a = S.color; S.color = S.color2; S.color2 = a; E.setColor(S.color); },
    setcolor: (d) => E.setColor(d.c),
    applycolor: (d) => { applyLayer(d.p, S.color.slice(0, 7), null); if (d.p.startsWith('style.')) E.edit(() => E.selected().forEach((x) => { const k = d.p.split('.')[1]; x.style[k].enabled = true; })); if (d.p === 'tintColor') E.edit((doc) => E.selected().forEach((x) => { if (!x.tint.amount) E.setProp(doc, x.id, 'tint', 0.6); })); },
    fxadd: () => fxPicker(),
    fxsel: (_d, b) => { S.fxSel = b.closest('[data-fx]').dataset.fx; render(); },
    fxup: (_d, b) => moveFx(b.closest('[data-fx]').dataset.fx, 1),
    fxdown: (_d, b) => moveFx(b.closest('[data-fx]').dataset.fx, -1),
    fxseed: () => editFx((f) => { f.seed = 1 + Math.floor(Math.random() * 2147483000); }),
    fxdup: () => { const f = E.doc.animation.effects.find((x) => x.id === S.fxSel); const c = { ...JSON.parse(JSON.stringify(f)), id: uid('fx'), name: `${f.name} copy`.slice(0, 60), seed: 1 + Math.floor(Math.random() * 2147483000) }; delete c.src; E.edit((doc) => doc.animation.effects.push(c)); S.fxSel = c.id; render(); },
    fxdel: () => { const id = S.fxSel; E.edit((doc) => { const f = doc.animation.effects.find((x) => x.id === id); doc.animation.effects = doc.animation.effects.filter((x) => x.id !== id); if (f?.src === 'simple') doc.animation.simple.presets = []; }); S.fxSel = null; },
    fxsave: async () => {
      const f = E.doc.animation.effects.find((x) => x.id === S.fxSel);
      const name = await E.dialogs.prompt({ title: 'Save effect preset', label: 'Preset name', value: f.name });
      if (!name) return;
      await api.post('/presets', { name, type: f.type, params: effectParams(f.type, f.params), blend: f.blend, place: f.place });
      presets = null; loadPresets();
      toastOk('Effect preset saved', 'Find it in “Add effect” and in the Effects Library.');
    },
    gstatus: async (d) => {
      try {
        if (d.v === 'archived' && !(await confirmDialog({ title: 'Archive this gift?', text: 'It disappears from the catalog but nothing is deleted. You can restore it from the library.', confirmLabel: 'Archive' }))) return;
        const r = await api.patch(`/projects/${E.project.id}/gift`, { status: d.v });
        E.project = { ...E.project, ...r.project }; render(); toastOk(`Gift is now ${d.v}`);
      } catch (err) { toastError(err); }
    },
  };
  function moveFx(id, dir) {
    E.edit((doc) => {
      const a = doc.animation.effects, i = a.findIndex((x) => x.id === id), j = i + dir;
      if (j < 0 || j >= a.length) return;
      [a[i], a[j]] = [a[j], a[i]];
    });
  }
  function startRename(id) {
    const row = el.querySelector(`[data-lid="${id}"] .lr-name`);
    const l = E.find(id)?.layer;
    if (!row || !l) return;
    const inp = document.createElement('input');
    inp.className = 'lr-edit'; inp.value = l.name; inp.maxLength = 80;
    row.replaceWith(inp);
    inp.focus(); inp.select();
    let done = false;
    const commit = (ok) => { if (done) return; done = true; if (ok && inp.value.trim()) E.rename(id, inp.value.trim()); else render(); };
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') commit(true); if (e.key === 'Escape') commit(false); });
    inp.addEventListener('blur', () => commit(true));
  }
  el.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-act]');
    if (!b || b.tagName === 'INPUT' && b.type === 'checkbox') return;
    if (b.closest('summary') && b.tagName === 'INPUT') return;
    const h = acts[b.dataset.act];
    if (!h) return;
    e.preventDefault();
    try { await h(b.dataset, b, e); } catch (err) { toastError(err); }
  });
  el.addEventListener('dblclick', (e) => { const n = e.target.closest('.lr-name'); if (n) startRename(n.closest('[data-lid]').dataset.lid); });

  // drag to reorder layers (touch + mouse) using the grip
  let drag = null;
  el.addEventListener('pointerdown', (e) => {
    const grip = e.target.closest('[data-grip]');
    if (!grip) return;
    e.preventDefault();
    const row = grip.closest('[data-lid]');
    drag = { id: row.dataset.lid, row, y0: e.clientY };
    row.classList.add('dragging');
    grip.setPointerCapture(e.pointerId);
  });
  el.addEventListener('pointermove', (e) => {
    if (!drag) return;
    drag.row.style.transform = `translateY(${e.clientY - drag.y0}px)`;
    el.querySelectorAll('.lrow').forEach((r) => r.classList.remove('drop-above', 'drop-below', 'drop-into'));
    const over = document.elementsFromPoint(e.clientX, e.clientY).find((x) => x.classList?.contains('lrow') && x !== drag.row);
    if (!over) { drag.target = null; return; }
    const r = over.getBoundingClientRect(), u = (e.clientY - r.top) / r.height;
    const isGroup = E.find(over.dataset.lid)?.layer.type === 'group';
    const where = isGroup && u > 0.3 && u < 0.7 ? 'into' : u < 0.5 ? 'above' : 'below';
    over.classList.add(`drop-${where}`);
    drag.target = { id: over.dataset.lid, where };
  });
  const endDrag = () => {
    if (!drag) return;
    const d = drag; drag = null;
    d.row.style.transform = '';
    if (d.target) E.moveLayer(d.id, d.target.id, d.target.where); else render();
  };
  el.addEventListener('pointerup', endDrag);
  el.addEventListener('pointercancel', endDrag);

  return { render, fxPicker };
}
void raw; void toast;
