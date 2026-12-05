"""Necromancer Defense building & tower models, built from primitives (game px; x east, y south, z up).

Each builder(lvl, dmg) returns a Model. Parts inside `m.group(layer='turret')` render into a separate
32-direction layer that the game rotates to aim; the turret is authored facing +x (east, aim angle 0).
dmg=1 is the damaged variant (broken merlons, tilted stones, rubble at the foot; materials add soot/cracks).
Named points (m.point) are exported to the manifest for glows and muzzle flashes.
"""
import math, random
from baker import Model
import bones

TAU = math.tau


def rng(name, lvl, dmg):
    return random.Random('%s-%d-%d' % (name, lvl, dmg))


# ------------------------------------------------------------------ kit
def plinth(m, w=58, h=7, mat='block', steps=2, R=None):
    """rough octagonal footing: dark rubble-stone drum, a dressed top course and loose flagstones."""
    R = R or random.Random(int(w * 7 + h))
    m.cyl((0, 0, h * .3), w * .96, h * .6, 'dstone')
    m.cone((0, 0, h * .75), w * .88, h * .5, .94, mat)
    for i in range(10):
        a = i / 10 * TAU + R.uniform(-.2, .2); r = w * .5 + R.uniform(-2, 3); s = R.uniform(5, 9)
        m.box((math.cos(a) * r, math.sin(a) * r, .8), (s, s * R.uniform(.6, 1), 1.6 + R.uniform(0, 1.2)), 'dstone', rot=(0, 0, R.uniform(0, 90)))
    return h


def round_plinth(m, d=56, h=6, mat='block'):
    return plinth(m, d, h, mat)


def ring_band(m, z, d, h=2.2, mat='iron'):
    m.cyl((0, 0, z), d + 1.4, h, mat)


def merlons(m, z, r, n, w=6, h=7, d=5, mat='block', R=None, broken=0, z0=0):
    for i in range(n):
        if R and R.random() < broken: continue
        a = i / n * TAU
        tilt = (R.uniform(-12, 12) if (R and broken) else 0)
        m.box((math.cos(a) * r, math.sin(a) * r, z + h / 2), (d, w, h), mat, rot=(tilt, 0, math.degrees(a)))


def slits(m, z, r, n, h=7, mat='void', a0=0.3):
    for i in range(n):
        a = a0 + i / n * TAU
        m.box((math.cos(a) * r, math.sin(a) * r, z), (2.2, 2.2, h), mat, rot=(0, 0, math.degrees(a)))


def buttresses(m, r, h, n=4, a0=45, w=7, mat='stone'):
    for i in range(n):
        a = math.radians(a0) + i / n * TAU
        with m.group((math.cos(a) * r, math.sin(a) * r, 0), rz=math.degrees(a)):
            m.wedge((2, 0, h / 2), (10, w, h), mat, rot=(0, 0, 0))


def skull(m, pos, s=1.0, rz=0, eyes='eye', mat='bone'):
    x, y, z = pos
    with m.group((x, y, z), rz=rz):
        m.sphere((0, 0, 0), (7 * s, 6.4 * s, 6.6 * s), mat)
        m.box((1.8 * s, 0, -3.4 * s), (4 * s, 4.6 * s, 2.6 * s), mat)          # jaw
        m.sphere((3.0 * s, -1.4 * s, .4 * s), 1.9 * s, eyes)
        m.sphere((3.0 * s, 1.4 * s, .4 * s), 1.9 * s, eyes)


def bone_spike(m, pos, length, rx=0, ry=0, rz=0, d=3.2, mat='bone'):
    m.cone(pos, d, length, 0.05, mat, rot=(rx, ry, rz))


def crystal(m, pos, h, d, mat='violet', rz=0):
    x, y, z = pos
    m.pyramid((x, y, z + h * .3), (d, d, h * .6), mat, rot=(0, 0, rz + 45))
    m.pyramid((x, y, z - h * .1), (d, d, h * .4), mat, rot=(180, 0, rz + 45))


def rubble_foot(m, R, r0=22, r1=34, n=10, mat='rubble'):
    for _ in range(n):
        a = R.random() * TAU; r = R.uniform(r0, r1); s = R.uniform(3, 7)
        m.box((math.cos(a) * r, math.sin(a) * r, s * .3), (s, s * R.uniform(.7, 1.3), s * .7), mat,
              rot=(R.uniform(-25, 25), R.uniform(-25, 25), R.uniform(0, 360)))


def banner(m, pos, h=14, w=6, mat='cloth', rz=0):
    x, y, z = pos
    m.cyl((x, y, z + h / 2 + 2), 1.4, h + 6, 'iron')
    with m.group((x, y, z + h * .55), rz=rz):
        m.box((w / 2 + .6, 0, 0), (w, .8, h * .8), mat)


# ------------------------------------------------------------------ towers with turrets
def spike(lvl, dmg):
    m = Model('spike'); R = rng('spike', lvl, dmg)
    h = 30 + lvl * 6
    plinth(m, 56, 6)
    buttresses(m, 19, 18 + lvl * 4, 4, 45, 8, 'stone')
    m.cone((0, 0, 6 + h / 2), 40, h, .88, 'stone')
    ring_band(m, 10, 39); ring_band(m, 6 + h - 3, 35.5)
    slits(m, 6 + h * .55, 17.5, 4)
    top = 6 + h
    m.cyl((0, 0, top + 2), 42, 4, 'block')
    merlons(m, top + 4, 18.5, 10, 6, 6, 5, 'block', R, .3 * dmg)
    if lvl >= 2:
        for i in range(8):
            a = (i + .5) / 8 * TAU; bone_spike(m, (math.cos(a) * 21, math.sin(a) * 21, top - 8), 14, ry=62, rz=math.degrees(a))
    if dmg: rubble_foot(m, R)
    # turret: bone ballista on an iron ring
    with m.group((0, 0, top + 4), layer='turret'):
        m.cyl((0, 0, 1.5), 24, 3, 'iron')
        m.box((0, 0, 6), (16, 12, 7), 'wood')
        m.box((1, 0, 10.5), (14, 10, 2), 'iron')
        skull(m, (9, 0, 7), .95, 0)
        for s in (-1, 1):
            m.box((4, s * 8, 8), (3, 12, 2.6), 'bone', rot=(0, 0, s * 28))
            m.box((-1, s * 14, 8), (3, 6, 2.4), 'bone', rot=(0, 0, s * 70))
        m.cone((16, 0, 8), 3.4, 18 + lvl * 2, 0.05, 'bone', rot=(0, 90, 0))
        m.point('muzzle', (24, 0, 8))
        if lvl >= 1: m.sphere((-6, 0, 11), 4, 'ley')
    m.point('glow', (0, 0, top + 14))
    return m


def catapult(lvl, dmg):
    m = Model('catapult'); R = rng('catapult', lvl, dmg)
    plinth(m, 60, 8, 'block', 2)
    for i in range(4):
        a = math.radians(45 + i * 90); m.cyl((math.cos(a) * 25, math.sin(a) * 25, 8), 6, 16 + lvl * 2, 'stone')
        m.sphere((math.cos(a) * 25, math.sin(a) * 25, 17 + lvl * 2), 6, 'bone')
    if dmg: rubble_foot(m, R, 24, 36)
    with m.group((0, 0, 8), layer='turret'):
        m.cyl((0, 0, 1.5), 36, 3, 'iron')
        m.box((0, 0, 5), (32, 22, 4), 'wood')
        for s in (-1, 1):   # A-frames
            m.wedge((2, s * 9, 13), (14, 3, 14), 'wood', rot=(0, 0, 0))
            m.wedge((-2, s * 9, 13), (14, 3, 14), 'wood', rot=(0, 0, 180))
            m.box((0, s * 10.5, 9), (26, 1.6, 2), 'iron')
        m.cyl((0, 0, 19), 3, 22, 'iron', rot=(90, 0, 0))   # axle
        with m.group((0, 0, 19), ry=-(35 + lvl * 4)):    # throwing arm leaning back
            m.box((-11, 0, 0), (30, 3.4, 3.4), 'bone')
            m.cone((-26, 0, 1), 9, 5, 1.4, 'wood')
            skull(m, (-26, 0, 5), 1.0, 180, 'ley')
        m.box((-12, 0, 8), (8, 14, 8), 'stone')        # counterweight box
        skull(m, (14, 0, 8), .9, 0)
        m.point('muzzle', (-24, 0, 30))
    m.point('glow', (0, 0, 26))
    return m


def soulLance(lvl, dmg):
    m = Model('soulLance'); R = rng('soulLance', lvl, dmg)
    round_plinth(m, 58, 6)
    m.cone((0, 0, 14), 44, 16, .86, 'stone')
    ring_band(m, 20, 38)
    merlons(m, 22, 18, 8, 5, 5, 4, 'block', R, .35 * dmg)
    if dmg: rubble_foot(m, R)
    with m.group((0, 0, 22), layer='turret'):
        m.cyl((0, 0, 2), 26, 4, 'iron')
        m.box((0, 0, 7), (14, 10, 6), 'iron')
        m.box((2, 0, 11), (40 + lvl * 4, 5, 3), 'wood')               # stock
        for s in (-1, 1):
            m.box((10, s * 9, 12), (3, 18, 3), 'bone', rot=(0, 0, s * 20))
            m.box((6, s * 19, 12), (3, 6, 2.6), 'bone', rot=(0, 0, s * 60))
            m.box((0, s * 10, 12), (24, .6, .6), 'iron', rot=(0, 0, -s * 38))   # string
        m.cone((14, 0, 14), 3, 34 + lvl * 4, .1, 'soul', rot=(0, 90, 0))      # glowing lance
        m.box((-14, 0, 10), (8, 10, 8), 'iron')
        skull(m, (23 + lvl * 2, 0, 11), .7, 0, 'soul')
        m.point('muzzle', (32 + lvl * 3, 0, 14))
        if lvl >= 2:
            crystal(m, (-14, 0, 18), 9, 5, 'soul')
    m.point('glow', (0, 0, 32))
    return m


def mortar(lvl, dmg):
    m = Model('mortar'); R = rng('mortar', lvl, dmg)
    round_plinth(m, 60, 5)
    m.cone((0, 0, 11), 54, 12, .92, 'stone')
    ring_band(m, 16, 50)
    merlons(m, 17, 24, 12, 6, 5, 5, 'block', R, .35 * dmg)
    buttresses(m, 25, 12, 6, 0, 7, 'stone')
    if dmg: rubble_foot(m, R, 26, 36)
    with m.group((0, 0, 17), layer='turret'):
        m.cyl((0, 0, 1.5), 34, 3, 'iron')
        m.box((0, 0, 6), (14, 22, 8), 'iron')
        for s in (-1, 1): m.cyl((0, s * 9, 9), 8, 3, 'iron', rot=(90, 0, 0))
        with m.group((0, 0, 10), ry=-50):
            m.cone((4, 0, 0), 15 + lvl, 22, 1.18, 'iron', rot=(0, 90, 0))
            m.cyl((15, 0, 0), 20 + lvl, 3, 'iron', rot=(0, 90, 0))
            m.cyl((15.4, 0, 0), 14 + lvl, 3, 'void', rot=(0, 90, 0))
            m.cyl((-3, 0, 0), 17 + lvl, 2.4, 'gold', rot=(0, 90, 0))
            m.point('muzzle', (16, 0, 0))
        skull(m, (-9, 0, 6), .9, 180)
    m.point('glow', (0, 0, 30))
    return m


def sniper(lvl, dmg):
    m = Model('sniper'); R = rng('sniper', lvl, dmg)
    plinth(m, 52, 6)
    h = 66 + lvl * 10
    buttresses(m, 13, 26, 4, 45, 6, 'stone')
    m.cone((0, 0, 6 + h / 2), 26, h, .7, 'stone')
    for z in (14, 6 + h * .5, 6 + h - 4): ring_band(m, z, 26 * (1 - .3 * (z - 6) / h) - .5, 2)
    slits(m, 6 + h * .35, 11.5, 3, 6); slits(m, 6 + h * .7, 9.6, 3, 5, a0=1.2)
    top = 6 + h
    m.cyl((0, 0, top + 1.5), 30, 3, 'block')
    for i in range(6):
        a = i / 6 * TAU; m.wedge((math.cos(a) * 9, math.sin(a) * 9, top - 4), (6, 4, 7), 'stone', rot=(180, 0, math.degrees(a)))
    merlons(m, top + 3, 13, 8, 4, 4, 3, 'block', R, .4 * dmg)
    if dmg: rubble_foot(m, R, 18, 30)
    with m.group((0, 0, top + 3), layer='turret'):
        m.cyl((0, 0, 1.2), 16, 2.4, 'iron')
        m.box((-1, 0, 5), (12, 7, 5), 'bone')
        m.cyl((12, 0, 6), 3, 30 + lvl * 4, 'bone', rot=(0, 90, 0))
        m.cyl((6, 0, 9), 3.4, 8, 'gold', rot=(0, 90, 0))
        m.sphere((10.5, 0, 9), 2.4, 'gold_glow')
        skull(m, (-7, 0, 6), .7, 180)
        m.point('muzzle', (28 + lvl * 2, 0, 6))
    m.point('glow', (0, 0, top + 12))
    return m


# ------------------------------------------------------------------ static towers
def obelisk(lvl, dmg):
    m = Model('obelisk'); R = rng('obelisk', lvl, dmg)
    plinth(m, 54, 9, 'block', 3)
    h = 54 + lvl * 12; z = 9; w = 20
    segs = 4
    for i in range(segs):
        sh = h / segs; ww = w * (1 - .1 * i)
        m.box((0, 0, z + sh / 2), (ww, ww, sh), 'dstone', rot=(0, R.uniform(-4, 4) * dmg if i else 0, 0))
        for s in range(4):   # runes
            a = s * 90
            with m.group((0, 0, z + sh / 2), rz=a):
                m.box((ww / 2 + .1, 0, 0), (.6, 3, sh * .55), 'violet')
        z += sh
    m.pyramid((0, 0, z + 5), (w * .65, w * .65, 10), 'dstone')
    for i in range(4):
        a = math.radians(45 + i * 90); m.cyl((math.cos(a) * 20, math.sin(a) * 20, 14), 5, 10, 'stone')
        skull(m, (math.cos(a) * 20, math.sin(a) * 20, 21), .7, math.degrees(a), 'violet')
    crystal(m, (0, 0, z + 20), 14 + lvl * 2, 8, 'violet')
    m.point('glow', (0, 0, z + 20)); m.point('glow2', (0, 0, 30))
    if dmg: rubble_foot(m, R, 22, 32)
    return m


def pyre(lvl, dmg):
    m = Model('pyre'); R = rng('pyre', lvl, dmg)
    plinth(m, 56, 6)
    for i in range(4):
        a = math.radians(45 + i * 90); x, y = math.cos(a) * 17, math.sin(a) * 17
        m.box((x, y, 6 + 13 + lvl * 2), (8, 8, 26 + lvl * 4), 'stone', rot=(R.uniform(-6, 6) * dmg, 0, 45))
        skull(m, (x * 1.1, y * 1.1, 34 + lvl * 4), .8, math.degrees(a), 'ley')
    m.cyl((0, 0, 12), 24, 12, 'stone')
    zt = 30 + lvl * 4
    m.cyl((0, 0, zt - 9), 14, 18, 'iron')
    m.cone((0, 0, zt + 1), 18, 7, 1.45, 'iron')
    m.cyl((0, 0, zt + 4.6), 27, 1.4, 'iron')
    m.cyl((0, 0, zt + 4.4), 23, 1.6, 'rubble')
    for i in range(9):
        a = i / 9 * TAU + .2; rr = 4 + (i % 3) * 3
        m.sphere((math.cos(a) * rr, math.sin(a) * rr, zt + 5.6), (5, 5, 2.6), 'ember')
    for i in range(7):
        a = i / 7 * TAU + .4
        m.cone((math.cos(a) * 6.5, math.sin(a) * 6.5, zt + 11 + (i % 2) * 2), 8, 16 + (i % 3) * 4, .03, 'ley', rot=(0, 10, math.degrees(a)))
    m.cone((0, 0, zt + 16), 12, 26, .03, 'ley')
    m.point('glow', (0, 0, zt + 10))
    if dmg: rubble_foot(m, R)
    return m


def cauldron(lvl, dmg):
    m = Model('cauldron'); R = rng('cauldron', lvl, dmg)
    round_plinth(m, 56, 5)
    for i in range(10):   # hearth stones
        a = i / 10 * TAU; m.box((math.cos(a) * 21, math.sin(a) * 21, 8), (8, 7, 6), 'block', rot=(0, 0, math.degrees(a)))
    for i in range(6):
        a = i / 6 * TAU; m.sphere((math.cos(a) * 9, math.sin(a) * 9, 6), (8, 8, 4), 'ember')
    for i in range(3):
        a = i / 3 * TAU + .5; bone_spike(m, (math.cos(a) * 13, math.sin(a) * 13, 14), 22, ry=-20, rz=math.degrees(a), d=3.4)
    d = 34 + lvl * 4
    m.sphere((0, 0, 20), (d, d, 17), 'iron')
    m.cyl((0, 0, 26), d * .92, 6, 'iron')
    m.cyl((0, 0, 29.2), d * .98, 2, 'iron')
    m.cyl((0, 0, 29.4), d * .8, 2.2, 'brew')
    for i in range(5):
        a = i / 5 * TAU + .3; m.sphere((math.cos(a) * d * .2, math.sin(a) * d * .2, 30.6), (5 + i % 2 * 2, 5, 2.4), 'ley')
    skull(m, (d * .3, -d * .05, 31.5), .6, 30, 'eye')
    for s in (-1, 1): m.cyl((s * d * .47, 0, 28), 6, 2, 'iron', rot=(0, 90, 0))
    m.point('glow', (0, 0, 34))
    if dmg: rubble_foot(m, R)
    return m


def lich(lvl, dmg):
    m = Model('lich'); R = rng('lich', lvl, dmg)
    plinth(m, 54, 6)
    h = 50 + lvl * 8
    buttresses(m, 15, 22, 4, 0, 7, 'stone')
    m.cone((0, 0, 6 + h / 2), 32, h, .82, 'dstone')
    for z in (12, 6 + h * .6): ring_band(m, z, 31 - z * .08, 2, 'iron')
    for i in range(4):
        a = i / 4 * TAU + .78
        m.box((math.cos(a) * 13.6, math.sin(a) * 13.6, 6 + h * .45), (2, 4, 10), 'frost', rot=(0, 0, math.degrees(a)))
    top = 6 + h
    m.cyl((0, 0, top + 1.5), 34, 3, 'block')
    merlons(m, top + 3, 15, 8, 5, 6, 4, 'block', R, .4 * dmg)
    m.cone((0, 0, top + 16), 20, 26, .02, 'roof')
    crystal(m, (0, 0, top + 40 + lvl * 2), 14, 8, 'frost')
    for i in range(3):
        a = i / 3 * TAU; m.sphere((math.cos(a) * 11, math.sin(a) * 11, top + 38), 3, 'frost')
    m.point('glow', (0, 0, top + 40 + lvl * 2))
    if dmg: rubble_foot(m, R)
    return m


def bell(lvl, dmg):
    m = Model('bell'); R = rng('bell', lvl, dmg)
    plinth(m, 56, 8, 'block', 2)
    hp = 34 + lvl * 4
    for i in range(4):
        a = math.radians(45 + i * 90); x, y = math.cos(a) * 18, math.sin(a) * 18
        m.box((x, y, 8 + hp / 2), (7, 7, hp), 'stone', rot=(R.uniform(-5, 5) * dmg, 0, 45))
    zt = 8 + hp
    m.box((0, 0, zt + 2), (40, 40, 4), 'block')
    m.box((0, 0, zt + 4.8), (44, 44, 1.6), 'iron')
    m.pyramid((0, 0, zt + 23), (34, 34, 36), 'roof', rot=(0, 0, 0))
    for i in range(4):
        a = math.radians(45 + i * 90); x, y = math.cos(a) * 26, math.sin(a) * 26
        m.cone((x, y, zt + 9), 4, 9, .1, 'dstone')
        m.sphere((x, y, zt + 14), 2, 'bone')
    m.cone((0, 0, zt + 46), 3, 12, .1, 'iron')
    m.box((0, 0, zt - 2), (30, 3, 3), 'wood')
    m.cone((0, 0, zt - 12), 22 + lvl * 2, 16, .45, 'gold')
    m.sphere((0, 0, zt - 4.5), (11, 11, 6), 'gold')
    m.sphere((0, 0, zt - 20), 4, 'iron')
    skull(m, (0, 0, zt + 8), 1.0, 90)
    m.point('glow', (0, 0, zt - 10))
    if dmg: rubble_foot(m, R)
    return m


def beacon(lvl, dmg):
    m = Model('beacon'); R = rng('beacon', lvl, dmg)
    plinth(m, 52, 7, 'block', 2)
    h = 40 + lvl * 8
    m.cone((0, 0, 7 + h / 2), 18, h, .7, 'dstone')
    for i in range(3):
        a = i / 3 * TAU; bone_spike(m, (math.cos(a) * 9, math.sin(a) * 9, 7 + h * .6), h * .9, ry=-14, rz=math.degrees(a), d=4)
    zt = 7 + h
    m.cone((0, 0, zt + 3), 14, 6, 1.6, 'iron')
    m.sphere((0, 0, zt + 9), (12, 12, 10), 'soul')
    crystal(m, (0, 0, zt + 18), 10, 6, 'frost')
    for i in range(4):
        a = math.radians(45 + i * 90); m.box((math.cos(a) * 20, math.sin(a) * 20, 11), (6, 6, 8), 'stone', rot=(0, 0, 45))
        m.sphere((math.cos(a) * 20, math.sin(a) * 20, 17), 4, 'soul')
    m.point('glow', (0, 0, zt + 10))
    if dmg: rubble_foot(m, R)
    return m


def pylon(lvl, dmg):
    m = Model('pylon'); R = rng('pylon', lvl, dmg)
    plinth(m, 52, 6)
    n = 4 + lvl; z = 6; d = 30
    for i in range(n):  # stacked skull rings (ossuary)
        dd = d * (1 - i / (n + 2))
        m.cyl((0, 0, z + 4), dd, 8, 'dstone')
        k = max(5, int(dd / 4.2))
        for j in range(k):
            a = j / k * TAU + i * .3
            if R.random() < .15 * dmg: continue
            skull(m, (math.cos(a) * dd * .5, math.sin(a) * dd * .5, z + 4), .55, math.degrees(a), 'void')
        z += 8.5
    m.cone((0, 0, z + 4), 10, 8, .5, 'iron')
    for i in range(4):
        a = i / 4 * TAU + .78; bone_spike(m, (math.cos(a) * 6, math.sin(a) * 6, z + 8), 12, ry=-25, rz=math.degrees(a), d=2.5)
    crystal(m, (0, 0, z + 16), 14, 8, 'gold_glow')
    m.point('glow', (0, 0, z + 16))
    if dmg: rubble_foot(m, R)
    return m


def lantern(lvl, dmg):
    m = Model('lantern'); R = rng('lantern', lvl, dmg)
    m.cyl((0, 0, 1.5), 16, 3, 'block')
    h = 30 + lvl * 4
    m.cyl((0, 0, 3 + h / 2), 3, h, 'iron')
    m.box((4, 0, 3 + h - 1), (10, 2, 2), 'iron')
    for i in range(4):
        a = i / 4 * TAU + .78; m.box((9 + math.cos(a) * 3, math.sin(a) * 3, 3 + h - 6), (1, 1, 7), 'iron')
    m.sphere((9, 0, 3 + h - 6.5), (5, 5, 6), 'ember')
    m.cyl((9, 0, 3 + h - 10), 7, 1.2, 'iron')
    m.cone((9, 0, 3 + h - 1.5), 8, 3, .2, 'iron')
    skull(m, (0, 0, 3 + h + 2), .5, 90, 'ember')
    m.point('glow', (9, 0, 3 + h - 6))
    if dmg: rubble_foot(m, R, 6, 12, 4)
    return m


def outpost(lvl, dmg):
    m = Model('outpost'); R = rng('outpost', lvl, dmg)
    plinth(m, 58, 9, 'block', 3)
    for i in range(4):
        a = math.radians(45 + i * 90); x, y = math.cos(a) * 19, math.sin(a) * 19
        m.cyl((x, y, 9 + 15), 6, 30, 'stone')
        m.sphere((x, y, 40), 6, 'bone')
    m.box((0, 0, 41), (44, 44, 3), 'block')
    m.box((0, 0, 43.2), (47, 47, 1.4), 'iron')
    merlons(m, 44, 21, 12, 5, 5, 4, 'block', R, .4 * dmg, z0=0)
    m.pyramid((0, 0, 60), (30, 30, 34), 'roof')
    m.cone((0, 0, 80), 2.5, 10, .1, 'iron')
    m.box((0, 0, 14), (16, 12, 10), 'dstone')
    skull(m, (0, 0, 24), 1.6, 90, 'ley')
    m.sphere((0, 0, 33), (6, 6, 9), 'ley')
    for s in (-1, 1): banner(m, (s * 26, 22, 0), 18, 6, 'vcloth', 90)
    m.point('glow', (0, 0, 33))
    if dmg: rubble_foot(m, R)
    return m


def harvester(lvl, dmg):
    m = Model('harvester'); R = rng('harvester', lvl, dmg)
    for i in range(8):
        a = i / 8 * TAU; m.box((math.cos(a) * 22, math.sin(a) * 22, 2.5), (9, 7, 5), 'dstone', rot=(0, 0, math.degrees(a)))
    for s in (-1, 1):
        m.box((s * 16, 0, 22), (4, 6, 34), 'wood', rot=(0, s * -12, 0))
    m.box((0, 0, 38), (40, 5, 4), 'iron')
    m.cyl((0, 6, 30), 26 + lvl * 2, 3, 'iron', rot=(90, 0, 0))   # wheel
    for i in range(6): m.box((0, 6, 30), (25 + lvl * 2, 1.4, 1.6), 'bone', rot=(i * 30, 0, 0) if False else (0, 0, 0))
    m.cyl((0, 0, 14), 6, 20, 'iron')
    tank_h = 16 + lvl * 4
    m.cyl((14, -14, 6 + tank_h / 2), 14, tank_h, 'iron')
    m.cyl((14, -14, 6 + tank_h / 2), 12.6, tank_h * .8, 'soul')
    m.cyl((14, -14, 6 + tank_h + 1), 15, 2, 'iron')
    m.box((7, -7, 14), (12, 2.4, 2.4), 'iron', rot=(0, 0, -45))
    skull(m, (-16, -16, 9), .8, 45)
    m.point('glow', (14, -14, 6 + tank_h / 2))
    if dmg: rubble_foot(m, R, 22, 30)
    return m


def merc(lvl, dmg):
    m = Model('merc'); R = rng('merc', lvl, dmg)
    m.cyl((0, 0, 1.5), 92, 3, 'soil')
    for i in range(16):   # bone palisade
        a = i / 16 * TAU
        if 0.9 < a < 1.6: continue
        r = 41
        bone_spike(m, (math.cos(a) * r, math.sin(a) * r, 9), 18, rx=0, ry=8, rz=math.degrees(a), d=4)
    for j, (x, y, rz) in enumerate([(-18, -16, 0), (18, -14, 90), (-16, 18, 90)]):
        with m.group((x, y, 0), rz=rz):
            mat = 'cloth' if j != 1 else 'vcloth'
            m.cone((0, 0, 3 + 13), 26, 26, .08, mat)          # hide tent
            m.cyl((0, 0, 4.5), 27, 3, 'wood')                 # stake ring
            for k in range(5):                                 # poles poking through the crown
                a = k / 5 * TAU; m.box((math.cos(a) * 1.6, math.sin(a) * 1.6, 31), (1.2, 1.2, 8), 'wood', rot=(math.sin(a) * 14, -math.cos(a) * 14, 0))
            m.box((9, 0, 6), (6, 7, 10), 'void')               # dark doorway flap
            skull(m, (0, 0, 33), .45, 90)
    m.cyl((12, 14, 2.5), 16, 3, 'block')
    for i in range(4): m.sphere((12 + math.cos(i * 1.6) * 3, 14 + math.sin(i * 1.6) * 3, 6), (6, 6, 8), 'ember')
    m.box((26, 30, 6), (10, 8, 8), 'wood'); m.box((26, 30, 11), (6, 6, 3), 'gold')
    banner(m, (-30, 30, 0), 22, 8, 'cloth', 90)
    skull(m, (-30, 30, 30), .8, 90)
    m.point('glow', (12, 14, 8))
    if dmg: rubble_foot(m, R, 20, 40, 14)
    return m


def base(lvl, dmg):
    """The Necropolis (3x3): gothic cathedral keep with twin spires, buttresses and a violet rose window."""
    m = Model('base'); R = rng('base', lvl, dmg)
    plinth(m, 92, 10, 'block', 3)
    m.box((0, 0, 10 + 20), (54, 44, 40), 'stone')                 # nave block
    # nave roof (two wedges)
    m.wedge((0, -11.5, 59), (23, 58, 18), 'roof', rot=(0, 0, -90))   # local x -> world y; high edge on the ridge (y=0)
    m.wedge((0, 11.5, 59), (23, 58, 18), 'roof', rot=(0, 0, 90))
    m.box((0, 0, 68.5), (58, 1.6, 1.6), 'iron')                       # ridge cap
    for s in (-1, 1):
        for k in range(3):   # flying buttresses
            x = -18 + k * 18
            m.box((x, s * 27, 18), (6, 10, 28), 'stone')
            m.wedge((x, s * 30, 36), (12, 6, 10), 'stone', rot=(0, 0, 90 * s))
            m.cone((x, s * 30, 44), 4, 8, .05, 'block')
    for s in (-1, 1):   # twin front spires
        x = s * 19
        m.box((x, 22, 10 + 30), (16, 16, 60), 'stone')
        for c in range(4):
            a = math.radians(45 + c * 90); m.cone((x + math.cos(a) * 8, 22 + math.sin(a) * 8, 74), 4, 8, .05, 'block')
        m.cone((x, 22, 86), 16, 32, .02, 'roof')
        m.box((x, 30.2, 52), (4, .6, 10), 'ley')
        m.box((x, 30.2, 30), (4, .6, 10), 'ley')
    m.cyl((0, 24.6, 44), 16, 1.2, 'violet', rot=(90, 0, 0))       # rose window
    m.cyl((0, 23.6, 44), 21, 2.0, 'block', rot=(90, 0, 0))
    for k in range(6):   # tracery spokes
        m.box((0, 25.3, 44), (15, .6, 1.1), 'iron', rot=(0, k * 30, 0))
    m.box((0, 22.5, 22), (14, 1.2, 20), 'void')                   # gate
    m.box((0, 23.0, 18), (10, .6, 14), 'ley')
    m.pyramid((0, 23, 38), (18, 2, 10), 'block')
    m.cone((0, -6, 74), 14, 22, .05, 'roof')                       # crossing tower
    m.cyl((0, -6, 64), 16, 6, 'stone')
    crystal(m, (0, -6, 96), 16, 10, 'violet')
    for s in (-1, 1): skull(m, (s * 10, 30, 16), 1.3, 90, 'ley')
    for i in range(4):
        a = math.radians(45 + i * 90); x, y = math.cos(a) * 41, math.sin(a) * 41
        m.cyl((x, y, 16), 8, 12, 'stone'); m.cone((x, y, 26), 9, 8, .1, 'roof')
        m.sphere((x, y, 31), 3.4, 'ley')
    if lvl >= 1:   # Necropolis Lv2+: flanking bone spires with soul crystals (replaces the old 2D overlay)
        g = 'violet' if lvl == 1 else 'ley'
        for s in (-1, 1):
            x = s * 46
            m.cyl((x, 18, 6), 12, 12, 'dstone')
            for k in range(4):
                a = k / 4 * TAU + .4; bone_spike(m, (x + math.cos(a) * 3, 18 + math.sin(a) * 3, 30), 46, ry=-6, rz=math.degrees(a), d=5)
            crystal(m, (x, 18, 58), 12, 7, g)
            m.point('spire%d' % (s + 1), (x, 18, 58))
    if lvl >= 2:
        for s in (-1, 1):
            x = s * 46
            m.cyl((x, -30, 5), 10, 10, 'dstone')
            for k in range(3):
                a = k / 3 * TAU; bone_spike(m, (x + math.cos(a) * 2.5, -30 + math.sin(a) * 2.5, 24), 36, ry=-6, rz=math.degrees(a), d=4.5)
            crystal(m, (x, -30, 46), 10, 6, 'ley')
        for i in range(12):   # ward ring of ley stones
            a = i / 12 * TAU; m.box((math.cos(a) * 58, math.sin(a) * 52, 2), (5, 5, 4), 'block', rot=(0, 0, math.degrees(a)))
            m.sphere((math.cos(a) * 58, math.sin(a) * 52, 5), 2.4, 'ley')
    m.point('glow', (0, -6, 96)); m.point('gate', (0, 24, 18))
    if dmg: rubble_foot(m, R, 40, 52, 18)
    return m


def dtower(lvl, dmg):
    """Defence Tower (4x4): raised bone-and-stone fighting deck that carries up to five mounted towers.
    Deck height matches the game's mount slots: deck top at screen height 40+3*lvl above the centre."""
    m = Model('dtower'); R = rng('dtower', lvl, dmg)
    zD = (40 + 3 * lvl) / 0.6691306       # world height of the deck surface
    stones = ['dstone', 'dstone', 'stone', 'stone', 'block']
    m.box((0, 14, 3), (124, 76, 6), 'dstone')
    m.box((0, 14, 7), (116, 68, 2.5), stones[lvl])
    # deck slab (top at zD), spanning y in [-46, 2]
    m.box((0, -22, zD - 7), (146, 50, 14), stones[lvl])
    m.box((0, -22, zD - 16), (138, 44, 6), 'iron' if lvl >= 2 else 'wood')
    m.box((0, -22, zD + .4), (140, 44, .8), 'deck')
    for x in (-.42, -.14, .14, .42):   # front pillars
        px = x * 128
        m.cyl((px, -2, (zD - 14) / 2), 10, zD - 14, 'bone')
        m.sphere((px, -2, zD - 15), 11, 'bone')
        skull(m, (px, 2, zD - 22), .8, 90, 'eye' if lvl >= 3 else 'void')
    for x in (-.42, .42):
        m.box((x * 128, -40, (zD - 14) / 2), (12, 12, zD - 14), 'stone')
    for i in range(6):                  # stair up the front
        z = (i + .5) * (zD - 14) / 6
        m.box((0, 40 - i * 7, z / 2), (26, 7, z), 'block')
    for i in range(11):                 # back parapet merlons
        if R.random() < .3 * dmg: continue
        m.box((-66 + i * 13.2, -46, zD + 3.5), (8, 4, 7), 'block')
    for s in (-1, 1):
        for i in range(3):
            m.box((s * 72, -40 + i * 15, zD + 3), (4, 8, 6), 'block')
    for i in range(lvl + 1):
        m.box((-51 + i * 25.6, 3.4, zD - 6), (8, .8, 5), 'ley')
    if lvl >= 4:
        for s in (-1, 1): crystal(m, (s * 74, -46, zD + 14), 12, 7, 'violet')
    banner(m, (-74, 4, zD), 16, 7, 'vcloth', 90); banner(m, (74, 4, zD), 16, 7, 'vcloth', 90)
    m.point('glow', (0, -22, zD + 6))
    if dmg: rubble_foot(m, R, 50, 66, 20)
    return m


SCALE = {'base': 1.45, 'merc': 1.12, 'lantern': 1.25, 'harvester': 1.15, 'dtower': 1.0}


def build(name, lvl, dmg):
    m = TOWERS[name][0](lvl, dmg)
    bones.add_bones(name, m, lvl, dmg, random.Random('bone-%s-%d-%d' % (name, lvl, dmg)))
    return m.scale(SCALE.get(name, 1.25))


TOWERS = {
    # name: (builder, levels, turret)
    'spike': (spike, 3, True), 'catapult': (catapult, 3, True), 'soulLance': (soulLance, 3, True),
    'mortar': (mortar, 3, True), 'sniper': (sniper, 3, True),
    'obelisk': (obelisk, 3, False), 'pyre': (pyre, 3, False), 'cauldron': (cauldron, 3, False), 'lich': (lich, 3, False),
    'bell': (bell, 3, False), 'beacon': (beacon, 3, False), 'pylon': (pylon, 3, False), 'lantern': (lantern, 3, False),
    'outpost': (outpost, 1, False), 'harvester': (harvester, 3, False), 'merc': (merc, 3, False), 'base': (base, 3, False),
    'dtower': (dtower, 5, False),
}
