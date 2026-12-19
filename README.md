# Atelier

An immersive, first-person house painting and furnishing studio for the browser.
You walk through the front door of a two-storey house and paint, texture and furnish
every room as if you were standing inside it.

**The house**

- Ground floor: entrance hall with the staircase, cloakroom, open-plan kitchen-diner,
  living room and utility room.
- First floor: landing, four bedrooms (the main bedroom has an en-suite shower room)
  and a family bathroom.

Every room starts furnished. The room name at the top left shows where you are; tap it
to jump straight to any room.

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

Atelier has three modes, switched with the **Walk / Paint / Furnish** toggle in the
top-right corner (or **Space** for Walk/Paint and **E** for Furnish on a keyboard).
Walk is for moving around and looking. Paint adds aiming, the paint tools and colours.
Furnish opens the furniture catalogue.

**Furnish:** the catalogue has about fifty pieces in nine categories — Living (sofas,
corner sofa, armchairs, coffee and side tables, TV and TV unit, fireplace, footstool),
Dining (tables, chairs, bar stools, bench), Kitchen (base, sink and cooker units, fridge
freezer, larder, island, wall cupboards, cooker hood, washing machine and tumble dryer),
Bedroom (single, double and king beds, bedside tables, wardrobes, chests of drawers,
dressing table), Bathroom (toilet, basins, bath, showers, towel radiator, radiator),
Office (desk, chair), Storage (bookcase, sideboard, console, shoe bench, coat stand,
shelf), Lighting (pendants, table and floor lamps) and Decor (art, mirrors, clock,
curtains, plants, vases, cushions, rugs). Pick a piece and tap a floor, wall, ceiling or
table to place it; large pieces back up against the nearest wall. Choose **Select** and
tap any piece — including the ones the house came with — to move it, turn it, resize it,
change its style or colour, duplicate it or remove it. In Paint mode the Whole and Fill
tools also recolour furniture in one tap.

| | Desktop | Touch |
|---|---|---|
| Look | Click the room to capture the mouse, then move it | Drag one finger: the view follows your finger (drag left to turn right, drag down to look up) |
| Walk | W A S D or arrow keys, Shift to walk faster; walk into the stairs to climb them | Walk mode: two fingers, slide up to go forward and down to go back |
| Go to a room | The room name at the top left | The room name at the top left |
| Act (Paint / Furnish) | Click (hold and drag to paint) | Sweep one finger to paint; tap to fill, place or pick |
| Tools | Tab, or the handle at the bottom | The handle at the bottom |
| Turn (Paint mode) | Mouse | Two-finger drag |
| Brush size | Scroll, or `[` `]` | Pinch (Paint mode) |
| Rotate furniture | R / Q, or scroll while placing | Inspector buttons |
| Remove furniture | Delete | Inspector button |
| Undo / redo | Ctrl/⌘ Z, Ctrl/⌘ Shift Z | ↶ ↷ beside the Tools button |
| Focus mode | F | Settings menu |
| Free the cursor | Esc | — |

**Whole surface:** the first tool, Whole, is the quickest way to recolour a room. Tap a wall,
the floor or any piece of furniture, then tap a colour: the whole surface changes and the
panel closes. For the floor, the panel also offers ready-made floors (oaks, herringbone,
travertine, concrete, terrazzo, marble checker, sisal, zellige). Every change can be undone.

Tool shortcuts: 1 Whole · 2 Brush · 3 Roller · 4 Spray · 5 Fill · 6 Eraser · 7 Texture ·
8 Material · 0 Select furniture.

## How it works

- **The plan.** `src/scene/plan.ts` describes both floors as rooms made of rectangles
  on a 10 cm grid, plus the doors, windows and stairs. Wall faces, skirting, door
  linings, walking colliders and the "go to room" spots are all generated from it, so
  changing the layout means editing that one file.
- **Surfaces.** Each room's walls, floor and ceiling are paintable surfaces, as are the
  skirting boards, doors, door frames, window frames, front door, staircase and
  banisters. Each is a separate mesh with its own offscreen canvas as its albedo map.
  `src/lib/geometry.ts` merges each object's parts and re-packs every face into a
  non-overlapping UV atlas at a uniform texel density (96 px/m, 56 on phones). That
  keeps a 10 cm brush 10 cm wide everywhere. Strokes are clipped to the face they start on, so paint
  never bleeds onto another face or surface.
- **Painting.** `src/systems/PaintingSystem.tsx` raycasts from the screen centre (or
  the touch point), reads the hit UV, and stamps the tool into that surface's canvas.
  Stamps are interpolated along the stroke. The GPU texture is refreshed at most once
  per frame. For undo, each stroke stores only the before and after pixels of the
  area it changed.
- **Textures.** `src/lib/textures.ts` draws seamless tiles in real-world units:
  limewash, plaster, linen, stripes, polka dot, herringbone, oak, travertine, zellige
  and brushed metal. Separate tiling bump maps add plaster, wood or fabric relief.
- **Furniture.** `src/scene/Catalogue.tsx` builds every piece from simple shapes and
  procedural materials. Placed pieces are plain data (kind, style, colour, pose, size),
  so they save, undo and redo like everything else. `src/scene/defaults.ts` furnishes
  the house on first visit and after a reset.
- **Lighting.** A shadow-casting sun that shines in through the windows, a hemisphere
  light and a code-generated environment map made from Drei Lightformers. The shadow
  map is only redrawn when furniture moves or the time of day changes.
  `src/lib/daylight.ts` blends Morning, Afternoon and Evening keyframes for the sun,
  sky, foliage and lamps. Post-processing adds N8AO
  ambient occlusion, bloom, ACES filmic tone mapping, a vignette and fine grain.
- **Persistence.** `src/lib/storage.ts` writes changed surfaces as PNG blobs, and
  writes the furniture, lighting, settings and camera pose as JSON, to IndexedDB about
  every 1.5 s. Six gallery slots store full snapshots with thumbnails. Saves from the
  earlier single-room version are not reopened.

## Project layout

```
src/App.tsx                     canvas, UI layer, restore/autosave wiring
src/scene/plan.ts               the house plan: rooms, doors, windows, stairs, colliders
src/scene/House.tsx             walls, floors, ceilings, doors, windows, stairs, exterior
src/scene/Catalogue.tsx         the furniture catalogue and its models
src/scene/defaults.ts           how the house is furnished at first
src/scene/Lighting.tsx          sun, lamps, environment, time of day
src/controls/FirstPersonControls.tsx  pointer lock, walking, collision, touch, intro glide
src/systems/PaintingSystem.tsx  brush, roller, spray, fill, eraser, texture, material
src/systems/PlacementSystem.tsx ghost preview, wall snapping, carry/move, transform gizmo
src/ui/ToolDock.tsx             paint tools and the furniture catalogue
src/ui/ObjectInspector.tsx      move, turn, resize, restyle, recolour, remove furniture
src/ui/RoomFinder.tsx           current room and "go to room"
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
- Doors stand open and cannot be closed. You cannot walk outside the house.
- Only four lamps cast light at a time (the four nearest you). This fixed
  pool avoids shader recompiles.
- Pointer lock is unavailable in some embedded frames. Atelier then switches to
  right-drag to look and left-click to act.
