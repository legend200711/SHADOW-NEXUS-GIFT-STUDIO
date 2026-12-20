// Shared UI parts: icons, sliders, color fields, dialogs, toasts and confirmation prompts.
import { useEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import { icon } from '@classic/js/icons.js';
import { CREATURES, CREATURE_GROUPS } from '@shared/hologram-presets.js';

export function Icon({ name, size = 18 }) {
  return <i className="ico" style={{ width: size, height: size }} aria-hidden="true" dangerouslySetInnerHTML={{ __html: icon(name) }} />;
}
export function Btn({ icon: ic, children, className = '', ...p }) {
  return <button type="button" className={`btn ${className}`} {...p}>{ic && <Icon name={ic} />}{children}</button>;
}

/** Range + number input. onChange fires while dragging (the store coalesces those into one undo step). */
export function Slider({ label, value, min = 0, max = 1, step = 0.01, onChange, unit = '' }) {
  const v = Number.isFinite(value) ? value : 0;
  return (
    <label className="slider">
      <span>{label}</span>
      <input type="range" min={min} max={max} step={step} value={v} onChange={(e) => onChange(Number(e.target.value))} aria-label={label} />
      <input type="number" min={min} max={max} step={step} value={+v.toFixed(step < 0.1 ? 2 : step < 1 ? 1 : 0)} onChange={(e) => e.target.value !== '' && onChange(Math.min(max, Math.max(min, Number(e.target.value))))} aria-label={`${label} value${unit ? ` (${unit})` : ''}`} />
    </label>
  );
}
export function ColorField({ label, value, onChange }) {
  return <label className="colorf"><span>{label}</span><input type="color" value={(value ?? '#ffffff').slice(0, 7)} onChange={(e) => onChange(e.target.value)} aria-label={label} /></label>;
}
export function Check({ label, value, onChange }) {
  return <label className="check"><input type="checkbox" checked={!!value} onChange={(e) => onChange(e.target.checked)} />{label}</label>;
}
export function Seg({ value, options, onChange, label }) {
  return <div className="seg" role="radiogroup" aria-label={label}>{options.map(([v, l]) => <button key={v} type="button" role="radio" aria-checked={value === v} className={value === v ? 'on' : ''} onClick={() => onChange(v)}>{l}</button>)}</div>;
}
export function Section({ title, right, children }) {
  return <section className="sec"><h3><span className="grow">{title}</span>{right}</h3>{children}</section>;
}

export function Dialog({ title, children, foot, onClose, wide = false }) {
  const ref = useRef();
  useEffect(() => {
    const k = (e) => e.key === 'Escape' && onClose?.();
    addEventListener('keydown', k);
    ref.current?.querySelector('input,select,textarea,button')?.focus();
    return () => removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="scrim" onPointerDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div ref={ref} className={`dialog ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="row"><h2 className="grow">{title}</h2>{onClose && <Btn className="ghost icon sm" icon="x" aria-label="Close" onClick={onClose} />}</div>
        {children}
        {foot && <div className="foot">{foot}</div>}
      </div>
    </div>
  );
}

// ── toasts ───────────────────────────────────────────────────────────
const useToasts = create((set) => ({ list: [], push: (t) => { const id = Math.random(); set((s) => ({ list: [...s.list, { ...t, id }] })); setTimeout(() => set((s) => ({ list: s.list.filter((x) => x.id !== id) })), t.timeout ?? 4200); } }));
export const toast = (title, body = '', kind = '') => useToasts.getState().push({ title, body, kind });
export const toastError = (e) => { console.warn(e); toast('Something went wrong', e?.message ?? String(e), 'error'); };
export function Toasts() {
  const list = useToasts((s) => s.list);
  return <div className="toasts" role="status" aria-live="polite">{list.map((t) => <div key={t.id} className={`toast ${t.kind}`}><b>{t.title}</b>{t.body}</div>)}</div>;
}

// ── confirm / prompt (promise based) ─────────────────────────────────
const useAsk = create((set) => ({ ask: null, open: (a) => new Promise((resolve) => set({ ask: { ...a, resolve } })), close: () => set({ ask: null }) }));
export const confirmAsk = (o) => useAsk.getState().open({ kind: 'confirm', ...o });
export const promptAsk = (o) => useAsk.getState().open({ kind: 'prompt', ...o });
export function AskHost() {
  const { ask, close } = useAsk();
  const [val, setVal] = useState('');
  useEffect(() => { if (ask) setVal(ask.value ?? ''); }, [ask]);
  if (!ask) return null;
  const done = (v) => { ask.resolve(v); close(); };
  return (
    <Dialog title={ask.title} onClose={() => done(ask.kind === 'prompt' ? null : false)} foot={<>
      <Btn onClick={() => done(ask.kind === 'prompt' ? null : false)}>Cancel</Btn>
      <Btn className={ask.danger ? 'danger' : 'primary'} onClick={() => done(ask.kind === 'prompt' ? val.trim() || null : true)}>{ask.confirm ?? 'OK'}</Btn>
    </>}>
      {ask.text && <p className="dim" style={{ margin: 0 }}>{ask.text}</p>}
      {ask.kind === 'prompt' && <input className="input" value={val} maxLength={ask.max ?? 80} onChange={(e) => setVal(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && done(val.trim() || null)} aria-label={ask.title} />}
    </Dialog>
  );
}

export const fmt = (n) => Number(n ?? 0).toLocaleString('en-US');
export const timeAgo = (iso) => {
  if (!iso) return '';
  const s = (Date.now() - Date.parse(iso)) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return new Date(iso).toLocaleDateString();
};
export function Coin({ n }) { return <span className="price">◆ {fmt(n)}</span>; }

// ── model picker: the built-in 3D models, grouped (Creatures, Hearts, Flowers & nature, ...) ─────
const groupsOf = () => CREATURE_GROUPS.map((g) => [g, Object.entries(CREATURES).filter(([, c]) => c.group === g)]).filter(([, l]) => l.length);
export function ModelButtons({ onPick, disabled = false }) {
  const [g, setG] = useState(CREATURE_GROUPS[0]);
  const groups = groupsOf();
  return (
    <div className="col" style={{ gap: 6 }}>
      <div className="row wrap" role="tablist" aria-label="Model groups">{groups.map(([name, l]) => <button key={name} type="button" role="tab" aria-selected={g === name} className={`chip ${g === name ? 'on' : ''}`} onClick={() => setG(name)}>{name} <span className="mute">{l.length}</span></button>)}</div>
      <div className="row wrap">{(groups.find(([n]) => n === g)?.[1] ?? []).map(([k, c]) => <Btn key={k} className="sm" disabled={disabled} onClick={() => onPick(k, c)}>{c.label}</Btn>)}</div>
    </div>
  );
}
export function ModelSelect({ value, onChange, ...p }) {
  return <select className="input" value={value} onChange={(e) => onChange(e.target.value)} {...p}>{groupsOf().map(([name, l]) => <optgroup key={name} label={name}>{l.map(([k, c]) => <option key={k} value={k}>{c.label}</option>)}</optgroup>)}</select>;
}
