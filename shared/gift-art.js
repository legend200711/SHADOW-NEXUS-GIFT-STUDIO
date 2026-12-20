// Procedural, resolution-independent gift artwork (SVG). Shared by server and browser.
// A gift's art spec: { icon, primary, secondary, glow, frame, background, sparkles }
import { RARITY_META } from './rarity.js';

const P = 'url(#gP)';   // primary gradient fill
const S = 'url(#gS)';   // secondary gradient fill

const petals = (n, rx, ry, cy, fill, extra = '') =>
  Array.from({ length: n }, (_, i) => `<ellipse cx="50" cy="${cy}" rx="${rx}" ry="${ry}" fill="${fill}" ${extra} transform="rotate(${(360 / n) * i} 50 50)"/>`).join('');

export const ICONS = {
  heart: () => `<path d="M50 80C22 61 17 40 30 30c10-8 20-2 20 7 0-9 10-15 20-7 13 10 8 31-20 50z" fill="${P}"/><path d="M36 36c-5 3-6 9-4 14" stroke="#fff" stroke-opacity=".55" stroke-width="3" fill="none" stroke-linecap="round"/>`,
  twinHearts: () => `<path d="M40 74C18 59 14 42 24 34c8-6 16-2 16 6 0-8 8-12 16-6 10 8 6 25-16 40z" fill="${S}" transform="translate(-4 -6) rotate(-12 40 54)"/><path d="M58 80C36 65 32 48 42 40c8-6 16-2 16 6 0-8 8-12 16-6 10 8 6 25-16 40z" fill="${P}"/>`,
  sparkleHeart: () => `${ICONS.heart()}<path d="M70 22l3 8 8 3-8 3-3 8-3-8-8-3 8-3z" fill="#fff"/>`,
  star: () => `<path d="M50 18l9.4 19 21 3-15.2 14.8 3.6 20.9L50 65.8 31.2 75.7l3.6-20.9L19.6 40l21-3z" fill="${P}" stroke="${'#fff'}" stroke-opacity=".4" stroke-width="1.5"/>`,
  bolt: () => `<path d="M58 14L28 56h20l-8 32 34-46H53z" fill="${P}" stroke="#fff" stroke-opacity=".6" stroke-width="1.5" stroke-linejoin="round"/>`,
  stormOrb: () => `<circle cx="50" cy="50" r="27" fill="${S}" opacity=".9"/><circle cx="50" cy="50" r="27" fill="none" stroke="#fff" stroke-opacity=".35"/><path d="M54 28L40 52h10l-5 20 16-26H51z" fill="${P}"/>`,
  flower: () => `${petals(6, 9, 16, 32, P)}<circle cx="50" cy="50" r="9" fill="${S}"/>`,
  rose: () => `<path d="M50 62v22" stroke="#2fbf71" stroke-width="3"/><path d="M50 74c-8-2-14 2-16 8 8 1 13-2 16-8z" fill="#2fbf71"/><circle cx="50" cy="44" r="20" fill="${P}"/><path d="M50 30c8 0 13 6 12 13-1 6-7 9-12 8-5-1-7-6-4-9 3-3 7 0 6 3" stroke="#fff" stroke-opacity=".55" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M33 40c-2 10 5 20 17 20s19-9 17-20" stroke="${'#000'}" stroke-opacity=".2" stroke-width="2" fill="none"/>`,
  tulip: () => `<path d="M50 60v24" stroke="#2fbf71" stroke-width="3"/><path d="M50 78c6-8 14-10 18-9-2 7-9 11-18 9z" fill="#2fbf71"/><path d="M34 30l8 10 8-14 8 14 8-10v18c0 10-7 16-16 16s-16-6-16-16z" fill="${P}"/>`,
  lotus: () => `${petals(8, 7, 18, 34, S, 'opacity=".75"')}${petals(5, 6, 13, 38, P)}<circle cx="50" cy="50" r="6" fill="#fff" opacity=".85"/>`,
  crown: () => `<path d="M22 68l5-36 13 16 10-22 10 22 13-16 5 36z" fill="${P}" stroke="#fff" stroke-opacity=".5" stroke-width="1.5" stroke-linejoin="round"/><rect x="22" y="66" width="56" height="9" rx="2" fill="${S}"/><circle cx="50" cy="56" r="4" fill="#fff"/><circle cx="36" cy="60" r="3" fill="#fff" opacity=".8"/><circle cx="64" cy="60" r="3" fill="#fff" opacity=".8"/>`,
  gem: () => `<path d="M30 36h40l10 12-30 34-30-34z" fill="${P}"/><path d="M30 36l8 12h24l8-12M20 48h60M38 48l12 34 12-34" stroke="#fff" stroke-opacity=".5" stroke-width="1.5" fill="none"/>`,
  scepter: () => `<rect x="47" y="40" width="6" height="44" rx="3" fill="${S}"/><circle cx="50" cy="30" r="12" fill="${P}"/><path d="M38 42h24" stroke="${'#fff'}" stroke-opacity=".6" stroke-width="3" stroke-linecap="round"/><circle cx="46" cy="26" r="3" fill="#fff" opacity=".8"/>`,
  chalice: () => `<path d="M30 24h40c0 18-8 30-20 30S30 42 30 24z" fill="${P}"/><rect x="47" y="54" width="6" height="16" fill="${S}"/><rect x="36" y="70" width="28" height="8" rx="3" fill="${S}"/><path d="M36 30c2 8 6 14 12 16" stroke="#fff" stroke-opacity=".5" stroke-width="2.5" fill="none" stroke-linecap="round"/>`,
  cake: () => `<rect x="26" y="56" width="48" height="22" rx="4" fill="${P}"/><rect x="32" y="40" width="36" height="18" rx="4" fill="${S}"/><path d="M26 62c6 5 10-3 16 2s10-3 16 2 10-3 16 2" stroke="#fff" stroke-opacity=".7" stroke-width="3" fill="none"/><rect x="48" y="28" width="4" height="12" fill="#fff"/><path d="M50 16c4 5 4 9 0 11-4-2-4-6 0-11z" fill="#ffd84a"/>`,
  balloon: () => `<path d="M50 70c-2 6 2 10-1 18" stroke="#fff" stroke-opacity=".7" stroke-width="1.5" fill="none"/><ellipse cx="38" cy="40" rx="14" ry="17" fill="${S}"/><ellipse cx="58" cy="44" rx="16" ry="20" fill="${P}"/><path d="M52 34c-3 2-4 6-3 10" stroke="#fff" stroke-opacity=".6" stroke-width="2.5" fill="none" stroke-linecap="round"/>`,
  giftbox: () => `<rect x="24" y="44" width="52" height="36" rx="3" fill="${P}"/><rect x="20" y="34" width="60" height="13" rx="3" fill="${S}"/><rect x="46" y="34" width="8" height="46" fill="#fff" opacity=".85"/><path d="M50 34c-10-14-24-10-18-2 3 4 12 3 18 2zm0 0c10-14 24-10 18-2-3 4-12 3-18 2z" fill="#fff" opacity=".9"/>`,
  moon: () => `<path d="M62 18a32 32 0 1 0 18 46A26 26 0 0 1 62 18z" fill="${P}"/><circle cx="40" cy="50" r="4" fill="#000" opacity=".18"/><circle cx="50" cy="66" r="3" fill="#000" opacity=".18"/>`,
  flame: () => `<path d="M50 14c6 14 22 22 22 42a22 22 0 0 1-44 0c0-10 6-16 10-20 0 8 4 12 8 12-4-12 0-24 4-34z" fill="${P}"/><path d="M50 50c4 6 10 9 10 17a10 10 0 0 1-20 0c0-6 6-10 10-17z" fill="#fff" opacity=".8"/>`,
  snowflake: () => `<g stroke="${P}" stroke-width="5" stroke-linecap="round">${[0, 60, 120].map((a) => `<path d="M50 20v60M50 30l-8-8M50 30l8-8M50 70l-8 8M50 70l8 8" transform="rotate(${a} 50 50)"/>`).join('')}</g><circle cx="50" cy="50" r="5" fill="#fff"/>`,
  tree: () => `<path d="M50 14L28 44h10L24 62h14L22 78h56L62 62h14L62 44h10z" fill="${P}"/><rect x="45" y="78" width="10" height="8" fill="#8a5a2b"/><circle cx="44" cy="44" r="3" fill="#ffd84a"/><circle cx="58" cy="58" r="3" fill="#ff4d6d"/><circle cx="40" cy="68" r="3" fill="#2ee6ff"/><path d="M50 8l2 5 5 1-4 3 1 5-4-3-4 3 1-5-4-3 5-1z" fill="#ffd84a"/>`,
  pumpkin: () => `<rect x="47" y="20" width="6" height="12" rx="2" fill="#2fbf71"/><ellipse cx="38" cy="54" rx="16" ry="22" fill="${S}"/><ellipse cx="62" cy="54" rx="16" ry="22" fill="${S}"/><ellipse cx="50" cy="54" rx="16" ry="24" fill="${P}"/><path d="M40 50l5-5 5 5zM50 50l5-5 5 5zM40 62c6 5 14 5 20 0" fill="#1a0e00" stroke="#1a0e00" stroke-width="2"/>`,
  cat: () => `<path d="M28 34l4-18 14 12M72 34l-4-18-14 12" fill="${P}"/><circle cx="50" cy="52" r="26" fill="${P}"/><ellipse cx="40" cy="50" rx="4" ry="6" fill="${S}"/><ellipse cx="60" cy="50" rx="4" ry="6" fill="${S}"/><path d="M46 60l4 4 4-4M30 62l-12 2M30 66l-12 6M70 62l12 2M70 66l12 6" stroke="#fff" stroke-opacity=".7" stroke-width="1.5" fill="none"/>`,
  wolf: () => `<path d="M24 26l12 14 14-6 14 6 12-14-2 30-10 16-14 10-14-10-10-16z" fill="${P}"/><path d="M50 34v48M36 54l8 4M64 54l-8 4" stroke="#000" stroke-opacity=".25" stroke-width="2"/><path d="M36 50l9 3M64 50l-9 3" stroke="${'#fff'}" stroke-width="3" stroke-linecap="round"/><circle cx="40" cy="51" r="2.5" fill="${S}"/><circle cx="60" cy="51" r="2.5" fill="${S}"/><path d="M45 70l5 5 5-5z" fill="#0b0f1a"/>`,
  fox: () => `<path d="M20 24l18 16h24l18-16-4 28-26 30-26-30z" fill="${P}"/><path d="M30 52l20 30 20-30-20 8z" fill="#fff" opacity=".85"/><circle cx="40" cy="48" r="3" fill="#0b0f1a"/><circle cx="60" cy="48" r="3" fill="#0b0f1a"/><path d="M47 76l3 4 3-4z" fill="#0b0f1a"/>`,
  owl: () => `<path d="M26 30l8 8h32l8-8v34c0 12-11 20-24 20S26 76 26 64z" fill="${P}"/><circle cx="40" cy="48" r="9" fill="#fff"/><circle cx="60" cy="48" r="9" fill="#fff"/><circle cx="40" cy="48" r="4.5" fill="${S}"/><circle cx="60" cy="48" r="4.5" fill="${S}"/><path d="M46 58l4 6 4-6z" fill="#ffb02e"/><path d="M34 70c5 3 11 4 16 4s11-1 16-4" stroke="#fff" stroke-opacity=".4" stroke-width="2" fill="none"/>`,
  butterfly: () => `<path d="M50 50C40 26 18 22 20 40c1 10 14 14 30 10zM50 50c10-24 32-28 30-10-1 10-14 14-30 10z" fill="${P}"/><path d="M50 52c-10 4-24 10-20 22 4 8 16 0 20-22zm0 0c10 4 24 10 20 22-4 8-16 0-20-22z" fill="${S}"/><rect x="48" y="34" width="4" height="40" rx="2" fill="#0b0f1a"/>`,
  phoenix: () => `<path d="M50 30c-14-14-34-10-38 4 10-4 18 0 22 8-10 0-16 6-16 14 8-6 18-6 24 0z" fill="${P}"/><path d="M50 30c14-14 34-10 38 4-10-4-18 0-22 8 10 0 16 6 16 14-8-6-18-6-24 0z" fill="${P}"/><path d="M50 26c6 6 6 20 0 30-6-10-6-24 0-30zM50 56c4 10 12 16 8 28-4-6-8-6-8-6s-4 0-8 6c-4-12 4-18 8-28z" fill="${S}"/><circle cx="50" cy="24" r="5" fill="${S}"/>`,
  dragon: () => `<path d="M18 86c-4-12 0-22 8-28l10 8c-6 4-9 10-8 18z" fill="${S}"/><path d="M22 60c4-12 14-20 28-21l14-6 18 6-8 6 10 6-14 5c-8 10-22 16-38 16z" fill="${P}"/><path d="M44 40l-8-24 16 20zM56 36l2-24 8 21z" fill="${S}"/><path d="M28 50l-6-6 9 1zM34 44l-4-8 8 4z" fill="${S}" opacity=".9"/><path d="M68 56l-3 5-3-4-3 5-3-4" stroke="#fff" stroke-width="1.6" fill="none" stroke-linejoin="round"/><path d="M58 42l10 1-3 4z" fill="#fff"/><circle cx="64" cy="44" r="1.6" fill="#05060b"/><circle cx="80" cy="44" r="1.2" fill="#05060b"/><path d="M30 62c8 2 18 0 26-6" stroke="#fff" stroke-opacity=".35" stroke-width="2" fill="none"/>`,
  lion: () => `${Array.from({ length: 14 }, (_, i) => `<path d="M50 50L46 18h8z" fill="${S}" transform="rotate(${(360 / 14) * i} 50 50)"/>`).join('')}<circle cx="50" cy="52" r="20" fill="${P}"/><circle cx="43" cy="48" r="2.5" fill="#0b0f1a"/><circle cx="57" cy="48" r="2.5" fill="#0b0f1a"/><path d="M46 58l4 4 4-4z" fill="#0b0f1a"/>`,
  unicornHorn: () => `<path d="M50 12l9 60H41z" fill="${P}"/><path d="M43 62l14-4M44 50l12-4M46 38l9-3M47 27l6-2" stroke="#fff" stroke-opacity=".7" stroke-width="2"/><ellipse cx="50" cy="76" rx="16" ry="6" fill="${S}"/>`,
  paw: () => `<ellipse cx="50" cy="62" rx="16" ry="14" fill="${P}"/>${[[30, 42], [42, 30], [58, 30], [70, 42]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="7" ry="9" fill="${P}"/>`).join('')}`,
  eye: () => `<path d="M14 50c10-16 22-24 36-24s26 8 36 24c-10 16-22 24-36 24S24 66 14 50z" fill="${S}"/><circle cx="50" cy="50" r="15" fill="${P}"/><ellipse cx="50" cy="50" rx="4" ry="12" fill="#05060b"/><circle cx="55" cy="44" r="3" fill="#fff"/>`,
  mask: () => `<path d="M16 38c10-8 24-6 34 0 10-6 24-8 34 0 0 18-10 30-22 30-6 0-10-6-12-10-2 4-6 10-12 10-12 0-22-12-22-30z" fill="${P}"/><path d="M28 46c4-4 10-4 14 0-4 4-10 4-14 0zM58 46c4-4 10-4 14 0-4 4-10 4-14 0z" fill="#05060b"/>`,
  raven: () => `<path d="M18 60c14-4 22-14 30-30 4-8 14-10 20-4l12 2-10 6c2 18-10 32-30 34l-6 12-4-12z" fill="${P}"/><circle cx="64" cy="32" r="2.5" fill="${S}"/><path d="M30 62c10 0 20-6 26-16" stroke="#fff" stroke-opacity=".25" stroke-width="2" fill="none"/>`,
  orb: () => `<circle cx="50" cy="50" r="28" fill="${P}"/><circle cx="50" cy="50" r="28" fill="url(#gShine)"/><path d="M30 56c10 8 30 8 40 0" stroke="${'#fff'}" stroke-opacity=".3" stroke-width="2" fill="none"/>`,
  sword: () => `<path d="M50 12l6 8v42h-12V20z" fill="${P}"/><rect x="34" y="62" width="32" height="6" rx="3" fill="${S}"/><rect x="46" y="68" width="8" height="14" rx="2" fill="${S}"/><circle cx="50" cy="86" r="4" fill="${P}"/><path d="M50 18v42" stroke="#fff" stroke-opacity=".6" stroke-width="1.5"/>`,
  shield: () => `<path d="M50 14l30 10v22c0 20-14 34-30 40-16-6-30-20-30-40V24z" fill="${P}"/><path d="M50 22l22 8v16c0 14-10 26-22 31z" fill="${S}" opacity=".7"/><path d="M53 32L42 52h8l-4 14 12-20h-8z" fill="#fff" opacity=".9"/>`,
  question: () => `<path d="M38 36c0-8 6-14 13-14 8 0 13 6 13 12 0 10-12 11-12 22" stroke="${P}" stroke-width="8" fill="none" stroke-linecap="round"/><circle cx="52" cy="74" r="5.5" fill="${P}"/>`,
  crystalBall: () => `<circle cx="50" cy="44" r="24" fill="${P}"/><circle cx="50" cy="44" r="24" fill="url(#gShine)"/><path d="M30 74h40l-6-8H36z" fill="${S}"/><rect x="26" y="74" width="48" height="7" rx="3" fill="${S}"/><text x="50" y="52" text-anchor="middle" font-family="Georgia,serif" font-size="22" font-weight="700" fill="#fff" fill-opacity=".85">?</text>`,
  clover: () => `${[0, 90, 180, 270].map((a) => `<path d="M50 50c-14-4-18-20-8-24 6-2 8 4 8 4s2-6 8-4c10 4 6 20-8 24z" fill="${P}" transform="rotate(${a} 50 50)"/>`).join('')}<path d="M50 50c4 10 4 20 10 30" stroke="#2fbf71" stroke-width="3" fill="none"/>`,
  feather: () => `<path d="M72 16C46 20 30 40 28 74l6-4c2-16 10-30 22-40-8 12-14 24-16 38 18-6 30-26 32-52z" fill="${P}"/><path d="M28 84l40-62" stroke="#fff" stroke-opacity=".5" stroke-width="1.5"/>`,
};

export const ICON_NAMES = Object.keys(ICONS);
export const FRAMES = ['circle', 'hex', 'diamond', 'shield', 'none'];

const FRAME_PATHS = {
  circle: '<circle cx="50" cy="50" r="44"/>',
  hex: '<path d="M50 5l39 22.5v45L50 95 11 72.5v-45z"/>',
  diamond: '<path d="M50 4l46 46-46 46L4 50z"/>',
  shield: '<path d="M50 4l40 12v30c0 26-18 42-40 50C28 88 10 72 10 46V16z"/>',
  none: '',
};

const esc = (s) => String(s).replace(/[^#a-zA-Z0-9(),.%\s-]/g, '');

export const DEFAULT_ART = { icon: 'giftbox', primary: '#2ee6ff', secondary: '#39ff88', glow: '#2ee6ff', frame: 'circle', background: '#0a1020', sparkles: true };

export function normalizeArt(spec = {}) {
  const out = { ...DEFAULT_ART, ...spec };
  if (!ICONS[out.icon]) out.icon = DEFAULT_ART.icon;
  if (!FRAMES.includes(out.frame)) out.frame = 'circle';
  for (const k of ['primary', 'secondary', 'glow', 'background']) if (!/^#[0-9a-fA-F]{3,8}$/.test(out[k])) out[k] = DEFAULT_ART[k];
  out.sparkles = !!out.sparkles;
  return out;
}

export function renderGiftSVG(rawSpec, { rarity = 'common', size = 256 } = {}) {
  const spec = normalizeArt(rawSpec);
  const r = RARITY_META[rarity] ?? RARITY_META.common;
  const frame = FRAME_PATHS[spec.frame];
  const sparkles = spec.sparkles
    ? [[18, 20, 2.2], [82, 24, 1.6], [80, 80, 2], [22, 78, 1.4], [50, 8, 1.2], [92, 52, 1.1]]
        .map(([x, y, s]) => `<path d="M${x} ${y - 3 * s}l${s} ${2 * s} ${2 * s} ${s}-${2 * s} ${s}-${s} ${2 * s}-${s}-${2 * s}-${2 * s}-${s} ${2 * s}-${s}z" fill="#fff" opacity=".85"/>`).join('')
    : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="${size}" height="${size}">
<defs>
<radialGradient id="gBg" cx="50%" cy="42%" r="60%"><stop offset="0" stop-color="${esc(spec.glow)}" stop-opacity=".55"/><stop offset=".55" stop-color="${esc(spec.background)}" stop-opacity=".95"/><stop offset="1" stop-color="#03040a"/></radialGradient>
<linearGradient id="gP" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${esc(spec.primary)}"/><stop offset="1" stop-color="${esc(spec.secondary)}"/></linearGradient>
<linearGradient id="gS" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${esc(spec.secondary)}"/><stop offset="1" stop-color="${esc(spec.primary)}" stop-opacity=".8"/></linearGradient>
<radialGradient id="gShine" cx="35%" cy="30%" r="50%"><stop offset="0" stop-color="#fff" stop-opacity=".7"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
<linearGradient id="gRim" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${r.glow}"/><stop offset=".5" stop-color="${r.color}"/><stop offset="1" stop-color="${r.glow}"/></linearGradient>
<filter id="gGlow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="2.4" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
<filter id="gSoft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="5"/></filter>
</defs>
${frame ? `<g fill="url(#gBg)" stroke="url(#gRim)" stroke-width="2.5">${frame}</g>` : ''}
<circle cx="50" cy="52" r="24" fill="${esc(spec.glow)}" opacity=".45" filter="url(#gSoft)"/>
<g filter="url(#gGlow)">${ICONS[spec.icon]()}</g>
${sparkles}
${frame ? `<g fill="none" stroke="#fff" stroke-opacity=".18" stroke-width="1" transform="translate(50 50) scale(.9) translate(-50 -50)">${frame}</g>` : ''}
</svg>`;
}
