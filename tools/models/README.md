# Source of `src/assets/real`

Not part of the app build. These scripts made the modelled furniture, baked
daylight and garden pictures, using Blender's Python module (`bpy` 5.2) and
Pillow. Working files are written beside the scripts, in `app/`.

1. `export.mjs` reads the house from the running dev server into `house.json`
2. `models.py` builds the furniture (shapes are in `furn.py`), `pack.mjs` compresses it
3. `bake.py` works out the daylight on every wall, floor and ceiling
4. `garden_img.py` pictures the garden and room reflections, `hdr.py` balances the latter
5. `prep.py` writes the light atlas and textures

`bake.py` must be run again if walls, doors or windows move. `house.py` renders still images.
