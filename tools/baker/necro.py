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
P = 3.0
R0 = 11.0
BRIGHT = (1.3, 1.24, 1.26)


def m_nrobe(ctx):
    n = len(ctx['P']); Pp = ctx['P']; g = fbm(Pp * np.array([.5, .5, .9]), 3, 401)
    fold = .82 + .18 * np.sin(Pp[:, 1] * 1.6 + 2.5 * g)
    return col('#55308a', n) * (.55 + .8 * g * fold)[:, None], None, None


def m_nrobe_d(ctx):
    n = len(ctx['P']); Pp = ctx['P']; g = fbm(Pp * .6, 3, 402)
    return col('#2a1540', n) * (.5 + .9 * g)[:, None], None, None


def m_leather(ctx):
    n = len(ctx['P']); g = fbm(ctx['P'] * .9, 3, 403)
    return mix(col('#1a110d', n), col('#4a3224', n), g), None, None


def m_hair(ctx):
    n = len(ctx['P']); g = fbm(ctx['P'] * np.array([1.6, 1.6, .5]), 3, 404)
    return mix(col('#b9b4c8', n), col('#f4f1fa', n), np.clip(.3 + g, 0, 1)), None, None


def m_pale(ctx):
    n = len(ctx['P']); g = fbm(ctx['P'] * .8, 3, 405)
    return mix(col('#6a5a68', n), col('#b8a6ae', n), g), None, None


def m_goldn(ctx):
    n = len(ctx['P']); g = fbm(ctx['P'] * .7, 3, 406)
    return mix(col('#6b4a12', n), col('#e2b648', n), np.clip(.25 + .85 * g, 0, 1)), col('#ffb020', n) * .015, None


def m_wood(ctx):
    n = len(ctx['P']); g = fbm(ctx['P'] * np.array([.7, .7, 2.0]), 3, 407)
    return mix(col('#1e1428', n), col('#4b3552', n), g), None, None


for k, f in {'nrobe': m_nrobe, 'nrobe_d': m_nrobe_d, 'leather': m_leather, 'hair': m_hair, 'pale': m_pale, 'goldn': m_goldn,
             'staffw': m_wood, 'vflame': m_emit('#8f35ff', 2.5), 'vgem': m_emit('#b56bff', 3.0)}.items():
    MATS[k] = f
materials.EMISSIVE.update({'vflame', 'vgem'})


def L(a, b, d0, d1, mat): bones.limb(Model_ref[0], tuple(a), tuple(b), d0, d1, mat)


Model_ref = [None]


def build(stage, ph, act=0):
    m = Model('necro%d' % stage); Model_ref[0] = m
    bob = .5 * math.cos(ph * 2 * TAU) if not act else .2
    sw = math.sin(ph * TAU)
    hooded = stage < 2
    cz = 0.0
    # ---------------------------------------------------------------- lower body
    if stage <= 1:
        for s in (1, -1):
            f, l = walk(ph, s) if not act else ((.5 if s > 0 else -.5), 0)
            H = V(0, s * 2.4, 13 + bob); F = V(f * 3.4, s * 2.7, l * 1.8 + 1.4)
            K = ik2(H, F, 7, 6.5, (1, 0, 0))
            seg(m, H, K, 3.0, 2.6, 'nrobe_d'); seg(m, K, F + V(0, 0, 1), 2.6, 2.2, 'leather')
            m.box(tuple(F + V(1.6, 0, 0)), (6.4, 3.2, 3.0), 'leather')
            m.box(tuple(F + V(4.4, 0, -.3)), (1.6, 2.6, 2.0), 'leather')
    # ---------------------------------------------------------------- robe / flames
    hem = 3.5 if stage < 3 else 0.6
    if stage in (0, 1):
        m.cone((0, 0, 15 + bob * .3), 17.5, 23, .5, 'nrobe')
        for i in range(10):
            a = i / 10 * TAU; sway = math.sin(ph * TAU + i * 1.3) * 1.1
            x, y = math.cos(a) * 8.4, math.sin(a) * 8.4
            m.box((x * 1.03, y * 1.03, hem + 0.6 + (i % 3) * .5), (2.8, 3.4, 3.6 + (i % 4)), 'nrobe_d', rot=(0, 8 + sway * 8, math.degrees(a)))
    elif stage == 2:
        m.cone((0, 0, 19 + bob * .3), 12, 14, .55, 'nrobe_d')
        # spirit flames in place of legs and hem
        for i in range(11):
            a = i / 11 * TAU + .2; r = 3.2 + (i % 3) * 1.8; fl = math.sin(ph * TAU * 2 + i * 1.7) * 1.2
            top = V(math.cos(a) * r, math.sin(a) * r, 13 + bob)
            tip = V(math.cos(a) * (r + 2.6) - 1.5, math.sin(a) * (r + 2.6) + fl, 0.5 + (i % 4) * 1.3)
            seg(m, top, tip, 5.2 - (i % 3) * .6, .5, 'vflame')
        m.cone((0, 0, 9), 10, 9, .35, 'nrobe_d')
    else:
        m.cone((0, 0, 14.5 + bob * .3), 21, 29, .46, 'nrobe')
        m.box((6.4, 0, 14), (1.2, 6.5, 26), 'nrobe_d')                      # tabard
        for s in (1, -1): m.box((6.7, s * 3.4, 14), (.9, 1.0, 26), 'goldn')  # gold trim
        m.box((6.9, 0, 3.2), (1.0, 8.4, 1.2), 'goldn')
        for i in range(12):
            a = i / 12 * TAU; sway = math.sin(ph * TAU + i * 1.1) * 1.0
            x, y = math.cos(a) * 10.4, math.sin(a) * 10.4
            m.box((x, y, 2.2 + (i % 3) * .6), (3.0, 3.6, 4.4 + (i % 4)), 'nrobe_d', rot=(0, 8 + sway * 8, math.degrees(a)))
        for i in range(9):   # violet flame hem
            a = (i / 9 - .5) * 3.6 + math.pi; fl = math.sin(ph * TAU * 2 + i * 1.9) * 1.4
            top = V(math.cos(a) * 9.6, math.sin(a) * 9.6, 5); tip = V(math.cos(a) * 11.6 - 1, math.sin(a) * 11.6 + fl, .4 + (i % 3))
            seg(m, top, tip, 3.4, .5, 'vflame')
    # ---------------------------------------------------------------- torso
    with m.group((0, 0, bob), ry=2 if not act else -3):
        m.cone((0, 0, 22.2), 11.2, 9.5, 1.12, 'nrobe_d' if stage != 2 else 'nrobe_d')
        if stage in (0, 1):
            m.cyl((0, 0, 15.3), 11.4, 2.0, 'leather')                       # belt
            m.box((5.7, 0, 15.3), (1.2, 2.6, 2.4), 'goldn')
            m.box((0.4, -5.3, 12.4), (3.6, 2.8, 4.2), 'leather')             # satchel (left hip)
            m.box((0.4, -5.3, 14.6), (3.8, 3.0, 1.2), 'leather')
            m.box((1.4, 0, 22.3), (1.0, 12.6, 1.3), 'leather', rot=(-34, 0, 0))   # strap
        if stage == 1:
            # gold ribcage chestplate, skull buckle, gold-trimmed tabard
            m.box((5.0, 0, 22.2), (1.4, 1.8, 9.0), 'goldn')
            for z, w in ((19.6, 6.2), (21.6, 7.4), (23.6, 7.8), (25.6, 6.6)):
                for s in (1, -1):
                    m.box((4.3, s * w * .34, z), (1.3, w * .66, 1.2), 'goldn', rot=(s * -12, 0, 0))
            m.box((5.2, 0, 27.2), (1.2, 8.8, 1.8), 'goldn')
            skull(m, (6.2, 0, 15.0), .46, 0, 'vgem')
            m.box((5.6, 0, 9.6), (1.0, 6.4, 10.5), 'nrobe_d'); m.box((5.9, 0, 9.6), (.8, 1.0, 10.5), 'goldn')
            m.box((6.0, 0, 4.4), (.9, 6.6, 1.1), 'goldn')
        if stage >= 2:
            # exposed glowing ribcage in gold armour
            m.sphere((2.2, 0, 23.5), (3.6, 4.2, 5.2), 'vflame')
            for z, w, ry_ in ((19.8, 4.2, 4.4), (22.0, 4.8, 4.8), (24.2, 4.8, 4.8), (26.0, 4.2, 4.2)):
                for s in (1, -1):
                    pts = [(1.2, s * 1.0, z), (3.8, s * w * .7, z + .5), (2.4, s * w * 1.12, z - .4), (-1.4, s * w * .9, z - .3)]
                    bones.chain(m, pts, 1.25, .9, 'bone', joints=False)
            bones.limb(m, (3.6, 0, 18.4), (3.6, 0, 27.4), 1.4, 1.1, 'bone')
            m.cyl((0, 0, 15.2), 10.4, 2.4, 'goldn'); skull(m, (5.5, 0, 15.2), .46, 0, 'vgem')
            for s in (1, -1):
                m.box((0, s * 5.4, 28.4), (9.5, 3.0, 1.6), 'goldn', rot=(s * 14, 0, 0))   # gorget wings
            m.box((-0.2, 0, 28.6), (8.6, 8.8, 1.5), 'goldn')
            m.box((5.2, 0, 17.2), (1.0, 5.0, 3.4), 'goldn', rot=(0, 0, 0))
        if stage == 3:
            m.box((5.6, 0, 13.0), (.9, 7.0, 3.0), 'goldn')
        # ---------------------------------------------------------------- pauldrons
        for s in (1, -1):
            if stage == 1:
                m.sphere((0, s * 6.4, 27.4), (6.6, 6.2, 4.6), 'goldn')
                skull(m, (0.4, s * 8.0, 28.7), .95, s * 90, 'void')
            elif stage == 2:
                m.sphere((0, s * 6.6, 27.6), (7.6, 6.6, 4.4), 'goldn')
                for k in range(3):
                    bones.limb(m, (-1.5 + k * 1.6, s * (7.2 + k), 28.2), (-3.2 + k * 1.2, s * (10.2 + k * 1.8), 33.6 + k * 1.6), 1.9, .3, 'bone')
            elif stage == 3:
                m.sphere((0, s * 6.8, 27.8), (8.4, 7.2, 5.0), 'goldn')
                skull(m, (0.6, s * 8.8, 30.0), 1.45, s * 90, 'void')
                for k in range(3):
                    bones.limb(m, (-1.5 + k * 2.2, s * (8.4 + k * .6), 31.0), (-3.2 + k * 2.0, s * (12.4 + k * 1.6), 37.0 + k * 1.2), 2.0, .3, 'bone')
    # ---------------------------------------------------------------- head
    hp = V(0.9, 0, 33.6 + bob)
    with m.group(tuple(hp), ry=1 if not act else -4):
        m.sphere((0, 0, 0), (7.4, 6.6, 8.2), 'pale')
        m.sphere((2.2, 0, -.4), (6.0, 5.4, 6.2), 'pale')
        for s in (1, -1): m.sphere((3.6, s * 1.8, .8), 1.5, 'vgem')                      # glowing violet eyes
        if hooded:
            m.cone((-.6, 0, 3.8), 11.4, 14.5, .12, 'nrobe')                              # pointed hood
            m.cone((-1.8, 0, -1.4), 13.2, 8.5, .8, 'nrobe')                              # hood back
            m.sphere((3.4, 0, 0), (4.6, 5.6, 6.4), 'void')                               # dark inside
            for s in (1, -1):
                m.sphere((3.9, s * 1.9, 1.0), 1.4, 'vgem')
                m.box((1.6, s * 3.6, -2.6), (2.0, 1.2, 4.6), 'hair', rot=(0, 0, s * 14)) # white hair at the cheeks
                m.box((.2, s * 3.3, -5.4), (1.4, 1.0, 3.2), 'hair')
            m.box((4.9, 0, 4.6), (.8, 5.4, 1.3), 'nrobe_d')
        else:
            for i, y in enumerate((-4.4, -2.6, -.8, 1.0, 2.8, 4.4)):                      # long white hair swept back and down
                sway = math.sin(ph * TAU + i) * 1.0
                bones.limb(m, (-1.4, y, 3.4), (-5.4, y * 1.35 + sway, -4.0 - (i % 3)), 2.4, 1.6, 'hair')
                bones.limb(m, (-5.4, y * 1.35 + sway, -4.0 - (i % 3)), (-7.0, y * 1.5 + sway * 1.5, -14.5 - (i % 2) * 2), 1.6, .5, 'hair')
            m.sphere((-.4, 0, 3.0), (7.4, 7.4, 3.6), 'hair')
            for s_ in (1, -1):
                bones.limb(m, (1.2, s_ * 3.8, 1.5), (.6, s_ * 5.2, -8.5), 2.2, 1.0, 'hair'); bones.limb(m, (.6, s_ * 5.2, -8.5), (.2, s_ * 5.6, -14.0), 1.0, .4, 'hair')
            for s in (1, -1): m.box((2.4, s * 3.6, 1.6), (2.6, 1.0, 5.2), 'hair', rot=(0, 0, s * 12))
        if stage == 2:
            zc = 11.4 + .6 * math.sin(ph * TAU * 2)
            m.cyl((0, 0, zc), 6.6, 1.5, 'goldn')
            for k in range(7):
                a = k / 7 * TAU; h = 5.2 if k == 0 else 3.4
                m.cone((math.cos(a) * 3.2, math.sin(a) * 3.2, zc + 1.0 + h / 2), 1.8, h, .15, 'goldn')
            m.sphere((4.2, 0, zc + 2.2), 2.0, 'vgem')
        if stage == 3:
            m.cyl((0, 0, 5.8), 7.2, 2.0, 'goldn')
            for k in range(5):
                a = (k / 4 - .5) * 2.6 - 0 ; 
                m.cone((math.cos(a) * 3.6, math.sin(a) * 3.6 * 1.1, 8.6 + (2 if k == 2 else 0)), 2.0, 5.0 + (2 if k == 2 else 0), .2, 'goldn')
            m.sphere((4.0, 0, 6.3), 2.2, 'vgem')
            for s in (1, -1):    # big bone horns
                pts = bones.bez((-.2, s * 3.6, 6.4), (-.8, s * 11.0, 9.0), (-2.0, s * 11.4, 20.0), 8)
                bones.chain(m, pts, 3.4, .5, 'bone', joints=False)
                bones.limb(m, (-.4, s * 4.0, 6.8), (-1.0, s * 8.6, 7.9), 4.0, 3.4, 'goldn')
    # ---------------------------------------------------------------- arms and staff
    S_r = V(0, 5.6, 26.6 + bob); S_l = V(0, -5.6, 26.6 + bob)
    sleeve = 'nrobe' if stage != 2 else 'nrobe_d'
    gx = 4.2
    staff_base = V(gx, 9.0, 0.0); staff_top = V(gx - (1.2 if act else 0), 9.0 + (0 if not act else 1.2), 42.5 + (2 if act else 0))
    if act: staff_top = V(gx + 5.5, 9.4, 41.5)
    hand_r = V(gx + (0 if not act else 1.0), 8.6, 22.0 if not act else 24.5)
    # pole (wood) with a golden ferrule, crescent bone head and violet orb
    if act: staff_base = V(gx - 3.5, 8.8, 0.0)
    seg(m, staff_base, staff_top, 1.5, 1.2, 'staffw')
    m.cone(tuple(staff_base + V(0, 0, 1.6)), 2.0, 3.2, .1, 'goldn', rot=(180, 0, 0))
    ax = np.array(staff_top - staff_base, float); ax /= np.linalg.norm(ax)
    c0 = staff_top + V(0, 0, 4.4)
    for i in range(9):   # crescent: arc of tapered bone in the plane facing the player's right (x-z)
        t0 = math.radians(-40 + i * 11); t1 = math.radians(-40 + (i + 1) * 11)
        r = 7.2; w0 = 1.5 + 2.8 * math.sin((i / 9) * math.pi); w1 = 1.5 + 2.8 * math.sin(((i + 1) / 9) * math.pi)
        a = c0 + V(-math.cos(t0) * r * .8 + 1.6, 0, math.sin(t0) * r + 1.2); b = c0 + V(-math.cos(t1) * r * .8 + 1.6, 0, math.sin(t1) * r + 1.2)
        # the arc opens toward +x (forward)
        a[0] = c0[0] - math.cos(t0) * r + 2.4; b[0] = c0[0] - math.cos(t1) * r + 2.4
        bones.limb(m, tuple(a), tuple(b), w0, w1, 'bone')
    m.sphere(tuple(c0 + V(1.2, 0, 1.0)), (3.4 if not act else 4.8,) * 3, 'vgem')
    m.cyl(tuple(staff_top + V(0, 0, 0.8)), 2.4, 1.0, 'goldn')
    # right arm (staff hand)
    E = ik2(S_r, hand_r, 8.2, 8.4, (-.6, 1.0, -.5))
    seg(m, S_r, E, 3.4, 2.8, 'nrobe_d'); seg(m, E, hand_r, 3.6, 2.2, sleeve); ball(m, E, 3.2, 'nrobe_d')
    ball(m, hand_r, 2.6, 'pale'); m.box(tuple(hand_r + V(1.0, 0, .4)), (2.2, 2.8, 2.6), 'leather')
    if stage >= 1: m.cyl(tuple(hand_r + V(-.4, 0, -1.8) + (E - hand_r) * .1), 3.4, 1.5, 'goldn')
    # left arm (open hand)
    if act: hand_l = V(10.0, -6.0, 29.5)
    else: hand_l = V(5.8 + sw * 2.8, -9.2, 20.4 + sw * .6)
    E2 = ik2(S_l, hand_l, 8.2, 8.4, (-.8, -.6, -.5))
    seg(m, S_l, E2, 3.4, 2.8, 'nrobe_d'); seg(m, E2, hand_l, 3.8, 2.2, sleeve); ball(m, E2, 3.2, 'nrobe_d')
    ball(m, hand_l, 2.4, 'pale')
    fw = (hand_l - E2); fw /= np.linalg.norm(fw)
    for k, ang in enumerate((-35, -12, 12, 35)):   # open fingers, palm forward
        d = fw.copy(); d[2] += math.sin(math.radians(ang)) * .6; d[1] += math.cos(math.radians(ang)) * 0.0 + math.sin(math.radians(ang)) * .35; d /= np.linalg.norm(d)
        seg(m, hand_l, hand_l + d * 3.0, 1.1, .6, 'pale')
    if stage >= 1: m.cyl(tuple(hand_l - fw * 3.0), 3.4, 1.5, 'goldn', rot=(0, math.degrees(math.acos(fw[2])) , math.degrees(math.atan2(fw[1], fw[0]))))
    # ---------------------------------------------------------------- cloak (stage 3 forms)
    if stage >= 2:
        cw = 9.0 if stage == 2 else 13.0; ch = 18 if stage == 2 else 26
        cs = math.sin(ph * TAU) * 1.4
        m.box((-5.4, 0, 19 + (0 if stage == 2 else -2) + bob), (1.0, cw * 1.6, ch), 'nrobe', rot=(0, 7 + cs, 0))
        zc = 19 + (0 if stage == 2 else -2) + bob; zb = zc - ch / 2 + 1.0
        for i in range(8):
            y = (i / 7 - .5) * cw * 1.5; fl = math.sin(ph * TAU * 2 + i * 1.6) * 1.4
            top = V(-6.0, y, zb + 1.2); tip = V(-7.2 + fl, y * 1.12, max(.2, zb - 3.6 - (i % 3) * 1.8))
            seg(m, top, tip, 3.6, .4, 'vflame')
    else:
        m.box((-5.2, 0, 21 + bob), (1.0, 11.5, 11), 'nrobe_d', rot=(0, 10 + sw, 0))
    return m


NAMES = ['necro_0', 'necro_1', 'necro_2', 'necro_3']


def _job(a):
    stage, d, c, box = a
    ph, act = (c / WALK, 0) if c < WALK else (0, 1)
    prims = build(stage, ph, act).prims
    return rig.render_unit(prims, d / NDIR * TAU, box, P, 3, ao=(6, 12.0), damage=0, seed=stage, tint=BRIGHT)


def hero_box():
    samp = []
    for st in range(4):
        for c in range(0, WALK + 1, 2):
            ph, act = (c / WALK, 0) if c < WALK else (0, 1)
            pr = build(st, ph, act).prims
            for h in range(0, 360, 45): samp.append((pr, math.radians(h)))
    bb = rig.bounds_for(samp)
    return bb, rig.box_for(bb, P)


def save(arr, path, q=88):
    Image.fromarray(arr).save(path, 'WEBP', quality=q, method=5, alpha_quality=92)


def bake():
    from bake2 import grid, crop_box, write_manifest
    baker.ensure_tracer(); os.makedirs(OUT, exist_ok=True)
    bb, box = hero_box(); x0, y0, W, H = box; nc = WALK + 1
    meta = dict(P=P, w=W, h=H, ax=round(-x0 * P, 2), ay=round(-y0 * P, 2), nc=nc, walk=WALK, dirs=NDIR, stages=4, r0=R0, files=[], top=round(-bb[2], 1))
    allf = []
    with Pool(int(os.environ.get('BAKE_JOBS', '8'))) as pool:
        for st in range(4):
            t0 = time.time()
            allf.append(pool.map(_job, [(st, d, c, box) for d in range(NDIR) for c in range(nc)], chunksize=4))
            print('stage', st, '%.0fs' % (time.time() - t0), flush=True)
    cx0, cy0, cx1, cy1 = crop_box(allf); Wc, Hc = cx1 - cx0, cy1 - cy0
    meta.update(w=Wc, h=Hc, ax=round(meta['ax'] - cx0, 2), ay=round(meta['ay'] - cy0, 2))
    tot = 0
    for st in range(4):
        S, cols, rows = grid([f[cy0:cy1, cx0:cx1] for f in allf[st]], nc, Wc, Hc)
        fn = NAMES[st] + '.webp'; save(S, os.path.join(OUT, fn)); meta['files'].append(fn); meta['cols'] = cols; meta['rows'] = rows
        tot += os.path.getsize(os.path.join(OUT, fn))
    meta['decodedMB'] = round(Wc * Hc * 4 * NDIR * nc / 1e6, 1)
    write_manifest('hero', None, meta)
    print('baked hero: cell %dx%d, %.1f MB decoded per form (only the active form is resident), %.2f MB on disk for all four' % (Wc, Hc, meta['decodedMB'], tot / 1e6))


def preview(path, stages, heads=tuple(int(x) for x in os.environ.get('HEADS', '0,4,8,12,16,20,24,28').split(','))):
    baker.ensure_tracer(); bb, box = hero_box(); x0, y0, W, H = box
    rows = []
    for st in stages:
        row = []
        for h in heads:
            row.append(rig.render_unit(build(st, .0, 0).prims, h / NDIR * TAU, box, P, 3, ao=(5, 12.0), damage=0, seed=st, tint=BRIGHT))
        row.append(rig.render_unit(build(st, 0, 1).prims, 0, box, P, 3, ao=(5, 12.0), damage=0, seed=st, tint=BRIGHT))
        rows.append(np.concatenate(row, axis=1))
    S = np.concatenate(rows, axis=0)
    bg = np.zeros(S.shape[:2] + (3,), np.uint8); bg[:] = (30, 26, 24)
    a = S[..., 3:4] / 255.0
    out = (S[..., :3] * a + bg * (1 - a)).astype(np.uint8)
    Image.fromarray(out).save(path); print('preview', path, out.shape)


if __name__ == '__main__':
    if '--preview' in sys.argv:
        i = sys.argv.index('--preview'); st = [int(x) for x in sys.argv[i + 2:]] or [0, 1, 2, 3]
        preview(sys.argv[i + 1], st)
    else:
        bake()
