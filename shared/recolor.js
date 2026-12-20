// Recolor & glow: shift every color in a gift document (layer fills, strokes, glows, shadows, tints,
// effect colors and Simple preset colors) and scale glow strength. Pure and deterministic, so the
// editor preview, the saved document and the tests all agree.

const HEX = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i;

function hexToHsl(h) {
  const n = parseInt(h, 16);
  const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  if (mx === mn) return [0, 0, l];
  const d = mx - mn, s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  const hue = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [hue * 60, s, l];
}
function hslToHex(h, s, l) {
  const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = (n) => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1)))).toString(16).padStart(2, '0');
  return `#${f(0)}${f(8)}${f(4)}`;
}
const clamp01 = (v) => Math.max(0, Math.min(1, v));

/** Shift one hex color. hue in degrees, saturation and lightness as -1…1 offsets (multiplicative toward 0 or 1). */
export function shiftColor(c, { hue = 0, saturation = 0, lightness = 0 } = {}) {
  const m = typeof c === 'string' && c.match(HEX);
  if (!m) return c;
  let [h, s, l] = hexToHsl(m[1]);
  if (s < 0.04 && saturation <= 0) { // greys and white stay neutral unless saturation is raised
    l = lightness >= 0 ? l + (1 - l) * lightness : l * (1 + lightness);
    return hslToHex(0, 0, clamp01(l)) + (m[2] ?? '');
  }
  h = (((h + hue) % 360) + 360) % 360;
  s = clamp01(saturation >= 0 ? s + (1 - s) * saturation : s * (1 + saturation));
  l = clamp01(lightness >= 0 ? l + (1 - l) * lightness : l * (1 + lightness));
  return hslToHex(h, s, l) + (m[2] ?? '');
}

function walk(v, fn) {
  if (Array.isArray(v)) return v.map((x) => walk(x, fn));
  if (v && typeof v === 'object') { const o = {}; for (const [k, x] of Object.entries(v)) o[k] = walk(x, fn); return o; }
  return typeof v === 'string' && HEX.test(v) ? fn(v) : v;
}

/**
 * Returns a recolored copy of the document.
 * opts: { hue, saturation, lightness, glow (multiplier for glow size and strength, 1 = unchanged), background (also recolor the canvas background) }
 */
export function recolorDoc(doc, { hue = 0, saturation = 0, lightness = 0, glow = 1, background = false } = {}) {
  const shift = (c) => shiftColor(c, { hue, saturation, lightness });
  const out = { ...doc, layers: walk(doc.layers, shift), animation: walk(doc.animation, shift), background: background ? walk(doc.background, shift) : doc.background };
  const g = Math.max(0, Math.min(4, Number(glow) || 0));
  if (g !== 1) {
    const scale = (layers) => layers.forEach((l) => {
      const gl = l.style?.glow;
      if (gl) { gl.size = Math.min(200, Math.round(gl.size * g * 10) / 10); gl.strength = Math.min(4, Math.round(gl.strength * g * 100) / 100); }
      if (l.children) scale(l.children);
    });
    scale(out.layers);
    out.animation.effects.forEach((fx) => { if (typeof fx.params?.intensity === 'number') fx.params.intensity = Math.min(2, Math.round(fx.params.intensity * g * 100) / 100); });
  }
  return out;
}
