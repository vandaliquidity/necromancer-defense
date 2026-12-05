# Baked Steel sprite baker (v5.7.0)

Offline pipeline that turns small Python models into the ray-traced sprite sheets in `assets/baked/`.
Deterministic: the same code always produces the same sheets.

```
python3 tools/baker/bake.py              # re-bake everything (~1.5 min on 8 cores)
python3 tools/baker/bake.py spike base   # only these buildings (fx is kept)
python3 tools/baker/bake.py --quick      # fewer AO samples, for iterating
python3 tools/baker/gallery.py out.png   # contact sheet: top level, intact + damaged
python3 tools/baker/preview.py out.png spike   # every level / several turret angles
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
