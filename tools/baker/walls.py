"""v5.8 walls, gates and ramps (player Bone Walls, fort gates, wall ramps) and the Act II stronghold
(Bone Curtain Wall, Ossuary Gatehouse, Bone Palisade), each with damage stages and rubble.

Wall pieces are auto-tiled by a 4-bit neighbour mask (N=1, E=2, S=4, W=8). Each arm runs to the tile edge with
the same cross-section and brick module, so neighbouring pieces join seamlessly. Ghost copies of the neighbours'
arms cast shadows / AO but are invisible, and each tile keeps only the ground shadow over its own square (plus
the open sides), so overlapping sprites never double-darken.
"""
import math, random
import numpy as np
from baker import Model, trace, downsample, screen_bounds, C, CH
from materials import shade
import bones
from bones import skull
from rig import V

TAU = math.tau
N_, E_, S_, W_ = 1, 2, 4, 8
DIRS = [(N_, 0, -1), (E_, 1, 0), (S_, 0, 1), (W_, -1, 0)]
WALL_Z = 22 / C          # walkway height used by wall-ramps.js (22 screen px)
STAGE_DMG = (0, .35, .65, 1.0)


def R_(*k): return random.Random('-'.join(map(str, k)))


# ---------------------------------------------------------------- player Bone Wall
LV_MAT = ['dstone', 'stone', 'block', 'block', 'block']


def arm_boxes(m, dx, dy, half, t, H, mat, R, stage, lvl, ghost=False):
    """one arm from the tile centre to the edge (or into the neighbour for ghosts)."""
    L = half if not ghost else half * 2
    cx, cy = dx * L / 2, dy * L / 2
    if ghost: cx, cy = dx * (half + L / 2), dy * (half + L / 2)
    sx, sy = (L, t) if dx else (t, L)
    kw = dict(visible=not ghost)
    m.box((cx, cy, 2.5), (sx + (0 if dx else 4), sy + (4 if dx else 0), 5), 'dstone', **kw)
    if ghost or stage < 2:
        m.box((cx, cy, H / 2), (sx, sy, H), mat, **kw)
        m.box((cx, cy, H + 1), (sx + (0 if dx else 2), sy + (2 if dx else 0), 2), 'block', **kw)
        return [H] * 2
    # crumbling: two sub-blocks with broken, uneven tops
    hs = []
    for k in range(2):
        f0 = k / 2
        h = H - R.uniform(2, 9) * (stage - 1) - (R.uniform(0, 8) if stage == 3 else 0)
        hs.append(h)
        c = (dx * (half * (f0 + .25)), dy * (half * (f0 + .25)))
        s2 = (L / 2, t) if dx else (t, L / 2)
        m.box((c[0], c[1], h / 2), (s2[0], s2[1], h), mat)
        m.box((c[0] + R.uniform(-1, 1), c[1] + R.uniform(-1, 1), h + .6), (s2[0] * .8, s2[1] * .7, 2.2), 'rubble', rot=(R.uniform(-12, 12), R.uniform(-12, 12), R.uniform(-15, 15)))
    return hs


def merlons_on(m, dx, dy, half, t, z, R, lost, mat='block'):
    for k, a in enumerate((4, 12)):
        for side in (-1, 1):
            if R.random() < lost: continue
            x = dx * a + (0 if dx else side * (t / 2 - 1.5)); y = dy * a + (side * (t / 2 - 1.5) if dx else 0)
            m.box((x, y, z + 3), (5 if dx else 3, 3 if dx else 5, 6), mat, rot=(R.uniform(-6, 6) * (lost > 0), R.uniform(-6, 6) * (lost > 0), 0))


def bone_wall(mask, lvl, stage, ghost_neighbours=True):
    m = Model('wall'); R = R_('w', mask, lvl, stage)
    half, t, H = 16, 18, WALL_Z
    mat = LV_MAT[lvl]; lost = (0, .25, .55, .8)[stage]
    conn = [(b, dx, dy) for b, dx, dy in DIRS if mask & b]
    straight = mask in (N_ | S_, E_ | W_)
    tops = []
    for b, dx, dy in conn:
        tops += arm_boxes(m, dx, dy, half, t, H, mat, R, stage, lvl)
        merlons_on(m, dx, dy, half, t, min(tops[-2:]) + 1, R, lost)
        if ghost_neighbours: arm_boxes(m, dx, dy, half, t, H, mat, R, 0, lvl, ghost=True)
    if not straight:
        # pier / bastion where the run turns, branches or ends
        hp = H + (4 if conn else 6) - (R.uniform(3, 10) if stage >= 2 else 0)
        if not conn:
            m.cyl((0, 0, 2.5), 28, 5, 'dstone'); m.cyl((0, 0, hp / 2), 24, hp, mat); m.cyl((0, 0, hp + 1), 26, 2, 'block')
            for i in range(8):
                if R.random() < lost: continue
                a = i / 8 * TAU; m.box((math.cos(a) * 11, math.sin(a) * 11, hp + 4.5), (4, 5, 5), 'block', rot=(0, 0, math.degrees(a)))
        else:
            m.box((0, 0, 2.5), (t + 8, t + 8, 5), 'dstone')
            m.box((0, 0, hp / 2), (t + 4, t + 4, hp), mat)
            m.box((0, 0, hp + 1), (t + 6, t + 6, 2.4), 'block')
            for (sx, sy) in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                if R.random() < lost: continue
                m.box((sx * (t / 2 + 1), sy * (t / 2 + 1), hp + 4.5), (4.5, 4.5, 6), 'block')
        # skull keystone on the camera (south) face, glowing from level 2
        if R.random() > lost * .7:
            skull(m, (0, (12 if conn else 12.5), hp * .62), .62 + .05 * lvl, 90, 'eye' if lvl >= 2 else 'void')
        if lvl >= 4: 
            from models import crystal
            crystal(m, (0, 0, hp + 8), 9, 4.6, 'ley')
    # level dressing on the camera-facing faces
    for b, dx, dy in conn:
        f_y = t / 2 + .6   # south face offset for E-W arms
        if dx:   # E/W arm: south face visible
            if lvl >= 1 and R.random() > lost * .6 and (dx > 0 or mask & E_ == 0):   # femur buttress leaning on the south face
                x = dx * 9
                bones.limb(m, (x, f_y + 8, 1), (x, f_y + .5, H * .72), 2.8, 2.2)
                m.sphere((x, f_y + 8, 1.4), 3.6, 'bone'); m.sphere((x, f_y + .8, H * .72), 3.2, 'bone')
            for a in (5, 11):
                if lvl >= 2 and R.random() > lost * .5:
                    skull(m, (dx * (a + 3), f_y, H - 5), .42, 90, 'void' if lvl < 4 else 'eye')
            if lvl >= 3:
                m.box((dx * 8, f_y - .2, H * .45), (16, 1, 1.8), 'iron')
                for a in (3, 9, 15):
                    if R.random() > lost: bones.limb(m, (dx * a, 0, H + 2), (dx * a, -4, H + 10), 2.2, .3)
            if lvl >= 4:
                m.box((dx * 8, f_y + .1, H * .62), (14, .8, 1.2), 'ley')
        else:    # N/S arm: east/west faces barely visible, dress the top
            if lvl >= 3:
                for a in (4, 12):
                    if R.random() > lost: bones.limb(m, (t / 2 - 2, dy * a, H + 2), (t / 2 + 4, dy * a, H + 9), 2.2, .3)
            if lvl >= 4:
                m.box((t / 2 + .5, dy * 8, H * .6), (.8, 12, 1.2), 'ley')
            if lvl >= 1 and dy > 0 and R.random() > lost * .6:
                bones.limb(m, (t / 2 + 5, dy * 9, 1), (t / 2 + .5, dy * 9, H * .7), 2.6, 2.2)
    if stage >= 2:   # rubble and spilled bones at the foot
        for i in range(3 + stage * 3):
            a = R.uniform(0, TAU); r = R.uniform(10, 20); s = R.uniform(2.5, 5)
            m.box((math.cos(a) * r, math.sin(a) * r * .8 + 4, s * .3), (s, s * .8, s * .6), 'rubble', rot=(R.uniform(-30, 30), R.uniform(-30, 30), R.uniform(0, 90)))
        if stage == 3:
            for i in range(3):
                q = R.uniform(0, TAU); bones.limb(m, (math.cos(q) * 6, 12 + math.sin(q) * 3, 1), (math.cos(q) * 6 + 6, 14, 1.6), 1.8)
            skull(m, (R.uniform(-8, 8), 15, 2.4), .45, R.uniform(0, 360), 'void')
    return m


def rubble_heap(seed, half=16, n=16, mat_mix=('rubble', 'rubble', 'dstone', 'stone', 'block'), h=10, bones_n=3):
    R = R_('rub', seed, half); m = Model('rubble')
    for i in range(n):
        a = R.uniform(0, TAU); r = half * .9 * math.sqrt(R.random()); s = R.uniform(half * .18, half * .38)
        hz = (1 - r / half) * h * .5
        m.box((math.cos(a) * r, math.sin(a) * r, hz + s * .25), (s, s * R.uniform(.6, 1.2), s * R.uniform(.4, .8)), R.choice(mat_mix),
              rot=(R.uniform(-35, 35), R.uniform(-35, 35), R.uniform(0, 360)))
    for i in range(bones_n):
        q = R.uniform(0, TAU); c = (R.uniform(-half * .6, half * .6), R.uniform(-half * .6, half * .6))
        bones.limb(m, (c[0], c[1], 1.4), (c[0] + math.cos(q) * half * .5, c[1] + math.sin(q) * half * .5, 2), 2)
    skull(m, (R.uniform(-half * .4, half * .4), R.uniform(-half * .3, half * .4), 3), half / 32, R.uniform(0, 360), 'void')
    return m


# ---------------------------------------------------------------- ramps (4 headings: the high end points to the wall)
def ramp(dirk, stage):
    m = Model('ramp'); R = R_('ramp', dirk, stage)
    ang = [-90, 0, 90, 180][dirk]           # N, E, S, W
    H = WALL_Z; n = 8
    with m.group((0, 0, 0), rz=ang):
        for i in range(n):
            x = -16 + (i + .5) * 32 / n; z = (i + 1) * H / n
            drop = (R.uniform(0, 5) if stage and R.random() < .4 else 0)
            m.box((x, 0, (z - drop) / 2), (32 / n + .2, 20, z - drop), 'block' if i % 2 else 'stone')
        for side in (-1, 1):
            for k in range(3):
                x = -12 + k * 12; z = (k + 1) * H / 3.2
                if stage and R.random() < .35: continue
                bones.limb(m, (x, side * 10.5, z), (x, side * 10.5, z + 7), 2.4, 2.0)
                m.sphere((x, side * 10.5, z + 7.5), 3, 'bone')
            bones.limb(m, (-12, side * 10.5, H / 3.2 + 7), (12, side * 10.5, 3 * H / 3.2 + 7), 1.8, 1.8)
        if stage:
            for i in range(5):
                m.box((R.uniform(-16, 0), R.uniform(-14, 14), 1.2), (3, 3, 2), 'rubble', rot=(0, 0, R.uniform(0, 90)))
    return m


# ---------------------------------------------------------------- fort gate arch (spans the 2-tile gap between end posts)
def fort_gate(orient, stage, rubble=False):
    """orient 0: gap along x (north / south sides), 1: gap along y (east / west sides)."""
    m = Model('gate'); R = R_('gate', orient, stage, rubble)
    H = WALL_Z; lost = (0, .25, .55, .8)[stage]
    with m.group((0, 0, 0), rz=0 if orient == 0 else 90):
        if rubble:
            for i in range(22):
                a = R.uniform(0, TAU); r = R.uniform(0, 30); s = R.uniform(4, 8)
                m.box((math.cos(a) * r * 1.3, math.sin(a) * r * .5, s * .3), (s, s * .8, s * .6), R.choice(['rubble', 'block', 'stone', 'rubble']), rot=(R.uniform(-30, 30), R.uniform(-30, 30), R.uniform(0, 90)))
            bones.limb(m, (-20, 4, 2), (14, -3, 3), 3.2); skull(m, (6, 6, 4), .9, 70, 'void')
            m.box((10, -6, 2), (16, 2, 12), 'iron', rot=(80, 0, 20))
            return m
        tilt = (0, 2, 6, 12)[stage]
        for s in (-1, 1):   # gate towers on the end piers
            x = s * 44
            hh = H + 30 - (R.uniform(4, 12) if stage >= 2 else 0)
            m.box((x, 0, hh / 2), (14, 16, hh), 'block')
            m.box((x, 0, hh + 1.5), (17, 19, 3), 'block')
            for (a, b) in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                if R.random() > lost: m.box((x + a * 6, b * 7, hh + 6), (4, 4, 6), 'block')
            bones.limb(m, (x - s * 6, 9, 4), (x - s * 6, 9, hh - 4), 2.6, 2.2)
            skull(m, (x, 9.5, hh - 8), .7, 90, 'eye')
            m.sphere((x, 9, hh - 18), 3.4, 'ley')
        with m.group((0, 0, 0), ry=tilt * (1 if R.random() < .5 else -1)):
            # jawbone arch with a skull keystone
            bones.jaw_arch(m, (0, 3, H + 4), 38, 22, 0, 4.2, 7, R, lost)
            m.box((0, 0, H + 26), (78 - stage * 6, 12, 5), 'block')
            skull(m, (0, 7, H + 24), 1.25, 90, 'eye' if stage < 3 else 'void')
            # raised portcullis: iron grid with bone teeth hanging under the lintel
            for k in range(9):
                x = -28 + k * 7
                if R.random() < lost * .6: continue
                m.box((x, -1, H + 17), (1.6, 1.6, 14), 'iron')
                bones.limb(m, (x, -1, H + 10), (x, -1, H + 6), 2.2, .3)
            for z in (H + 13, H + 21): m.box((0, -1, z), (60, 1.4, 1.4), 'iron')
        if stage >= 2:
            for i in range(4 + stage * 3):
                m.box((R.uniform(-30, 30), R.uniform(-8, 10), 1.5), (4, 4, 3), 'rubble', rot=(R.uniform(-20, 20), 0, R.uniform(0, 90)))
    return m


# ---------------------------------------------------------------- Act II stronghold
SW_H = 52


def curtain_wall(mask, stage, ghost_neighbours=True):
    m = Model('curtain'); R = R_('cw', mask, stage)
    half, t, H = 32, 40, SW_H; lost = (0, .25, .55, .8)[stage]
    conn = [(b, dx, dy) for b, dx, dy in DIRS if mask & b]
    for b, dx, dy in conn:
        L = half; cx, cy = dx * L / 2, dy * L / 2
        sx, sy = (L, t) if dx else (t, L)
        m.box((cx, cy, 4), (sx + (0 if dx else 6), sy + (6 if dx else 0), 8), 'dstone')
        if stage < 2:
            m.box((cx, cy, H / 2), (sx, sy, H), 'dstone')
        else:
            for k in range(4):
                h = H - R.uniform(3, 12) * (stage - 1) - (R.uniform(0, 14) if stage == 3 else 0)
                c = (dx * half * (k / 4 + .125), dy * half * (k / 4 + .125)); s2 = (L / 4 + .1, t) if dx else (t, L / 4 + .1)
                m.box((c[0], c[1], h / 2), (s2[0], s2[1], h), 'dstone')
        if ghost_neighbours:
            gx, gy = dx * half * 1.5, dy * half * 1.5
            m.box((gx, gy, H / 2), (sx, sy, H), 'dstone', visible=False)
        for k in range(4):   # merlons
            a = k * 8 + 4
            for side in (-1, 1):
                if R.random() < lost: continue
                x = dx * a + (0 if dx else side * (t / 2 - 2)); y = dy * a + (side * (t / 2 - 2) if dx else 0)
                m.box((x, y, H + 4), (6 if dx else 4, 4 if dx else 6, 8), 'block')
        if dx:   # flying ribs and a skull frieze on the camera-facing face
            for a in (8, 24):
                if R.random() > lost * .7:
                    bones.rib(m, (dx * a, t / 2 + 12, 1), (dx * a, t / 2 + 8, H * .6), (dx * a, t / 2 + .5, H * .85), 3.4, 2.6, 6)
            for a in (4, 12, 20, 28):
                if R.random() > lost * .5: skull(m, (dx * a, t / 2 + .5, H - 7), .6, 90, 'void' if a % 8 else 'ember')
        elif dy > 0:
            if R.random() > lost * .7: bones.rib(m, (t / 2 + 12, dy * 16, 1), (t / 2 + 8, dy * 16, H * .6), (t / 2 + .5, dy * 16, H * .85), 3.4, 2.6, 6)
    if mask not in (N_ | S_, E_ | W_):
        hp = H + 14 - (R.uniform(4, 14) if stage >= 2 else 0)
        m.cyl((0, 0, 5), t + 18, 10, 'dstone'); m.cyl((0, 0, hp / 2), t + 10, hp, 'block'); m.cyl((0, 0, hp + 1.5), t + 14, 3, 'block')
        for i in range(10):
            if R.random() < lost: continue
            a = i / 10 * TAU; m.box((math.cos(a) * (t / 2 + 4), math.sin(a) * (t / 2 + 4), hp + 6), (5, 6, 8), 'block', rot=(0, 0, math.degrees(a)))
        skull(m, (0, t / 2 + 5, hp * .6), 1.1, 90, 'ember' if stage < 3 else 'void')
    if stage >= 2:
        for i in range(4 + stage * 4):
            a = R.uniform(0, TAU); r = R.uniform(20, 38); s = R.uniform(4, 9)
            m.box((math.cos(a) * r, math.sin(a) * r * .7 + 10, s * .3), (s, s * .8, s * .6), 'rubble', rot=(R.uniform(-30, 30), R.uniform(-30, 30), R.uniform(0, 90)))
    return m


def gatehouse(orient, stage, rubble=False):
    """Ossuary Gatehouse (4x4). orient 0: the passage runs east-west (wall line north-south), 1: north-south."""
    m = Model('gatehouse'); R = R_('gh', orient, stage, rubble); lost = (0, .25, .55, .8)[stage]
    with m.group((0, 0, 0), rz=0 if orient == 0 else 90):
        if rubble:
            for i in range(46):
                a = R.uniform(0, TAU); r = 60 * math.sqrt(R.random()); s = R.uniform(6, 14)
                m.box((math.cos(a) * r * .7, math.sin(a) * r, (1 - r / 60) * 8 + s * .3), (s, s * .8, s * .6), R.choice(['rubble', 'dstone', 'block', 'rubble']),
                      rot=(R.uniform(-35, 35), R.uniform(-35, 35), R.uniform(0, 90)))
            for s in (-1, 1): m.cyl((0, s * 44, 10), 30, 20, 'block', rot=(R.uniform(-10, 10), R.uniform(-10, 10), 0))
            for i in range(6):
                q = R.uniform(0, TAU); bones.limb(m, (R.uniform(-30, 30), R.uniform(-40, 40), 3), (R.uniform(-30, 30), R.uniform(-40, 40), 4), 3.6)
            skull(m, (6, 10, 6), 2.0, 80, 'void')
            return m
        H = 74
        # flanking drum towers along the wall line (y)
        for s in (-1, 1):
            hh = 104 - (R.uniform(8, 26) if stage >= 2 else 0) - (12 if stage == 3 and s > 0 else 0)
            m.cyl((0, s * 44, 6), 50, 12, 'dstone'); m.cyl((0, s * 44, hh / 2), 42, hh, 'block'); m.cyl((0, s * 44, hh + 2), 48, 4, 'block')
            for i in range(10):
                if R.random() < lost: continue
                a = i / 10 * TAU; m.box((math.cos(a) * 21, s * 44 + math.sin(a) * 21, hh + 8), (6, 7, 9), 'block', rot=(0, 0, math.degrees(a)))
            if stage < 3 or s < 0:
                m.cone((0, s * 44, hh + 22), 40, 30, .05, 'roof')
            for k in range(3):
                skull(m, (21, s * 44 + (k - 1) * 9, hh - 16), .9, 0, 'ember' if k == 1 else 'void')
            bones.helix_spine(m, 8, hh - 10, 22, 22, 1.1, s * .8, 14, 4.6)
        # gate block with passage
        m.box((0, 0, H / 2 + 20), (54, 50, H - 40), 'dstone')
        for s in (-1, 1): m.box((0, s * 22, 20), (54, 8, 40), 'dstone')
        bones.jaw_arch(m, (27.5, 0, 0), 18, 38, 90, 5.4, 8, R, lost)
        m.box((27.5, 0, 2), (2, 34, 2), 'void')
        # closed bone portcullis inside the passage
        open_ = (0, 0, .3, .6)[stage]
        for k in range(7):
            if R.random() < lost * .5: continue
            m.box((26, -15 + k * 5, 18 + open_ * 20), (2, 2, 36 - open_ * 10), 'iron')
            bones.limb(m, (26, -15 + k * 5, 1 + open_ * 22), (26, -15 + k * 5, -2 + open_ * 22), 2.6, .4) if open_ < .5 else None
        for z in (8, 20, 32):
            m.box((26, 0, z + open_ * 20), (2, 34, 2), 'bone')
        skull(m, (28, 0, H - 4), 2.2, 0, 'ember' if stage < 3 else 'void')
        for k in range(9):
            if R.random() < lost: continue
            m.box((0, -24 + k * 6, H + 4), (50, 4, 8), 'block') if k % 2 == 0 else None
        for s in (-1, 1): m.sphere((29, s * 14, 46), 5, 'ember')
        if stage >= 2:
            for i in range(8 + stage * 5):
                a = R.uniform(0, TAU); r = R.uniform(30, 64); s = R.uniform(5, 11)
                m.box((math.cos(a) * r * .8 + 10, math.sin(a) * r, s * .3), (s, s * .8, s * .6), 'rubble', rot=(R.uniform(-30, 30), R.uniform(-30, 30), R.uniform(0, 90)))
    return m


def palisade(mask, stage):
    m = Model('palisade'); R = R_('pal', mask, stage); lost = (0, .2, .45, .7)[stage]
    conn = [(b, dx, dy) for b, dx, dy in DIRS if mask & b]
    pts = [(0, 0)]
    for b, dx, dy in conn:
        pts += [(dx * 6, dy * 6), (dx * 12, dy * 12)]
    if not conn: pts += [(-7, 3), (7, -3), (0, 7)]
    for i, (x, y) in enumerate(pts):
        if i and R.random() < lost: 
            bones.limb(m, (x, y, 1.2), (x + R.uniform(-8, 8), y + R.uniform(-4, 4), 1.6), 3)
            continue
        h = 30 + R.uniform(-4, 6) - (R.uniform(0, 12) if stage >= 2 else 0)
        lean = R.uniform(-6, 6) + (R.uniform(-15, 15) if stage >= 2 else 0)
        bones.limb(m, (x, y, 0), (x + lean * .1, y - 2, h), 4.4, 2.6)
        m.cone((x + lean * .1, y - 2, h + 4), 3, 8, .05, 'bone')
        if i % 3 == 0: skull(m, (x + lean * .1, y - 2, h + 1), .7, 90, 'void')
    for b, dx, dy in conn:
        for z in (9, 20):
            if R.random() < lost: continue
            bones.limb(m, (0, 0, z), (dx * 16, dy * 16, z + R.uniform(-1, 1)), 2.2, 2.2, 'wood')
    if stage >= 2:
        for i in range(4):
            m.box((R.uniform(-10, 10), R.uniform(-4, 12), 1), (4, 3, 2), 'rubble', rot=(0, 0, R.uniform(0, 90)))
    return m


# ---------------------------------------------------------------- rendering with shadow ownership
def render_piece(m, box, P, SS, own=None, damage=0.0, seed=0, ao=(9, 12.0)):
    prims = m.prims
    flags = [(1 if p.visible else 0) | (2 if p.shadow else 0) for p in prims]
    G = trace(prims, box, P, SS, ao=ao, flags=flags)
    img = shade(G, prims, {'damage': damage}, seed=seed)
    if own is not None:
        x0, y0, W, H = box
        Hs, Ws = img.shape[:2]
        xs = x0 + (np.arange(Ws) + .5) / (P * SS); ys = y0 + (np.arange(Hs) + .5) / (P * SS)
        X, Y = np.meshgrid(xs, ys)
        gx0, gx1, gy0, gy1 = own
        keep = (X >= gx0) & (X <= gx1) & (Y >= gy0) & (Y <= gy1)
        ground = G[..., CH['A']] <= .5
        img[ground & ~keep, 3] = 0
    return downsample(img, SS)


def own_region(mask, half):
    inf = 1e9
    return (-half if mask & W_ else -inf, half if mask & E_ else inf, -half if mask & N_ else -inf, half if mask & S_ else inf)


def bounds(models):
    bs = [screen_bounds([p for p in m.prims if p.visible]) for m in models]
    return min(b[0] for b in bs), max(b[1] for b in bs), min(b[2] for b in bs), max(b[3] for b in bs)


def box_of(b, P, pad=2, clamp=None):
    x0, x1, y0, y1 = b
    if clamp: x0, x1, y0, y1 = max(x0, clamp[0]), min(x1, clamp[1]), max(y0, clamp[2]), min(y1, clamp[3])
    W = int(math.ceil((x1 - x0) * P)) + 2 * pad; H = int(math.ceil((y1 - y0) * P)) + 2 * pad
    return (x0 - pad / P, y0 - pad / P, W, H)


# ---------------------------------------------------------------- bake (called by bake2.py)
GROUPS = {}


def _job(a):
    kind, key, box, P = a
    m, own, dmg = PIECES[kind][key]()
    return render_piece(m, box, P, 3, own, dmg, seed=hash(key) & 7 if False else 0)


def _pieces():
    P = {}
    P['wall'] = {}
    for lvl in range(5):
        for st in range(4):
            for mask in range(16):
                P['wall']['%d_%d_%d' % (lvl, st, mask)] = (lambda mask=mask, lvl=lvl, st=st: (bone_wall(mask, lvl, st), own_region(mask, 16), STAGE_DMG[st]))
    for v in range(3): P['wall']['rubble_%d' % v] = (lambda v=v: (rubble_heap(v, 16, 14, h=8), None, 1.0))
    P['ramp'] = {}
    for d in range(4):
        for st in range(2): P['ramp']['%d_%d' % (d, st)] = (lambda d=d, st=st: (ramp(d, st), None, (0, .6)[st]))
    P['gate'] = {}
    for o in range(2):
        for st in range(4): P['gate']['%d_%d' % (o, st)] = (lambda o=o, st=st: (fort_gate(o, st), None, STAGE_DMG[st]))
        P['gate']['%d_r' % o] = (lambda o=o: (fort_gate(o, 3, True), None, 1.0))
    P['curtain'] = {}
    for st in range(4):
        for mask in range(16): P['curtain']['%d_%d' % (st, mask)] = (lambda mask=mask, st=st: (curtain_wall(mask, st), own_region(mask, 32), STAGE_DMG[st]))
    for v in range(2): P['curtain']['rubble_%d' % v] = (lambda v=v: (rubble_heap(10 + v, 32, 26, h=16, bones_n=4), None, 1.0))
    P['gatehouse'] = {}
    for o in range(2):
        for st in range(4): P['gatehouse']['%d_%d' % (o, st)] = (lambda o=o, st=st: (gatehouse(o, st), None, STAGE_DMG[st]))
        P['gatehouse']['%d_r' % o] = (lambda o=o: (gatehouse(o, 3, True), None, 1.0))
    P['palisade'] = {}
    for st in range(4):
        for mask in range(16): P['palisade']['%d_%d' % (st, mask)] = (lambda mask=mask, st=st: (palisade(mask, st), own_region(mask, 16), STAGE_DMG[st]))
    for v in range(2): P['palisade']['rubble_%d' % v] = (lambda v=v: (rubble_heap(20 + v, 16, 8, mat_mix=('rubble', 'wood'), h=4, bones_n=6), None, 1.0))
    return P


PIECES = _pieces()
SCALE = {'wall': 2.0, 'ramp': 2.0, 'gate': 2.0, 'curtain': 1.5, 'gatehouse': 1.5, 'palisade': 2.0}
CLAMP = {'wall': (-34, 40, -80, 34), 'curtain': (-60, 70, -110, 60), 'palisade': (-30, 34, -60, 30)}


def bake(pool, OUT):
    import time, os
    from PIL import Image
    from bake2 import grid, save, crop_box
    meta = {}
    for kind, items in PIECES.items():
        t0 = time.time(); P = SCALE[kind]; keys = list(items)
        ms = [items[k]()[0] for k in keys[::max(1, len(keys) // 24)]]
        b = bounds(ms); box = box_of(b, P, 2, CLAMP.get(kind))
        frames = pool.map(_job, [(kind, k, box, P) for k in keys], chunksize=2)
        cx0, cy0, cx1, cy1 = crop_box([frames])
        frames = [f[cy0:cy1, cx0:cx1] for f in frames]
        W, H = cx1 - cx0, cy1 - cy0
        S, cols, rows = grid(frames, 16 if kind in ('wall', 'curtain', 'palisade') else 1, W, H)
        fn = 'walls_%s.webp' % kind; save(S, os.path.join(OUT, fn), 90)
        meta[kind] = dict(file=fn, P=P, w=W, h=H, ax=round(-box[0] * P - cx0, 2), ay=round(-box[1] * P - cy0, 2), cols=cols, rows=rows,
                          idx={k: i for i, k in enumerate(keys)})
        print('baked walls %-10s %3d pieces %5.1fs cell %dx%d' % (kind, len(keys), time.time() - t0, W, H), flush=True)
    meta['wallZ'] = round(WALL_Z, 3)
    return meta
