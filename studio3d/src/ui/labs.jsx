// Preview Lab (test a gift like a recipient sees it, measure performance, simulate gifting between the
// two demo accounts) and Export Center (PNG, GIF, WebP, MP4, GLB/GLTF, project file, profiles).
import { useEffect, useMemo, useRef, useState } from 'react';
import { useStudio, api, useFrameValue } from '../store.js';
import { Viewport } from './Viewport.jsx';
import { ENVIRONMENT_PRESETS } from '@shared/hologram-presets.js';
import { environmentFromPreset, lightsFromPreset } from '@shared/scene-schema.js';
import { exportFrames, exportGLTF, download, safeName, canEncodeMP4 } from '../engine/exporters.js';
import { downloadPackage } from './panels.jsx';
import { idempotencyKey } from '@classic/js/api.js';
import { Btn, Icon, Slider, Check, Seg, Section, toast, toastError, Coin, fmt, timeAgo } from './common.jsx';

// ── Preview Lab ──────────────────────────────────────────────────────
export function PreviewLab() {
  const doc = useStudio((s) => s.doc);
  const project = useStudio((s) => s.project);
  const playing = useStudio((s) => s.playing);
  const caps = useStudio((s) => s.caps);
  const S = useStudio.getState();
  const [env, setEnv] = useState('');
  const [bg, setBg] = useState('');
  const [phone, setPhone] = useState(false);
  const [full, setFull] = useState(false);
  const [orbit, setOrbit] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [delivery, setDelivery] = useState(null);
  const [bench, setBench] = useState(null);
  const override = useMemo(() => {
    if (!env && !bg) return null;
    const s = JSON.parse(JSON.stringify(doc.scene));
    if (env) { s.environment = environmentFromPreset(env); s.lights = lightsFromPreset(env); }
    if (bg === 'transparent') s.environment.background.type = 'transparent';
    if (bg === 'black') s.environment.background = { type: 'color', color: '#000000', color2: '#000000' };
    if (bg === 'chat') s.environment.background = { type: 'gradient', color: '#14202f', color2: '#0a0f17' };
    return s;
  }, [doc.scene, env, bg]);
  useEffect(() => { S.frame.current.speed = speed; }, [speed]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { S.frame.current.speed = 1; S.frame.current.delivery = null; }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /** Entrance → the gift's own animation (loops) → exit, as a recipient would see it arrive. */
  const simulate = (loops = 1) => {
    const F = S.frame.current, D = doc.scene.timeline.duration;
    const total = 700 + D * loops + 700;
    F.t = 0; S.setPlaying(true);
    const start = performance.now();
    setDelivery('entrance');
    const tick = () => {
      const e = performance.now() - start;
      if (e < 700) F.delivery = { phase: 'entrance', k: easeOut(e / 700) };
      else if (e < total - 700) { F.delivery = { phase: 'play', k: 1 }; setDelivery((d) => (d === 'play' ? d : 'play')); }
      else if (e < total) { F.delivery = { phase: 'exit', k: 1 - easeIn((e - (total - 700)) / 700) }; setDelivery((d) => (d === 'exit' ? d : 'exit')); }
      else { F.delivery = null; setDelivery(null); return; }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };
  const runBench = async () => {
    setBench({ running: true });
    const F = S.frame.current, samples = [];
    S.setPlaying(true);
    const t0 = performance.now();
    let last = t0;
    await new Promise((res) => { const f = (now) => { samples.push(now - last); last = now; if (now - t0 < 5000) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
    const ms = samples.slice(5).sort((a, b) => a - b);
    const avg = ms.reduce((a, b) => a + b, 0) / ms.length;
    const p95 = ms[Math.floor(ms.length * 0.95)];
    setBench({ fps: Math.round(1000 / avg), low: Math.round(1000 / p95), frameMs: avg.toFixed(1), calls: F.stats.calls, tris: F.stats.triangles, verdict: avg < 20 ? 'Smooth' : avg < 34 ? 'Playable — consider Balanced quality on older tablets' : 'Heavy — reduce effects or particle amounts, or use Battery saver quality' });
  };
  const vp = <Viewport mode="preview" tools={!phone} autoRotate={orbit} sceneOverride={override} transparent={bg === 'transparent'} />;
  return (
    <div className="preview">
      <div className={`stage ${full ? 'fullscreen' : ''}`} style={bg === 'transparent' ? { background: 'repeating-conic-gradient(#1a2230 0 25%, #121924 0 50%) 0 0 / 24px 24px' } : undefined}>
        {phone ? (
          <div className="phone">
            <div style={{ position: 'absolute', inset: 0 }}>{vp}</div>
            <div className="chat">
              <div className="bubble"><b>Nexus Sender</b><br />sent you <b>{project.gift?.name ?? project.name}</b> ✦</div>
              {delivery && <div className="bubble" style={{ alignSelf: 'center', background: 'rgba(46,230,255,.15)' }}>{delivery === 'entrance' ? 'Gift arriving…' : delivery === 'exit' ? 'Added to your inventory' : 'Opening gift'}</div>}
            </div>
          </div>
        ) : <div style={{ position: 'absolute', inset: 0 }}>{vp}</div>}
        {full && <Btn className="icon" icon="x" aria-label="Exit fullscreen" style={{ position: 'absolute', top: 12, right: 12, zIndex: 5 }} onClick={() => setFull(false)} />}
      </div>
      <aside className="side right" style={{ width: 'auto', position: 'relative' }}>
        <div className="body">
          <Section title="Playback">
            <div className="row wrap">
              <Btn className="primary" icon={playing ? 'pause' : 'play'} onClick={() => S.setPlaying(!playing)}>{playing ? 'Pause' : 'Play'}</Btn>
              <Btn icon="prev" onClick={() => S.seek(0)}>Restart</Btn>
              <Btn icon="fullscreen" onClick={() => setFull(true)}>Fullscreen</Btn>
            </div>
            <Scrub />
            <Slider label="Speed" value={speed} min={0.1} max={3} step={0.05} onChange={setSpeed} />
            <Check label="Orbit the camera" value={orbit} onChange={setOrbit} />
          </Section>
          <Section title="Arrival">
            <div className="row wrap">
              <Btn icon="gift" onClick={() => simulate(1)} disabled={!!delivery}>Entrance & exit</Btn>
              <Btn className={phone ? 'on' : ''} icon="phone" onClick={() => setPhone(!phone)}>Phone recipient view</Btn>
            </div>
          </Section>
          <Section title="Try other surroundings (preview only)">
            <select className="input" value={env} onChange={(e) => setEnv(e.target.value)} aria-label="Lighting">
              <option value="">The gift's own lighting</option>{Object.entries(ENVIRONMENT_PRESETS).map(([k, p]) => <option key={k} value={k}>{p.label}</option>)}
            </select>
            <Seg value={bg} options={[['', 'Own'], ['chat', 'Chat'], ['black', 'Black'], ['transparent', 'Transparent']]} onChange={setBg} label="Background" />
          </Section>
          <Section title="Performance">
            <div className="small dim">GPU: {String(caps.renderer ?? 'unknown').slice(0, 60)} · WebGL {caps.webgl2 ? '2' : '1'} · max texture {caps.maxTexture} · tier {caps.tier}</div>
            <Btn icon="chart" onClick={runBench} disabled={bench?.running}>{bench?.running ? 'Measuring for 5 s…' : 'Measure performance'}</Btn>
            {bench?.fps && <div className="card small col" style={{ gap: 2 }}><b>{bench.fps} fps average · {bench.low} fps low</b><span className="dim">{bench.frameMs} ms per frame · {bench.calls} draw calls · {fmt(bench.tris)} triangles</span><span>{bench.verdict}</span></div>}
          </Section>
          <GiftingSim simulate={simulate} setPhone={setPhone} />
        </div>
      </aside>
    </div>
  );
}
const easeOut = (x) => 1 - (1 - x) ** 3, easeIn = (x) => x ** 3;
function Scrub() {
  const D = useStudio((s) => s.doc.scene.timeline.duration);
  const t = useFrameValue((F) => Math.round(F.t), 20);
  return <Slider label="Time (ms)" value={t} max={D} step={10} onChange={(v) => { useStudio.getState().setPlaying(false); useStudio.getState().seek(v); }} />;
}

/** Simulated gifting between the two demo accounts (testing lab API, 90/10 split, simulated Shadow Coins). */
function GiftingSim({ simulate, setPhone }) {
  const project = useStudio((s) => s.project);
  const canLab = useStudio((s) => s.permissions.includes('lab.access'));
  const [st, setSt] = useState(null);
  const [busy, setBusy] = useState(false);
  const [last, setLast] = useState(null);
  const [err, setErr] = useState(null);
  useEffect(() => { if (canLab) api.get('/testlab/state').then(setSt).catch((e) => setErr(e.message)); }, [canLab]);
  if (!canLab) return <Section title="Simulated gifting"><p className="mute small" style={{ margin: 0 }}>Needs the testing-lab permission (designer or admin).</p></Section>;
  const send = async () => {
    if (!project.gift) return;
    setBusy(true); setErr(null);
    try {
      await useStudio.getState().save().catch(() => {});
      const r = await api.post('/testlab/send', { giftId: project.gift.id, from: 'sender', docSource: 'draft', idempotencyKey: idempotencyKey(), message: 'Testing a 3D hologram gift' });
      setSt(r.state); setLast(r);
      setPhone(true); simulate(1);
      toast('Gift delivered (simulation)', `${r.breakdown.creator} to the creator · ${r.breakdown.platform} to the platform`, 'ok');
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  const reset = async () => { try { setSt(await api.post('/testlab/reset')); setLast(null); } catch (e) { toastError(e); } };
  const acct = (a, label) => a && <div className="card small col" style={{ gap: 2, flex: 1, minWidth: 130 }}><b>{a.user.displayName}</b><span className="dim">{label}</span><Coin n={a.wallet.balance} /><span className="mute">{a.notifications.filter((n) => !n.read).length} new notifications</span></div>;
  return (
    <Section title="Simulated gifting (demo accounts)">
      <p className="mute small" style={{ margin: 0 }}>Two test accounts send this gift with simulated Shadow Coins: the creator earns {st?.creatorPercent ?? 90}%, the platform keeps {st?.platformPercent ?? 10}%. No real money.</p>
      {st && <div className="row" style={{ alignItems: 'stretch' }}>{acct(st.sender, 'Sender')}{acct(st.creator, 'Creator')}</div>}
      <div className="row wrap">
        <Btn className="primary" icon="send" disabled={busy || !project.gift || project.gift.status === 'archived'} onClick={send}>Send to the creator · <Coin n={project.gift?.price ?? 0} /></Btn>
        <Btn icon="refresh" onClick={reset}>Reset balances</Btn>
      </div>
      {err && <p className="notice red">{err}</p>}
      {last && <div className="card small col" style={{ gap: 2 }}><b>Transaction {last.transaction.id.slice(0, 12)}…</b><span>Paid <Coin n={last.breakdown.price} /> · creator <Coin n={last.breakdown.creator} /> · platform <Coin n={last.breakdown.platform} /></span></div>}
      {st?.transactions?.length > 0 && <div className="list">{st.transactions.slice(0, 5).map((t) => <div key={t.id} className="item"><Icon name="gift" /><div className="nm"><div>{t.gift?.name ?? 'Gift'}</div><div className="sub">{timeAgo(t.createdAt)} · earned {t.earned}</div></div><Coin n={t.pricePaid} /></div>)}</div>}
    </Section>
  );
}

// ── Export Center ────────────────────────────────────────────────────
const BUILTIN_PROFILES = [
  { id: 'chat', name: 'Chat gift (animated WebP 512)', format: 'webp', width: 512, transparent: true, fps: 24, quality: 0.8 },
  { id: 'catalog', name: 'Catalog thumbnail (PNG 512)', format: 'png', width: 512, transparent: false },
  { id: 'social', name: 'Social video (MP4 1080)', format: 'mp4', width: 1080, transparent: false, fps: 30, quality: 0.8 },
  { id: 'sticker', name: 'Sticker (GIF 320)', format: 'gif', width: 320, transparent: true, fps: 15, colors: 128 },
  { id: 'model', name: '3D model (GLB)', format: 'glb' },
];
const PROFILES_KEY = 'snx3d:export-profiles';
const FORMATS = [['png', 'PNG'], ['gif', 'GIF'], ['webp', 'WebP'], ['mp4', 'MP4'], ['glb', 'GLB'], ['gltf', 'GLTF'], ['project', 'Project file']];

export function ExportCenter() {
  const doc = useStudio((s) => s.doc);
  const project = useStudio((s) => s.project);
  const tl = doc.scene.timeline;
  const [o, setO] = useState({ format: 'webp', width: 512, transparent: doc.scene.environment.background.type === 'transparent', fps: tl.fps, duration: tl.duration, quality: 0.85, colors: 256, time: Math.round(tl.duration * tl.poster) });
  const [custom, setCustom] = useState(() => { try { return JSON.parse(localStorage.getItem(PROFILES_KEY)) ?? []; } catch { return []; } });
  const [job, setJob] = useState(null);
  const [result, setResult] = useState(null);
  const abort = useRef(null);
  const set = (k) => (v) => setO({ ...o, [k]: v });
  const anim = ['gif', 'webp', 'mp4'].includes(o.format);
  const frames = Math.round((o.duration / 1000) * o.fps);
  const estimate = o.format === 'png' ? o.width * o.width * 1.2 : o.format === 'gif' ? frames * o.width * o.width * 0.35 : o.format === 'webp' ? frames * o.width * o.width * 0.12 * o.quality : o.format === 'mp4' ? (o.width * o.width * o.fps * (0.08 + o.quality * 0.17) * o.duration) / 8000 : 0;
  useEffect(() => () => { if (result?.url) URL.revokeObjectURL(result.url); }, [result]);
  const applyProfile = (p) => setO({ ...o, ...p, duration: p.duration ?? tl.duration, fps: p.fps ?? tl.fps });
  const saveProfile = () => {
    const name = prompt('Profile name', `${o.format.toUpperCase()} ${o.width}`);
    if (!name) return;
    const next = [...custom, { id: `p${Date.now()}`, name: name.slice(0, 60), ...o }];
    setCustom(next); localStorage.setItem(PROFILES_KEY, JSON.stringify(next));
  };
  const run = async () => {
    const S = useStudio.getState();
    const st = S.three;
    if (o.format === 'project') { await S.save().catch(() => {}); return downloadPackage(project); }
    if (!st) return toast('The 3D view is still starting', 'Try again in a moment.', 'error');
    const ac = new AbortController(); abort.current = ac;
    setJob({ progress: 0, label: 'Rendering…' }); setResult(null);
    const t0 = performance.now();
    try {
      let blob;
      if (o.format === 'glb' || o.format === 'gltf') blob = await exportGLTF(st, S.frame, doc.scene, { binary: o.format === 'glb', fps: Math.min(30, o.fps), onProgress: (p) => setJob({ progress: p, label: 'Baking animation…' }) });
      else blob = await exportFrames(st, S.frame, doc.scene, o.format, { ...o, width: o.width - (o.format === 'mp4' ? o.width % 2 : 0), height: o.width, signal: ac.signal, onProgress: (p) => setJob({ progress: p, label: 'Encoding…' }) });
      if (!blob) throw new Error('This browser could not encode that format.');
      const ext = { png: 'png', gif: 'gif', webp: 'webp', mp4: blob.type.includes('webm') ? 'webm' : 'mp4', glb: 'glb', gltf: 'gltf' }[o.format];
      setResult({ url: URL.createObjectURL(blob), blob, ext, ms: Math.round(performance.now() - t0), name: `${safeName(project.gift?.name ?? project.name)}.${ext}` });
    } catch (e) { if (e.name !== 'AbortError') toastError(e); } finally { setJob(null); abort.current = null; }
  };
  const manifest = () => {
    const g = project.gift;
    const m = { format: 'shadow-nexus-gift-studio/gift-manifest', version: 1, exportedAt: new Date().toISOString(), note: 'For future integration. The studio itself never connects to Shadow Nexus Social services.',
      gift: { sku: g?.sku ?? null, name: g?.name ?? project.name, description: g?.description ?? '', price: g?.price ?? 0, currency: 'Shadow Coins (simulated)', rarity: g?.rarity ?? 'common', revenueShare: { creator: 0.9, platform: 0.1 } },
      animation: { durationMs: tl.duration, fps: tl.fps, loop: tl.loop, posterAt: tl.poster }, scene: { kind: '3d', objects: doc.scene.objects.length, effects: doc.scene.effects.length, environment: doc.scene.environment.preset },
      profiles: [...BUILTIN_PROFILES, ...custom].map(({ id, name, format, width, fps, transparent }) => ({ id, name, format, width, fps, transparent })) };
    download(new Blob([JSON.stringify(m, null, 2)], { type: 'application/json' }), `${safeName(m.gift.name)}.manifest.json`);
  };
  return (
    <div className="page" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(280px, 400px)', gap: 18, alignContent: 'start' }}>
      <div className="col" style={{ gap: 14, minWidth: 0 }}>
        <h1>Export Center</h1>
        <p className="dim" style={{ margin: 0 }}>Every format is rendered from the real 3D scene, frame by frame, exactly as it plays.</p>
        <div className="viewport card" style={{ padding: 0, height: 360, flex: 'none' }}>
          <div style={{ position: 'absolute', inset: 0 }}><Viewport mode="preview" tools={false} /></div>
          {result && ['png', 'gif', 'webp'].includes(result.ext) && <img src={result.url} alt="Export preview" style={{ position: 'absolute', inset: 0, zIndex: 2, width: '100%', height: '100%', objectFit: 'contain', background: 'repeating-conic-gradient(#1a2230 0 25%, #121924 0 50%) 0 0 / 20px 20px' }} />}
          {result && (result.ext === 'mp4' || result.ext === 'webm') && <video src={result.url} autoPlay loop muted playsInline controls style={{ position: 'absolute', inset: 0, zIndex: 2, width: '100%', height: '100%', objectFit: 'contain', background: '#000' }} />}
        </div>
        {job && <div className="col"><span className="small dim">{job.label} {Math.round(job.progress * 100)}%</span><div className="progress"><i style={{ width: `${job.progress * 100}%` }} /></div><Btn className="sm" onClick={() => abort.current?.abort()}>Cancel</Btn></div>}
        {result && <div className="card row wrap"><Icon name="check" /><span className="grow"><b>{result.name}</b> · {(result.blob.size / 1024).toFixed(0)} KB · {(result.ms / 1000).toFixed(1)} s</span><Btn className="primary" icon="download" onClick={() => download(result.blob, result.name)}>Download</Btn><Btn className="ghost" onClick={() => setResult(null)}>Back to live view</Btn></div>}
        {(result?.ext === 'glb' || result?.ext === 'gltf') && <p className="notice blue">The 3D file contains the geometry, PBR versions of the hologram materials and the baked animation. Screen effects (particles, lightning, bloom) are rendered effects and are not part of glTF.</p>}
      </div>
      <div className="col" style={{ gap: 14 }}>
        <Section title="Profiles">
          <div className="list">{[...BUILTIN_PROFILES, ...custom].map((p) => <div key={p.id} className="item" onClick={() => applyProfile(p)}><Icon name={p.format === 'glb' ? 'box' : p.format === 'mp4' ? 'film' : 'image'} /><span className="nm">{p.name}</span></div>)}</div>
          <div className="row wrap"><Btn className="sm" icon="save" onClick={saveProfile}>Save current as profile</Btn><Btn className="sm" icon="log" onClick={manifest}>Integration manifest</Btn></div>
        </Section>
        <Section title="Format">
          <div className="row wrap">{FORMATS.map(([k, l]) => <Btn key={k} className={`sm ${o.format === k ? 'on' : ''}`} onClick={() => set('format')(k)} disabled={k === 'mp4' && !canEncodeMP4()}>{l}</Btn>)}</div>
          {o.format === 'mp4' && !canEncodeMP4() && <p className="notice">This browser cannot encode video.</p>}
        </Section>
        {!['glb', 'gltf', 'project'].includes(o.format) && <Section title="Options">
          <label className="field">Resolution<Seg value={o.width} options={[[256, '256'], [512, '512'], [720, '720'], [1080, '1080'], [2048, '2K']]} onChange={set('width')} label="Resolution" /></label>
          {o.format !== 'mp4' && <Check label="Transparent background" value={o.transparent} onChange={set('transparent')} />}
          {anim && <><Slider label="Duration (ms)" value={o.duration} min={500} max={tl.duration * 3} step={100} onChange={set('duration')} />
            <label className="field">Frame rate<Seg value={o.fps} options={[[12, '12'], [15, '15'], [24, '24'], [30, '30'], [60, '60']]} onChange={set('fps')} label="Frame rate" /></label></>}
          {(o.format === 'webp' || o.format === 'mp4') && <Slider label="Quality" value={o.quality} min={0.3} max={1} onChange={set('quality')} />}
          {o.format === 'gif' && <Slider label="Colors (size)" value={o.colors} min={16} max={256} step={16} onChange={set('colors')} />}
          {o.format === 'png' && <Slider label="Frame (ms)" value={o.time} max={tl.duration} step={10} onChange={set('time')} />}
          <p className="mute small" style={{ margin: 0 }}>{anim ? `${frames} frames · ` : ''}about {estimate > 1048576 ? `${(estimate / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(estimate / 1024))} KB`}. Lower the resolution, frame rate or colors to make files smaller.</p>
        </Section>}
        {o.format === 'project' && <p className="notice blue">The project file (.snxproj) holds the full editable scene and every original asset. Import it on another studio to continue editing.</p>}
        <Btn className="primary" icon="download" disabled={!!job} onClick={run}>{o.format === 'project' ? 'Download project file' : 'Export'}</Btn>
      </div>
    </div>
  );
}
