// Vector shape library for the Shapes tool and for gift artwork. Shared by browser and server.
// Each shape is an SVG path drawn in its own viewBox; shape layers scale it to the layer box.
// `rule: 'evenodd'` marks shapes whose inner sub-paths are holes.

export const SHAPE_LIBRARY = {
  heart: { label: 'Heart', vb: [100, 100], d: 'M50 90C20 70 4 52 8 32 12 14 34 8 50 28 66 8 88 14 92 32 96 52 80 70 50 90Z' },
  sparkle: { label: 'Sparkle', vb: [100, 100], d: 'M50 0C54 36 64 46 100 50 64 54 54 64 50 100 46 64 36 54 0 50 36 46 46 36 50 0Z' },
  bolt: { label: 'Lightning', vb: [100, 100], d: 'M64 0L18 56H45L31 100L84 38H56L76 0Z' },
  flame: { label: 'Flame', vb: [100, 120], d: 'M52 0C58 22 84 38 86 70 88 98 70 120 50 120 28 120 12 102 14 78 15 62 24 52 30 40 32 54 38 60 44 62 38 40 42 18 52 0Z' },
  crown: { label: 'Crown', vb: [100, 90], d: 'M10 74L4 18 30 44 50 4 70 44 96 18 90 74ZM10 80H90V90H10Z' },
  gem: { label: 'Gem', vb: [100, 90], d: 'M24 0H76L100 30 50 90 0 30Z' },
  shield: { label: 'Shield', vb: [100, 110], d: 'M50 0L94 16V50C94 80 74 98 50 110 26 98 6 80 6 50V16Z' },
  moon: { label: 'Moon', vb: [100, 100], d: 'M66 2A48 48 0 1 0 98 74 40 40 0 1 1 66 2Z' },
  cloud: { label: 'Cloud', vb: [100, 70], d: 'M24 70C8 70 0 58 2 46 4 34 16 30 24 32 26 14 40 4 56 8 68 11 74 20 76 30 90 28 100 40 98 54 96 64 88 70 78 70Z' },
  arrow: { label: 'Arrow', vb: [100, 70], d: 'M0 24H58V0L100 35 58 70V46H0Z' },
  bubble: { label: 'Speech bubble', vb: [100, 90], d: 'M12 0H88Q100 0 100 12V56Q100 68 88 68H42L20 90 24 68H12Q0 68 0 56V12Q0 0 12 0Z' },
  paw: { label: 'Paw', vb: [100, 100], d: 'M50 46C66 46 82 62 82 78 82 92 70 96 60 92 54 90 46 90 40 92 30 96 18 92 18 78 18 62 34 46 50 46ZM20 18A10 13 0 1 1 20.01 18ZM40 4A10 13 0 1 1 40.01 4ZM60 4A10 13 0 1 1 60.01 4ZM80 18A10 13 0 1 1 80.01 18Z' },
  ring: { label: 'Ring', vb: [100, 100], rule: 'evenodd', d: 'M50 0A50 50 0 1 1 49.99 0ZM50 14A36 36 0 1 0 50.01 14Z' },
  wings: { label: 'Wings', vb: [140, 70], d: 'M70 40C60 14 34 2 2 6 14 14 18 22 16 30 26 30 30 36 28 44 38 42 44 48 42 56 54 50 64 52 70 62ZM70 40C80 14 106 2 138 6 126 14 122 22 124 30 114 30 110 36 112 44 102 42 96 48 98 56 86 50 76 52 70 62Z' },
  cat: {
    label: 'Black cat', vb: [100, 120],
    d: 'M36 118C24 106 22 86 28 70 32 60 38 54 42 48 38 42 36 34 38 26L34 4 48 16C52 15 56 15 60 16L72 4 70 26C74 34 72 44 66 50 72 60 76 76 74 94 73 104 70 112 66 118ZM34 116C20 116 8 108 6 96 4 86 10 78 18 80 13 84 12 92 16 98 20 104 28 106 34 104Z',
  },
  catHead: {
    label: 'Cat head', vb: [100, 90],
    d: 'M14 2L36 22C44 19 56 19 64 22L86 2 88 40C94 52 92 66 82 76 72 86 60 90 50 90 40 90 28 86 18 76 8 66 6 52 12 40Z',
  },
  wolf: {
    label: 'Wolf (howling)', vb: [100, 110],
    d: 'M20 110C17 94 20 76 30 60C35 52 40 44 43 36L38 15 50 25C58 18 66 12 76 4L80 7C76 13 72 18 69 22L78 17 74 26C70 32 66 37 63 42C68 48 72 56 72 66L72 110ZM24 108C14 108 4 102 2 90C8 96 16 98 24 97Z',
  },
  wolfHead: {
    label: 'Wolf head', vb: [100, 100],
    d: 'M10 2L32 26C38 24 44 23 50 23 56 23 62 24 68 26L90 2 88 40C94 50 94 62 86 72L64 98H36L14 72C6 62 6 50 12 40Z',
  },
  reaper: {
    label: 'Grim reaper', vb: [100, 120], rule: 'evenodd',
    d: 'M48 6C34 6 26 18 26 32 26 40 28 46 24 56L10 112Q26 104 34 116 42 106 48 116 54 106 62 116 68 104 84 112L70 56C66 46 68 40 68 32 68 18 60 6 48 6ZM48 20C40 20 36 28 36 36 36 44 42 50 48 50 54 50 60 44 60 36 60 28 56 20 48 20Z'
      + 'M84 4H89L74 118H69ZM87 6C72-4 42-2 20 16 42 8 64 10 82 22Z',
  },
  skull: {
    label: 'Skull', vb: [100, 110], rule: 'evenodd',
    d: 'M50 0C24 0 6 18 6 44 6 60 14 72 26 78V96Q26 104 34 104H66Q74 104 74 96V78C86 72 94 60 94 44 94 18 76 0 50 0ZM32 38A11 12 0 1 1 32 62 11 12 0 1 1 32 38ZM68 38A11 12 0 1 1 68 62 11 12 0 1 1 68 38ZM50 64L56 76H44Z',
  },
};

export const SHAPE_NAMES = Object.keys(SHAPE_LIBRARY);

/** Basic geometric shape kinds; everything else is a library path ('path' + preset). */
export const SHAPE_KINDS = ['rect', 'ellipse', 'polygon', 'star', 'line', 'path'];

/** Path data for a regular polygon or star inside a w×h box (centered). */
export function polygonPath(w, h, sides = 6, inner = null, rotation = -90) {
  const pts = [];
  const n = inner ? sides * 2 : sides;
  for (let i = 0; i < n; i++) {
    const a = ((rotation + (360 / n) * i) * Math.PI) / 180;
    const r = inner && i % 2 ? inner : 1;
    pts.push([w / 2 + Math.cos(a) * (w / 2) * r, h / 2 + Math.sin(a) * (h / 2) * r]);
  }
  return `M${pts.map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join('L')}Z`;
}
