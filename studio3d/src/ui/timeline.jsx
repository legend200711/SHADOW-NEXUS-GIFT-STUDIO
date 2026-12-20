// Timeline: scrubbing, playback, and (Advanced mode) keyframe tracks for objects, creature parts,
// lights, effects and the camera. Keys can be dragged, retimed, given an easing or deleted.
import { useMemo, useRef, useState } from 'react';
import { useStudio, useFrameValue } from '../store.js';
import { OBJECT_PROPS, PART_PROPS, LIGHT_PROPS, EFFECT_PROPS, CAMERA_PROPS, ANIM3D_PRESETS, CREATURES } from '@shared/hologram-presets.js';
import { EASES, uid3 } from '@shared/scene-schema.js';
import { Btn, Icon, toast } from './common.jsx';

const fmtT = (ms) => `${(ms / 1000).toFixed(2)}s`;

/** Which properties a target can animate. */
export function propsFor(scene, target) {
  const [id, part] = target.split(':');
  if (id === 'camera') return CAMERA_PROPS;
  if (part) return PART_PROPS;
  if (id.startsWith('lt_')) return LIGHT_PROPS;
  if (id.startsWith('fx_')) return EFFECT_PROPS;
  return OBJECT_PROPS;
}
export function targetLabel(scene, target) {
  const [id, part] = target.split(':');
  if (id === 'camera') return 'Camera';
  const o = scene.objects.find((x) => x.id === id) ?? scene.lights.find((x) => x.id === id) ?? scene.effects.find((x) => x.id === id);
  return `${o?.name ?? id}${part ? ` › ${part}` : ''}`;
}
/** The current (evaluated) value of a property, used as the value of a new key. */
function currentValue(scene, ev, target, prop) {
  const [id, part] = target.split(':');
  if (id === 'camera') return ev?.camera[prop] ?? (prop === 'fov' ? scene.camera.fov : 0);
  const o = ev?.objects.get(id);
  if (o) {
    if (part) return o.parts[part]?.['xyz'.indexOf(prop.split('.')[1])] ?? 0;
    const src = scene.objects.find((x) => x.id === id);
    const [a, b] = prop.split('.');
    if (a === 'position' || a === 'rotation') return o[a]['xyz'.indexOf(b)];
    if (a === 'scale') return o.scale[0];
    if (a === 'opacity') return o.opacity;
    if (prop === 'material.color') return o.color ?? src.material.color;
    if (prop === 'material.glow') return o.glow;
    return o[b] ?? src.material[b];
  }
  const l = ev?.lights.get(id);
  if (l) { const [a, b] = prop.split('.'); return a === 'position' ? l.position['xyz'.indexOf(b)] : l[a]; }
  const f = scene.effects.find((x) => x.id === id);
  return f?.[prop] ?? 0;
}

export function Timeline() {
  const scene = useStudio((s) => s.doc.scene);
  const selection = useStudio((s) => s.selection);
  const part = useStudio((s) => s.selectedPart);
  const playing = useStudio((s) => s.playing);
  const [selKey, setSelKey] = useState(null); // { track, t }
  const [zoom, setZoom] = useState(1);
  const S = useStudio.getState();
  const tl = scene.timeline;
  const D = tl.duration;
  const t = useFrameValue((F) => Math.round(F.t), 30);
  const lanes = useRef();
  const pxPerMs = (w) => w / D;
  const timeAt = (clientX) => { const r = lanes.current.getBoundingClientRect(); return Math.max(0, Math.min(D, ((clientX - r.left + lanes.current.scrollLeft * 0) / r.width) * D)); };
  const snap = (ms) => Math.round(ms / (1000 / tl.fps)) * (1000 / tl.fps);

  const groups = useMemo(() => {
    const m = new Map();
    for (const tr of tl.tracks) { if (!m.has(tr.target)) m.set(tr.target, []); m.get(tr.target).push(tr); }
    return [...m.entries()];
  }, [tl.tracks]);

  const curTarget = selection ? (part ? `${selection}:${part}` : selection) : null;
  const [addProp, setAddProp] = useState('');
  const [addTarget, setAddTarget] = useState('');
  const target = addTarget || curTarget || 'camera';
  const props = propsFor(scene, target);

  const addKey = (tg, prop) => {
    const ev = useStudio.getState().frame.current.ev;
    const v = currentValue(scene, ev, tg, prop);
    const at = Math.round(snap(useStudio.getState().frame.current.t));
    S.setScene((s) => {
      let tr = s.timeline.tracks.find((x) => x.target === tg && x.prop === prop);
      if (!tr) { tr = { id: uid3('tr'), target: tg, prop, keys: [] }; s.timeline.tracks.push(tr); }
      tr.keys = tr.keys.filter((k) => Math.abs(k.t - at) > 1);
      tr.keys.push({ t: at, v: typeof v === 'number' ? +v.toFixed(3) : v, ease: 'easeInOut' });
      if (s.timeline.mode === 'simple') s.timeline.mode = 'advanced';
      return s;
    }, 'Add key', { coalesce: false });
    toast('Keyframe added', `${targetLabel(scene, tg)} · ${props[prop]?.label ?? prop} at ${fmtT(at)}. Change the value in the box below the timeline.`);
  };
  const setKey = (trackId, oldT, patch, label = 'Edit key') => S.setScene((s) => {
    const tr = s.timeline.tracks.find((x) => x.id === trackId); if (!tr) return s;
    const k = tr.keys.find((x) => x.t === oldT); if (!k) return s;
    Object.assign(k, patch); return s;
  }, `${label}:${trackId}:${oldT}`);
  const delKey = (trackId, at) => { S.setScene((s) => { const tr = s.timeline.tracks.find((x) => x.id === trackId); if (tr) tr.keys = tr.keys.filter((k) => k.t !== at); s.timeline.tracks = s.timeline.tracks.filter((x) => x.keys.length); return s; }, 'Delete key', { coalesce: false }); setSelKey(null); };
  const delTrack = (trackId) => S.setScene((s) => { s.timeline.tracks = s.timeline.tracks.filter((x) => x.id !== trackId); return s; }, 'Delete track', { coalesce: false });

  // drag keys / scrub
  const drag = useRef(null);
  const onLaneDown = (e) => {
    if (e.target.dataset.key) {
      const [trackId, kt] = [e.target.dataset.track, Number(e.target.dataset.key)];
      setSelKey({ track: trackId, t: kt });
      drag.current = { kind: 'key', trackId, t: kt, x: e.clientX, moved: false };
    } else { drag.current = { kind: 'scrub' }; S.setPlaying(false); S.seek(snap(timeAt(e.clientX))); }
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onLaneMove = (e) => {
    const d = drag.current; if (!d) return;
    if (d.kind === 'scrub') { S.seek(snap(timeAt(e.clientX))); return; }
    if (Math.abs(e.clientX - d.x) < 4 && !d.moved) return;
    d.moved = true;
    const nt = Math.round(snap(timeAt(e.clientX)));
    const tr = useStudio.getState().doc.scene.timeline.tracks.find((x) => x.id === d.trackId);
    if (nt === d.t || !tr || tr.keys.some((k) => k.t === nt)) return;
    setKey(d.trackId, d.t, { t: nt }, 'Move key');
    d.t = nt; setSelKey({ track: d.trackId, t: nt }); S.seek(nt);
  };
  const onLaneUp = () => { drag.current = null; };

  const ticks = useMemo(() => { const step = D <= 3000 ? 250 : D <= 8000 ? 500 : D <= 20000 ? 1000 : 5000; return Array.from({ length: Math.floor(D / step) + 1 }, (_, i) => i * step); }, [D]);
  const selTrack = selKey && tl.tracks.find((x) => x.id === selKey.track);
  const selK = selTrack?.keys.find((k) => k.t === selKey.t);
  const selProp = selTrack && propsFor(scene, selTrack.target)[selTrack.prop];
  const pct = (ms) => `${(ms / D) * 100}%`;
  const presetRows = tl.presets.map((p) => ({ id: p.id, label: ANIM3D_PRESETS[p.id]?.label ?? p.id }));
  const fxRows = scene.effects.map((f) => ({ id: f.id, label: f.name, start: f.start, end: f.end ?? D, on: f.enabled }));
  void pxPerMs;
  return (
    <div className="tl">
      <div className="tl-head">
        <Btn className="icon sm" icon="prev" aria-label="Go to start" onClick={() => S.seek(0)} />
        <Btn className="icon sm primary" icon={playing ? 'pause' : 'play'} aria-label={playing ? 'Pause' : 'Play'} onClick={() => S.setPlaying(!playing)} />
        <Btn className="icon sm" icon="next" aria-label="Go to end" onClick={() => S.seek(D)} />
        <span className="tl-time">{fmtT(t)} / {fmtT(D)}</span>
        <span className="grow" />
        <select className="input" style={{ width: 'auto', minHeight: 34 }} value={addTarget} onChange={(e) => { setAddTarget(e.target.value); setAddProp(''); }} aria-label="Animate">
          <option value="">{curTarget ? `Selected: ${targetLabel(scene, curTarget)}` : 'Camera'}</option>
          <option value="camera">Camera</option>
          {scene.objects.map((o) => <optgroup key={o.id} label={o.name}><option value={o.id}>{o.name}</option>{o.type === 'creature' && CREATURES[o.creature.kind].parts.map((p) => <option key={p} value={`${o.id}:${p}`}>{o.name} › {p}</option>)}</optgroup>)}
          <optgroup label="Lights">{scene.lights.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</optgroup>
          {scene.effects.length > 0 && <optgroup label="Effects">{scene.effects.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</optgroup>}
        </select>
        <select className="input" style={{ width: 'auto', minHeight: 34 }} value={addProp} onChange={(e) => setAddProp(e.target.value)} aria-label="Property">
          <option value="">Property…</option>{Object.entries(props).map(([k, p]) => <option key={k} value={k}>{p.label}</option>)}
        </select>
        <Btn className="sm green" icon="key" disabled={!addProp} onClick={() => addKey(target, addProp)}>Add key at playhead</Btn>
        <Btn className="icon sm ghost" aria-label="Zoom out" onClick={() => setZoom(Math.max(1, zoom / 1.5))}>−</Btn>
        <Btn className="icon sm ghost" aria-label="Zoom in" onClick={() => setZoom(Math.min(8, zoom * 1.5))}>+</Btn>
      </div>
      {selK && (
        <div className="tl-head" style={{ background: 'rgba(46,230,255,.04)' }}>
          <Icon name="key" /><b className="small">{targetLabel(scene, selTrack.target)} · {selProp?.label ?? selTrack.prop}</b>
          <label className="row small dim">Time (ms)<input className="input" style={{ width: 90, minHeight: 32 }} type="number" min={0} max={D} step={10} value={selK.t} onChange={(e) => { const nt = Math.max(0, Math.min(D, Math.round(Number(e.target.value)))); if (!selTrack.keys.some((k) => k.t === nt)) { setKey(selTrack.id, selK.t, { t: nt }, 'Retime'); setSelKey({ track: selTrack.id, t: nt }); } }} /></label>
          <label className="row small dim">Value{selProp?.type === 'color'
            ? <input type="color" value={String(selK.v).slice(0, 7)} onChange={(e) => setKey(selTrack.id, selK.t, { v: e.target.value })} />
            : <input className="input" style={{ width: 90, minHeight: 32 }} type="number" step={selProp?.step ?? 0.05} value={selK.v} onChange={(e) => setKey(selTrack.id, selK.t, { v: Number(e.target.value) })} />}</label>
          <label className="row small dim">Easing<select className="input" style={{ width: 'auto', minHeight: 32 }} value={selK.ease} onChange={(e) => setKey(selTrack.id, selK.t, { ease: e.target.value }, 'Ease')}>{EASES.map((x) => <option key={x} value={x}>{x}</option>)}</select></label>
          <Btn className="sm" onClick={() => S.seek(selK.t)}>Go to key</Btn>
          <Btn className="sm danger" icon="trash" onClick={() => delKey(selTrack.id, selK.t)}>Delete key</Btn>
        </div>
      )}
      <div className="tl-body">
        <div className="tl-names">
          <div className="tl-head-spacer" />
          {presetRows.length > 0 && <div className="tl-row grp">Motion presets</div>}
          {presetRows.map((p) => <div key={p.id} className="tl-row">{p.label}</div>)}
          {fxRows.length > 0 && <div className="tl-row grp">Effects</div>}
          {fxRows.map((f) => <div key={f.id} className="tl-row">{f.label}</div>)}
          {groups.map(([tg, trs]) => [
            <div key={tg} className={`tl-row grp ${tg === curTarget ? 'on' : ''}`}>{targetLabel(scene, tg)}</div>,
            ...trs.map((tr) => <div key={tr.id} className="tl-row"><span className="grow">{propsFor(scene, tg)[tr.prop]?.label ?? tr.prop}</span><Btn className="ghost icon sm" icon="x" aria-label="Delete track" onClick={() => delTrack(tr.id)} /></div>),
          ])}
          {!groups.length && <div className="tl-row mute">{tl.mode === 'advanced' ? 'Pick what to animate above, then add keys.' : 'Simple mode: motions come from presets.'}</div>}
        </div>
        <div style={{ overflowX: 'auto' }}>
          <div ref={lanes} className="tl-lanes" style={{ width: `${zoom * 100}%` }} onPointerDown={onLaneDown} onPointerMove={onLaneMove} onPointerUp={onLaneUp} onPointerCancel={onLaneUp}>
            <div className="tl-ruler">{ticks.map((x) => <span key={x} style={{ left: pct(x) }}>{(x / 1000).toFixed(x % 1000 ? 1 : 0)}s</span>)}{ticks.map((x) => <i key={`i${x}`} style={{ left: pct(x) }} />)}</div>
            {presetRows.length > 0 && <div className="tl-lane" />}
            {presetRows.map((p) => <div key={p.id} className="tl-lane"><div className="tl-bar" style={{ left: 0, right: 0 }} /></div>)}
            {fxRows.length > 0 && <div className="tl-lane" />}
            {fxRows.map((f) => <div key={f.id} className="tl-lane"><div className="tl-bar" style={{ left: pct(f.start), width: pct(Math.max(0, f.end - f.start)), opacity: f.on ? 1 : 0.35, background: 'rgba(46,230,255,.15)', borderColor: 'rgba(46,230,255,.4)' }} /></div>)}
            {groups.map(([tg, trs]) => [
              <div key={tg} className="tl-lane" style={{ background: 'rgba(255,255,255,.015)' }} />,
              ...trs.map((tr) => <div key={tr.id} className="tl-lane">{tr.keys.map((k) => <i key={k.t} role="button" aria-label={`Key at ${fmtT(k.t)}`} data-track={tr.id} data-key={k.t} className={`tl-key ${selKey?.track === tr.id && selKey.t === k.t ? 'on' : ''}`} style={{ left: pct(k.t) }} />)}</div>),
            ])}
            <div className="tl-head-line" style={{ left: pct(t) }} />
          </div>
        </div>
      </div>
    </div>
  );
}
