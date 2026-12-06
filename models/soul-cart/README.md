# Reliquary of the Vanquished — 3D model

An editable low-poly model exported from the game's authored skeletal horse and funeral-cart geometry. This is a real mesh asset. The detailed concept illustration remains a separate art reference.

## Files

- `reliquary.glb`: self-contained glTF 2.0 model, about 2.3 MB, with materials, eight boss-head families and a 1.2-second walk/rolling animation.
- `reliquary-obj.zip`: static OBJ and its matching MTL together. The uncompressed files are also included.
- `preview.html`: a self-contained interactive 3D viewer. Open it in a browser; drag to orbit, scroll to zoom, play the walk, inspect wireframe or swap trophy heads. It requires WebGL 2 and makes no network requests. Its head selections affect the preview only.
- `preview.png` / `wireframe.png`: captures from the actual 3D viewer.
- `manifest.json`: dimensions convention, mesh counts and animation details.
- `validation.json`: independent Khronos glTF validation report, with zero errors and warnings.

## Model structure

- 23,988 triangles and 20,047 vertices across all ten meshes, including the five alternate trophies hidden by default.
- Separate `Horse` and `Cart` meshes, with named material groups and 16 editable PBR materials.
- Three named head sockets, initially carrying Abomination, Plague Mother and Gravelord.
- Five additional trophy meshes under `Alternate_Trophies`. That parent has zero scale to keep them hidden in the default scene. To equip another trophy in an editor, move it out of that parent and attach it to a head socket with its local transform reset.
- Metres, Y-up, facing +X. Fifty original authored game units become one metre.
- Vertex patina and emissive soul materials. There are no external textures or linked dependencies in the GLB.

The procession loop uses three morph targets on the horse and cart. It is not a bone/skinned rig. The OBJ is the static initial pose and includes the three mounted heads. Geometry is assembled from intersecting parts, suitable for editing and game use; it is not a watertight print mesh.

These exports do not change the browser game's renderer. The game continues to use its existing compact directional sprites.

## Rebuild and validate

From the repository root, with the sprite baker's Python dependencies (`numpy`, `Pillow`):

```
python tools/baker/export_soul_cart.py
```

The exporter also rebuilds the offline viewer from `tools/baker/soul_cart_viewer.html`. It requires no Blender installation or image-generation service.

For independent validation and the browser preview checks, install Playwright as used by the other project tests, then install the local validator and run:

```
npm install --prefix tools/baker/.bin/model-tools --no-package-lock --no-audit --no-fund gltf-validator
node tests/soul-cart-model.cjs
```

Set `PLAYTEST_CHROMIUM` if using an existing Chromium installation. Local validator dependencies remain in the ignored `.bin` directory.
