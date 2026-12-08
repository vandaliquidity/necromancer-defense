# Local validation: 8 December 2026 — refined tank

Tested with Godot **4.7.2 stable**, **Intel(R) UHD Graphics**, **1280 × 720**, visible window, one native GPU test at a time. Each test waits at least five seconds, discards the frame crossing that warm-up boundary, then samples approximately 15 seconds of real wall-clock frame intervals. Native launch can still pause while shaders compile. These are small demo scenes, not a full game port or an army-scale stress test.

## Live performance

| Scene / renderer | Mean FPS | Mean frame | 95th percentile | Worst sampled frame | Frames |
| --- | ---: | ---: | ---: | ---: | ---: |
| Tank inspection — Lite | 59.87 | 16.70 ms | 18.39 ms | 31.18 ms | 899 |
| Tank inspection — Full | 20.44 | 48.93 ms | 55.80 ms | 59.22 ms | 307 |
| Battle courtyard — Lite | 39.95 | 25.03 ms | 34.70 ms | 51.20 ms | 600 |
| Battle courtyard — Full | 15.70 | 63.69 ms | 77.89 ms | 86.03 ms | 236 |

The tank inspection includes eight existing crew, the full refined tank, moving track shoes, rotating wheels and a simple lit ground. It uses the default perspective camera; the close orthographic view is separately available with key 4. The benchmark does not drive forward or create ground stamps. Lite disables MSAA and expensive full-renderer effects. Full uses Forward+, MSAA, SSAO and bloom. The Lite result is near the display/vsync ceiling, not an uncapped maximum.

The courtyard starts with 20 attackers in Lite and 36 in Full, plus the hero, nine ground troops, 14 mounted crew, both siege machines and the environment. Combat changes the population during each sample. The final attacker counts were four in Lite and 20 in Full. The viewer and courtyard are different workloads; their FPS values should not be treated as equivalent. Full mode remains too slow for comfortable battle play on this laptop.

## Model budget and rendering

The refined tank contains **61,342 unique mesh-definition triangles**. Counting the repeated track parts and wheels, it displays **91,254 instanced triangles before crew**. Its 336 repeated track components are rendered in three MultiMesh batches. The same `assets/assault_tank.glb` and track batching are used in the courtyard and the inspection scene. The dedicated tank build retains the editable Blender source and packed textures.

## Checks

All six shipped GLBs passed buffer/index/material UV validation. Native Godot import completed without errors. The headless and native OpenGL tank checks passed; the native check also reads the GPU instance transforms after motion:

```text
TANK_QA_PASS complete_tracks twelve_wheels instanced_motion recoil drive mounted_crew
```

The courtyard regression checks also passed:

```text
QA_PASS movement blast physics resurrection paused_orders five_cameras
```

The preview movie is a native Godot Movie Maker capture at fixed 30 FPS, recorded more slowly than real time. Its playback smoothness is not a live performance result. The full-quality still render uses the close orthographic inspection view; it is not a concept illustration. The crew artwork and tower remain from the earlier prototype.
