# Local validation: 8 December 2026

Tested with Godot **4.7.2 stable** on **Intel(R) UHD Graphics**, at **1280 × 720**, in a visible window. Each live test sampled approximately 15 seconds after five seconds of warm-up. Only one native GPU test ran at a time. These are measurements of this prototype courtyard, not projections for the browser game or a full Godot port.

| Configuration | Mean live FPS | Mean frame time | 95th percentile frame time | Sample frames |
| --- | ---: | ---: | ---: | ---: |
| Lite / OpenGL Compatibility | 33.43 | 29.91 ms | 37.33 ms | 502 |
| Full / Vulkan Forward+ | 17.08 | 58.54 ms | 67.93 ms | 257 |

Lite starts with 20 attackers, Full with 36. Both also contain the necromancer, nine ground troops, 14 mounted crew, the two siege machines and the courtyard. Enemies are killed and replaced during the test; the final counts were five in Lite and 15 in Full. This is a dynamic scene, not a controlled comparison with identical actor counts or an army-scale stress test.

The earlier 41.81 FPS Lite result was before the more detailed machine meshes and finishing pass. **33.43 FPS is the measurement for the shipped demo.** Full mode is useful for visual inspection, but it is too slow for comfortable action on this laptop at these settings. The source defaults to Full so the editor shows the intended rendering effects; the recommended laptop launcher explicitly selects Lite.

Final asset validation passed for all six self-contained GLBs: headers and lengths, embedded data, index bounds, finite positions and morph deltas, normal and UV counts, and troop animations. Native Godot import completed without errors. The headless interaction run printed:

```text
QA_PASS movement blast physics resurrection paused_orders five_cameras
```

Native Vulkan renders were inspected for all five cameras. The preview movie was captured with Godot Movie Maker at a fixed 30 FPS; its playback smoothness is not evidence that the Full scene runs at 30 FPS live. Source scene, model files, controls and effects are the same as the interactive demo.
