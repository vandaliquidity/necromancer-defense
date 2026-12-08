# Necromancer Defense: Godot visual prototype

A small native 3D scene for assessing the look and hardware cost of a possible Godot version. It includes the Ossuary Siege Tower, Bonebreaker Assault Tank, mounted crews, a movable necromancer, marching undead, cannon fire, soul blast and resurrection. The browser game is unchanged.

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

The models are actual meshes with depth, silhouette changes under camera rotation, real crew placement, shadows, PBR materials and animated morph targets. Cannon impacts produce native rigid-body corpses. These are whole-body physics objects, not articulated ragdolls. The machines are stationary inspection pieces while they fire; their tracks and wheels are not yet animated.

The revised machine geometry follows the existing concept sheets under `../concept-art/siege-machines`: the tower's two open firing galleries, vertebral supports and large wheeled oak chassis; the tank's low sloped rib armour, inset cannon, caged rear furnace, fighting ledges and pointed beast-mask prow. Human skull ornaments use a licensed anatomical mesh; see [THIRD_PARTY.md](THIRD_PARTY.md).

This remains an art and rendering prototype. It does **not** reproduce the concept paintings' finished sculpting, texture painting, fabric or environmental detail. Moving to Godot gives us a useful lighting, materials, camera and physics pipeline; achieving that exact artwork standard still requires more detailed asset production. The courtyard architecture is a blockout. There is no campaign, economy, base building, full combat AI, victory state, save transfer or audio in this demo.

## Validation and performance

`tools/check_assets.py` validates the six shipped GLBs, embedded buffers, indices, normals, UVs and animation target sizes, and refreshes `assets/manifest.json` with the final shipped mesh counts.

Run `godot --headless --path . --quit-after 600 -- --qa` for the native movement, spell, rigid-body death, resurrection, paused-order and camera checks. A successful run prints `QA_PASS`. The normal engine is required for GPU rendering checks; headless checks do not assess graphical quality.

Use `godot --path . --rendering-method gl_compatibility -- --benchmark`, or `forward_plus`, for an approximately 20 second live benchmark, including five seconds of warm-up. Results go to `qa/performance-<renderer>.json`. Keep the window visible and run one GPU test at a time. Results apply to this small scene, not to hundreds of units or the full game. Local measurements are recorded in [PERFORMANCE.md](PERFORMANCE.md).

The accompanying MP4 is a native Godot Movie Maker capture at fixed 30 FPS. That records every rendered frame and can run slower than real time while recording. Its playback frame rate is **not** a live GPU benchmark.

## Rebuild artwork (optional)

The ready-to-run GLBs are checked in. Rebuilding requires Python with NumPy and Pillow, the repository's existing `tools/baker` kit, and Blender 5.2 for the finishing pass:

```text
python tools/build_assets.py
blender --background --python tools/finish_meshes.py
python tools/check_assets.py
godot --headless --editor --path . --import
```

`tools/concept_models.py` is the machine geometry source. `tools/build_assets.py` builds character morphs and PBR textures; `tools/necromancer-source.json` preserves the earlier authored cinematic character mesh so the build has no dependency on trailer folders outside the repository. `tools/prepare_skull.py` rebuilds the two skull LODs from the retained CC0 source if needed. The Blender pass welds import seams, bevels hard edges and bakes vertex ambient occlusion. Running the generator alone resets that finishing pass.

Do not commit `.godot`, `qa`, `captures`, Movie Maker AVI files or Python caches. No network access or API keys are needed to run the demo or rebuild its included artwork.
