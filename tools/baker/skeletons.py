"""v5.9 grim pass: ray-traced skeleton bodies for the player's undead (warrior, mage, archer, runner, golem, colossus).

    python3 tools/baker/skeletons.py [unit ...] [--quick]        # bake assets/skeletons/<m_unit>.webp + manifest.json/js
    python3 tools/baker/skeletons.py --preview out.png [unit ...] # contact sheet (no files written)

Each sheet keeps the exact layout of the old sprites56 body atlas it replaces (8 headings x 17 cells: walk 0-5, idle 6-9,
attack 10-12 = wind-up / strike / follow-through, death 13-16), the same cell size, anchor and P, so frame selection,
tints, corpses and the officer armour layers (calibrated on the same proportions, officers.py UNITS) keep working.
Models face +x, feet on z=0, right hand = +y, units = game px at the sheet's reference radius r.
Grim look: dark aged bone with grime and a faint green cast in the hollows, hollow ribcages with a dim soul ember inside
(real emission, no overlay shapes), glowing eye sockets, rusted iron, rotten rags.
"""
import os, sys, json, math, random, time
from multiprocessing import Pool
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import baker, rig, bones
from baker import Model, C
from rig import V, ik2, seg, ball
import materials
from materials import MATS, fbm, mix, col, sstep, m_emit

TAU = math.tau
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'assets', 'skeletons')
QUICK = '--quick' in sys.argv
NDIR, NCOL = 8, 17


# ------------------------------------------------------------------ materials
def m_dbone(ctx):
    """dark aged bone: grey-ivory to tobacco, heavy grime in the hollows, a faint grave-green cast in the dirt."""
    n = len(ctx['P']); P = ctx['P']
    g = fbm(P * .9, 4, 511); s = fbm(P * np.array([.3, .3, 2.4]), 3, 512)
    a = mix(col('#29221a', n), col('#b09a68', n), np.clip(.15 + .85 * g, 0, 1))
    a = a * (.86 + .14 * s)[:, None]
    stain = sstep(.5, .8, fbm(P * .45 + 4, 3, 513))
    a = mix(a, col('#3b3226', n), stain * .5)
    green = sstep(.55, .85, fbm(P * .6 + 9, 3, 514))
    a = mix(a, col('#3e4a30', n), green * .35)
    a = mix(a, col('#c9ad78', n), sstep(.55, .9, g) * .35)                                   # round 4: warm ivory on the ridges
    pits = sstep(.66, .8, fbm(P * 1.0 + 30, 3, 516)); a = mix(a, col('#20180f', n), pits * .7)
    under = sstep(.1, -.55, ctx['N'][:, 2]); a = mix(a, col('#2a2016', n), under * .45)
    rid = np.abs(fbm(P * .9 + 20, 3, 515) - .5) * 2; crk = sstep(.08, .0, rid)
    a = a * (1 - crk * .65)[:, None]
    return a, spill(P, n), np.clip(pits * .8 + crk * .7 + under * .5, 0, 1)


SPILL = []          # (centre, radius, strength): soul-ember light painted onto nearby bone (set per model)


def spill(P, n):
    if not SPILL: return None
    e = np.zeros((n, 3))
    for c, r, k in SPILL:
        d = np.linalg.norm(P - np.asarray(c, float), axis=1)
        f = np.clip(1 - d / r, 0, 1) ** 2 * k
        e += f[:, None] * np.array([.18, .62, .40])
    return e


def m_rust(ctx):
    n = len(ctx['P']); P = ctx['P']
    g = fbm(P * 1.1, 4, 521); r = sstep(.45, .75, fbm(P * .7 + 3, 3, 522))
    a = mix(col('#121214', n), col('#3e3f45', n), np.clip(.15 + .8 * g, 0, 1))
    a = mix(a, col('#3f2213', n), r * .7)
    edge = sstep(.7, .85, fbm(P * 2.2, 2, 523))
    return mix(a, col('#6c6e76', n), edge * .2), None, None


def m_blade(ctx):
    n = len(ctx['P']); P = ctx['P']
    g = fbm(P * np.array([2.5, 2.5, .4]), 3, 531); r = sstep(.55, .8, fbm(P * .9, 3, 532))
    a = mix(col('#2c2e35', n), col('#7f838d', n), np.clip(.2 + .8 * g, 0, 1))
    return mix(a, col('#4e2a18', n), r * .6), None, None


def m_rag(ctx):
    n = len(ctx['P']); P = ctx['P']
    g = fbm(P * np.array([.9, .9, 1.6]), 3, 541); f = .8 + .2 * np.sin(P[:, 2] * 2.2 + 3 * g)
    a = mix(col('#15120f', n), col('#4a3f33', n), np.clip(g * f, 0, 1))
    return a, None, None


def m_robe(ctx):
    n = len(ctx['P']); P = ctx['P']
    g = fbm(P * np.array([.6, .6, 1.2]), 3, 551); f = .78 + .22 * np.sin(P[:, 1] * 1.8 + 2.4 * g)
    return mix(col('#0e0b12', n), col('#3a2c40', n), np.clip(g * f, 0, 1)), None, None


def m_wood(ctx):
    n = len(ctx['P']); P = ctx['P']
    g = fbm(P * np.array([.6, .6, 2.6]), 3, 561)
    return mix(col('#1a120c', n), col('#55402c', n), g), None, None


def m_leath(ctx):
    n = len(ctx['P']); g = fbm(ctx['P'] * 1.2, 3, 571)
    return mix(col('#140e0b', n), col('#3e2c20', n), g), None, None


for k, f in {'dbone': m_dbone, 'rust': m_rust, 'blade': m_blade, 'rag': m_rag, 'skrobe': m_robe, 'skwood': m_wood, 'leath': m_leath,
             'skeye': m_emit('#86ffb4', 1.9, '#101010'), 'skglow': m_emit('#53e8a0', 1.05, '#0a0a0a'),
             'skorb': m_emit('#6bffb8', 2.4, '#101010'), 'skhot': m_emit('#9affd0', 1.6, '#101010')}.items():
    MATS[k] = f
materials.EMISSIVE.update({'skeye', 'skglow', 'skorb', 'skhot'})
GLOWS = ('skeye', 'skglow', 'skorb', 'skhot')

# ------------------------------------------------------------------ units (cell layout copied from the old body atlas)
UNITS = {
    'm_warrior': dict(up=1.32, w=107, h=107, ax=53.0, ay=64.92, P=2.2, r=9, sz=17.8, sw=4.6, hz=23.2, hr=3.1, lean=0.0, hip=9.5, td=3.0, kind='warrior', hunch=.8),
    'm_mage':    dict(up=1.32, w=106, h=106, ax=52.5, ay=63.1, P=2.2, r=8, sz=17.2, sw=5.0, hz=21.4, hr=3.5, lean=0.0, hip=8.0, td=3.4, kind='mage', staff=(7.0, 4.6), hunch=.5),
    'm_archer':  dict(up=1.32, w=96, h=96, ax=47.5, ay=58.1, P=2.2, r=8, sz=15.2, sw=4.4, hz=20.6, hr=3.2, lean=0.5, hip=8.0, td=2.8, kind='archer', hunch=.6),
    'm_runner':  dict(up=1.32, w=96, h=96, ax=47.5, ay=58.1, P=2.2, r=8, sz=12.4, sw=4.2, hz=16.4, hr=2.9, lean=2.2, hip=6.5, td=2.6, kind='runner', hunch=1.7),
    'm_golem':   dict(w=150, h=150, ax=74.0, ay=92.0, P=2.2, r=14, kind='golem', S=1.0),
    'm_colossus': dict(w=221, h=221, ax=110.0, ay=136.5, P=2.2, r=20, kind='golem', S=1.45, spikes=1),
}

M = [None]


def L(a, b, d0, d1=None, mat='dbone'): seg(M[0], a, b, d0, d1, mat)


def B(p, d, mat='dbone'): ball(M[0], p, d, mat)


def unit_vec(v):
    v = np.asarray(v, float); n = np.linalg.norm(v); return v / n if n > 1e-9 else v


# ------------------------------------------------------------------ poses
def pose(mode, i):
    """-> dict(ph, bob, swing, atk (None|0|1|2), stance)"""
    if mode == 'walk':
        ph = i / 6.0
        return dict(ph=ph, walking=True, bob=.45 * math.cos(ph * 2 * TAU), swing=math.sin(ph * TAU), atk=None, idle=0)
    if mode == 'idle':
        return dict(ph=0, walking=False, bob=.18 * math.sin(i / 4 * TAU), swing=.12 * math.sin(i / 4 * TAU), atk=None, idle=i)
    return dict(ph=0, walking=False, bob=0, swing=0, atk=i, idle=0)


def legs(U, p, hipw=1.6, footw=1.9, stride=3.0, dleg=1.0):
    hip = U['hip']; bob = p['bob']
    for s in (1, -1):
        if p['walking']:
            f, l = rig.walk(p['ph'], s)
        elif p['atk'] is not None:
            f, l = ((.55 if s > 0 else -.6), 0) if p['atk'] >= 1 else ((-.2 if s > 0 else .3), 0)
        else:
            f, l = (.12 * s, 0)
        H = V(0, s * hipw, hip + bob); F = V(f * stride, s * footw, l * 1.5 + .7)
        Lk = hip * .54
        K = ik2(H, F, Lk, Lk, (1, 0, 0))
        L(H, K, dleg * 1.05, dleg * .85); B(K + V(.25, 0, 0), dleg * 1.3)
        sd = V(0, s * .32, 0)
        L(K + sd, F + sd, dleg * .7, dleg * .55); L(K - sd * .6, F - sd * .6, dleg * .42, dleg * .36)
        B(F, dleg * 1.0)
        L(F + V(-.4, 0, -.25), F + V(2.3, 0, -.45), dleg * .95, dleg * .55)              # foot / toes
        for t in (-1, 0, 1): L(F + V(1.9, t * .35, -.45), F + V(2.9, t * .45, -.55), .32, .22)


def torso(U, p, glow=True):
    """pelvis, spine, hollow ribcage with a soul ember, clavicles. returns (shoulder_l, shoulder_r, chest_x)."""
    hip, sz, sw, lean, td = U['hip'], U['sz'], U['sw'], U['lean'], U['td']; bob = p['bob']
    cx = lean
    m = M[0]
    m.sphere((cx * .2, 0, hip + bob + .2), (2.8, 4.4, 2.0), 'dbone')                    # pelvis
    m.sphere((cx * .2 - .9, 0, hip + bob + .9), (1.6, 2.2, 1.8), 'dbone')
    bones.spine(m, (cx * .2 - .4, 0, hip + bob + 1.2), (cx - .9, 0, sz + bob - .4), n=7, d=1.15, taper=.8, side=.6, mat='dbone')
    zt = sz + bob - 1.3
    for k in range(5):
        z = zt - k * 1.1; w = sw * (1.0 - .07 * k) * .95
        for s in (1, -1):
            bones.rib(m, (cx - 1.0, 0, z + .3), (cx + .1, s * w * 1.12, z), (cx + td * .85, s * .55, z - 1.0), d0=.78, d1=.6, n=5)
    L(V(cx + td * .9, 0, zt + .5), V(cx + td * .82, 0, zt - 4.8), .85, .6)            # sternum
    if not glow:
        m.sphere((cx - .2, 0, zt - 2.4), (2.6, sw * 1.15, 3.6), 'rag')                 # dark hollow behind the ribs so each rib reads
    if glow:
        m.sphere((cx + .2, 0, zt - 2.4), (2.0, 2.0, 2.6), 'skglow')                      # soul ember inside the ribs
        m.sphere((cx + .3, 0, zt - 2.2), (1.0, 1.0, 1.2), 'skhot')
        SPILL.append(((cx + .3, 0, zt - 2.3), 4.6, .55))
    shl = V(cx - .2, -sw, sz + bob); shr = V(cx - .2, sw, sz + bob)
    for sh in (shl, shr):
        L(V(cx + td * .85, 0, zt + .6), sh, .6, .55); B(sh, 1.45)
        L(sh + V(-1.4, 0, -.6), sh + V(-.6, 0, -3.2), 1.3, .4)                         # scapula
    return shl, shr, cx


def head(U, p, helm=False, hood=False, tilt=0.0, hmat='skrobe', hs=1.0):
    hz, hr, lean = U['hz'], U['hr'], U['lean']; bob = p['bob']
    Hc = V(lean + .35, 0, hz + bob - hr * .35)
    m = M[0]
    L(V(lean - .7, 0, U['sz'] + p['bob'] - .2), Hc + V(-.5, 0, -hr * .8), .75, .65)      # neck vertebrae
    s = hr * 2 / 6.6 * .74
    with m.group(tuple(Hc), rz=tilt, ry=-14):
        m.sphere((-.3 * s, 0, .4 * s), (6.2 * s, 5.6 * s, 5.7 * s), 'dbone')                # cranium
        m.sphere((1.9 * s, 0, -1.6 * s), (3.6 * s, 5.0 * s, 3.4 * s), 'dbone')           # face / cheekbones
        m.box((2.3 * s, 0, -3.3 * s), (2.6 * s, 3.8 * s, 1.5 * s), 'dbone')              # jaw
        for t in (-1, 0, 1): m.box((3.5 * s, t * .9 * s, -2.75 * s), (.5 * s, .6 * s, .9 * s), 'dbone')   # teeth
        for sgn in (-1, 1):
            m.sphere((2.75 * s, sgn * 1.35 * s, -.2 * s), (2.0 * s, 1.9 * s, 1.9 * s), 'void')
            m.sphere((3.2 * s, sgn * 1.3 * s, -.25 * s), (.95 * s, .9 * s, .9 * s), 'skeye')
        m.box((3.55 * s, 0, -1.25 * s), (.7 * s, .7 * s, 1.1 * s), 'void')            # nose hole
        if helm:
            m.sphere((-.7 * s, 0, 1.5 * s), (6.5 * s, 6.1 * s, 3.6 * s), 'rust')        # dented skullcap helm, face left bare
            m.cyl((-.5 * s, 0, .5 * s), 3.7 * s, .35 * s, 'rust')                       # narrow brim
            m.box((1.9 * s, 0, -.6 * s), (1.0 * s, .6 * s, 2.6 * s), 'rust')            # nasal bar
        if hood:
            m.sphere((-2.0 * s * hs, 0, 1.0 * s), (7.6 * s * hs, 8.0 * s * hs, 7.8 * s * hs), hmat)     # hood pulled back: the skull face shows
            m.box((-.3 * s, 0, 3.6 * s * hs), (5.0 * s * hs, 7.6 * s * hs, 1.2 * s), hmat)
            m.cone((-4.6 * s * hs, 0, 3.0 * s), 3.2 * s * hs, 5.0 * s * hs, .1, hmat, rot=(0, -60, 0))
    return Hc


def arm(sh, hand, s, d=.82, elbow=(-.7, .4, -.2)):
    El = ik2(sh, hand, np.linalg.norm(np.asarray(hand) - sh) * .5 + 2.2, np.linalg.norm(np.asarray(hand) - sh) * .5 + 2.2, V(elbow[0], s * elbow[1], elbow[2]))
    L(sh, El, d, d * .75); B(El, d * 1.15)
    L(El, hand, d * .6, d * .5); L(El + V(0, s * .3, -.2), hand + V(0, s * .3, 0), d * .38, d * .32)
    B(hand, d * 1.05)
    return El


def fingers(hand, fwd, s, curl=1.0):
    f = unit_vec(fwd)
    for t in (-1, 0, 1):
        q = hand + V(0, t * .35, 0); L(q, q + f * 1.2 + V(0, 0, -.6 * curl), .32, .24)


def rags(U, p, n=6, z0=None, z1=None, r0=2.6, mat='rag', seed=0, front=True):
    R = random.Random(seed)
    z0 = U['hip'] + p['bob'] + .6 if z0 is None else z0; z1 = 2.4 if z1 is None else z1
    for i in range(n):
        a = i / n * TAU + .3
        if not front and abs(((a + math.pi) % TAU) - math.pi) < .7: continue
        ca, sa = math.cos(a), math.sin(a); sway = math.sin(p['ph'] * TAU + i) * .6 + (p['swing'] * .4)
        top = V(ca * r0 + U['lean'] * .2, sa * r0 * 1.15, z0); bot = V(ca * (r0 + .8) - sway, sa * (r0 + .9) * 1.15, z1 + R.uniform(-.8, 1.2))
        seg(M[0], top, bot, 1.9, .5, mat)


# ------------------------------------------------------------------ unit builders
def cloak(U, p, shl, shr, z1=3.0, mat='rag', n=7, seed=5):
    """tattered cloak hanging from the shoulders down the back, torn into strips at the hem."""
    m = M[0]; R = random.Random(seed); sway = p['swing'] * .5
    for i in range(n):
        t = i / (n - 1); top = shl * (1 - t) + shr * t + V(-1.2, 0, .2)
        y = top[1] * 1.25; ph = math.sin(p['ph'] * TAU + i * .9) * .5
        bot = V(top[0] - 3.2 - sway - ph, y, z1 + R.uniform(-.6, 1.6))
        seg(m, top, bot, 1.9, 1.3, mat)
        seg(m, bot, bot + V(-.4, 0, -R.uniform(.6, 1.6)), 1.1, .25, mat)


def warrior(U, p):
    shl, shr, cx = torso(U, p, glow=False); legs(U, p); head(U, p, helm=True)
    rags(U, p, n=7, seed=3); cloak(U, p, shl, shr, z1=4.0)
    m = M[0]; sz = U['sz'] + p['bob']
    m.sphere(tuple(shl + V(-.4, -.6, -.4)), (3.8, 2.4, 1.05), 'rust')                      # left pauldron: flat dented plate
    m.box(tuple(V(cx + .2, 0, U['hip'] + p['bob'] + 1.0)), (4.4, 5.6, 1.1), 'leath')         # belt
    # shield arm (left)
    sw = p['swing']
    hl = V(cx + 3.2 - sw * 1.0, -U['sw'] - 1.2, sz - 6.0) if p['atk'] is None else V(cx + 4.0, -U['sw'] + .2, sz - 5.0)
    arm(shl, hl, -1)
    sc = hl + V(1.0, -1.0, .2)
    m.cyl(tuple(sc), 7.4, .9, 'skwood', rot=(0, 90, -12))
    m.cyl(tuple(sc + V(-.15, 0, 0)), 8.0, .5, 'rust', rot=(0, 90, -12))
    m.sphere(tuple(sc + V(.6, -.1, 0)), 1.7, 'rust')
    for t in (-1, 1): m.box(tuple(sc + V(.45, 0, t * 1.8)), (.3, 7.0, .45), 'rust', rot=(0, 0, -12))
    # sword arm (right)
    a = p['atk']
    if a is None:
        hr_ = V(cx + 2.0 + sw * 1.4, U['sw'] + 1.0, sz - 7.5); bd = unit_vec(V(1.0, .25, -.15))
    elif a == 0:
        hr_ = V(cx - 1.5, U['sw'] + 1.6, sz + 2.5); bd = unit_vec(V(-.4, .2, 1.0))
    elif a == 1:
        hr_ = V(cx + 4.8, U['sw'] - .2, sz - 3.0); bd = unit_vec(V(1.0, -.3, .1))
    else:
        hr_ = V(cx + 3.6, U['sw'] - 1.4, sz - 8.5); bd = unit_vec(V(.7, -.6, -.6))
    arm(shr, hr_, 1)
    tip = hr_ + bd * 10.5
    L(hr_ - bd * 1.6, hr_ + bd * .4, .7, .7, 'leath')                                      # grip
    m.sphere(tuple(hr_ - bd * 1.9), .9, 'rust')
    side = unit_vec(np.cross(bd, (0, 0, 1)) + 1e-6)
    L(hr_ + bd * .5 - side * 1.6, hr_ + bd * .5 + side * 1.6, .55, .55, 'rust')          # crossguard
    rig.oriented_box(m, hr_ + bd * 5.8, (9.6, 1.25, .35), bd, 'blade')
    rig.oriented_box(m, tip - bd * .3, (1.4, .7, .3), bd, 'blade')


def mage(U, p):
    m = M[0]; bob = p['bob']; sz = U['sz'] + bob; cx = U['lean']
    # robe: tattered strips from the waist + shoulders to a jagged hem, legs hidden
    R = random.Random(11)
    for i in range(16):
        a = i / 16 * TAU; ca, sa = math.cos(a), math.sin(a); sway = math.sin(p['ph'] * TAU + i * 1.3) * .5 + p['swing'] * .3
        top = V(ca * 2.6, sa * 3.0, sz - 3.5); bot = V(ca * U['staff'][1] * 1.2 - sway, sa * 5.6, R.uniform(.3, 2.4))
        seg(m, top, bot, 2.4, 2.6, 'skrobe')
        seg(m, bot, bot + V(.3 * ca, .3 * sa, -R.uniform(.4, 1.6) + 1.0), 1.4, .3, 'skrobe')
    m.sphere((cx, 0, sz - 2.6), (5.6, 8.0, 5.4), 'skrobe')                                # shoulders mantle
    # exposed ribs at the open chest
    zt = sz - 2.0
    for k in range(3):
        for s in (1, -1):
            bones.rib(m, (cx + .4, 0, zt - k * 1.2), (cx + 1.6, s * 2.6, zt - k * 1.2 - .2), (cx + 2.6, s * .5, zt - k * 1.2 - .9), d0=.6, d1=.5, n=4)
    m.sphere((cx + .6, 0, zt - 1.6), (1.8, 2.6, 2.4), 'rag')                                 # dark hollow behind the ribs
    m.box((cx + 1.0, 0, sz - 8.0), (3.0, 5.4, .9), 'leath')
    shl = V(cx, -U['sw'] + .6, sz); shr = V(cx, U['sw'] - .6, sz)
    head(U, p, hood=True)
    # staff (right hand), tall and pronounced
    a = p['atk']; sx, sy = U['staff']
    if a is None:
        hand = V(sx - 1.4 + p['swing'] * .4, sy, sz - 4.5); lean_ = V(.08, 0, 1)
    elif a == 0:
        hand = V(sx - 3.0, sy, sz - 2.5); lean_ = V(-.25, 0, 1)
    elif a == 1:
        hand = V(sx + .8, sy - .4, sz - 3.5); lean_ = V(.55, -.1, 1)
    else:
        hand = V(sx, sy - .2, sz - 4.5); lean_ = V(.3, 0, 1)
    lean_ = unit_vec(lean_)
    foot = hand - lean_ * (hand[2] - .4) / lean_[2]
    top = hand + lean_ * 16.5
    sl = V(-.4, 0, 0)
    arm(shr, hand, 1, d=.75, elbow=(-.6, .5, -.4)); m.cyl(tuple(shr + V(.6, .6, -1.6)), 2.8, 3.4, 'skrobe', rot=(0, 20, 0))  # sleeve
    L(foot, top, 1.15, 1.3, 'skwood')
    for t in range(3):
        ang = t / 3 * TAU
        L(top, top + V(math.cos(ang) * 1.5, math.sin(ang) * 1.5, 2.6), .6, .3, 'skwood')   # gnarled prongs
    m.sphere(tuple(top + V(0, 0, 1.8)), 2.6, 'skorb')                                         # soul orb held in the prongs
    hs = .5
    with m.group(tuple(top + V(.2, 0, -1.0)), rz=0):
        m.sphere((0, 0, 0), (3.2 * hs * 2, 2.9 * hs * 2, 2.9 * hs * 2), 'dbone')           # small skull fetish under the orb
        for sgn in (-1, 1): m.sphere((1.3, sgn * .6, 0), .7, 'skeye')
    # left hand casting / open
    hl = V(cx + 3.0 + (2.0 if a == 1 else 0), -U['sw'] - .6, sz - (3.5 if a is not None else 6.0))
    arm(shl, hl, -1, d=.7, elbow=(-.6, .5, -.4)); m.cyl(tuple(shl + V(.6, -.6, -1.6)), 2.8, 3.4, 'skrobe', rot=(0, 20, 0))
    fingers(hl, V(1, -.2, 0), -1, .4)


def archer(U, p):
    shl, shr, cx = torso(U, p, glow=False); legs(U, p, stride=2.8); head(U, p, hood=True, hmat='rag', hs=.85)
    rags(U, p, n=6, seed=7); cloak(U, p, shl, shr, z1=3.0, seed=9)
    m = M[0]; sz = U['sz'] + p['bob']
    m.cyl(tuple(V(cx - 2.6, 1.4, sz - 4.0)), 2.2, 7.5, 'leath', rot=(0, -20, 10))           # quiver
    for t in range(4): L(V(cx - 3.6 + t * .3, 1.0 + t * .3, sz - .5), V(cx - 4.2 + t * .3, 1.2 + t * .3, sz + 2.2), .3, .3, 'skwood')
    a = p['atk']; draw = 0 if a is None else (1.0 if a == 0 else (.2 if a == 1 else .0))
    aim = V(1, 0, .05) if a is not None else unit_vec(V(.6, -.25, -.6))
    hl = V(cx + 5.0, -1.0, sz - 1.0) if a is not None else V(cx + 2.6 + p['swing'], -U['sw'] - .6, sz - 6.5)
    arm(shl, hl, -1)
    # bow: curved limbs through the left hand
    up = V(0, 0, 1) if a is not None else unit_vec(V(.4, 0, 1))
    pts = [hl + up * (t * 6.2) + aim * (2.2 * (1 - t * t)) * (1 + .5 * draw) for t in np.linspace(-1, 1, 9)]
    bones.chain(m, pts, .7, .45, mat='skwood', joints=False)
    hrp = hl - aim * (2.5 + 4.5 * draw) if a is not None else V(cx + 2.0 - p['swing'], U['sw'] + 1.0, sz - 6.8)
    for e in (pts[0], pts[-1]): L(e, hrp if a is not None and draw > .1 else (pts[0] + pts[-1]) / 2 - aim * .4, .18, .18, 'rag')
    if a is not None and draw > .1:
        L(hrp, hrp + aim * 8.5, .3, .3, 'skwood'); m.sphere(tuple(hrp + aim * 8.6), .6, 'rust')
    arm(shr, hrp, 1)


def runner(U, p):
    shl, shr, cx = torso(U, p, glow=False); legs(U, p, stride=3.6, dleg=.9); head(U, p, tilt=0)
    m = M[0]; sz = U['sz'] + p['bob']
    seg(m, shl + V(-.4, 0, .3), shr + V(-.4, 0, .3), 1.6, 1.6, 'rag')                      # ragged scarf
    for t in range(3): seg(m, V(cx - 1.6, -1 + t, sz), V(cx - 5.0 - t, -1.6 + t * 1.4, sz - 3.0 - t * .6), 1.4, .3, 'rag')
    a = p['atk']; sw = p['swing']
    for s, sh in ((-1, shl), (1, shr)):
        if a is None: hd = V(cx + 1.0 + s * sw * 2.2, s * (U['sw'] + .8), sz - 5.2)
        elif a == 0: hd = V(cx - 1.0, s * (U['sw'] + 1.6), sz + .5)
        elif a == 1: hd = V(cx + 5.0, s * 1.6, sz - 2.5)
        else: hd = V(cx + 3.4, s * 2.8, sz - 6.0)
        arm(sh, hd, s, d=.75)
        bd = unit_vec(V(1, s * .3, -.4 if a is None else .1))
        L(hd - bd * .6, hd + bd * .6, .55, .55, 'leath')
        rig.oriented_box(m, hd + bd * 3.0, (4.8, .9, .3), bd, 'blade')                   # short hooked blades
        rig.oriented_box(m, hd + bd * 5.5 + V(0, 0, -.5), (1.4, .6, .3), unit_vec(bd + V(0, 0, -1)), 'blade')


def golem(U, p):
    """hulking bone golem: barrel ribcage of thick ribs, femur-bundle limbs, skull cluster head, ember heart."""
    m = M[0]; S = U['S']; bob = p['bob'] * 1.5; R = random.Random(int(S * 100))
    hip = 9.0 * S; sz = 20.0 * S + bob; cx = 1.2 * S
    U2 = dict(hip=hip, lean=cx, sz=sz, sw=8 * S, hz=sz + 2.4 * S, hr=3.0 * S, td=4.0 * S)
    p2 = dict(p); p2['bob'] = bob
    legs(dict(U2, hip=hip), p2, hipw=3.2 * S, footw=3.8 * S, stride=3.6 * S, dleg=2.4 * S)
    m.sphere((0, 0, hip + bob + .6 * S), (6.0 * S, 8.4 * S, 4.0 * S), 'dbone')               # pelvis block
    bones.spine(m, (-.8 * S, 0, hip + bob + 1.5 * S), (cx - 1.5 * S, 0, sz - .5 * S), n=7, d=2.6 * S, taper=.85, side=1.0, mat='dbone')
    zt = sz - 1.8 * S
    for k in range(8):
        z = zt - k * 1.2 * S; w = 8.4 * S * (1.0 - .05 * k)
        for s in (1, -1):
            bones.rib(m, (cx - 2.2 * S, 0, z + .5 * S), (cx + .6 * S, s * w * 1.1, z), (cx + 4.6 * S, s * 1.0 * S, z - 1.3 * S), d0=1.6 * S, d1=1.2 * S, n=5)
    m.sphere((cx - 1.6 * S, 0, zt - 4.0 * S), (5.2 * S, 6.6 * S, 5.6 * S), 'leath')           # packed grave-soil and sinew core: the cage reads solid
    m.sphere((cx - .6 * S, 0, zt - 3.4 * S), (3.6 * S, 3.6 * S, 4.4 * S), 'skglow')        # ember heart, deep inside the cage
    m.sphere((cx - .5 * S, 0, zt - 3.2 * S), (1.6 * S, 1.6 * S, 2.0 * S), 'skhot')
    SPILL.append(((cx - .5 * S, 0, zt - 3.3 * S), 7.5 * S, .6))
    L(V(cx + 4.9 * S, 0, zt + .8 * S), V(cx + 4.6 * S, 0, zt - 7.0 * S), 1.6 * S, 1.2 * S)
    shl = V(cx - .5 * S, -8.0 * S, sz); shr = V(cx - .5 * S, 8.0 * S, sz)
    L(shl, shr, 3.0 * S, 3.0 * S)                                                            # collar yoke
    L(V(cx + 1.0 * S, -6 * S, sz - 1.0 * S), V(cx + 4.0 * S, 0, sz - 4.0 * S), 1.6 * S); L(V(cx + 1.0 * S, 6 * S, sz - 1.0 * S), V(cx + 4.0 * S, 0, sz - 4.0 * S), 1.6 * S)
    for s, sh in ((-1, shl), (1, shr)):
        m.sphere(tuple(sh), (6.0 * S, 5.4 * S, 5.0 * S), 'dbone')                            # massive shoulder knot
        bones.skull(m, tuple(sh + V(.8 * S, s * 1.2 * S, 1.6 * S)), .55 * S, s * 40, 'skeye', 'dbone')
        if U.get('spikes'):
            for t in range(3):
                horn(m, tuple(sh + V(-1.0 * S + t * 1.2 * S, s * 1.0 * S, 2.0 * S)), (-.2, s * .5, 1), length=7 * S, curl=.3, d=1.6 * S, n=4, mat='dbone')
    a = p['atk']; sw = p['swing']
    for s, sh in ((-1, shl), (1, shr)):
        if a is None: hd = V(cx + 2.5 * S + s * sw * 2.2 * S, s * 10.0 * S, sz - 11.0 * S)
        elif a == 0: hd = V(cx - .5 * S, s * 8.5 * S, sz + 5.0 * S)
        elif a == 1: hd = V(cx + 9.0 * S, s * 4.0 * S, sz - 9.0 * S)
        else: hd = V(cx + 7.0 * S, s * 6.0 * S, 3.0 * S)
        El = ik2(sh, hd, 8.0 * S, 8.0 * S, V(-.6, s * .7, -.3))
        for o in (-.5, .5): L(sh + V(0, o * S, 0), El + V(0, o * S, 0), 2.7 * S, 2.2 * S)  # twin femurs
        B(El, 3.8 * S)
        for o in (-.6, .6): L(El + V(0, o * S, 0), hd + V(0, o * S, 0), 2.4 * S, 2.0 * S)
        m.sphere(tuple(hd), (5.4 * S, 5.0 * S, 5.0 * S), 'dbone')                            # fist of fused bone
        for t in range(3): bones.skull(m, tuple(hd + V(1.6 * S, (t - 1) * 1.3 * S, .6 * S)), .32 * S, 0, 'void', 'dbone')
    # head: skull sunk between the shoulders with a jagged bone crown
    Hc = V(cx + 2.4 * S, 0, sz + 2.2 * S)
    bones.skull(m, tuple(Hc), .85 * S, 0, 'skeye', 'dbone')
    for t in range(5):
        ang = (t - 2) * .5
        horn(m, tuple(Hc + V(-1.4 * S, math.sin(ang) * 2.4 * S, 1.8 * S)), (-.4, math.sin(ang) * .6, 1), length=(4.5 + (t % 2) * 2.5) * S, curl=.2, d=1.0 * S, n=3, mat='dbone')
    for t in range(4):                                                                        # back spines
        horn(m, tuple(V(cx - 3.0 * S, (t - 1.5) * 2.2 * S, sz - 2.0 * S - t % 2 * 2 * S)), (-1, (t - 1.5) * .3, .7), length=6 * S, curl=.3, d=1.4 * S, n=4, mat='dbone')


def horn(m, base, dvec, length=6, curl=.3, d=1.4, n=4, mat='dbone'):
    """curved spike along dvec (3-vector), bending upward by curl."""
    x = np.array(base, float); v = unit_vec(dvec); pts = [x.copy()]; step = length / n
    for i in range(n):
        x = x + v * step; pts.append(x.copy()); v = unit_vec(v + V(0, 0, curl))
    bones.chain(m, pts, d, d * .12, mat, joints=False)



# ------------------------------------------------------------------ round 3: bare, thin, pale skeletons (concept A2)
def m_pbone(ctx):
    """round 4: warm, grimy aged ivory.  Exposed tops are honey-ivory, undersides and hollows carry packed brown grave dirt,
    the surface is pitted and cracked; pits / cracks / underside also feed the cavity term so the AO bites into them."""
    n = len(ctx['P']); P = ctx['P']; N = ctx['N']
    g = fbm(P * 1.0, 4, 611); s = fbm(P * np.array([.35, .35, 2.6]), 3, 612)
    a = mix(col('#75603f', n), col('#f0dfb6', n), np.clip(.2 + .9 * g, 0, 1))
    a = a * (.88 + .12 * s)[:, None]
    stain = sstep(.5, .78, fbm(P * .5 + 4, 3, 613))
    a = mix(a, col('#4f3c25', n), stain * .55)
    green = sstep(.64, .9, fbm(P * .7 + 9, 3, 614))
    a = mix(a, col('#5d6340', n), green * .22)
    under = sstep(.1, -.55, N[:, 2])                                                         # dirt packed on the undersides
    a = mix(a, col('#3e2e1c', n), under * .5)
    pits = sstep(.66, .8, fbm(P * 1.35 + 30, 3, 616))                                       # weathering pits
    a = mix(a, col('#33261a', n), pits * .7)
    rid = np.abs(fbm(P * 1.1 + 20, 3, 615) - .5) * 2
    crk = sstep(.09, .0, rid)                                                                # cracks (about a unit wide: survive 1x)
    a = a * (1 - crk * .6)[:, None]
    return a, None, np.clip(pits * .8 + crk * .7 + under * .5, 0, 1)


MATS['pbone'] = m_pbone
MATS['skeyed'] = m_emit('#8dffbd', 1.35, '#0c0c0c')
materials.EMISSIVE.add('skeyed')
GLOWS = GLOWS + ('skeyed',)


def PL(a, b, d0, d1=None): seg(M[0], a, b, d0, d1, 'pbone')


def PB(p, d): ball(M[0], p, d, 'pbone')


def bpose(U, p):
    """hunch / lunge parameters for the bare skeletons."""
    hunch = U.get('hunch', 1.4); a = p['atk']
    if a == 0: hunch -= .5
    elif a == 1: hunch += 1.2
    elif a == 2: hunch += .7
    if p['walking']: hunch += .25
    return hunch + .25 * math.sin(p.get('idle', 0) / 4 * TAU) * (not p['walking'] and a is None)


def b_legs(U, p, stride=3.4, d=.62, crouch=.9):
    hip = U['hip'] * crouch; bob = p['bob'] * 1.4
    for s in (1, -1):
        if p['walking']:
            f, l = rig.walk(p['ph'], s); f *= 1.15
        elif p['atk'] is not None:
            f, l = ((.75 if s > 0 else -.7), 0) if p['atk'] >= 1 else ((-.3 if s > 0 else .45), 0)
        else:
            f, l = (.35 * s - .05, 0)
        H = V(-.2, s * 1.35, hip + bob); F = V(f * stride, s * 1.9, l * 1.8 + .55)
        Lk = U['hip'] * .56
        K = ik2(H, F, Lk, Lk, (1, 0, .15))
        PL(H, K, d, d * .8); PB(K + V(.1, s * .22, 0), d * 1.25); PB(K + V(.1, -s * .22, 0), d * 1.15)   # femur, condyles
        PB(K + V(.55, 0, .05), d * 1.05); PB(H + V(.15, s * .1, -.5), d * 1.3)                  # kneecap, femur head
        sd = V(0, s * .26, 0)
        PL(K + sd, F + sd, d * .62, d * .5); PL(K - sd * .7, F - sd * .7, d * .4, d * .32)      # tibia + fibula
        PB(F + V(0, s * .2, .35), d * 1.05); PB(F, d * .95)                                   # ankle knob
        PL(F + V(-.5, 0, -.2), F + V(1.6, 0, -.4), d * .8, d * .45)
        for t in (-1, 0, 1): PL(F + V(1.4, t * .32, -.4), F + V(2.5, t * .42, -.52), .26, .18)
    return hip + bob


def b_torso(U, p, hz0):
    """pelvis, a long curved spine leaning forward, an open ribcage (ground shows between the ribs), clavicles."""
    m = M[0]; hunch = bpose(U, p); sw = U['sw'] * .85
    pel = V(0, 0, hz0 + .3)
    for sg in (1, -1):                                                                        # iliac wings, flared
        m.sphere(tuple(pel + V(-.1, sg * 1.25, .55)), (1.6, 2.0, 1.9), 'pbone', rot=(sg * 28, 0, 0))
        m.sphere(tuple(pel + V(.55, sg * .7, -.35)), (.75, .75, .7), 'grime')                  # obturator hollow
    m.sphere(tuple(pel + V(.6, 0, -.3)), (.9, 1.6, .7), 'pbone')                              # pubic arch
    m.sphere(tuple(pel + V(-.8, 0, .5)), (1.0, 1.6, 1.3), 'pbone')                             # sacrum
    for sg in (1, -1): m.sphere(tuple(pel + V(.5, sg * 1.2, -.4)), (.9, .9, .8), 'void')       # hip sockets
    top = V(hunch, 0, U['sz'] * .97 + p['bob'] * 1.2)
    mid = (pel + top) / 2 + V(-1.1, 0, 0)                                                      # spine bows backwards
    bones.chain(m, [pel + V(-.6, 0, .9), mid, top], .42, .36, mat='grime', joints=False)
    sp = bones.bez(pel + V(-.6, 0, .9), mid + (mid - (pel + top) / 2), top, 9)
    for j, q in enumerate(sp[1:]):                                                          # separate vertebrae with dark gaps
        dd = .78 - .02 * j; PB(q, dd); PL(q, q + V(-.55, 0, .1), .34, .22)
    up = unit_vec(top - pel); fw = unit_vec(np.cross(V(0, 1, 0), up) * -1)
    if fw[0] < 0: fw = -fw
    zt = top - up * 1.0
    m.sphere(tuple(zt - up * 2.3 + fw * .9), (1.6, sw * 1.15, 3.6), 'grime')                   # grave dirt inside the cage (dark between ribs)
    for k in range(5):
        c = zt - up * (k * 1.05); w = sw * (1.0 - .09 * k)
        for sg in (1, -1):
            bones.rib(m, tuple(c - fw * .7), tuple(c + fw * .5 + V(0, sg * w * 1.08, 0) - up * .25), tuple(c + fw * (U['td'] * .9) + V(0, sg * .35, 0) - up * .85), d0=.5, d1=.4, n=5)
    PL(zt + fw * U['td'] * .95 + up * .3, zt + fw * U['td'] * .85 - up * 4.2, .55, .4)          # sternum
    shl = top + V(-.1, -sw, -.1); shr = top + V(-.1, sw, -.1)
    for sh in (shl, shr):
        PL(zt + fw * U['td'] * .9 + up * .5, sh, .42, .4); PB(sh, .95)                       # clavicle, shoulder knob
        M[0].sphere(tuple(sh + V(-1.0, -np.sign(sh[1]) * .9, -1.5)), (.55, 1.5, 2.1), 'pbone')   # flat shoulder blade on the back
    return shl, shr, top, up, fw


def b_head(U, p, top, up, fw, tilt=0.0, low=1.0):
    m = M[0]; hr = U['hr']
    if not p['walking'] and p['atk'] is None: tilt += 9 * math.sin(p.get('idle', 0) / 4 * TAU + .8)    # idle head sway
    Hc = top + up * 2.0 + fw * .35 * low - V(0, 0, .2 * low)
    PL(top, Hc + V(-.6, 0, -.9), .5, .45)                                                       # neck vertebrae
    PB(top + (Hc + V(-.6, 0, -.9) - top) * .5, .62)
    s = hr * 2 / 6.6 * .54
    with m.group(tuple(Hc), rz=tilt, ry=-10 - 8 * low):
        m.sphere((-.3 * s, 0, .5 * s), (6.0 * s, 5.2 * s, 5.6 * s), 'pbone')                     # cranium
        m.sphere((1.9 * s, 0, -1.4 * s), (3.4 * s, 4.4 * s, 3.0 * s), 'pbone')                   # face / cheekbones
        m.box((2.6 * s, 0, .9 * s), (1.3 * s, 4.6 * s, .9 * s), 'pbone')                         # brow ridge
        for sg in (-1, 1):
            m.sphere((.6 * s, sg * 2.55 * s, -.2 * s), (2.0 * s, 1.0 * s, 1.8 * s), 'grime')     # temple hollows
            m.sphere((2.75 * s, sg * 1.3 * s, -.25 * s), (2.2 * s, 2.0 * s, 2.0 * s), 'void')    # deep sockets
            m.sphere((3.0 * s, sg * 1.25 * s, -.35 * s), (.75 * s, .7 * s, .7 * s), 'skeyed')   # small dim eye glow
            m.sphere((2.5 * s, sg * 2.2 * s, -1.6 * s), (1.6 * s, .9 * s, .9 * s), 'pbone')      # zygomatic arch
        m.box((3.45 * s, 0, -1.35 * s), (1.0 * s, 1.1 * s, 1.5 * s), 'void', rot=(0, -12, 0))   # nasal cavity
        m.box((2.9 * s, 0, -2.35 * s), (1.6 * s, 3.4 * s, .7 * s), 'pbone')                      # maxilla
        for t in (-1.5, -.75, 0, .75, 1.5):
            m.box((3.55 * s, t * .72 * s, -2.75 * s), (.5 * s, .5 * s, .8 * s), 'pbone')        # upper teeth
        m.box((2.4 * s, 0, -2.75 * s), (2.0 * s, 3.2 * s, .5 * s), 'void')                       # mouth gap
        gape = 1.0 * s if p['atk'] == 1 else .3 * s
        with m.group((.6 * s, 0, -2.2 * s), ry=(18 if p['atk'] == 1 else 4)):
            m.box((1.9 * s, 0, -1.2 * s - gape), (2.3 * s, 3.4 * s, .9 * s), 'pbone')            # mandible
            for sg in (-1, 1): m.box((.1 * s, sg * 1.6 * s, -.4 * s - gape * .5), (.8 * s, .5 * s, 2.0 * s), 'pbone')   # ramus
            for t in (-1.2, -.4, .4, 1.2):
                m.box((2.9 * s, t * .72 * s, -.6 * s - gape), (.45 * s, .5 * s, .75 * s), 'pbone')   # lower teeth
    return Hc


def b_arm(sh, hand, s, d=.5, elbow=(-.35, .5, -1.0)):
    ln = max(np.linalg.norm(np.asarray(hand) - sh) * .515, 2.2)                            # nearly straight: elbows never jut up behind the shoulders
    El = ik2(sh, hand, ln, ln, V(elbow[0], s * elbow[1], elbow[2]))
    PL(sh, El, d, d * .8); PB(El, d * 1.3); PB(El + unit_vec(El - (sh + np.asarray(hand)) / 2) * .35, d * 1.05)   # elbow + olecranon knob
    PL(El, hand, d * .62, d * .5); PL(El + V(0, s * .26, -.15), hand + V(0, s * .26, 0), d * .4, d * .32)
    PB(hand, d * 1.05); PB(El + (np.asarray(hand) - El) * .88, d * .8)                        # wrist knob
    return El


def b_claw(hand, fwd, curl=1.0):
    f = unit_vec(fwd)
    for t in (-1.5, -.5, .5, 1.5):                                                            # knuckles + two-phalanx fingers
        q = hand + V(0, t * .26, 0) + f * .35; PB(q, .3)
        k = q + f * .75 + V(0, 0, -.25 * curl); PL(q, k, .22, .18); PB(k, .22); PL(k, k + f * .5 + V(0, 0, -.45 * curl), .18, .12)


def strips(anchor_pts, p, n=4, mat='rag', seed=0, length=4.0, w=.9):
    """thin ragged cloth strips hanging from points (no bulky cloth)."""
    R = random.Random(seed)
    for i in range(n):
        a = anchor_pts[i % len(anchor_pts)] + V(R.uniform(-.4, .4), R.uniform(-.5, .5), 0)
        sway = math.sin(p['ph'] * TAU + i * 1.7) * .7 + p['swing'] * .5
        b = a + V(-.8 - sway * .6, R.uniform(-.4, .4), -length * R.uniform(.7, 1.1))
        seg(M[0], a, b, w, w * .4, mat)


def bare_warrior(U, p):
    hz0 = b_legs(U, p); shl, shr, top, up, fw = b_torso(U, p, hz0); b_head(U, p, top, up, fw)
    m = M[0]; a = p['atk']; sw = p['swing']; z = top[2]
    strips([V(.4, -1.2, hz0 + .4), V(.6, 1.2, hz0 + .4), V(.9, 0, hz0 + .3)], p, n=3, seed=3, length=3.2)   # rotten loin rag
    PL(V(-.2, -2.2, hz0 + .8), V(-.2, 2.2, hz0 + .8), .35, .35, ) if False else seg(m, V(.2, -2.0, hz0 + .7), V(.2, 2.0, hz0 + .7), .45, .45, 'leath')  # belt cord
    # small battered buckler, held low and forward on the left
    br = math.sin(p.get('idle', 0) / 4 * TAU)
    hl = V(top[0] + 2.6, -U['sw'] * .3, z - 3.0 + br * .3) if a is None else V(top[0] + 3.8, -U['sw'] + .6, z - 4.2)   # idle: buckler raised across the ribs
    b_arm(shl, hl, -1)
    sc = hl + V(.8, -.6, .2)
    m.cyl(tuple(sc), 2.7, .45, 'skwood', rot=(0, 90, -15))
    m.cyl(tuple(sc + V(-.1, 0, 0)), 2.95, .25, 'rust', rot=(0, 90, -15))
    m.sphere(tuple(sc + V(.35, 0, 0)), .75, 'rust')
    # rusty sword, right hand
    if a is None:
        hr_ = V(top[0] + 1.4 + br * .4, U['sw'] * .95, z - 6.6); bd = unit_vec(V(.75, .35, -.75 + br * .08))   # sword hangs low, tip forward-down
    elif a == 0:
        hr_ = V(top[0] - 1.4, U['sw'] + 1.4, z + 2.6); bd = unit_vec(V(-.3, .2, 1.0))
    elif a == 1:
        hr_ = V(top[0] + 5.2, U['sw'] - .4, z - 2.6); bd = unit_vec(V(1.0, -.35, -.05))
    else:
        hr_ = V(top[0] + 4.0, U['sw'] - 1.6, z - 7.4); bd = unit_vec(V(.7, -.6, -.6))
    b_arm(shr, hr_, 1)
    seg(m, hr_ - bd * 1.3, hr_ + bd * .3, .45, .45, 'leath')
    side = unit_vec(np.cross(bd, (0, 0, 1)) + 1e-6)
    seg(m, hr_ + bd * .4 - side * 1.2, hr_ + bd * .4 + side * 1.2, .35, .35, 'rust')
    rig.oriented_box(m, hr_ + bd * 5.0, (8.6, .8, .25), bd, 'rblade')
    rig.oriented_box(m, hr_ + bd * 9.4, (1.0, .45, .2), bd, 'rblade')


def bare_runner(U, p):
    hz0 = b_legs(U, p, stride=4.0, d=.56, crouch=.82); shl, shr, top, up, fw = b_torso(U, p, hz0); b_head(U, p, top, up, fw, low=1.4)
    m = M[0]; a = p['atk']; sw = p['swing']; z = top[2]
    strips([shl + V(-.4, 0, 0), shr + V(-.4, 0, 0)], p, n=2, seed=8, length=3.0, w=.7)
    for s_, sh in ((-1, shl), (1, shr)):
        if a is None:
            br = math.sin(p.get('idle', 0) / 4 * TAU)
            hd = V(top[0] + 2.8 + br * .3, -.9, z - 1.6 + br * .4) if s_ < 0 else V(top[0] - .4, U['sw'] * .9, z - 5.6 - br * .3)   # one knife up by the jaw, one low and back
        elif a == 0: hd = V(top[0] - .8, s_ * (U['sw'] + 2.0), z + 1.6)
        elif a == 1: hd = V(top[0] + 5.6, s_ * 1.4, z - 2.0)
        else: hd = V(top[0] + 4.0, s_ * 3.0, z - 5.4)
        b_arm(sh, hd, s_, d=.46)
        bd = unit_vec(V(1, s_ * .3, -.35 if a is None else .05))
        seg(m, hd - bd * .5, hd + bd * .5, .4, .4, 'leath')
        rig.oriented_box(m, hd + bd * 2.6, (4.2, .6, .2), bd, 'rblade')                      # short hooked knives
        rig.oriented_box(m, hd + bd * 4.7 + V(0, 0, -.4), (1.2, .45, .2), unit_vec(bd + V(0, 0, -1)), 'rblade')


def bare_archer(U, p):
    hz0 = b_legs(U, p, stride=3.0); shl, shr, top, up, fw = b_torso(U, p, hz0); b_head(U, p, top, up, fw, low=.8)
    m = M[0]; a = p['atk']; z = top[2]
    seg(m, shl + V(-.6, 0, .2), V(top[0] - 1.2, 1.6, hz0 + 1.0), .3, .3, 'leath')            # thin quiver strap
    m.cyl(tuple(V(top[0] - 2.2, 1.2, z - 3.0)), 1.3, 5.6, 'leath', rot=(0, -22, 10))           # slim quiver
    for t in range(3): seg(m, V(top[0] - 3.0 + t * .3, .9 + t * .3, z - .3), V(top[0] - 3.5 + t * .3, 1.1 + t * .3, z + 1.8), .22, .22, 'skwood')
    draw = 0 if a is None else (1.0 if a == 0 else (.25 if a == 1 else .0))
    aim = V(1, 0, .05) if a is not None else unit_vec(V(.7, -.5, -.2))
    br = math.sin(p.get('idle', 0) / 4 * TAU)
    hl = V(top[0] + 5.2, -1.0, z - .8) if a is not None else V(top[0] + 3.0 + br * .3, -U['sw'] * .25, z - 4.0)
    b_arm(shl, hl, -1)
    upv = V(0, 0, 1) if a is not None else unit_vec(V(.5, .7, .6))                          # idle: bow held slanted across the body
    pts = [hl + upv * (t * 6.4) + aim * (2.0 * (1 - t * t)) * (1 + .5 * draw) for t in np.linspace(-1, 1, 11)]
    bones.chain(m, pts, .42, .3, mat='skwood', joints=False)                                   # thin recurve bow
    hrp = hl - aim * (2.5 + 4.6 * draw) if a is not None else V(top[0] - .6, U['sw'] * .85, z - 4.8 + br * .3)   # idle: right hand back at the quiver
    for e in (pts[0], pts[-1]): seg(m, e, hrp if a is not None and draw > .1 else (pts[0] + pts[-1]) / 2 - aim * .3, .12, .12, 'rag')
    if a is not None and draw > .1:
        seg(m, hrp, hrp + aim * 8.4, .2, .2, 'skwood'); m.sphere(tuple(hrp + aim * 8.5), .4, 'rust')
    b_arm(shr, hrp, 1)
    b_claw(hrp, aim, .6)


def bare_mage(U, p):
    hz0 = b_legs(U, p, stride=2.6); shl, shr, top, up, fw = b_torso(U, p, hz0); b_head(U, p, top, up, fw, low=.9)
    m = M[0]; a = p['atk']; z = top[2]
    # ragged cloth strips only: a torn mantle on the shoulders and a few strips at the hips (no robe)
    strips([shl + V(-.3, 0, .2), shr + V(-.3, 0, .2)], p, n=3, mat='rag', seed=11, length=4.0, w=.7)
    strips([V(.3, -1.4, hz0 + .5), V(.3, 1.4, hz0 + .5), V(-.6, 0, hz0 + .6)], p, n=3, mat='rag', seed=12, length=3.4, w=.8)
    sx, sy = U['staff']
    if a is None: hand = V(sx - 1.0 + p['swing'] * .4, sy, z - 3.6); lean_ = V(.1, 0, 1)
    elif a == 0: hand = V(sx - 2.6, sy, z - 1.8); lean_ = V(-.25, 0, 1)
    elif a == 1: hand = V(sx + 1.2, sy - .4, z - 2.8); lean_ = V(.6, -.1, 1)
    else: hand = V(sx + .2, sy - .2, z - 3.8); lean_ = V(.3, 0, 1)
    lean_ = unit_vec(lean_)
    foot = hand - lean_ * (hand[2] - .4) / lean_[2]; topS = hand + lean_ * 15.5
    b_arm(shr, hand, 1, d=.46)
    seg(m, foot, topS, .62, .72, 'skwood')                                                     # thin, tall gnarled staff
    for t in range(3):
        ang = t / 3 * TAU; seg(m, topS, topS + V(math.cos(ang) * 1.1, math.sin(ang) * 1.1, 2.0), .36, .18, 'skwood')
    m.sphere(tuple(topS + V(0, 0, 1.4)), 1.5, 'skorb')                                        # small soul orb in the prongs
    with m.group(tuple(topS + V(.2, 0, -.9)), rz=0):
        m.sphere((0, 0, 0), (1.6, 1.4, 1.4), 'pbone')
        for sg in (-1, 1): m.sphere((.65, sg * .35, 0), .35, 'skeyed')
    br = math.sin(p.get('idle', 0) / 4 * TAU)
    hl = V(top[0] + 3.0 + (2.2 if a == 1 else 0), -U['sw'] * .55, z - 2.8) if a is not None else V(top[0] + 3.2, -U['sw'] * .7, z - 2.0 + br * .5)   # idle: clawed casting hand raised
    b_arm(shl, hl, -1, d=.46); b_claw(hl, V(1, -.2, .4), .5)


def m_rblade(ctx):
    n = len(ctx['P']); P = ctx['P']
    g = fbm(P * np.array([2.5, 2.5, .4]), 3, 631); r = sstep(.4, .7, fbm(P * .9, 3, 632))
    a = mix(col('#3a3b40', n), col('#9a9ca4', n), np.clip(.2 + .8 * g, 0, 1))
    return mix(a, col('#5b3018', n), r * .7), None, None


MATS['rblade'] = m_rblade


def m_grime(ctx):
    n = len(ctx['P']); g = fbm(ctx['P'] * 1.3, 3, 641)
    return mix(col('#0e0a07', n), col('#2a1e13', n), g), None, None


MATS['grime'] = m_grime

BUILDERS = {'warrior': bare_warrior, 'mage': bare_mage, 'archer': bare_archer, 'runner': bare_runner, 'golem': golem,
            'warrior_r2': warrior, 'mage_r2': mage, 'archer_r2': archer, 'runner_r2': runner}


def model(name, mode, i):
    U = UNITS[name]; m = Model(name); M[0] = m; SPILL.clear()
    p = pose(mode, i)
    BUILDERS[U['kind']](U, p)
    return m


def cell_model(name, c):
    """cell index 0..16 -> prims"""
    if c < 6: return model(name, 'walk', c).prims
    if c < 10: return model(name, 'idle', c - 6).prims
    if c < 13: return model(name, 'atk', c - 10).prims
    k = c - 13
    pr = model(name, 'idle', 0).prims
    reach = UNITS[name]['r'] * 1.6
    out = rig.collapse(pr, min(k, 2), 7 + (k == 3), reach)
    for q in out:
        if q.mat in GLOWS and k >= 2: q.mat = ('dbone' if UNITS[name]['kind'] == 'golem' else 'pbone') if q.mat not in ('skeye', 'skeyed') else 'void'
    if k == 3:
        out = rig.xform(out, np.eye(3), (0, 0, 0), (0, 0, -.6))
    return out


OUTLINE = np.array([9, 7, 11], float)


def finish(img, P):
    from scipy.ndimage import gaussian_filter, binary_dilation
    a = img[..., 3].astype(float) / 255; rgb = img[..., :3].astype(float)
    body = a > .7
    bl = gaussian_filter(rgb, (P * .6, P * .6, 0))
    rgb = rgb + .6 * (rgb - bl)
    rgb = np.clip(rgb, 0, 255)
    # round 4: painted crevices.  Pixels darker than their (body-only) neighbourhood are pushed into warm brown grime,
    # pixels brighter than it get a warm ivory highlight: contrast-driven AO that reads at 1x, not hairline noise.
    Lm = rgb.mean(-1); w = (a > .5).astype(float); sg = P * .9
    Lb = gaussian_filter(Lm * w, sg) / (gaussian_filter(w, sg) + 1e-6)
    dv = (Lb - Lm) * w
    cav = np.clip(dv / 28.0, 0, 1) ** .8; rid = np.clip(-dv / 34.0, 0, 1)
    rgb = rgb * (1 - cav[..., None] * .62) + cav[..., None] * .62 * np.array([38, 25, 14])
    rgb = rgb + rid[..., None] * .4 * (np.array([255, 236, 196]) - rgb)
    rgb = np.clip(rgb, 0, 255)
    rgb = 255 * (rgb / 255) ** 1.04                                         # deeper blacks, highlights kept (round 4: lighter mids)
    # moonlight rim: body pixels whose up-left neighbours are empty catch a cool edge light (painted into the sprite)
    k = max(1, int(round(P * .7))); rim = np.zeros_like(a)
    for j in range(1, k + 1):
        sh = np.zeros_like(a); sh[j:, j:] = a[:-j, :-j]; rim = np.maximum(rim, (1 - sh) * (1 - (j - 1) / k))
    rim = rim * body
    rgb = rgb + rim[..., None] * (np.array([168, 176, 186]) - rgb * .35) * .42
    rgb = np.clip(rgb, 0, 255)
    a2 = np.where(body, 1.0, a)
    r = max(1, int(round(P * .8))); yy, xx = np.mgrid[-r:r + 1, -r:r + 1]
    ol = binary_dilation(body, structure=(xx * xx + yy * yy) <= r * r + .5) & ~body
    rgb[ol] = OUTLINE; a2[ol] = .9
    return np.dstack([rgb, a2 * 255]).round().astype(np.uint8)


def _job(args):
    name, d, c = args
    U = UNITS[name]; up = U.get('up', 1.0); P = U['P'] * up
    box = (-U['ax'] / U['P'], -U['ay'] / U['P'], int(round(U['w'] * up)), int(round(U['h'] * up)))
    pr = cell_model(name, c)
    img = rig.render_unit(pr, d / NDIR * TAU, box, P, 2 if QUICK else 3, ao=(4 if QUICK else 8, 10.0), damage=0, seed=3)
    return name, d, c, finish(img, P)


def bake(names, pool, write=True):
    res = {}
    jobs = [(n, d, c) for n in names for d in range(NDIR) for c in range(NCOL)]
    t0 = time.time()
    for name, d, c, img in pool.imap_unordered(_job, jobs, chunksize=2):
        res[(name, d, c)] = img
    print('rendered %d cells in %.1fs' % (len(jobs), time.time() - t0), flush=True)
    sheets = {}
    for n in names:
        U = UNITS[n]; up = U.get('up', 1.0); w, h = int(round(U['w'] * up)), int(round(U['h'] * up))
        A = np.zeros((h * NDIR, w * NCOL, 4), np.uint8); bb = [w, h]
        for d in range(NDIR):
            for c in range(NCOL):
                im = res[(n, d, c)]; A[d * h:(d + 1) * h, c * w:(c + 1) * w] = im
                ys, xs = np.nonzero(im[..., 3] > 8)
                if len(xs): bb += [int(xs.min()), int(ys.min()), int(xs.max() - xs.min() + 1), int(ys.max() - ys.min() + 1)]
                else: bb += [-1, -1, 0, 0]
        sheets[n] = (A, bb)
    if write:
        os.makedirs(OUT, exist_ok=True)
        mp = os.path.join(OUT, 'manifest.json'); man = json.load(open(mp)) if os.path.exists(mp) else {'version': 1, 'units': {}}
        for k in list(man['units']):
            if k in SKIP_DEFAULT and k not in sheets: man['units'].pop(k)
        for n, (A, bb) in sheets.items():
            Image.fromarray(A).save(os.path.join(OUT, n + '.webp'), 'WEBP', quality=88, method=6, alpha_quality=92)
            U = UNITS[n]
            up = U.get('up', 1.0)
            man['units'][n] = dict(w=int(round(U['w'] * up)), h=int(round(U['h'] * up)), ax=round(U['ax'] * up, 2), ay=round(U['ay'] * up, 2), P=round(U['P'] * up, 4), up=up, w0=U['w'], r=U['r'], cols=NCOL, rows=NDIR, nf=NCOL, walk=4,
                                   lay={'walk': [0, 6], 'idle': [6, 4], 'atk': [10, 3], 'death': [13, 4]}, bb=bb)
        man['version'] = int(time.time())
        json.dump(man, open(mp, 'w'))
        open(os.path.join(OUT, 'manifest.js'), 'w').write('window.SKEL_ART=' + json.dumps(man) + ';\n')
    return sheets


ZOOM = float(os.environ.get('PVZOOM', 3))


def _pad(t, hh):
    o = Image.new('RGBA', (t.width, hh), (0, 0, 0, 0)); o.paste(t, (0, hh - t.height)); return o


PV = [(1, 6), (2, 0), (2, 2), (2, 4), (4, 6), (6, 6), (0, 10), (0, 11), (0, 12), (2, 13), (2, 15)]


def preview(out, names, pool):
    jobs = [(n, d, c) for n in names for d, c in PV]
    res = {(n, d, c): img for n, d, c, img in pool.map(_job, jobs, chunksize=1)}
    rows = []
    for n in names:
        U = UNITS[n]; up = U.get('up', 1.0); w, h = int(round(U['w'] * up)), int(round(U['h'] * up))
        cells = [res[(n, d, c)] for d, c in PV]
        tiles = []
        for c in cells:
            im = Image.fromarray(c); bb = im.getbbox() or (0, 0, w, h)
            im = im.crop((max(0, bb[0] - 4), max(0, bb[1] - 4), min(w, bb[2] + 4), min(h, bb[3] + 4)))
            k = ZOOM; tiles.append(im.resize((int(im.width * k), int(im.height * k)), Image.NEAREST))
        hh = max(t.height for t in tiles); tiles = [t if t.height == hh else _pad(t, hh) for t in tiles]
        rows.append(tiles)
    W = max(sum(t.width for t in r) for r in rows); H = sum(r[0].height for r in rows)
    sheet = Image.new('RGBA', (W, H), (52, 50, 58, 255)); y = 0
    for r in rows:
        x = 0
        for t in r: sheet.alpha_composite(t, (x, y)); x += t.width
        y += r[0].height
    sheet.save(out)


SKIP_DEFAULT = {'m_golem'}   # the Bone Golem was removed in v5.5 (spawns become warriors); its body is kept only as the colossus base


if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    with Pool(int(os.environ.get('BAKE_JOBS', os.cpu_count() or 4))) as pool:
        if '--preview' in sys.argv:
            out = args[0]; names = args[1:] or list(UNITS)
            preview(out, names, pool)
        else:
            names = args or [n for n in UNITS if n not in SKIP_DEFAULT]
            bake(names, pool)
