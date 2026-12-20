// Build the static GitHub Pages demo into ./demo (animations + catalog only; no server features).
//   npm run build:pages
// Uses the pristine seeded catalog (in-memory DB), so local Lab edits never leak into the public demo.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { ROOT } from '../server/src/config.js';

const OUT = path.join(ROOT, 'demo');
execFileSync(process.execPath, ['--disable-warning=ExperimentalWarning', path.join(ROOT, 'scripts/export-gift-system.js'), '--fresh', '--out', OUT], { stdio: 'inherit' });

fs.copyFileSync(path.join(ROOT, 'scripts/pages/index.html'), path.join(OUT, 'index.html'));
fs.copyFileSync(path.join(ROOT, 'client/assets/favicon.svg'), path.join(OUT, 'favicon.svg'));
fs.rmSync(path.join(OUT, 'demo.html'), { force: true }); // index.html replaces the plain export demo

// Refresh manifest checksums to match the final file set.
const manifestPath = path.join(OUT, 'manifest.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const files = [];
const walk = (dir) => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory()) walk(p); else if (p !== manifestPath) files.push(p); } };
walk(OUT);
manifest.files = files.sort().map((f) => ({ path: path.relative(OUT, f).split(path.sep).join('/'), sha256: crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex') }));
fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));

// Root entry point for GitHub Pages ("Deploy from a branch: main / root") + disable Jekyll processing.
fs.writeFileSync(path.join(ROOT, '.nojekyll'), '');
fs.writeFileSync(path.join(ROOT, 'index.html'), `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Shadow Nexus Gift Studio</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="refresh" content="0; url=demo/">
<link rel="canonical" href="demo/">
<style>body{background:#04060c;color:#e8f1ff;font:15px system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;margin:0}a{color:#2ee6ff}</style>
</head><body><p>Opening the <a href="demo/">Gift Studio animation demo</a>…</p></body></html>
`);
console.log('GitHub Pages demo built: demo/index.html (+ root index.html redirect, .nojekyll)');
