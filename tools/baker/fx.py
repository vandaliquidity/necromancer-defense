"""Effect sprites: lit volumetric-looking smoke puffs, fireballs, scorch decals, craters, bone piles and
building wrecks (rubble per footprint size). Packed into assets/baked/fx.webp with a layout in the manifest."""
import os, math, random
import numpy as np
from PIL import Image
from baker import Model, trace, downsample, screen_bounds, C, lin, to_srgb, CH, SUN
from materials import shade, fbm, vnoise, sstep
import models

VIEW = np.array([0, C, 1.0]); VIEW /= np.linalg.norm(VIEW)     # toward the camera
CELL = 128


def puff_model(seed, n=None, flat=True):
    R = random.Random(seed); m = Model('puff')
    n = n or R.randint(16, 22)
    m.sphere((0, 0, 12), (30, 26, 22), 'bone')
    for i in range(n):
        a = R.random() * math.tau; r = R.uniform(4, 17)
        s = R.uniform(9, 17) * (1.3 - r / 34)
        z = 12 + R.uniform(-4, 10) + (17 - r) * .35
        m.sphere((math.cos(a) * r, math.sin(a) * r * .85, z), (s, s * R.uniform(.85, 1.1), s * R.uniform(.8, 1.0)), 'bone')
    return m


def soften(out, r=2):
    """light box blur of premultiplied colour so neighbouring smoke lobes melt together."""
    a = out[..., 3:4]; pm = np.concatenate([out[..., :3] * a, a], -1)
    for ax in (0, 1):
        c = np.cumsum(np.pad(pm, [(r + 1, r) if i == ax else (0, 0) for i in range(3)], mode='edge'), axis=ax)
        pm = (np.take(c, range(2 * r + 1, c.shape[ax]), axis=ax) - np.take(c, range(0, c.shape[ax] - 2 * r - 1), axis=ax)) / (2 * r + 1)
    a2 = pm[..., 3:4]; rgb = np.where(a2 > 1e-6, pm[..., :3] / np.maximum(a2, 1e-6), 0)
    res = np.concatenate([rgb, out[..., 3:4]], -1)
    return res.astype(np.float32)


def blur_mask(A, sig):
    from PIL import ImageFilter
    im = Image.fromarray((A * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(sig))
    return np.asarray(im).astype(np.float64) / 255


def soft_alpha(A, seed, sig=5.0, lo=.38, hi=.7):
    """fluffy silhouette: blur the hard coverage and erode it with noise (no seams between spheres)."""
    from PIL import ImageFilter
    H, W = A.shape
    im = Image.fromarray((A * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(sig))
    b = np.asarray(im).astype(np.float64) / 255
    y, x = np.mgrid[0:H, 0:W]
    nz = fbm(np.stack([x.ravel() * .02, y.ravel() * .02, np.full(H * W, seed * 1.7)], 1), 4, seed).reshape(H, W)
    return sstep(lo, hi, b + .55 * (nz - .5)) * A


def _gb(G):
    A = G[..., CH['A']] > .5
    N = G[..., [CH['NX'], CH['NY'], CH['NZ']]]
    Pp = G[..., [CH['TX'], CH['TY'], CH['TZ']]].astype(np.float64)
    return A, N, Pp


def render_puff(seed, kind='smoke', frame=0):
    m = puff_model(seed)
    box = (-40, -58, CELL, CELL)   # game px window (P=1.6 -> 80px wide)
    P = CELL / 80.0
    G = trace(m.prims, box, P, 3, ao=(10, 18.0), ground=False)
    A, N, Pp = _gb(G)
    H, W = A.shape; out = np.zeros((H, W, 4), np.float32)
    idx = A.ravel(); n = N.reshape(-1, 3)[idx]; p = Pp.reshape(-1, 3)[idx]
    sun = G[..., CH['SUN']].ravel()[idx]; ao = G[..., CH['AO']].ravel()[idx]
    nz = fbm(p * .09 + seed, 4, 7)
    alpha = soft_alpha(A, seed).ravel()[idx]
    if kind == 'smoke':
        alb = np.array([.78, .77, .76]) * (0.85 + .3 * nz)[:, None]
        amb = np.array([.36, .36, .44])
        key = np.array([1.0, .96, .9]) * 1.25
    elif kind == 'soot':
        alb = np.array([.16, .145, .14]) * (0.8 + .4 * nz)[:, None]
        amb = np.array([.45, .42, .48]); key = np.array([1.0, .9, .8]) * 1.1
    else:   # ley (sickly green-grey necrotic smoke)
        alb = np.array([.42, .55, .38]) * (0.8 + .4 * nz)[:, None]
        amb = np.array([.3, .38, .3]); key = np.array([.9, 1, .85]) * 1.0
    light = amb[None] * (.35 + .65 * ao)[:, None] + key[None] * (sun * (.6 + .4 * ao))[:, None]
    c = alb * light
    c = c / (1 + c * .35) * 1.15
    o = out.reshape(-1, 4); o[idx, :3] = to_srgb(c); o[idx, 3] = alpha * (.92 if kind != 'soot' else .9)
    return downsample(soften(out, 3), 3)


def render_fire(seed, frame, nfr):
    k = frame / (nfr - 1)                      # 0 = birth, 1 = burnt out
    m = puff_model(seed + 100)
    for p in m.prims: p.size = p.size * (0.5 + .6 * k); p.pos = p.pos * (0.6 + .5 * k)
    box = (-40, -58, CELL, CELL); P = CELL / 80.0
    G = trace(m.prims, box, P, 3, ao=(6, 14.0), ground=False)
    A, N, Pp = _gb(G)
    H, W = A.shape; out = np.zeros((H, W, 4), np.float32)
    idx = A.ravel(); n = N.reshape(-1, 3)[idx]; p = Pp.reshape(-1, 3)[idx]
    facing = np.clip(n @ VIEW, 0, 1); nz = fbm(p * .12 + seed, 4, 9)
    sun = G[..., CH['SUN']].ravel()[idx]
    depth = blur_mask(A, 14).ravel()[idx]
    heat = np.clip(depth * .85 + .15 * facing + .8 * (nz - .5) + .1 * sun - k * .75, 0, 1)
    core = np.array([1.0, .74, .34]) * 2.0; mid = np.array([.95, .32, .05]) * 1.35; edge = np.array([.32, .05, .02]) * .9
    smoke = np.array([.06, .05, .05])
    c = np.where(heat[:, None] > .6, mid + (core - mid) * ((heat - .6) / .4)[:, None],
                 edge + (mid - edge) * (np.clip(heat / .6, 0, 1))[:, None])
    sm = sstep(.25, .0, heat) * (0.3 + .7 * k)          # charred smoky rim as it burns out
    c = c * (1 - sm)[:, None] + smoke[None] * sm[:, None]
    c = c / (1 + c * .45) * 1.3
    alpha = soft_alpha(A, seed + frame, 4.0).ravel()[idx] * (1 - .45 * k * k)
    o = out.reshape(-1, 4); o[idx, :3] = to_srgb(c); o[idx, 3] = alpha
    return downsample(soften(out, 2), 3)


def scorch(seed, S=CELL):
    R = np.random.RandomState(seed)
    y, x = np.mgrid[0:S, 0:S].astype(np.float64); cx = cy = S / 2
    dx, dy = (x - cx) / (S / 2), (y - cy) / (S / 2); r = np.hypot(dx, dy); a = np.arctan2(dy, dx)
    p = np.stack([x.ravel() * .06, y.ravel() * .06, np.full(S * S, seed * 1.0)], 1)
    n = fbm(p, 5, seed).reshape(S, S); n2 = fbm(p * 3, 3, seed + 5).reshape(S, S)
    rays = .5 + .5 * np.sin(a * R.randint(5, 9) + n * 6)
    edge = .62 + .25 * (n - .5) + .12 * rays
    al = sstep(edge, edge - .35, r) * (.75 + .25 * n2)
    col = np.stack([.05 + .05 * n2, .035 + .03 * n2, .03 + .02 * n2], -1)
    ash = sstep(.55, .75, n2) * sstep(.6, .2, r) * .5
    col = col + ash[..., None] * np.array([.18, .17, .16])
    emb = (sstep(.78, .9, n2) * sstep(.5, .1, r))[..., None] * np.array([.0, .0, .0])
    rgba = np.concatenate([np.clip(col + emb, 0, 1), np.clip(al, 0, 1)[..., None] * .92], -1)
    return (rgba * 255 + .5).astype(np.uint8)


def crater(seed, S=CELL):
    """heightfield bowl with raised lip, lit from the game sun; returns straight-alpha RGBA."""
    y, x = np.mgrid[0:S, 0:S].astype(np.float64); c = S / 2
    p = np.stack([x.ravel() * .07, y.ravel() * .07, np.full(S * S, seed * 1.0)], 1)
    n = fbm(p, 5, seed + 1).reshape(S, S)
    r = np.hypot(x - c, y - c) / (S / 2) * (1 + .18 * (n - .5))
    h = -np.exp(-(r / .38) ** 2) * 1.0 + .3 * np.exp(-((r - .5) / .1) ** 2) + .1 * (n - .5)
    gy, gx = np.gradient(h * S * .12)
    nrm = np.stack([-gx, -gy, np.ones_like(h)], -1); nrm /= np.linalg.norm(nrm, axis=-1, keepdims=True)
    sun2 = np.array([SUN[0], SUN[1] - C * SUN[2] * 0, SUN[2]]); sun2 /= np.linalg.norm(sun2)
    lam = np.clip(nrm @ sun2, 0, 1)
    base = np.stack([.07 + .04 * n, .055 + .03 * n, .045 + .025 * n], -1)
    dark = sstep(.5, .1, r)[..., None]
    col = base * (.25 + 1.0 * lam[..., None]) * (1 - .6 * dark)
    spray = sstep(.72, .8, fbm(p * 2.2, 2, seed + 3).reshape(S, S)) * sstep(1.0, .55, r)
    al = np.maximum(sstep(.8, .55, r), spray * .8)
    rgba = np.concatenate([to_srgb(np.clip(col, 0, 1)), al[..., None]], -1)
    return (np.clip(rgba, 0, 1) * 255 + .5).astype(np.uint8)


def bones_model(seed):
    R = random.Random(seed); m = Model('bones')
    for i in range(R.randint(5, 8)):
        a = R.random() * math.tau; r = R.uniform(0, 9)
        m.cyl((math.cos(a) * r, math.sin(a) * r, 1.2), 2.2, R.uniform(8, 13), 'bone', rot=(90, 0, R.uniform(0, 180)))
    models.skull(m, (R.uniform(-4, 4), R.uniform(-3, 3), 3.4), .8, R.uniform(0, 360), 'void')
    for i in range(3):
        a = R.random() * math.tau
        m.box((math.cos(a) * 10, math.sin(a) * 10, .5), (4, 3, 1), 'rubble', rot=(0, 0, R.uniform(0, 90)))
    return m


def wreck_model(size, seed):
    R = random.Random('wreck%d-%d' % (size, seed)); m = Model('wreck')
    S = size * 32; r = S * .42
    n = 10 + size * 12
    for i in range(n):
        a = R.random() * math.tau; d = r * math.sqrt(R.random())
        s = R.uniform(4, 8 + size * 2)
        hz = (1 - d / r) * size * 6
        mat = R.choice(['rubble', 'rubble', 'stone', 'block', 'dstone', 'rubble', 'wood', 'iron'])
        m.box((math.cos(a) * d, math.sin(a) * d, hz + s * .2), (s, s * R.uniform(.5, 1.2), s * R.uniform(.4, .8)), mat,
              rot=(R.uniform(-35, 35), R.uniform(-35, 35), R.uniform(0, 360)))
    for i in range(size + 1):   # broken column stubs
        a = R.random() * math.tau; d = r * R.uniform(.3, .8)
        m.cyl((math.cos(a) * d, math.sin(a) * d, 5 + size * 2), 7, 10 + size * 4 + R.uniform(0, 8), 'stone', rot=(R.uniform(-15, 15), R.uniform(-15, 15), 0))
    for i in range(size * 2):
        a = R.random() * math.tau; d = r * R.uniform(.2, 1.0)
        m.cyl((math.cos(a) * d, math.sin(a) * d, 1.2), 2.2, R.uniform(8, 14), 'bone', rot=(90, 0, R.uniform(0, 180)))
    return m


# ---------------------------------------------------------------- bone shots (catapult ammunition)
def shot_model(kind, theta, seed=0):
    """a skull or lashed bone bundle tumbling by theta degrees about the horizontal axis."""
    import bones
    m = Model('shot'); R = random.Random(seed)
    with m.group((0, 0, 0), rx=theta, ry=theta * .6, rz=25):
        if kind == 'skull':
            bones.skull(m, (0, 0, 0), 1.45, 0, 'eye')
        else:
            for i in range(5):
                a = i / 5 * math.tau + .4; r = 1.6
                bones.limb(m, (-7.5, math.cos(a) * r, math.sin(a) * r), (7.5, math.cos(a) * r * 1.1, math.sin(a) * r * 1.1), 2.4)
                for sx in (-8, 8):
                    for sg in (-1, 1): m.sphere((sx, math.cos(a) * r + sg * .8, math.sin(a) * r), 2.3, 'bone')
            for x in (-3, 3): m.cyl((x, 0, 0), 5.6, 1.4, 'iron', rot=(0, 90, 0))
    return m


def render_shot(kind, theta, seed=0):
    m = shot_model(kind, theta, seed)
    G = trace(m.prims, (-16, -18, 64, 64), 2.0, 3, ao=(8, 5.0), ground=False)
    return downsample(shade(G, m.prims), 3)


def chip_model(seed):
    R = random.Random(seed); m = Model('chip')
    k = seed % 4
    with m.group((0, 0, 0), rx=R.uniform(0, 360), ry=R.uniform(0, 360), rz=R.uniform(0, 360)):
        if k == 0: m.cone((0, 0, 0), 2.6, R.uniform(6, 9), .25, 'bone')
        elif k == 1: m.box((0, 0, 0), (R.uniform(3, 5), R.uniform(2, 3), R.uniform(.9, 1.4)), 'bone')
        elif k == 2: m.cyl((0, 0, 0), 2.0, R.uniform(4, 6), 'bone')
        else:
            m.sphere((0, 0, 0), (4, 3.4, 2.4), 'bone'); m.box((1.2, 0, -1), (2.4, 2.4, 1.2), 'bone')
    return m


def render_chip(seed):
    m = chip_model(seed)
    G = trace(m.prims, (-8, -9, 32, 32), 2.0, 3, ao=(6, 3.0), ground=False)
    return downsample(shade(G, m.prims), 3)


def shard_ground(seed, S=CELL):
    """ground mark of a bone-shot hit: pale dust ring, radial splinters, skull fragments."""
    R = random.Random(seed); m = Model('shards')
    for i in range(R.randint(10, 15)):
        a = R.random() * math.tau; r = R.uniform(5, 26); l = R.uniform(4, 9)
        q = a + R.uniform(-.5, .5)
        m.cone((math.cos(a) * r, math.sin(a) * r, 1.0), 2.2, l, .2, 'bone', rot=(0, 90, math.degrees(q)))
    for i in range(2):
        a = R.random() * math.tau; r = R.uniform(6, 18)
        m.sphere((math.cos(a) * r, math.sin(a) * r, 1.6), (5, 4.4, 3), 'bone')
    m.box((0, 0, .2), (3, 3, .4), 'rubble')
    G = trace(m.prims, (-32, -32, 128, 128), 2.0, 3, ao=(8, 5.0))
    bone = downsample(shade(G, m.prims), 3)
    y, x = np.mgrid[0:S, 0:S].astype(np.float64); r = np.hypot(x - S / 2, y - S / 2) / (S / 2)
    p = np.stack([x.ravel() * .09, y.ravel() * .09, np.full(S * S, seed * 1.0)], 1)
    n = fbm(p, 4, seed).reshape(S, S)
    dust = sstep(.95, .35, r) * (.55 + .6 * n) * .32
    dcol = np.stack([.62, .57, .5], -1)
    out = np.zeros((S, S, 4), np.float64); out[..., :3] = dcol; out[..., 3] = np.clip(dust, 0, 1)
    b = bone.astype(np.float64) / 255.0; a = b[..., 3:4]
    out[..., :3] = out[..., :3] * (1 - a) + b[..., :3] * a; out[..., 3] = np.maximum(out[..., 3], b[..., 3])
    return (np.clip(out, 0, 1) * 255 + .5).astype(np.uint8)


def ichor(seed, S=CELL):
    """dark green-black blood/ichor splat (Persistent battle decal)."""
    R = np.random.RandomState(seed)
    y, x = np.mgrid[0:S, 0:S].astype(np.float64); c = S / 2
    dx, dy = (x - c) / c, (y - c) / c; r = np.hypot(dx, dy); a = np.arctan2(dy, dx)
    p = np.stack([x.ravel() * .07, y.ravel() * .07, np.full(S * S, seed * 1.0)], 1)
    n = fbm(p, 5, seed).reshape(S, S)
    rays = .5 + .5 * np.sin(a * R.randint(6, 11) + n * 7)
    edge = .42 + .3 * (n - .5) + .2 * rays
    al = sstep(edge, edge - .12, r)
    drops = np.zeros_like(al)
    for _ in range(18):
        ang = R.rand() * 6.283; rr = R.uniform(.45, .92); cx, cy = np.cos(ang) * rr, np.sin(ang) * rr
        drops = np.maximum(drops, sstep(.075, .035, np.hypot(dx - cx, dy - cy)))
    al = np.maximum(al, drops) * .85
    sheen = sstep(.55, .85, n) * sstep(.6, .0, r)
    col = np.stack([.03 + .03 * sheen, .06 + .1 * sheen, .03 + .03 * sheen], -1)
    rgba = np.concatenate([to_srgb(np.clip(col, 0, 1)), np.clip(al, 0, 1)[..., None]], -1)
    return (np.clip(rgba, 0, 1) * 255 + .5).astype(np.uint8)


def bake_all(pool, OUT, P):
    items = []   # (key, array, extra)
    for i in range(6): items.append(('smoke', render_puff(11 + i, 'smoke')))
    for i in range(6): items.append(('soot', render_puff(31 + i, 'soot')))
    for i in range(4): items.append(('ley', render_puff(51 + i, 'ley')))
    for f in range(8): items.append(('fire', render_fire(7, f, 8)))
    for i in range(3): items.append(('scorch', scorch(71 + i)))
    for i in range(3): items.append(('crater', crater(81 + i)))
    for i in range(3):
        m = bones_model(91 + i); G = trace(m.prims, (-20, -20, 80, 80), 2.0, 3, ao=(10, 6.0))
        items.append(('bones', downsample(shade(G, m.prims), 3)))
    for f in range(16): items.append(('bskull', render_shot('skull', f * 22.5, 3)))
    for f in range(16): items.append(('bbundle', render_shot('bundle', f * 22.5, 4)))
    for i in range(8): items.append(('chip', render_chip(200 + i)))
    for i in range(3): items.append(('shards', shard_ground(300 + i)))
    for i in range(3): items.append(('ichor', ichor(400 + i)))
    import spells                      # v5.8.0 spell props: bone spikes, grasping hands, frost crystals
    items += spells.items()
    lay = {}
    cells = []
    for k, a in items:
        lay.setdefault(k, []).append(len(cells)); cells.append(a)
    # uniform grid of CELLxCELL (small items centred)
    cols = 8; rows = (len(cells) + cols - 1) // cols
    S = np.zeros((rows * CELL, cols * CELL, 4), np.uint8)
    for i, a in enumerate(cells):
        r, c = divmod(i, cols); h, w = a.shape[:2]; oy, ox = (CELL - h) // 2, (CELL - w) // 2
        S[r * CELL + oy:r * CELL + oy + h, c * CELL + ox:c * CELL + ox + w] = a
    Image.fromarray(S).save(os.path.join(OUT, 'fx.webp'), 'WEBP', quality=90, method=6, alpha_quality=95)
    # wrecks: per footprint size, 2 variants, building-scale (P) with anchor
    wk = {}
    for size in (1, 2, 3):
        ms = [wreck_model(size, v) for v in range(2)]
        bs = [screen_bounds(mm.prims) for mm in ms]
        x0 = min(b[0] for b in bs) - 2; x1 = max(b[1] for b in bs) + 2; y0 = min(b[2] for b in bs) - 2; y1 = max(b[3] for b in bs) + 2
        W = int(math.ceil((x1 - x0) * P)); H = int(math.ceil((y1 - y0) * P))
        fr = []
        for mm in ms:
            G = trace(mm.prims, (x0, y0, W, H), P, 3, ao=(10, 10.0))
            fr.append(downsample(shade(G, mm.prims, {'damage': 1}), 3))
        Image.fromarray(np.concatenate(fr, 1)).save(os.path.join(OUT, 'wreck%d.webp' % size), 'WEBP', quality=90, method=6, alpha_quality=95)
        wk[str(size)] = dict(w=W, h=H, ax=round(-x0 * P, 2), ay=round(-y0 * P, 2), n=2, P=P)
    print('baked fx (%d cells) + wrecks' % len(cells), flush=True)
    return dict(cell=CELL, cols=cols, lay=lay, wreck=wk)
