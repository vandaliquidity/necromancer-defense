"""Procedural materials + lighting for the baker (numpy, deterministic).

Every material is a function f(ctx) -> (albedo[n,3] linear, emissive[n,3], ao_boost[n]) where ctx holds
per-pixel texture-space position P (game px, stable while a turret rotates), texture normal N,
primitive-local coords L, primitive uv helpers and the variant flags (damage, snow ...).
"""
import numpy as np
from baker import lin, to_srgb, CH, SUN

# ------------------------------------------------------------------ noise
def _hash(ix, iy, iz, seed):
    h = (ix.astype(np.int64) * 73856093) ^ (iy.astype(np.int64) * 19349663) ^ (iz.astype(np.int64) * 83492791) ^ (seed * 2654435761)
    h = h & 0xffffffff
    h = ((h >> 16) ^ h) * 0x45d9f3b & 0xffffffff
    h = ((h >> 16) ^ h) * 0x45d9f3b & 0xffffffff
    h = (h >> 16) ^ h
    return (h & 0xffffff) / float(0xffffff)


def vnoise(p, seed=0):
    """3D value noise in [0,1]; p is (n,3)."""
    f = np.floor(p); t = p - f; i = f.astype(np.int64)
    t = t * t * (3 - 2 * t)
    out = 0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                w = (t[:, 0] if dx else 1 - t[:, 0]) * (t[:, 1] if dy else 1 - t[:, 1]) * (t[:, 2] if dz else 1 - t[:, 2])
                out = out + w * _hash(i[:, 0] + dx, i[:, 1] + dy, i[:, 2] + dz, seed)
    return out


def fbm(p, oct=4, seed=0, lac=2.03, gain=.5):
    a, s, n = 1.0, 0.0, 0.0
    for o in range(oct):
        n = n + a * vnoise(p, seed + o * 31); s += a; a *= gain; p = p * lac
    return n / s


def hash2(a, b, seed=0):
    return _hash(np.asarray(a), np.asarray(b), np.zeros_like(np.asarray(a)), seed)


def mix(a, b, t):
    t = np.asarray(t)[..., None] if np.ndim(t) == 1 else t
    return a * (1 - t) + b * t


def sstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t)


def col(h, n):
    return np.tile(lin(h), (n, 1))


# ------------------------------------------------------------------ uv helpers
def face_uv(ctx):
    """planar uv on the dominant axis of the texture normal: walls get (horizontal, z), tops get (x, y)."""
    P, N = ctx['P'], ctx['N']
    ax = np.abs(N)
    u = np.where(ax[:, 0] > ax[:, 1], P[:, 1], P[:, 0]); v = P[:, 2]
    top = ax[:, 2] > .7
    u = np.where(top, P[:, 0], u); v = np.where(top, P[:, 1], v)
    # cylinders / frustums: wrap around the axis
    cyl = ctx['cyl']
    if cyl.any():
        L = ctx['L']; ang = np.arctan2(L[:, 1], L[:, 0])
        side = cyl & (np.abs(ctx['N'][:, 2]) < .8)
        u = np.where(side, ang * ctx['rad'], u)
    return u, v, top


def bricks(u, v, bw=8.0, bh=4.0, mortar=.55, seed=0):
    row = np.floor(v / bh); uu = u / bw + .5 * (row % 2); col_ = np.floor(uu)
    fu = (uu - col_) * bw; fv = (v / bh - row) * bh
    edge = np.minimum(np.minimum(fu, bw - fu), np.minimum(fv, bh - fv))
    m = 1 - sstep(mortar * .4, mortar, edge)          # 1 in mortar
    jit = hash2(col_.astype(np.int64), row.astype(np.int64), seed)
    bevel = sstep(0, mortar * 2.2, edge)              # 0 at brick edge -> 1 inside
    return m, jit, bevel


# ------------------------------------------------------------------ materials
def m_stone(ctx, base='#4f4a52', dark='#27232a', bw=8.0, bh=4.2, moss=.35):
    n = len(ctx['P']); u, v, top = face_uv(ctx); P = ctx['P']
    mo, jit, bev = bricks(u, v, bw, bh, .6, seed=ctx['seed'])
    g = fbm(P * .35, 4, 3)
    a = mix(col(dark, n), col(base, n), np.clip(.55 + .6 * (jit - .5) + .5 * (g - .5), 0, 1))
    warm = sstep(.45, .75, fbm(P * .05 + 1.7, 3, 4))
    a = mix(a, a * np.array([1.18, 1.0, .82]), warm * .8)
    a = a * (0.82 + .18 * bev)[:, None]
    a = mix(a, col('#141118', n), mo * .85)
    # moss / grime gathering low and in crevices
    m = fbm(P * .18 + 7, 3, 9)
    lowz = sstep(26, 0, P[:, 2])
    mossm = sstep(.62 - moss * lowz * .5, .78, m + .25 * mo + .2 * lowz) * moss
    a = mix(a, col('#2f3a22', n), mossm)
    grime = sstep(.35, .8, fbm(P * .08 + 3, 3, 5)) * .4 + lowz * .25
    a = a * (1 - grime * .45)[:, None]
    return a, None, mo * .5


def m_block(ctx, base='#57525a', dark='#2c2830'):
    return m_stone(ctx, base, dark, 15, 7.5, .25)


def m_dark_stone(ctx):
    return m_stone(ctx, '#3a3640', '#1c1a20', 9, 4.6, .3)


def m_bone(ctx, base='#cdc1a2', dark='#85755a'):
    """aged bone: ivory -> yellowed, with marrow-brown stains, hairline cracks, pitting and grime in the hollows."""
    n = len(ctx['P']); P = ctx['P']
    g = fbm(P * .5, 4, 11); s = fbm(P * np.array([.15, .15, 1.8]), 3, 12)
    age = sstep(.3, .75, fbm(P * .09 + 7, 3, 14))                       # yellowing by region
    ivory, yellow = col(base, n), col('#b9a06a', n)
    a = mix(ivory, yellow, age * .75)
    a = mix(col(dark, n), a, np.clip(.45 + .65 * g, 0, 1))
    a = a * (0.85 + .15 * s)[:, None]
    stain = sstep(.55, .8, fbm(P * .2 + 4, 3, 13)) * .55
    a = mix(a, col('#4a3d2c', n), stain)
    # hairline cracks (ridged noise) and small pits
    rid = np.abs(fbm(P * .7 + 20, 3, 15) - .5) * 2
    crack = sstep(.06, .0, rid) * .8
    a = a * (1 - crack)[:, None]
    pit = sstep(.78, .9, fbm(P * 2.2, 2, 16)) * .5
    a = a * (1 - pit)[:, None]
    # grime: darker towards the lower parts of the object and in noisy patches
    gr = sstep(.5, .85, fbm(P * .35 + 40, 3, 17)) * .5
    a = mix(a, col('#2c261e', n), gr * .55)
    return a, None, None


def m_iron(ctx, base='#3a3a40', rust='#6b3a1e'):
    n = len(ctx['P']); P = ctx['P']
    g = fbm(P * .45, 4, 21)
    a = mix(col('#1d1d22', n), col(base, n), g)
    r = sstep(.5, .7, fbm(P * .22 + 2, 4, 22))
    a = mix(a, col(rust, n) * (0.6 + .6 * fbm(P * 1.3, 2, 23))[:, None], r * .85)
    # rivets on bands
    u, v, top = face_uv(ctx)
    rv = (np.hypot((u % 5) - 2.5, (v % 5) - 2.5) < .7) & ~top
    a[rv] = a[rv] * 1.6 + .03
    return a, None, None


def m_wood(ctx):
    n = len(ctx['P']); P = ctx['P']; u, v, top = face_uv(ctx)
    plank = np.floor(u / 4.0); j = hash2(plank.astype(np.int64), np.zeros_like(plank, dtype=np.int64), 5)
    grain = fbm(np.stack([u * .3, v * 2.5, plank], 1), 3, 31)
    a = mix(col('#1f140e', n), col('#4a3222', n), np.clip(.3 + .5 * grain + .3 * (j - .5), 0, 1))
    gap = (u / 4.0 - plank) < .08
    a[gap] *= .35
    return a, None, None


def m_deck(ctx):
    """weathered dark planks for platforms."""
    a, e, c = m_wood(ctx)
    return a * np.array([.62, .6, .66]) * .8, e, c


def m_roof(ctx, base='#2b2f3d', dark='#16171f'):
    """slate shingles: rows of rounded tiles along texture z."""
    n = len(ctx['P']); P = ctx['P']; u, v, top = face_uv(ctx)
    uu = np.where(top, P[:, 0], u)
    row = np.floor(P[:, 2] / 3.0); off = .5 * (row % 2)
    t = uu / 4.0 + off; c_ = np.floor(t); fu = t - c_; fv = P[:, 2] / 3.0 - row
    edge = np.abs(fu - .5) * 2; shape = fv - (1 - np.sqrt(np.clip(1 - edge ** 2, 0, 1))) * .6
    m = sstep(.0, .15, shape)
    j = hash2(c_.astype(np.int64), row.astype(np.int64), 41)
    a = mix(col(dark, n), col(base, n), np.clip(.4 + .6 * j, 0, 1)) * (0.55 + .45 * m)[:, None]
    lich = sstep(.6, .8, fbm(P * .3, 3, 42)) * .35
    a = mix(a, col('#3d4a32', n), lich)
    return a, None, (1 - m) * .4


def m_cloth(ctx, base='#4a1420'):
    n = len(ctx['P']); P = ctx['P']
    g = fbm(P * np.array([.4, .4, .9]), 3, 51)
    a = col(base, n) * (0.55 + .7 * g)[:, None]
    return a, None, None


def m_gold(ctx):
    n = len(ctx['P']); g = fbm(ctx['P'] * .6, 3, 61)
    a = mix(col('#3b2a12', n), col('#a07a3a', n), g)
    return a, None, None


def m_emit(hexcol, strength=3.0, base='#202020', flicker=0):
    def f(ctx):
        n = len(ctx['P']); P = ctx['P']
        g = fbm(P * .5 + ctx['seed'], 3, 71)
        e = col(hexcol, n) * (strength * (.65 + .7 * g))[:, None]
        return col(base, n) * .2, e, None
    return f


def m_brew(ctx):
    """bubbling plague brew: dark green with glowing swirls and bubble rings."""
    n = len(ctx['P']); P = ctx['P']
    sw = fbm(P * np.array([.25, .25, .0]) + 3, 4, 77)
    bub = vnoise(P * np.array([.9, .9, 0]) + 9, 78)
    glow = sstep(.5, .75, sw) * 1.4 + sstep(.8, .9, bub) * 2.2
    e = np.tile(lin('#7dd630'), (n, 1)) * glow[:, None] * .9
    return col('#16240c', n), e, None


def m_flesh(ctx):
    n = len(ctx['P']); g = fbm(ctx['P'] * .6, 3, 81)
    return mix(col('#3a2a2a', n), col('#7a5a50', n), g), None, None


def m_rubble(ctx):
    n = len(ctx['P']); P = ctx['P']; g = fbm(P * .5, 4, 91); j = vnoise(P * .9, 92)
    a = mix(col('#26222a', n), col('#5d5866', n), np.clip(g * .8 + j * .4 - .1, 0, 1))
    return a, None, None


def m_soil(ctx):
    n = len(ctx['P']); g = fbm(ctx['P'] * .4, 4, 95)
    return mix(col('#1a1512', n), col('#3a2e24', n), g), None, None


def m_bark(ctx):
    """dead wood: grey-brown, long vertical ridges, pale cracked patches."""
    n = len(ctx['P']); P = ctx['P']
    r = fbm(P * np.array([1.6, 1.6, .22]), 3, 111); g = fbm(P * .4, 3, 112)
    a = mix(col('#120f0d', n), col('#3a3028', n), np.clip(.25 + .85 * r, 0, 1))
    a = mix(a, col('#574e42', n), sstep(.62, .8, g) * .5)
    return a, None, None


def m_straw(ctx):
    n = len(ctx['P']); P = ctx['P']; g = fbm(P * 1.1, 2, 121)
    return mix(col('#3a3320', n), col('#8a7a42', n), g), None, None


def m_mossy(ctx):
    a, e, c = m_stone(ctx, '#58545a', '#2c2930', 10, 6, .8)
    n = len(ctx['P']); P = ctx['P']
    mo = sstep(.5, .75, fbm(P * .22 + 9, 4, 131)) * .75
    return mix(a, col('#3d5128', n), mo), e, c


MATS = {
    'stone': m_stone, 'block': m_block, 'dstone': m_dark_stone, 'bone': m_bone, 'iron': m_iron, 'wood': m_wood,
    'roof': m_roof, 'deck': m_deck, 'cloth': lambda c: m_cloth(c, '#4a1420'), 'vcloth': lambda c: m_cloth(c, '#2e1a48'),
    'gold': m_gold, 'flesh': m_flesh, 'rubble': m_rubble, 'soil': m_soil,
    'ley': m_emit('#7dff4a', 3.2), 'soul': m_emit('#54ffd8', 3.0), 'violet': m_emit('#b067ff', 3.4),
    'frost': m_emit('#8fd0ff', 3.0), 'ember': m_emit('#ff8a2a', 3.5), 'gold_glow': m_emit('#ffd27a', 3.2),
    'eye': m_emit('#9dff6a', 5.0), 'void': lambda c: (col('#050407', len(c['P'])), None, None),
    'plague': m_emit('#9be33a', 2.0), 'brew': m_brew, 'bark': m_bark, 'straw': m_straw, 'mossy': m_mossy,
}
EMISSIVE = {'brew', 'ley', 'soul', 'violet', 'frost', 'ember', 'gold_glow', 'eye', 'plague'}

# ------------------------------------------------------------------ lighting
KEY = np.array([1.0, .92, .82]) * 2.5       # moon/sun key
AMB_SKY = np.array([.15, .14, .22])
AMB_GND = np.array([.07, .055, .05])
RIMS = [  # direction (toward light), colour
    (np.array([.9, -1.0, .45]), np.array([1.0, .52, .26]) * .55),     # ember rim, back-right
    (np.array([-1.0, -.8, .5]), np.array([.55, .42, 1.0]) * .5),      # arcane rim, back-left
    (np.array([0.0, 1.0, .25]), np.array([.45, .8, .55]) * .12),      # faint soul fill from camera
]
for d, _ in RIMS: d /= np.linalg.norm(d)


def shade(G, prims, variant=None, seed=0):
    """G-buffer -> straight-alpha linear RGBA float image (before downsample)."""
    variant = variant or {}
    H, W, _ = G.shape; out = np.zeros((H, W, 4), np.float32)
    A = G[..., CH['A']] > .5
    idx = np.nonzero(A.ravel())[0]
    flat = G.reshape(-1, G.shape[2])
    rgb = np.zeros((len(idx), 3)); emit = np.zeros((len(idx), 3)); cav = np.zeros(len(idx))
    pid = flat[idx, CH['PRIM']].astype(int)
    mats = np.array([prims[i].mat for i in range(len(prims))], dtype=object)
    pm = mats[pid]
    Pt = flat[idx][:, [CH['TX'], CH['TY'], CH['TZ']]].astype(np.float64)
    Nt = flat[idx][:, [CH['TNX'], CH['TNY'], CH['TNZ']]].astype(np.float64)
    Nw = flat[idx][:, [CH['NX'], CH['NY'], CH['NZ']]].astype(np.float64)
    L = flat[idx][:, [CH['LX'], CH['LY'], CH['LZ']]].astype(np.float64)
    is_cyl = np.array([p.type in (1, 3) for p in prims])[pid]
    rad = np.array([p.size[0] / 2 for p in prims])[pid]
    for m in set(pm):
        sel = pm == m
        ctx = dict(P=Pt[sel], N=Nt[sel], L=L[sel], cyl=is_cyl[sel], rad=rad[sel], seed=seed, variant=variant)
        a, e, c = MATS[m](ctx)
        rgb[sel] = a
        if e is not None: emit[sel] = e
        if c is not None: cav[sel] = c
    # damage: soot + cracks (texture space so it rotates with turrets)
    dmg = variant.get('damage', 0)
    if dmg:
        soot = sstep(.35, .65, fbm(Pt * .09 + 11, 4, 101)) * dmg
        crack = 1 - sstep(.0, .035, np.abs(fbm(Pt * .22 + 5, 4, 102) - .5))
        rgb = rgb * (1 - .85 * soot)[:, None] * .82
        rgb = rgb * (1 - .8 * crack * dmg)[:, None]
        emit = emit * (1 - .55 * dmg)
    if variant.get('snow'):
        up = sstep(.45, .8, Nw[:, 2]) * sstep(.35, .55, fbm(Pt * .3, 3, 111))
        rgb = mix(rgb, np.tile(lin('#d9dde8'), (len(rgb), 1)), up)
    sun = flat[idx, CH['SUN']].astype(np.float64); ao = flat[idx, CH['AO']].astype(np.float64)
    ao = np.clip(ao, 0, 1) * (1 - cav * .6)
    hemi = .5 + .5 * Nw[:, 2]
    light = (AMB_SKY[None] * hemi[:, None] + AMB_GND[None] * (1 - hemi)[:, None]) * (ao ** 1.3)[:, None] * 1.4
    light = light + KEY[None] * (sun * (.55 + .45 * ao))[:, None]
    for d, c in variant.get('rims', RIMS):
        light = light + c[None] * (np.clip(Nw @ d, 0, 1) ** 2.2 * (.4 + .6 * ao))[:, None]
    tint = variant.get('tint')
    col_ = rgb * light + emit
    if tint is not None: col_ = col_ * np.asarray(tint)[None]
    if variant.get('emit_buf') is not None:      # opt-in (Leviathan risen bake): hand back the emission image for post glow
        eb = np.zeros((H * W, 3), np.float32); eb[idx] = emit * (np.asarray(tint)[None] if tint is not None else 1); variant['emit_buf'].append(eb.reshape(H, W, 3))
    # filmic-ish tone curve, then sRGB
    col_ = col_ * 1.05; col_ = col_ / (1 + col_ * .55) * 1.25
    srgb = to_srgb(col_)
    o = out.reshape(-1, 4); o[idx, :3] = srgb; o[idx, 3] = 1
    # baked contact shadow on the ground (straight alpha, near-black violet)
    gi = np.nonzero(~A.ravel())[0]
    gsh = flat[gi, CH['GSH']]; gao = flat[gi, CH['GAO']]; rsh = flat[gi, CH['RSH']]
    sa = np.clip(np.maximum(gsh * .52, np.maximum(rsh * .45, (1 - gao) * .55)), 0, .62)
    o[gi, :3] = np.array([.02, .015, .03]); o[gi, 3] = sa
    return out
