"""v5.8.10 officer armour layers (v2 of the v5.8.8 set): dark plate + deep red cloth with gold only as trim; mage robes and staffs.

    python3 tools/baker/officers.py [unit ...] [--quick]      # bake assets/officers/<unit>.webp + manifest.js
    python3 tools/baker/officers.py --preview out.png unit [tier]   # overlay on the body sprite (needs /workspace/necro-notes/officers/spr/*.png)

The unit bodies are the old 8-direction sprites, so each unit gets a transparent *armour layer*: pieces modelled around
an invisible proxy body (it occludes the far side of every piece), ray-traced with the shared sun / AO, one cell per
heading (row d = heading d*45 deg, same convention as the body sheets) and tier.  Row = tier*2 (front, drawn over the body)
and tier*2+1 (back, drawn under it: capes).  Cells are cropped; ox, oy locate them inside the body cell.
Tiers 1-6 = ranks 2LT, LT, CPT, MAJ, LTC, COL (hero: levels 5, 9, 13, 17, 21, 25).
"""
import os, sys, json, math
from multiprocessing import Pool
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import baker
from baker import Model, trace, downsample, turret_world
from bones import _frame
import materials
from materials import MATS, shade, m_cloth, m_emit, fbm, mix, col, sstep, CH
import rig

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'assets', 'officers')
QUICK = '--quick' in sys.argv
P = 2.2


# ------------------------------------------------------------------ materials
def m_steel(ctx):
    """blackened plate steel: blue-grey, brushed variance, worn edges lighter."""
    n = len(ctx['P']); Pp = ctx['P']
    g = fbm(Pp * np.array([.5, .5, 1.1]), 3, 301); w = sstep(.62, .82, fbm(Pp * .9 + 4, 3, 302))
    a = mix(col('#14151d', n), col('#555b72', n), np.clip(.1 + .85 * g, 0, 1))
    return mix(a, col('#9aa2bc', n), w * .3), None, None


def m_goldb(ctx):
    n = len(ctx['P']); Pp = ctx['P']; g = fbm(Pp * .7, 3, 311)
    return mix(col('#4e340c', n), col('#c8962e', n), np.clip(.3 + .8 * g, 0, 1)), col('#ff9a20', n) * .02, None


def m_cape(ctx):
    """deep red wool with soft vertical folds."""
    n = len(ctx['P']); Pp = ctx['P']
    g = fbm(Pp * np.array([.5, .5, .8]), 3, 321); f = .78 + .22 * np.sin(Pp[:, 1] * 1.25 + 2 * g)
    return col('#8a1228', n) * (.5 + .75 * g * f)[:, None], None, None


def m_lining(ctx):
    n = len(ctx['P']); Pp = ctx['P']; g = fbm(Pp * .5, 3, 331)
    return col('#2a0a14', n) * (.6 + .7 * g)[:, None], None, None


def m_belt(ctx):
    n = len(ctx['P']); g = fbm(ctx['P'] * .8, 3, 341)
    return mix(col('#14100e', n), col('#3a2a22', n), g), None, None


def m_robeb(ctx):
    n = len(ctx['P']); Pp = ctx['P']; g = fbm(Pp * np.array([.5, .5, .7]), 3, 351)
    return col('#1b0a12', n) * (.6 + .9 * g)[:, None], None, None


for k, f in {'steel': m_steel, 'goldb': m_goldb, 'cape': m_cape, 'lining': m_lining, 'belt': m_belt, 'robeb': m_robeb}.items():
    MATS[k] = f


# ------------------------------------------------------------------ unit proportions (world units; 1 = 2.2 sprite px)
# cell, ax, ay = body sprite cell + ground anchor; sz shoulder z, sw shoulder half width, tz chest centre z, th chest half height,
# td chest half depth, hz head centre z, hr head radius, lean = forward offset of head, hip = waist height, k = size boost,
# helm = steel cap over a bare skull (hooded units get a plate mantle collar instead), robe = robed body (cone proxy, long tabard),
# rb = robe bottom radius, cw = cape clearance behind the chest, staff = (x, y) foot of the new mage staff in model space.
UNITS = {   # calibrated against the body sprites' silhouettes (width / height profiles of the idle frame)
    'warrior':  dict(cell=107, ax=53.0, ay=64.92, sz=17.8, sw=4.6, tz=14.2, th=4.2, td=3.0, hz=23.2, hr=3.1, lean=0.0, hip=9.5, k=1.0, helm=1, robe=0, rb=0, cw=1.0),
    'mage':     dict(cell=106, ax=52.5, ay=63.1,  sz=17.2, sw=5.0, tz=12.6, th=4.4, td=3.8, hz=21.4, hr=3.5, lean=0.0, hip=8.0,  k=1.0, helm=0, robe=1, rb=6.4, cw=1.2, staff=(7.0, 4.6)),
    'archer':   dict(cell=96,  ax=47.5, ay=58.1,  sz=15.2, sw=4.4, tz=11.8, th=3.8, td=2.8, hz=20.6, hr=3.2, lean=0.5, hip=8.0,  k=1.0, helm=1, robe=0, rb=0, cw=1.0),
    'runner':   dict(cell=96,  ax=47.5, ay=58.1,  sz=12.4, sw=4.2, tz=9.6,  th=3.4, td=2.6, hz=16.4, hr=2.9, lean=2.2, hip=6.5,  k=1.0, helm=1, rb=0, robe=0, cw=1.0),
    'hero':     dict(cell=155, ax=77.0, ay=91.57, sz=26.5, sw=7.2, tz=20.5, th=6.0, td=4.8, hz=34.5, hr=4.0, lean=0.0, hip=12.0, k=.78, helm=0, robe=1, rb=9.2, cw=1.4),
    'colossus': dict(cell=221, ax=110.0, ay=136.5, sz=35.0, sw=15.5, tz=26.0, th=11.0, td=11.0, hz=46.0, hr=9.0, lean=2.0, hip=14.0, k=1.1, helm=1, robe=0, rb=0, cw=2.0),
}
PAD = 40   # extra render margin around the body cell (tall staffs, crests)


def cape(m, u, tier):
    """cape of vertical, overlapping, fanned panels hung from the shoulders (follows the back and, on robes, the robe's flare).
    Tier 1 = short half-cape on one shoulder; then full, longer, wider, lined, trimmed."""
    sc = u['sw'] / 4.4 * u['k']; sz, sw, td = u['sz'], u['sw'], u['td']
    L = (8, 11, 14.5, 18, 21, 25)[tier - 1] * sc ** .85
    wt = 2 * sw * (.58 if tier == 1 else 1.0) + 1.2 * sc
    oy = -sw * .5 if tier == 1 else 0.0
    xt = -(td + .9 * sc ** .5)
    xb = -(max(u['rb'] + .8, td + 1.2) if u['robe'] else td + 1.0 * sc + (1.2 + .25 * tier) * sc ** .6)
    n = 5 if tier > 1 else 3
    wb = wt * (1.45 if tier >= 3 else 1.25)
    for j in range(n):
        f = (j - (n - 1) / 2) / n
        top = np.array([xt - .35 * abs(f) * sc, oy + f * wt, sz - .4]); bot = np.array([xb - .8 * math.sin(j * 2.1) * .5 - .5 * abs(f), oy + f * wb, sz - .4 - L])
        v = bot - top; Lh, th, ph = _frame(v)
        m.box(tuple((top + bot) / 2), (.9 * sc ** .5, wt / n + .7 * sc ** .5, Lh), 'cape', rot=(0, th, ph))
    zend = sz - .4 - L
    if tier >= 4:   # darker lining at the hem
        m.box((xb + .2, oy, zend + .7), (.5, wb * 1.0 + .6, 1.1), 'lining', rot=(0, 3, 0))
    if tier >= 5:   # thin gold hem
        m.box((xb - .15, oy, zend + .1), (.45, wb + .8, .45 if tier == 5 else .8), 'goldb', rot=(0, 3, 0))
    m.box((xt + .1, oy, sz - .6), (1.4 * sc ** .5, wt + .6, 1.8 * sc ** .6), 'cape', rot=(0, -8, 0))   # yoke over the shoulders


def staff_prims(m, u, tier):
    fx, fy = u['staff']
    L = (40, 42, 44, 46, 49, 52)[tier - 1]
    m.cyl((fx, fy, L / 2), 1.9, L, 'bone')
    for zz in (17.0, 19.2): m.cyl((fx, fy, zz), 2.5, .8, 'steel')       # hand grip bands
    m.cyl((fx, fy, .6), 2.6, 1.2, 'steel')                             # butt ferrule
    if tier == 1:
        m.sphere((fx, fy, L + .8), 3.6, 'bone'); m.cyl((fx, fy, L - 2.2), 3.0, .8, 'steel')
    else:
        # skull head: cranium + jaw + brow, eyes glowing green, facing forward (+x)
        zc = L + 2.2
        m.sphere((fx, fy, zc), (5.2, 4.6, 4.6), 'bone'); m.box((fx + 1.5, fy, zc - 2.6), (2.6, 3.2, 1.5), 'bone')
        for s in (-1, 1): m.sphere((fx + 2.3, fy + s * 1.15, zc + .3), 1.15, 'ley')
        m.cyl((fx, fy, L - .6), 3.2, 1.0, 'steel')
    if tier >= 3:   # soul gem held in rib-horns above the skull
        zg = L + 7.0 + (1 if tier >= 4 else 0); gd = 3.6 + (.9 if tier >= 4 else 0)
        for s in (-1, 1):
            for a in (0, 1):
                m.box((fx, fy + s * (1.9 + a * .5), zc + 2.2 + a * 1.9), (.9, .9, 3.8), 'bone', rot=(s * (-22 + a * 8), 0, 0))
        m.sphere((fx, fy, zg), gd, 'soul')
    if tier >= 4:   # rib cross-bars below the head
        for j, zz in enumerate((L - 5.5, L - 9.0)):
            m.cyl((fx, fy, zz), 5.6 - j * .8, .6, 'bone', dy=3.4)
    if tier >= 5:   # ornate crescent of ribs cradling the gem + gold ferrule
        for i in range(5):
            a = math.radians(-70 + i * 35)
            m.box((fx, fy + 4.8 * math.sin(a), zg - 1.4 + 3.8 * (1 - math.cos(a)) * .9), (1.0, 1.0, 4.6), 'bone', rot=(math.degrees(a) * .9, 0, 0))
        m.cyl((fx, fy, 3.0), 2.3, .5, 'goldb'); m.cyl((fx, fy, 8.5), 2.3, .5, 'goldb')
    if tier >= 6:   # large floating crystal above, two orbiting shards
        zk = zg + 8.5
        m.pyramid((fx, fy, zk + 3.0), (4.4, 4.4, 6.0), 'violet'); m.pyramid((fx, fy, zk - 2.4), (4.4, 4.4, 4.8), 'violet', rot=(180, 0, 0))
        for i, a in enumerate((0.6, 2.7, 4.8)):
            m.pyramid((fx + 4.2 * math.cos(a), fy + 4.2 * math.sin(a), zk + (i - 1) * 2.0), (1.5, 1.5, 2.2), 'soul')
    return L


def staff_tip(u, tier):
    """top of the staff (world z) for the runtime glow."""
    L = (40, 42, 44, 46, 49, 52)[tier - 1]
    return L + (2.2 if tier == 1 else 3.2) if tier < 3 else (L + 7.5 if tier < 6 else L + 7.0 + 1 + 8.5)


def build(u, tier, part, name=None):
    """prims for the tier ('front' over the body, 'back' under it).  The first nproxy prims are invisible occluders."""
    if u.get('bare'): return build_bare(u, tier, part)
    m = Model('off')
    sz, sw, tz, th, td, hz, hr, ln, hip = (u[x] for x in ('sz', 'sw', 'tz', 'th', 'td', 'hz', 'hr', 'lean', 'hip'))
    k = sw / 4.4 * u['k']                       # size of the pieces follows the shoulder width
    t_ = lambda x: x * k ** .7                  # thickness / height scaling (grows more slowly than width)
    robe = u['robe']
    # --- proxy body (void): hides the far side of every piece
    if robe: m.cone((0, 0, hip * .5), 2 * u['rb'], hip + .5, .8, 'void', dy=2 * u['rb'] * .96, shadow=False)
    else: m.cyl((0, 0, hip / 2), 2 * sw * .75, hip, 'void', shadow=False)
    m.cyl((0, 0, (hip + tz - th) / 2 + .5), 2 * (td + .6), tz - th - hip + 2, 'void', dy=2 * (sw + .4), shadow=False) if robe else None
    m.sphere((0, 0, tz), (2 * td, 2 * sw * .95, 2 * th + 1), 'void', shadow=False)
    m.sphere((ln, 0, hz), (2 * hr * .95,) * 3, 'void', shadow=False)
    for s in (-1, 1): m.cyl((0, s * (sw + .9 * k ** .5), tz - 1), 2.6 * k ** .5, 2 * th + 4, 'void', shadow=False)
    nproxy = len(m.prims)

    def add(f, *a, **kw): kw['shadow'] = False; return f(*a, **kw)
    if part in ('back', 'both'):
        if tier >= 1: cape(m, u, tier)
    if part == 'back':
        for p in m.prims[nproxy:]: p.shadow = False
        return m.prims, nproxy
    # ---------------- front pieces
    ez = sz + .2 * k
    ch_top = tz + th; ch_bot = tz - th
    if tier >= 1:
        # breastplate: tapering chest plate wrapping the torso (wider at the shoulders), centre ridge, belt with a small gold buckle
        add(m.cone, (td * .2, 0, tz + .3), 2 * td + 2.2 * k ** .5, 2 * th + .8, 1.12, 'steel', dy=2 * sw + .9 * k ** .5)
        add(m.cone, (td * .15, 0, ch_bot - t_(.4)), 2 * td + 1.8 * k ** .5, t_(1.8), .9, 'steel', dy=2 * sw * .98) if not robe else None
        add(m.cyl, (td * .1, 0, ch_bot - t_(.6)), 2 * td + 2.5 * k ** .5, t_(1.1), 'belt', dy=2 * sw)
        add(m.box, (td + 1.3 * k ** .5, 0, ch_bot - t_(.6)), (.6, 1.8 * k ** .6, t_(1.3)), 'goldb')
        add(m.box, (td + 1.0 * k ** .5, 0, tz + .4), (.5, .8 * k ** .5, 2 * th * .9), 'steel')
        for s in (-1, 1):   # epaulettes: steel plate, small gold fringe
            add(m.sphere, (0, s * (sw + .7 * k ** .5), ez), (4.8 * k, 5.4 * k, t_(2.2)), 'steel')
            for j in (-1, 0, 1): add(m.sphere, (j * 1.4 * k, s * (sw + 3.0 * k), ez - t_(1.2)), .7 * k ** .6, 'goldb')
        if robe:   # red mantle collar over the shoulders (visible from the front) + long red tabard over the robe
            add(m.cone, (ln * .5, 0, sz + t_(.5)), 2 * hr * 1.7, t_(1.8), .74, 'cape', dy=2 * sw * .8)
            zt = ch_bot - t_(1.0); zb = .8
            add(m.box, (td + .9 * k ** .5 + 1.0, 0, (zt + zb) / 2), (.7, 2 * sw * .62, zt - zb), 'cape', rot=(0, 6, 0))
    if tier >= 2:   # pauldrons: domed shoulder cop with overlapping lames, thin gold rim
        for s in (-1, 1):
            y = s * (sw + 1.2 * k ** .5)
            add(m.sphere, (0, y, sz - .1), (6.2 * k, 7.0 * k, t_(4.4)), 'steel')
            add(m.cone, (0, y + s * .3 * k, sz - t_(2.1)), 6.6 * k, t_(1.8), .86, 'steel', dy=7.4 * k)
            add(m.cone, (0, y + s * .6 * k, sz - t_(3.7)), 5.6 * k, t_(1.7), .86, 'steel', dy=6.4 * k)
            add(m.cyl, (0, y + s * .3 * k, sz - t_(2.9)), 6.5 * k, .3, 'goldb', dy=7.3 * k)
    if tier >= 3:   # hip plates / plated skirt, gorget collar, helm cap for bare skulls
        if not robe:
            add(m.cone, (0, 0, ch_bot - t_(2.6)), 2 * td + 3.4 * k ** .5, t_(3.0), .9, 'steel', dy=2 * sw + 1.4 * k ** .5)
            add(m.cone, (0, 0, ch_bot - t_(5.1)), 2 * td + 4.0 * k ** .5, t_(2.8), .92, 'steel', dy=2 * sw + 2.2 * k ** .5)
            add(m.cyl, (0, 0, ch_bot - t_(6.5)), 2 * td + 4.2 * k ** .5, .3, 'goldb', dy=2 * sw + 2.4 * k ** .5)
        else:      # plated skirt panels over the robe's hips
            for s in (-1, 0, 1):
                add(m.box, (td + .9 + 1.0, s * sw * .62, ch_bot - t_(2.6)), (.9, sw * .6, t_(3.8)), 'steel', rot=(s * 10, 6, 0))
        add(m.cone, (ln * .6, 0, sz + .6 * k ** .5), 2 * hr * 1.45, t_(2.2), .74, 'steel', dy=2 * sw * 1.0)
        if u['helm']:
            add(m.sphere, (ln, 0, hz + hr * .5), (2 * hr * 1.1, 2 * hr * 1.1, hr * 1.4), 'steel')
            add(m.cyl, (ln, 0, hz + hr * .0), 2 * hr * 1.12, hr * .4, 'steel')
            add(m.cyl, (ln, 0, hz + hr * .25), 2 * hr * 1.13, .3, 'goldb')
            add(m.box, (ln, 0, hz + hr * 1.2), (hr * 1.4, .8 * k ** .5, hr * .5), 'steel')
    if tier >= 1 and not robe:   # red tabard hanging from the belt (short at first, to the knees by MAJ)
        zt = ch_bot - t_(.9); zb = max(1.0, hip * (.55 if tier < 4 else .25))
        add(m.box, (td + .8 * k ** .5, 0, (zt + zb) / 2), (.7, 2 * sw * (.5 if tier < 4 else .56), zt - zb), 'cape', rot=(0, 2, 0))
        if tier >= 5: add(m.box, (td + 1.1 * k ** .5, 0, zb + .2), (.4, 2 * sw * .6, .35), 'goldb', rot=(0, 2, 0))
    if tier >= 4:   # tall red crest on helmed units, third lame
        if u['helm']:
            for i in range(4):
                add(m.box, (ln - hr * .6 + i * hr * .55, 0, hz + hr * 1.55 + (1 - abs(i - 1.5) / 1.5) * hr * .5), (hr * .62, 1.0 * k ** .5, hr * .85), 'cape', rot=(0, (i - 1.5) * -16, 0))
        for s in (-1, 1): add(m.cone, (0, s * (sw + 2.0 * k ** .5), sz - t_(5.1)), 5.0 * k, t_(1.6), .86, 'steel', dy=5.6 * k)
    if tier >= 5:   # full plate: spiked pauldrons, vambraces, back plate wrap, longer skirt
        for s in (-1, 1):
            add(m.pyramid, (0, s * (sw + 1.4 * k ** .5), sz + t_(1.8)), (2.4 * k, 2.4 * k, t_(3.8)), 'steel')
            add(m.cyl, (0, s * (sw + .9 * k ** .5), tz - th + t_(.6)), 3.5 * k, t_(4.4), 'steel')
            add(m.cyl, (0, s * (sw + .9 * k ** .5), tz - th + t_(2.9)), 3.8 * k, .3, 'goldb')
        add(m.cone, (-td * .35, 0, tz + .3), 2 * td + 2.2 * k ** .5, 2 * th + 1.0, 1.1, 'steel', dy=2 * sw + .5 * k ** .5)
        if not robe:
            for s in (-1, 1): add(m.box, (td * .5, s * sw * .5, ch_bot - t_(8.4)), (1.1, sw * .55, t_(3.8)), 'steel', rot=(0, 5, 0))
        else:
            for s in (-1, 1): add(m.box, (td + 2.1, s * sw * .85, ch_bot - t_(6.6)), (.9, sw * .55, t_(3.6)), 'steel', rot=(s * 12, 8, 0))
    if tier >= 6:   # ornate: gold medallion, shoulder chain, wider plate mantle, gold-banded crest
        add(m.cyl, (td + 1.5 * k ** .5, 0, tz + th * .4), 2.0 * k ** .6, .5, 'goldb', rot=(0, 90, 0))
        add(m.cyl, (td * .3, 0, sz - .5), .45 * k ** .5, 2 * sw + 1.0, 'goldb', rot=(90, 0, 0))
        add(m.cone, (ln * .6, 0, sz + t_(1.9)), 2 * hr * 1.9, t_(1.6), .66, 'steel', dy=2 * sw * 1.2)
        if u['helm']: add(m.cyl, (ln, 0, hz + hr * 1.15), 2 * hr * .7, .35, 'goldb', dy=.9 * k ** .5)
    if u.get('staff'): staff_prims(m, u, tier)
    return m.prims, nproxy


# ------------------------------------------------------------------ round-3 bare skeletons
# The minion bodies are now bare, thin, hunched skeletons (tools/baker/skeletons.py b_torso / b_head), so their officer
# layers are rebuilt bony: no breastplate (the ribcage stays readable), small dark pauldrons with gold rims, a thin red
# sash / loin tabard, a gold circlet on the skull, red capes from the shoulders; mages keep the pronounced staff.
BARE = {'warrior': (.8, .9), 'mage': (.5, .9), 'archer': (.6, .9), 'runner': (1.7, .82)}   # hunch, leg crouch
for _n, (_h, _c) in BARE.items():
    _u = UNITS[_n]; _sw = _u['sw'] * (.85 if _n != 'mage' else 5.0 / 5.0 * .85)
    _u.update(bare=1, bsw=_sw, btop=_u['sz'] * .97, bh=_h, bpel=_u['hip'] * _c + .3, bhr=_u['hr'] * .47)


def build_bare(u, tier, part):
    m = Model('off')
    sw, top, h, pel, hr = u['bsw'], u['btop'], u['bh'], u['bpel'], u['bhr']
    k = sw / 4.4; t_ = lambda x: x * k ** .7
    up = np.array([h, 0, top - pel]); up = up / np.linalg.norm(up)
    T = np.array([h, 0, top]); Hc = T + up * 2.0 + np.array([.35, 0, -.2])
    # thin bony proxy: spine, ribcage barrel, skull, pelvis
    m.cyl(tuple((T + np.array([0, 0, pel])) / 2), 1.2, top - pel, 'void', shadow=False)
    m.sphere(tuple(T - up * 3.0 + np.array([.4, 0, 0])), (3.0, 2 * sw * .9, 5.6), 'void', shadow=False)
    m.sphere(tuple(Hc), (2 * hr * 1.05,) * 3, 'void', shadow=False)
    m.sphere((0, 0, pel + .3), (2.0, 3.6, 1.5), 'void', shadow=False)
    nproxy = len(m.prims)

    def add(f, *a, **kw): kw['shadow'] = False; return f(*a, **kw)
    if part in ('back', 'both'):
        cu = dict(u, sw=sw * .9, sz=top - .2, td=1.6, rb=0, robe=0)
        cape(m, cu, tier)
    if part == 'back':
        for p in m.prims[nproxy:]: p.shadow = False
        return m.prims, nproxy
    shl = T + np.array([-.1, -sw, -.1]); shr = T + np.array([-.1, sw, -.1])
    def pauldron(sh, s, big):
        c = sh + np.array([0, s * .5, .4])
        add(m.sphere, tuple(c), (3.0 * big, 3.2 * big, 1.5 * big), 'steel')
        add(m.cyl, tuple(c + np.array([0, s * .2, -.5 * big])), 3.1 * big, .3, 'goldb', dy=3.3 * big)
        if tier >= 5: add(m.pyramid, tuple(c + np.array([0, s * .4, 1.2 * big])), (1.0, 1.0, 2.0 * big), 'steel')
    # tier 1: one pauldron (left), thin red sash across the ribs with a gold clasp
    pauldron(shl, -1, 1.0 + .08 * tier)
    if tier >= 2: pauldron(shr, 1, 1.0 + .08 * tier)
    a = shl + np.array([.9, .6, -.4]); b = np.array([.9 + h * .3, sw * .7, pel + 1.4])
    v = b - a; Lh, th, ph = _frame(v)
    add(m.box, tuple((a + b) / 2), (.45, .95, Lh), 'cape', rot=(0, th, ph))
    add(m.sphere, tuple(a + v * .12 + np.array([.3, 0, 0])), .55, 'goldb')
    # belt cord + narrow red loin tabard (longer with rank), gold hem from tier 5
    add(m.cyl, (0, 0, pel + .9), 4.0, .5, 'belt', dy=6.0)
    if not u.get('staff'):
        zt = pel + .7; zb = max(.8, pel - (2.2 if tier < 4 else 3.6))
        add(m.box, (1.9, 0, (zt + zb) / 2), (.45, 1.9, zt - zb), 'cape', rot=(0, 4, 0))
        if tier >= 5: add(m.box, (2.0, 0, zb + .15), (.35, 2.1, .3), 'goldb', rot=(0, 4, 0))
    else:   # mage: thin red mantle collar
        add(m.cone, tuple(T + np.array([.2, 0, .1])), 2 * sw * .75, .9, .8, 'cape', dy=2 * sw * 1.1)
        zt = pel + .7; zb = max(.8, pel - 3.0)
        add(m.box, (1.9, 0, (zt + zb) / 2), (.45, 1.6, zt - zb), 'cape', rot=(0, 4, 0))
    # tier 3+: gold circlet on the bare skull (trim only), points from tier 6
    if tier >= 3:
        cz = Hc + np.array([-.1, 0, hr * .35])
        for i in range(10):
            an = i * math.pi / 5
            add(m.sphere, tuple(cz + np.array([hr * 1.02 * math.cos(an), hr * 1.02 * math.sin(an), 0])), .32 + .03 * tier, 'goldb')
        if tier >= 6:
            for an in (-.6, 0, .6): add(m.pyramid, tuple(cz + np.array([hr * math.cos(an), hr * math.sin(an), .6])), (.6, .6, 1.3), 'goldb')
    if tier >= 4:   # short red plume of rag from the back of the skull
        add(m.box, tuple(Hc + np.array([-hr * 1.1, 0, -.2])), (.5, 1.2, 2.6), 'cape', rot=(0, -35, 0))
    if tier >= 6:   # gold medallion on the sash
        add(m.cyl, tuple(a + v * .45 + np.array([.4, 0, 0])), 1.0, .3, 'goldb', rot=(0, 90, 0))
    if u.get('staff'): staff_prims(m, u, tier)
    return m.prims, nproxy


def render(u, tier, part, d, quick=False):
    prims, npx = build(u, tier, part)
    heading = d * math.pi / 4
    cell = u['cell'] + 2 * PAD
    box = (-(u['ax'] + PAD) / P, -(u['ay'] + PAD) / P, cell, cell)
    rt, T = turret_world(prims, heading, (0, 0))
    SS = 2 if quick else 3
    flags = [(1 if p.visible else 0) | (2 if p.shadow else 0) for p in rt]
    G = trace(rt, box, P, SS, ao=(4 if quick else 8, 6.0), flags=flags, tex=[T] * len(rt), ground=False)
    img = shade(G, rt, {}, seed=0)
    pid = G[..., CH['PRIM']].astype(int); hit = G[..., CH['A']] > .5
    img[(pid < npx) | ~hit, 3] = 0
    return downsample(img, SS)


def blank(u): n = u['cell'] + 2 * PAD; return np.zeros((n, n, 4), np.uint8)


def job(a):
    name, tier, part, d, quick = a
    u = UNITS[name]
    # capes sit in front of the body only when the unit faces away from the camera; otherwise they are under it
    face_away = math.sin(d * math.pi / 4) < -.3
    if part == 'back' and face_away: return blank(u)
    if part == 'front' and face_away:
        return render(u, tier, 'both', d, quick)   # one scene: cape hangs over the back plate, under the pauldrons
    return render(u, tier, part, d, quick)


def tips(name):
    """pixel position (in body-cell coordinates) of the staff top for each tier and heading (runtime glow)."""
    u = UNITS[name]
    if not u.get('staff'): return None
    out = []
    for t in range(1, 7):
        row = []
        for d in range(8):
            h = d * math.pi / 4; z = staff_tip(u, t)
            sx, sy = rig.proj((u['staff'][0], u['staff'][1], z), h)
            row.append([round(u['ax'] + sx * P, 1), round(u['ay'] + sy * P, 1)])
        out.append(row)
    return out


def bake(name, quick=False):
    u = UNITS[name]; cell = u['cell'] + 2 * PAD
    jobs = [(name, t, part, d, quick) for t in range(1, 7) for part in ('front', 'back') for d in range(8)]
    with Pool(int(os.environ.get('BAKE_JOBS', os.cpu_count() or 4))) as p: cells = p.map(job, jobs, chunksize=2)
    A = np.stack(cells)
    al = A[..., 3] > 6
    ys, xs = np.where(al.any(0))
    x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    cw, ch = x1 - x0, y1 - y0
    sheet = np.zeros((12 * ch, 8 * cw, 4), np.uint8)
    for i, c in enumerate(A):
        t, rem = divmod(i, 16); part, d = divmod(rem, 8)
        r = t * 2 + part
        sheet[r * ch:(r + 1) * ch, d * cw:(d + 1) * cw] = c[y0:y1, x0:x1]
    Image.fromarray(sheet).save(os.path.join(OUT, name + '.webp'), 'WEBP', quality=90, method=5, alpha_quality=95)
    man = dict(w=int(cw), h=int(ch), ox=int(x0 - PAD), oy=int(y0 - PAD), cell=u['cell'])
    tp = tips(name)
    if tp: man['tip'] = tp
    return man


if __name__ == '__main__':
    baker.ensure_tracer()
    os.makedirs(OUT, exist_ok=True)
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    if '--preview' in sys.argv:
        i = sys.argv.index('--preview'); out = sys.argv[i + 1]; name = sys.argv[i + 2]; tiers = [int(x) for x in sys.argv[i + 3:] if x.isdigit()] or [1, 6]
        zoom = int(os.environ.get('ZOOM', 2)); dirs = [int(x) for x in os.environ.get('DIRS', '0,1,2,3,4,5,6,7').split(',')]
        u = UNITS[name]; cell = u['cell']; pc = cell + 2 * PAD
        body = Image.open('/workspace/necro-notes/officers/spr/%s.png' % ('hero' if name == 'hero' else 'm_' + name)).convert('RGBA')
        sheet = Image.new('RGBA', (pc * len(dirs), pc * len(tiers)), (50, 48, 56, 255))
        for ri, t in enumerate(tiers):
            for di, d in enumerate(dirs):
                tile = Image.new('RGBA', (pc, pc), (50, 48, 56, 255))
                bk = Image.fromarray(job((name, t, 'back', d, True))); fr = Image.fromarray(job((name, t, 'front', d, True)))
                tile.alpha_composite(bk)
                tile.alpha_composite(body.crop((6 * cell, d * cell, 7 * cell, (d + 1) * cell)), (PAD, PAD))
                tile.alpha_composite(fr)
                sheet.alpha_composite(tile, (di * pc, ri * pc))
        cx0, cx1, cy0, cy1 = [int(x) for x in os.environ.get('CROP', '0,%d,0,%d' % (pc, pc)).split(',')]
        tiles = Image.new('RGBA', ((cx1 - cx0) * len(dirs), (cy1 - cy0) * len(tiers)))
        for ri in range(len(tiers)):
            for di in range(len(dirs)): tiles.alpha_composite(sheet.crop((di * pc + cx0, ri * pc + cy0, di * pc + cx1, ri * pc + cy1)), (di * (cx1 - cx0), ri * (cy1 - cy0)))
        sheet = tiles
        sheet = sheet.resize((sheet.width * zoom, sheet.height * zoom), Image.LANCZOS); sheet.save(out); print('preview', out)
        sys.exit(0)
    names = args or list(UNITS)
    man = {}
    mp = os.path.join(OUT, 'manifest.json')
    if os.path.exists(mp): man = json.load(open(mp))
    for n in names:
        man[n] = bake(n, QUICK); print(n, {k: v for k, v in man[n].items() if k != 'tip'}, flush=True)
    json.dump(man, open(mp, 'w'), indent=1)
    open(os.path.join(OUT, 'manifest.js'), 'w').write('window.OFFICER_ART=' + json.dumps(man) + ';\n')
