# Reliquary of the Vanquished — 3D model

An editable detailed model exported from the same refined skeletal horse and funeral-cart geometry used to bake the game sprites. The detailed concept illustration remains a separate art reference.

## Files

- `reliquary.glb`: self-contained glTF 2.0 model, about 11.3 MB, with embedded weathered surface textures, eight boss-head families and a 1.2-second walk/rolling animation.
- `reliquary-obj.zip`: static OBJ, matching MTL and all albedo textures together. The uncompressed files are also included.
- `preview.html`: a self-contained interactive 3D viewer. Open it in a browser; drag to orbit, scroll to zoom, play the walk, inspect wireframe or swap trophy heads. It requires WebGL 2 and makes no network requests. Its head selections affect the preview only.
- `preview.png` / `wireframe.png`: captures from the actual 3D viewer.
- `manifest.json`: dimensions convention, mesh counts and animation details.
- `validation.json`: independent Khronos glTF validation report, with zero errors and warnings.

## Model structure

- 111,156 triangles and 98,626 vertices across all ten meshes, including the five alternate trophies hidden by default. This detailed editing/export model is not loaded by the browser game.
- Separate `Horse` and `Cart` meshes, with named material groups and 16 editable PBR materials.
- Three named head sockets, initially carrying Abomination, Plague Mother and Gravelord.
- Five additional trophy meshes under `Alternate_Trophies`. That parent has zero scale to keep them hidden in the default scene. To equip another trophy in an editor, move it out of that parent and attach it to a head socket with its local transform reset.
- Metres, Y-up, facing +X. Fifty original authored game units become one metre.
- Vertex patina, UV-mapped aged bone, tarnished metal, woven cloth and emissive soul materials. All 16 albedo maps are embedded in the GLB, with separate PNG copies for OBJ editing.

The procession loop uses three morph targets on the horse and cart. It is not a bone/skinned rig. The OBJ is the static initial pose and includes the three mounted heads. Geometry is assembled from intersecting parts, suitable for editing and game use; it is not a watertight print mesh.

`tools/baker/soul_cart_detail.py` is the shared sculpt: anatomical horse ribs and jointed legs, recessed eye sockets and mandibles, individual chain links, curved wheelwork, torn mourning cloth, rib-crown frame and rising soul strands. `soul_cart.py` bakes it for the game; `export_soul_cart.py` exports that same geometry. The game draws compact directional sprites rather than the GLB.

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
