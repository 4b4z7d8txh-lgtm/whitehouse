# My Little Decorator

A child-friendly app for painting and decorating a white dollhouse room. It is built for a 10-year-old artist.

## Run it

```bash
npm install
npm run dev      # then open the address Vite prints (usually http://localhost:5173)
npm run build    # production build in dist/
npm run preview  # serve the production build
```

## What's inside

- **3 rooms**: Bedroom, Living Room and Kitchen. Every wall, the ceiling, the floor, the door, the window and each piece of furniture is a separate paintable surface.
- **8 tools**: Brush, Roller, Spray, Bucket, Eraser, Patterns (texture brush), Stickers and Move.
- **24 colours** and **3 brush sizes**.
- **9 patterns**: stripes, polka dots, stars, hearts, clouds, bricks, wood, tiles and glitter. The Bucket can also fill with any pattern.
- **16 stickers and decorations**: pictures, posters, plants, cushions, rugs, lamps, balloons, fairy lights, plus stars, hearts, a rainbow and more. Each one takes the chosen colour and can be moved, resized, flipped, recoloured, brought to the front or removed.
- **Undo/redo** for each room, and **Start again** with a gentle confirmation.
- **Saves automatically**, **downloads a PNG**, and has a **My Gallery** of saved snapshots.
- **Read-aloud** labels using the browser's own speech voices (turned off by default).
- A **Grown-ups corner** behind the small gear button, with "Reset everything" protected by a times-table question.

## Privacy

There are no accounts, ads, analytics or external links, and the app makes no network requests. The font is bundled with the app, and all artwork is drawn with code. Rooms and gallery pictures are stored only in this browser (IndexedDB). Small preferences are kept in localStorage.

## Code map

| File | Purpose |
| --- | --- |
| `src/App.tsx` | App shell, state, saving, undo/redo, export, dialogs |
| `src/components/RoomCanvas.tsx` | Canvas layers, pointer and touch painting, sticker drag and resize |
| `src/components/Toolbar.tsx` | Tools, sizes, patterns, colours |
| `src/components/StickerTray.tsx` | Sticker and decoration picker |
| `src/components/Gallery.tsx` | Gallery strip and gallery viewer |
| `src/hooks/useHistory.ts` | Undo/redo stacks (one per room) |
| `src/lib/painter.ts` | Painting engine: per-surface masks so paint never spills |
| `src/lib/rooms.ts` | Room artwork as paintable regions |
| `src/lib/textures.ts` | Procedural pattern tiles |
| `src/lib/stickers.tsx` | Sticker and decoration SVG art |
| `src/lib/storage.ts` | IndexedDB and localStorage helpers |
