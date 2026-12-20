// Import: images (PNG, JPG, WebP, GIF) and 3D models (GLB, GLTF). Several files at once, clear errors,
// originals always preserved (every edit is saved as a new asset linked to its source).
// Image tools: crop, resize, rotate, flip, background removal. Several images can be combined into
// one layered artwork (opened in the 2D artwork editor) and shown as a holographic image in 3D.
import { useEffect, useRef, useState } from 'react';
import { useStudio, api } from '../store.js';
import { inspectModelFile } from '../engine/loaders.js';
import { normalizeDoc, defaultLayer } from '@shared/project-schema.js';
import { Btn, Icon, Slider, Check, Section, Dialog, toast, toastError } from './common.jsx';

const IMG = /^image\/(png|jpeg|webp|gif)$/;
const MODEL = /\.(glb|gltf)$/i;
const MAX_IMG = 25 * 1024 * 1024, MAX_MODEL = 40 * 1024 * 1024;

export function useAssets(media) {
  const [list, setList] = useState(null);
  const load = () => api.get(`/assets?media=${media}`).then((r) => setList(r.assets)).catch((e) => { setList([]); toastError(e); });
  useEffect(() => { load(); }, [media]); // eslint-disable-line react-hooks/exhaustive-deps
  return [list, load];
}

/** Validate, inspect and upload files. Returns { assets, errors }. */
export async function uploadFiles(files, { onProgress } = {}) {
  const ok = [], errors = [];
  for (const f of files) {
    const isModel = MODEL.test(f.name);
    if (!isModel && !IMG.test(f.type)) { errors.push({ name: f.name, message: 'Unsupported file. Use PNG, JPG, WebP or GIF images, or GLB / GLTF 3D models.' }); continue; }
    if (f.size > (isModel ? MAX_MODEL : MAX_IMG)) { errors.push({ name: f.name, message: `Too large (${(f.size / 1048576).toFixed(1)} MB). The limit is ${(isModel ? MAX_MODEL : MAX_IMG) / 1048576} MB.` }); continue; }
    if (isModel) {
      try { const info = await inspectModelFile(f); if (!info.meshes) { errors.push({ name: f.name, message: 'This model has no visible meshes.' }); continue; } f.info = info; }
      catch (e) { errors.push({ name: f.name, message: e.message }); continue; }
    }
    ok.push(f);
  }
  const assets = [];
  for (let i = 0; i < ok.length; i += 6) {
    const fd = new FormData();
    for (const f of ok.slice(i, i + 6)) fd.append('files', f, f.name);
    try { const r = await api.post('/assets', fd); assets.push(...r.assets); errors.push(...(r.errors ?? [])); }
    catch (e) { errors.push(...(e.details?.errors ?? [{ name: ok.slice(i, i + 6).map((f) => f.name).join(', '), message: e.message }])); }
    onProgress?.(Math.min(1, (i + 6) / ok.length));
  }
  return { assets, errors, infos: Object.fromEntries(ok.filter((f) => f.info).map((f) => [f.name, f.info])) };
}

export function DropZone({ onFiles, label = 'Drop images or 3D models here, or tap to choose', accept = 'image/png,image/jpeg,image/webp,image/gif,.glb,.gltf' }) {
  const inp = useRef();
  const [over, setOver] = useState(false);
  return (
    <div className={`drop ${over ? 'over' : ''}`} role="button" tabIndex={0} onClick={() => inp.current.click()} onKeyDown={(e) => e.key === 'Enter' && inp.current.click()}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); onFiles([...e.dataTransfer.files]); }}>
      <Icon name="upload" size={22} /><div>{label}</div><div className="small mute">PNG · JPG · WebP · GIF · GLB · GLTF — several at once</div>
      <input ref={inp} type="file" multiple accept={accept} hidden onChange={(e) => { onFiles([...e.target.files]); e.target.value = ''; }} />
    </div>
  );
}

export function AssetsPanel() {
  const [images, loadImages] = useAssets('image');
  const [models, loadModels] = useAssets('model');
  const [busy, setBusy] = useState(null);
  const [errors, setErrors] = useState([]);
  const [picked, setPicked] = useState([]);
  const [editing, setEditing] = useState(null);
  const S = useStudio.getState();
  const onFiles = async (files) => {
    if (!files.length) return;
    setBusy(0); setErrors([]);
    const r = await uploadFiles(files, { onProgress: setBusy });
    setBusy(null); setErrors(r.errors);
    if (r.assets.length) toast(`Imported ${r.assets.length} file${r.assets.length > 1 ? 's' : ''}`, r.errors.length ? `${r.errors.length} could not be imported.` : '', r.errors.length ? '' : 'ok');
    loadImages(); loadModels();
    // a single model goes straight into the scene
    const ms = r.assets.filter((a) => a.mime.startsWith('model/'));
    if (ms.length === 1 && files.length === 1) useModel(ms[0]);
  };
  const useImage = (a) => {
    const ratio = a.width && a.height ? a.width / a.height : 1;
    S.addObject('image', { name: a.name.replace(/\.[a-z0-9]+$/i, '').slice(0, 50) || 'Image hologram', position: [0, 0.25, 0], image: { assetId: a.id, width: ratio >= 1 ? 1.6 : 1.6 * ratio, height: ratio >= 1 ? 1.6 / ratio : 1.6 } });
    toast('Added as a holographic image', 'Adjust size and depth slices in Properties.', 'ok');
  };
  const useModel = (a) => {
    S.addObject('model', { name: a.name.replace(/\.(glb|gltf)$/i, '').slice(0, 50) || 'Model', position: [0, 0.19, 0], model: { assetId: a.id } });
    toast('3D model added', 'Choose a material mode in the Material Lab. “Original” keeps the model’s own textures.', 'ok');
  };
  const combine = async () => {
    const chosen = images.filter((a) => picked.includes(a.id));
    if (!chosen.length) return;
    try {
      const W = 1024, layers = chosen.map((a, i) => {
        const k = Math.min(1, 820 / Math.max(a.width || 512, a.height || 512));
        const w = Math.round((a.width || 512) * k), h = Math.round((a.height || 512) * k);
        return defaultLayer('image', { name: a.name.slice(0, 50), assetId: a.id, originalAssetId: a.id, x: W / 2 + (i - (chosen.length - 1) / 2) * 60, y: W / 2 + (i - (chosen.length - 1) / 2) * 40, width: w, height: h });
      });
      const doc = normalizeDoc({ width: W, height: W, background: { type: 'transparent' }, layers, meta: { source: 'artwork' } });
      const r = await api.post('/projects', { name: `Artwork: ${chosen.map((a) => a.name.replace(/\.[a-z0-9]+$/i, '')).join(' + ')}`.slice(0, 80), doc, gift: { name: 'Combined artwork', price: 0, rarity: 'common' } });
      S.addObject('image', { name: 'Combined artwork', position: [0, 0.25, 0], image: { projectId: r.project.id, width: 1.8, height: 1.8 } });
      setPicked([]);
      toast('Images combined', 'Arrange, crop and layer them in the 2D artwork editor; the hologram updates when you come back.', 'ok');
    } catch (e) { toastError(e); }
  };
  return (
    <>
      <DropZone onFiles={onFiles} />
      {busy != null && <div className="col"><span className="small dim">Importing…</span><div className="progress"><i style={{ width: `${Math.max(5, busy * 100)}%` }} /></div></div>}
      {errors.length > 0 && <div className="notice red col" style={{ gap: 4 }}>{errors.map((e, i) => <div key={i}><b>{e.name}</b>: {e.message}</div>)}</div>}
      <Section title={`3D models (${models?.length ?? '…'})`}>
        {!models && <div className="loader" />}
        <div className="list">{models?.map((a) => (
          <div key={a.id} className="item"><Icon name="box" /><div className="nm"><div>{a.name}</div><div className="sub">{a.ext.toUpperCase()} · {(a.bytes / 1048576).toFixed(1)} MB</div></div><Btn className="sm" onClick={() => useModel(a)}>Use in scene</Btn></div>))}
          {models?.length === 0 && <p className="mute small" style={{ margin: 0 }}>No models yet. GLB files keep everything in one file; GLTF must have its textures embedded.</p>}</div>
      </Section>
      <Section title={`Images (${images?.length ?? '…'})`} right={picked.length > 0 && <Btn className="sm green" icon="merge" onClick={combine}>Combine {picked.length}</Btn>}>
        {!images && <div className="loader" />}
        <div className="thumbs">{images?.map((a) => (
          <div key={a.id} className={`thumb ${picked.includes(a.id) ? 'on' : ''}`} style={{ backgroundImage: `url(${a.previewUrl ?? a.url})` }} onClick={() => setPicked((p) => (p.includes(a.id) ? p.filter((x) => x !== a.id) : [...p, a.id]))} role="checkbox" aria-checked={picked.includes(a.id)} aria-label={a.name}>
            {a.sourceId && <span className="kind">edited</span>}
            <span className="lbl">{a.name}</span>
          </div>))}</div>
        {images?.length === 0 && <p className="mute small" style={{ margin: 0 }}>No images yet.</p>}
        {picked.length === 1 && (() => { const a = images.find((x) => x.id === picked[0]); return a && <div className="row wrap">
          <Btn className="sm primary" icon="sparkle" onClick={() => useImage(a)}>Holographic image</Btn>
          <Btn className="sm" icon="wand" onClick={() => setEditing(a)}>Crop · resize · background</Btn>
        </div>; })()}
        {picked.length > 1 && <p className="mute small" style={{ margin: 0 }}>Combine puts the selected images into one layered artwork.</p>}
      </Section>
      {editing && <ImageTools asset={editing} onClose={() => setEditing(null)} onSaved={(a) => { setEditing(null); loadImages(); setPicked([a.id]); }} />}
    </>
  );
}

// ── image tools ──────────────────────────────────────────────────────
function loadImg(url) { return new Promise((res, rej) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => res(i); i.onerror = () => rej(new Error('Could not open the image.')); i.src = url; }); }
/** Remove a flat background: flood fill from the borders, matching the corner color within a tolerance, with soft edges. */
export function removeBackground(ctx, w, h, tolerance = 0.12, feather = 0.06) {
  const img = ctx.getImageData(0, 0, w, h), d = img.data;
  const corners = [[0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1]].map(([x, y]) => { const i = (y * w + x) * 4; return [d[i], d[i + 1], d[i + 2]]; });
  const ref = corners.reduce((a, c) => [a[0] + c[0] / 4, a[1] + c[1] / 4, a[2] + c[2] / 4], [0, 0, 0]);
  const dist = (i) => Math.hypot(d[i] - ref[0], d[i + 1] - ref[1], d[i + 2] - ref[2]) / 441.7;
  const seen = new Uint8Array(w * h), stack = [];
  for (let x = 0; x < w; x++) stack.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) stack.push(y * w, y * w + w - 1);
  while (stack.length) {
    const p = stack.pop();
    if (seen[p]) continue;
    const i = p * 4, dd = dist(i);
    if (dd > tolerance + feather) continue;
    seen[p] = 1;
    d[i + 3] = dd <= tolerance ? 0 : Math.round(d[i + 3] * ((dd - tolerance) / feather));
    const x = p % w, y = (p / w) | 0;
    if (x > 0) stack.push(p - 1); if (x < w - 1) stack.push(p + 1); if (y > 0) stack.push(p - w); if (y < h - 1) stack.push(p + w);
  }
  ctx.putImageData(img, 0, 0);
}
function ImageTools({ asset, onClose, onSaved }) {
  const [img, setImg] = useState(null);
  const [err, setErr] = useState(null);
  const [o, setO] = useState({ rot: 0, flipX: false, flipY: false, cropL: 0, cropT: 0, cropR: 0, cropB: 0, maxSize: 2048, bg: false, tol: 0.12 });
  const [busy, setBusy] = useState(false);
  const canvas = useRef();
  useEffect(() => { loadImg(asset.url).then(setImg).catch((e) => setErr(e.message)); }, [asset.url]);
  const render = (target, maxPreview) => {
    const W = img.naturalWidth, H = img.naturalHeight;
    const cx = Math.round(W * o.cropL), cy = Math.round(H * o.cropT), cw = Math.max(1, Math.round(W * (1 - o.cropL - o.cropR))), ch = Math.max(1, Math.round(H * (1 - o.cropT - o.cropB)));
    const rotated = o.rot % 180 !== 0;
    let ow = rotated ? ch : cw, oh = rotated ? cw : ch;
    const k = Math.min(1, (maxPreview ?? o.maxSize) / Math.max(ow, oh));
    ow = Math.max(1, Math.round(ow * k)); oh = Math.max(1, Math.round(oh * k));
    target.width = ow; target.height = oh;
    const g = target.getContext('2d', { willReadFrequently: true });
    g.clearRect(0, 0, ow, oh);
    g.save(); g.translate(ow / 2, oh / 2); g.rotate((o.rot * Math.PI) / 180); g.scale(o.flipX ? -1 : 1, o.flipY ? -1 : 1);
    const dw = (rotated ? oh : ow), dh = (rotated ? ow : oh);
    g.drawImage(img, cx, cy, cw, ch, -dw / 2, -dh / 2, dw, dh);
    g.restore();
    if (o.bg) removeBackground(g, ow, oh, o.tol);
    return { w: ow, h: oh };
  };
  useEffect(() => { if (img && canvas.current) render(canvas.current, 520); }, [img, o]); // eslint-disable-line react-hooks/exhaustive-deps
  const save = async () => {
    setBusy(true);
    try {
      const c = document.createElement('canvas');
      const { w, h } = render(c);
      const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
      const fd = new FormData();
      fd.append('files', blob, `${asset.name.replace(/\.[a-z0-9]+$/i, '')} (edited).png`);
      fd.append('sourceId', asset.id); fd.append('width', w); fd.append('height', h);
      const r = await api.post('/assets', fd);
      toast('Saved as a new image', 'The original is unchanged.', 'ok');
      onSaved(r.assets[0]);
    } catch (e) { toastError(e); } finally { setBusy(false); }
  };
  const S = (k) => (v) => setO({ ...o, [k]: v });
  return (
    <Dialog title={`Edit image — ${asset.name}`} wide onClose={onClose} foot={<><Btn onClick={onClose}>Cancel</Btn><Btn className="primary" disabled={!img || busy} onClick={save}>Save as new image</Btn></>}>
      {err && <p className="notice red">{err}</p>}
      <div className="row" style={{ alignItems: 'flex-start', flexWrap: 'wrap', gap: 16 }}>
        <div style={{ flex: '1 1 320px', display: 'grid', placeItems: 'center', minHeight: 300, borderRadius: 12, background: 'repeating-conic-gradient(#1a2230 0 25%, #121924 0 50%) 0 0 / 20px 20px' }}>
          {img ? <canvas ref={canvas} style={{ maxWidth: '100%', maxHeight: 420 }} /> : <div className="loader" />}
        </div>
        <div className="col" style={{ flex: '1 1 260px' }}>
          <div className="row wrap">
            <Btn className="sm" icon="rotate" onClick={() => setO({ ...o, rot: (o.rot + 90) % 360 })}>Rotate 90°</Btn>
            <Btn className={`sm ${o.flipX ? 'on' : ''}`} icon="flip" onClick={() => S('flipX')(!o.flipX)}>Flip</Btn>
            <Btn className={`sm ${o.flipY ? 'on' : ''}`} onClick={() => S('flipY')(!o.flipY)}>Flip vertical</Btn>
          </div>
          <b className="small dim">Crop</b>
          <Slider label="Left" value={o.cropL} max={0.45} onChange={S('cropL')} />
          <Slider label="Right" value={o.cropR} max={0.45} onChange={S('cropR')} />
          <Slider label="Top" value={o.cropT} max={0.45} onChange={S('cropT')} />
          <Slider label="Bottom" value={o.cropB} max={0.45} onChange={S('cropB')} />
          <b className="small dim">Size</b>
          <Slider label="Longest side" value={o.maxSize} min={64} max={4096} step={64} onChange={S('maxSize')} />
          <b className="small dim">Background</b>
          <Check label="Remove a plain background" value={o.bg} onChange={S('bg')} />
          {o.bg && <Slider label="Tolerance" value={o.tol} min={0.02} max={0.5} onChange={S('tol')} />}
          <p className="mute small" style={{ margin: 0 }}>For detailed work (layers, masks, brushes), use the 2D artwork editor.</p>
        </div>
      </div>
    </Dialog>
  );
}
