# Source of the pictures, models and light

Not part of the app build. These scripts made everything in `src/assets` except
`src/assets/real`, using Blender's Python module (`bpy` 5.3), numpy, scipy, Pillow and
embreex, and for the `.mjs` files `playwright`, `sharp`, `meshoptimizer` and
`@gltf-transform`. Working files are written beside the scripts and are not committed.

**Light** (`light/`). Run this again whenever walls, doors, windows or stairs move in
`src/scene/layouts.ts`, for each layout that changed: the app keeps the old light until then.

1. For a new layout, `node blank.mjs <layout>` first writes stand-in light so the app can start
2. `node export.mjs <layout>` reads the house from the running dev server into `shell.json`
3. `light.py`, then `gather.py`, trace the sky and the sun at three times of day
4. `finish.py` writes the picture for walls, floors and ceilings, and light in the air for furniture
5. `match.py` makes furniture and trim agree with the wall beside them
6. Save `light_a.png` and `light_b.png` as lossless WebP in `src/assets/light/<layout>`, with `light.json` and `probes.bin`

`contact.py` works out the shade each piece throws on the floor.

**Textures** (`tex/`). `tex.py` makes the tileable surfaces, `deco.py` the prints and rugs.
Relief pictures (`-n`) are grey, with their three channels stacked one above the other;
`reliefs.json` holds how much steeper than real each one is stored.

**Icon** (`icon/`). `icon.py` joins the A from three boards cut out of a photograph of real
walnut (its address is in the script) and lights it from the top left; `sizes.py` cuts
every size from it, and the mark in the app. Give new icons new file names, because phones
remember an icon by its address.

**Garden** (`grove/`). `panorama.py` pictures the garden all the way round, with trees
from `trees.py`; `encode.py` saves it for the app.

**Furniture.** `tooling/abo.mjs` fits, simplifies and compresses models from the Amazon
Berkeley Objects collection (ids are in `abo.config.mjs`; credits are in the main README).
`own/cloth.py` drops a duvet on the double and king beds and `own/dress.py` adds the
creases, the turned-down band and the throw; `own/build.py` models the remaining pieces,
this bedding included, and `tooling/own.mjs` packs them. `own/clearance.py` checks that no
part of a bed shows through its bedding.
`pipe/shop.py` takes the catalogue photographs.
