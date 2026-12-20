// The built-in 3D model library: the original creatures plus every built-in gift model.
// buildCreature(kind) returns { root, parts, motion(t, amount) } for any of them.
import { CREATURE_BUILDERS } from './creatures.js';
import { PROP_BUILDERS_A } from './props.js';
import { PROP_BUILDERS_B } from './props2.js';
import { PROP_BUILDERS_C } from './props3.js';
import { PROP_BUILDERS_D } from './props4.js';

export const MODEL_BUILDERS = { ...CREATURE_BUILDERS, ...PROP_BUILDERS_A, ...PROP_BUILDERS_B, ...PROP_BUILDERS_C, ...PROP_BUILDERS_D };

const cache = new Map();
export function buildCreature(kind) {
  const [build, motionFn] = MODEL_BUILDERS[kind] ?? MODEL_BUILDERS.wolf;
  if (!cache.has(kind)) cache.set(kind, build());
  const src = cache.get(kind).root;
  const root = src.clone(true); // geometries are shared, materials cloned below
  const parts = {};
  root.traverse((o) => {
    if (o.userData.part) { parts[o.userData.part] = o; o.userData.rest = o.rotation.clone(); o.userData.restPos = o.position.clone(); }
    if (o.isMesh) o.material = o.material.clone();
  });
  // motions may scale or lift parts: start every frame from the rest pose
  const reset = () => { for (const p of Object.values(parts)) { p.scale.set(1, 1, 1); p.position.copy(p.userData.restPos); } };
  return { root, parts, motion: (t, amount = 1) => { reset(); motionFn(parts, t, amount); } };
}
