# Phase 0 audit: before the 3D rebuild

The backup of the code is the branch `claude/backup-pre-3d-rebuild` (local tag `pre-3d-rebuild`, commit 5ccb1c1). Before you update the tablet, back up its data: `npm run backup` copies the database and every uploaded asset.

## What existed

| Area | Where | State |
|---|---|---|
| Server | `server/` (Express, `node:sqlite`) | Solid. Auth and roles, device lock, catalog, gifting, wallet, simulated earnings (90/10), projects with revisions and versions, content-addressed assets, test lab, migrations, backup and restore |
| 2D editor | `client/studio/*` (vanilla JS) | Works. Layers, 12 tools, undo/redo, autosave and recovery, Simple and Advanced timeline, 14 canvas effects, PNG/GIF/WebP/MP4/.snxproj export |
| Studio pages | `client/js/views/*` | Home, Gift Library, Hologram Gifts, Artwork, Effects, Testing Lab, Settings, Admin |
| Shared model | `shared/project-schema.js`, `animation-eval.js`, `effect-defs.js` | The 2D gift document, keyframe evaluation and easing (independent of rendering) |
| Gift records | DB seed and migrations | 6 original Founders gifts (Black Cat 10, Wolf 100, Grim Reaper 200, Shadow Lightning 25, Blue Flame 50, STAY LEGENDARY 300), 6 hologram gifts (2D), 39+ catalog gifts |
| Tests | `tests/*` | 85 passing (API, persistence, device lock, studio, Playwright E2E) |

## Problems for the new purpose
1. **There is no 3D at all.** Everything is drawn with Canvas 2D. The "hologram" gifts are flat vector silhouettes, and there's no model import (GLB/GLTF), no camera, lights or materials.
2. **The interface is a dashboard of pages** (social-app structure) rather than one production workspace. Creative tools live in one page among many.
3. **The vanilla-JS UI** has no component model. Building the panel-heavy 3D workspace on string templates would be fragile.
4. **The asset store accepts images only.**
5. **The Testing Lab is a page in the main app**, not a separate preview environment.

## Reused as is
- The whole server, with extensions: projects store 3D scene documents, and assets accept GLB/GLTF.
- `shared/animation-eval.js` easing and keyframe sampling. The 3D timeline uses the same key format.
- The simulated coin system and test-lab API (two demo accounts, 90/10 split, notifications, transactions).
- The 2D editor becomes the **holographic image workflow** for uploaded 2D artwork. It's still available, and its documents can be placed into 3D scenes as hologram image panels.
- The export encoders (GIF, WebP, MP4) in `client/studio/export.js` are reused by the 3D export center.

## Rebuilt
- The interface: a new React + Three.js (React Three Fiber) application in `studio3d/`, built into `client/app/` and served at `/`. The old page shell moves to `/classic.html`, so every 2D tool keeps working.
- The production workflow: library → 10-step workspace → preview lab → export center.

## Not deleted
No gift record, artwork file, asset or project is deleted. The 2D hologram documents are kept as project versions when the hologram gifts are upgraded to 3D.
