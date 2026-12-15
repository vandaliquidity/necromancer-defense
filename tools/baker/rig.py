"""v5.8 rig + unit renderer: articulated primitive models rendered in 32 headings (bosses, siege machines).

Models are authored facing +x (east) with the feet / wheels on z=0, centred on the origin, in game px at the
unit's reference radius r0. `render_unit` rotates the whole model about the vertical axis (game atan2 heading,
0 = east, clockwise on screen), keeps the procedural textures glued to the model (tex = inverse rotation) and
ray-traces it with the shared sun, AO and baked contact shadow.
"""
import math, random
import numpy as np
from baker import Model, Prim, trace, downsample, screen_bounds, turret_world, C, SUN
from materials import shade, MATS, m_stone, m_iron, m_cloth, m_emit, fbm, sstep, mix, col
import bones

TAU = math.tau


# ------------------------------------------------------------------ extra materials (registered, materials.py untouched)
def m_plate(ctx):
    """carved stone armour plates: big dressed blocks, dark, chipped edges."""
    return m_stone(ctx, '#696373', '#2a2631', 40, 26, .1)


def m_hide(ctx):
    n = len(ctx['P']); P = ctx['P']
    g = fbm(P * .35, 4, 141); w = fbm(P * np.array([1.4, 1.4, .3]), 3, 142)
    a = mix(col('#2a2629', n), col('#6a5c56', n), np.clip(.2 + .7 * g + .2 * (w - .5), 0, 1))
    vein = sstep(.48, .5, fbm(P * .5 + 3, 3, 143)) * sstep(.52, .5, fbm(P * .5 + 3, 3, 143))
    a = mix(a, col('#3a2a30', n), vein * .6)
    return a, None, None


def m_robe(ctx):
    a, e, c = m_cloth(ctx, '#3a3044')
    return a, e, c


def m_shroud(ctx):
    a, e, c = m_cloth(ctx, '#4a4a38')
    return a, e, c


def m_rot(ctx):
    """bloated rotting flesh: grey-green with sickly blotches."""
    n = len(ctx['P']); P = ctx['P']
    g = fbm(P * .4, 4, 151); b = sstep(.55, .75, fbm(P * .15 + 2, 3, 152))
    a = mix(col('#262a1e', n), col('#5a5e44', n), g)
    a = mix(a, col('#3d1f22', n), b * .6)
    return a, None, None


def m_whale(ctx):
    """dark grey-blue rotting blubber: slick, mottled, with bruised rot patches."""
    n = len(ctx['P']); P = ctx['P']
    g = fbm(P * .2, 4, 171); s = fbm(P * np.array([.7, .7, .22]), 3, 172)
    a = mix(col('#141c22', n), col('#3a4a55', n), np.clip(.12 + .72 * g + .16 * (s - .5), 0, 1))
    blotch = sstep(.6, .82, fbm(P * .11 + 4, 3, 173))
    a = mix(a, col('#2a1c1a', n), blotch * .55)
    slime = sstep(.68, .86, fbm(P * .38 + 1, 2, 174))
    a = mix(a, col('#243830', n), slime * .35)
    return a, None, None


def m_chitin(ctx):
    """leviathan shell: blue-black carved stone scutes."""
    return m_stone(ctx, '#5c6270', '#262a33', 16, 10, .1)


def m_fur(ctx):
    n = len(ctx['P']); P = ctx['P']
    g = fbm(P * np.array([2.2, 2.2, .5]), 3, 161)
    return mix(col('#120e0e', n), col('#3a2a24', n), g), None, None


for k, f in {'plate': m_plate, 'hide': m_hide, 'whale': m_whale, 'robe': m_robe, 'shroud': m_shroud, 'rot': m_rot, 'chitin': m_chitin, 'fur': m_fur,
             'hot': m_emit('#ffb05a', 4.2), 'core_p': m_emit('#9dff5a', 4.6), 'core_s': m_emit('#6affe6', 4.4),
             'core_e': m_emit('#ff7a2a', 4.6), 'core_f': m_emit('#9ad8ff', 4.4)}.items():
    MATS.setdefault(k, f)

GLOW = {'plague': 'core_p', 'soul': 'core_s', 'ember': 'core_e', 'frost': 'core_f'}
EYES = {'plague': 'ley', 'soul': 'soul', 'ember': 'ember', 'frost': 'frost'}


# ------------------------------------------------------------------ rig helpers
def V(*a): return np.array(a, float)


def ik2(H, F, L1, L2, bend):
    """two-bone IK: hip H, foot F, lengths, preferred bend direction -> knee position."""
    H = np.asarray(H, float); F = np.asarray(F, float); d = F - H; D = float(np.linalg.norm(d))
    D = min(max(D, 1e-3), (L1 + L2) * .999); u = (F - H) / max(np.linalg.norm(F - H), 1e-6)
    b = np.asarray(bend, float); b = b - u * (b @ u); nb = np.linalg.norm(b); b = b / nb if nb > 1e-6 else np.array([1, 0, 0])
    a = (L1 * L1 - L2 * L2 + D * D) / (2 * D); h = math.sqrt(max(L1 * L1 - a * a, 0))
    return H + u * a + b * h


def seg(m, a, b, d0, d1=None, mat='bone'):
    bones.limb(m, tuple(np.asarray(a, float)), tuple(np.asarray(b, float)), d0, d1, mat)


def ball(m, p, d, mat='bone'):
    if np.isscalar(d): d = (d, d, d)
    m.sphere(tuple(np.asarray(p, float)), d, mat)


def oriented_box(m, c, size, fwd, mat, roll=0):
    """box centred at c whose local x axis points along fwd."""
    f = np.asarray(fwd, float); L = np.linalg.norm(f); f = f / L
    yaw = math.degrees(math.atan2(f[1], f[0])); pitch = -math.degrees(math.asin(max(-1, min(1, f[2]))))
    m.box(tuple(np.asarray(c, float)), size, mat, rot=(roll, pitch, yaw))


class Plates:
    """armour plates that crack, tilt and fall away with the damage stage (deterministic per plate)."""

    def __init__(self, m, stage, seed):
        self.m, self.stage, self.R, self.i = m, stage, random.Random(seed), 0
        self.lost = (0, .3, .62)[stage]

    def add(self, pos, size, rot=(0, 0, 0), mat='plate', keep=False):
        self.i += 1; r = self.R.random(); j = (self.R.uniform(-1, 1), self.R.uniform(-1, 1), self.R.uniform(-1, 1))
        if not keep and r < self.lost: return False
        t = (8, 18)[self.stage - 1] if self.stage else 0
        rot = (rot[0] + j[0] * t, rot[1] + j[1] * t, rot[2] + j[2] * t * .5)
        self.m.box(pos, size, mat, rot=rot)
        return True


def crack_glow(m, stage, pts, mat, R, n=(0, 4, 9), L=(0, 5, 8)):
    """thin emissive fissures scattered over the given anchor points."""
    if not stage: return
    for i in range(n[stage]):
        p = np.asarray(pts[i % len(pts)], float) + V(R.uniform(-2, 2), R.uniform(-3, 3), R.uniform(-3, 3))
        m.box(tuple(p), (L[stage] * R.uniform(.6, 1.2), .9, .9), mat, rot=(R.uniform(0, 180), R.uniform(-50, 50), R.uniform(0, 180)))


def walk(ph, side):
    """gait helper: returns (forward offset -1..1, lift 0..1) for a leg with phase offset."""
    p = (ph + (0 if side > 0 else .5)) % 1.0
    return math.sin(p * TAU), max(0.0, math.cos(p * TAU))


# ------------------------------------------------------------------ transforms of whole prim lists
def xform(prims, Rot, pivot=(0, 0, 0), off=(0, 0, 0)):
    pv = np.asarray(pivot, float); o = np.asarray(off, float); out = []
    for p in prims:
        out.append(Prim(p.type, Rot @ (p.pos - pv) + pv + o, p.size, Rot @ p.R, p.mat, p.layer, p.k, p.tag, p.shadow, p.visible))
    return out


def rotx(deg):
    a = math.radians(deg); c, s = math.cos(a), math.sin(a)
    return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])


def roty(deg):
    a = math.radians(deg); c, s = math.cos(a), math.sin(a)
    return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])


def rotz(deg):
    a = math.radians(deg); c, s = math.cos(a), math.sin(a)
    return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])


def lowest(p):
    M = p.l2w(); zs = []
    for c in range(8):
        q = np.array([1 if c & 1 else -1, 1 if c & 2 else -1, 1 if c & 4 else -1, 1.0]); zs.append((M @ q)[2])
    return min(zs)


def ground_clamp(prims):
    for p in prims:
        z = lowest(p)
        if z < 0: p.pos = p.pos + np.array([0, 0, -z])
    return prims


def collapse(prims, frame, seed, reach):
    """death: 0 = buckling, 1 = toppled onto its face, 2 = broken apart into a heap of remains."""
    R = random.Random(seed)
    if frame == 0:
        out = xform(prims, roty(28), (reach * .2, 0, 0), (0, 0, -4))
        return ground_clamp(out)
    out = xform(prims, roty(84), (reach * .3, 0, 0))
    mz = min(lowest(p) for p in out)
    out = xform(out, np.eye(3), (0, 0, 0), (0, 0, -mz))
    if frame == 1: return out
    res = []
    cx = np.mean([p.pos[0] for p in out]); cy = np.mean([p.pos[1] for p in out])
    for p in out:
        d = p.pos[:2] - np.array([cx, cy]); dist = np.linalg.norm(d) + 1e-3
        push = (d / dist) * R.uniform(.1, .45) * min(dist, reach) + np.array([R.uniform(-4, 4), R.uniform(-4, 4)])
        Rj = rotz(R.uniform(-40, 40)) @ roty(R.uniform(-30, 30))
        q = Prim(p.type, np.array([p.pos[0] + push[0], p.pos[1] + push[1], p.pos[2] * R.uniform(.35, .7)]), p.size, Rj @ p.R,
                 'rubble' if (p.mat in ('plate',) and R.random() < .25) else p.mat, p.layer, p.k, p.tag, p.shadow, p.visible)
        if q.mat in ('core_p', 'core_s', 'core_e', 'core_f', 'eye', 'ley', 'soul', 'ember', 'frost', 'plague'):
            q.mat = 'hot' if R.random() < .35 else 'rubble'
        res.append(q)
    return ground_clamp(res)


# ------------------------------------------------------------------ rendering
def rotated(prims, heading):
    rt, T = turret_world(prims, heading, (0, 0))
    return rt, T


def bounds_for(models_headings):
    bs = []
    for prims, h in models_headings:
        rt, _ = rotated(prims, h); bs.append(screen_bounds(rt))
    return (min(b[0] for b in bs), max(b[1] for b in bs), min(b[2] for b in bs), max(b[3] for b in bs))


def box_for(b, P, pad=3):
    x0, x1, y0, y1 = b
    W = int(math.ceil((x1 - x0) * P)) + 2 * pad; H = int(math.ceil((y1 - y0) * P)) + 2 * pad
    return (x0 - pad / P, y0 - pad / P, W, H)


def render_unit(prims, heading, box, P, SS=3, ao=(8, 12.0), damage=0.0, seed=0, tint=None, extra=None):
    rt, T = rotated(prims, heading)
    flags = [(1 if p.visible else 0) | (2 if p.shadow else 0) for p in rt]
    G = trace(rt, box, P, SS, ao=ao, flags=flags, tex=[T] * len(rt))
    v = {'damage': damage}
    if tint is not None: v['tint'] = tint
    if extra: v.update(extra)
    if extra and extra.get('want_emit'):           # opt-in: also return the box-filtered emission image (linear)
        v['emit_buf'] = []; img = downsample(shade(G, rt, v, seed=seed), SS); E = v['emit_buf'][0]
        h, w = E.shape[0] // SS, E.shape[1] // SS
        return img, E.reshape(h, SS, w, SS, 3).mean((1, 3))
    return downsample(shade(G, rt, v, seed=seed), SS)


def render_static(prims, box, P, SS=3, ao=(10, 12.0), damage=0.0, seed=0):
    G = trace(prims, box, P, SS, ao=ao)
    return downsample(shade(G, prims, {'damage': damage}, seed=seed), SS)


def proj(p, heading=0.0):
    c, s = math.cos(heading), math.sin(heading)
    x, y, z = p
    return [round(c * x - s * y, 2), round(s * x + c * y - C * z, 2)]
