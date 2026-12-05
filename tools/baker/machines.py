"""v5.8 siege machines: Ossuary Siege Tower, Bonebreaker Assault Tank (player, Act II) and the enemy Bone Supply
Wagon. 32 headings x (4 rolling frames + 1 firing frame) x 3 damage stages, plus a break-apart wreck (8 headings x
3 frames). Models face +x; wheels turn with the frame index; seats (crew rails) and the muzzle are exported in
model space so the runtime can place the real passengers on the rotating hull.
"""
import math, random
import numpy as np
from baker import Model
import bones
from bones import skull
from rig import V, Plates, crack_glow

TAU = math.tau


def R_(*k): return random.Random('-'.join(map(str, k)))


def wheel(m, c, d, w, rot, stage, R, spokes=8, mat='bone'):
    """bone-rimmed wheel in the x-z plane at centre c, spun by rot degrees."""
    x, y, z = c
    m.cyl((x, y, z), d, w, 'wood', rot=(90, 0, 0))
    m.cyl((x, y + (w / 2 + .3) * np.sign(y or 1), z), d * .34, 1.2, 'iron', rot=(90, 0, 0))
    for k in range(spokes):
        a = math.radians(rot) + k / spokes * TAU
        if stage == 2 and R.random() < .25: continue
        p = (x + math.cos(a) * d * .42, y + np.sign(y or 1) * (w / 2 + .2), z + math.sin(a) * d * .42)
        bones.limb(m, (x, p[1], z), p, 2.2, 1.8, mat)
    for k in range(12):   # rim studs make the rotation readable
        a = math.radians(rot) + k / 12 * TAU
        m.box((x + math.cos(a) * d * .5, y, z + math.sin(a) * d * .5), (2.6, w + .6, 2.6), 'iron', rot=(0, -math.degrees(a), 0))


def tower(fr, fire, stage):
    m = Model('siegeTower'); R = R_('tw', fr, fire, stage); pl = Plates(m, stage, 'tw%d' % stage)
    rot = fr * 22.5
    for sx in (-20, 20):
        for sy in (-24, 24): wheel(m, (sx, sy, 15), 30, 7, rot + sx, stage, R)
    m.box((0, 0, 30), (64, 44, 12), 'wood')
    for sy in (-21, 21): m.box((0, sy, 30), (66, 3, 14), 'iron')
    # tapering ossuary frame: four bone-and-iron legs, plank walls
    for (cx, cy) in ((-22, -16), (22, -16), (22, 16), (-22, 16)):
        bones.limb(m, (cx, cy, 34), (cx * .7, cy * .75, 196), 5.0, 4.0)
    m.box((0, 0, 70), (44, 32, 72), 'dstone')
    pl.add((20, 0, 66), (5, 34, 60), (0, -4, 0), keep=True)
    for sy in (-1, 1): pl.add((0, sy * 17, 66), (40, 4, 58), (0, 0, 0))
    skull(m, (24, 0, 92), 1.6, 0, 'ley' if stage < 2 else 'ember')
    # lower balcony (3 mages, rail 1) and upper balcony (rail 0)
    for z, w, d in ((108, 52, 40), (168, 42, 32)):
        m.box((0, 0, z), (w, d, 5), 'deck')
        m.box((0, 0, z - 4), (w - 4, d - 4, 4), 'iron')
        for sx in (-1, 1):
            for k in range(5):
                if stage == 2 and R.random() < .3: continue
                y = -d / 2 + (k + .5) * d / 5
                m.box((sx * w / 2, y, z + 4.5), (2, d / 5 - 1.4, 4), 'bone')
        m.box((w / 2, 0, z + 6), (2.4, d, 2), 'bone'); m.box((-w / 2, 0, z + 6), (2.4, d, 2), 'bone')
    m.box((0, 0, 138), (36, 26, 56), 'wood')
    for sy in (-1, 1): m.box((0, sy * 13.4, 138), (34, 1, 52), 'iron')
    # crown: ley ballista head
    m.box((0, 0, 182), (28, 22, 14), 'plate')
    kick = -6 if fire else 0
    m.cyl((10 + kick, 0, 194), 7, 34, 'iron', rot=(0, 90, 0))
    skull(m, (28 + kick, 0, 194), 1.1, 0, 'ley')
    m.sphere((-6, 0, 198), 9, 'ley')
    for s in (-1, 1):
        bones.tusk(m, (-6, s * 10, 190), s * 90 + 180, 16, .5, 3, 4, .8)
        bones.limb(m, (0, s * 11, 186), (10, s * 22, 196), 2.4, 1.4)
    # banners that sway with the rolling frame
    sw = math.sin(fr / 4 * TAU) * 6
    for s in (-1, 1):
        m.cyl((-18, s * 15, 214), 1.6, 34, 'iron')
        with m.group((-18, s * 15, 222), rz=sw * s):
            m.box((-6, 0, -6), (12, .8, 18), 'vcloth')
    # front drawbridge (lowered when firing)
    with m.group((24, 0, 100), ry=(-70 if fire else -8)):
        m.box((0, 0, -16), (3, 30, 32), 'wood')
        for z in (-26, -8): m.box((1.6, 0, z), (1, 30, 2), 'iron')
    crack_glow(m, stage, [(22, 10, 70), (22, -10, 60), (0, 0, 140), (20, 0, 120), (-20, 10, 80)], 'ley', R)
    if stage >= 1:
        for i in range(2 + stage * 3): m.box((R.uniform(-20, 20), R.uniform(-18, 18), R.uniform(40, 170)), (5, 5, 1.5), 'rubble', rot=(R.uniform(0, 90), R.uniform(0, 90), 0))
    m.point('muzzle', (40, 0, 194))
    return m


def tank(fr, fire, stage):
    m = Model('assaultTank'); R = R_('tk', fr, fire, stage); pl = Plates(m, stage, 'tk%d' % stage)
    rot = fr * 22.5
    for sx in (-30, -2, 26):
        for sy in (-30, 30): wheel(m, (sx, sy, 17), 34, 9, rot + sx * 3, stage, R)
    m.box((0, 0, 32), (86, 52, 18), 'dstone')
    for sy in (-1, 1):
        pl.add((0, sy * 28, 30), (84, 4, 20), (sy * 8, 0, 0), keep=True)
    # deck with side ledges where the warriors ride
    m.box((0, 0, 44), (90, 64, 5), 'deck')
    for sy in (-1, 1):
        m.box((0, sy * 31, 47.5), (84, 3, 3), 'bone')
        for k in range(6):
            x = -36 + k * 14.4
            if stage == 2 and R.random() < .3: continue
            bones.limb(m, (x, sy * 31, 44), (x, sy * 31, 51), 2.2, 2.0)
    # central keep: skull-faced ossuary with a ley furnace
    m.box((-4, 0, 72), (52, 34, 50), 'block')
    pl.add((22, 0, 72), (5, 34, 46), (0, -10, 0), keep=True)
    for sy in (-1, 1): pl.add((-4, sy * 17.5, 74), (46, 3, 40), (0, 0, 0))
    m.box((-4, 0, 99), (56, 38, 5), 'block')
    for (a, b) in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
        if R.random() > (0, .25, .6)[stage]: m.box((-4 + a * 24, b * 16, 105), (7, 6, 8), 'block')
    skull(m, (26, 0, 80), 2.2, 0, 'ember' if stage < 2 else 'hot')
    m.sphere((-8, 0, 112), 18, 'iron')
    m.sphere((-8, 0, 114), 10, 'ley')
    for k in range(6):
        a = k / 6 * TAU; bones.limb(m, (-8 + math.cos(a) * 9, math.sin(a) * 9, 104), (-8 + math.cos(a) * 11, math.sin(a) * 11, 124), 2.2, 1.6)
    # spine smokestacks
    for s in (-1, 1):
        bones.spine(m, (-26, s * 10, 100), (-30, s * 12, 152), 9, 6, .6, 1.6)
        m.cone((-30, s * 12, 156), 7, 8, .5, 'iron')
    # battering ram: iron-capped skull on a femur beam, thrust forward when firing
    thrust = 22 if fire else math.sin(fr / 4 * TAU) * 2
    bones.limb(m, (20 + thrust, 0, 54), (64 + thrust, 0, 54), 7, 6.4)
    m.box((44 + thrust, 0, 54), (8, 10, 10), 'iron')
    skull(m, (70 + thrust, 0, 55), 1.8, 0, 'ember')
    for s in (-1, 1): bones.tusk(m, (68 + thrust, s * 6, 60), s * 40, 14, .45, 3.4, 4, .1)
    for s in (-1, 1): bones.limb(m, (16, s * 10, 48), (24 + thrust * .5, s * 4, 54), 2.6, 2.4, 'iron')
    crack_glow(m, stage, [(22, 10, 76), (22, -10, 66), (-4, 18, 80), (-4, -18, 70), (-8, 0, 100)], 'ember', R)
    if stage >= 1:
        for i in range(2 + stage * 3): m.box((R.uniform(-30, 30), R.uniform(-24, 24), R.uniform(46, 100)), (5, 5, 1.5), 'rubble', rot=(R.uniform(0, 90), R.uniform(0, 90), 0))
    m.point('muzzle', (72, 0, 56))
    return m


def wagon(fr, fire, stage):
    m = Model('wagon'); R = R_('wg', fr, fire, stage); pl = Plates(m, stage, 'wg%d' % stage)
    rot = fr * 22.5
    for sx in (-16, 16):
        for sy in (-18, 18): wheel(m, (sx, sy, 10), 20, 5, rot, stage, R, 6)
    m.box((0, 0, 22), (52, 32, 10), 'wood')
    for sy in (-1, 1): pl.add((0, sy * 16.5, 24), (50, 2, 12), (0, 0, 0), keep=True)
    for k in range(4):
        x = -18 + k * 12
        bones.limb(m, (x, -12, 28), (x + 2, 12, 30), 3, 3)
    for i in range(6):
        bones.limb(m, (R.uniform(-20, 10), R.uniform(-10, 10), 32), (R.uniform(-10, 20), R.uniform(-10, 10), 34), 2.8)
    skull(m, (0, 0, 38), 1.2, 0, 'void'); skull(m, (-12, 6, 36), .9, 40, 'void')
    m.cyl((-20, -12, 48), 2, 40, 'iron')
    with m.group((-20, -12, 60), rz=math.sin(fr / 4 * TAU) * 10):
        m.box((7, 0, -4), (14, .8, 12), 'cloth')
    for s in (-1, 1): bones.limb(m, (26, s * 8, 18), (48, s * 8, 14), 2.6, 2.2, 'wood')
    m.sphere((24, 10, 32), 5, 'violet')
    if stage >= 1: crack_glow(m, stage, [(0, 10, 30), (10, -10, 26)], 'ember', R)
    return m


MACHINES = {
    # name: (builder, P sheet px per game px, display scale = model units per game px)
    'siegeTower': (tower, .8, 1.0),
    'assaultTank': (tank, .8, .95),
    'siegeWagon': (wagon, 1.0, .9),
}
# the hull is drawn this many px above the unit point, like the v5.6 atlas art whose anchor sat at the hull's foot,
# so riders' seats always project above the unit (tests/siege-machines.cjs) and the hit box matches the old art
LIFT = {'siegeTower': 10, 'assaultTank': 26, 'siegeWagon': 0}
SEATS = {
    # model-space crew seats (rail, x, y, z): rail 0 = upper balcony / left ledge, rail 1 = lower balcony / right ledge
    'siegeTower': [(1, x, 0, 110) for x in (-12, 0, 12)] + [(0, x, 0, 170) for x in (-10, 0, 10)],
    'assaultTank': [(0 if i % 2 == 0 else 1, -30 + (i // 2) * 20, -27 if i % 2 == 0 else 27, 47) for i in range(8)],
}


def build(name, fr, fire, stage):
    f, P, disp = MACHINES[name]
    return f(fr, fire, stage).scale(disp)


def _job(a):
    import rig
    name, stage, d, col, box, P = a
    m = build(name, col % 4, col == 4, stage)
    return rig.render_unit(m.prims, d / 32 * math.tau, box, P, 3, ao=(9, 12.0), damage=(0, .45, .9)[stage], seed=stage, tint=(1.22, 1.2, 1.18))


def _wreck_job(a):
    import rig
    name, d, fr, box, P = a
    prims = rig.collapse(build(name, 0, 0, 2).prims, fr, sum(map(ord, name)), 50)
    return rig.render_unit(prims, d / 8 * math.tau, box, P, 3, ao=(9, 12.0), damage=1.0, seed=5, tint=(1.1, 1.05, 1.0))


def bake(pool, OUT):
    import os, time, rig
    from bake2 import grid, save, crop_box
    meta = {}
    for name, (f, P, disp) in MACHINES.items():
        t0 = time.time()
        samp = [(build(name, fr, fi, st).prims, math.radians(h)) for st in (0, 2) for h in range(0, 360, 30) for fr, fi in ((0, 0), (2, 0), (0, 1))]
        bb = rig.bounds_for(samp); box = rig.box_for(bb, P)
        allf = [pool.map(_job, [(name, st, d, c, box, P) for d in range(32) for c in range(5)], chunksize=4) for st in range(3)]
        cx0, cy0, cx1, cy1 = crop_box(allf); W, H = cx1 - cx0, cy1 - cy0
        M = dict(P=P, w=W, h=H, ax=round(-box[0] * P - cx0, 2), ay=round(-box[1] * P - cy0, 2), nc=5, roll=4, dirs=32, files=[], disp=disp)
        for st in range(3):
            S, cols, rows = grid([fr[cy0:cy1, cx0:cx1] for fr in allf[st]], 5, W, H)
            fn = 'machine_%s_%d.webp' % (name, st); save(S, os.path.join(OUT, fn)); M['files'].append(fn); M['cols'] = cols
        del allf
        m0 = build(name, 0, 0, 0)
        M['pts'] = {k: [round(float(v), 2) for v in p] for k, (p, _) in m0.points.items()}
        M['seats'] = [[r, round(x * disp, 2), round(y * disp, 2), round(z * disp, 2)] for r, x, y, z in SEATS.get(name, [])]
        M['top'] = round(-bb[2], 1); M['lift'] = LIFT[name]
        M['half'] = round(max(abs(bb[0]), abs(bb[1])) * .8, 1)
        # break-apart wreck
        rs = [(rig.collapse(build(name, 0, 0, 2).prims, fr, sum(map(ord, name)), 50), d / 8 * math.tau) for fr in range(3) for d in range(0, 8, 2)]
        rb = rig.bounds_for(rs); rbox = rig.box_for(rb, P)
        rf = pool.map(_wreck_job, [(name, d, fr, rbox, P) for d in range(8) for fr in range(3)])
        cx0, cy0, cx1, cy1 = crop_box([rf]); rf = [q[cy0:cy1, cx0:cx1] for q in rf]
        S, cols, rows = grid(rf, 3, cx1 - cx0, cy1 - cy0)
        fn = 'machine_%s_wreck.webp' % name; save(S, os.path.join(OUT, fn))
        M['wreck'] = dict(file=fn, w=cx1 - cx0, h=cy1 - cy0, ax=round(-rbox[0] * P - cx0, 2), ay=round(-rbox[1] * P - cy0, 2), nc=3, cols=cols, dirs=8)
        meta[name] = M
        print('baked machine %-12s %6.1fs cell %dx%d (%.1f MB / stage)' % (name, time.time() - t0, W, H, W * H * 4 * 160 / 1e6), flush=True)
    return meta
