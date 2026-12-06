# Baked Steel sprite baker (v5.7.0, bones + ground in v5.7.1, spell props in v5.8.0)

Offline pipeline that turns small Python models into the ray-traced sprite sheets in `assets/baked/`.
Deterministic: the same code always produces the same sheets.

```
python3 tools/baker/bake.py              # re-bake everything (~1.5 min on 8 cores)
python3 tools/baker/bake.py spike base   # only these buildings (fx is kept)
python3 tools/baker/bake.py --quick      # fewer AO samples, for iterating
python3 tools/baker/gallery.py out.png   # contact sheet: top level, intact + damaged
python3 tools/baker/preview.py out.png spike   # every level / several turret angles
python3 tools/baker/closeup.py base out.png    # one building close-up (top level, intact)
python3 tools/baker/bake.py ground       # only the battleground tiles + prop atlas
python3 tools/baker/bake.py fx           # only the effects sheet
```

Requirements: Python 3 with numpy + Pillow, and gcc (the tracer is compiled automatically to `tools/baker/.bin/`, which is git-ignored). `BAKE_JOBS=n` sets the worker count.

## Pieces

| File | Role |
|---|---|
| `models.py` | Buildings built from primitives (box, cylinder, sphere, frustum, wedge, pyramid). Turret towers put their head in a `turret` layer around a pivot and expose a `muzzle` point; `glow`/`spire*` points feed runtime glows. `TOWERS` lists name → (builder, levels, has turret). |
| `materials.py` | Procedural materials (value-noise/fbm stone, bricks, slate roof, rusted iron with rivets, bone, wood, cloth, emissive ley/soul/violet/ember) and the shading pass: sun (Lambert + shadow ray), sky ambient, AO, damage soot/cracks, tone curve, baked contact shadow alpha. |
| `tracer.c` | One-ray-per-pixel orthographic tracer at the game's oblique angle (screen y = y − cos48°·z), analytic intersections, BVH, shadow rays, AO, and a G-buffer. Alpha is 0 where nothing is hit except shadow. In turret scenes the base is a hidden receiver, so the head casts its shadow onto the tower. |
| `bake.py` | Renders 3× supersampled, downsamples, packs sheets and writes `manifest.json` / `manifest.js` (`window.BAKED`). |
| `fx.py` | Smoke, soot and ley puffs, 8-frame fireball, scorch, crater and bone decals (`fx.webp`), and the wreck piles `wreck1-3.webp`. |

## Sheets

* `<name>.webp`: columns = levels, row 0 = intact, row 1 = damaged (used below 50 % hp). Anchor `ax, ay` = the footprint centre; drawn at 1/P (P = 2) scale.
* `<name>_t.webp`: turret heads, frame index `level*32 + dir`, wrapped at `t.cols` (16) columns. Direction `dir` = heading/360°·32 (0 = east, clockwise in screen space).

## Runtime (`baked-art.js`)

Overrides `sprBld`, `drawNec54`, `drawDT54` and the build-bar icons. Turret heads track the nearest target for visuals only (gameplay aim is untouched). Smoke, fire, decals and wrecks hook `destroyBuilding`, `explodeAt`, `explodeFx` and projectile landings. Units keep their 8-direction body sprites but turn smoothly. Disable with `?baked=0` or `__baked.toggle(false)`. Phones (`SPR_LOW`) default to the classic art to stay inside the memory budget.

## v5.7.1: bone work, bone shots, battleground

- `bones.py` is the bone kit (femur, rib arch, skull, vertebra spine, tusk, jawbone, ribcage housing) and `BONE_ADD`, the
  per-building recipe that `models.build()` applies to every level and damaged variant. Bone uses the aged-bone material
  (`m_bone` in `materials.py`: ivory to yellowed, cracks, grime) and the ley-green emissive for eye sockets. Stone stays the
  dominant material; the Necropolis and Defence Tower get the most bone, small towers a few accents, turret heads get
  ribcage housings / skull caps.
- `fx.py` adds the catapult ammo cells (skull and bone-bundle shots), bone chips, ground shard marks and ichor splats.
  Runtime: `baked-art.js` (`BKROCK` draws the tumbling shot with a faint ley glow, `shardBurst` on impact). Visual only.
- `ground.py` bakes six seamless 1/f-noise / Voronoi tiles (soil, dead grass, mud, frost-stone, worn lane, flagstone),
  lit from a height field with the game's sun, and a prop atlas (dead trees, stumps, headstones, broken fences, rubble,
  bone piles, rib arches, ley crystals, skull pikes, tufts, pebbles, roots, bone litter) traced with real cast shadows and AO.
  Runtime: `baked-ground.js` blends the tiles through low-frequency noise masks into the cached terrain canvas once per map
  (stage 1), then once the base is placed draws worn lanes / flagstone paths along the enemy routes and scatters props
  (stage 2). Nothing is added per frame except the existing light pools (tinted warm). Props are never rotated or mirrored,
  so their baked shadows always match the sun. `?ground=0` keeps the classic ground; Act II and low-memory devices too.

## v5.8.0: spell props (Grave Arcana)

- `spells.py` models the spell props and `fx.py` appends them to the fx sheet: four bone-spike clusters (`bspike`, 2-3
  traced limbs on a dirt mound, some with a skull), three grasping hands (`bhand`, forearm, palm, curled finger chains)
  and three frost-crystal clusters (`icesp`). Each cell is 128 px with the ground contact at (64, 115). `python3 bake.py fx`
  re-bakes only the fx sheet (~15 s).
- Runtime: `spell-fx.js` layers every player spell (cast wind-up glyph and motes, main effect from these props plus cached
  procedural sprites for glyph circles, soul-fire columns, light pools and waves, impact flash, short shake on big spells,
  baked ground marks, enemy hit flashes) and the Major+ mage mini spells at smaller scale. One pooled particle list (520),
  pause/speed-aware clock, nothing re-rendered per frame. Visual only: spell numbers are untouched. `?spellfx=0` or
  `__spellFx.toggle(false)` restores the classic effects.
## v5.8: bosses, walls, gates and siege machines (`bake2.py` → `assets/baked2`)

    python3 bake2.py bosses            # all 8 bosses (or name them: gravelord rotKing ...)
    python3 bake2.py walls             # Act I walls/ramps/fort gates + Act II curtain wall, gatehouse, palisade
    python3 bake2.py machines          # siege tower, assault tank, supply wagon
    BAKE_JOBS=4 ...                    # worker count (each worker holds a few frames; mind RAM)

- `rig.py` — extra materials (stone armour plates, hide, robe, chitin, fur, element cores), plate-loss by damage stage,
  glowing cracks, walk-cycle helpers, collapse (buckle → topple → ruin) and per-heading rendering.
- `bosses.py` — one builder per boss `(phase, attack, stage) -> Model`; `BOSSES` sets size, element, stride, sheet
  resolution and display scale. Sheets: `<boss>_<stage>.webp` (32 headings × 6 walk frames + strike) and `<boss>_ruin.webp`.
- `walls.py` — auto-tiled pieces by neighbour mask (N=1 E=2 S=4 W=8), 5 wall levels × 4 damage stages + rubble,
  ramps, fort gate arches, Act II pieces. Ghost neighbour arms cast shadows; each piece keeps only its own ground shadow.
- `machines.py` — 32 headings × (4 rolling frames + firing frame) × 3 stages + an 8-heading wreck; exports crew seats,
  muzzle point, height and lift (hull drawn above the unit point like the old atlas, so riders stay above it).
- `manifest.json` / `manifest.js` (`window.BAKED2`) are merged after every item, so groups can be re-baked separately.
- Runtime: `baked-siege.js` (bosses via `sprUnit`, walls via `drawBuilding`, Act II structures via `drawZombie`, rubble
  and fort gates in the ground pass) and `engine-art.js` (machines; the 8-way atlas stays as fallback). Sheets load on
  first use and are dropped after 25 s unused. `?baked2=0` or `?lowmem=1` turns it off; `__baked2.toggle()` at runtime.
- Previews: `preview_units.py <boss>`, `preview_walls.py out.png <lvl> <stage|mix>`.
- v5.8.3: the Plague Leviathan is a swimming undead whale (`leviathan()` in `bosses.py`) with a custom beached-carcass ruin (`ruin('leviathan', frame)`); other bosses still use the generic collapse.

## Reliquary support cart

`python tools/baker/soul_cart.py` renders `assets/soul-cart/`: a skeletal horse with four gait frames in eight headings, a funeral bier with rib-crown arches, eight independently mounted boss-head families and a compact wreck. The runtime adds the actual collected trophies and bounded soul wisps. The complete atlas set decodes to less than 8 MiB. `BAKE_JOBS` defaults to three to bound offline memory use.

The tracer supports Windows binary stdout. On Windows without gcc, an optional repository-local Zig compiler can live at `tools/baker/.bin/zigpkg/ziglang/zig.exe`; install it with `python -m pip install --target tools/baker/.bin/zigpkg ziglang`. Compiler files and binaries remain ignored. Linux/gcc remains supported.

### Editable 3D export

`soul_cart_detail.py` contains the shared refined geometry used by both the sprite baker and the editable model. `python tools/baker/export_soul_cart.py` converts it into `models/soul-cart/reliquary.glb`, a static OBJ/MTL/texture bundle and a self-contained WebGL preview. The GLB includes separate horse/cart meshes, all eight trophy families, three attachment sockets, embedded UV-mapped aged-bone/metal/cloth textures and a morph-target procession loop. No compiler or Blender installation is required. See `models/soul-cart/README.md` for units, editing notes and validation.

## v5.8.8: officer armour layers

- `officers.py` bakes `assets/officers/<unit>.webp` (+ `manifest.json/js`, `window.OFFICER_ART`) for warrior, mage, archer, runner, colossus and the Necromancer
  (`python3 tools/baker/officers.py [unit ...]`, ~5 s; `--preview out.png unit [tiers]` overlays it on the body sprite).
  The unit bodies stay the old 8-direction sprites, so each unit gets a transparent *armour layer* per tier (1-6 = 2LT..COL) and heading:
  pieces (gold epaulettes, steel breastplate, pauldrons, faulds, helm band and crest, sash, cape, filigree, mantle) are modelled around an
  invisible proxy body that occludes their far side and ray-traced with the shared sun/AO. Sheet row = (tier-1)*2 + (0 front / 1 back), column = heading.
  `UNITS` holds each body's proportions (calibrated by overlay). Runtime: `officer-art.js` (back layer, body, front layer, glow at LTC/COL, promotion motes).
