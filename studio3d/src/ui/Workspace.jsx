// The production workspace: guided 10-step workflow (any step can be revisited), left panel (scene,
// assets, project files), center 3D viewport, right panel (the current step's lab), bottom timeline.
// Panels collapse and resize; on portrait tablets they become drawers over the viewport.
import { useEffect, useRef, useState } from 'react';
import { useStudio, STEPS, api, COMPACT_QUERY } from '../store.js';
import { Viewport, useEditorKeys } from './Viewport.jsx';
import { Outliner, Properties, MaterialLab, LightingLab, EffectsLab, AnimationSettings, GiftInfo, ProjectFiles, AddMenu } from './panels.jsx';
import { AssetsPanel } from './assets.jsx';
import { Timeline } from './timeline.jsx';
import { PreviewLab, ExportCenter } from './labs.jsx';
import { thumbnailBlob } from '../engine/exporters.js';
import { CREATURES } from '@shared/hologram-presets.js';
import { Btn, Icon, toast, toastError } from './common.jsx';

function Resizer({ side, onSize }) {
  const start = useRef(null);
  const down = (e) => { start.current = { x: e.clientX, y: e.clientY, s: useStudio.getState().panels }; e.currentTarget.setPointerCapture(e.pointerId); };
  const move = (e) => {
    const s = start.current; if (!s) return;
    if (side === 'left') onSize({ leftW: Math.max(220, Math.min(520, s.s.leftW + e.clientX - s.x)) });
    if (side === 'right') onSize({ rightW: Math.max(260, Math.min(560, s.s.rightW - (e.clientX - s.x))) });
    if (side === 'bottom') onSize({ bottomH: Math.max(120, Math.min(innerHeight * 0.6, s.s.bottomH - (e.clientY - s.y))) });
  };
  return <div className={`resize ${side === 'bottom' ? 'h' : ''}`} role="separator" aria-label={`Resize ${side} panel`} onPointerDown={down} onPointerMove={move} onPointerUp={() => { start.current = null; }} />;
}

function StepPanel({ step }) {
  switch (step) {
    case 'create': return <CreateHelp />;
    case 'import': return <AssetsPanel />;
    case 'materials': return <MaterialLab />;
    case 'lighting': return <LightingLab />;
    case 'effects': return <EffectsLab />;
    case 'animate': return <AnimationSettings />;
    case 'info': return <GiftInfo />;
    default: return <Properties />;
  }
}
function CreateHelp() {
  const S = useStudio.getState();
  return (
    <div className="col">
      <p className="dim" style={{ margin: 0 }}>Build the gift from real 3D: add a creature model, import your own GLB model, or turn artwork into a holographic image.</p>
      <b className="small dim">Add a creature</b>
      <div className="row wrap">{Object.entries(CREATURES).map(([k, c]) => <Btn key={k} className="sm" onClick={() => { S.addObject('creature', { name: c.label, creature: { kind: k }, position: [0, 0.19, 0] }); useStudio.setState({ step: 'customize' }); }}>{c.label}</Btn>)}</div>
      <Btn icon="upload" onClick={() => useStudio.setState({ step: 'import' })}>Import images or 3D models</Btn>
      <a className="btn" href="#/library"><Icon name="gift" />Start a different gift from the library</a>
      <div style={{ position: 'relative' }}><AddMenu /></div>
    </div>
  );
}

/** Undo / redo / save state, shown in the top bar while a project is open. */
export function ProjectActions() {
  const { project, dirty, saving, saveError, past, future } = useStudio();
  const S = useStudio.getState();
  if (!project) return null;
  return (
    <div className="row" style={{ gap: 4 }}>
      <Btn className="sm ghost icon" icon="undo" aria-label="Undo" title="Undo (Ctrl+Z)" disabled={!past.length} onClick={() => S.undo()} />
      <Btn className="sm ghost icon" icon="redo" aria-label="Redo" title="Redo (Ctrl+Shift+Z)" disabled={!future.length} onClick={() => S.redo()} />
      <span className={`savestate ${saveError ? 'err' : dirty ? 'dirty' : ''}`} role="status" title={saveError ?? ''}><i className="dot" />{saving ? 'Saving…' : saveError ? 'Not saved' : dirty ? 'Unsaved' : 'Saved'}</span>
      <Btn className="sm" icon="save" disabled={saving} onClick={() => S.save({ version: 'Saved manually' }).then(() => toast('Saved', '', 'ok')).catch(toastError)}>Save</Btn>
    </div>
  );
}

export function Workspace({ id, initialStep }) {
  const { doc, loading, loadError, step, panels, conflict, recovery } = useStudio();
  const S = useStudio.getState();
  const leftTab = useStudio((s) => s.leftTab ?? 'scene');
  useEditorKeys();
  useEffect(() => { if (initialStep) useStudio.setState({ step: initialStep }); }, [initialStep]);
  useEffect(() => { S.open(id); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  // portrait / narrow: drawers overlay the viewport, so start with only the step panel open
  useEffect(() => {
    const mq = matchMedia(COMPACT_QUERY);
    const apply = () => { if (mq.matches) { const p = useStudio.getState().panels; if (p.left && p.right) useStudio.setState({ panels: { ...p, left: false } }); } };
    apply(); mq.addEventListener('change', apply); return () => mq.removeEventListener('change', apply);
  }, []);
  // thumbnails: rendered from the real scene when publishing, saving a version, or leaving after changes
  useEffect(() => {
    S.makeThumbnail = async () => {
      const st = useStudio.getState().three, d = useStudio.getState().doc;
      if (!st || !d) return null;
      const blob = await thumbnailBlob(st, useStudio.getState().frame, d.scene, 512);
      const fd = new FormData(); fd.append('files', blob, 'thumbnail.webp'); fd.append('kind', 'thumbnail');
      const r = await api.post('/assets', fd);
      return r.assets[0].id;
    };
    const leave = () => { if (useStudio.getState().dirty) useStudio.getState().save().catch(() => {}); };
    addEventListener('pagehide', leave);
    return () => { removeEventListener('pagehide', leave); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => {
    const st = useStudio.getState();
    if (!st.project) return;
    const changed = st.past.length > 0;
    (async () => { try { const thumb = changed ? await st.makeThumbnail?.() : null; await st.save({ thumbnailAssetId: thumb ?? undefined }); } catch { /* recovery copy stays on the device */ } })();
  }, []);
  const setStep = (k) => { useStudio.setState({ step: k }); location.hash = `#/project/${id}/${k}`; };
  if (loading || (!doc && !loadError)) return <div className="vp-msg" style={{ position: 'relative', flex: 1 }}><div className="loader" /></div>;
  if (loadError?.twoD) return <div className="page"><div className="dialog" style={{ margin: '40px auto' }}><h2>This is a 2D artwork project</h2><p className="dim">It opens in the 2D artwork editor (layers, brushes, masks). You can show it in any 3D gift as a holographic image.</p><div className="foot"><a className="btn" href="#/library">Back to the library</a><a className="btn primary" href={`/classic.html#/editor/${loadError.project.id}`}>Open the 2D editor</a></div></div></div>;
  if (loadError) return <div className="page"><p className="notice red">{loadError.message}</p><a className="btn" href="#/library">Back to the library</a></div>;
  const idx = STEPS.findIndex((s) => s[0] === step);
  const full = step === 'preview' || step === 'export';
  return (
    <>
      <nav className="steps" aria-label="Workflow">
        {STEPS.map(([k, l, d], i) => <button key={k} className={`step ${k === step ? 'on' : ''} ${i < idx ? 'done' : ''}`} onClick={() => setStep(k)} title={d} aria-current={k === step ? 'step' : undefined}><b>{i < idx ? '✓' : i + 1}</b>{l}</button>)}
        <span className="grow" />
        {idx < STEPS.length - 1 && <Btn className="sm primary" onClick={() => setStep(STEPS[idx + 1][0])}>Next: {STEPS[idx + 1][1]}</Btn>}
      </nav>
      {recovery && <div className="notice blue" style={{ margin: 8 }}><Icon name="history" /><span className="grow">Unsaved changes from {new Date(recovery.at).toLocaleString()} were recovered on this device.</span><Btn className="sm primary" onClick={() => S.applyRecovery()}>Restore them</Btn><Btn className="sm" onClick={() => S.discardRecovery()}>Discard</Btn></div>}
      {conflict && <div className="notice red" style={{ margin: 8 }}><Icon name="info" /><span className="grow">This project was changed somewhere else. Your edits are kept on this device.</span><Btn className="sm" onClick={() => S.reloadAfterConflict()}>Load the latest and restore my edits</Btn></div>}
      {full ? (step === 'preview' ? <PreviewLab /> : <ExportCenter />) : (
        <div className="work">
          <aside className={`side left ${panels.left ? '' : 'closed'}`} style={{ width: panels.leftW }} aria-label="Scene and assets">
            <div className="tabs" role="tablist">
              {[['scene', 'Scene'], ['assets', 'Assets'], ['files', 'Project']].map(([k, l]) => <button key={k} role="tab" aria-selected={leftTab === k} className={leftTab === k ? 'on' : ''} onClick={() => useStudio.setState({ leftTab: k })}>{l}</button>)}
              <span className="grow" /><button aria-label="Close panel" onClick={() => S.setPanels({ left: false })}><Icon name="x" /></button>
            </div>
            <div className="body" style={{ position: 'relative' }}>{leftTab === 'scene' ? <Outliner /> : leftTab === 'assets' ? <AssetsPanel /> : <ProjectFiles />}</div>
            <Resizer side="left" onSize={S.setPanels} />
          </aside>
          <div className="center">
            <div style={{ flex: 1, minHeight: 0, position: 'relative', display: 'flex' }}>
              <Viewport mode="edit" />
              {!panels.left && <button className="collapse-tab l" aria-label="Open scene panel" onClick={() => S.setPanels({ left: true })}><Icon name="next" /></button>}
              {!panels.right && <button className="collapse-tab r" aria-label="Open properties panel" onClick={() => S.setPanels({ right: true })}><Icon name="prev" /></button>}
              {!panels.bottom && <Btn className="sm" style={{ position: 'absolute', bottom: 10, right: 10, zIndex: 3 }} icon="film" onClick={() => S.setPanels({ bottom: true })}>Timeline</Btn>}
            </div>
            <div className={`bottom ${panels.bottom ? '' : 'closed'}`} style={{ height: panels.bottomH }}>
              <Resizer side="bottom" onSize={S.setPanels} />
              <button aria-label="Close timeline" className="btn ghost icon sm" style={{ position: 'absolute', right: 4, top: 4, zIndex: 3 }} onClick={() => S.setPanels({ bottom: false })}><Icon name="down" /></button>
              <Timeline />
            </div>
          </div>
          <aside className={`side right ${panels.right ? '' : 'closed'}`} style={{ width: panels.rightW }} aria-label={STEPS[idx]?.[1]}>
            <div className="tabs"><b style={{ padding: '6px 4px' }}>{STEPS[idx]?.[1]}</b><span className="mute small" style={{ padding: '8px 4px' }}>{STEPS[idx]?.[2]}</span><span className="grow" /><button aria-label="Close panel" onClick={() => S.setPanels({ right: false })}><Icon name="x" /></button></div>
            <div className="body"><StepPanel step={step} /></div>
            <Resizer side="right" onSize={S.setPanels} />
          </aside>
        </div>
      )}
    </>
  );
}
