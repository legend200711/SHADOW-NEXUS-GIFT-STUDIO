// Editor panels: scene outliner, add menu, object properties, Material Lab, Lighting & Environment Lab,
// Effects Lab, animation settings, gift information and project versions.
import { useEffect, useMemo, useState } from 'react';
import { create } from 'zustand';
import { useStudio, api } from '../store.js';
import { MATERIAL_PARAMS, MATERIAL_MODES, MATERIAL_PRESETS, ENVIRONMENT_PRESETS, ATMOSPHERES, LIGHT_TYPES, EFFECT3D_DEFS, ANIM3D_PRESETS, CREATURES, PRIMITIVES } from '@shared/hologram-presets.js';
import { environmentFromPreset, lightsFromPreset, defaultMaterial, uid3, SCENE_LIMITS } from '@shared/scene-schema.js';
import { RARITIES } from '@shared/rarity.js';
import { Btn, Icon, Slider, ColorField, Check, Seg, Section, toast, toastError, confirmAsk, promptAsk, Coin, timeAgo } from './common.jsx';

const clone = (o) => JSON.parse(JSON.stringify(o));
const TYPE_ICON = { creature: 'sparkle', model: 'box', image: 'image', primitive: 'grid', group: 'group' };

// ── custom presets (server: /api/presets?scope=3d) ───────────────────
export const usePresets = create((set, get) => ({
  list: [], loaded: false,
  async load(force = false) { if (get().loaded && !force) return; try { const r = await api.get('/presets?scope=3d'); set({ list: r.presets, loaded: true }); } catch (e) { toastError(e); } },
  async add(type, name, config) { const r = await api.post('/presets', { type, name, config }); set({ list: [r.preset, ...get().list] }); toast('Preset saved', name, 'ok'); return r.preset; },
  async remove(id) { await api.del(`/presets/${id}`); set({ list: get().list.filter((p) => p.id !== id) }); },
}));
function CustomPresets({ type, onApply }) {
  const { list, load, remove } = usePresets();
  useEffect(() => { load(); }, [load]);
  const mine = list.filter((p) => p.type === type);
  if (!mine.length) return <p className="mute small" style={{ margin: 0 }}>No custom presets yet.</p>;
  return <div className="list">{mine.map((p) => (
    <div key={p.id} className="item" onClick={() => onApply(p.config)}>
      <Icon name="star" /><span className="nm">{p.name}</span>
      <Btn className="ghost icon sm" icon="trash" aria-label={`Delete preset ${p.name}`} onClick={async (e) => { e.stopPropagation(); if (await confirmAsk({ title: 'Delete preset?', text: p.name, confirm: 'Delete', danger: true })) remove(p.id).catch(toastError); }} />
    </div>))}</div>;
}
async function savePreset(type, config) {
  const name = await promptAsk({ title: 'Save as preset', text: 'Give this preset a name.', value: '', max: 60 });
  if (name) usePresets.getState().add(type, name, config).catch(toastError);
}

// ── outliner ─────────────────────────────────────────────────────────
export function Outliner() {
  const scene = useStudio((s) => s.doc.scene);
  const selection = useStudio((s) => s.selection);
  const S = useStudio.getState();
  const tree = useMemo(() => {
    const kids = new Map();
    for (const o of scene.objects) { const k = o.parent ?? null; if (!kids.has(k)) kids.set(k, []); kids.get(k).push(o); }
    const out = [];
    const walk = (p, d) => (kids.get(p) ?? []).forEach((o) => { out.push([o, d]); walk(o.id, d + 1); });
    walk(null, 0);
    return out;
  }, [scene.objects]);
  return (
    <>
      <Section title={`Objects (${scene.objects.length})`} right={<AddMenu />}>
        <div className="list" role="tree" aria-label="Scene objects">
          {tree.map(([o, d]) => (
            <div key={o.id} role="treeitem" aria-selected={selection === o.id} className={`item ${selection === o.id ? 'on' : ''}`} style={{ paddingLeft: 8 + d * 16 }} onClick={() => S.select(o.id)}>
              <Icon name={TYPE_ICON[o.type]} />
              <div className="nm"><div>{o.name}</div><div className="sub">{o.type === 'creature' ? CREATURES[o.creature.kind].label : o.type === 'primitive' ? PRIMITIVES.find((p) => p[0] === o.primitive.kind)?.[1] : o.type}</div></div>
              <div className="acts">
                <Btn className="ghost icon sm" icon={o.visible ? 'eye' : 'eyeoff'} aria-label={o.visible ? 'Hide' : 'Show'} onClick={(e) => { e.stopPropagation(); S.updateObject(o.id, (x) => { x.visible = !x.visible; }, 'Visibility'); }} />
                <Btn className="ghost icon sm" icon={o.locked ? 'lock' : 'unlock'} aria-label={o.locked ? 'Unlock' : 'Lock'} onClick={(e) => { e.stopPropagation(); S.updateObject(o.id, (x) => { x.locked = !x.locked; }, 'Lock'); }} />
              </div>
            </div>
          ))}
          {!tree.length && <p className="mute small">The scene is empty. Add a creature, a 3D model or an image.</p>}
        </div>
      </Section>
      <Section title={`Lights (${scene.lights.length})`}>
        <div className="list">{scene.lights.map((l) => <div key={l.id} className="item" onClick={() => useStudio.setState({ step: 'lighting', selection: null })}><span className="swatch" style={{ background: l.color, opacity: l.enabled ? 1 : 0.3 }} /><span className="nm">{l.name}</span><span className="sub">{l.type}</span></div>)}</div>
      </Section>
      <Section title={`Effects (${scene.effects.length})`}>
        <div className="list">{scene.effects.map((f) => <div key={f.id} className="item" onClick={() => useStudio.setState({ step: 'effects', selectedEffect: f.id })}><span className="swatch" style={{ background: `linear-gradient(135deg, ${f.color}, ${f.color2})`, opacity: f.enabled ? 1 : 0.3 }} /><span className="nm">{f.name}</span></div>)}
          {!scene.effects.length && <p className="mute small" style={{ margin: 0 }}>No effects yet.</p>}</div>
      </Section>
    </>
  );
}

export function AddMenu() {
  const [open, setOpen] = useState(false);
  const S = useStudio.getState();
  const add = (type, o) => { if (useStudio.getState().doc.scene.objects.length >= SCENE_LIMITS.objects) return toast('Scene is full', `Up to ${SCENE_LIMITS.objects} objects.`, 'error'); S.addObject(type, o); setOpen(false); };
  return (
    <>
      <Btn className="sm" icon="plus" onClick={() => setOpen(!open)} aria-expanded={open}>Add</Btn>
      {open && (
        <div className="card col" style={{ position: 'absolute', left: 12, right: 12, marginTop: 34, zIndex: 20, background: 'var(--panel-solid)' }}>
          <b className="small dim">Creatures (real 3D models with animatable parts)</b>
          <div className="row wrap">{Object.entries(CREATURES).map(([k, c]) => <Btn key={k} className="sm" onClick={() => add('creature', { name: c.label, creature: { kind: k }, position: [0, 0.19, 0] })}>{c.label}</Btn>)}</div>
          <b className="small dim">Shapes</b>
          <div className="row wrap">{PRIMITIVES.map(([k, l]) => <Btn key={k} className="sm" onClick={() => add('primitive', { name: l, primitive: { kind: k }, castShadow: k !== 'platform', position: k === 'platform' ? [0, 0, 0] : [0, 0.2, 0], material: k === 'platform' ? { ...defaultMaterial(), glow: 1.2 } : undefined })}>{l}</Btn>)}</div>
          <div className="row wrap">
            <Btn className="sm" icon="group" onClick={() => add('group', { name: 'Group' })}>Group</Btn>
            <Btn className="sm" icon="image" onClick={() => { useStudio.setState({ leftTab: 'assets' }); setOpen(false); }}>Image / 3D model…</Btn>
          </div>
        </div>
      )}
    </>
  );
}

// ── properties ───────────────────────────────────────────────────────
const Vec = ({ label, v, onChange, step = 0.05, min = -10, max = 10 }) => (
  <div className="col" style={{ gap: 2 }}>{['X', 'Y', 'Z'].map((a, i) => <Slider key={a} label={`${label} ${a}`} value={v[i]} min={min} max={max} step={step} onChange={(n) => { const c = [...v]; c[i] = n; onChange(c); }} />)}</div>
);
export function Properties() {
  const sel = useStudio((s) => s.selection);
  const o = useStudio((s) => s.doc.scene.objects.find((x) => x.id === s.selection));
  if (!sel || !o) return <CameraProps />;
  return <ObjectProps o={o} />;
}
function ObjectProps({ o }) {
  const S = useStudio.getState();
  const objects = useStudio((s) => s.doc.scene.objects);
  const part = useStudio((s) => s.selectedPart);
  const status = useStudio((s) => s.modelStatus[o.id]);
  const up = (fn, label) => S.updateObject(o.id, fn, label);
  const parents = objects.filter((x) => x.id !== o.id && x.parent !== o.id);
  return (
    <>
      <Section title="Object" right={<div className="row">
        <Btn className="ghost icon sm" icon="copy" aria-label="Duplicate" title="Duplicate (Ctrl+D)" onClick={() => S.duplicateObject(o.id)} />
        <Btn className="ghost icon sm danger" icon="trash" aria-label="Delete" onClick={() => S.removeObject(o.id)} />
      </div>}>
        <input className="input" value={o.name} maxLength={60} onChange={(e) => up((x) => { x.name = e.target.value; }, 'Rename')} aria-label="Object name" />
        <label className="field">Attached to
          <select className="input" value={o.parent ?? ''} onChange={(e) => up((x) => { x.parent = e.target.value || null; }, 'Parent')}>
            <option value="">Scene (no parent)</option>{parents.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select></label>
      </Section>
      <Section title="Transform">
        <Vec label="Position" v={o.position} onChange={(v) => up((x) => { x.position = v; }, 'Move')} />
        <Vec label="Rotation" v={o.rotation} step={1} min={-180} max={180} onChange={(v) => up((x) => { x.rotation = v; }, 'Rotate')} />
        <Slider label="Scale" value={o.scale[0]} min={0.05} max={4} step={0.01} onChange={(n) => up((x) => { x.scale = [n, n, n]; }, 'Scale')} />
        <Slider label="Opacity" value={o.opacity} onChange={(n) => up((x) => { x.opacity = n; }, 'Opacity')} />
        <Check label="Casts shadows (solid / original materials)" value={o.castShadow} onChange={(v) => up((x) => { x.castShadow = v; }, 'Shadow')} />
      </Section>
      {o.type === 'creature' && (
        <Section title="Creature">
          <label className="field">Model
            <select className="input" value={o.creature.kind} onChange={(e) => up((x) => { x.creature.kind = e.target.value; }, 'Creature')}>
              {Object.entries(CREATURES).map(([k, c]) => <option key={k} value={k}>{c.label}</option>)}
            </select></label>
          <Slider label="Idle motion" value={o.creature.motion} max={3} onChange={(n) => up((x) => { x.creature.motion = n; }, 'Motion')} />
          <Slider label="Motion speed" value={o.creature.speed} max={4} onChange={(n) => up((x) => { x.creature.speed = n; }, 'Motion speed')} />
          <b className="small dim">Parts — pick one, then animate it in the timeline</b>
          <div className="row wrap">{CREATURES[o.creature.kind].parts.map((p) => <Btn key={p} className={`sm ${part === p ? 'on' : ''}`} onClick={() => S.select(o.id, part === p ? null : p)}>{p}</Btn>)}</div>
        </Section>
      )}
      {o.type === 'model' && (
        <Section title="3D model">
          {!o.model.assetId && <p className="notice">No model file yet. Upload a GLB or GLTF in the Assets tab, then choose “Use in scene”.</p>}
          {status?.loading && <div className="col"><span className="small dim">Loading model… {Math.round((status.progress ?? 0) * 100)}%</span><div className="progress"><i style={{ width: `${(status.progress ?? 0) * 100}%` }} /></div></div>}
          {status?.error && <p className="notice red">{status.error}</p>}
          {status?.clips?.length > 0 && <label className="field">Skeletal animation
            <select className="input" value={o.model.clip ?? ''} onChange={(e) => up((x) => { x.model.clip = e.target.value || null; }, 'Clip')}>
              <option value="">First clip</option>{status.clips.map((c) => <option key={c} value={c}>{c}</option>)}
            </select></label>}
          {status && !status.loading && !status.error && !status.clips?.length && <p className="mute small">This model has no built-in animation. Animate it with presets or keyframes.</p>}
          <Slider label="Clip speed" value={o.model.clipSpeed} max={4} onChange={(n) => up((x) => { x.model.clipSpeed = n; }, 'Clip speed')} />
          <Check label="Fit to the platform (auto size and center)" value={o.model.normalize} onChange={(v) => up((x) => { x.model.normalize = v; }, 'Normalize')} />
        </Section>
      )}
      {o.type === 'image' && (
        <Section title="Image hologram">
          <Slider label="Width" value={o.image.width} min={0.1} max={6} onChange={(n) => up((x) => { x.image.width = n; }, 'Image size')} />
          <Slider label="Height" value={o.image.height} min={0.1} max={6} onChange={(n) => up((x) => { x.image.height = n; }, 'Image size')} />
          <Slider label="Depth slices" value={o.image.slices} min={1} max={12} step={1} onChange={(n) => up((x) => { x.image.slices = n; }, 'Slices')} />
          <Slider label="Slice depth" value={o.image.depth} max={1} onChange={(n) => up((x) => { x.image.depth = n; }, 'Depth')} />
          <Check label="Always face the camera" value={o.image.billboard} onChange={(v) => up((x) => { x.image.billboard = v; }, 'Billboard')} />
          <Check label="Visible from behind" value={o.image.doubleSided} onChange={(v) => up((x) => { x.image.doubleSided = v; }, 'Two-sided')} />
          {o.image.projectId && <a className="btn sm" href={`/classic.html#/editor/${o.image.projectId}`} target="_blank" rel="noreferrer"><Icon name="edit" />Edit artwork in the 2D editor</a>}
        </Section>
      )}
      {o.type === 'primitive' && (
        <Section title="Shape">
          <select className="input" value={o.primitive.kind} onChange={(e) => up((x) => { x.primitive.kind = e.target.value; }, 'Shape')} aria-label="Shape">
            {PRIMITIVES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </Section>
      )}
    </>
  );
}
function CameraProps() {
  const cam = useStudio((s) => s.doc.scene.camera);
  const S = useStudio.getState();
  const useView = () => {
    const st = S.three; if (!st) return;
    const c = st.camera, ctl = st.controls;
    const t = ctl?.target ?? { x: 0, y: 1, z: 0 };
    S.setScene((s) => { s.camera.position = [c.position.x, c.position.y, c.position.z].map((v) => +v.toFixed(3)); s.camera.target = [t.x, t.y, t.z].map((v) => +v.toFixed(3)); return s; }, 'Camera', { coalesce: false });
    toast('Camera saved', 'Previews and exports start from this view.', 'ok');
  };
  return (
    <>
      <p className="mute small" style={{ margin: 0 }}>Select an object in the viewport or the outliner to edit it. Drag to orbit, pinch to zoom, two fingers to pan.</p>
      <Section title="Gift camera">
        <Btn icon="eye" onClick={useView}>Use the current view</Btn>
        <Slider label="Field of view" value={cam.fov} min={15} max={80} step={1} onChange={(n) => S.setScene((s) => { s.camera.fov = n; return s; }, 'Fov')} />
        <Check label="Slowly orbit in previews and exports" value={cam.autoRotate} onChange={(v) => S.setScene((s) => { s.camera.autoRotate = v; return s; }, 'Auto orbit')} />
      </Section>
    </>
  );
}

// ── Material Lab ─────────────────────────────────────────────────────
export function MaterialLab() {
  const objects = useStudio((s) => s.doc.scene.objects);
  const sel = useStudio((s) => s.selection);
  const S = useStudio.getState();
  const target = objects.find((o) => o.id === sel) ?? objects.find((o) => o.type !== 'primitive' && o.type !== 'group') ?? objects[0];
  if (!target) return <p className="mute">Add an object first.</p>;
  const m = target.material;
  const set = (fn, label = 'Material') => S.updateObject(target.id, (o) => { fn(o.material); }, label);
  const applyAll = () => S.setScene((s) => { for (const o of s.objects) if (!(o.type === 'primitive' && o.primitive.kind === 'platform')) o.material = clone(m); return s; }, 'Material to all', { coalesce: false });
  return (
    <>
      <Section title="Editing">
        <select className="input" value={target.id} onChange={(e) => S.select(e.target.value)} aria-label="Object">
          {objects.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
        </select>
        <Seg value={m.mode} options={MATERIAL_MODES} onChange={(v) => set((x) => { x.mode = v; }, 'Material mode')} label="Material mode" />
      </Section>
      <Section title="Presets">
        <div className="presetgrid">{Object.entries(MATERIAL_PRESETS).map(([k, p]) => (
          <button key={k} type="button" className={`preset ${m.preset === k ? 'on' : ''}`} onClick={() => set((x) => { Object.assign(x, clone(p.params), { preset: k, mode: x.mode === 'original' ? 'hologram' : x.mode }); }, 'Material preset')}>
            <i className="chip" style={{ background: `radial-gradient(circle at 35% 35%, #fff8, transparent 40%), linear-gradient(135deg, ${p.params.color}, ${p.params.accent})`, boxShadow: `0 0 ${8 + p.params.glow * 6}px ${p.params.color}55` }} />
            <span>{p.label}</span>
          </button>))}</div>
        <b className="small dim">My materials</b>
        <CustomPresets type="material3d" onApply={(c) => set((x) => Object.assign(x, c), 'Material preset')} />
      </Section>
      <Section title="Parameters" right={<Btn className="sm" icon="save" onClick={() => savePreset('material3d', m)}>Save preset</Btn>}>
        {Object.entries(MATERIAL_PARAMS).map(([k, d]) => d.type === 'color'
          ? <ColorField key={k} label={d.label} value={m[k]} onChange={(v) => set((x) => { x[k] = v; x.preset = null; }, `Material ${k}`)} />
          : <Slider key={k} label={d.label} value={m[k]} min={d.min} max={d.max} step={d.step} onChange={(v) => set((x) => { x[k] = v; x.preset = null; }, `Material ${k}`)} />)}
        <div className="row wrap">
          <Btn className="sm" onClick={applyAll}>Apply to every object</Btn>
          {m.preset == null && <Btn className="sm ghost" onClick={() => set((x) => Object.assign(x, defaultMaterial('electricBlue'), { mode: x.mode }), 'Reset material')}>Reset</Btn>}
        </div>
      </Section>
    </>
  );
}

// ── Lighting & Environment Lab ───────────────────────────────────────
export function LightingLab() {
  const env = useStudio((s) => s.doc.scene.environment);
  const lights = useStudio((s) => s.doc.scene.lights);
  const S = useStudio.getState();
  const [open, setOpen] = useState(null);
  const setEnv = (fn, label = 'Environment') => S.setScene((s) => { fn(s.environment, s); return s; }, label);
  const setLight = (id, fn, label = 'Light') => S.setScene((s) => { const l = s.lights.find((x) => x.id === id); if (l) fn(l); return s; }, `${label}:${id}`);
  const applyPreset = (id) => S.setScene((s) => { s.environment = environmentFromPreset(id); s.lights = lightsFromPreset(id); return s; }, 'Environment preset', { coalesce: false });
  return (
    <>
      <Section title="Environment presets">
        <div className="presetgrid">{Object.entries(ENVIRONMENT_PRESETS).map(([k, p]) => (
          <button key={k} type="button" className={`preset ${env.preset === k ? 'on' : ''}`} onClick={() => applyPreset(k)}>
            <i className="chip" style={{ background: `linear-gradient(180deg, ${p.background.color}, ${p.background.color2})`, boxShadow: `inset 0 -10px 18px ${p.lights.find((l) => l.type === 'rim')?.color ?? '#000'}55` }} />
            <span>{p.label}</span>
          </button>))}</div>
        <b className="small dim">My environments</b>
        <CustomPresets type="environment3d" onApply={(c) => S.setScene((s) => { s.environment = c.environment; s.lights = c.lights; return s; }, 'Environment preset', { coalesce: false })} />
        <Btn className="sm" icon="save" onClick={() => savePreset('environment3d', { environment: env, lights })}>Save this lighting as a preset</Btn>
      </Section>
      <Section title="Lights" right={<select className="input" style={{ width: 'auto', minHeight: 32 }} value="" onChange={(e) => { if (e.target.value) { if (lights.length >= SCENE_LIMITS.lights) toast('Too many lights', `Up to ${SCENE_LIMITS.lights}.`, 'error'); else setOpen(S.addLight(e.target.value, { position: [2, 3, 2] })); } }} aria-label="Add light">
        <option value="">+ Add light</option>{LIGHT_TYPES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>}>
        <div className="list">{lights.map((l) => (
          <div key={l.id} className="card col" style={{ padding: 8 }}>
            <div className="row" onClick={() => setOpen(open === l.id ? null : l.id)} style={{ cursor: 'pointer' }}>
              <span className="swatch" style={{ background: l.color, opacity: l.enabled ? 1 : 0.3 }} />
              <span className="grow">{l.name}<span className="mute small"> · {LIGHT_TYPES.find((x) => x[0] === l.type)?.[1]}</span></span>
              <input type="checkbox" checked={l.enabled} onClick={(e) => e.stopPropagation()} onChange={(e) => setLight(l.id, (x) => { x.enabled = e.target.checked; }, 'Toggle light')} aria-label={`${l.name} on`} />
            </div>
            {open === l.id && <>
              <input className="input" value={l.name} onChange={(e) => setLight(l.id, (x) => { x.name = e.target.value; }, 'Rename light')} aria-label="Light name" />
              <ColorField label="Color" value={l.color} onChange={(v) => setLight(l.id, (x) => { x.color = v; })} />
              <Slider label="Intensity" value={l.intensity} max={l.type === 'spot' ? 120 : l.type === 'point' ? 30 : 8} step={0.05} onChange={(v) => setLight(l.id, (x) => { x.intensity = v; })} />
              {l.type !== 'ambient' && <Vec label="Position" v={l.position} min={-10} max={10} step={0.1} onChange={(v) => setLight(l.id, (x) => { x.position = v; })} />}
              {l.type === 'spot' && <Slider label="Cone angle" value={l.angle} min={2} max={89} step={1} onChange={(v) => setLight(l.id, (x) => { x.angle = v; })} />}
              {(l.type === 'spot' || l.type === 'point') && <Slider label="Reach" value={l.distance} max={40} step={0.5} onChange={(v) => setLight(l.id, (x) => { x.distance = v; })} />}
              {l.type !== 'ambient' && l.type !== 'rim' && <Check label="Casts shadows" value={l.castShadow} onChange={(v) => setLight(l.id, (x) => { x.castShadow = v; })} />}
              <div className="row">
                <Btn className="sm" icon="copy" onClick={() => S.setScene((s) => { s.lights.push({ ...clone(l), id: uid3('lt'), name: `${l.name} copy` }); return s; }, 'Duplicate light', { coalesce: false })}>Duplicate</Btn>
                <Btn className="sm danger" icon="trash" onClick={() => S.setScene((s) => { s.lights = s.lights.filter((x) => x.id !== l.id); s.timeline.tracks = s.timeline.tracks.filter((t) => t.target !== l.id); return s; }, 'Remove light', { coalesce: false })}>Remove</Btn>
              </div>
            </>}
          </div>))}</div>
      </Section>
      <Section title="Background & atmosphere">
        <Seg value={env.background.type} options={[['gradient', 'Gradient'], ['color', 'Color'], ['transparent', 'Transparent']]} onChange={(v) => setEnv((e) => { e.background.type = v; })} label="Background" />
        {env.background.type !== 'transparent' && <ColorField label="Top" value={env.background.color} onChange={(v) => setEnv((e) => { e.background.color = v; })} />}
        {env.background.type === 'gradient' && <ColorField label="Bottom" value={env.background.color2} onChange={(v) => setEnv((e) => { e.background.color2 = v; })} />}
        <label className="field">Atmosphere<select className="input" value={env.atmosphere} onChange={(e) => setEnv((x) => { x.atmosphere = e.target.value; })}>{ATMOSPHERES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        <Check label="Fog" value={env.fog.enabled} onChange={(v) => setEnv((e) => { e.fog.enabled = v; })} />
        {env.fog.enabled && <><ColorField label="Fog color" value={env.fog.color} onChange={(v) => setEnv((e) => { e.fog.color = v; })} /><Slider label="Fog density" value={env.fog.density} max={0.3} step={0.005} onChange={(v) => setEnv((e) => { e.fog.density = v; })} /></>}
        <Slider label="Bloom (glow)" value={env.bloom} max={3} step={0.05} onChange={(v) => setEnv((e) => { e.bloom = v; })} />
        <Slider label="Exposure" value={env.exposure} min={0.2} max={3} step={0.05} onChange={(v) => setEnv((e) => { e.exposure = v; })} />
        <Check label="Shadows" value={env.shadows} onChange={(v) => setEnv((e) => { e.shadows = v; })} />
      </Section>
      <Section title="Floor">
        <Check label="Show floor" value={env.floor.enabled} onChange={(v) => setEnv((e) => { e.floor.enabled = v; })} />
        {env.floor.enabled && <><ColorField label="Floor color" value={env.floor.color} onChange={(v) => setEnv((e) => { e.floor.color = v; })} />
          <Slider label="Reflection" value={env.floor.reflect} onChange={(v) => setEnv((e) => { e.floor.reflect = v; })} />
          <Check label="Grid" value={env.floor.grid} onChange={(v) => setEnv((e) => { e.floor.grid = v; })} /></>}
        <p className="mute small" style={{ margin: 0 }}>Mirror-like floor reflections render on High quality.</p>
      </Section>
    </>
  );
}

// ── Effects Lab ──────────────────────────────────────────────────────
export function EffectsLab() {
  const effects = useStudio((s) => s.doc.scene.effects);
  const objects = useStudio((s) => s.doc.scene.objects);
  const duration = useStudio((s) => s.doc.scene.timeline.duration);
  const selId = useStudio((s) => s.selectedEffect);
  const S = useStudio.getState();
  const f = effects.find((x) => x.id === selId);
  const groups = useMemo(() => { const g = {}; for (const [k, d] of Object.entries(EFFECT3D_DEFS)) (g[d.group] ??= []).push([k, d]); return g; }, []);
  const setFx = (fn, label = 'Effect') => S.setScene((s) => { const x = s.effects.find((e) => e.id === f.id); if (x) fn(x); return s; }, `${label}:${f.id}`);
  const add = (type, o) => { if (effects.length >= SCENE_LIMITS.effects) return toast('Too many effects', `Up to ${SCENE_LIMITS.effects}.`, 'error'); const id = S.addEffect(type, o); useStudio.setState({ selectedEffect: id }); };
  return (
    <>
      <Section title="Add an effect">
        {Object.entries(groups).map(([g, list]) => (
          <div key={g} className="col" style={{ gap: 4 }}><span className="small mute">{g}</span>
            <div className="row wrap">{list.map(([k, d]) => <Btn key={k} className="sm" onClick={() => add(k)} title={d.desc}><i className="swatch" style={{ width: 14, height: 14, borderRadius: 4, background: `linear-gradient(135deg, ${d.color}, ${d.color2})` }} />{d.label}</Btn>)}</div>
          </div>))}
        <b className="small dim">My effect presets</b>
        <CustomPresets type="effect3d" onApply={(c) => add(c.type, c)} />
      </Section>
      <Section title={`In this gift (${effects.length})`}>
        <div className="list">{effects.map((x) => (
          <div key={x.id} className={`item ${x.id === selId ? 'on' : ''}`} onClick={() => useStudio.setState({ selectedEffect: x.id })}>
            <span className="swatch" style={{ background: `linear-gradient(135deg, ${x.color}, ${x.color2})`, opacity: x.enabled ? 1 : 0.3 }} /><span className="nm">{x.name}</span>
            <div className="acts">
              <Btn className="ghost icon sm" icon={x.enabled ? 'eye' : 'eyeoff'} aria-label={x.enabled ? 'Turn off' : 'Turn on'} onClick={(e) => { e.stopPropagation(); S.setScene((s) => { const y = s.effects.find((q) => q.id === x.id); y.enabled = !y.enabled; return s; }, 'Toggle effect', { coalesce: false }); }} />
              <Btn className="ghost icon sm" icon="copy" aria-label="Duplicate effect" onClick={(e) => { e.stopPropagation(); add(x.type, { ...clone(x), id: undefined, name: `${x.name} copy`, seed: x.seed + 17 }); }} />
              <Btn className="ghost icon sm" icon="trash" aria-label="Remove effect" onClick={(e) => { e.stopPropagation(); S.setScene((s) => { s.effects = s.effects.filter((q) => q.id !== x.id); s.timeline.tracks = s.timeline.tracks.filter((t) => t.target !== x.id); return s; }, 'Remove effect', { coalesce: false }); }} />
            </div>
          </div>))}
          {!effects.length && <p className="mute small" style={{ margin: 0 }}>Effects from Simple animation presets play automatically and are not listed here.</p>}</div>
      </Section>
      {f && (
        <Section title={f.name} right={<Btn className="sm" icon="save" onClick={() => savePreset('effect3d', f)}>Save preset</Btn>}>
          <input className="input" value={f.name} onChange={(e) => setFx((x) => { x.name = e.target.value; }, 'Rename effect')} aria-label="Effect name" />
          <ColorField label="Color" value={f.color} onChange={(v) => setFx((x) => { x.color = v; })} />
          <ColorField label="Second color" value={f.color2} onChange={(v) => setFx((x) => { x.color2 = v; })} />
          <Slider label="Intensity" value={f.intensity} max={3} onChange={(v) => setFx((x) => { x.intensity = v; })} />
          <Slider label="Speed" value={f.speed} max={4} onChange={(v) => setFx((x) => { x.speed = v; })} />
          <Slider label="Size" value={f.size} min={0.1} max={6} onChange={(v) => setFx((x) => { x.size = v; })} />
          <Slider label="Amount" value={f.count} min={1} max={f.type.includes('Lightning') ? 8 : f.type === 'energyRings' ? 6 : 600} step={1} onChange={(v) => setFx((x) => { x.count = v; })} />
          <Vec label="Offset" v={f.offset} min={-3} max={3} onChange={(v) => setFx((x) => { x.offset = v; })} />
          <Slider label="Starts at (ms)" value={f.start} max={duration} step={50} onChange={(v) => setFx((x) => { x.start = v; })} />
          <Check label="Ends before the gift ends" value={f.end != null} onChange={(v) => setFx((x) => { x.end = v ? Math.min(duration, x.start + 1500) : null; })} />
          {f.end != null && <Slider label="Ends at (ms)" value={f.end} min={f.start} max={duration} step={50} onChange={(v) => setFx((x) => { x.end = v; })} />}
          {f.type === 'glowOutline' && <label className="field">Outline around
            <select className="input" value={f.target ?? ''} onChange={(e) => setFx((x) => { x.target = e.target.value || null; }, 'Effect target')}>
              <option value="">The whole gift</option>{objects.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
            </select></label>}
          <Btn className="sm" icon="refresh" onClick={() => setFx((x) => { x.seed = Math.floor(Math.random() * 1e6); }, 'Reseed')}>New random variation</Btn>
        </Section>
      )}
    </>
  );
}

// ── animation settings (right panel at the Animate step) ─────────────
export function AnimationSettings() {
  const tl = useStudio((s) => s.doc.scene.timeline);
  const S = useStudio.getState();
  const setTl = (fn, label = 'Timeline') => S.setScene((s) => { fn(s.timeline); return s; }, label);
  const has = (id) => tl.presets.find((p) => p.id === id);
  return (
    <>
      <Section title="Mode">
        <Seg value={tl.mode} options={[['simple', 'Simple'], ['advanced', 'Advanced']]} onChange={(v) => setTl((t) => { t.mode = v; }, 'Mode')} label="Animation mode" />
        <p className="mute small" style={{ margin: 0 }}>{tl.mode === 'simple' ? 'Pick ready-made motions. They combine and loop seamlessly.' : 'Keyframe any object, creature part, light, effect or the camera on the timeline below. Presets still play underneath.'}</p>
      </Section>
      <Section title="Motion presets">
        {Object.entries(ANIM3D_PRESETS).map(([id, p]) => {
          const on = has(id);
          return (
            <div key={id} className={`card col ${on ? '' : ''}`} style={{ padding: 8, borderColor: on ? 'rgba(46,230,255,.4)' : undefined }}>
              <label className="check" style={{ minHeight: 30 }}><input type="checkbox" checked={!!on} onChange={(e) => setTl((t) => { t.presets = e.target.checked ? [...t.presets, { id, speed: 1, intensity: 1, color: null }] : t.presets.filter((x) => x.id !== id); }, 'Preset')} /><b>{p.label}</b><span className="mute small">{p.desc}</span></label>
              {on && <>
                <Slider label="Speed" value={on.speed} min={0.1} max={4} onChange={(v) => setTl((t) => { t.presets.find((x) => x.id === id).speed = v; }, `Preset ${id}`)} />
                <Slider label="Strength" value={on.intensity} max={3} onChange={(v) => setTl((t) => { t.presets.find((x) => x.id === id).intensity = v; }, `Preset ${id}`)} />
                {p.color && <ColorField label="Color" value={on.color ?? '#2ee6ff'} onChange={(v) => setTl((t) => { t.presets.find((x) => x.id === id).color = v; }, `Preset ${id}`)} />}
              </>}
            </div>);
        })}
        <b className="small dim">My animation presets</b>
        <CustomPresets type="animation3d" onApply={(c) => setTl((t) => Object.assign(t, c), 'Animation preset')} />
        <Btn className="sm" icon="save" onClick={() => savePreset('animation3d', tl)}>Save these motions as a preset</Btn>
      </Section>
      <Section title="Playback">
        <Slider label="Length (s)" value={tl.duration / 1000} min={0.5} max={60} step={0.1} onChange={(v) => setTl((t) => { t.duration = Math.round(v * 1000); }, 'Duration')} />
        <label className="field">Frame rate<Seg value={tl.fps} options={[[24, '24'], [30, '30'], [60, '60']]} onChange={(v) => setTl((t) => { t.fps = v; }, 'Fps')} label="Frame rate" /></label>
        <Slider label="Speed" value={tl.speed} min={0.1} max={4} onChange={(v) => setTl((t) => { t.speed = v; }, 'Speed')} />
        <Check label="Loop" value={tl.loop} onChange={(v) => setTl((t) => { t.loop = v; }, 'Loop')} />
        <Slider label="Poster frame" value={tl.poster} onChange={(v) => setTl((t) => { t.poster = v; }, 'Poster')} />
      </Section>
    </>
  );
}

// ── gift information ─────────────────────────────────────────────────
export function GiftInfo() {
  const project = useStudio((s) => s.project);
  const canManage = useStudio((s) => s.permissions.includes('gifts.manage'));
  const g = project.gift;
  const [f, setF] = useState(() => ({ name: g?.name ?? project.name, description: g?.description ?? '', price: g?.price ?? 100, rarity: g?.rarity ?? 'common' }));
  const [split, setSplit] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { const h = setTimeout(() => api.get(`/testlab/breakdown?price=${f.price}`).then(setSplit).catch(() => setSplit(null)), 250); return () => clearTimeout(h); }, [f.price]);
  const save = async (publish = false) => {
    setBusy(true);
    try {
      const S = useStudio.getState();
      if (publish) {
        await S.save({ version: 'Before publishing' });
        const thumb = await S.makeThumbnail?.().catch(() => null);
        const r = await api.post(`/projects/${project.id}/publish`, { baseRevision: useStudio.getState().revision, gift: f, thumbnailAssetId: thumb ?? undefined });
        useStudio.setState({ project: { ...useStudio.getState().project, ...r.project } });
        toast('Published', `${f.name} is live in the catalog and the testing lab.`, 'ok');
      } else {
        const r = await api.patch(`/projects/${project.id}/gift`, f);
        useStudio.setState({ project: { ...useStudio.getState().project, ...r.project } });
        toast('Gift details saved', '', 'ok');
      }
    } catch (e) { toastError(e); } finally { setBusy(false); }
  };
  return (
    <>
      <Section title="Gift information">
        <label className="field">Name<input className="input" value={f.name} maxLength={60} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
        <label className="field">Description<textarea className="input" value={f.description} maxLength={400} onChange={(e) => setF({ ...f, description: e.target.value })} /></label>
        <label className="field">Price in Shadow Coins<input className="input" type="number" min={0} max={1000000} value={f.price} onChange={(e) => setF({ ...f, price: Math.max(0, Math.round(Number(e.target.value) || 0)) })} /></label>
        <label className="field">Rarity<select className="input" value={f.rarity} onChange={(e) => setF({ ...f, rarity: e.target.value })}>{RARITIES.map((r) => <option key={r} value={r}>{r}</option>)}</select></label>
        {split && <div className="card small"><div className="row"><span className="grow dim">Sender pays</span><Coin n={split.price} /></div><div className="row"><span className="grow dim">Creator earns ({split.creatorPercent}%)</span><Coin n={split.creator} /></div><div className="row"><span className="grow dim">Platform ({split.platformPercent}%)</span><Coin n={split.platform} /></div><p className="mute" style={{ margin: '6px 0 0' }}>Simulated Shadow Coins only — no real money, purchases or payouts.</p></div>}
        {!canManage && <p className="notice">Saving gift details and publishing needs the designer or admin role. Your design is still saved.</p>}
        <div className="row wrap">
          <Btn disabled={busy || !canManage} onClick={() => save(false)}>Save details</Btn>
          <Btn className="primary" icon="rocket" disabled={busy || !canManage} onClick={() => save(true)}>Publish to catalog</Btn>
        </div>
        {g && <p className="mute small" style={{ margin: 0 }}>Status: <b>{project.status}</b>{project.unpublishedChanges && project.status === 'published' ? ' · unpublished changes' : ''}</p>}
      </Section>
    </>
  );
}

// ── project files & versions ─────────────────────────────────────────
export function ProjectFiles() {
  const project = useStudio((s) => s.project);
  const doc = useStudio((s) => s.doc);
  const revision = useStudio((s) => s.revision);
  const [versions, setVersions] = useState(null);
  const load = () => api.get(`/projects/${project.id}/versions`).then((r) => setVersions(r.versions)).catch(toastError);
  useEffect(() => { load(); }, [project.id, revision]); // eslint-disable-line react-hooks/exhaustive-deps
  const S = useStudio.getState();
  const restore = async (v) => {
    if (!(await confirmAsk({ title: 'Restore this version?', text: `${v.label || v.kind} · ${new Date(v.createdAt).toLocaleString()}. The current design is kept in the history.`, confirm: 'Restore' }))) return;
    try { await S.save({ version: 'Before restoring a version' }); await api.post(`/projects/${project.id}/versions/${v.id}/restore`); await S.open(project.id); toast('Version restored', '', 'ok'); } catch (e) { toastError(e); }
  };
  const restoreTemplate = async () => {
    if (!(await confirmAsk({ title: 'Restore the original template?', text: 'Your current design is kept as a version you can restore.', confirm: 'Restore original' }))) return;
    try { await S.save(); await api.post(`/projects/${project.id}/restore-template`); await S.open(project.id); toast('Original template restored', '', 'ok'); } catch (e) { toastError(e); }
  };
  return (
    <>
      <Section title="Project">
        <div className="card small col" style={{ gap: 4 }}>
          <b>{project.name}</b>
          <span className="dim">Revision {revision} · {doc.scene.objects.length} objects · {doc.scene.effects.length} effects · {doc.scene.timeline.tracks.length} tracks</span>
          <span className="mute">Stored in this studio's own local database. No Shadow Nexus Social services.</span>
        </div>
        <div className="row wrap">
          <Btn className="sm" icon="save" onClick={async () => { const label = await promptAsk({ title: 'Save a named version', value: '' }); if (label) S.save({ version: label }).then(load).catch(toastError); }}>Save version</Btn>
          <a className="btn sm" href={`/api/projects/${project.id}/package`} onClick={(e) => { e.preventDefault(); downloadPackage(project); }}><Icon name="download" />Project file</a>
          {doc.meta.templateSku && <Btn className="sm" icon="history" onClick={restoreTemplate}>Restore original</Btn>}
        </div>
      </Section>
      <Section title="History">
        {!versions && <div className="loader" />}
        <div className="list">{versions?.map((v) => (
          <div key={v.id} className="item" onClick={() => restore(v)} title="Restore">
            <Icon name={v.kind === 'publish' ? 'rocket' : v.kind === 'auto' ? 'refresh' : 'history'} />
            <div className="nm"><div>{v.label || ({ auto: 'Autosave', manual: 'Saved version', created: 'Created', restore: 'Restored' }[v.kind] ?? v.kind)}</div><div className="sub">rev {v.revision} · {timeAgo(v.createdAt)} · {Math.round(v.bytes / 1024)} KB</div></div>
          </div>))}</div>
      </Section>
    </>
  );
}
export async function downloadPackage(project) {
  try {
    const { auth } = await import('@classic/js/api.js');
    const r = await fetch(`/api/projects/${project.id}/package`, { headers: { Authorization: `Bearer ${auth.token}` } });
    if (!r.ok) throw new Error('Could not build the project file.');
    const b = await r.blob();
    const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `${project.name.replace(/[^\w -]+/g, '').trim() || 'gift'}.snxproj`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  } catch (e) { toastError(e); }
}
