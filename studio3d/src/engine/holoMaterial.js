// Holographic materials. A hologram mesh is drawn in two passes that share its geometry:
//   1) a "body" MeshPhysicalMaterial: translucent, emissive, with real reflection / roughness / metalness
//   2) an additive "energy" ShaderMaterial: fresnel edges, animated scanlines, flicker, vertex distortion
// Both support skinned and morphed meshes, so rigged GLB creatures animate correctly.
import * as THREE from 'three';

const vertex = /* glsl */`
  #include <common>
  #include <morphtarget_pars_vertex>
  #include <skinning_pars_vertex>
  uniform float uTime;
  uniform float uDistort;
  varying vec3 vN;
  varying vec3 vV;
  varying vec3 vW;
  varying float vH;
  #ifdef HOLO_MAP
  varying vec2 vUvH;
  #endif
  void main() {
    #ifdef HOLO_MAP
    vUvH = uv;
    #endif
    #include <beginnormal_vertex>
    #include <morphnormal_vertex>
    #include <skinbase_vertex>
    #include <skinnormal_vertex>
    #include <defaultnormal_vertex>
    #include <begin_vertex>
    #include <morphtarget_vertex>
    #include <skinning_vertex>
    vec4 wp0 = modelMatrix * vec4(transformed, 1.0);
    float wob = sin(wp0.y * 9.0 + uTime * 5.3) * 0.6 + sin(wp0.y * 23.0 - uTime * 11.0) * 0.4;
    float glitch = step(0.985, fract(sin(floor(uTime * 7.0) * 12.9898 + floor(wp0.y * 14.0) * 78.233) * 43758.5453));
    transformed += normalize(objectNormal) * uDistort * 0.018 * wob;
    transformed.x += uDistort * glitch * 0.06;
    #include <project_vertex>
    vN = normalize(transformedNormal);
    vV = -mvPosition.xyz;
    vec4 wp = modelMatrix * vec4(transformed, 1.0);
    vW = wp.xyz;
    vH = position.y;
  }`;

const fragment = /* glsl */`
  uniform vec3 uColor;
  uniform vec3 uAccent;
  uniform float uTime;
  uniform float uOpacity;
  uniform float uEdge;
  uniform float uEdgePower;
  uniform float uScan;
  uniform float uScanDensity;
  uniform float uGlow;
  uniform float uFlicker;
  uniform float uFade;
  uniform sampler2D uMap;
  uniform float uUseMap;
  varying vec3 vN;
  varying vec3 vV;
  varying vec3 vW;
  varying float vH;
  #ifdef HOLO_MAP
  varying vec2 vUvH;
  #endif
  float hash(float n) { return fract(sin(n) * 43758.5453123); }
  void main() {
    vec3 n = normalize(vN);
    if (!gl_FrontFacing) n = -n;
    float fres = pow(1.0 - clamp(abs(dot(n, normalize(vV))), 0.0, 1.0), uEdgePower);
    float lines = smoothstep(0.35, 0.5, abs(fract(vW.y * uScanDensity * 0.1 - uTime * 0.6) - 0.5));
    float band = smoothstep(0.0, 0.08, 0.08 - abs(fract(vW.y * 0.35 - uTime * 0.22) - 0.5));
    float flick = 1.0 - uFlicker * 0.55 * step(0.82, hash(floor(uTime * 18.0)));
    vec3 col = mix(uAccent, uColor, 0.35 + 0.65 * fres);
    float a = (fres * uEdge) * 0.8 + uScan * (0.18 * lines + 0.9 * band) + uOpacity * 0.12;
    col += vec3(1.0) * fres * uEdge * 0.12 + uColor * band * uScan * 1.5;
    #ifdef HOLO_MAP
    vec4 tex = texture2D(uMap, vUvH);
    // image holograms: the picture's own colors tinted by the hologram color, masked by its alpha
    float lum = dot(tex.rgb, vec3(0.299, 0.587, 0.114));
    col = mix(tex.rgb, uColor * (0.4 + lum * 1.2), 0.55) + uColor * fres * uEdge * 0.4;
    a = tex.a * (0.55 + uOpacity * 0.6 + uScan * (0.25 * lines + 0.8 * band));
    #endif
    a *= flick * uFade;
    gl_FragColor = vec4(col * uGlow * a, a);
  }`;

/** Additive holographic energy layer. With a texture it becomes an image hologram (alpha-masked). */
export function makeEnergyMaterial(map = null) {
  return new THREE.ShaderMaterial({
    defines: map ? { HOLO_MAP: '' } : {},
    uniforms: {
      uColor: { value: new THREE.Color('#2ee6ff') }, uAccent: { value: new THREE.Color('#1f6bff') }, uTime: { value: 0 },
      uOpacity: { value: 0.3 }, uEdge: { value: 1.6 }, uEdgePower: { value: 2.2 }, uScan: { value: 0.4 }, uScanDensity: { value: 70 },
      uGlow: { value: 1 }, uFlicker: { value: 0.1 }, uDistort: { value: 0.1 }, uFade: { value: 1 }, uMap: { value: map }, uUseMap: { value: map ? 1 : 0 },
    },
    vertexShader: vertex, fragmentShader: fragment,
    // the body pass writes depth first, so only the outer surface glows (no clutter from overlapping parts)
    transparent: true, depthWrite: false, depthFunc: THREE.LessEqualDepth, blending: THREE.AdditiveBlending, side: map ? THREE.DoubleSide : THREE.FrontSide,
  });
}

/** Translucent physically-based body layer. */
export function makeBodyMaterial() {
  return new THREE.MeshPhysicalMaterial({ transparent: true, depthWrite: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1, roughness: 0.35, metalness: 0.2, transmission: 0, envMapIntensity: 0.6 });
}

const tmp = new THREE.Color();
/** Apply material params (from the scene document) + animated overrides to a body/energy pair. */
export function applyHoloParams(body, energy, p, { time = 0, fade = 1, glowMul = 1, colorOverride = null } = {}) {
  const c = colorOverride ?? p.color;
  if (body) {
    body.color.set(c).lerp(tmp.set(p.accent), 0.35);
    body.emissive.set(c);
    body.emissiveIntensity = p.emission * 0.35 * glowMul;
    body.opacity = Math.min(1, p.opacity * fade);
    body.roughness = p.roughness;
    body.metalness = p.metalness;
    body.envMapIntensity = p.reflection;
    body.wireframe = false;
    body.visible = body.opacity > 0.003;
  }
  if (energy) {
    const u = energy.uniforms;
    u.uColor.value.set(c); u.uAccent.value.set(p.accent); u.uTime.value = time / 1000;
    u.uOpacity.value = p.opacity; u.uEdge.value = p.edge; u.uEdgePower.value = p.edgePower; u.uScan.value = p.scanlines; u.uScanDensity.value = p.scanDensity;
    u.uGlow.value = Math.max(0, p.glow * glowMul); u.uFlicker.value = p.flicker; u.uDistort.value = p.distortion; u.uFade.value = fade;
  }
}

/** Wireframe overlay material (subtle grid lines over the body). */
export function makeWireMaterial() {
  return new THREE.MeshBasicMaterial({ wireframe: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.1 });
}

/**
 * Turn every mesh under `root` into a hologram: keeps the original material (for "original"/"solid" modes)
 * and adds body/energy/wire passes. Returns a controller to update params per frame and to dispose.
 */
export function holographize(root, { map = null } = {}) {
  const entries = [];
  root.traverse((o) => {
    if (!o.isMesh || o.userData.holoPass) return;
    entries.push({ mesh: o, original: o.material });
  });
  const mkSet = () => ({ body: makeBodyMaterial(), energy: makeEnergyMaterial(map), wire: makeWireMaterial(), solid: new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.2, side: THREE.DoubleSide }) });
  const shared = mkSet();
  // meshes tagged tint:'accent' (two-tone props) get a second set drawn in the accent colour
  const two = entries.some((e) => e.mesh.userData.tint === 'accent') ? mkSet() : null;
  const setOf = (e) => (two && e.mesh.userData.tint === 'accent' ? two : shared);
  if (map) { shared.body.map = map; shared.body.alphaTest = 0.04; shared.body.depthWrite = false; }
  for (const e of entries) {
    const mk = (mat, tag) => {
      const m = e.mesh.isSkinnedMesh ? new THREE.SkinnedMesh(e.mesh.geometry, mat) : new THREE.Mesh(e.mesh.geometry, mat);
      if (e.mesh.isSkinnedMesh) m.bind(e.mesh.skeleton, e.mesh.bindMatrix);
      m.userData.holoPass = tag;
      m.renderOrder = tag === 'energy' ? 3 : 2;
      e.mesh.renderOrder = 1;
      m.frustumCulled = e.mesh.frustumCulled;
      return m;
    };
    e.energy = mk(setOf(e).energy, 'energy');
    e.wire = mk(setOf(e).wire, 'wire');
    e.mesh.add(e.energy, e.wire);
    // skinned passes must not inherit the parent's transform twice
    if (e.mesh.isSkinnedMesh) { e.energy.matrixAutoUpdate = false; e.wire.matrixAutoUpdate = false; }
  }
  let mode = null;
  return {
    meshes: entries.map((e) => e.mesh),
    update(p, opts = {}) {
      if (p.mode !== mode) {
        mode = p.mode;
        for (const e of entries) {
          const st = setOf(e);
          e.mesh.material = mode === 'hologram' ? st.body : mode === 'solid' ? st.solid : e.original;
          e.mesh.castShadow = mode !== 'hologram';
          e.energy.visible = mode === 'hologram';
        }
      }
      const fade = opts.fade ?? 1;
      if (mode === 'hologram') {
        applyHoloParams(shared.body, shared.energy, p, opts);
        shared.wire.color.set(opts.colorOverride ?? p.color);
        shared.wire.opacity = p.wireframe * 0.16 * fade;
        if (two) { const q = { ...p, color: p.accent, accent: p.color, opacity: Math.min(1, p.opacity + 0.12) }; applyHoloParams(two.body, two.energy, q, { ...opts, colorOverride: null }); two.wire.color.set(p.accent); two.wire.opacity = shared.wire.opacity; }
        for (const e of entries) e.wire.visible = p.wireframe > 0.01;
      } else {
        for (const e of entries) e.wire.visible = false;
        if (mode === 'solid' && two) { two.solid.color.set(p.accent); two.solid.emissive.set(p.accent); two.solid.emissiveIntensity = p.emission * 0.2 * (opts.glowMul ?? 1); two.solid.roughness = p.roughness; two.solid.metalness = p.metalness; two.solid.envMapIntensity = p.reflection; two.solid.transparent = fade < 1; two.solid.opacity = fade; }
        if (mode === 'solid') { shared.solid.color.set(opts.colorOverride ?? p.color); shared.solid.emissive.set(p.color); shared.solid.emissiveIntensity = p.emission * 0.2 * (opts.glowMul ?? 1); shared.solid.roughness = p.roughness; shared.solid.metalness = p.metalness; shared.solid.envMapIntensity = p.reflection; shared.solid.transparent = fade < 1; shared.solid.opacity = fade; }
        else for (const e of entries) { const ms = Array.isArray(e.original) ? e.original : [e.original]; for (const m of ms) { if (!m) continue; m.transparent = m.transparent || fade < 1; if (m.userData.baseOpacity == null) m.userData.baseOpacity = m.opacity; m.opacity = m.userData.baseOpacity * fade; } }
      }
    },
    setMap(tex) { shared.body.map = tex; shared.body.alphaMap = null; shared.body.needsUpdate = true; },
    dispose() {
      for (const e of entries) { e.mesh.remove(e.energy, e.wire); e.mesh.material = e.original; }
      Object.values(shared).forEach((m) => m.dispose());
      if (two) Object.values(two).forEach((m) => m.dispose());
    },
  };
}
