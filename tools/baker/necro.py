"""v5.8.14 Necromancer remodel: four hero forms baked from primitive models in 32 headings, matching Necromancer.png.

    python3 tools/baker/necro.py                 # bake assets/baked2/necro_{0..3}.webp + manifest.hero  (~minutes on 8 cores)
    python3 tools/baker/necro.py --preview out.png [stage ...]   # contact sheet of stages x headings (no files written)

Forms (hero level): 0 hooded mage Lv1-4, 1 skull pauldrons + gold ribcage Lv5-12, 2 unhooded lich with floating crown, bare ribs,
three orbiting flame skulls and a spirit-flame lower body Lv13-20, 3 horned crown, long gold-trimmed robe, flame-tattered cloak Lv21-25.
Models face +x (east), feet on z=0, units = game px at the hero's r0 = 11 (the game scales by hero.r / r0). Right hand (+y) holds the
crescent staff, left hand (-y) is open. Cells: 6 walk frames + 1 cast cell; rows = 32 headings (game atan2, 0 = east, clockwise).
"""
import os, sys, json, math, time
from multiprocessing import Pool
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import baker, rig, bones
from baker import Model
from rig import V, ik2, seg, ball, walk
from bones import skull
import materials
from materials import MATS, m_cloth, m_emit, fbm, mix, col, sstep

TAU = math.tau
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'assets', 'baked2')
NDIR, WALK = 32, 6
VS = 1.0          # on-screen scale of the hero sprite vs the r0 footprint (hitbox unchanged); v3 tried 1.5, v4 is back at 1x
PS = 2.5          # atlas px per screen px at gameplay zoom
P = PS * VS       # atlas px per model unit
GX, GY = 7.4, 10.4                      # staff foot (model units); kept forward so it clears the body facing west
ORB_ACT = [GX + 5.6, GY + .4, 47.6]     # orb centre in the cast cell (runtime puts the cast glow there)
R0 = 11.0
BRIGHT = (1.3, 1.24, 1.26)


def m_nrobe(ctx):
    n = len(ctx['P']); Pp = ctx['P']; g = fbm(Pp * np.array([.5, .5, .9]), 3, 401)
    fold = .82 + .18 * np.sin(Pp[:, 1] * 1.6 + 2.5 * g)
    return col('#401f50', n) * (.5 + .7 * g * fold)[:, None], None, None


def m_nrobe_d(ctx):
    n = len(ctx['P']); Pp = ctx['P']; g = fbm(Pp * .6, 3, 402)
    return col('#221430', n) * (.5 + .7 * g)[:, None], None, None


def m_leather(ctx):
    n = len(ctx['P']); g = fbm(ctx['P'] * .9, 3, 403)
    return mix(col('#1a110d', n), col('#4a3224', n), g), None, None


def m_hair(ctx):
    n = len(ctx['P']); g = fbm(ctx['P'] * np.array([1.6, 1.6, .5]), 3, 404)
    return mix(col('#b9b4c8', n), col('#f4f1fa', n), np.clip(.3 + g, 0, 1)), None, None


def m_pale(ctx):
    n = len(ctx['P']); g = fbm(ctx['P'] * .8, 3, 405)
    return mix(col('#b9a7b4', n), col('#f3e9ee', n), g), None, None


def m_goldn(ctx):
    n = len(ctx['P']); g = fbm(ctx['P'] * .7, 3, 406)
    return mix(col('#6b4a12', n), col('#e2b648', n), np.clip(.25 + .85 * g, 0, 1)), col('#ffb020', n) * .015, None


def m_wood(ctx):
    n = len(ctx['P']); g = fbm(ctx['P'] * np.array([.7, .7, 2.0]), 3, 407)
    return mix(col('#1e1428', n), col('#4b3552', n), g), None, None


def m_goldb(ctx):
    n = len(ctx['P']); g = fbm(ctx['P'] * .7, 3, 409)
    return mix(col('#7a4f0c', n), col('#ffd866', n), np.clip(.35 + .9 * g, 0, 1)), col('#ffb020', n) * .05, None


def m_leather2(ctx):
    n = len(ctx['P']); g = fbm(ctx['P'] * .9, 3, 410)
    return mix(col('#5a3a22', n), col('#a8784a', n), g), None, None


for k, f in {'goldb': m_goldb, 'leather2': m_leather2, 'bonew': lambda c: materials.m_bone(c, '#f1e8d2', '#a89878'),
             'veye': m_emit('#8a4cff', 1.55), 'vspirit': m_emit('#6a2af0', 1.7), 'vskull': lambda c: materials.m_bone(c, '#e2d0ff', '#8064b8')}.items():
    MATS[k] = f
materials.EMISSIVE.update({'veye', 'vspirit', 'vskull'})


for k, f in {'nrobe': m_nrobe, 'nrobe_d': m_nrobe_d, 'leather': m_leather, 'hair': m_hair, 'pale': m_pale, 'goldn': m_goldn,
             'staffw': m_wood, 'vflame': m_emit('#5a1ee6', 1.55), 'vgem': m_emit('#6a2aff', 1.6)}.items():
    MATS[k] = f
materials.EMISSIVE.update({'vflame', 'vgem'})


def L(a, b, d0, d1, mat): bones.limb(Model_ref[0], tuple(a), tuple(b), d0, d1, mat)


Model_ref = [None]


def skirt(m, ph, z_top, r_top, r_bot, z_hem, n, mat, tipmat=None, gap=0.0, seed=0, jag=2.6, arc=None, tip=(1.6, 3.6), tipall=False):
    """ragged robe: n tapered cloth strips from a ring at z_top down to a jagged hem, each ending in two pointed tatters.
    gap leaves the front (+x) open so the legs/tabard show; arc=(a0,a1) limits the strips to a sector (cloaks)."""
    import random
    R = random.Random(seed)
    for i in range(n):
        a = (arc[0] + (arc[1] - arc[0]) * (i + .5) / n) if arc else i / n * TAU
        if gap and abs(((a + math.pi) % TAU) - math.pi) < gap: continue
        ca, sa = math.cos(a), math.sin(a); sway = math.sin(ph * TAU + i * 1.3) * .7
        zh = z_hem + R.uniform(-jag * .35, jag)
        top = V(ca * r_top, sa * r_top, z_top); bot = V(ca * r_bot - sway * .5, sa * r_bot, zh)
        w = TAU * r_bot / (n if not arc else n * TAU / (arc[1] - arc[0])) * 1.3
        seg(m, top, bot, max(1.6, TAU * r_top / n * 1.4), w, mat)
        for k, sgn in enumerate((-1, 1)):
            off = V(-sa * sgn * w * .28, ca * sgn * w * .28, 0); ln = R.uniform(*tip)
            seg(m, bot + off, bot + off + V(ca * .9, sa * .9, -ln), w * .55, .2, (tipmat if (tipmat and (tipall or (i + k) % 2 == 0)) else mat))


def staff_off(stage, hd):
    """extra sideways staff offset (model units) so the crescent/orb clear the silhouette around north (hd = heading index 0..31, 24 = north)."""
    if hd is None: return 0.0
    dn = abs(((hd - 24 + 16) % 32) - 16) / 32 * TAU
    w = max(0.0, math.cos(dn * 1.6)) if dn < TAU / 6.4 else 0.0
    return w * (3.2 + (3.6 if stage == 3 else 0.0))


def build(stage, ph, act=0, hd=None):
    m = Model('necro%d' % stage); Model_ref[0] = m
    bob = .5 * math.cos(ph * 2 * TAU) if not act else .2
    sw = math.sin(ph * TAU)
    hooded = stage < 2
    # ---------------------------------------------------------------- legs and boots (stages 1-2 of the art)
    if stage <= 1:
        for s in (1, -1):
            f, l = walk(ph, s) if not act else ((.5 if s > 0 else -.5), 0)
            H = V(0, s * 2.2, 13 + bob); F = V(f * 3.6 + .8, s * 2.7, l * 1.8 + 1.2)
            K = ik2(H, F, 7, 6.5, (1, 0, 0))
            seg(m, H, K, 3.0, 2.6, 'nrobe_d'); seg(m, K, F + V(0, 0, 1.2), 3.0, 2.6, 'leather')
            ball(m, K + V(.3, 0, 0), 3.3, 'leather2')                                   # boot cuff
            m.box(tuple(F + V(1.4, 0, -.2)), (5.8, 3.0, 2.6), 'leather')
            m.box(tuple(F + V(4.0, 0, -.5)), (1.6, 2.4, 1.8), 'leather2')
    # ---------------------------------------------------------------- robe / spirit body
    if stage in (0, 1):
        m.cone((0, 0, 12.5 + bob * .3), 8.0, 9, .9, 'nrobe_d')                            # under-robe
        skirt(m, ph, 17 + bob * .3, 4.6, 6.9, 6.6, 11, 'nrobe', gap=.66, seed=11 + stage, tip=(1.8, 3.8))
        if stage == 1:                                                                    # gold-trimmed tabard in the front opening
            m.box((6.4, 0, 9.6), (.9, 5.0, 11.5), 'nrobe_d', rot=(0, -9, 0))
            for s in (1, -1): m.box((6.6, s * 2.6, 9.6), (.9, .9, 11.5), 'goldb', rot=(0, -9, 0))
            m.box((7.2, 0, 4.4), (.9, 5.8, 1.0), 'goldb')
            seg(m, V(7.3, 0, 4.0), V(7.8, 0, 1.6), 3.4, .3, 'nrobe_d')
            m.box((6.7, 0, 9.0), (.8, 1.0, 5.0), 'goldb', rot=(0, -9, 0))
    elif stage == 2:
        skirt(m, ph, 16.5 + bob * .3, 5.2, 6.8, 12.6, 9, 'nrobe_d', tipmat='vflame', gap=1.0, seed=21, jag=1.6, tip=(1.6, 3.0))
        seg(m, V(.6, 0, 17 + bob), V(-1.0, 0, 3.0), 15.0, 5.0, 'vspirit'); seg(m, V(-1.4, 0, 3.4), V(-3.0, .6, -.2), 4.4, .6, 'vflame')                # spirit body tapering to a point
        for i in range(8):                                                                 # wisps
            a = i / 8 * TAU + .3 + (.5 if abs(((i / 8 * TAU + .3 + math.pi) % TAU) - math.pi) < .7 else 0); fl = math.sin(ph * TAU * 2 + i * 1.7) * 1.3
            r0, r1 = 5.0, 8.4 + (i % 3) * 1.6
            p0 = V(math.cos(a) * r0, math.sin(a) * r0, 10 + bob); p1 = V(math.cos(a) * r1 - 1.0, math.sin(a) * r1 + fl, 4.2 - (i % 3) * 1.1)
            p2 = p1 + V(-1.4 + math.cos(a + 1.2) * 1.6, math.sin(a + 1.2) * 1.6, -2.2)
            seg(m, p0, p1, 4.4, 2.0, 'vflame'); seg(m, p1, p2, 2.0, .2, 'vflame')
    else:
        m.cone((0, 0, 9 + bob * .3), 15, 18, .7, 'nrobe_d')                               # under-robe to the ground
        skirt(m, ph, 19 + bob * .3, 6.0, 10.6, 1.4, 13, 'nrobe', tipmat='vflame', gap=.4, seed=31, jag=2.0, tip=(1.4, 3.2))
        # long gold-trimmed tabard down the front
        m.box((7.4, 0, 9.8), (1.0, 6.0, 19.0), 'nrobe_d', rot=(0, -12, 0))
        for s in (1, -1): m.box((7.6, s * 3.1, 9.8), (1.0, 1.0, 19.0), 'goldb', rot=(0, -12, 0))
        m.box((7.8, 0, 11.0), (.9, 1.2, 12.0), 'goldb', rot=(0, -12, 0))
        m.box((9.3, 0, 1.2), (1.0, 7.0, 1.2), 'goldb')
        m.sphere((7.9, 0, 15.0), (1.4, 2.2, 3.4), 'vgem')
    # ---------------------------------------------------------------- torso
    with m.group((0, 0, bob), ry=2 if not act else -3):
        m.cone((0, 0, 22.2), 9.6 if stage < 2 else 11.0, 9.5, 1.12, 'nrobe_d')
        if stage == 0: m.box((4.6, 0, 22.0), (1.6, 5.4, 9.0), 'nrobe', rot=(0, -6, 0))
        if stage in (0, 1):
            m.cyl((0, 0, 15.6), 10.0, 2.2, 'leather2')                                     # belt
            if stage == 0: m.box((5.1, 0, 15.6), (1.4, 2.8, 2.6), 'goldb')
            m.box((1.4, -5.6, 12.2), (5.0, 3.0, 5.2), 'leather2')                          # satchel on the left hip
            m.box((1.6, -6.0, 14.4), (5.2, 2.6, 1.8), 'leather')
            m.box((3.6, -6.4, 13.2), (1.0, .8, 1.2), 'goldb')
            m.box((1.4, 0, 22.3), (1.0, 12.6, 1.3), 'leather', rot=(-34, 0, 0))           # strap
        if stage == 1:
            m.box((4.2, 0, 22.0), (1.6, 7.4, 10.4), 'void')                                 # dark chest: the gaps between ribs
            m.box((5.5, 0, 22.2), (1.2, 1.5, 10.0), 'goldb')                              # sternum
            for z in (19.0, 21.1, 23.2, 25.3):                                            # four curved gold rib pairs
                for s_ in (1, -1):
                    pts = bones.bez((5.7, s_ * 1.0, z + .5), (5.9, s_ * 5.6, z + .7), (1.4, s_ * 6.8, z - .9), 7)
                    bones.chain(m, pts, 1.2, 1.0, 'goldb', joints=False)
            m.box((5.0, 0, 27.4), (1.2, 9.0, 1.6), 'goldb')                               # collar
            skull(m, (5.8, 0, 15.2), .78, 0, 'vgem', 'bonew')                               # skull buckle
        if stage >= 2:
            m.box((4.0, 0, 22.4), (1.6, 7.6, 11.0), 'void')                                  # dark chest
            m.box((4.7, 0, 22.4), (.8, 1.8, 10.4), 'vflame')                                 # glow showing between the ribs
            m.box((5.6, 0, 22.4), (1.1, 1.5, 10.6), 'bonew')                                 # sternum
            for z in (18.6, 20.7, 22.8, 24.9, 27.0):
                for s_ in (1, -1):
                    pts = bones.bez((5.8, s_ * 1.0, z + .4), (6.0, s_ * 5.4, z + .6), (1.4, s_ * 6.6, z - .9), 7)
                    bones.chain(m, pts, 1.15, .95, 'bonew', joints=False)
            m.cyl((0, 0, 15.2), 10.6, 2.4, 'goldb'); skull(m, (5.6, 0, 15.2), .5, 0, 'vgem', 'bonew')
            for s in (1, -1):
                m.box((0, s * 5.4, 28.4), (9.5, 3.0, 1.6), 'goldb', rot=(s * 14, 0, 0))
                m.box((3.4, s * 3.6, 22.0), (1.0, 1.2, 9.0), 'goldb', rot=(s * 10, 0, 0))   # gold armour edges round the ribs
            m.box((-0.2, 0, 28.6), (8.6, 8.8, 1.5), 'goldb')
            m.box((5.2, 0, 17.4), (1.0, 3.0, 3.0), 'vgem', rot=(45, 0, 0))
        # ---------------------------------------------------------------- shoulders
        if stage == 0:
            skirt(m, 0, 29.5, 3.4, 7.2, 23.8, 10, 'nrobe', seed=5, jag=1.6, tip=(1.0, 2.2))  # hood capelet
        for s in (1, -1):
            if stage == 1:
                m.sphere((0, s * 6.4, 27.4), (6.4, 6.0, 4.2), 'goldb')
                skull(m, (0.4, s * 8.0, 29.0), 1.05, s * 90, 'void', 'bonew')
            elif stage == 2:
                m.sphere((0, s * 6.6, 27.6), (7.6, 6.6, 4.4), 'goldb')
                for k in range(3):
                    bones.limb(m, (-1.5 + k * 1.6, s * (7.2 + k), 28.2), (-3.2 + k * 1.2, s * (10.2 + k * 1.8), 33.6 + k * 1.6), 1.9, .3, 'bonew')
            elif stage == 3:
                m.sphere((0, s * 6.8, 27.8), (8.4, 7.2, 5.0), 'goldb')
                skull(m, (0.6, s * 8.8, 30.2), 1.5, s * 90, 'void', 'bonew')
                for k in range(2):
                    bones.limb(m, (-2.0 + k * 2.6, s * (9.4 + k * .6), 31.0), (-3.6 + k * 2.4, s * (12.8 + k * 1.4), 36.0 + k * 1.2), 2.0, .3, 'bonew')
    # ---------------------------------------------------------------- head
    hp = V(0.9, 0, 33.6 + bob)
    with m.group(tuple(hp), ry=1 if not act else -4):
        m.sphere((0, 0, 0), (7.2, 6.4, 8.0), 'pale')
        m.sphere((2.4, 0, -.8), (5.6, 5.0, 6.0), 'pale')
        if hooded:
            m.cone((-.8, 0, 3.8), 11.6, 14.5, .1, 'nrobe', rot=(0, -8, 0))               # pointed hood
            m.cone((-1.8, 0, -1.4), 13.2, 8.5, .8, 'nrobe')                               # hood back
            m.sphere((3.6, 0, 1.6), (4.0, 5.6, 4.2), 'void')                              # brow shadow
            m.sphere((4.4, 0, -1.6), (2.4, 3.6, 3.4), 'pale')                             # lit lower face
            for s in (1, -1):
                m.sphere((5.9, s * 1.5, .2), 2.2, 'veye')
                m.box((3.6, s * 3.1, -2.4), (2.2, 1.3, 5.2), 'hair', rot=(0, 0, s * 16))  # white hair framing the face
                m.box((2.6, s * 3.0, -5.6), (1.6, 1.1, 3.4), 'hair')
            m.box((5.2, 0, 4.4), (.8, 5.8, 1.3), 'nrobe_d')
        else:
            for s in (1, -1): m.sphere((5.2, s * 1.5, .5), 2.2, 'veye')
            m.sphere((3.6, 0, 1.9), (2.0, 4.6, .9), 'void')                                # brow
            for i, y in enumerate((-4.4, -2.6, -.8, 1.0, 2.8, 4.4)):                       # long white hair swept back and down
                sway = math.sin(ph * TAU + i) * 1.0
                bones.limb(m, (-1.4, y, 3.4), (-5.4, y * 1.35 + sway, -4.0 - (i % 3)), 2.4, 1.6, 'hair')
                bones.limb(m, (-5.4, y * 1.35 + sway, -4.0 - (i % 3)), (-7.0, y * 1.5 + sway * 1.5, -14.5 - (i % 2) * 2), 1.6, .5, 'hair')
            m.sphere((-.4, 0, 3.0), (7.4, 7.4, 3.6), 'hair')
            for s_ in (1, -1):
                bones.limb(m, (1.6, s_ * 3.8, 1.5), (1.4, s_ * 5.0, -8.5), 2.2, 1.0, 'hair'); bones.limb(m, (1.4, s_ * 5.0, -8.5), (.8, s_ * 5.4, -14.0), 1.0, .4, 'hair')
                m.box((2.6, s_ * 3.5, 1.4), (2.6, 1.0, 5.2), 'hair', rot=(0, 0, s_ * 12))
            bones.limb(m, (3.6, 0, -3.2), (4.4, 0, -10.0), 3.4, .6, 'hair')               # beard
            for s_ in (1, -1): bones.limb(m, (3.4, s_ * 1.4, -3.0), (3.9, s_ * 1.8, -7.6), 1.6, .4, 'hair')
        if stage == 2:                                                                    # floating crown with violet gem
            zc = 11.0 + .6 * math.sin(ph * TAU * 2)
            m.cyl((0, 0, zc), 6.8, 1.5, 'goldb')
            for k in range(7):
                a = k / 7 * TAU; h = 5.2 if k == 0 else 3.4
                m.cone((math.cos(a) * 3.2, math.sin(a) * 3.2, zc + 1.0 + h / 2), 1.8, h, .15, 'goldb')
            m.sphere((3.9, 0, zc + 1.2), 2.4, 'vgem')
        if stage == 3:                                                                    # horned gold crown
            m.cyl((0, 0, 5.8), 7.4, 2.2, 'goldb')
            for k in range(5):
                a = (k / 4 - .5) * 2.6
                m.cone((math.cos(a) * 3.6, math.sin(a) * 3.6 * 1.1, 8.6 + (2.4 if k == 2 else 0)), 2.0, 5.0 + (2.6 if k == 2 else 0), .2, 'goldb')
            m.sphere((4.1, 0, 6.4), 2.4, 'vgem')
            for s in (1, -1):    # large curved bone horns: out, then up and in
                pts = bones.bez((-.2, s * 3.6, 6.4), (-.6, s * 13.0, 8.0), (-1.6, s * 10.0, 21.0), 9)
                bones.chain(m, pts, 3.8, .5, 'bonew', joints=False)
                bones.limb(m, (-.4, s * 4.0, 6.8), (-1.0, s * 7.0, 7.4), 4.2, 3.6, 'goldb')
    # ---------------------------------------------------------------- staff (right hand) held off the body
    S_r = V(0, 5.6, 26.6 + bob); S_l = V(0, -5.6, 26.6 + bob)
    sleeve = 'nrobe' if stage != 2 else 'nrobe_d'
    gx, gy = GX, GY + staff_off(stage, hd)
    staff_base = V(gx, gy, 0.0); staff_top = V(gx, gy, 44.0)
    hand_r = V(gx, gy - .4, 22.0)
    if act: staff_base = V(gx - 3.0, gy, 0.0); staff_top = V(gx + 5.0, gy + .4, 43.0); hand_r = V(gx + 1.0, gy - .3, 24.5)
    seg(m, staff_base, staff_top, 1.7, 1.4, 'staffw')
    m.cone(tuple(staff_base + V(0, 0, 1.6)), 2.0, 3.2, .1, 'goldb', rot=(180, 0, 0))
    c0 = staff_top + V(0, 0, 4.6)
    for i in range(10):   # pale bone crescent opening forward
        t0 = math.radians(-60 + i * 13); t1 = math.radians(-60 + (i + 1) * 13)
        r = 6.4; w0 = 1.2 + 2.6 * math.sin((i / 10) * math.pi); w1 = 1.2 + 2.6 * math.sin(((i + 1) / 10) * math.pi)
        a = c0 + V(-math.cos(t0) * r + 2.0, 0, math.sin(t0) * r); b = c0 + V(-math.cos(t1) * r + 2.0, 0, math.sin(t1) * r)
        bones.limb(m, tuple(a), tuple(b), w0, w1, 'bonew')
    m.sphere(tuple(c0 + V(.6, 0, 0)), (3.8 if not act else 5.0,) * 3, 'vgem')
    m.cyl(tuple(staff_top + V(0, 0, 0.6)), 2.6, 1.2, 'goldb')
    E = ik2(S_r, hand_r, 8.2, 8.4, (-.6, 1.0, -.5))
    seg(m, S_r, E, 3.4, 3.0, 'nrobe_d'); seg(m, E, hand_r + V(0, -.6, 1.0), 3.2, 4.4, sleeve); ball(m, E, 3.2, 'nrobe_d')
    ball(m, hand_r, 2.6, 'pale')
    if stage >= 1: m.cyl(tuple(hand_r + V(0, -.4, 1.8)), 3.4, 1.2, 'goldb')
    # ---------------------------------------------------------------- left arm outstretched, open hand
    hand_l = V(10.0, -6.5, 30.0) if act else V(8.6 + sw * 1.2, -10.4, 24.0 + sw * .4)
    E2 = ik2(S_l, hand_l, 8.4, 8.6, (-.8, -.6, -.5))
    seg(m, S_l, E2, 3.4, 3.0, 'nrobe_d'); ball(m, E2, 3.2, 'nrobe_d')
    fw = (hand_l - E2); fw /= np.linalg.norm(fw)
    wrist = hand_l - fw * 1.6
    seg(m, E2, wrist, 3.0, 5.0, sleeve)                                                   # bell sleeve
    side = np.cross(fw, (0, 0, 1)); side /= np.linalg.norm(side); up = np.cross(side, fw)
    for k in (-1, 0, 1):                                                                  # ragged cuff
        seg(m, wrist + side * k * 1.6, wrist + side * k * 1.8 - up * 2.4 - fw * .4, 1.6, .2, sleeve)
    if stage >= 1: seg(m, wrist - fw * .2, wrist + fw * .5, 4.0, 4.0, 'goldb')
    ball(m, hand_l, (2.8, 2.8, 2.4), 'pale')
    for k, ang in enumerate((-50, -18, 14, 44)):                                          # splayed fingers
        d = fw * math.cos(math.radians(ang * .6)) + side * math.sin(math.radians(ang)) * .9 + up * .25
        d /= np.linalg.norm(d)
        seg(m, hand_l + d * .8, hand_l + d * 3.4, 1.1, .7, 'pale')
    seg(m, hand_l + up * .6, hand_l + up * 2.4 + fw * 1.2, 1.1, .7, 'pale')               # thumb
    # ---------------------------------------------------------------- cloaks
    if stage == 2:
        cs = math.sin(ph * TAU) * 1.4
        m.box((-5.4, 0, 20 + bob), (1.0, 13.0, 16), 'nrobe', rot=(0, 7 + cs, 0))
        for i in range(8):
            y = (i / 7 - .5) * 12.0; fl = math.sin(ph * TAU * 2 + i * 1.6) * 1.4
            top = V(-6.2, y, 13.0 + bob); tip = V(-7.6 + fl, y * 1.15, max(.4, 8.0 - (i % 3) * 2.2))
            seg(m, top, tip, 3.2, .3, 'vflame')
    elif stage == 3:
        skirt(m, ph, 28.5 + bob, 5.6, 16.5, 2.4, 14, 'nrobe_d', tipmat='vflame', seed=37, jag=2.6, arc=(math.pi * .34, math.pi * 1.66), tip=(3.6, 7.0), tipall=True)
        for s in (1, -1):                                                                 # flame-tattered cloak edges
            for j in range(6):
                a = math.pi * (1 - s * .62); zz = 26 - j * 4.4 + bob; rr = 8.0 + j * 1.8; fl = math.sin(ph * TAU * 2 + j * 1.3 + s) * 1.0
                p0 = V(math.cos(a) * rr, math.sin(a) * rr, zz)
                seg(m, p0, p0 + V(-2.0 + fl * .4, s * (6.0 + j * .6), -2.4 + fl), 4.2, .3, 'vflame')
            for j in range(5):                                                            # flames flaring off the back
                a = math.pi + (j - 2) * .38; fl = math.sin(ph * TAU * 2 + j * 1.9) * 1.2
                p0 = V(math.cos(a) * 13.0, math.sin(a) * 13.0, 9 + (j % 2) * 5 + bob)
                seg(m, p0, p0 + V(math.cos(a) * 6.0, math.sin(a) * 6.0 + fl, 1.5 + fl), 4.0, .3, 'vflame')
    else:
        m.box((-5.2, 0, 21 + bob), (1.0, 11.5, 11), 'nrobe_d', rot=(0, 10 + sw, 0))
    return m


OUTLINE = np.array([13, 6, 22], float)


def pix(img):
    """pixel-art finish for a sprite shown at 1/P scale: sharpen at the on-screen frequency, boost saturation, harden the
    body alpha and add a dark outline P px wide (= 1 screen px at gameplay zoom). The soft ground shadow is left alone."""
    from scipy.ndimage import gaussian_filter, binary_dilation
    a = img[..., 3].astype(float) / 255; rgb = img[..., :3].astype(float)
    body = a > .7
    bl = gaussian_filter(rgb, (PS * .7, PS * .7, 0))
    rgb = rgb + .85 * (rgb - bl)
    lum = (rgb @ np.array([.3, .59, .11]))[..., None]
    rgb = np.clip(lum + (rgb - lum) * 1.1, 0, 255)
    a2 = np.where(body, 1.0, a)
    r = int(round(PS)); yy, xx = np.mgrid[-r:r + 1, -r:r + 1]
    ol = binary_dilation(body, structure=(xx * xx + yy * yy) <= r * r + .5) & ~body
    rgb[ol] = OUTLINE; a2[ol] = .94
    return np.dstack([rgb, a2 * 255]).round().astype(np.uint8)


NAMES = ['necro_0', 'necro_1', 'necro_2', 'necro_3']


def _job(a):
    stage, d, c, box = a
    ph, act = (c / WALK, 0) if c < WALK else (0, 1)
    prims = build(stage, ph, act, d).prims
    return pix(rig.render_unit(prims, d / NDIR * TAU, box, P, 4, ao=(6, 12.0), damage=0, seed=stage, tint=BRIGHT))


def hero_box():
    samp = []
    for st in range(4):
        for c in range(0, WALK + 1, 2):
            ph, act = (c / WALK, 0) if c < WALK else (0, 1)
            for hd in (None, 24):
                pr = build(st, ph, act, hd).prims
                for h in range(0, 360, 45): samp.append((pr, math.radians(h)))
    bb = rig.bounds_for(samp)
    return bb, rig.box_for(bb, P)


SKZ = 10.0     # model z of the skull centre in the sprite model (the atlas anchor is the skull centre)
SKULL_N = 16


def build_skull():
    m = Model('necroskull'); Model_ref[0] = m
    m.sphere((-1.2, 0, SKZ), 5.6, 'vflame')                                              # flame halo
    skull(m, (0, 0, SKZ), .85, 0, 'vgem', 'vskull')
    seg(m, V(-2.4, 0, SKZ), V(-8.4, 0, SKZ + 1.2), 4.6, .3, 'vflame')                      # trailing flame
    seg(m, V(-2.0, 1.2, SKZ - .6), V(-6.0, 2.4, SKZ - 1.6), 2.6, .2, 'vflame')
    return m


def bake_skull(meta):
    """one small sheet of the flame skull in 16 headings (facing +x, trail behind); the runtime orbits three of them on G.time."""
    from bake2 import grid, crop_box
    pr = build_skull().prims
    bb = rig.bounds_for([(pr, math.radians(h)) for h in range(0, 360, 22)]); box = rig.box_for(bb, P); x0, y0, W, H = box
    fr = []
    for d in range(SKULL_N):
        f = pix(rig.render_unit(pr, d / SKULL_N * TAU, box, P, 4, ao=(6, 12.0), damage=0, seed=7, tint=BRIGHT))
        f[..., 3] = np.where(f[..., 3] > 170, f[..., 3], 0)                              # no baked ground shadow
        fr.append(f)
    cx0, cy0, cx1, cy1 = crop_box([fr]); Wc, Hc = cx1 - cx0, cy1 - cy0
    S, cols, rows = grid([f[cy0:cy1, cx0:cx1] for f in fr], SKULL_N, Wc, Hc)
    save(S, os.path.join(OUT, 'necro_skull.webp'))
    ay = -y0 * P - cy0 - .66913 * SKZ * P
    meta['skull'] = dict(file='necro_skull.webp', w=Wc, h=Hc, ax=round(-x0 * P - cx0, 2), ay=round(ay, 2), n=SKULL_N, cols=cols, rows=rows, P=P)
    print('skull sheet %dx%d x%d = %.2f MB decoded' % (Wc, Hc, SKULL_N, Wc * Hc * 4 * SKULL_N / 1e6))


def save(arr, path, q=88):
    Image.fromarray(arr).save(path, 'WEBP', quality=q, method=5, alpha_quality=92)


def bake():
    from bake2 import grid, crop_box, write_manifest
    baker.ensure_tracer(); os.makedirs(OUT, exist_ok=True)
    bb, box = hero_box(); x0, y0, W, H = box; nc = WALK + 1
    meta = dict(vs=VS, orb=ORB_ACT, P=P, w=W, h=H, ax=round(-x0 * P, 2), ay=round(-y0 * P, 2), nc=nc, walk=WALK, dirs=NDIR, stages=4, r0=R0, files=[], top=round(-bb[2], 1))
    allf = []
    with Pool(int(os.environ.get('BAKE_JOBS', '8'))) as pool:
        for st in range(4):
            t0 = time.time()
            allf.append(pool.map(_job, [(st, d, c, box) for d in range(NDIR) for c in range(nc)], chunksize=4))
            print('stage', st, '%.0fs' % (time.time() - t0), flush=True)
    ax0, ay0 = meta['ax'], meta['ay']; tot = 0; meta['forms'] = []
    for st in range(4):      # every form is cropped to its own union box, so the slim hooded forms do not pay for the wide cloak
        cx0, cy0, cx1, cy1 = crop_box([allf[st]]); Wc, Hc = cx1 - cx0, cy1 - cy0
        S, cols, rows = grid([f[cy0:cy1, cx0:cx1] for f in allf[st]], nc, Wc, Hc)
        fn = NAMES[st] + '.webp'; save(S, os.path.join(OUT, fn)); meta['files'].append(fn)
        meta['forms'].append(dict(w=Wc, h=Hc, ax=round(ax0 - cx0, 2), ay=round(ay0 - cy0, 2), cols=cols, rows=rows, decodedMB=round(Wc * Hc * 4 * NDIR * nc / 1e6, 1)))
        tot += os.path.getsize(os.path.join(OUT, fn))
    big = max(meta['forms'], key=lambda f: f['w'] * f['h']); meta.update({k: big[k] for k in ('w', 'h', 'ax', 'ay', 'cols', 'rows')})
    meta['oy'] = [[round(staff_off(st, d), 2) for d in range(NDIR)] for st in range(4)]   # staff sideways offset per form/heading (orb follows it)
    bake_skull(meta)
    meta['decodedMB'] = big['decodedMB']
    write_manifest('hero', None, meta)
    print('baked hero: cells', [(f['w'], f['h'], f['decodedMB']) for f in meta['forms']], 'MB decoded per form (only the active form is resident); worst %.1f MB, %.2f MB on disk for all four' % (meta['decodedMB'], tot / 1e6))


def preview(path, stages, heads=tuple(int(x) for x in os.environ.get('HEADS', '0,4,8,12,16,20,24,28').split(','))):
    baker.ensure_tracer(); bb, box = hero_box(); x0, y0, W, H = box
    rows = []
    for st in stages:
        row = []
        for h in heads:
            row.append(pix(rig.render_unit(build(st, .0, 0, h).prims, h / NDIR * TAU, box, P, 3, ao=(5, 12.0), damage=0, seed=st, tint=BRIGHT)))
        row.append(pix(rig.render_unit(build(st, 0, 1).prims, 0, box, P, 3, ao=(5, 12.0), damage=0, seed=st, tint=BRIGHT)))
        rows.append(np.concatenate(row, axis=1))
    S = np.concatenate(rows, axis=0)
    bg = np.zeros(S.shape[:2] + (3,), np.uint8); bg[:] = (30, 26, 24)
    a = S[..., 3:4] / 255.0
    out = (S[..., :3] * a + bg * (1 - a)).astype(np.uint8)
    Image.fromarray(out).save(path); print('preview', path, out.shape)
    im = Image.fromarray(out); one = im.resize((int(im.width / PS), int(im.height / PS)), Image.BOX)
    one.resize((one.width * 3, one.height * 3), Image.NEAREST).save(path.replace('.png', '_1x3.png'))


if __name__ == '__main__':
    if '--preview' in sys.argv:
        i = sys.argv.index('--preview'); st = [int(x) for x in sys.argv[i + 2:]] or [0, 1, 2, 3]
        preview(sys.argv[i + 1], st)
    else:
        bake()
