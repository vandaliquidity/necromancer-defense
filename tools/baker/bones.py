"""Necromantic bone kit: ribs, flying ribs, spines, tusks, femur posts, jaw arches, skull friezes.

Everything is built from the same primitives as the stone models (tapered cylinders, spheres, small boxes) and
uses the procedural aged-bone material ('bone'); sockets/eyes use the ley-green emissive only where it fits.
`add_bones(name, m, lvl, dmg, R)` is called by models.build() for every building (intact and damaged).
Positions are model units before the per-building SCALE; bone stays an accent on stone.
"""
import math
import numpy as np

TAU = math.tau


def _frame(v):
    L = float(np.linalg.norm(v))
    th = math.degrees(math.acos(max(-1, min(1, v[2] / L)))); ph = math.degrees(math.atan2(v[1], v[0]))
    return L, th, ph


def limb(m, a, b, d0, d1=None, mat='bone'):
    """tapered bone segment from a (diameter d0) to b (diameter d1)."""
    a = np.array(a, float); b = np.array(b, float); v = b - a
    if np.linalg.norm(v) < 1e-6: return
    L, th, ph = _frame(v); c = (a + b) / 2
    d1 = d0 if d1 is None else d1
    if abs(d1 - d0) < 1e-6: m.cyl(tuple(c), d0, L, mat, rot=(0, th, ph))
    else: m.cone(tuple(c), d0, L, max(.04, d1 / d0), mat, rot=(0, th, ph))


def chain(m, pts, d0, d1=None, mat='bone', joints=True, skip=None, R=None):
    """polyline of tapered segments with ball joints; skip = probability of a missing segment (damage)."""
    n = len(pts) - 1; d1 = d0 if d1 is None else d1
    for i in range(n):
        da = d0 + (d1 - d0) * i / n; db = d0 + (d1 - d0) * (i + 1) / n
        if skip and R and R.random() < skip: continue
        limb(m, pts[i], pts[i + 1], da, db, mat)
        if joints and i > 0: m.sphere(tuple(pts[i]), da * 1.12, mat)


def bez(p0, p1, p2, n):
    p0, p1, p2 = (np.array(p, float) for p in (p0, p1, p2))
    return [(1 - t) ** 2 * p0 + 2 * (1 - t) * t * p1 + t * t * p2 for t in np.linspace(0, 1, n + 1)]


def rib(m, p0, p1, p2, d0=2.6, d1=None, n=6, skip=0, R=None):
    chain(m, bez(p0, p1, p2, n), d0, d1, skip=skip, R=R)


def arch(m, c, rx, rz, rot_z=0, d=2.8, n=8, t0=0, t1=180, d1=None, skip=0, R=None):
    """half-ellipse arch in the local x-z plane around centre c (rotated about z by rot_z)."""
    with m.group(c, rz=rot_z):
        pts = [(rx * math.cos(math.radians(t)), 0, rz * math.sin(math.radians(t))) for t in np.linspace(t0, t1, n + 1)]
        chain(m, pts, d, d1, skip=skip, R=R)


def hoops(m, xs, ry, h, z=0, d=2.2, n=7, base_y=0):
    """ribcage hoops: half-ellipses in the y-z plane at the given x offsets (spine runs along x)."""
    for x in xs:
        pts = [(x, ry * math.cos(math.radians(t)), z + h * math.sin(math.radians(t))) for t in np.linspace(0, 180, n + 1)]
        chain(m, pts, d, d * .8)


def skull(m, pos, s=1.0, rz=0, eyes='eye', mat='bone'):
    x, y, z = pos
    with m.group((x, y, z), rz=rz):
        m.sphere((0, 0, 0), (7 * s, 6.4 * s, 6.6 * s), mat)
        m.box((1.8 * s, 0, -3.4 * s), (4 * s, 4.6 * s, 2.6 * s), mat)
        m.sphere((3.0 * s, -1.4 * s, .4 * s), 1.9 * s, eyes)
        m.sphere((3.0 * s, 1.4 * s, .4 * s), 1.9 * s, eyes)


def skull_ring(m, z, r, n, s=.6, a0=0, eyes='void', span=TAU, glow_every=0, R=None, skip=0):
    for i in range(n):
        if R and skip and R.random() < skip: continue
        a = a0 + (i + .5) / n * span
        e = 'eye' if glow_every and i % glow_every == 0 else eyes
        skull(m, (math.cos(a) * r, math.sin(a) * r, z), s, math.degrees(a), e)


def femur(m, a, b, d=3.0, mat='bone'):
    a = np.array(a, float); b = np.array(b, float); v = b - a; L = np.linalg.norm(v)
    limb(m, a, b, d * .62, d * .62, mat)
    u = v / L; side = np.cross(u, (0, 0, 1)); side = side / np.linalg.norm(side) if np.linalg.norm(side) > 1e-3 else np.array([1, 0, 0])
    for p in (a, b):
        q = p - u * d * .1 if p is a else p + u * d * .1
        for sg in (-1, 1): m.sphere(tuple(q + side * sg * d * .34), d * .95, mat)


def femur_ring(m, r, z0, h, n, a0=0, d=3.0, lean=.12, skip_angles=(), R=None, skip=0):
    for i in range(n):
        if R and skip and R.random() < skip: continue
        a = a0 + i / n * TAU
        if any(abs(((a - q + math.pi) % TAU) - math.pi) < .2 for q in skip_angles): continue
        c, s = math.cos(a), math.sin(a)
        femur(m, (c * r, s * r, z0), (c * (r + h * lean), s * (r + h * lean), z0 + h), d)


def spine(m, a, b, n=8, d=4.6, taper=.7, side=0.0, mat='bone'):
    """vertebra column from a to b; 'side' adds transverse processes."""
    a = np.array(a, float); b = np.array(b, float); v = b - a; L = np.linalg.norm(v); u = v / L
    th = _frame(v)[1:]
    for i in range(n):
        t = (i + .5) / n; p = a + v * t; dd = d * (1 - (1 - taper) * t); gap = L / n
        m.cyl(tuple(p), dd, gap * .62, mat, rot=(0, th[0], th[1]))
        if side:
            sd = np.cross(u, (0, 0, 1)); sd = sd / np.linalg.norm(sd) if np.linalg.norm(sd) > 1e-3 else np.array([1, 0, 0])
            for sg in (-1, 1): m.sphere(tuple(p + sd * sg * dd * .55), (dd * .5, dd * .5, dd * .4), mat)


def tusk(m, base, direction, length=14, curl=.5, d=3.4, n=5, up=.5, mat='bone'):
    """curved horn: starts at base going along `direction` (xy angle, deg) and curls upward."""
    ph = math.radians(direction); pts = []; x = np.array(base, float); ang = up
    step = length / n
    for i in range(n + 1):
        pts.append(x.copy())
        dirv = np.array([math.cos(ph) * math.cos(ang), math.sin(ph) * math.cos(ang), math.sin(ang)])
        x = x + dirv * step; ang += curl * (math.pi / n)
    chain(m, pts, d, d * .12, mat)


def jaw_arch(m, c, rx, rz, rot_z=0, d=3.4, teeth=7, R=None, skip=0):
    """gate arch of two jawbone halves with a tooth row on the inside."""
    with m.group(c, rz=rot_z):
        pts = [(rx * math.cos(math.radians(t)), 0, rz * math.sin(math.radians(t))) for t in np.linspace(0, 180, 11)]
        chain(m, pts, d * 1.1, d * .75)
        for i in range(1, 10):
            if R and skip and R.random() < skip: continue
            t = math.radians(i * 18); x, z = (rx - d * .55) * math.cos(t), (rz - d * .55) * math.sin(t)
            tang = (-math.sin(t) * (rx - d * .55), math.cos(t) * (rz - d * .55))
            nx, nz = -x / (rx - d * .55 + 1e-6), -z / (rz - d * .55 + 1e-6)
            m.cone((x + nx * 1.5, 0, z + nz * 1.5), d * .55, d * 1.5, .25, 'bone', rot=(0, math.degrees(math.atan2(nx, nz)), 0))


def niche(m, pos, rz, w=7, h=9, ley=False):
    """ossuary niche in a wall: dark recess, a small skull and a bone stack (sticks out ~1.5)."""
    x, y, z = pos
    with m.group((x, y, z), rz=rz):
        m.box((0, 0, 0), (2.4, w, h), 'void')
        m.box((1.0, 0, h / 2 + .6), (3.2, w + 3, 1.6), 'block')
        skull(m, (1.6, 0, -h * .1), .45, 0, 'eye' if ley else 'void')
        m.cyl((1.6, w * .25, -h * .33), 1.4, w * .7, 'bone', rot=(90, 0, 0))


def bone_pile(m, c, R, n=5, r=6, s=.5, dmgskulls=True):
    cx, cy, cz = c
    for i in range(n):
        a = R.random() * TAU; rr = R.uniform(0, r)
        p = (cx + math.cos(a) * rr, cy + math.sin(a) * rr, cz + 1.2)
        if i % 3 == 0 and dmgskulls: skull(m, (p[0], p[1], cz + 2.0), s, R.uniform(0, 360), 'void')
        else:
            q = R.uniform(0, TAU); l = R.uniform(5, 9)
            limb(m, (p[0] - math.cos(q) * l / 2, p[1] - math.sin(q) * l / 2, cz + 1.4), (p[0] + math.cos(q) * l / 2, p[1] + math.sin(q) * l / 2, cz + R.uniform(1.4, 3.2)), 1.7)


def litter(m, R, r0, r1, n, z=0.8):
    """loose bones lying around a ruined foot (damaged variants)."""
    for i in range(n):
        a = R.random() * TAU; r = R.uniform(r0, r1); q = R.uniform(0, TAU); l = R.uniform(4, 8)
        x, y = math.cos(a) * r, math.sin(a) * r
        if i % 4 == 0: skull(m, (x, y, z + 2.2), R.uniform(.4, .55), R.uniform(0, 360), 'void')
        else: limb(m, (x - math.cos(q) * l / 2, y - math.sin(q) * l / 2, z + 1), (x + math.cos(q) * l / 2, y + math.sin(q) * l / 2, z + 1.3), 1.8)


def flying_ribs(m, n, r_foot, z_foot, r_wall, z_wall, a0=0, d=2.8, bulge=1.0, skip=0, R=None):
    for i in range(n):
        a = a0 + i / n * TAU; c, s = math.cos(a), math.sin(a)
        rib(m, (c * r_foot, s * r_foot, z_foot), (c * (r_foot + 3), s * (r_foot + 3), z_wall + 6) if bulge else (c * r_foot, s * r_foot, z_wall),
            (c * r_wall, s * r_wall, z_wall), d, d * .7, 6, skip, R)


def helix_spine(m, z0, z1, r0, r1, turns=1.2, a0=0, n=16, d=4.2):
    for i in range(n):
        t = (i + .5) / n; z = z0 + (z1 - z0) * t; r = r0 + (r1 - r0) * t; a = a0 + t * turns * TAU
        dd = d * (1 - .3 * t)
        m.sphere((math.cos(a) * r, math.sin(a) * r, z), (dd, dd * 1.1, dd * .75), 'bone')
        for sg in (-1, 1):
            m.sphere((math.cos(a) * r + math.sin(a) * sg * dd * .6, math.sin(a) * r - math.cos(a) * sg * dd * .6, z), dd * .45, 'bone')


# ======================================================================== per-building bone detail
def _foot(m, R, dmg, r0, r1, n):
    if dmg: litter(m, R, r0, r1, n)


def b_spike(m, lvl, dmg, R):
    h = 30 + lvl * 6; top = 6 + h
    skull_ring(m, 6 + h * .4, 19.4, 6, .62, a0=.52, R=R, skip=.3 * dmg)
    flying_ribs(m, 4, 27, 6, 19.5, 6 + h * .7, a0=0, d=3.0, skip=.3 * dmg, R=R)
    if lvl >= 1: femur_ring(m, 27, 6, 12, 8, a0=.39, d=2.6, skip_angles=[0, math.pi / 2, math.pi, 1.5 * math.pi], R=R, skip=.3 * dmg)
    _foot(m, R, dmg, 24, 34, 8)
    with m.group((0, 0, top + 4), layer='turret'):
        hoops(m, (-8, -3, 2), 8.5, 8.5, 4, 2.0)
        spine(m, (-10, 0, 13.5), (10, 0, 13.5), 6, 3.0, .8)


def b_catapult(m, lvl, dmg, R):
    femur_ring(m, 27, 6, 12 + lvl * 2, 8, a0=math.radians(45 + 22), d=2.5, skip_angles=[], R=R, skip=.3 * dmg)
    skull_ring(m, 9, 28.8, 8, .55, a0=0, R=R, skip=.3 * dmg)
    _foot(m, R, dmg, 24, 36, 8)
    with m.group((0, 0, 8), layer='turret'):
        hoops(m, (-14, -8, 4), 12.5, 9, 6, 2.2)
        bone_pile(m, (15, 6, 7), R, 5, 5, .45)           # bone ammunition stock beside the cradle
        femur(m, (-3, -12, 8.6), (8, -12, 8.6), 2.6)
        for sg in (-1, 1): tusk(m, (-16, sg * 8, 7), 180 + sg * 38, 12, .5, 3.0, 4, .45)


def b_soulLance(m, lvl, dmg, R):
    skull_ring(m, 15, 22, 8, .6, a0=.2, R=R, skip=.3 * dmg)
    femur_ring(m, 26, 6, 11, 8, a0=.39, d=2.6, R=R, skip=.3 * dmg)
    _foot(m, R, dmg, 25, 34, 7)
    with m.group((0, 0, 22), layer='turret'):
        hoops(m, (-10, -4, 3), 10, 8, 4, 2.0)
        for sg in (-1, 1): tusk(m, (-12, sg * 8, 9), sg * 40, 13, .55, 3.0, 4, .5)
        spine(m, (-14, 0, 14.5), (14, 0, 14.5), 7, 3.2, .75)


def b_mortar(m, lvl, dmg, R):
    skull_ring(m, 12, 27.8, 10, .6, a0=.15, R=R, skip=.3 * dmg)
    femur_ring(m, 30, 5, 10, 10, a0=.31 + .31, d=2.8, R=R, skip=.3 * dmg)
    _foot(m, R, dmg, 27, 36, 8)
    with m.group((0, 0, 17), layer='turret'):
        for sg in (-1, 1):
            rib(m, (-8, sg * 13, 4), (2, sg * 17, 16), (12, sg * 11, 9), 2.6, 2.0, 6)     # jaw cradle
        spine(m, (-14, 0, 9), (-4, 0, 9), 3, 3.0, .8)


def b_sniper(m, lvl, dmg, R):
    h = 66 + lvl * 10; top = 6 + h
    rr = lambda z: 13 * (1 - .3 * (z - 6) / h) + .8
    skull_ring(m, top - 11, rr(top - 11) + .6, 6, .55, a0=.3, R=R, skip=.3 * dmg)
    flying_ribs(m, 4, 21, 6, 12.5, 6 + h * .4, a0=math.radians(0), d=2.8, skip=.3 * dmg, R=R)
    for a in (math.radians(100), math.radians(280)):
        pts = [np.array([math.cos(a) * rr(z), math.sin(a) * rr(z), z]) for z in np.linspace(14, top - 16, 9)]
        for p in pts: m.sphere(tuple(p), (4.2, 4.2, 3.0), 'bone')
    _foot(m, R, dmg, 20, 30, 6)
    with m.group((0, 0, top + 3), layer='turret'):
        hoops(m, (-6,), 6.5, 6, 3, 1.8)
        for x in np.linspace(5, 27, 5): m.sphere((x, 0, 8.2), (3.6, 3.6, 2.4), 'bone')


def b_obelisk(m, lvl, dmg, R):
    h = 54 + lvl * 12; ztop = 9 + h
    for i in range(4):
        a = math.radians(45 + i * 90); c, s = math.cos(a), math.sin(a)
        if dmg and R.random() < .3: continue
        rib(m, (c * 20, s * 20, 20), (c * 21, s * 21, 9 + h * .5), (c * 9, s * 9, 9 + h * .55), 2.8, 2.0, 6)
    skull_ring(m, 17, 26.6 * .77, 4, .6, a0=.0, glow_every=0)
    for i in range(4):
        a = math.radians(i * 90 + 45)
        tusk(m, (math.cos(a) * 5, math.sin(a) * 5, ztop - 2), math.degrees(a), 9, .7, 2.6, 4, 1.0)
    _foot(m, R, dmg, 24, 32, 6)


def b_pyre(m, lvl, dmg, R):
    zt = 30 + lvl * 4
    for i in range(6):
        if dmg and R.random() < .3: continue
        a = i / 6 * TAU + .26; c, s = math.cos(a), math.sin(a)
        rib(m, (c * 12.5, s * 12.5, zt + 5), (c * 17, s * 17, zt + 20), (c * 2, s * 2, zt + 30), 2.5, 1.5, 6)
    skull_ring(m, zt - 4, 15.2, 6, .55, a0=.1, R=R, skip=.3 * dmg)
    _foot(m, R, dmg, 24, 32, 6)


def b_cauldron(m, lvl, dmg, R):
    d = 34 + lvl * 4
    skull_ring(m, 24, d * .5 + 1.4, 8, .6, a0=.2, R=R, skip=.3 * dmg)
    for i in range(3):
        a = i / 3 * TAU + 1.05; c, s = math.cos(a), math.sin(a)
        femur(m, (c * 24, s * 24, 2), (c * 19, s * 19, 14), 3.4)
    for i in range(3):
        a = i / 3 * TAU + 1.05 + .6; c, s = math.cos(a), math.sin(a)
        rib(m, (c * d * .46, s * d * .46, 32), (c * d * .4, s * d * .4, 40), (c * d * .1, s * d * .1, 33), 2.2, 1.6, 5)
    _foot(m, R, dmg, 24, 32, 6)


def b_lich(m, lvl, dmg, R):
    h = 50 + lvl * 8; top = 6 + h
    helix_spine(m, 12, top - 6, 16.5, 13.4, 1.15, a0=1.0, n=14 + lvl * 2, d=4.4)
    skull_ring(m, top - 2, 16.6, 8, .62, a0=.1, R=R, skip=.3 * dmg)
    for i in range(4):
        a = math.radians(45 + i * 90); c, s = math.cos(a), math.sin(a)
        tusk(m, (c * 15, s * 15, top + 3), math.degrees(a), 12, .55, 3.0, 4, .9)
    _foot(m, R, dmg, 24, 30, 6)


def b_bell(m, lvl, dmg, R):
    hp = 34 + lvl * 4; zt = 8 + hp
    for i in range(4):
        a1 = math.radians(45 + i * 90); a2 = math.radians(45 + (i + 1) * 90)
        p1 = np.array([math.cos(a1) * 18, math.sin(a1) * 18, zt - 3]); p2 = np.array([math.cos(a2) * 18, math.sin(a2) * 18, zt - 3])
        mid = (p1 + p2) / 2
        if dmg and R.random() < .3: continue
        rib(m, p1, mid + np.array([0, 0, 11]) + (mid[:2].tolist() + [0]) * np.array([.2, .2, 0]), p2, 2.6, 2.6, 6)
    for i in range(4):
        a = math.radians(45 + i * 90); c, s = math.cos(a), math.sin(a)
        tusk(m, (c * 21, s * 21, zt + 4), math.degrees(a), 12, .6, 3.0, 4, .5)
    skull_ring(m, 14, 24.5, 8, .55, a0=0, R=R, skip=.3 * dmg)
    _foot(m, R, dmg, 24, 32, 6)


def b_beacon(m, lvl, dmg, R):
    h = 40 + lvl * 8; zt = 7 + h
    for i in range(5):
        a = i / 5 * TAU + .3; c, s = math.cos(a), math.sin(a)
        if dmg and R.random() < .3: continue
        rib(m, (c * 9.5, s * 9.5, zt + 2), (c * 16, s * 16, zt + 13), (c * 1.5, s * 1.5, zt + 25), 2.2, 1.6, 6)
    skull_ring(m, 16, 12.4, 6, .55, a0=.2, R=R, skip=.3 * dmg)
    femur_ring(m, 24, 7, 8, 8, a0=.2, d=2.4, R=R, skip=.3 * dmg)
    _foot(m, R, dmg, 22, 30, 5)


def b_pylon(m, lvl, dmg, R):
    n = 4 + lvl; zc = 6 + 8.5 * n
    for i in range(4):
        a = i / 4 * TAU + .2; c, s = math.cos(a), math.sin(a)
        tusk(m, (c * 5, s * 5, zc + 6), math.degrees(a), 14, .8, 2.6, 4, .9)
    femur_ring(m, 25, 6, 9, 6, a0=.5, d=2.4, R=R, skip=.3 * dmg)
    _foot(m, R, dmg, 22, 30, 5)


def b_lantern(m, lvl, dmg, R):
    h = 30 + lvl * 4
    tusk(m, (2, 0, 3 + h - 2), 0, 12, -.7, 2.4, 4, 1.15)
    for i in range(3): m.sphere((0, 0, 8 + i * 5), (4.4, 4.4, 3.2), 'bone')
    femur(m, (-5, 4, 3.5), (-8, 8, 8), 2.2)
    if dmg: litter(m, R, 7, 12, 3)


def b_outpost(m, lvl, dmg, R):
    jaw_arch(m, (0, 12, 9), 9.5, 16, 0, 3.2, R=R, skip=.3 * dmg)
    femur_ring(m, 27, 9, 12, 12, a0=.26, d=2.8, skip_angles=[math.radians(45 + i * 90) for i in range(4)], R=R, skip=.3 * dmg)
    for i in range(4):
        a = math.radians(45 + i * 90); c, s = math.cos(a), math.sin(a)
        tusk(m, (c * 22, s * 22, 46), math.degrees(a), 12, .55, 3.0, 4, .6)
    skull_ring(m, 36, 21.5, 8, .6, a0=.2, R=R, skip=.3 * dmg)
    _foot(m, R, dmg, 26, 34, 8)


def b_harvester(m, lvl, dmg, R):
    rw = 12 + lvl
    for i in range(8):
        a = i / 8 * TAU
        femur(m, (math.cos(a) * 3, 6, 30 + math.sin(a) * 3), (math.cos(a) * rw, 6, 30 + math.sin(a) * rw), 2.4)
    tank_h = 16 + lvl * 4
    for z in (10, 6 + tank_h * .5, 6 + tank_h - 2): m.cyl((14, -14, z), 15.4, 1.6, 'bone')
    tusk(m, (-14, -6, 34), 180, 16, -.8, 3.0, 5, 1.0)
    _foot(m, R, dmg, 22, 30, 5)


def b_merc(m, lvl, dmg, R):
    jaw_arch(m, (math.cos(1.25) * 41, math.sin(1.25) * 41, 3), 12, 21, math.degrees(1.25) + 90, 3.4, R=R, skip=.3 * dmg)
    for x, y in [(-18, -16), (18, -14), (-16, 18)]:
        for k in range(3):
            a = k / 3 * TAU + .3
            femur(m, (x + math.cos(a) * 6, y + math.sin(a) * 6, 5), (x + math.cos(a) * 1.2, y + math.sin(a) * 1.2, 31), 2.6)
    _foot(m, R, dmg, 24, 38, 8)


def b_base(m, lvl, dmg, R):
    # rib-arch buttresses along the nave sides
    for s in (-1, 1):
        for k in range(3):
            if dmg and R.random() < .3: continue
            x = -18 + k * 18
            rib(m, (x, s * 38, 8), (x, s * 40, 42), (x, s * 22.5, 50), 3.2, 2.2, 8)
    # skull keystone and jawbone gate arch
    jaw_arch(m, (0, 26.5, 12), 9, 24, 0, 3.4, R=R, skip=.3 * dmg)
    skull(m, (0, 27, 38), 1.5, 90, 'eye')
    # skull frieze along the plinth front, ossuary niches on the nave faces
    skull_ring(m, 12, 44, 9, .72, a0=.2, span=math.pi * .95 + .2, R=R, skip=.25 * dmg)
    for s in (-1, 1):
        for k in range(2): niche(m, (s * 27.2, 8 - k * 0, 24 + k * 14), 0 if s > 0 else 180, 6, 9, ley=(k == 0))
    # spine spires: vertebra columns on the twin front towers
    for s in (-1, 1):
        spine(m, (s * 19, 31, 16), (s * 19, 31, 68), 9, 4.4, .7)
    # crown: ribcage cradle round the crystal and tusks on the crossing tower
    for i in range(4):
        a = i / 4 * TAU + .4; c, sn = math.cos(a), math.sin(a)
        rib(m, (c * 5, -6 + sn * 5, 84), (c * 12, -6 + sn * 12, 98), (c * 1, -6 + sn * 1, 110), 2.2, 1.5, 7)
    for i in range(4):
        a = math.radians(45 + i * 90); c, sn = math.cos(a), math.sin(a)
        tusk(m, (c * 8, -6 + sn * 8, 68), math.degrees(a), 13, .6, 3.0, 4, .7)
    # corner turrets get skull finials
    for i in range(4):
        a = math.radians(45 + i * 90); skull(m, (math.cos(a) * 41, math.sin(a) * 41, 36.5), .6, math.degrees(a), 'eye' if lvl >= 1 else 'void')
    if dmg: litter(m, R, 42, 54, 14)


def b_dtower(m, lvl, dmg, R):
    zD = (40 + 3 * lvl) / 0.6691306
    # rib arches between the bone pillars, jaw arch over the stair
    for i in range(3):
        if dmg and R.random() < .3: continue
        x = (-.28 + .28 * i) * 128
        arch(m, (x, -1, 7), 14.5, zD - 33, 0, 3.2, 10)
    jaw_arch(m, (0, 36, 6), 12, 30, 0, 3.6, R=R, skip=.3 * dmg)
    # skull frieze along the deck front, femur posts on the side rails
    for i in range(11):
        if dmg and R.random() < .3: continue
        skull(m, (-60 + i * 12, 3.6, zD - 6), .58, 90, 'eye' if (i % 5 == 2 and lvl >= 2) else 'void')
    for sg in (-1, 1):
        for i in range(3): femur(m, (sg * 72, -33 + i * 15, zD), (sg * 73, -33 + i * 15, zD + 9 + lvl), 3.0)
    for i in range(0, 11, 2):
        if dmg and R.random() < .3: continue
        skull(m, (-66 + i * 13.2, -46, zD + 10), .55, 270)
    # horns at the front deck corners, ribcage cradles on the crystals (lvl 4)
    for sg in (-1, 1): tusk(m, (sg * 72, 1, zD + 3), 90 - sg * 55, 22 + lvl * 2, .45, 4.4, 6, .8)
    for sg in (-1, 1): niche(m, (sg * 36, 3.8, zD * .38), 90, 8, 10, ley=True)
    if lvl >= 2:
        for sg in (-1, 1): spine(m, (sg * 57, 3.5, zD - 28), (sg * 57, 3.5, 12), 5, 5.4, .8, side=1)
    if dmg: litter(m, R, 52, 68, 14)


BONE_ADD = {
    'spike': b_spike, 'catapult': b_catapult, 'soulLance': b_soulLance, 'mortar': b_mortar, 'sniper': b_sniper,
    'obelisk': b_obelisk, 'pyre': b_pyre, 'cauldron': b_cauldron, 'lich': b_lich, 'bell': b_bell, 'beacon': b_beacon,
    'pylon': b_pylon, 'lantern': b_lantern, 'outpost': b_outpost, 'harvester': b_harvester, 'merc': b_merc,
    'base': b_base, 'dtower': b_dtower,
}


def add_bones(name, m, lvl, dmg, R):
    f = BONE_ADD.get(name)
    if f: f(m, lvl, dmg, R)
