# Necromancer Defense: Godot visual prototype

A small native 3D scene for assessing the look and hardware cost of a possible Godot version. It includes the Ossuary Siege Tower, Bonebreaker Assault Tank, mounted crews, a movable necromancer, marching undead, cannon fire, soul blast and resurrection. The browser game is unchanged.

## Refined tank inspection

**TANK-LITE.cmd** and **TANK-FULL.cmd** open the tank. **SKELETON-LITE.cmd** and **SKELETON-FULL.cmd** open the upgraded warrior directly. Drag to orbit, scroll to zoom, press **1–3** for vehicle angles, **4** for the close tank view, or **5** for the skeleton view. **Space** stops/starts animation, **M** drives the vehicle with tread marks, **F** shows recoil, **C** toggles crew, **A** turns the camera, and **B** loads the battle courtyard. Esc closes it.

![Actual native Godot render of the refined tank](previews/tank-refined.png)

The tank has been rebuilt in Blender with continuous curved ribs and horns, thick curved bone plates, recessed eye sockets, a lower iron hull, UV-mapped worn materials, an actual hollow cannon, 96 animated track shoes and 12 wheels. A shared albedo atlas, normal/roughness/metallic maps and vertex-baked cavity shading supply the surface detail. `tools/bonebreaker.blend` is the editable source with packed textures; `tools/build_tank.py` reproduces the geometry. This is the actual `assets/assault_tank.glb` used by the courtyard, not a separate illustration or a higher-quality offline-only substitute.

The repeated track geometry is batched by `tank-visuals.gd` in both scenes. See [PERFORMANCE.md](PERFORMANCE.md) for measured viewer and battle frame rates, renderer differences and validation. Full-quality screenshots and the 30 FPS movie are native captures; fixed-frame movie playback is not a live frame-rate measurement.

The latest art pass seats broad overlapping bone plates against the iron hull, replaces the long beak with a continuous voxel-sculpted beast skull, adds plated treads and fenders, and uses a darker faceted reactor, muzzle filaments and common death crests. Smoother ivory replaces the earlier stone-like surface. This remains a game-art interpretation rather than an exact reproduction of every painted detail.

The skeletons themselves are upgraded: anatomical skulls and mandibles, paired ribs and lower-leg bones, fingers, heel/tarsal bones, layered pauldrons, purple mantles and waist cloth, convex shields and posed spears/swords. Four guard poses are used aboard the tank. The common `assets/skeleton.glb` uses the same design with a 17-joint rig and walking cycle, so ground skeletons and raised units use the upgrade too. `tools/bonebreaker-crew.blend` contains the editable source. The tower and mages retain their earlier artwork.

The hands now have wrist bones, metacarpals, segmented fingers, knuckles and opposing thumbs wrapped around the actual handles. Spears have grained shafts, socket bands and diamond-section heads; swords have fullers, honed edges, wrapped hilts, guards and connected pommels. Shields have solid oak backing and anchored rear grips. These parts follow the wrist through the walking animation; fingers use a fixed grasp rather than independent finger animation. `tools/hand_weapons.py` builds the shared details for ground skeletons and mounted crew.

In the inspection scene, press **6** for the gripping hand, **7** for the sword, **8** for the shield grip, and **9** for the spearhead. These are actual model close-ups. The sword inspection adds a soft fill light to make its blade facets readable.

![Upgraded skeleton rendered in Godot](previews/armoured-skeleton.png)

![Modelled skeletal hand gripping the spear](previews/skeletal-hand.png)

![Sword and hilt rendered in Godot](previews/sword-detail.png)

The inspection drive is a visual animation, not a physics drivetrain simulation. Recoil and flash are inspection effects; press B for the courtyard's projectile combat.

## Open it

On Kwan's current Windows laptop, double-click **PLAY-LITE.cmd** first. Godot 4.7.2 is already installed; the launcher finds the WinGet installation. **PLAY-FULL.cmd** enables the Forward+ rendering path, ambient occlusion, bloom and mild depth of field. **WATCH-TOUR.cmd** runs the camera tour in Lite mode.

The first launch imports all GLBs and textures before opening the scene. Wait for the console's “Opening … demo” message. Subsequent imports are cached. The prototype does not require Python or Blender to play.

On another computer, install Godot 4.7 or newer and import `project.godot` in the project manager, then press F6/F5. Alternatively, set the `GODOT4` environment variable to your engine executable for the launchers. This is a source-project demo, not an exported standalone Windows executable.

## Controls

| Input | Action |
| --- | --- |
| Left-click ground | Move the necromancer; orders also work while paused |
| Space | Soul blast: knock nearby enemies into physical corpses; 3.8 second cooldown |
| R | Raise up to five corpses as skeletons; friendly unit count is bounded |
| 1 | Courtyard overview |
| 2 | Tank inspection |
| 3 | Tower inspection |
| 4 | Necromancer close-up |
| 5 | Tactical high view |
| Right mouse drag / wheel | Orbit / zoom |
| C | Toggle 28 second camera tour; the tour also moves, casts and raises |
| Q | Toggle expensive effects within the current renderer |
| P | Pause or resume simulation |
| Esc | Quit |

To change rendering backends, use the corresponding launcher; Q does not change the backend or dynamically rebuild the crowd. Lite starts with 20 attackers, Full with 36. Both include 14 mounted crew, nine ground troops and the hero, with bounded respawning and corpse lifetime.

## What to judge

The models are actual meshes with depth, silhouette changes under camera rotation, real crew placement, shadows, PBR materials and joint or morph animation. Cannon impacts in the courtyard produce native rigid-body corpses. These are whole-body physics objects, not articulated ragdolls. The courtyard's machines remain stationary while firing; track, wheel and drive animation are demonstrated in the tank inspection scene.

The revised machine geometry follows the existing concept sheets under `../concept-art/siege-machines`: the tower's two open firing galleries, vertebral supports and large wheeled oak chassis; the tank's low sloped rib armour, inset cannon, caged rear furnace, fighting ledges and pointed beast-mask prow. Human skull ornaments use a licensed anatomical mesh; see [THIRD_PARTY.md](THIRD_PARTY.md).

This remains an art and rendering prototype. It does **not** reproduce the concept paintings' finished sculpting, texture painting, fabric or environmental detail. Moving to Godot gives us a useful lighting, materials, camera and physics pipeline; achieving that exact artwork standard still requires more detailed asset production. The courtyard architecture is a blockout. There is no campaign, economy, base building, full combat AI, victory state, save transfer or audio in this demo.

## Validation and performance

`tools/check_assets.py` validates the seven shipped GLBs, embedded buffers, indices, normals, UVs, animation target sizes and skin-weight sums, and refreshes `assets/manifest.json` with the final shipped mesh counts.

Run `godot --headless --path . --quit-after 600 -- --qa` for the native movement, spell, rigid-body death, resurrection, paused-order and camera checks. A successful run prints `QA_PASS`. The normal engine is required for GPU rendering checks; headless checks do not assess graphical quality.

Use `godot --path . --rendering-method gl_compatibility -- --benchmark`, or `forward_plus`, for an approximately 20 second live benchmark, including five seconds of warm-up. Results go to `qa/performance-<renderer>.json`. Keep the window visible and run one GPU test at a time. Results apply to this small scene, not to hundreds of units or the full game. Local measurements are recorded in [PERFORMANCE.md](PERFORMANCE.md).

The accompanying MP4 is a native Godot Movie Maker capture at fixed 30 FPS. That records every rendered frame and can run slower than real time while recording. Its playback frame rate is **not** a live GPU benchmark.

## Rebuild artwork (optional)

The ready-to-run GLBs are checked in. Rebuilding requires Python with NumPy and Pillow, the repository's existing `tools/baker` kit, and Blender 5.2 for the finishing pass:

```text
python tools/build_assets.py
blender --background --python tools/finish_meshes.py
python tools/tank_material_maps.py
blender --background --python tools/build_tank.py
blender --background --python tools/build_tank.py -- --crew-only
python tools/check_assets.py
godot --headless --editor --path . --import
```

`tools/concept_models.py` retains the original machine blockouts; its tower builder is still used. `tools/build_assets.py` builds that tower, mage/zombie morphs and their procedural textures, and preserves the refined tank and skeleton. `tools/finish_meshes.py` finishes the tower. `tools/tank_material_maps.py` derives the tank's PBR data maps from its included generated albedo atlas; `tools/build_tank.py` builds and bakes the refined tank with `tank_art.py`; its `--crew-only` mode uses `tank_crew.py` to export the four crew poses and common animated skeleton. The albedo was generated with the imagegen skill and is included, so rebuilding needs no image generation or API calls. Its normal map derives fine material grain from albedo; larger bone shapes are modelled in geometry. This is not a high-poly-to-low-poly normal bake.

`tools/necromancer-source.json` preserves the earlier authored cinematic character mesh so the build has no dependency on trailer folders outside the repository. `tools/prepare_skull.py` rebuilds the two skull LODs from the retained CC0 source if needed.

Do not commit `.godot`, `qa`, `captures`, Movie Maker AVI files or Python caches. No network access or API keys are needed to run the demo or rebuild its included artwork.
