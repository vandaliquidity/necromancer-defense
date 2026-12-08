# Third-party artwork

The anatomical skull geometry is adapted from **ScatteringSkull**, by **Vladimir Petkovic**, © 2025 Public / Adobe Inc., supplied under **CC0 1.0 Universal** in KhronosGroup's glTF Sample Assets.

- Source and license declaration: https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/ScatteringSkull
- Original GLB: https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/ScatteringSkull/glTF-Binary/ScatteringSkull.glb
- License: https://creativecommons.org/publicdomain/zero/1.0/

The original is retained in `tools/skull-source.glb`. The demo changes its orientation, proportions, material and polygon count. It uses an opaque ivory PBR material rather than the source's experimental glass/scattering extensions. Two derived geometry LODs are stored as `tools/skull-detail.npz` and `tools/skull-troop.npz`; their geometry is embedded in the generated character and ornamental GLBs.

The siege machine designs follow this repository's existing concept sheets. The machine geometry, necromancer, troop bodies, procedural textures, environment and native Godot scene were authored for Necromancer Defense. No concept image is used as a camera-facing replacement for 3D geometry.
