# 3D Gift Creator Studio: architecture, storage and recovery

The studio at `/` is a 3D holographic gift production lab built with **React 19, Three.js (r187), React Three Fiber 9, drei 10 and zustand 5** and bundled by Vite. The earlier 2D studio still works at **`/classic.html`**. It is used as the *2D artwork editor* (layers, brushes, masks), the *Testing Lab* and *Administration*. Both apps share the same server, database, accounts and asset library.

```
studio3d/                 source of the 3D app (Vite project; `npm run build:app` → client/app)
  src/engine/             rendering: GiftScene.jsx (scene graph, frame loop, bloom), holoMaterial.js (hologram shader),
                          creatures.js (procedural creatures with named parts), evaluate.js (timeline + presets),
                          effects3d.jsx (15 effects), loaders.js (GLB/GLTF, textures, WebGL capability detection),
                          exporters.js (PNG/GIF/WebP/MP4 via the shared encoders; GLB/GLTF with baked animation)
  src/store.js            zustand store: project, undo/redo history, autosave, recovery, selection, layout
  src/ui/                 Workspace (10-step workflow), Viewport, panels (labs), timeline, assets, Library, labs (Preview, Export)
client/app/               built 3D app (committed, so a tablet install needs no build step)
client/classic.html       2D studio entry
shared/scene-schema.js    3D document schema + normalizer (used by the browser and the server)
shared/hologram-presets.js material (8), environment/lighting (7), effect (15) and motion (8) presets
shared/holograms3d.js     the six 3D Founder's Hologram Series scenes
```

## Rendering pipeline

Each animation frame runs in this fixed order (R3F `useFrame` priorities):

| Priority | Step |
|---|---|
| −10 | **Evaluator**: advances the clock, evaluates motion presets and keyframe tracks (`evaluateScene`), simulates entrance/exit, measures the gift's bounds |
| −8 | Camera rig: orbit controls in the editor, or the animated camera in preview and export |
| −5 | Objects apply their evaluated transforms, materials and creature part poses |
| 10 | **Renderer**: UnrealBloom composer (threshold 0.92) or a plain render on low quality |

Timing is deterministic: the same time *t* always gives the same frame. Exports therefore step the timeline frame by frame, with `frameloop='never'` and `advance()`, at the requested resolution. The live view is never captured.

**Quality profiles:** *Low* (no bloom or reflections, DPR 1), *Medium* and *High*. Capability detection picks one on first start; the HUD shows fps, frame time, draw calls and triangles. When WebGL is missing, the app shows a fallback that links to the 2D studio. A lost WebGL context shows a recovery message instead of a frozen screen.

## Documents

A 3D project's document is `{ kind: '3d', scene, width, height, layers: [], meta }`. The `scene` contains:

- `objects[]`: `creature` (procedural: wolf, cat, raven, phoenix, reaper, dragon, with named parts such as `head`, `wingL` or `tail`), `model` (an uploaded GLB/GLTF, with an optional animation clip), `image` (a holographic image from an uploaded picture or a 2D artwork project), `primitive`, `group`. Each object has a transform, visibility, a lock and a `material` (hologram / solid / original).
- `lights[]` (ambient, directional, rim, spot, point), `effects[]`, `environment` (preset, background, fog, floor, bloom), `camera`.
- `timeline`: duration, fps, loop, speed, poster time, `presets[]` (Simple mode), and `tracks[]` (Advanced mode). A track targets `ob_<id>`, `ob_<id>:<part>`, `lt_<id>`, `fx_<id>` or `camera`, with keys `{t, v, ease}`.

`normalizeScene` runs on both sides. It clamps every number, drops unknown types and limits sizes, so a saved document is always renderable. The server also checks that every referenced asset exists.

**2D/3D separation:** the server refuses a save that would turn a 3D project into a 2D document, or the reverse (`project_kind_mismatch`). This means an older client can never flatten a 3D scene. The 2D editor redirects 3D projects to the 3D studio, and 2D projects opened in the 3D studio show a link to the 2D editor. Restoring a version is the only exception: it may change the kind, and the version history keeps both.

## Founder's Hologram Series and legacy concepts

The six gifts each have a distinct creature, material, environment, effects and animation:

| Gift | Price |
|---|---|
| Wolf | 100 |
| Black Cat | 10 |
| Raven | 50 |
| Phoenix | 200 |
| Reaper | 200 |
| Dragon | 500 Shadow Coins |

Earlier databases are upgraded once by the `catalog:holograms-3d-v1` migration:

- The 3D scene becomes the gift's document.
- The previous 2D design and its published 2D document are kept as **versions** of the project.
- The stock thumbnail switches to the 3D render.

The original 2D concept of each gift stays available (*Edit the 2D concept* on the classic Hologram page, or `POST /api/templates/:sku/new {legacy2d:true}`). The **original Founders Collection** keeps its records, prices and protected identity:

| Gift | Price |
|---|---|
| Black Cat | 10 |
| Wolf | 100 |
| Grim Reaper | 200 |
| Shadow Lightning | 25 |
| Blue Flame | 50 |
| STAY LEGENDARY | 300 |

*Make a 3D version* in Collections creates a separate 3D project from any of them and leaves the original untouched.

## Gift universe, catalog and collections

`shared/gift-universe.js` holds the preloaded universe as plain data:
- the ten categories;
- the collections, each with an optional yearly season (`MM-DD` to `MM-DD`, which may wrap the new year);
- 66 gifts. Each gift has its sku (`nx-*`), name, category, collections, seed price and rarity, and a *look*: a built-in model, material colours, accessories, environment, effects, camera and motion presets.

`universeDoc(sku)` turns a look into an ordinary 3D project document. `universe2dDoc(sku)` builds the 2D holographic version: an image hologram projecting the gift's transparent cut-out.

**Models.** The models are procedural and built in code:
- `studio3d/src/engine/props.js`, `props2.js` and `props3.js`, merged with the creatures in `models.js`;
- grouped in the editor's model picker by `CREATURE_GROUPS`;
- two-tone: accent geometry is drawn in the material's accent colour.

**Artwork.** Every gift has two pictures, both rendered from its own scene:
- `client/img/gifts3d/<sku>.webp`: the catalog artwork;
- `client/img/gifts3d/holo/<sku>.webp`: the transparent cut-out.

To re-render them, start the 3D dev server and load `dev-viewer.html?u=<sku>` (add `&cut=1` for the cut-out). The QC test in `tests/universe.test.js` checks that every gift has its own model, a distinct scene and both pictures.

**Database.**
- The gifts table holds each gift's price, name, rarity, availability and status. `collections` and `gift_collections` hold the collections and their membership.
- The `catalog:universe-v1` migration only adds:
  - it renames a category only while it still has its old seed name;
  - it adds Music and Entertainment;
  - it seeds the gifts and collections;
  - it never touches existing gifts, the Founders Collection or the hologram series.
- Adding a collection or gift needs no editor change. Create a collection in **Collections**, or add rows to the data file.

**API.**

| Route | What it does |
| --- | --- |
| `GET /api/lab/collections`, `GET /api/gifts/collections` | List collections |
| `POST /api/lab/collections` | Create a collection |
| `PUT /api/lab/collections/:id` | Edit a collection (`active:false` archives it) |
| `POST /api/lab/collections/:id/gifts {add, remove}` | Add or remove gifts |
| `PUT /api/lab/gifts/:id/collections` | Set a gift's collections |
| `POST /api/lab/gifts/:id/duplicate` | Create a variation |
| `POST /api/templates/:sku/new {legacy2d:true}` | Create the 2D holographic version |
| `GET /api/gifts?collection=…` | Filter the shop by collection |

## Storage

Everything is local. There is no cloud service and no shared configuration with Shadow Nexus Social.

| What | Where (default) | Setting |
|---|---|---|
| Database (accounts, projects, versions, gifts, simulated ledger, presets) | `data/studio.db` (SQLite, WAL) | `STUDIO_DB_PATH` |
| Asset library: original images and **3D models** (never modified), edited copies, thumbnails | `data/assets/` (content-addressed) | `STUDIO_ASSET_DIR`, `ASSET_MAX_MB`, `MODEL_MAX_MB` (40) |
| Legacy uploads | `data/uploads/` | `STUDIO_UPLOAD_DIR` |
| Unsaved edits (crash recovery) and panel layout | the browser's localStorage (`snx3d:recover:<projectId>`, `snx3d:layout`, `snx3d:export-profiles`) | none |

Uploads are validated by their content, not their file name:

- A GLB must have a glTF 2.0 header and the right length.
- A `.gltf` must be glTF 2.0 with its buffers and images embedded. Otherwise the error says to export a single `.glb`.
- The browser also parses a model before uploading it, and rejects files without meshes.

Image edits (crop, resize, rotate, flip, background removal) are saved as **new** assets that link back to the original (`sourceId`).

## Saving, versions and recovery

- **Autosave**: 2.5 s after the last change, with optimistic concurrency (`baseRevision`). A save that conflicts with a newer revision changes nothing and offers *Reload latest*. Your changes stay in the recovery copy.
- **Crash recovery**: every change is written to localStorage first. When you reopen a project that has newer unsaved changes, the studio offers *Restore* or *Discard*.
- **Versions**: saved automatically at intervals and when you *Save a named version*, publish or restore. **Project → Versions** restores any of them; the current state is saved as a version first. *Restore template* brings back a Founder's hologram as originally designed.
- **Project file**: Export → *Project file* (`.snxproj`) packages the document with its images and models. *Import* on another install recreates it.
- **Backups**: `npm run backup` copies the database (a consistent snapshot, safe while running) together with `data/assets` and `data/uploads`, which includes the 3D models. `npm run restore -- <folder>` restores a backup; the current files are first kept as `*.before-restore-<time>`. On Android the backups go to `Download/GiftStudioBackups`.

## Simulated Shadow Coins

Gifting in the Preview Lab and the Testing Lab uses two demo accounts. The server validates every transfer: balance, published gift, idempotency key. It debits the sender and credits **90% to the creator and 10% to the platform** in one transaction. No real money, purchases or payouts exist anywhere in the code.

## Building

```bash
cd studio3d && npm install    # once
npm run build:app             # from the repo root → client/app (commit the result)
cd studio3d && npm run dev    # dev server with hot reload; proxy /api to a running studio
```
