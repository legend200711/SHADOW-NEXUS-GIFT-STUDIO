// Gift Library: every project (drafts, completed, archived), the preloaded collections, imported
// artwork and models, and saved presets. Search, filter, sort, duplicate, rename, archive, delete drafts.
import { useEffect, useMemo, useState } from 'react';
import { useStudio, api } from '../store.js';
import { newScene, normalizeScene, defaultObject, defaultEffect, defaultMaterial } from '@shared/scene-schema.js';
import { normalizeDoc } from '@shared/project-schema.js';
import { ENVIRONMENT_PRESETS, CREATURES } from '@shared/hologram-presets.js';
import { useAssets, uploadFiles, DropZone } from './assets.jsx';
import { usePresets } from './panels.jsx';
import { Catalog, CollectionsManager } from './Catalog.jsx';
import { Btn, Icon, Dialog, Coin, toast, toastError, confirmAsk, promptAsk, timeAgo, ModelButtons } from './common.jsx';

const VIEWS = [['catalog', 'Gift catalog'], ['all', 'My projects'], ['drafts', 'Drafts'], ['completed', 'Completed'], ['archived', 'Archived'], ['collections', 'Collections'], ['artwork', 'Imported artwork'], ['models', '3D models'], ['presets', 'Presets']];

export function newDoc3d(scene, meta = {}) {
  return normalizeDoc({ kind: '3d', scene: normalizeScene(scene), width: 1024, height: 1024, background: { type: 'transparent' }, layers: [], meta: { source: 'blank', ...meta } });
}

export function Library({ view: initial = 'catalog', sub = '' }) {
  const [view, setView] = useState(initial);
  const [q, setQ] = useState('');
  const [sort, setSort] = useState('updated');
  const [kind, setKind] = useState('');
  const [projects, setProjects] = useState(null);
  const [creating, setCreating] = useState(false);
  const canManage = useStudio((s) => s.permissions.includes('gifts.manage'));
  const status = { drafts: 'draft', completed: 'published', archived: 'archived' }[view] ?? '';
  const load = () => api.get(`/projects?q=${encodeURIComponent(q)}&sort=${sort}${status ? `&status=${status}` : ''}`).then((r) => setProjects(r.projects)).catch((e) => { setProjects([]); toastError(e); });
  useEffect(() => { setView(initial); }, [initial]);
  useEffect(() => { if (['all', 'drafts', 'completed', 'archived', 'artwork'].includes(view)) { const h = setTimeout(load, 200); return () => clearTimeout(h); } }, [view, q, sort]); // eslint-disable-line react-hooks/exhaustive-deps
  const shown = useMemo(() => (projects ?? []).filter((p) => (view === 'artwork' ? p.kind !== '3d' : !kind || p.kind === kind) && (view !== 'all' || p.status !== 'archived')), [projects, kind, view]);

  const act = {
    open: (p) => { if (p.kind === '3d') location.hash = `#/project/${p.id}`; else location.href = `/classic.html#/editor/${p.id}`; },
    preview: (p) => { location.hash = `#/project/${p.id}/preview`; },
    async duplicate(p) { try { const r = await api.post(`/projects/${p.id}/duplicate`); toast('Duplicated', r.project.name, 'ok'); load(); } catch (e) { toastError(e); } },
    async rename(p) { const name = await promptAsk({ title: 'Rename project', value: p.name }); if (!name) return; try { await api.patch(`/projects/${p.id}`, { name }); load(); } catch (e) { toastError(e); } },
    async archive(p, on) { try { await api.patch(`/projects/${p.id}/gift`, { status: on ? 'archived' : 'draft' }); toast(on ? 'Archived' : 'Restored to drafts', p.name, 'ok'); load(); } catch (e) { toastError(e); } },
    async remove(p) {
      if (!(await confirmAsk({ title: 'Delete this draft?', text: `${p.name} and its version history will be deleted. Drafts with test-lab history are archived instead.`, confirm: 'Delete', danger: true }))) return;
      try { const r = await api.del(`/projects/${p.id}`); toast(r.deleted ? 'Deleted' : 'Archived', r.message ?? p.name, 'ok'); load(); } catch (e) { toastError(e); }
    },
  };
  return (
    <div className="page">
      <div className="row wrap">
        <div className="grow"><h1>Gift Library</h1><p className="dim" style={{ margin: 0 }}>The gift catalog, your 3D hologram projects, collections, imported artwork and models.</p></div>
        <Btn className="primary" icon="plus" onClick={() => setCreating(true)}>New gift</Btn>
      </div>
      <div className="filters">
        <div className="seg" role="tablist">{VIEWS.map(([k, l]) => <button key={k} role="tab" aria-selected={view === k} className={view === k ? 'on' : ''} onClick={() => { setView(k); location.hash = `#/library/${k}`; }}>{l}</button>)}</div>
      </div>
      {['all', 'drafts', 'completed', 'archived', 'artwork'].includes(view) && <>
        <div className="filters">
          <input className="input" style={{ maxWidth: 280 }} placeholder="Search gifts" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search" />
          {view !== 'artwork' && <select className="input" style={{ width: 'auto' }} value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Type"><option value="">3D and 2D</option><option value="3d">3D gifts</option><option value="2d">2D artwork</option></select>}
          <select className="input" style={{ width: 'auto' }} value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort"><option value="updated">Recently edited</option><option value="created">Newest</option><option value="name">Name</option><option value="price">Price</option></select>
        </div>
        {!projects && <div className="loader" />}
        {projects && !shown.length && <p className="dim">Nothing here yet.</p>}
        <div className="gifts">{shown.map((p) => <ProjectCard key={p.id} p={p} act={act} canManage={canManage} />)}</div>
        {view === 'artwork' && <ArtworkAssets />}
      </>}
      {view === 'catalog' && <Catalog initialCollection={sub} />}
      {view === 'collections' && <><CollectionsManager /><Collections reload={load} /></>}
      {view === 'models' && <ModelAssets />}
      {view === 'presets' && <PresetList />}
      {creating && <NewGift onClose={() => setCreating(false)} />}
    </div>
  );
}

function ProjectCard({ p, act, canManage }) {
  const g = p.gift;
  const img = p.thumbnailUrl ?? g?.thumbnailUrl ?? null;
  return (
    <div className="gcard">
      <div className="img" style={{ backgroundImage: img ? `url(${img})` : undefined }} onClick={() => act.open(p)} role="button" aria-label={`Open ${p.name}`}>
        {!img && <div className="vp-msg"><Icon name={p.kind === '3d' ? 'sparkle' : 'image'} size={36} /></div>}
        <span className="tag badge">{p.kind === '3d' ? '3D' : '2D'}</span>
        <span className={`tag2 badge ${p.status === 'published' ? '' : ''}`} style={{ color: p.status === 'published' ? 'var(--green)' : p.status === 'archived' ? 'var(--mute)' : 'var(--gold)' }}>{p.status === 'published' ? 'completed' : p.status}</span>
      </div>
      <div className="meta" onClick={() => act.open(p)}>
        <b>{p.name}</b>
        <div className="row small">{g && <Coin n={g.price} />}{g && <span className={`badge r-${g.rarity}`}>{g.rarity}</span>}<span className="grow" /><span className="mute">{timeAgo(p.updatedAt)}</span></div>
        <span className="small mute">{p.kind === '3d' ? `${p.stats.objects} objects · ${p.stats.effects} effects · ${(p.stats.duration / 1000).toFixed(1)}s` : `${p.stats.layers} layers`}</span>
      </div>
      <div className="acts">
        <Btn className="sm" icon="edit" onClick={() => act.open(p)}>Edit</Btn>
        {p.kind === '3d' && <Btn className="sm icon" icon="play" aria-label="Preview" onClick={() => act.preview(p)} />}
        <Btn className="sm icon" icon="copy" aria-label="Duplicate" onClick={() => act.duplicate(p)} />
        <Btn className="sm icon" icon="tag" aria-label="Rename" onClick={() => act.rename(p)} />
        {canManage && g && !g.protected && (p.status === 'archived' ? <Btn className="sm icon" icon="refresh" aria-label="Unarchive" onClick={() => act.archive(p, false)} /> : <Btn className="sm icon" icon="box" aria-label="Archive" onClick={() => act.archive(p, true)} />)}
        {p.status === 'draft' && !g?.protected && <Btn className="sm icon danger" icon="trash" aria-label="Delete draft" onClick={() => act.remove(p)} />}
      </div>
    </div>
  );
}

// ── collections: Founder's Hologram Series (3D) + the original Founders concepts ─────
const FOUNDER_3D = {
  'black-cat': { template: 'holo-black-cat' }, wolf: { template: 'holo-wolf' }, 'grim-reaper': { template: 'holo-reaper' },
  'shadow-lightning': { env: 'electricStorm', mat: 'electricBlue', fx: [['blueLightning', { count: 5 }], ['energyRings', {}]], presets: [{ id: 'energyPulse' }] },
  'blue-flame': { env: 'darkLaboratory', mat: 'frozenCrystal', fx: [['blueFlames', { size: 1.2 }], ['sparks', { color: '#9ff3ff', color2: '#2ee6ff' }]], presets: [{ id: 'glowing' }] },
  'stay-legendary': { env: 'legendaryArena', mat: 'legendaryGold', fx: [['lightRays', {}], ['sparks', {}], ['energyRings', { color: '#ffcf5a' }]], presets: [{ id: 'legendaryEntrance', color: '#ffcf8a' }, { id: 'rotating', speed: 1 }] },
};
function Collections({ reload }) {
  const [tpl, setTpl] = useState(null);
  const [founders, setFounders] = useState(null);
  useEffect(() => {
    api.get('/templates').then((r) => setTpl(r.templates)).catch(toastError);
    api.get('/gifts?category=founders').then((r) => setFounders(r.gifts)).catch(() => setFounders([]));
  }, []);
  const openGift = async (g) => {
    try { const r = await api.post(`/gifts/${g.id}/project`, {}); if (r.project.doc.kind === '3d') location.hash = `#/project/${r.project.id}`; else location.href = `/classic.html#/editor/${r.project.id}`; } catch (e) { toastError(e); }
  };
  const fromTemplate = async (sku, legacy2d = false) => {
    try { const r = await api.post(`/templates/${sku}/new`, { legacy2d }); toast('New draft created', r.project.name, 'ok'); if (legacy2d) location.href = `/classic.html#/editor/${r.project.id}`; else location.hash = `#/project/${r.project.id}`; } catch (e) { toastError(e); }
  };
  const founder3d = async (g) => {
    const m = FOUNDER_3D[g.sku];
    try {
      let doc;
      if (m?.template) doc = (tpl.find((t) => t.sku === m.template))?.template;
      else {
        const s = newScene({ environment: m?.env ?? 'darkLaboratory' });
        s.objects.push(defaultObject('primitive', { name: g.name, primitive: { kind: 'crystal' }, position: [0, 0.35, 0], scale: [0.9, 0.9, 0.9], material: defaultMaterial(m?.mat ?? 'electricBlue') }));
        s.effects = (m?.fx ?? []).map(([t, o]) => defaultEffect(t, o));
        s.timeline.presets = (m?.presets ?? []).map((p) => ({ speed: 1, intensity: 1, color: null, ...p }));
        doc = newDoc3d(s);
      }
      doc = { ...doc, meta: { ...doc.meta, source: 'founders', founderSku: g.sku, templateSku: m?.template ?? null } };
      const r = await api.post('/projects', { name: `${g.name} (3D)`, doc, gift: { name: `${g.name} 3D`.slice(0, 60), description: g.description, price: g.price, rarity: g.rarity } });
      toast('3D version created', 'The original Founders gift is unchanged.', 'ok');
      location.hash = `#/project/${r.project.id}`;
    } catch (e) { toastError(e); }
  };
  return (
    <>
      <h2><Icon name="sparkle" />Founder's Hologram Series <span className="mute small">six preloaded 3D gifts</span></h2>
      {!tpl && <div className="loader" />}
      <div className="gifts">{tpl?.map((t) => (
        <div key={t.sku} className="gcard">
          <div className="img" style={{ backgroundImage: `url(${t.gift?.thumbnailUrl ?? `/img/holograms3d/${t.sku}.webp`})` }} onClick={() => t.gift && openGift(t.gift)} role="button" aria-label={`Open ${t.name}`}><span className="tag badge">3D</span><span className={`tag2 badge r-${t.gift?.rarity ?? t.rarity}`}>{t.gift?.rarity ?? t.rarity}</span></div>
          <div className="meta"><b>{t.gift?.name ?? t.name}</b><div className="row small"><Coin n={t.gift?.price ?? t.price} /><span className="mute">{CREATURES[t.creature]?.label}</span></div><span className="small dim">{t.identity}</span></div>
          <div className="acts">
            <Btn className="sm" icon="edit" disabled={!t.gift} onClick={() => openGift(t.gift)}>Edit gift</Btn>
            <Btn className="sm" icon="plus" onClick={() => fromTemplate(t.sku)}>New from template</Btn>
            {t.legacy2d && <Btn className="sm ghost" onClick={() => fromTemplate(t.sku, true)}>2D version</Btn>}
          </div>
        </div>))}</div>
      <h2><Icon name="star" />Founders Collection <span className="mute small">the original concepts and prices, preserved</span></h2>
      {!founders && <div className="loader" />}
      <div className="gifts">{founders?.map((g) => (
        <div key={g.id} className="gcard">
          <div className="img" style={{ backgroundImage: g.thumbnailUrl || g.artworkUrl ? `url(${g.thumbnailUrl ?? g.artworkUrl})` : undefined }} onClick={() => openGift(g)} role="button" aria-label={`Open ${g.name}`}>{!g.thumbnailUrl && !g.artworkUrl && <div className="vp-msg"><Icon name="gift" size={36} /></div>}<span className="tag badge">Original · 2D</span></div>
          <div className="meta"><b>{g.name}</b><div className="row small"><Coin n={g.price} /><span className={`badge r-${g.rarity}`}>{g.rarity}</span></div></div>
          <div className="acts"><Btn className="sm" icon="edit" onClick={() => openGift(g)}>Open original</Btn><Btn className="sm green" icon="sparkle" onClick={() => founder3d(g)}>Make a 3D version</Btn></div>
        </div>))}</div>
      {founders && !founders.length && <p className="dim">The Founders Collection is not installed on this studio.</p>}
      <span hidden>{String(!!reload)}</span>
    </>
  );
}

function ArtworkAssets() {
  const [images, load] = useAssets('image');
  return (
    <>
      <h2><Icon name="image" />Uploaded images <span className="mute small">originals are always kept; edits are saved as new images</span></h2>
      <DropZone onFiles={async (f) => { const r = await uploadFiles(f); if (r.errors.length) toast('Some files were not imported', r.errors.map((e) => `${e.name}: ${e.message}`).join(' · '), 'error'); load(); }} label="Drop images here or tap to choose" accept="image/png,image/jpeg,image/webp,image/gif" />
      <div className="thumbs" style={{ marginTop: 12, gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))' }}>{images?.map((a) => <a key={a.id} className="thumb" href={a.url} target="_blank" rel="noreferrer" style={{ backgroundImage: `url(${a.previewUrl ?? a.url})` }} title={`${a.name} · ${a.width}×${a.height}`}>{a.sourceId && <span className="kind">edited</span>}<span className="lbl">{a.name}</span></a>)}</div>
    </>
  );
}
function ModelAssets() {
  const [models, load] = useAssets('model');
  return (
    <>
      <h2><Icon name="box" />3D models</h2>
      <DropZone onFiles={async (f) => { const r = await uploadFiles(f); if (r.errors.length) toast('Some files were not imported', r.errors.map((e) => `${e.name}: ${e.message}`).join(' · '), 'error'); else if (r.assets.length) toast('Imported', `${r.assets.length} model(s)`, 'ok'); load(); }} label="Drop GLB / GLTF models here or tap to choose" accept=".glb,.gltf" />
      <div className="list" style={{ marginTop: 12 }}>{models?.map((a) => <div key={a.id} className="item"><Icon name="box" /><div className="nm"><div>{a.name}</div><div className="sub">{a.ext.toUpperCase()} · {(a.bytes / 1048576).toFixed(2)} MB · {timeAgo(a.createdAt)}</div></div><Btn className="sm" onClick={async () => {
        const s = newScene(); s.objects.push(defaultObject('model', { name: a.name.replace(/\.(glb|gltf)$/i, ''), position: [0, 0.19, 0], model: { assetId: a.id } }));
        try { const r = await api.post('/projects', { name: a.name.replace(/\.(glb|gltf)$/i, '').slice(0, 80), doc: newDoc3d(s, { source: 'import' }), gift: { name: a.name.replace(/\.(glb|gltf)$/i, '').slice(0, 60), price: 100, rarity: 'common' } }); location.hash = `#/project/${r.project.id}/materials`; } catch (e) { toastError(e); }
      }}>New gift with this model</Btn></div>)}</div>
      {models?.length === 0 && <p className="dim">No models yet.</p>}
    </>
  );
}
function PresetList() {
  const { list, load, remove } = usePresets();
  useEffect(() => { load(true); }, [load]);
  const label = { material3d: 'Materials', environment3d: 'Lighting & environments', effect3d: 'Effects', animation3d: 'Animations' };
  return Object.entries(label).map(([t, l]) => (
    <div key={t}>
      <h2>{l}</h2>
      <div className="list">{list.filter((p) => p.type === t).map((p) => <div key={p.id} className="item"><Icon name="star" /><div className="nm"><div>{p.name}</div><div className="sub">{timeAgo(p.updatedAt)}</div></div><Btn className="sm icon danger" icon="trash" aria-label="Delete" onClick={async () => { if (await confirmAsk({ title: 'Delete preset?', text: p.name, confirm: 'Delete', danger: true })) remove(p.id).catch(toastError); }} /></div>)}</div>
      {!list.some((p) => p.type === t) && <p className="mute small">None yet — save one from the matching lab in the editor.</p>}
    </div>
  ));
}

// ── new gift ─────────────────────────────────────────────────────────
function NewGift({ onClose }) {
  const [tpl, setTpl] = useState(null);
  const [name, setName] = useState('');
  const [env, setEnv] = useState('darkLaboratory');
  const [busy, setBusy] = useState(false);
  useEffect(() => { api.get('/templates').then((r) => setTpl(r.templates)).catch(toastError); }, []);
  const create = async (scene, meta, gift = {}) => {
    setBusy(true);
    try {
      const nm = (name.trim() || gift.name || 'New hologram gift').slice(0, 60);
      const r = await api.post('/projects', { name: nm, doc: newDoc3d(scene, meta), gift: { name: nm, price: 100, rarity: 'rare', ...gift, ...(name.trim() ? { name: nm } : {}) } });
      location.hash = `#/project/${r.project.id}/customize`; onClose();
    } catch (e) { toastError(e); } finally { setBusy(false); }
  };
  const blank = (kind) => { const s = newScene({ environment: env }); if (kind) s.objects.push(defaultObject('creature', { name: CREATURES[kind].label, creature: { kind }, position: [0, 0.19, 0], rotation: [0, 25, 0] })); s.timeline.presets = [{ id: 'floating', speed: 1, intensity: 0.6, color: null }]; create(s, {}, kind ? { name: `Hologram ${CREATURES[kind].label}` } : {}); };
  const fromTpl = async (sku) => { setBusy(true); try { const r = await api.post(`/templates/${sku}/new`, name.trim() ? { name: name.trim() } : {}); location.hash = `#/project/${r.project.id}/customize`; onClose(); } catch (e) { toastError(e); } finally { setBusy(false); } };
  return (
    <Dialog title="New gift" wide onClose={onClose}>
      <label className="field">Name (optional)<input className="input" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="e.g. Storm Wolf" /></label>
      <b className="small dim">From a Founder's Hologram template</b>
      <div className="gifts" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))' }}>{tpl?.map((t) => <div key={t.sku} className="gcard" onClick={() => !busy && fromTpl(t.sku)} role="button"><div className="img" style={{ backgroundImage: `url(/img/holograms3d/${t.sku}.webp)` }} /><div className="meta"><b>{t.name}</b><Coin n={t.price} /></div></div>)}</div>
      <b className="small dim">Start with a 3D model or an empty stage</b>
      <div className="row wrap">
        <select className="input" style={{ width: 'auto' }} value={env} onChange={(e) => setEnv(e.target.value)} aria-label="Lighting">{Object.entries(ENVIRONMENT_PRESETS).map(([k, p]) => <option key={k} value={k}>{p.label}</option>)}</select>
        <Btn className="sm" disabled={busy} icon="grid" onClick={() => blank(null)}>Empty stage</Btn>
      </div>
      <ModelButtons disabled={busy} onPick={(k) => blank(k)} />
      <b className="small dim">From your own files</b>
      <DropZone onFiles={async (files) => {
        setBusy(true);
        const r = await uploadFiles(files);
        setBusy(false);
        if (r.errors.length) toast('Some files were not imported', r.errors.map((e) => `${e.name}: ${e.message}`).join(' · '), 'error');
        if (!r.assets.length) return;
        const s = newScene({ environment: env });
        r.assets.forEach((a, i) => {
          const off = (i - (r.assets.length - 1) / 2) * 1.2;
          if (a.mime.startsWith('model/')) s.objects.push(defaultObject('model', { name: a.name.replace(/\.(glb|gltf)$/i, ''), position: [off, 0.19, 0], model: { assetId: a.id } }));
          else { const k = a.width && a.height ? a.width / a.height : 1; s.objects.push(defaultObject('image', { name: a.name.replace(/\.[a-z0-9]+$/i, ''), position: [off, 0.25, 0], image: { assetId: a.id, width: k >= 1 ? 1.6 : 1.6 * k, height: k >= 1 ? 1.6 / k : 1.6 } })); }
        });
        create(s, { source: 'import' }, { name: r.assets[0].name.replace(/\.[a-z0-9]+$/i, '').slice(0, 60) });
      }} />
    </Dialog>
  );
}
