# Native validation: 8 December 2026 — tank and skeleton art pass

## Live performance

Godot 4.7.2, Intel(R) UHD Graphics, 1280 × 720, visible window. Tests ran one at a time. Each waits at least five seconds, discards the frame crossing the warm-up boundary, then measures about 15 seconds of real wall-clock frame intervals. Initial shader compilation can still cause startup stalls.

| Scene / mode | Mean FPS | Mean frame | p95 frame | Worst frame | Sample frames |
| --- | ---: | ---: | ---: | ---: | ---: |
| Tank + armoured crew / Lite | 56.13 | 17.82 ms | 20.78 ms | 34.51 ms | 842 |
| Tank + armoured crew / Full | 18.36 | 54.48 ms | 59.86 ms | 64.02 ms | 276 |
| Battle courtyard / Lite | 38.13 | 26.23 ms | 32.86 ms | 63.40 ms | 572 |
| Battle courtyard / Full | 16.99 | 58.86 ms | 68.61 ms | 75.67 ms | 255 |

The tank viewer includes eight upgraded crew, cycling treads, wheels and a simple lit ground. It uses the default perspective camera and does not drive or create track stamps during this benchmark. The solo skeleton view is separately available with key 5. Lite disables MSAA and expensive effects; Full uses Forward+, MSAA, SSAO and bloom. These figures are for the small prototype, not a full game or hundreds of units.

The courtyard starts with 20 attackers in Lite and 36 in Full, plus the hero, nine ground troops, 14 mounted crew, both machines and the environment. Combat changes the workload; the samples ended with seven attackers in Lite and 14 in Full. The scenes and renderer modes have different workloads. Full remains slow for battle play on this laptop.

## Asset budgets

The tank contains 126,490 unique mesh-definition triangles and 163,602 triangles when its repeated components are counted. Its 456 repeated tread components use three MultiMesh batches. Each common armoured skeleton contains 11,661 triangles and a 17-joint skin with a walking cycle. The mounted-crew GLB supplies four poses, with one visible pose per soldier. These actual assets are used in the inspection and battle scenes.

## Validation

All seven GLBs passed index, buffer, UV, morph and skin-weight validation. Native import completed without errors. Headless and native OpenGL checks passed, including actual GPU instance movement and skeleton joint rotation when advancing the walk:

```text
TANK_QA_PASS tracks wheels instancing recoil drive four_crew_poses skeleton_rig walking_joints
QA_PASS movement blast physics resurrection paused_orders five_cameras
```

Native Vulkan stills were inspected for the tank, solo skeleton and battle scene. The preview is a Godot Movie Maker recording at fixed 30 FPS, rendered more slowly than real time. Its playback smoothness is not a live performance figure. The photos are native renders, not concept illustrations. The tower and mages retain their earlier artwork.
