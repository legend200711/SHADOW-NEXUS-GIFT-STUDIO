# The Gift Creator editor

The editor opens full-screen from **New gift**, from any tile in the Gift Library, or from a Founders gift. Every change is saved automatically. Nothing you upload is ever overwritten.

```
┌ Home · name · save status · undo/redo · Simple|Advanced · Preview · Save · Export · Publish · ⋯ · ⛶ ┐
│ tools │ tool options bar                                                      │ Layers          │
│       │                                                                       │─────────────────│
│       │                      canvas (checkerboard = transparent)              │ Properties │ Style│
│       │                                                        zoom − 36% +   │ Color │ Effects │ Gift │
├───────┴───────────────────────────────────────────────────────────────────────┴─────────────────┤
│ ▶ ■ ⏮ ‹ › ⏭  time · Loop · Speed · Length · FPS · Auto-key · Reduced motion                   ⌄ │
│ Simple: preset cards   /   Advanced: tracks, keyframe diamonds, effect bars, playhead           │
└──────────────────────────────────────────────────────────────────────────────────────────────────┘
```

## Gestures
| | |
|---|---|
| One finger or pen | Uses the current tool. The brush follows pen pressure if **Pen pressure** is on |
| Two fingers | Pinch to zoom, drag to pan. A stroke that has started is cancelled, never half-drawn |
| Double tap (crop) | Applies the crop |
| Keyboard (optional) | `V` move, `T` transform, `M` select, `C` crop, `B` brush, `E` eraser, `U` shapes, `X` text, `G` bucket, `I` picker, `Z` zoom, `H` hand; `Ctrl+Z` / `Ctrl+Shift+Z`, `Ctrl+C/X/V`, `Ctrl+D` duplicate, `Ctrl+G` group, `Delete`, arrows nudge, `Space` play. Full list: ⋯ → Keyboard shortcuts |

## Tools
| Tool | What it does |
|---|---|
| **Selection** | Rectangle or ellipse marquee. Its options select all, deselect, crop the canvas to the selection, copy the selection to a new layer, and erase or fill the selection on paint layers. Brush, eraser and bucket stay inside an active selection |
| **Move** | Tap to select the top layer under your finger (transparent pixels are ignored), then drag to move. Handles scale it, and the round handle rotates it (hold Shift for 15° steps). Snaps to the canvas, guides and other layers. Its options flip, rotate ±90°, center, fit to canvas and reset |
| **Transform** | Handles only, so the layer underneath isn't picked up by mistake |
| **Crop** | **Canvas** mode resizes the artboard. **Layer** mode crops one image without destroying it (the original stays and the crop can be reset). Ratio presets: free, 1:1, 4:3, 16:9, 9:16 |
| **Brush / Eraser** | Size, hardness and opacity, plus pen pressure. Painting on an image creates a new paint layer and leaves the image untouched. To paint directly on an image, use **Convert to paint layer**. The eraser works on paint layers |
| **Shapes** | Rectangle, rounded rectangle, ellipse, polygon, star and line, plus a library of 18 gift shapes (heart, sparkle, bolt, flame, crown, gem, shield, moon, cloud, arrow, bubble, paw, ring, wings, cat, wolf, reaper, skull). Drag to size, or tap for a default size |
| **Text** | Tap to add text or edit existing text. Choose the font (bundled Orbitron and Inter, or Georgia, Impact, Courier New, Trebuchet MS), size, weight, alignment, italic and all caps. Fill, outline, glow and shadow come from the panels |
| **Paint bucket** | Fills the selected layer if you tap inside it, otherwise the layer under your finger. Paint layers get a tolerance flood fill; shapes and text get recolored; an empty spot fills the background |
| **Color picker** | Picks the color from the finished artwork |
| **Zoom / Hand** | Tap to zoom in (switch to zoom out in the options), or pan. **Fit** and **1:1** are in the corner |

## Layers
Image (an uploaded file), Paint (pixels), Shape, Text and Group layers.
- The row buttons hide or show a layer and lock or unlock it. Drag the grip to reorder, or drop a layer onto a group to move it inside. A double tap renames a layer. A ◆ marks a layer that has animation.
- The bottom bar duplicates, groups, ungroups, moves the layer up or down, renames and deletes. **+** adds uploads, an artwork from the library, text, a shape, a paint layer, an empty group, or **layers imported from another project**.
- Copied layers can be pasted into another project opened in the same tab.

## Panels
- **Properties:** opacity, blend mode, position, size, angle (each with a ◆ keyframe button), flip and center. For images and paint layers it adds replace image, **remove background**, convert to paint layer, restore original, original size and clear pixels. Shapes get fill (solid or gradient), outline and corner radius; text gets content and font. With nothing selected it shows the canvas size, background (transparent, color or gradient) and view options (grid, snapping, safe area, guides).
- **Style:** drop shadow, border, outer glow and filters (brightness, contrast, saturation, hue, blur, grayscale, sepia, invert), plus copy, paste and clear style.
- **Color:** primary and secondary color, hex and RGBA, palette, recent colors, apply to the selected layer.
- **Effects:** the gift's effects in order. Turn them on or off, reorder them, edit their parameters, timing, target layer, front or behind placement, blend mode and opacity. Reroll the random seed, duplicate, or **save as a preset**.
- **Gift:** name, description, category, Shadow Coin price, rarity (Common to Exclusive) and status (draft, published or archived). The gift ID is shown. Founders gifts lock the name, price and category.

### Background removal
**Remove background** offers two methods. **Auto (from edges)** clears the color that touches the image edges. **Pick a color** removes the color you tap. You can set the tolerance, soft edge and shrink edge, and you see a live preview on the checkerboard. The result is a new paint layer, and the original upload is kept, so **Restore original** always brings it back.

## Animation
### Simple mode
Tap the preset cards to combine them: overlays stack, with one motion preset at a time.

| Preset | Kind |
|---|---|
| Blue Lightning | Overlay |
| Blue Flames | Overlay |
| Neon Glow | Overlay |
| Magical Particles | Overlay |
| Floating Gift | Motion |
| Energy Explosion | Motion |
| Legendary Entrance | Motion |
| Shadow Reveal | Motion |

An active card shows its colors, speed and intensity. The timeline length sets the duration.

### Advanced mode
- **+ Animate…** on **Whole gift** or on any layer adds a track: position X/Y, scale, rotation, opacity or tint color.
- With a track present, changing that property in Properties (or with the move tool, if **Auto-key** is on) writes a keyframe at the playhead.
- Tap a ◆ to edit its time, value and easing (linear, ease in, ease out, ease in-out, sine, back in, back out, elastic, bounce, step). Drag a ◆ to retime it; it snaps to frames.
- Effect bars show when each effect plays. Drag the bar to move it and drag its edges to trim it.
- Transport: play/pause, stop, previous/next keyframe and frame, loop, speed (0.25× to 3×), length and FPS. The ruler scrubs.
- Switching an animation made in Simple mode to Advanced turns its presets into normal, editable tracks and effects. Switching back asks first.

The animation is deterministic: any frame can be rendered exactly from the project at that time. So the preview, the exports and the Testing Lab all show the same animation.

## Exports (Export button)
| Format | Notes |
|---|---|
| PNG | One frame (choose the time), with transparency |
| Animated GIF | Plays everywhere. 256/128/64 colors (size vs. quality), 1-bit transparency with a soft-edge matte, loops |
| Animated WebP | Full alpha, usually smaller than GIF |
| MP4 | H.264 preview video made with the browser's WebCodecs; if those are unavailable it falls back to WebM recording. MP4 has no transparency |
| Project file | `.snxproj` (zip): `project.json`, `manifest.json`, `assets/originals/*` (your untouched uploads), `assets/derived/*` (edited pixels) and a thumbnail. Import it with Gift Library → Import project |

Options: size (64 px up to 2× the canvas, max 4096), transparent background, frame rate, duration and quality. **Render preview** shows the exact file and its size. **Save to library** keeps it under Artwork → Exports.

## Preloaded templates (Founder's Hologram Series)
- **Hologram Gifts** (sidebar) shows the six hologram gifts with live previews. Tap a card to preview it, then use play/pause and the time slider. *Edit this gift* opens it in the editor. The **Simple** and **Advanced** buttons open it in that animation mode. The layers button on a card opens it in Advanced mode.
- Each hologram is ordinary layers (projector glow and disc, rings, light beam, the translucent figure, its light core and eyes) plus effects (Holographic, Floating particles and the Simple presets), so every property can be edited.
- **Replace artwork:** add an image layer (Upload or drag a picture in), or select an image layer and use *Replace image* in Properties. Hide or delete the vector figure if you like.
- **⋯ → Recolor & glow…** (works for any gift): hue shift with quick swatches, saturation, brightness and glow strength, with a live preview. It changes every color together: layer fills, borders, glows, effect colors and Simple preset colors. Ctrl Z undoes it.
- **Rarity and price** are in the Gift panel. Hologram gifts aren't identity-protected the way the Founders Collection is.
- **Templates are never changed.** The originals live in `shared/holograms.js`. In the ⋯ menu, *Restore original template…* keeps your current design in Version history first, then restores the original artwork and animation (name, price and rarity stay). *New gift from the original template* makes a separate draft. *Duplicate project* also keeps the link to the template, and copies go to Studio Creations.
- Members (who can't manage the catalog) who open a hologram gift get a personal draft copy ("… (my version)"), and the catalog gift stays unchanged.
- The poster images in `client/img/holograms/` are pre-rendered. After changing `shared/holograms.js`, run `node scripts/hologram-thumbnails.cjs` with the studio running. Publishing an edited hologram replaces its catalog thumbnail with a fresh render.

## Saving, versions, recovery
- **Autosave** runs 4 s after you stop editing (you can turn it off in Settings), and also when the app goes to the background. Saves use revisions: if another tab changed the project, nothing is overwritten. You get a "changed elsewhere" notice instead.
- **Versions:** ⋯ → Version history. A version is kept automatically every few minutes, at every publish, and whenever you choose *Save current as version…*. Any version can be previewed and restored.
- **Recovery:** unsaved changes, including paint pixels that haven't been uploaded yet, are copied to the tablet (IndexedDB) every few seconds. If the app closes before they are saved, reopening the project offers to recover them.
- **Never destructive:** uploads are stored once by content hash and never changed. Crops, background removal and painting create new pixels next to the original.

## Performance (Settings)
- **Rendering quality:** Battery saver, Balanced or High. Lower settings draw lighter effects while playing; exports are always full quality.
- **Largest image size:** uploads are scaled down to this size for editing (1024, 2048 or 4096 px). The full original is still stored.
- **Reduced motion:** pauses automatic playback and shows still previews in the effects library.
