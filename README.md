# Atelier

An immersive, first-person interior painting and decorating studio for the browser.
You walk into a sunlit, gallery-like room and paint, texture and furnish it as if you
were standing inside it.

Built with Vite, React, TypeScript, Three.js, React Three Fiber, Drei,
postprocessing and Zustand. Every texture, sound and environment map is generated
in code. The app makes no network requests at runtime, and all data stays in the
browser's IndexedDB.

## Run

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # type-check and production build into dist/
npm run preview  # serve the production build
```

## Use it on your phone

Atelier is published to GitHub Pages by `.github/workflows/deploy.yml` on every push
to `main` (and to the development branch):

**https://4b4z7d8txh-lgtm.github.io/whitehouse/**

Open that link on your phone and add it to your home screen. On iPhone, open it in
Safari and tap Share, then **Add to Home Screen**. On Android, open it in Chrome and
tap ⋮, then **Install app**. It then opens full-screen like a normal app and works
offline. Rooms are saved on each device separately.

Atelier has one fixed, balanced quality setting. On phones it is lighter
automatically: a lower paint resolution, no ambient-occlusion pass and fewer dust motes.

## Controls

Atelier has two modes, switched with the **Walk / Paint** toggle in the top-right
corner (or **Space** on a keyboard). Walk is for moving around and looking. Paint
adds aiming, the tool dock and decorating.

| | Desktop | Touch |
|---|---|---|
| Look | Click the room to capture the mouse, then move it | Drag one finger: the view follows your finger (drag left to turn right, drag down to look up) |
| Walk | W A S D or arrow keys, Shift to walk faster | Walk mode: two fingers, slide up to go forward and down to go back |
| Act (Paint mode) | Click (hold and drag to paint) | Sweep one finger to paint; tap to fill, place or pick |
| Tools | Tab, or the handle at the bottom | The handle at the bottom |
| Turn (Paint mode) | Mouse | Two-finger drag |
| Brush size | Scroll, or `[` `]` | Pinch (Paint mode) |
| Rotate object | R / Q, or scroll while placing | Inspector buttons |
| Undo / redo | Ctrl/⌘ Z, Ctrl/⌘ Shift Z | ↶ ↷ beside the Tools button |
| Focus mode | F | Settings menu |
| Free the cursor | Esc | — |

**Whole surface:** the first tool, Whole, is the quickest way to recolour a room. Tap a wall,
the floor or any piece of furniture, then tap a colour: the whole surface changes and the
panel closes. For the floor, the panel also offers ready-made floors (oaks, herringbone,
travertine, concrete, terrazzo, marble checker, sisal, zellige). Every change can be undone.

Tool shortcuts: 1 Whole · 2 Brush · 3 Roller · 4 Spray · 5 Fill · 6 Eraser · 7 Texture ·
8 Material · 9 Objects · 0 Move.

## How it works

- **Surfaces.** Each paintable surface (four walls, ceiling, floor, door, door
  frame, window frame, baseboards, cornice, sofa, table, floor lamp, vase and rug)
  is a separate mesh with its own offscreen canvas as its albedo map.
  `src/lib/geometry.ts` merges each object's parts and re-packs every face into a
  non-overlapping UV atlas at a uniform texel density (180 px/m). That keeps a 10 cm
  brush 10 cm wide everywhere. Strokes are clipped to the face they start on, so paint
  never bleeds onto another face or surface.
- **Painting.** `src/systems/PaintingSystem.tsx` raycasts from the screen centre (or
  the touch point), reads the hit UV, and stamps the tool into that surface's canvas.
  Stamps are interpolated along the stroke. The GPU texture is refreshed at most once
  per frame. For undo, each stroke stores only the before and after pixels of the
  area it changed.
- **Textures.** `src/lib/textures.ts` draws seamless tiles in real-world units:
  limewash, plaster, linen, stripes, polka dot, herringbone, oak, travertine, zellige
  and brushed metal. Separate tiling bump maps add plaster, wood or fabric relief.
- **Lighting.** A shadow-casting sun, a rect-area light filling the window, a
  hemisphere light and a bounce light, plus a code-generated environment map made
  from Drei Lightformers. `src/lib/daylight.ts` blends Morning, Afternoon and Evening
  keyframes for the sun, sky, foliage, lamps and dust. Post-processing adds N8AO
  ambient occlusion, bloom, ACES filmic tone mapping, a vignette and fine grain.
- **Persistence.** `src/lib/storage.ts` writes changed surfaces as PNG blobs, and
  writes the objects, lighting, settings and camera pose as JSON, to IndexedDB about
  every 1.5 s. Six gallery slots store full snapshots with thumbnails.

## Project layout

```
src/App.tsx                     canvas, UI layer, restore/autosave wiring
src/scene/Room.tsx              walls, window, door, trim, corridor, exterior, curtains
src/scene/Lighting.tsx          sun, window light, lamps, environment, time of day
src/scene/Furniture.tsx         sofa, table, floor lamp, rug, vase
src/scene/Decor.tsx             11 placeable objects (instanced leaves and books)
src/controls/FirstPersonControls.tsx  pointer lock, walking, collision, touch, intro glide
src/systems/PaintingSystem.tsx  brush, roller, spray, fill, eraser, texture, material
src/systems/PlacementSystem.tsx ghost preview, snapping, carry/move, transform gizmo
src/ui/ToolDock.tsx             tool dock and object catalogue
src/ui/MaterialInspector.tsx    36-colour palette, custom colour, textures, finish, preview sphere
src/ui/Onboarding.tsx           Walk / Look / Decorate first-run cards
src/store/useAtelierStore.ts    Zustand store
src/lib/textures.ts             procedural textures
src/lib/storage.ts              IndexedDB persistence and snapshots
```

## Known limitations

- Paint on furniture uses an automatically packed atlas. Brush strokes stop at the
  edge of each face instead of wrapping around corners.
- Mirrors reflect the generated environment map, not the live room.
- Only three placed lamps cast light at a time (the three nearest you). This fixed
  pool avoids shader recompiles.
- Pointer lock is unavailable in some embedded frames. Atelier then switches to
  right-drag to look and left-click to act.
