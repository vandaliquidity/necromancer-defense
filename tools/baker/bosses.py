"""v5.8 boss models: articulated primitive rigs (armour plates, bone, glowing weak points), facing +x.

builder(ph, atk, stage) -> Model.  ph = walk phase 0..1, atk = 1 for the strike pose, stage 0/1/2 = intact /
cracked armour with glowing fissures / armour torn away and the weak point exposed. Units are game px at the
boss's reference radius r0 = 8.5*size + 1.5 (the game scales by z.r / r0).
"""
import math, random
import numpy as np
from baker import Model
import bones
from bones import skull, tusk, hoops, spine, chain, bez
from rig import V, ik2, seg, ball, oriented_box, Plates, crack_glow, walk, GLOW, EYES

TAU = math.tau


def R_(name, ph, atk, stage):
    return random.Random('%s-%d-%d-%d' % (name, int(ph * 100), atk, stage))


def leg_pair(m, ph, atk, hipZ, hipW, L1, L2, stride, lift, d0, d1, mat='bone', boot=None, pl=None, bend=(1, 0, 0),
             foot=(12, 7, 4), bob=0.0, greave='plate', spread=.35):
    feet = []
    for s in (1, -1):
        f, l = walk(ph, s)
        if atk: f, l = (spread if s > 0 else -spread * .6), 0
        H = V(0, s * hipW, hipZ + bob)
        F = V(f * stride / 2, s * hipW * 1.08, l * lift + foot[2] / 2)
        K = ik2(H, F, L1, L2, bend)
        seg(m, H, K, d0, d0 * .85, mat); seg(m, K, F + V(0, 0, foot[2] * .3), d1, d1 * .8, mat)
        ball(m, K, d0 * .95, mat)
        m.box(tuple(F + V(foot[0] * .25, 0, 0)), foot, boot or mat)
        if pl is not None:
            mid = (K + F) / 2; oriented_box(m, mid + V(2, 0, 0), (d1 * 1.5, d1 * 1.6, np.linalg.norm(K - F) * .7), V(0, 0, 1) * 0 + V(1e-3, 0, 1), greave) if pl.stage < 2 or s > 0 else None
            pl.add(tuple(K + V(d0 * .5, 0, 1)), (d0 * .9, d0 * 1.3, d0 * 1.1), (0, 0, 0))
        feet.append((H, K, F))
    return feet


def arm(m, S, hand, L1, L2, d0, d1, mat='bone', bend=(-1, 0, -.3)):
    E = ik2(S, hand, L1, L2, bend)
    seg(m, S, E, d0, d0 * .85, mat); seg(m, E, hand, d1, d1 * .8, mat); ball(m, E, d0 * .9, mat)
    return E


def bobf(ph, A):
    return A * math.cos(ph * 2 * TAU)


# ====================================================================== GRAVELORD (soul knight)
def gravelord(ph, atk, stage):
    m = Model('gravelord'); R = R_('gl', ph, atk, stage); pl = Plates(m, stage, 'gl%d' % stage)
    el = 'soul'; core, eye = GLOW[el], EYES[el]
    b = bobf(ph, 1.6)
    lean = 14 if atk else 4
    leg_pair(m, ph, atk, 52, 9, 28, 27, 30, 7, 7.5, 6.5, 'iron', boot='plate', pl=pl, bob=b, foot=(15, 8, 5))
    # tassets
    for i in range(7):
        a = (i / 7 - .5) * 2.6
        pl.add((math.cos(a) * 9 + 1, math.sin(a) * 14, 47 + b), (5, 9, 14), (0, 10 * math.cos(a), math.degrees(a)))
    with m.group((0, 0, 52 + b), ry=lean):
        m.box((0, 0, 4), (16, 22, 10), 'iron')                       # belt / hips
        m.cone((0, 0, 20), 22, 24, 1.25, 'dstone')                     # torso core
        # breastplate + weak point
        if stage < 2: pl.add((8, 0, 25), (6, 24, 22), (0, -8, 0), keep=stage == 0)
        ball(m, (9 if stage == 2 else 7, 0, 26), (5, 6, 6) if stage < 2 else (9, 10, 10), core)
        for z in (19, 25, 31):
            if stage < 2: m.box((10.5, 0, z), (1.2, 18 - abs(z - 25) * .6, 1.0), core if stage else 'bone')
        skull(m, (11, 0, 33), .9, 0, eye)
        # pauldrons
        for s in (1, -1):
            pl.add((0, s * 17, 39), (22, 15, 10), (s * 16, 0, 0), keep=True)
            ball(m, (0, s * 18, 35), (20, 16, 14), 'plate')
            m.box((0, s * 24, 34), (20, 3, 8), 'iron', rot=(s * 30, 0, 0))
            skull(m, (2, s * 19, 42), .75, 0, 'void')
            for k in range(3):
                bones.limb(m, (-2 + k * 3, s * 18, 40), (-6 + k * 3, s * (24 + k), 52 - k * 2), 2.4, .3)
        # helm + crown
        with m.group((3, 0, 46), ry=-lean * .6):
            m.box((0, 0, 4), (13, 12, 13), 'plate')
            m.cone((0, 0, 12), 12, 4, .8, 'iron')
            m.box((6.6, 0, 4), (1, 9, 1.6), eye)                       # visor glow
            for k in range(7):
                a = (k / 6 - .5) * 2.4; bones.limb(m, (math.cos(a) * 5, math.sin(a) * 6, 13), (math.cos(a) * 6.5, math.sin(a) * 8, 22 + (3 if k == 3 else 0)), 2.2, .3)
            m.sphere((0, 0, 15), (3, 3, 3), eye)
        # cape
        cs = math.sin(ph * TAU) * 6
        with m.group((-8, 0, 38), ry=18 + cs * .5):
            m.box((-2, 0, -26), (2, 30, 52), 'robe')
    # arms: right holds the bone greatsword
    sh = V(0, 18, 86 + b)
    if atk:
        hand = V(30, 8, 58 + b); tip = hand + V(50, -6, -12)
    else:
        sw = math.sin(ph * TAU)
        hand = V(10 + sw * 4, 20, 50 + b); tip = hand + V(22 + sw * 3, 4, 46)
    arm(m, sh, hand, 22, 22, 6, 5.5, 'iron')
    ball(m, hand, 7.5, 'plate')
    d = (tip - hand) / np.linalg.norm(tip - hand)
    seg(m, hand - d * 9, hand + d * 3, 2.6, 2.6, 'iron')
    oriented_box(m, hand + d * 3, (2.5, 18, 3.4), d * 0 + V(0, 1, 0), 'bone')   # crossguard
    mid = hand + d * 30; oriented_box(m, mid, (52, 6.5, 1.8), d, 'bone', roll=90)
    oriented_box(m, mid + V(0, 0, 0), (50, 1.2, 1.0), d, core if stage else 'soul', roll=90)
    shl = V(0, -18, 86 + b); sw = math.sin(ph * TAU)
    hl = V(14, -16, 52 + b) if atk else V(-sw * 10, -22, 54 + b)
    arm(m, shl, hl, 22, 22, 6, 5.5, 'iron'); ball(m, hl, 7, 'plate')
    crack_glow(m, stage, [(8, 6, 76), (6, -6, 70), (0, 15, 88), (0, -15, 88), (3, 0, 60)], core, R)
    m.point('core', (9, 0, 78)); m.point('eye', (10, 0, 102))
    return m


# ====================================================================== ABOMINATION
def abomination(ph, atk, stage):
    m = Model('abomination'); R = R_('ab', ph, atk, stage); pl = Plates(m, stage, 'ab%d' % stage)
    core, eye = GLOW['plague'], EYES['plague']
    b = bobf(ph, 2.2); sway = math.sin(ph * TAU) * 7
    leg_pair(m, ph, atk, 34, 14, 20, 19, 24, 6, 13, 11, 'rot', boot='plate', bob=b, foot=(18, 12, 6), bend=(1, 0, 0))
    with m.group((0, 0, 34 + b), rz=sway, ry=(16 if atk else 6)):
        ball(m, (2, 0, 14), (42, 46, 36), 'rot')                     # belly
        for z in (6, 16, 25):
            m.cyl((2, 0, z), 44 - abs(z - 15) * 1.2, 2.2, 'iron', dy=48 - abs(z - 15) * 1.3)
        # plague window
        if stage == 0:
            ball(m, (21, 0, 14), (6, 12, 12), core)
            for k in range(4): m.box((22.5, -6 + k * 4, 14), (1.4, 1.4, 14), 'iron')
        else:
            ball(m, (19 + stage, 0, 14), (10 + stage * 4, 16 + stage * 4, 16 + stage * 4), core)
        ball(m, (-2, 0, 36), (40, 44, 30), 'rot')                    # chest
        for k in range(6):                                            # back spikes
            a = (k / 5 - .5) * 2.2
            bones.limb(m, (-14, math.sin(a) * 15, 44 + math.cos(a) * 3), (-24, math.sin(a) * 24, 62 + math.cos(a) * 8), 4.2, .4)
        for s in (1, -1):
            pl.add((-2, s * 20, 44), (22, 12, 10), (s * 20, 0, 0), keep=True)
            pl.add((10, s * 11, 34), (6, 14, 16), (0, -12, s * 14))
            pl.add((-6, s * 18, 30), (16, 6, 14), (0, 0, 0))
        pl.add((-14, 0, 40), (8, 26, 18), (0, 20, 0))
        # head sunk between shoulders
        ball(m, (16, 0, 44), (14, 13, 12), 'rot')
        m.box((22, 0, 39), (6, 9, 3), 'bone')
        for s in (1, -1): ball(m, (22, s * 3, 46), 2.4, eye)
        m.box((14, 0, 50), (10, 14, 4), 'iron', rot=(0, -10, 0))
    # arms: cleaver (right) and hook-chain (left)
    for s in (1, -1):
        sh = V(-2, s * 24, 74 + b)
        sw = math.sin(ph * TAU + (0 if s > 0 else math.pi))
        if atk: hand = V(34, s * 14, 26 + b) if s > 0 else V(20, -24, 40 + b)
        else: hand = V(8 - sw * 12, s * 30, 22 + b)
        arm(m, sh, hand, 26, 26, 11, 9, 'rot', bend=(-1, s * .4, 0))
        ball(m, hand, 11, 'rot')
        if s > 0:
            d = V(1, 0, -.35) if atk else V(.4, 0, -1)
            d = d / np.linalg.norm(d)
            oriented_box(m, hand + d * 12, (24, 3, 16), d, 'iron', roll=90)
            oriented_box(m, hand + d * 12 + V(0, 0, 7), (24, 2, 2), d, 'bone')
        else:
            pts = [hand + V(0, 0, -4 * i) + V(math.sin(ph * TAU + i) * 2, 0, 0) for i in range(5)]
            chain(m, pts, 2.4, 2.0, 'iron')
            bones.tusk(m, tuple(pts[-1]), 0, 9, .8, 2.6, 4, -1.2, 'iron')
    crack_glow(m, stage, [(14, 10, 52), (14, -10, 48), (-4, 16, 72), (-4, -16, 72), (18, 0, 40)], core, R)
    m.point('core', (22, 0, 48)); m.point('eye', (22, 0, 80))
    return m


# ====================================================================== PLAGUE MOTHER
def plagueMother(ph, atk, stage):
    m = Model('plagueMother'); R = R_('pm', ph, atk, stage); pl = Plates(m, stage, 'pm%d' % stage)
    core, eye = GLOW['plague'], EYES['plague']
    b = bobf(ph, 1.2); sw = math.sin(ph * TAU)
    # skeletal feet poking out under the robe
    for s in (1, -1):
        f, l = walk(ph, s); f = 0 if atk else f
        m.box((f * 9 + 8, s * 6, 2 + l * 3), (10, 5, 3), 'bone')
    # robe: tiered frustums with a swaying, tattered hem
    m.cone((0, 0, 26 + b), 42, 52, .42, 'shroud', dy=36)
    for k in range(12):
        a = k / 12 * TAU; r = 17 + R.uniform(-1, 1)
        m.box((math.cos(a) * r + sw * 1.5, math.sin(a) * r * .9, 4 + b), (8, 2, 12 + R.uniform(-3, 3)), 'shroud', rot=(0, 8, math.degrees(a) + 90))
    m.cyl((0, 0, 44 + b), 22, 3, 'iron', dy=20)
    with m.group((0, 0, 48 + b), ry=(16 if atk else 5)):
        # exposed ribs + spine
        hoops(m, [0, 4, 8], 7, 10, 2, 1.8, 6)
        spine(m, (-4, 0, 0), (-3, 0, 26), 7, 3.6, .7)
        ball(m, (2, 0, 8), (7, 8, 8) if stage < 2 else (12, 13, 13), core)
        # the brood sac on her back (weak point)
        ss = 1 + .05 * math.sin(ph * TAU * 2)
        ball(m, (-15, 0, 14), (30 * ss, 32 * ss, 34 * ss), 'rot')
        for k in range(6):
            a = k / 6 * TAU; ball(m, (-14 + math.cos(a) * 9, math.sin(a) * 10, 12 + math.sin(a * 2) * 9), 5 + stage * 1.5, core)
        if stage < 2:
            for k in range(4):
                a = (k / 3 - .5) * 2.4; bones.arch(m, (-14, 0, 12), 13, 15, math.degrees(a) + 90, 1.8, 7)
        for s in (1, -1): pl.add((0, s * 10, 24), (10, 9, 6), (s * 25, 0, 0), keep=True)
        # hooded skull + bone crown
        with m.group((4, 0, 30)):
            m.cone((-1, 0, 6), 16, 18, .25, 'shroud')
            skull(m, (4, 0, 4), 1.05, 0, eye)
            for k in range(5):
                a = (k / 4 - .5) * 2.0
                bones.tusk(m, (-2 + math.cos(a) * 2, math.sin(a) * 5, 12), math.degrees(a) + 180, 10, .4, 2.0, 4, 1.0)
    # four arms: upper pair swings the censer staff, lower pair claws forward
    hand = V(30, 10, 66 + b) if atk else V(12 + sw * 3, 18, 58 + b)
    arm(m, V(2, 11, 72 + b), hand, 15, 15, 3.2, 2.8)
    top = hand + (V(14, 0, 22) if atk else V(2, 0, 34)); bot = hand - (top - hand) * .9
    seg(m, bot, top, 2.4, 2.0, 'wood')
    cz = top + V(math.sin(ph * TAU) * 3 + (6 if atk else 0), 0, -9)
    seg(m, top, cz, .8, .8, 'iron'); ball(m, cz, 8, 'iron'); ball(m, cz + V(0, 0, -.5), 5.5, core)
    for s in (1, -1):
        hl = V(22, s * 9, 50 + b) if atk else V(10 - sw * s * 5, s * 15, 44 + b)
        arm(m, V(2, s * 9, 64 + b), hl, 12, 13, 2.6, 2.2)
        for k in range(3): bones.limb(m, tuple(hl), tuple(hl + V(4, s * (k - 1) * 1.5, -2)), 1.2, .3)
    if True:
        arm(m, V(2, -11, 72 + b), V(16, -16, 60 + b) if atk else V(4 - sw * 6, -18, 56 + b), 15, 15, 3.2, 2.8)
    crack_glow(m, stage, [(-14, 8, 66), (-14, -8, 58), (0, 10, 70), (-2, 0, 50)], core, R)
    m.point('core', (-14, 0, 60)); m.point('eye', (8, 0, 82))
    return m


# ====================================================================== BRUTE
def bruteMini(ph, atk, stage):
    m = Model('bruteMini'); R = R_('br', ph, atk, stage); pl = Plates(m, stage, 'br%d' % stage)
    core, eye = GLOW['ember'], EYES['ember']
    b = bobf(ph, 1.5); sway = math.sin(ph * TAU) * 6
    leg_pair(m, ph, atk, 22, 9, 13, 12, 18, 5, 7.5, 7, 'bone', boot='plate', bob=b, foot=(12, 8, 4))
    with m.group((0, 0, 22 + b), rz=sway, ry=(20 if atk else 8)):
        m.box((0, 0, 3), (14, 20, 6), 'iron')
        spine(m, (-5, 0, 2), (-5, 0, 26), 6, 5, .8)
        hoops(m, [-1, 3, 7, 11], 11, 14, 8, 2.6, 7)
        ball(m, (2, 0, 15), (9, 10, 10) if stage < 2 else (14, 15, 15), core)
        for s in (1, -1):
            pl.add((-2, s * 15, 27), (13, 9, 7), (s * 22, 0, 0), keep=True)
        pl.add((-8, 0, 20), (5, 22, 16), (0, 12, 0))
        with m.group((6, 0, 36)):
            skull(m, (3, 0, 2), 1.6, 0, eye)
            m.box((7, 0, -4), (6, 8, 3), 'bone')
            m.cone((0, 0, 8), 14, 6, .5, 'plate'); m.cyl((0, 0, 5.4), 15, 1.6, 'iron')
            for s in (1, -1): bones.tusk(m, (0, s * 6, 8), s * 80, 11, .55, 3, 4, .4)
    for s in (1, -1):
        sw = math.sin(ph * TAU + (0 if s > 0 else math.pi))
        sh = V(-1, s * 16, 46 + b)
        hand = V(24, s * 8, 8 + b) if atk else V(4 - sw * 9, s * 20, 12 + b)
        arm(m, sh, hand, 16, 16, 6, 5.5, 'bone', bend=(-1, s * .5, 0))
        m.box(tuple(hand + V(0, 0, -2)), (12, 11, 11), 'block', rot=(0, 0, 8 * s))
        for k in range(3): m.cone(tuple(hand + V(4, -3 + k * 3, 4)), 2.4, 5, .1, 'iron')
    crack_glow(m, stage, [(6, 6, 40), (6, -6, 36), (0, 14, 46), (0, -14, 46)], core, R)
    m.point('core', (4, 0, 37)); m.point('eye', (9, 0, 54))
    return m


# ====================================================================== ROT KING (wave 30 final boss)
def rotKing(ph, atk, stage):
    m = Model('rotKing'); R = R_('rk', ph, atk, stage); pl = Plates(m, stage, 'rk%d' % stage)
    core, eye = GLOW['plague'], EYES['plague']
    b = bobf(ph, 2.0); sw = math.sin(ph * TAU)
    lean = 14 if atk else 3
    leg_pair(m, ph, atk, 64, 12, 34, 33, 34, 8, 9, 8, 'iron', boot='plate', pl=pl, bob=b, foot=(19, 10, 6))
    # royal mantle + tassets
    for i in range(9):
        a = (i / 9 - .5) * 3.0
        pl.add((math.cos(a) * 11, math.sin(a) * 17, 57 + b), (6, 10, 18), (0, 12 * math.cos(a), math.degrees(a)))
    with m.group((0, 0, 64 + b), ry=lean):
        m.box((0, 0, 4), (20, 28, 10), 'gold')
        spine(m, (-8, 0, 2), (-7, 0, 52), 10, 7, .7, 2)
        # open ribcage around the plague heart (weak point)
        hoops(m, [-4, 1, 6, 11, 16], 15, 20, 12, 3.2, 8)
        hs = 1 + .06 * math.sin(ph * TAU * 2)
        ball(m, (3, 0, 30), ((12, 13, 14) if stage == 0 else (16, 17, 18) if stage == 1 else (22, 23, 24)) * np.array(hs), core)
        if stage < 2:
            for k in range(5): m.box((14.5, -8 + k * 4, 30), (1.6, 1.6, 22), 'iron')
            m.box((14.5, 0, 41), (1.6, 20, 1.6), 'iron'); m.box((14.5, 0, 19), (1.6, 20, 1.6), 'iron')
        if stage == 0:
            for s in (1, -1): m.box((12, s * 11, 30), (4, 6, 26), 'plate', rot=(0, -6, s * 20))
        # pauldrons with skull rows, flying-rib wings
        for s in (1, -1):
            pl.add((-2, s * 22, 50), (24, 14, 11), (s * 18, 0, 0), keep=True)
            ball(m, (-2, s * 23, 47), (20, 16, 14), 'plate')
            bones.skull_ring(m, 52, 0, 1, .7) if False else None
            for k in range(3): skull(m, (-8 + k * 7, s * 27, 54), .65, 0, 'void' if k != 1 else eye)
            for k in range(4):
                flap = math.sin(ph * TAU * 2) * 3
                bones.rib(m, (-10, s * 10, 48 - k * 6), (-26, s * (34 + k * 4), 74 - k * 4 + flap), (-34, s * (46 + k * 6), 50 - k * 10 + flap), 3.0, 1.2, 6)
        # mantle
        with m.group((-12, 0, 52), ry=16 + sw * 3):
            m.box((-2, 0, -32), (2.4, 42, 66), 'cloth')
        for k in range(10):
            a = (k / 9 - .5) * 3.6; ball(m, (-4 + math.cos(a) * 8, math.sin(a) * 15, 56), (9, 9, 7), 'fur')
        # skull + cathedral crown
        with m.group((4, 0, 62), ry=-lean * .5):
            skull(m, (2, 0, 6), 2.5, 0, eye)
            m.cyl((0, 0, 15), 19, 4, 'gold')
            for k in range(9):
                a = k / 9 * TAU; h = 14 if k % 3 == 0 else 9
                bones.limb(m, (math.cos(a) * 8, math.sin(a) * 8, 15), (math.cos(a) * 10, math.sin(a) * 10, 15 + h), 2.6, .3)
            from models import crystal
            crystal(m, (0, 0, 26), 14, 7, 'ley')
            for k in range(3):
                a = k / 3 * TAU + .5; crystal(m, (math.cos(a) * 9, math.sin(a) * 9, 22), 7, 4, 'ley')
    # scepter (right) and claw (left)
    sh = V(-2, 24, 114 + b)
    hand = V(36, 16, 84 + b) if atk else V(10 + sw * 4, 28, 74 + b)
    arm(m, sh, hand, 26, 26, 7, 6.5, 'iron'); ball(m, hand, 8.5, 'plate')
    top = hand + (V(30, 0, -24) if atk else V(2, 0, 52)); bot = hand - (top - hand) * .55
    seg(m, bot, top, 3.0, 2.6, 'gold')
    skull(m, tuple(top + V(0, 0, 4)), 1.1, 0, eye)
    from models import crystal
    crystal(m, tuple(top + V(0, 0, 12)), 10, 5, 'ley')
    shl = V(-2, -24, 114 + b); hl = V(26, -22, 86 + b) if atk else V(-sw * 10, -30, 76 + b)
    arm(m, shl, hl, 26, 26, 7, 6.5, 'iron'); ball(m, hl, 8, 'plate')
    for k in range(4): bones.tusk(m, tuple(hl + V(3, -3 + k * 2, -2)), 0, 7, .5, 1.8, 3, -.6)
    crack_glow(m, stage, [(10, 10, 104), (10, -10, 98), (-2, 22, 114), (-2, -22, 114), (4, 0, 80), (0, 12, 70)], core, R)
    m.point('core', (6, 0, 94)); m.point('eye', (8, 0, 140)); m.point('crown', (4, 0, 152))
    return m


# ====================================================================== PLAGUE LEVIATHAN (segmented)
def leviathan(ph, atk, stage):
    m = Model('leviathan'); R = R_('lv', ph, atk, stage); pl = Plates(m, stage, 'lv%d' % stage)
    core, eye = GLOW['soul'], EYES['soul']
    n = 9; L = 150
    pts = []
    for i in range(n):
        t = i / (n - 1); x = 60 - t * L
        y = math.sin((ph - t * .9) * TAU) * (5 + 9 * t)
        z = 18 + 3 * math.sin((ph * 2 - t * 1.8) * TAU) - 4 * t
        if atk and i < 2: z += 10 - i * 4
        pts.append(V(x, y, z))
    for i, p in enumerate(pts):
        t = i / (n - 1); d = 44 - 22 * t
        ball(m, p, (d * .9, d, d * .82), 'hide')
        # dorsal scute
        nxt = pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]
        yaw = math.degrees(math.atan2(nxt[1], nxt[0]))
        pl.add(tuple(p + V(0, 0, d * .36)), (d * .38, d * .56, 4), (0, -10, yaw), keep=(i % 3 == 0))
        for s in (1, -1):
            pl.add(tuple(p + V(0, s * d * .4, d * .12)), (d * .3, 4, d * .3), (s * 35, 0, yaw))
        bones.limb(m, tuple(p + V(0, 0, d * .38)), tuple(p + V(-8, 0, d * .38 + 16 - 8 * t)), 5 - 2 * t, .4)
        for s in (1, -1): bones.limb(m, tuple(p + V(0, s * d * .3, d * .3)), tuple(p + V(-6, s * (d * .3 + 8), d * .3 + 9 - 4 * t)), 3.4 - t, .3)
        # stubby bone legs that paddle
        if 0 < i < n - 1:
            for s in (1, -1):
                q = (ph * 2 + i * .23 + (0 if s > 0 else .5)) % 1
                f = math.sin(q * TAU) * 6; l = max(0, math.cos(q * TAU)) * 4
                hip = p + V(0, s * d * .4, -d * .1); foot = V(p[0] + f, p[1] + s * (d * .55 + 4), l + 1.5)
                kn = ik2(hip, foot, d * .3, d * .35, V(0, s, 1))
                seg(m, hip, kn, 4.4, 4, 'bone'); seg(m, kn, foot, 3.6, 1.6, 'bone')
        if stage >= 1 and i % 2 == 1:
            ball(m, p + V(0, 0, d * .3), (d * .3, d * .4, 4 + 3 * stage), core)
    # head + maw
    h = pts[0]; jaw = 18 if atk else 6 + 4 * math.sin(ph * TAU * 2)
    ball(m, h + V(18, 0, 4), (30, 36, 28), 'hide')
    pl.add(tuple(h + V(18, 0, 18)), (26, 30, 7), (0, 8, 0), keep=True)
    for s in (1, -1):
        pl.add(tuple(h + V(22, s * 15, 10)), (18, 5, 14), (0, 0, s * 12), keep=True)
        for k in range(3): ball(m, h + V(28 - k * 4, s * (11 + k), 16 + k), 2.6, eye)
        bones.tusk(m, tuple(h + V(32, s * 9, 6)), s * 35, 18, .5, 4.4, 5, -.4)
    m.box(tuple(h + V(34, 0, 2 - jaw * .2)), (14, 22, 3), 'bone', rot=(0, 18 + jaw, 0))
    ball(m, h + V(32, 0, 6), (6, 14, 4 + jaw * .4) if stage < 2 else (9, 16, 7 + jaw * .4), core)
    for k in range(6):
        y = -9 + k * 3.6
        m.cone(tuple(h + V(36, y, 8)), 2, 6, .1, 'bone', rot=(180, 0, 0))
    crack_glow(m, stage, [tuple(p + V(0, 0, 12)) for p in pts[1:6]], core, R)
    m.point('core', tuple(h + V(32, 0, 6))); m.point('eye', tuple(h + V(26, 0, 18)))
    return m


# ====================================================================== STALKER (frost reaper)
def stalker(ph, atk, stage):
    m = Model('stalker'); R = R_('st', ph, atk, stage); pl = Plates(m, stage, 'st%d' % stage)
    core, eye = GLOW['frost'], EYES['frost']
    b = bobf(ph, 2.4); sw = math.sin(ph * TAU)
    # digitigrade legs: knees bend backwards
    leg_pair(m, ph, atk, 60, 8, 32, 32, 46, 11, 5, 4.4, 'bone', boot='iron', bob=b, bend=(-1, 0, 0), foot=(14, 5, 3))
    lean = 30 if atk else 18
    with m.group((0, 0, 60 + b), ry=lean):
        m.box((0, 0, 2), (10, 14, 5), 'iron')
        spine(m, (-3, 0, 0), (-2, 0, 44), 11, 4.4, .6, 1.4)
        for k in range(7): m.cone((-5, 0, 6 + k * 6), 2.6, 7 + k % 2 * 4, .1, eye if stage else 'frost', rot=(0, -70, 0))
        hoops(m, [-1, 3, 7], 8, 10, 22, 1.8, 6)
        ball(m, (1, 0, 28), (5, 6, 6) if stage < 2 else (10, 11, 11), core)
        for s in (1, -1): pl.add((0, s * 11, 40), (12, 8, 6), (s * 22, 0, 0), keep=True)
        pl.add((5, 0, 30), (4, 14, 16), (0, -10, 0))
        # tattered cloak
        with m.group((-6, 0, 42), ry=22 + sw * 4):
            for k in range(5):
                m.box((-1, -10 + k * 5, -18 - R.uniform(0, 4) - (k % 2) * 5), (1.6, 4.6, 34 + (k % 2) * 8), 'robe')
        with m.group((5, 0, 52), ry=-lean * .8):
            skull(m, (3, 0, 2), 1.2, 0, eye)
            m.box((8, 0, 0), (10, 4, 3), 'bone')
            m.cone((-2, 0, 5), 13, 10, .3, 'robe')
            for s in (1, -1): bones.tusk(m, (-3, s * 4, 6), 180 + s * 25, 16, .45, 2.6, 5, .5)
    # scythe arms
    for s in (1, -1):
        sh = V(8, s * 12, 104 + b)
        hand = V(52, s * 10, 72 + b) if atk else V(26 - sw * s * 8, s * 18, 66 + b)
        arm(m, sh, hand, 26, 26, 3.6, 3.0, 'bone', bend=(-1, s * .4, .2))
        pts = bez(hand, hand + V(10, 0, 22), hand + V(24, -s * 2, 6) if not atk else hand + V(26, 0, -18), 7)
        chain(m, pts, 3.4, .4, 'bone')
        for p in pts[1:-1]: m.box(tuple(p + V(0, 0, -1.6)), (3, 1, 3), core if stage else 'frost')
    crack_glow(m, stage, [(14, 6, 96), (12, -6, 90), (6, 12, 100), (8, 0, 80)], core, R)
    m.point('core', (12, 0, 88)); m.point('eye', (30, 0, 108))
    return m


# ====================================================================== ALPHA HELLHOUND (quadruped)
def alphaHound(ph, atk, stage):
    m = Model('alphaHound'); R = R_('ah', ph, atk, stage); pl = Plates(m, stage, 'ah%d' % stage)
    core, eye = GLOW['ember'], EYES['ember']
    b = bobf(ph, 1.6); lunge = 10 if atk else 0
    chest = V(16 + lunge, 0, 34 + b); hips = V(-20 + lunge, 0, 32 - b)
    legs = [(chest + V(4, 8, -6), 1, 0), (chest + V(4, -8, -6), -1, .5), (hips + V(0, 9, -4), 1, .5), (hips + V(0, -9, -4), -1, 0)]
    for i, (hip, s, off) in enumerate(legs):
        q = (ph + off) % 1; f = math.sin(q * TAU); l = max(0, math.cos(q * TAU))
        if atk: f, l = (.8 if i < 2 else -.6), 0
        foot = V(hip[0] + f * 13, hip[1] + s * 1.5, 2 + l * 6)
        front = i < 2
        kn = ik2(hip, foot, 15, 17, V(-1, 0, 0) if front else V(1, 0, 0))
        seg(m, hip, kn, 7, 6, 'fur'); seg(m, kn, foot, 4.6, 3.4, 'fur'); ball(m, kn, 6, 'fur')
        m.box(tuple(foot + V(3, 0, 0)), (8, 6, 3.4), 'bone')
        for k in range(3): m.cone(tuple(foot + V(7, -2 + k * 2, 0)), 1.4, 4, .1, 'bone', rot=(0, 80, 0))
    ball(m, chest, (30, 26, 26), 'fur'); ball(m, hips, (26, 22, 22), 'fur')
    seg(m, chest, hips, 21, 19, 'fur')
    ball(m, (chest + hips) / 2 + V(0, 0, -2), (10, 14, 12) if stage < 2 else (16, 18, 16), core)
    for k in range(6):
        p = chest + (hips - chest) * (k / 5)
        pl.add(tuple(p + V(0, 0, 12)), (6, 9, 3), (0, -12, 0), mat='bone', keep=(k == 0))
        m.cone(tuple(p + V(0, 0, 15)), 3.2, 9 + (k % 2) * 4, .1, 'bone', rot=(0, -30, 0))
    for s in (1, -1):
        pl.add(tuple(chest + V(2, s * 12, 2)), (16, 4, 14), (0, 0, s * 8))
        pl.add(tuple(hips + V(0, s * 10, 2)), (14, 4, 12), (0, 0, -s * 8))
    # neck, collar, head
    hd = chest + V(20, 0, 10 + (2 if atk else math.sin(ph * TAU * 2) * 1.5))
    seg(m, chest + V(8, 0, 4), hd, 15, 12, 'fur')
    m.cyl(tuple(chest + V(10, 0, 6)), 20, 4, 'iron', rot=(0, 60, 0))
    for k in range(8):
        a = k / 8 * TAU; m.cone(tuple(chest + V(10, 0, 6) + V(math.sin(a) * 2, math.cos(a) * 10, math.sin(a) * 8)), 2, 6, .1, 'iron', rot=(0, 90, math.degrees(a)) if False else (math.degrees(a), 90, 0))
    with m.group(tuple(hd), ry=(-10 if atk else 6)):
        ball(m, (2, 0, 0), (16, 14, 12), 'fur')
        m.box((11, 0, 1), (14, 9, 7), 'fur')
        jaw = 22 if atk else 8
        m.box((11, 0, -4), (13, 8, 3), 'bone', rot=(0, jaw, 0))
        ball(m, (12, 0, -2), (8, 6, 3 + jaw * .1), core)
        for s in (1, -1):
            ball(m, (8, s * 4.6, 4), 2.6, eye)
            bones.tusk(m, (2, s * 5, 6), 180 + s * 20, 13, .4, 3, 4, .7)
            m.box((8, s * 3.5, 6), (12, 3, 3), 'plate', rot=(0, -8, 0))
    tail = [hips + V(-10, 0, 4)]
    for k in range(5): tail.append(tail[-1] + V(-6, math.sin(ph * TAU + k * .7) * 3, 2 - k * .8))
    chain(m, tail, 6, 1.6, 'fur')
    for p in tail[1:]: m.cone(tuple(p + V(0, 0, 3)), 2, 5, .1, 'bone')
    crack_glow(m, stage, [tuple(chest + V(0, 8, 8)), tuple(chest + V(0, -8, 8)), tuple(hips + V(0, 6, 8)), tuple(hips + V(0, -6, 8))], core, R)
    m.point('core', tuple((chest + hips) / 2)); m.point('eye', tuple(hd + V(8, 0, 4)))
    return m


BOSSES = {
    # name: (builder, size from BOSSES, element, stride px per walk cycle, P sheet px per game px, display scale)
    'bruteMini': (bruteMini, 2.4, 'ember', 30, 1.0, 1.5),
    'alphaHound': (alphaHound, 2.5, 'ember', 46, .8, 1.35),
    'plagueMother': (plagueMother, 2.8, 'plague', 30, .9, 1.3),
    'abomination': (abomination, 3.2, 'plague', 36, .85, 1.35),
    'gravelord': (gravelord, 3.5, 'soul', 40, .8, 1.25),
    'stalker': (stalker, 3.6, 'frost', 56, .8, 1.2),
    'rotKing': (rotKing, 4.2, 'plague', 46, .75, 1.3),
    'leviathan': (leviathan, 5.2, 'soul', 60, .7, 1.15),
}


def build(name, ph, atk, stage):
    d = BOSSES[name]
    return d[0](ph, atk, stage).scale(d[5])
