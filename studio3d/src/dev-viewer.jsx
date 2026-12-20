import { createRoot } from 'react-dom/client';
import { Canvas } from '@react-three/fiber';
import { useRef } from 'react';
import { GiftScene, createFrameRecord } from './engine/GiftScene.jsx';
import { QUALITY } from './engine/loaders.js';
import { template3dDoc } from '@shared/holograms3d.js';
import { universeDoc, universe2dDoc } from '@shared/gift-universe.js';
import { classic3dDoc } from '@shared/classic3d.js';
import { newScene, defaultObject, defaultEffect, normalizeScene, environmentFromPreset, lightsFromPreset, defaultMaterial } from '@shared/scene-schema.js';
const q = new URLSearchParams(location.search);
const envId = q.get('env') || 'darkLaboratory';
const base = newScene({ environment: envId });
const kind = q.get('k') || 'wolf';
const scene = q.get('c') ? classic3dDoc(q.get('c')).scene : q.get('u') ? (q.get('v2') ? universe2dDoc(q.get('u')) : universeDoc(q.get('u'))).scene : q.get('sku') ? template3dDoc(q.get('sku')).scene : normalizeScene({ ...base, objects: [...base.objects, defaultObject('creature', { name: kind, creature: { kind }, position: [0, 0.19, 0], rotation: [0, 30, 0], material: defaultMaterial(q.get('mat') || 'electricBlue') })],
  effects: (q.get('fx') || '').split(',').filter(Boolean).map((t) => defaultEffect(t)), timeline: { presets: (q.get('p') || '').split(',').filter(Boolean).map((id) => ({ id })) } });
// ?cut=1: the gift alone on a transparent background (the cut-out used by its 2D holographic version)
if (q.get('cut')) {
  scene.objects = scene.objects.filter((o) => o.id !== 'ob_platform');
  Object.assign(scene.environment, { background: { type: 'transparent' }, atmosphere: 'none' });
  scene.environment.floor = { ...scene.environment.floor, enabled: false };
  scene.environment.fog = { ...scene.environment.fog, enabled: false };
}
function App() {
  const frame = useRef(createFrameRecord());
  frame.current.t = Number(q.get('t') || 1200); frame.current.playing = q.get('play') === '1';
  window.__frame = frame;
  return <Canvas shadows dpr={1} gl={{ antialias: true, preserveDrawingBuffer: true, alpha: true }} camera={{ fov: 40, position: [0, 1.6, 5.2] }} style={{ width: '100vw', height: '100vh' }}>
    <GiftScene scene={scene} frame={frame} quality={QUALITY[q.get('q') || 'medium']} mode="preview" />
  </Canvas>;
}
createRoot(document.getElementById('root')).render(<App />);
setTimeout(() => { window.done = true; }, Number(q.get('wait') || 2500));
