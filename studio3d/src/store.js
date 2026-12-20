// Editor state: the open project, its 3D scene document, undo/redo history, autosave + crash recovery,
// selection, workflow step, panel layout and playback. Per-frame values live in the frame record
// (engine/GiftScene.jsx), not here, so the UI never re-renders at 60 fps.
import { create } from 'zustand';
import { api, auth } from '@classic/js/api.js';
import { normalizeScene, defaultObject, defaultLight, defaultEffect, uid3 } from '@shared/scene-schema.js';
import { createFrameRecord } from './engine/GiftScene.jsx';
import { detectCapabilities, QUALITY } from './engine/loaders.js';

export { api, auth };
const HISTORY = 80;
const RECOVER = (id) => `snx3d:recover:${id}`;
const LAYOUT = 'snx3d:layout';
const clone = (o) => JSON.parse(JSON.stringify(o));

export const STEPS = [
  ['create', 'Create', 'Start from a template, a creature or a blank scene'],
  ['import', 'Import', 'Bring in images and 3D models'],
  ['customize', 'Customize', 'Arrange objects, parts and the camera'],
  ['materials', 'Materials', 'Hologram material lab'],
  ['lighting', 'Lighting', 'Lights and environment'],
  ['effects', 'Effects', 'Energy, fire, particles and light'],
  ['animate', 'Animate', 'Simple presets or keyframes'],
  ['info', 'Gift info', 'Name, price, rarity and description'],
  ['preview', 'Preview', 'Test like a recipient would see it'],
  ['export', 'Save / export', 'Files for sharing and integration'],
];

const caps = (() => { try { return detectCapabilities(); } catch { return { webgl: false, tier: 'none', profile: QUALITY.low }; } })();
const savedLayout = (() => { try { return JSON.parse(localStorage.getItem(LAYOUT)) ?? {}; } catch { return {}; } })();

export const COMPACT_QUERY = '(max-width: 900px), (orientation: portrait) and (max-width: 1100px)';
export const isCompact = () => typeof matchMedia === 'function' && matchMedia(COMPACT_QUERY).matches;
export const useStudio = create((set, get) => ({
  user: null, permissions: [],
  caps, qualityId: savedLayout.quality ?? caps.profile.id,
  project: null, doc: null, revision: 0, loading: false, loadError: null,
  dirty: false, saving: false, saveError: null, lastSaved: null, conflict: null, recovery: null,
  past: [], future: [], lastLabel: null, lastAt: 0,
  selection: null, selectedPart: null, step: 'customize', gizmo: 'translate',
  frame: { current: createFrameRecord() }, playing: true,
  panels: { left: true, right: true, bottom: true, leftW: 280, rightW: 340, bottomH: 220, ...(savedLayout.panels ?? {}) },
  modelStatus: {},

  setQuality(id) { set({ qualityId: id }); get().persistLayout(); },
  // On narrow / portrait screens the side panels are overlay drawers: only one is open at a time.
  setPanels(p) {
    const next = { ...get().panels, ...p };
    if (isCompact()) { if (p.left) next.right = false; if (p.right) next.left = false; }
    set({ panels: next }); if (!isCompact()) get().persistLayout();
  },
  persistLayout() { const { panels, qualityId } = get(); localStorage.setItem(LAYOUT, JSON.stringify({ panels, quality: qualityId })); },

  async loadMe() {
    if (!auth.token) return null;
    try { const r = await api.get('/auth/me'); set({ user: r.user, permissions: r.permissions }); return r.user; }
    catch { auth.token = null; set({ user: null }); return null; }
  },
  can(p) { return get().permissions.includes(p); },

  // ── project lifecycle ────────────────────────────────────────────
  async open(id) {
    if (get().dirty && get().project && get().project.id !== id) await get().save().catch(() => {});
    set({ loading: true, loadError: null, project: null, doc: null, selection: null, past: [], future: [], dirty: false, recovery: null, conflict: null });
    try {
      const { project } = await api.get(`/projects/${id}`);
      if (project.doc.kind !== '3d') { set({ loading: false, loadError: { twoD: true, project } }); return; }
      const fr = createFrameRecord();
      fr.t = project.doc.scene.timeline.duration * project.doc.scene.timeline.poster;
      set({ project, doc: project.doc, revision: project.revision, loading: false, frame: { current: fr }, playing: true, step: get().step === 'create' ? 'customize' : get().step });
      fr.playing = true;
      // crash recovery: a newer unsaved copy from this device?
      try {
        const rec = JSON.parse(localStorage.getItem(RECOVER(id)) ?? 'null');
        if (rec && rec.baseRevision === project.revision && JSON.stringify(rec.doc.scene) !== JSON.stringify(project.doc.scene)) set({ recovery: rec });
        else if (rec) localStorage.removeItem(RECOVER(id));
      } catch { localStorage.removeItem(RECOVER(id)); }
    } catch (e) { set({ loading: false, loadError: { message: e.message } }); }
  },
  close() { set({ project: null, doc: null, selection: null, past: [], future: [] }); },
  applyRecovery() { const r = get().recovery; if (!r) return; get().setScene(() => normalizeScene(r.doc.scene), 'Recovered unsaved changes'); set({ recovery: null }); },
  discardRecovery() { localStorage.removeItem(RECOVER(get().project.id)); set({ recovery: null }); },

  /** Replace the scene through an updater. Rapid edits with the same label (slider drags) share one undo step. */
  setScene(updater, label = 'Edit', { coalesce = true } = {}) {
    const { doc, past, lastLabel, lastAt } = get();
    if (!doc) return;
    const next = normalizeScene(updater(clone(doc.scene)));
    const now = Date.now();
    const merge = coalesce && label === lastLabel && now - lastAt < 900;
    const tl = next.timeline;
    const nd = { ...doc, scene: next, animation: { ...doc.animation, duration: tl.duration, fps: tl.fps, loop: tl.loop } };
    set({ doc: nd, dirty: true, past: merge ? past : [...past, { scene: doc.scene, label }].slice(-HISTORY), future: [], lastLabel: label, lastAt: now });
    get().frame.current.boundsDirty = true;
    get().writeRecovery();
    get().scheduleSave();
  },
  undo() {
    const { past, future, doc } = get();
    if (!past.length) return;
    const prev = past[past.length - 1];
    set({ doc: { ...doc, scene: prev.scene }, past: past.slice(0, -1), future: [{ scene: doc.scene, label: prev.label }, ...future], dirty: true, lastLabel: null });
    get().writeRecovery(); get().scheduleSave();
  },
  redo() {
    const { past, future, doc } = get();
    if (!future.length) return;
    const nx = future[0];
    set({ doc: { ...doc, scene: nx.scene }, future: future.slice(1), past: [...past, { scene: doc.scene, label: nx.label }], dirty: true, lastLabel: null });
    get().writeRecovery(); get().scheduleSave();
  },
  writeRecovery() {
    const { project, doc, revision } = get();
    if (!project) return;
    try { localStorage.setItem(RECOVER(project.id), JSON.stringify({ doc, baseRevision: revision, at: new Date().toISOString() })); } catch { /* storage full: autosave still runs */ }
  },
  _saveTimer: null,
  scheduleSave() {
    clearTimeout(get()._saveTimer);
    const autosave = get().user?.settings?.autosave !== false;
    if (autosave) set({ _saveTimer: setTimeout(() => get().save().catch(() => {}), 2500) });
  },
  async save({ version, thumbnailAssetId } = {}) {
    const { project, doc, revision, saving } = get();
    if (!project || !doc) return;
    if (saving) { await new Promise((r) => setTimeout(r, 300)); return get().save({ version, thumbnailAssetId }); }
    set({ saving: true, saveError: null });
    try {
      const r = await api.put(`/projects/${project.id}`, { doc, baseRevision: revision, version, thumbnailAssetId });
      const stillSame = get().doc === doc;
      set({ revision: r.revision, saving: false, dirty: !stillSame, lastSaved: r.updatedAt, project: { ...get().project, ...r.project } });
      if (stillSame) localStorage.removeItem(RECOVER(project.id));
      else get().writeRecovery();
      return r;
    } catch (e) {
      set({ saving: false, saveError: e.message, conflict: e.code === 'revision_conflict' ? e.details : null });
      throw e;
    }
  },
  async reloadAfterConflict() { const id = get().project.id; get().writeRecovery(); await get().open(id); },

  // ── scene helpers ────────────────────────────────────────────────
  select(id, part = null) { set({ selection: id, selectedPart: part }); },
  object(id) { return get().doc?.scene.objects.find((o) => o.id === id) ?? null; },
  updateObject(id, fn, label = 'Edit object') { get().setScene((s) => { const o = s.objects.find((x) => x.id === id); if (o) fn(o, s); return s; }, `${label}:${id}`); },
  addObject(type, o = {}) {
    const obj = defaultObject(type, o);
    get().setScene((s) => { s.objects.push(obj); return s; }, `Add ${type}`, { coalesce: false });
    set({ selection: obj.id });
    return obj.id;
  },
  duplicateObject(id) {
    const src = get().object(id);
    if (!src) return;
    const copy = { ...clone(src), id: uid3('ob'), name: `${src.name} copy`, position: [src.position[0] + 0.4, src.position[1], src.position[2]] };
    get().setScene((s) => { s.objects.push(copy); return s; }, 'Duplicate', { coalesce: false });
    set({ selection: copy.id });
  },
  removeObject(id) {
    get().setScene((s) => {
      const gone = new Set([id]);
      let grew = true;
      while (grew) { grew = false; for (const o of s.objects) if (o.parent && gone.has(o.parent) && !gone.has(o.id)) { gone.add(o.id); grew = true; } }
      s.objects = s.objects.filter((o) => !gone.has(o.id));
      s.timeline.tracks = s.timeline.tracks.filter((t) => !gone.has(t.target.split(':')[0]));
      for (const f of s.effects) if (gone.has(f.target)) f.target = null;
      return s;
    }, 'Delete', { coalesce: false });
    set({ selection: null });
  },
  addLight(type, o) { const l = defaultLight(type, o); get().setScene((s) => { s.lights.push(l); return s; }, 'Add light', { coalesce: false }); return l.id; },
  addEffect(type, o) { const f = defaultEffect(type, o); get().setScene((s) => { s.effects.push(f); return s; }, 'Add effect', { coalesce: false }); return f.id; },

  // ── playback ─────────────────────────────────────────────────────
  setPlaying(v) { get().frame.current.playing = v; set({ playing: v }); },
  seek(t) { const F = get().frame.current, D = get().doc?.scene.timeline.duration ?? 4000; F.t = Math.max(0, Math.min(D, t)); },
}));

/** Subscribe to the frame record at a modest rate (timeline playhead, fps meter). */
import { useEffect, useState } from 'react';
export function useFrameValue(read, hz = 20) {
  const frame = useStudio((s) => s.frame);
  const [v, setV] = useState(() => read(frame.current));
  useEffect(() => {
    let raf, last = 0, prev;
    const tick = (now) => { raf = requestAnimationFrame(tick); if (now - last < 1000 / hz) return; last = now; const n = read(frame.current); if (n !== prev) { prev = n; setV(n); } };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [frame]); // eslint-disable-line react-hooks/exhaustive-deps
  return v;
}
