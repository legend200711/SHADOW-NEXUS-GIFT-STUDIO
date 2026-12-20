// The 3D viewport: React Three Fiber canvas + GiftScene, the transform gizmo and view tools.
// Also exposes a frame-accurate renderer for exports and thumbnails (renderAt).
import { Canvas, useThree } from '@react-three/fiber';
import { Suspense, useEffect, useRef, useState } from 'react';
import { GiftScene } from '../engine/GiftScene.jsx';
import { QUALITY } from '../engine/loaders.js';
import { useStudio, useFrameValue } from '../store.js';
import { Icon } from './common.jsx';

/** Grabs the R3F state so code outside the canvas can render frames on demand. */
function Bridge({ onReady }) {
  const state = useThree();
  useEffect(() => { useStudio.setState({ three: state }); onReady?.(state); }, [state, onReady]);
  return null;
}

/**
 * Render the scene at time t into a new 2D canvas of size w×h (used by every exporter).
 * Pauses the live loop, steps all frame callbacks with R3F's advance(), copies the pixels, restores.
 */
export function makeRenderAt(state, frame) {
  return (t, { w, h, background = true }) => {
    const { gl, camera, setFrameloop, advance, size } = state;
    const F = frame.current;
    const prev = { t: F.t, playing: F.playing, dpr: gl.getPixelRatio(), w: size.width, h: size.height, aspect: camera.aspect };
    F.exporting = true; F.playing = false; F.t = t; F.transparent = !background;
    setFrameloop('never');
    gl.setPixelRatio(1); gl.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    advance(performance.now());
    const out = document.createElement('canvas'); out.width = w; out.height = h;
    out.getContext('2d').drawImage(gl.domElement, 0, 0, w, h);
    gl.setPixelRatio(prev.dpr); gl.setSize(prev.w, prev.h, false);
    camera.aspect = prev.aspect; camera.updateProjectionMatrix();
    F.exporting = false; F.transparent = false; F.t = prev.t; F.playing = prev.playing;
    return out;
  };
}
export function resumeLoop(state) { state?.setFrameloop('always'); }

export function Viewport({ mode = 'edit', onReady, tools = true, autoRotate = false, transparent = false, sceneOverride = null, children }) {
  const storeDoc = useStudio((s) => s.doc);
  const doc = sceneOverride && storeDoc ? { ...storeDoc, scene: sceneOverride } : storeDoc;
  const frame = useStudio((s) => s.frame);
  const qualityId = useStudio((s) => s.qualityId);
  const caps = useStudio((s) => s.caps);
  const selection = useStudio((s) => s.selection);
  const gizmo = useStudio((s) => s.gizmo);
  const [lost, setLost] = useState(false);
  const quality = QUALITY[qualityId] ?? QUALITY.medium;
  const onPick = (id) => useStudio.getState().select(id);
  const onTransform = (id, patch) => useStudio.getState().updateObject(id, (o) => Object.assign(o, patch), 'Move');
  const onStatus = (id, st) => useStudio.setState((s) => ({ modelStatus: { ...s.modelStatus, [id]: { ...s.modelStatus[id], ...st } } }));
  if (!caps.webgl) return <div className="viewport"><div className="vp-msg"><div><h3>3D is not available on this device</h3><p>This browser could not start WebGL, which the 3D studio needs. Try Chrome on the tablet, close other heavy tabs, or enable hardware acceleration. The 2D artwork editor still works.</p><a className="btn" href="/classic.html">Open the 2D artwork editor</a></div></div></div>;
  if (!doc) return <div className="viewport" />;
  return (
    <div className="viewport">
      <Canvas
        key={`${quality.id}`}
        shadows={quality.shadows ? 'soft' : false}
        dpr={[1, Math.min(quality.dpr, window.devicePixelRatio || 1)]}
        gl={{ antialias: quality.msaa, alpha: true, preserveDrawingBuffer: false, powerPreference: 'high-performance' }}
        camera={{ fov: doc.scene.camera.fov, position: doc.scene.camera.position, near: 0.05, far: 200 }}
        onPointerMissed={(e) => { if (mode === 'edit' && e.type === 'click') useStudio.getState().select(null); }}
        onCreated={({ gl }) => { gl.domElement.addEventListener('webglcontextlost', (e) => { e.preventDefault(); setLost(true); }); gl.domElement.addEventListener('webglcontextrestored', () => setLost(false)); }}
      >
        <Suspense fallback={null}>
          <GiftScene scene={doc.scene} frame={frame} quality={quality} mode={mode} selection={selection} gizmo={gizmo} onPick={onPick} onTransform={onTransform} onStatus={onStatus} autoRotate={autoRotate} transparent={transparent} />
        </Suspense>
        <Bridge onReady={onReady} />
      </Canvas>
      {lost && <div className="vp-msg"><div><h3>The graphics driver paused the 3D view</h3><p>This happens when the tablet runs low on graphics memory. Your work is saved. It resumes automatically; you can also lower the quality.</p></div></div>}
      {tools && mode === 'edit' && <EditTools />}
      {tools && <Hud />}
      {children}
    </div>
  );
}

function EditTools() {
  const gizmo = useStudio((s) => s.gizmo);
  const playing = useStudio((s) => s.playing);
  const qualityId = useStudio((s) => s.qualityId);
  const set = (g) => useStudio.setState({ gizmo: g });
  return (
    <>
      <div className="vp-tools">
        <div className="grp" role="toolbar" aria-label="Transform">
          <button className={gizmo === 'translate' ? 'on' : ''} onClick={() => set('translate')} title="Move (W)" aria-label="Move"><Icon name="magnet" /></button>
          <button className={gizmo === 'rotate' ? 'on' : ''} onClick={() => set('rotate')} title="Rotate (E)" aria-label="Rotate"><Icon name="rotate" /></button>
          <button className={gizmo === 'scale' ? 'on' : ''} onClick={() => set('scale')} title="Scale (R)" aria-label="Scale"><Icon name="fullscreen" /></button>
          <button className={!gizmo ? 'on' : ''} onClick={() => set(null)} title="Select only" aria-label="Select only"><Icon name="eye" /></button>
        </div>
        <div className="grp">
          <button onClick={() => useStudio.getState().setPlaying(!playing)} aria-label={playing ? 'Pause' : 'Play'} title="Play / pause (Space)"><Icon name={playing ? 'pause' : 'play'} /></button>
        </div>
      </div>
      <div className="vp-tools r">
        <div className="grp" role="radiogroup" aria-label="Quality">
          {Object.values(QUALITY).map((q) => <button key={q.id} className={qualityId === q.id ? 'on' : ''} onClick={() => useStudio.getState().setQuality(q.id)} title={q.label} aria-label={q.label} style={{ width: 'auto', padding: '0 10px' }}>{q.id === 'low' ? 'Low' : q.id === 'medium' ? 'Med' : 'High'}</button>)}
        </div>
      </div>
    </>
  );
}

function Hud() {
  const fps = useFrameValue((F) => `${F.stats.fps} fps · ${F.stats.frameMs} ms · ${F.stats.calls} draws · ${Math.round(F.stats.triangles / 1000)}k tris`, 2);
  return <div className="vp-hud" aria-hidden="true">{fps}</div>;
}

/** Keyboard shortcuts for the editor. */
export function useEditorKeys() {
  const ref = useRef(null);
  useEffect(() => {
    const k = (e) => {
      if (/input|textarea|select/i.test(e.target.tagName)) return;
      const S = useStudio.getState();
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? S.redo() : S.undo(); }
      else if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); S.redo(); }
      else if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); S.save({ version: 'Saved manually' }).catch(() => {}); }
      else if (mod && e.key.toLowerCase() === 'd' && S.selection) { e.preventDefault(); S.duplicateObject(S.selection); }
      else if ((e.key === 'Delete' || e.key === 'Backspace') && S.selection) S.removeObject(S.selection);
      else if (e.key === ' ') { e.preventDefault(); S.setPlaying(!S.playing); }
      else if (e.key === 'w') useStudio.setState({ gizmo: 'translate' });
      else if (e.key === 'e') useStudio.setState({ gizmo: 'rotate' });
      else if (e.key === 'r') useStudio.setState({ gizmo: 'scale' });
      else if (e.key === 'Escape') S.select(null);
    };
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  }, []);
  return ref;
}
