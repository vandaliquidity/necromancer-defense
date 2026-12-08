# Native validation: 9 December 2026 — complete hands and weapons

## Live performance

Godot 4.7.2, Intel(R) UHD Graphics, 1280 × 720, visible window. Tests ran one at a time. Each waits at least five seconds, discards the frame crossing the warm-up boundary, then measures about 15 seconds of real wall-clock frame intervals. Initial shader compilation can still cause startup stalls.

| Scene / mode | Mean FPS | Mean frame | p95 frame | Worst frame | Sample frames |
| --- | ---: | ---: | ---: | ---: | ---: |
| Tank + armoured crew / Lite | 49.12 | 20.36 ms | 24.21 ms | 34.13 ms | 737 |
| Tank + armoured crew / Full | 17.43 | 57.36 ms | 63.70 ms | 68.91 ms | 262 |
| Battle courtyard / Lite | 35.61 | 28.08 ms | 34.02 ms | 69.41 ms | 535 |
| Battle courtyard / Full | 13.87 | 72.11 ms | 80.79 ms | 88.51 ms | 209 |

The tank viewer includes eight upgraded crew, cycling treads, wheels and a simple lit ground. It uses the default perspective camera and does not drive or create track stamps during this benchmark. The solo skeleton view is separately available with key 5. Lite disables MSAA and expensive effects; Full uses Forward+, MSAA, SSAO and bloom. These figures are for the small prototype, not a full game or hundreds of units.

The courtyard starts with 20 attackers in Lite and 36 in Full, plus the hero, nine ground troops, 14 mounted crew, both machines and the environment. Combat changes the workload; the samples ended with seven attackers in Lite and 16 in Full. The scenes and renderer modes have different workloads. Full remains slow for battle play on this laptop.

## Asset budgets

The tank contains 126,490 unique mesh-definition triangles and 163,602 triangles when its repeated components are counted. Its 456 repeated tread components use three MultiMesh batches. Each common armoured skeleton contains 27,655 triangles and a 17-joint skin with a walking cycle. The mounted-crew GLB contains 111,996 unique triangles across four poses, with one visible pose per soldier. Detailed fingers and weapons increase the geometry cost. Fingers hold a fixed grasp and follow their wrist joints; they are not individually animated. These actual assets are used in the inspection and battle scenes.

## Validation

All seven GLBs passed index, buffer, UV, morph and skin-weight validation, including exactly one active joint influence per skeleton vertex and hand-joint attachment for blade materials. Native import completed without errors. Headless and native OpenGL checks passed, including actual GPU instance movement and skeleton joint rotation when advancing the walk:

```text
TANK_QA_PASS tracks wheels instancing recoil drive four_crew_poses skeleton_rig walking_joints
QA_PASS movement blast physics resurrection paused_orders five_cameras
```

Native Vulkan stills were inspected for the tank, solo skeleton, gripping hands, sword, spearhead, shield grip and battle scene. Inspector keys 6–9 expose these details. The sword close-up adds a soft fill light; battle lighting is unchanged. The preview is a Godot Movie Maker recording at fixed 30 FPS, rendered more slowly than real time. Its playback smoothness is not a live performance figure. The photos are native renders, not concept illustrations. The tower and mages retain their earlier artwork.
