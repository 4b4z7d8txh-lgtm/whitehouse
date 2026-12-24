# Atelier

A 3D interior design studio for the browser. You walk through the front door of a
two-storey house and paint, texture and furnish every room as if you were standing
inside it, with models of real furniture, detailed materials and traced daylight.

**The house**

Choose one of four layouts before you go in, seen from above with your furniture in it:

- **Family House:** a kitchen-diner across the back, a separate living room, four bedrooms.
- **Open Plan:** one large space for cooking, eating and sitting, a study, three bedrooms
  and a dressing room.
- **Central Hall:** rooms on both sides of the hall, with a separate dining room and a study;
  four bedrooms.
- **Side Hall:** the stairs run up one side, leaving two wide rooms downstairs; four bedrooms.

All have a cloakroom, a utility room, a family bathroom and an en-suite shower room.

You can change the layout at any time: open the room name at the top left, then **Change the
layout**, or use the settings menu. Furniture, wall colours, floors and brushwork come along.
Each piece goes to the matching room, clear of doors, windows and stairs, and the few that do
not fit go to another room. Change back and everything stands where you left it. A saved
version reopens in the layout it was made in. Undo starts afresh after a change of layout.

Every room starts furnished. The room name at the top left shows where you are; tap it
for the floor plan and jump straight to any room.

Built with Vite, React, TypeScript, Three.js, React Three Fiber, Drei,
postprocessing and Zustand. Models, textures and daylight ship with the app (about
30 MB); sounds are generated in code. The app talks to no other server, and all data
stays in the browser's IndexedDB.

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
automatically: smaller pictures and paint resolution, no ambient-occlusion pass, fewer
lamps at once, and mirrors that show a stored picture of the room.

## Controls

Atelier has three modes, switched with the **Walk / Paint / Furnish** toggle in the
top-right corner (or **Space** for Walk/Paint and **E** for Furnish on a keyboard).
Walk is for moving around and looking. Paint adds aiming, the paint tools and colours.
Furnish opens the furniture catalogue.

**Furnish:** the catalogue has 53 pieces in 103 styles and nine categories — Living (sofas,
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
| Walk | W A S D or arrow keys, Shift to walk faster; walk into the stairs to climb them | Walk mode: the stick at the bottom left, in any direction; push it to the rim to walk faster. Drag with the other hand to look at the same time |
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

- **The plan.** `src/scene/layouts.ts` describes each layout as rooms made of rectangles
  on a 10 cm grid, plus the doors, windows and stairs. `src/scene/plan.ts` generates wall
  faces, skirting, door linings, walking colliders and the "go to room" spots from the
  chosen one. The outer walls, roof and garden are the same for all.
- **Changing the layout.** `src/scene/arrange.ts` moves the furniture: pieces that belong
  together (a bed and its bedside tables, a run of kitchen units) move as one and find a
  free place in the matching room. `src/systems/layout.ts` rebuilds the house and paints it
  again from a note of what each surface was last painted with; rooms are matched by id.
- **Surfaces.** Each room's walls, floor and ceiling are paintable surfaces, as are the
  skirting boards, doors, door frames, window frames, front door, staircase and
  banisters. Each is a separate mesh with its own offscreen canvas as its albedo map.
  `src/lib/geometry.ts` merges each object's parts and re-packs every face into a
  non-overlapping UV atlas at a uniform texel density (112 px/m, 56 on phones). That
  keeps a 10 cm brush 10 cm wide everywhere. Strokes are clipped to the face they start on, so paint
  never bleeds onto another face or surface.
- **Painting.** `src/systems/PaintingSystem.tsx` raycasts from the screen centre (or
  the touch point), reads the hit UV, and stamps the tool into that surface's canvas.
  Stamps are interpolated along the stroke. The GPU texture is refreshed at most once
  per frame. For undo, each stroke stores only the before and after pixels of the
  area it changed.
- **Textures.** `src/lib/textures.ts` lays ready-made tiles in real-world units:
  limewash, plaster, linen, herringbone, oak, travertine, zellige, sisal, terrazzo and
  brushed metal, and draws stripes and polka dots. A tile holds only how the material
  varies, so it takes any paint colour. Relief maps add its bumps and weave.
- **Furniture.** `src/scene/Catalogue.tsx` lists every piece; `src/scene/Pieces.tsx`
  says which model files it is made of. About half the styles are models of real
  products; the fitted kitchen, bathroom, appliances and most wall pieces were modelled
  for the app. Colours are applied only to the parts that would be dyed or painted. Placed
  pieces are plain data (kind, style, colour, pose, size), so they save,
  undo and redo like everything else. If a model fails to load, a simpler drawn version
  takes its place. `src/scene/defaults.ts` furnishes the house on first visit and after a
  reset.
- **Lighting.** Daylight was traced once, ahead of time, for every wall, floor and
  ceiling and for points in the air of each room. `src/lib/roomlight.ts` recombines it for
  any hour, tints the bounced light with the colours the rooms are painted, and adapts to
  the colour of the daylight as the eye does, so white paint looks white. On top of
  that come a shadow-casting sun, lamps that light only the room they are in, and
  reflections taken from each room itself. `src/lib/daylight.ts` blends Morning, Afternoon
  and Evening keyframes. Post-processing adds N8AO ambient occlusion, bloom and a
  photographic tone curve that keeps a paint colour close to its swatch
  (`src/scene/Grade.tsx`).
- **Persistence.** `src/lib/storage.ts` writes changed surfaces as PNG blobs, and
  writes the furniture, lighting, settings and camera pose as JSON, to IndexedDB about
  every 1.5 s. Six gallery slots store full snapshots with thumbnails. Saves from the
  earlier single-room version are not reopened.

## Project layout

```
src/App.tsx                     canvas, UI layer, restore/autosave wiring
src/scene/layouts.ts            the four layouts: rooms, doors, windows, stairs
src/scene/plan.ts               walls, colliders and openings made from a layout
src/scene/arrange.ts            finds a place for the furniture in another layout
src/systems/layout.ts           changes the layout and carries the paint across
src/scene/House.tsx             walls, floors, ceilings, doors, windows, stairs, exterior
src/scene/mouldings.ts          skirting, architrave, panel and banister profiles
src/scene/Fittings.tsx          door handles, hinges, window catches, switches, sockets
src/scene/Garden.tsx            the garden and sky outside
src/scene/Catalogue.tsx         the furniture catalogue, with the simpler drawn versions
src/scene/Pieces.tsx            the realistic models, mirrors, rugs and prints
src/scene/materials.ts          wood, fabric, metal, glass, stone and lampshades
src/scene/defaults.ts           how the house is furnished at first
src/scene/Lighting.tsx          sun, lamps, time of day
src/scene/Grade.tsx             exposure and tone curve
src/controls/FirstPersonControls.tsx  pointer lock, walking, collision, touch, intro glide
src/systems/PaintingSystem.tsx  brush, roller, spray, fill, eraser, texture, material
src/systems/PlacementSystem.tsx ghost preview, wall snapping, carry/move, transform gizmo
src/ui/TopBar.tsx               room, light, saved versions, export, settings, modes
src/ui/ToolDock.tsx             paint tools and the furniture catalogue
src/ui/ObjectInspector.tsx      move, turn, resize, restyle, recolour, remove furniture
src/ui/SurfacePanel.tsx         recolour a whole wall, floor or ceiling
src/ui/RoomFinder.tsx           current room and "go to room"
src/ui/FloorPlan.tsx            the floor plan
src/ui/LayoutPicker.tsx         choosing a layout
src/ui/MaterialInspector.tsx    colour palette, custom colour, textures, finish
src/ui/MaterialBall.tsx         the material preview
src/ui/Onboarding.tsx           Walk / Look / Decorate first-run cards
src/store/useAtelierStore.ts    Zustand store
src/lib/assets.ts               loads models, textures and light
src/lib/roomlight.ts            daylight, room reflections and lamps
src/lib/textures.ts             material tiles and drawn patterns
src/lib/storage.ts              IndexedDB persistence and snapshots
tools/studio/                   the scripts that made the models, textures and light
```

**Changing the plan:** the walls, doors and colliders follow `layouts.ts` at once, but the
traced daylight does not. Run the light scripts again for that layout afterwards (`tools/studio/README.md`).

## Known limitations

- Paint on furniture uses an automatically packed atlas. Brush strokes stop at the
  edge of each face instead of wrapping around corners.
- A mirror shows the live room when you are within 5 m of it on a computer. Further
  away, and on phones, it shows a stored picture of the room.
- Doors stand open and cannot be closed. You cannot walk outside the house.
- Only eight lamps cast light at a time (the nearest ones), or five on phones. This
  fixed pool avoids shader recompiles.
- Pointer lock is unavailable in some embedded frames. Atelier then switches to
  right-drag to look and left-click to act.

## Credits

- Furniture models for about half the styles, and the photographs some textures were made
  from, come from [Amazon Berkeley Objects](https://amazon-berkeley-objects.s3.amazonaws.com/index.html),
  licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Credit for the
  data, images and 3D models: Amazon.com. Credit for building the dataset, archives and
  benchmark sets: Matthieu Guillaumin, Thomas Dideriksen, Kenan Deng and Himanshu Arora
  (Amazon.com), Jasmine Collins and Jitendra Malik (UC Berkeley). The models and textures
  were resized, simplified and recoloured for this app; Amazon does not endorse it. The
  walnut in the app icon is one of these photographs too.
- Icons: [Lucide](https://lucide.dev), ISC licence. Typeface:
  [Hanken Grotesk](https://github.com/marcologous/hanken-grotesk), SIL Open Font License.
