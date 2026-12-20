// Gift catalog and collections. Every catalog gift (the preloaded universe, the Founders Collection,
// the hologram series and your own) can be filtered by category, collection, rarity and status, then
// edited: settings (name, description, rarity, Shadow Coin price, category, availability, season,
// collections), the 3D scene (artwork, materials, colours, lighting, particles, animation), a
// duplicate/variation, a 2D holographic version, archive and export. Prices are only ever edited here
// and stored with the gift — nothing in a scene or a visual component holds a price.
import { useEffect, useMemo, useState } from 'react';
import { useStudio, api, auth } from '../store.js';
import { Btn, Icon, Dialog, Coin, Check, toast, toastError, confirmAsk } from './common.jsx';

const RARITIES = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'exclusive'];
const STATUS = [['', 'Live and drafts'], ['published', 'Live'], ['draft', 'Drafts'], ['archived', 'Archived']];

// Designers and admins use the lab API (drafts, archived gifts, inactive collections); everyone else
// sees the live shop catalog, read-only, and can still open any gift as their own copy.
const useLab = () => useStudio((s) => s.permissions.includes('lab.access'));
function useCatalogMeta() {
  const lab = useLab();
  const [meta, setMeta] = useState({ categories: [], collections: [] });
  const base = lab ? '/lab' : '/gifts';
  const load = () => Promise.all([api.get(`${base}/categories`), api.get(`${base}/collections`)]).then(([a, b]) => setMeta({ categories: a.categories, collections: b.collections })).catch(toastError);
  useEffect(() => { load(); }, []);
  return [meta, load];
}

export async function openGiftProject(g) {
  try {
    const r = await api.post(`/gifts/${g.id}/project`, {});
    if (r.project.doc.kind === '3d') location.hash = `#/project/${r.project.id}`; else location.href = `/classic.html#/editor/${r.project.id}`;
  } catch (e) { toastError(e); }
}

async function exportGift(g) {
  try {
    const { project } = await api.post(`/gifts/${g.id}/project`, {});
    const r = await fetch(`/api/projects/${project.id}/package`, { headers: { Authorization: `Bearer ${auth.token}` } });
    if (!r.ok) throw new Error((await r.json().catch(() => ({})))?.error?.message ?? 'Export failed');
    const url = URL.createObjectURL(await r.blob());
    const a = Object.assign(document.createElement('a'), { href: url, download: `${g.sku}.snxproj` });
    a.click(); setTimeout(() => URL.revokeObjectURL(url), 2000);
    toast('Exported', `${g.name} — project, artwork and assets in one file.`, 'ok');
  } catch (e) { toastError(e); }
}

export function Catalog({ initialCollection = '' }) {
  const canManage = useStudio((s) => s.permissions.includes('gifts.manage'));
  const lab = useLab();
  const [meta, reloadMeta] = useCatalogMeta();
  const [f, setF] = useState({ q: '', category: '', collection: initialCollection, rarity: '', status: '', sort: 'featured' });
  const [gifts, setGifts] = useState(null);
  const [editing, setEditing] = useState(null);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const load = () => {
    const p = new URLSearchParams(Object.entries(f).filter(([k, v]) => v && k !== 'status' && k !== 'sort'));
    p.set('sort', f.sort);
    if (f.status && lab) p.set('status', f.status);
    return api.get(`${lab ? '/lab/gifts' : '/gifts'}?${p}`).then((r) => setGifts(r.gifts)).catch((e) => { setGifts([]); toastError(e); });
  };
  useEffect(() => { setF((x) => ({ ...x, collection: initialCollection })); }, [initialCollection]);
  useEffect(() => { const h = setTimeout(load, 180); return () => clearTimeout(h); }, [f]); // eslint-disable-line react-hooks/exhaustive-deps
  const shown = useMemo(() => (gifts ?? []).filter((g) => f.status || g.status !== 'archived'), [gifts, f.status]);
  const act = {
    edit: openGiftProject,
    settings: (g) => setEditing(g),
    async duplicate(g) {
      try { const r = await api.post(`/lab/gifts/${g.id}/duplicate`, {}); toast('Variation created', `${r.gift.name} — a draft you can change freely.`, 'ok'); load(); setEditing(r.gift); } catch (e) { toastError(e); }
    },
    async version2d(g) {
      try { const r = await api.post(`/templates/${g.template}/new`, { legacy2d: true }); toast('2D holographic version created', r.project.name, 'ok'); location.hash = `#/project/${r.project.id}`; } catch (e) { toastError(e); }
    },
    async archive(g, on) {
      if (on && !(await confirmAsk({ title: `Archive ${g.name}?`, text: 'It leaves the shop but stays in the catalog, with its project and history. You can restore it any time.', confirm: 'Archive' }))) return;
      try { await api.patch(`/lab/gifts/${g.id}`, { status: on ? 'archived' : 'published' }); toast(on ? 'Archived' : 'Restored', g.name, 'ok'); load(); } catch (e) { toastError(e); }
    },
    export: exportGift,
  };
  return (
    <>
      <div className="filters">
        <input className="input" style={{ maxWidth: 240 }} placeholder="Search the catalog" value={f.q} onChange={set('q')} aria-label="Search the catalog" />
        <select className="input" style={{ width: 'auto' }} value={f.category} onChange={set('category')} aria-label="Category"><option value="">All categories</option>{meta.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        <select className="input" style={{ width: 'auto' }} value={f.collection} onChange={set('collection')} aria-label="Collection"><option value="">All collections</option>{meta.collections.map((c) => <option key={c.id} value={c.id}>{c.name}{c.active ? '' : ' (archived)'}</option>)}</select>
        <select className="input" style={{ width: 'auto' }} value={f.rarity} onChange={set('rarity')} aria-label="Rarity"><option value="">Any rarity</option>{RARITIES.map((r) => <option key={r} value={r}>{r}</option>)}</select>
        {lab && <select className="input" style={{ width: 'auto' }} value={f.status} onChange={set('status')} aria-label="Status">{STATUS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>}
        <select className="input" style={{ width: 'auto' }} value={f.sort} onChange={set('sort')} aria-label="Sort"><option value="featured">By category</option><option value="rarity">By rarity</option><option value="price-asc">Price: low to high</option><option value="price-desc">Price: high to low</option><option value="name">Name</option><option value="newest">Newest</option></select>
        <span className="small mute">{gifts ? `${shown.length} gifts` : ''}</span>
      </div>
      {!gifts && <div className="loader" />}
      {gifts && !shown.length && <p className="dim">No gifts match these filters.</p>}
      <div className="gifts">{shown.map((g) => <CatalogCard key={g.id} g={g} act={act} canManage={canManage} />)}</div>
      {editing && <GiftSettings gift={editing} meta={meta} onClose={() => setEditing(null)} onSaved={() => { load(); reloadMeta(); }} />}
    </>
  );
}

function CatalogCard({ g, act, canManage }) {
  return (
    <div className="gcard">
      <div className="img" style={{ backgroundImage: `url(${g.artworkUrl})` }} onClick={() => act.edit(g)} role="button" aria-label={`Open ${g.name}`}>
        <span className={`tag badge r-${g.rarity}`}>{g.rarityLabel ?? g.rarity}</span>
        {g.status !== 'published' && <span className="tag2 badge" style={{ color: g.status === 'archived' ? 'var(--mute)' : 'var(--gold)' }}>{g.status}</span>}
        {g.status === 'published' && !g.purchasable && <span className="tag2 badge" style={{ color: 'var(--gold)' }} title={g.unavailableReason}>off sale</span>}
      </div>
      <div className="meta" onClick={() => act.edit(g)}>
        <b>{g.name}</b>
        <div className="row small"><Coin n={g.price} /><span className="mute" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{g.category?.name}</span></div>
        {g.collections?.length > 0 && <div className="row wrap" style={{ gap: 4 }}>{g.collections.slice(0, 3).map((c) => <span key={c.id} className="badge" style={{ color: c.accent }}>{c.name}</span>)}</div>}
        {!g.purchasable && g.unavailableReason && <span className="small mute">{g.unavailableReason}</span>}
      </div>
      <div className="acts">
        <Btn className="sm" icon="edit" onClick={() => act.edit(g)}>Edit 3D</Btn>
        {canManage && <Btn className="sm icon" icon="settings" aria-label={`Settings and price for ${g.name}`} title="Name, price, rarity, collections" onClick={() => act.settings(g)} />}
        {canManage && <Btn className="sm icon" icon="copy" aria-label={`Duplicate ${g.name} as a variation`} title="Duplicate / variation" onClick={() => act.duplicate(g)} />}
        {g.template && g.template.startsWith('nx-') && <Btn className="sm icon" icon="image" aria-label={`2D holographic version of ${g.name}`} title="2D holographic version" onClick={() => act.version2d(g)} />}
        <Btn className="sm icon" icon="download" aria-label={`Export ${g.name}`} title="Export project file" onClick={() => act.export(g)} />
        {canManage && (g.status === 'archived' ? <Btn className="sm icon" icon="refresh" aria-label={`Restore ${g.name}`} title="Restore" onClick={() => act.archive(g, false)} /> : <Btn className="sm icon" icon="box" aria-label={`Archive ${g.name}`} title="Archive" onClick={() => act.archive(g, true)} />)}
      </div>
    </div>
  );
}

const day = (iso) => (iso ? iso.slice(0, 10) : '');
function GiftSettings({ gift, meta, onClose, onSaved }) {
  const [g, setG] = useState({ ...gift, availableFrom: day(gift.availableFrom), availableUntil: day(gift.availableUntil) });
  const [cols, setCols] = useState(new Set(gift.collections?.map((c) => c.id) ?? []));
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setG({ ...g, [k]: e.target.value });
  const save = async () => {
    setBusy(true);
    try {
      const body = { description: g.description, rarity: g.rarity, availability: g.availability, stock: g.availability === 'limited' ? (g.stock === '' || g.stock === null ? null : Number(g.stock)) : null,
        availableFrom: g.availableFrom ? new Date(`${g.availableFrom}T00:00:00`).toISOString() : null, availableUntil: g.availableUntil ? new Date(`${g.availableUntil}T23:59:59`).toISOString() : null, status: g.status };
      if (!gift.protected) Object.assign(body, { name: g.name, price: Number(g.price), categoryId: g.category.id });
      await api.patch(`/lab/gifts/${gift.id}`, body);
      await api.put(`/lab/gifts/${gift.id}/collections`, { collections: [...cols] });
      toast('Saved', `${g.name} · ◆ ${Number(g.price).toLocaleString('en-US')}`, 'ok');
      onSaved(); onClose();
    } catch (e) { toastError(e); } finally { setBusy(false); }
  };
  const toggle = (id, on) => { const n = new Set(cols); if (on) n.add(id); else n.delete(id); setCols(n); };
  return (
    <Dialog title={`Gift settings — ${gift.name}`} wide onClose={onClose} foot={<><Btn onClick={onClose}>Cancel</Btn><Btn className="primary" disabled={busy} onClick={save}>Save</Btn></>}>
      <div className="row" style={{ alignItems: 'flex-start', gap: 16 }}>
        <div className="thumb" style={{ width: 132, height: 132, flex: 'none', borderRadius: 12, backgroundSize: 'cover', backgroundImage: `url(${gift.artworkUrl})` }} />
        <div className="col grow">
          {gift.protected && <p className="small" style={{ margin: 0, color: 'var(--gold)' }}>Founders Collection: the name, price and category are preserved. Artwork, animation and the rest can still change.</p>}
          <label className="field">Name<input className="input" value={g.name} maxLength={60} disabled={gift.protected} onChange={set('name')} /></label>
          <div className="row wrap">
            <label className="field grow">Price (Shadow Coins)<input className="input" type="number" min={0} max={1000000} value={g.price} disabled={gift.protected} onChange={set('price')} /></label>
            <label className="field grow">Rarity<select className="input" value={g.rarity} onChange={set('rarity')}>{RARITIES.map((r) => <option key={r} value={r}>{r}</option>)}</select></label>
            <label className="field grow">Category<select className="input" value={g.category.id} disabled={gift.protected} onChange={(e) => setG({ ...g, category: meta.categories.find((c) => c.id === e.target.value) })}>{meta.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
          </div>
        </div>
      </div>
      <label className="field">Description<textarea className="input" rows={2} maxLength={400} value={g.description} onChange={set('description')} /></label>
      <div className="row wrap">
        <label className="field grow">Status<select className="input" value={g.status} onChange={set('status')}><option value="published">Live in the shop</option><option value="draft">Draft</option><option value="archived">Archived</option></select></label>
        <label className="field grow">Availability<select className="input" value={g.availability} onChange={set('availability')}><option value="always">Always available</option><option value="limited">Limited stock</option><option value="seasonal">Seasonal (follows its collections' seasons)</option></select></label>
        {g.availability === 'limited' && <label className="field grow">Stock<input className="input" type="number" min={0} value={g.stock ?? ''} onChange={set('stock')} placeholder="unlimited" /></label>}
      </div>
      <div className="row wrap">
        <label className="field grow">Available from (optional)<input className="input" type="date" value={g.availableFrom} onChange={set('availableFrom')} /></label>
        <label className="field grow">Available until (optional)<input className="input" type="date" value={g.availableUntil} onChange={set('availableUntil')} /></label>
      </div>
      {g.availability === 'seasonal' && <p className="small dim" style={{ margin: 0 }}>Seasonal gifts with no dates are on sale while any of their collections is in season{[...cols].map((id) => meta.collections.find((c) => c.id === id)).filter((c) => c?.season).map((c) => ` · ${c.name}: ${c.season.label}`).join('')}.</p>}
      <b className="small dim">Collections</b>
      <div className="row wrap">{meta.collections.map((c) => <Check key={c.id} label={`${c.name}${c.season ? ` (${c.season.label})` : ''}${c.active ? '' : ' — archived'}`} value={cols.has(c.id)} onChange={(on) => toggle(c.id, on)} />)}</div>
    </Dialog>
  );
}

// ── collections manager ──────────────────────────────────────────────
export function CollectionsManager() {
  const canManage = useStudio((s) => s.permissions.includes('gifts.manage'));
  const [meta, reload] = useCatalogMeta();
  const [edit, setEdit] = useState(null);
  const [picking, setPicking] = useState(null);
  return (
    <>
      <div className="row wrap">
        <h2 className="grow"><Icon name="grid" />Collections <span className="mute small">group gifts across categories, with optional yearly seasons</span></h2>
        {canManage && <Btn className="primary sm" icon="plus" onClick={() => setEdit({})}>New collection</Btn>}
      </div>
      <div className="gifts" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))' }}>{meta.collections.map((c) => (
        <div key={c.id} className="gcard" style={{ borderColor: c.active ? c.accent : undefined, opacity: c.active ? 1 : 0.6 }}>
          <div className="meta" onClick={() => { location.hash = `#/library/catalog/${c.id}`; }} role="button" aria-label={`Show ${c.name} gifts`}>
            <b style={{ color: c.accent }}>{c.name}</b>
            <span className="small dim">{c.description}</span>
            <div className="row small wrap"><span>{c.totalCount} gifts</span><span className="mute">{c.season ? c.season.label : 'All year'}</span>{c.season && <span className="badge" style={{ color: c.inSeason ? 'var(--green)' : 'var(--mute)' }}>{c.inSeason ? 'in season' : 'out of season'}</span>}{!c.active && <span className="badge">archived</span>}</div>
          </div>
          <div className="acts">
            <Btn className="sm" icon="gift" onClick={() => { location.hash = `#/library/catalog/${c.id}`; }}>Gifts</Btn>
            {canManage && <Btn className="sm icon" icon="plus" aria-label={`Add or remove gifts in ${c.name}`} title="Add / remove gifts" onClick={() => setPicking(c)} />}
            {canManage && <Btn className="sm icon" icon="edit" aria-label={`Edit ${c.name}`} title="Edit" onClick={() => setEdit(c)} />}
          </div>
        </div>))}</div>
      {edit && <CollectionDialog c={edit} onClose={() => setEdit(null)} onSaved={reload} />}
      {picking && <CollectionGifts c={picking} onClose={() => setPicking(null)} onSaved={reload} />}
    </>
  );
}

function CollectionDialog({ c, onClose, onSaved }) {
  const isNew = !c.id;
  const [v, setV] = useState({ name: c.name ?? '', description: c.description ?? '', accent: c.accent ?? '#2ee6ff', seasonal: !!c.season, start: c.season?.start ?? '', end: c.season?.end ?? '', active: c.active ?? true, sortOrder: c.sortOrder ?? 100 });
  const set = (k) => (e) => setV({ ...v, [k]: e.target.value });
  const save = async () => {
    const body = { name: v.name, description: v.description, accent: v.accent, active: v.active, sortOrder: Number(v.sortOrder), season: v.seasonal ? { start: v.start, end: v.end } : null };
    try { const r = isNew ? await api.post('/lab/collections', body) : await api.put(`/lab/collections/${c.id}`, body); toast('Collection saved', r.collection.name, 'ok'); onSaved(); onClose(); } catch (e) { toastError(e); }
  };
  return (
    <Dialog title={isNew ? 'New collection' : `Edit ${c.name}`} onClose={onClose} foot={<><Btn onClick={onClose}>Cancel</Btn><Btn className="primary" onClick={save}>Save</Btn></>}>
      <label className="field">Name<input className="input" value={v.name} maxLength={40} onChange={set('name')} placeholder="e.g. Spring Bloom" /></label>
      <label className="field">Description<input className="input" value={v.description} maxLength={200} onChange={set('description')} /></label>
      <div className="row wrap">
        <label className="field">Accent colour<input className="input" type="color" value={v.accent.slice(0, 7)} onChange={set('accent')} style={{ width: 64, padding: 2 }} /></label>
        <label className="field">Display order<input className="input" type="number" min={0} max={10000} value={v.sortOrder} onChange={set('sortOrder')} style={{ width: 100 }} /></label>
      </div>
      <Check label="Seasonal — returns every year" value={v.seasonal} onChange={(on) => setV({ ...v, seasonal: on })} />
      {v.seasonal && <div className="row wrap">
        <label className="field grow">Season starts (MM-DD)<input className="input" value={v.start} onChange={set('start')} placeholder="10-01" pattern="\d{2}-\d{2}" /></label>
        <label className="field grow">Season ends (MM-DD)<input className="input" value={v.end} onChange={set('end')} placeholder="11-02" pattern="\d{2}-\d{2}" /></label>
      </div>}
      <Check label={isNew ? 'Active' : 'Active (untick to archive the collection)'} value={v.active} onChange={(on) => setV({ ...v, active: on })} />
    </Dialog>
  );
}

function CollectionGifts({ c, onClose, onSaved }) {
  const [gifts, setGifts] = useState(null);
  const [on, setOn] = useState(new Set());
  const [q, setQ] = useState('');
  useEffect(() => { api.get('/lab/gifts?sort=featured').then((r) => { setGifts(r.gifts.filter((g) => g.status !== 'archived')); setOn(new Set(r.gifts.filter((g) => g.collections?.some((x) => x.id === c.id)).map((g) => g.id))); }).catch(toastError); }, [c.id]);
  const save = async () => {
    const was = new Set(gifts.filter((g) => g.collections?.some((x) => x.id === c.id)).map((g) => g.id));
    const add = [...on].filter((id) => !was.has(id)), remove = [...was].filter((id) => !on.has(id));
    try { await api.post(`/lab/collections/${c.id}/gifts`, { add, remove }); toast('Collection updated', `${c.name}: ${add.length} added, ${remove.length} removed`, 'ok'); onSaved(); onClose(); } catch (e) { toastError(e); }
  };
  const shown = (gifts ?? []).filter((g) => !q || g.name.toLowerCase().includes(q.toLowerCase()));
  return (
    <Dialog title={`Gifts in ${c.name}`} wide onClose={onClose} foot={<><span className="small mute grow">{on.size} selected</span><Btn onClick={onClose}>Cancel</Btn><Btn className="primary" onClick={save}>Save</Btn></>}>
      <input className="input" placeholder="Search gifts" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search gifts" />
      {!gifts && <div className="loader" />}
      <div className="pickgrid">{shown.map((g) => (
        <label key={g.id} className={`pick ${on.has(g.id) ? 'on' : ''}`}>
          <input type="checkbox" checked={on.has(g.id)} onChange={(e) => { const n = new Set(on); if (e.target.checked) n.add(g.id); else n.delete(g.id); setOn(n); }} />
          <i style={{ backgroundImage: `url(${g.artworkUrl})` }} /><span>{g.name}<small className="mute">{g.category?.name}</small></span>
        </label>))}</div>
    </Dialog>
  );
}
