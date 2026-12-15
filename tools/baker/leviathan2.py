"""v5.8.15 Leviathan art pass (Leviathan.png): an armoured skull with three horns, paired wing fins, an exposed ivory
ribcage, chevron dark-steel back plates with ember seams and a long articulated, serrated tail ending in a fan fluke.

Same contract as the old bosses.leviathan builder: leviathan(ph, atk, stage, beached=None) in pre-scale model units
(BOSSES display scale 1.28 is applied by bosses.build), +x forward, z up. The skull/eye/collar/spine sit where
soulmark.js expects them (eye ~(101, +-10, 31) pre-scale), so the runtime ownership marks still line up.
beached = 0/1/2 is the fallen pose used for the 8-heading ruin: eyes out, fins slack, then rolled and broken.

    python3 tools/baker/leviathan2.py --preview out.png      # stages 0/1/2 + ruin x headings 0/8/16/24 (no files written)
"""
import os, sys, math, random
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import baker, rig, bones, materials
from baker import Model
from rig import V, seg, ball
from materials import MATS, m_emit, fbm, mix, col

TAU = math.tau


def _gun(ctx, dark, mid, seed, rough=.12):
    """smooth deep gunmetal: near-neutral dark grey (target in game ~RGB 46,47,50) shaded with broad low-frequency gradients only.
    No high-frequency noise or glints: plate highlights come from the neutral silver rim light in RENDER (below)."""
    n = len(ctx['P']); P = ctx['P']
    g = fbm(P * .05, 2, seed)                     # broad plate-to-plate tone drift, wavelength ~20 px
    t = np.clip(.5 + (g - .5) * 1.6 + rough * (fbm(P * np.array([.03, .03, .12]), 1, seed + 3) - .5), 0, 1)
    return mix(col(dark, n), col(mid, n), t), None, None


def m_lsteel(ctx): return _gun(ctx, '#0e0f11', '#232427', 501)
def m_lfin(ctx): return _gun(ctx, '#0c0d0f', '#202124', 504)
def m_lsteel_f(ctx): return _gun(ctx, '#101011', '#212122', 511)                  # fallen: grey, desaturated, no ember
def m_lfin_f(ctx): return _gun(ctx, '#0e0e0f', '#1d1d1e', 514)


def m_lskull(ctx):
    """aged, dark bone-grey (the painting's skull is a worn grey-brown, not white)."""
    n = len(ctx['P']); g = fbm(ctx['P'] * .12, 3, 503)
    return mix(col('#1f1b18', n), col('#4e473e', n), np.clip(.25 + .8 * g, 0, 1)), None, None


def m_lskull_f(ctx):
    n = len(ctx['P']); g = fbm(ctx['P'] * .12, 3, 513)
    return mix(col('#171616', n), col('#3e3b37', n), np.clip(.25 + .8 * g, 0, 1)), None, None


# ---- risen (revived) palette, sampled from the risen panel of Leviathan.png: spine core ~(52,187,135) with a hot ~(193,252,237) centre,
# tail haze ~(63,157,119), fin membranes dark teal ~(46,73,68) brightening to ~(60,123,107) at the tips, ribs lit greenish ~(125,141,121).
from materials import sstep
MINT = col('#3fd69e', 1)[0]


def m_lsteel_r(ctx):
    a, _, _ = _gun(ctx, '#0c100f', '#1e2624', 521)
    x = ctx['P'][:, 0]
    k = .13 * np.clip((10 - x) / 120, 0, 1) ** 1.5                  # the tail takes on the spectral glow toward the fan
    return a, MINT[None] * k[:, None], None


def m_lfin_r(ctx):
    n = len(ctx['P']); P = ctx['P']; g = np.clip((np.abs(P[:, 1]) - 26) / 46, 0, 1)
    a = mix(col('#121b19', n), col('#2c5549', n), np.clip(g * 1.2 + .15 * (fbm(P * .05, 1, 531) - .5), 0, 1))
    return a, MINT[None] * (.6 * g ** 1.4)[:, None], None


def m_lfluke_r(ctx):
    n = len(ctx['P']); P = ctx['P']; g = np.clip((-P[:, 0] - 112) / 42, 0, 1)
    return mix(col('#10201c', n), col('#2a5c4d', n), g), MINT[None] * (.12 + .55 * g ** 1.5)[:, None], None


def m_lrib_r(ctx):
    a, _, c = materials.m_bone(ctx, '#bdb59c', '#665c47')
    bleed = np.exp(-np.abs(ctx['P'][:, 1]) / 11.0)                   # green light from the spine core bleeding onto the ribs
    return mix(a, col('#6f8f7c', len(a)), .35 * bleed), MINT[None] * (.5 * bleed)[:, None], c


for k, f in {'lsteel_r': m_lsteel_r, 'lfin_r': m_lfin_r, 'lfluke_r': m_lfluke_r, 'lrib_r': m_lrib_r,
             'lmint': m_emit('#3fe0a4', 1.8, base='#0c1210'), 'lspine': m_emit('#33c48c', 1.9, base='#0c1210'),
             'lcore': m_emit('#b4ffe2', 1.45, base='#0c1210'), 'leye_r': m_emit('#5cffc6', 3.0)}.items():
    MATS[k] = f


# Leviathan-only lighting for the baker: keeps the ember back-rim, swaps the violet/blue arcane rim for a neutral silver one,
# and uses more AO rays so the steel is clean instead of speckled.
def _n(v): v = np.array(v, float); return v / np.linalg.norm(v)
RENDER = dict(
    ao=(22, 12.0), tint=(1.24, 1.24, 1.24),
    extra=dict(rims=[(_n((.9, -1.0, .45)), np.array([1.0, .52, .26]) * .4),
                     (_n((-1.0, -.8, .5)), np.array([.82, .85, .9]) * .85),
                     (_n((0.0, 1.0, .25)), np.array([.6, .62, .65]) * .1)]))


for k, f in {'lsteel': m_lsteel, 'lfin': m_lfin, 'lsteel_f': m_lsteel_f, 'lfin_f': m_lfin_f, 'lskull': m_lskull, 'lskull_f': m_lskull_f,
             'lember': m_emit('#ff6a12', 2.1), 'leye': m_emit('#ff9a2a', 3.2), 'lemberdim': m_emit('#7a3a10', .35),
             'lrib': lambda c: materials.m_bone(c, '#cdc2a8', '#74664e'), 'lhorn': lambda c: materials.m_bone(c, '#6c665b', '#34302a'),
             'lrib_f': lambda c: materials.m_bone(c, '#6f6c63', '#37342e'), 'lhorn_f': lambda c: materials.m_bone(c, '#58554e', '#2c2a26')}.items():
    MATS[k] = f


# ---------------------------------------------------------------- risen sheets (opt-in bake hook from bake2.bake_boss)
RISEN_EXTRA = dict(RENDER['extra'], want_emit=True)
HAZE = np.array([63, 214, 158]) / 255.0; HOT = np.array([190, 255, 232]) / 255.0


def _blur(E, sg):
    from scipy.ndimage import gaussian_filter
    return np.stack([gaussian_filter(E[..., i], sg) for i in range(3)], -1)


def post_risen(img, E):
    """bake the spectral haze into the frame: a soft mint glow from the emissive parts, fading out with distance (gaussian falloff),
    laid over the ground/shadow pixels and added as light spill on the body. Straight-alpha uint8 in and out."""
    Hz = _blur(E, 4.5) * 1.6 + _blur(E, 1.6) * .4
    inten = np.clip(Hz.max(-1) / .9, 0, 1)[..., None]
    hc = HAZE * (1 - inten) + HOT * inten * .55 + HAZE * inten * .45
    rgb = img[..., :3] / 255.0; a = img[..., 3:4] / 255.0
    ha = inten * .55
    A = ha + a * (1 - ha)
    out_rgb = (hc * ha + rgb * a * (1 - ha)) / np.maximum(A, 1e-6)
    body = a > .9
    out_rgb = np.where(body, np.clip(rgb + hc * inten * .22, 0, 1), out_rgb)
    A = np.where(body, a, A)
    return (np.clip(np.concatenate([out_rgb, A], -1), 0, 1) * 255 + .5).astype(np.uint8)


def glow_frame(E):
    """additive pulse layer (drawn 'lighter' at runtime with a slow alpha pulse): colour = mint, alpha = glow intensity."""
    G = _blur(E, 2.5) * 1.8 + E * .6
    inten = np.clip(G.max(-1) / .8, 0, 1)[..., None]
    c = HAZE * (1 - inten * .5) + HOT * inten * .5
    return (np.clip(np.concatenate([c * (inten > 0), inten], -1), 0, 1) * 255 + .5).astype(np.uint8)


def _risen_job(a):
    st, d, c, box, P = a
    walk = 6
    m = leviathan(c / walk, 0, st, risen=True) if c < walk else leviathan(0, 1, st, risen=True)
    img, E = rig.render_unit(m.scale(1.28).prims, d / 32 * TAU, box, P, 3, ao=RENDER['ao'], damage=(0, .45, .9)[st], seed=st,
                             tint=RENDER['tint'], extra=RISEN_EXTRA)
    return post_risen(img, E), (glow_frame(E) if st == 0 else None)


def bake_risen(pool, meta, out, P):
    """risen Leviathan: its own 3-stage sheet set (spectral palette baked in) + one half-res glow sheet for the runtime pulse."""
    import bake2
    from PIL import Image
    samp = [(leviathan(ph, a_, st, risen=True).scale(1.28).prims, math.radians(h)) for st in (0, 2) for h in range(0, 360, 30)
            for ph, a_ in ((0, 0), (.25, 0), (.5, 0), (.75, 0), (0, 1))]
    bb = rig.bounds_for(samp); box = rig.box_for(bb, P, pad=14)
    x0, y0, W, H = box; nc = 7
    res = [pool.map(_risen_job, [(st, d, c, box, P) for d in range(32) for c in range(nc)], chunksize=4) for st in range(3)]
    cx0, cy0, cx1, cy1 = bake2.crop_box([[r[0] for r in rs] for rs in res])
    W, H = cx1 - cx0, cy1 - cy0
    R = dict(w=W, h=H, ax=round(-x0 * P - cx0, 2), ay=round(-y0 * P - cy0, 2), nc=nc, walk=6, dirs=32, el='soul', files=[])
    for st in range(3):
        S, cols, rows = bake2.grid([r[0][cy0:cy1, cx0:cx1] for r in res[st]], nc, W, H)
        fn = 'leviathan_risen_%d.webp' % st; bake2.save(S, os.path.join(out, fn)); R['files'].append(fn); R['cols'] = cols; R['rows'] = rows
    gw, gh = (W + 1) // 2, (H + 1) // 2
    gl = [np.array(Image.fromarray(r[1][cy0:cy1, cx0:cx1]).resize((gw, gh), Image.BOX)) for r in res[0]]
    S, cols, rows = bake2.grid(gl, nc, gw, gh)
    bake2.save(S, os.path.join(out, 'leviathan_risen_glow.webp'))
    R['glow'] = dict(file='leviathan_risen_glow.webp', w=gw, h=gh, cols=cols, rows=rows)
    meta['risen'] = R
    print('baked risen leviathan cell %dx%d (%.1f MB decoded / stage) + glow %dx%d (%.1f MB)' % (W, H, W * H * 4 * 32 * nc / 1e6, gw, gh, gw * gh * 4 * 32 * nc / 1e6), flush=True)


RENDER['bake_extra'] = bake_risen


def _unit(v):
    v = np.asarray(v, float); n = np.linalg.norm(v); return v / n if n > 1e-9 else v


def leviathan(ph, atk, stage, beached=None, risen=False):
    m = Model('leviathan'); R = random.Random(9100 + stage * 7 + (0 if beached is None else 50 + beached))
    dead = beached is not None
    MS, MF, MK, MH, MR, MEM = ('lsteel_f', 'lfin_f', 'lskull_f', 'lhorn_f', 'lrib_f', 'lemberdim') if dead else ('lsteel', 'lfin', 'lskull', 'lhorn', 'lrib', 'lember')
    if risen and not dead: MS, MF, MR, MEM = 'lsteel_r', 'lfin_r', 'lrib_r', 'lmint'
    MFF = 'lfluke_r' if risen and not dead else MF
    phw = .18 if dead else ph
    wave = .25 if dead else 1.0
    lift = 10 if atk and not dead else 0
    skip = (0.0, .12, .3)[stage] if not dead else .3
    # ---------------------------------------------------------------- spine stations (neck t=0 .. fluke root t=1)
    X0, L, n = 82.0, 168.0, 24
    def prof(t):
        keys = [(0, 20, 17, 27), (.1, 31, 23, 29), (.22, 32, 23, 28), (.36, 25, 19, 26), (.5, 17, 14, 23), (.66, 13, 10.5, 20), (.82, 9.5, 8, 18), (1, 6.2, 5.2, 16)]
        for i in range(len(keys) - 1):
            t0, w0, h0, z0 = keys[i]; t1, w1, h1, z1 = keys[i + 1]
            if t <= t1:
                u = (t - t0) / (t1 - t0); return w0 + (w1 - w0) * u, h0 + (h1 - h0) * u, z0 + (z1 - z0) * u
        return keys[-1][1:]
    def yaw(t): return math.sin((phw - t * 1.1) * TAU) * (1.5 + 34 * t * t) * wave
    def hv(t): return math.sin((phw * 2 - t * .8) * TAU) * (1.0 + 4.5 * t) * wave
    st = []
    for i in range(n + 1):
        t = i / n; w, h, zc = prof(t)
        z = zc + hv(t) + lift * max(0, 1 - t * 3)
        if dead: z = max(h * .8, z - 9 - t * 4)
        st.append((t, V(X0 - t * L, yaw(t), z), w, h))
    def frame(i):
        a = st[max(i - 1, 0)][1]; b = st[min(i + 1, n)][1]; f = _unit(a - b); f[2] *= .4; f = _unit(f)
        s = _unit(np.cross((0, 0, 1), f)); u = np.cross(f, s); return f, s, u
    # ---------------------------------------------------------------- hull (narrow under the ribs), plates, ember seams
    for i in range(n):
        t, p, w, h = st[i]; t2, p2, w2, h2 = st[i + 1]
        k0 = .82 if t < .38 else 1.0; k1 = .82 if t2 < .38 else 1.0
        bones.limb(m, tuple(p), tuple(p2), (w + h) * k0, (w2 + h2) * k1, MS)
    for i, (t, p, w, h) in enumerate(st):
        f, s, u = frame(i); yd = math.degrees(math.atan2(f[1], f[0]))
        k = .82 if t < .38 else 1.0
        ball(m, p, (w * 1.2 * k, w * 1.75 * k, h * 1.6), MS)
        if i == 0 or i == n: continue
        lost = R.random() < skip
        top = p + u * h * (.82 if t < .38 else .9)
        sz = 8.0 * (1 - t * .5)
        if not lost:
            m.box(tuple(top - f * .8 + u * -.4), (sz * 1.1, w * 1.45 * k, 1.4), MEM, rot=(0, 0, yd))           # ember seam under the plate
            for sd in (1, -1):                                                                                   # chevron back plate
                m.box(tuple(top + s * sd * w * .32 * k + u * .6), (sz, w * .78 * k, 1.8), MS, rot=(sd * 14, 0, yd + sd * 30))
            if t < .75: m.cone(tuple(top + u * 2.4), 3.0 * (1 - t * .5), 5.0 * (1 - t * .4), .1, MS)    # dorsal spike
        if t > .36:                                                                                              # serrated tail edges
            for sd in (1, -1):
                if R.random() < skip: continue
                b0 = p + s * sd * w * 1.05
                seg(m, b0, b0 + s * sd * (3.0 + 2.5 * (1 - t)) - f * 2.6, 2.4 * (1 - t * .4), .3, MS)
        elif .12 < t:                                                                                            # flank scales under the ribs
            for sd in (1, -1):
                m.box(tuple(p + s * sd * w * .62 - u * h * .25), (5.5, 2.0, h * .9), MS, rot=(0, 0, yd + sd * 8))
    # ---------------------------------------------------------------- exposed ivory ribcage (behind the fins)
    for i, (t, p, w, h) in enumerate(st):
        if not (.13 < t < .39): continue
        f, s, u = frame(i)
        for sd in (1, -1):
            if R.random() < skip * .8: continue
            brk = stage >= 2 and R.random() < .35
            a = p + u * h * .7 + s * sd * 2.0
            b = p + s * sd * w * 1.2 + u * h * .15 - f * 2.0
            c = p + s * sd * w * .95 - u * h * (.75 if not brk else .1) - f * 3.5
            pts = bones.bez(a, b, c, 6)
            bones.chain(m, pts if not brk else pts[:4], 3.4 * (1 - t * .6), 2.2, MR, joints=False)
    # ---------------------------------------------------------------- paired wing fins: spined rays, ragged torn membrane
    i_f = 3; t, p, w, h = st[i_f]; f, s, u = frame(i_f)
    flap = (math.sin(ph * TAU) * 7 if not dead else 0) + (9 if atk and not dead else 0)
    Rf = random.Random(777 + stage * 3 + (0 if beached is None else 40 + beached))
    torn = .4 if dead else (0.0, .12, .3)[stage]
    for sd in (1, -1):
        root = p + s * sd * w * .62 + u * h * .35
        rays = []
        NR = 7
        for k in range(NR):
            a = math.radians(14 + k * 11.5)
            ln = (50 - k * 3.2) * Rf.uniform(.86, 1.05) * (1 if stage < 2 or k % 3 else .72) * (.82 if dead else 1)
            d = _unit(s * sd * math.cos(a) - f * math.sin(a))
            tip = root + d * ln + u * ((flap if not dead else 0) * (ln / 52) - (13 if dead else 0) + 3 - k * 1.1)
            if dead: tip[2] = max(1.0, tip[2])
            mid = root + (tip - root) * .5 + u * (3.0 if not dead else -2)
            rays.append((tip, mid, ln))
            bones.chain(m, [root, mid, tip], 3.4 if k < 2 else 2.4, .5, MS, joints=False)
            if not dead: seg(m, tip - d * 5, tip + d * 2.0, 2.2, .3, MEM)                                    # ember-tipped spine
        for k in range(NR - 1):                                                                              # membrane panel between rays k, k+1
            if Rf.random() < torn: continue
            (ta, ma, la), (tb, mb, lb) = rays[k], rays[k + 1]
            for q in range(4):
                al = (q + .5) / 4
                tip = ta * (1 - al) + tb * al; edge = root + (tip - root) * Rf.uniform(.62, .96) * (1 if not dead else .85)
                dd = edge - root; L2 = np.linalg.norm(dd)
                if L2 < 3: continue
                yd = math.degrees(math.atan2(dd[1], dd[0])); pd = -math.degrees(math.atan2(dd[2], math.hypot(dd[0], dd[1])))
                m.box(tuple(root + dd * .5), (L2, max(3.0, L2 * .13), 1.0), MF, rot=(0, pd, yd))
                if q in (0, 3) and Rf.random() < .75:                                                             # little barbs along the torn edge
                    dn = _unit(dd); seg(m, edge - dn * 1.0, edge + dn * Rf.uniform(3, 6) + u * .5, 1.6, .25, MS)
    # ---------------------------------------------------------------- fan fluke
    t, p, w, h = st[n]; f, s, u = frame(n)
    fl = math.sin(ph * TAU * 2) * 3 if not dead else 0
    prev = None
    for k in range(9):
        a = math.radians(-64 + k * 16)
        d = _unit(-f * math.cos(a) + s * math.sin(a))
        ln = 26 + 8 * math.cos(a * 1.4) + (R.uniform(-3, 2) if stage else 0)
        tip = p + d * ln + u * (fl * math.cos(a) - (3 if dead else 0)); tip[2] = max(1.0, tip[2])
        bones.chain(m, [p, p + (tip - p) * .5 + u * 1.2, tip], 2.6, .4, MS, joints=False)
        if prev is not None:
            c = (p + prev + tip) / 3; dd = (prev + tip) / 2 - p; L2 = np.linalg.norm(dd)
            yd = math.degrees(math.atan2(dd[1], dd[0]))
            m.box(tuple(p + dd * .55), (L2 * .95, np.linalg.norm(tip - prev) * .7 + 1.5, .8), MFF, rot=(0, 0, yd))
            if not dead and k % 2: seg(m, (prev + tip) / 2 - dd * .08, (prev + tip) / 2 + dd * .06, 2.0, .3, MEM)
        prev = tip
    # ---------------------------------------------------------------- armoured skull with three horns
    t, p, w, h = st[0]; f, s, u = frame(0)
    yd = math.degrees(math.atan2(f[1], f[0]))
    eyem = 'void' if dead else ('leye_r' if risen else 'leye')
    i0 = len(m.prims); org = p - f * 7 + V(0, 0, 2 + lift * .3)
    with m.group(tuple(org), rz=yd, ry=(-8 if atk and not dead else (6 if dead else 0))):
        m.sphere((10, 0, 4), (30, 25, 19), MK)                               # cranium
        bones.limb(m, (16, 0, 4), (40, 0, 0), 19, 3.5, MK)                    # tapering snout
        bones.limb(m, (12, 0, -4), (34, 0, -3.5), 14, 3, MS)                  # lower jaw
        m.box((22, 0, 12.5), (26, 2.4, 2.4), MH, rot=(0, 10, 0))               # midline ridge
        for sd in (1, -1):
            m.box((15, sd * 5.0, 11.5), (14, 5.0, 2.2), MK, rot=(sd * -14, 6, sd * -8))   # brow plates
            m.sphere((20.0, sd * 9.6, 8.4), 6.0, 'void')                                    # socket
            m.sphere((21.4, sd * 10.2, 8.9), 4.2, eyem)                                     # eye
            for k in range(3):                                                              # spiky cheek fringe
                b0 = V(4 - k * 5, sd * 11.5, 1 - k)
                seg(m, b0, b0 + V(-7, sd * 6, -1 + k), 3.4, .3, MS)
            pts = bones.bez((4, sd * 9, 12), (-2, sd * 21, 22), (10, sd * 23, 38), 7)          # curved side horns
            bones.chain(m, pts, 5.0, .6, MH, joints=False)
        pts = bones.bez((10, 0, 14), (14, 0, 30), (27, 0, 41), 7)                             # long central horn
        bones.chain(m, pts, 5.4, .6, MH, joints=False)
        m.point('eye', (21.4, 0, 8.9))
    K = 1.3; org = np.array(org, float)
    for pr in m.prims[i0:]: pr.pos = org + (pr.pos - org) * K; pr.size = pr.size * K
    m.points['eye'] = (org + (m.points['eye'][0] - org) * K, m.points['eye'][1])
    if risen and not dead:
        # glowing spine core: vertebrae of spectral light down the whole back, hot centre, thinning toward the fan
        tops = []
        for i in range(1, n + 1):
            t, p, w, h = st[i]; f, s, u = frame(i)
            tops.append((t, p + u * (h * (.82 if t < .38 else .9) + 2.4), u))
        for (t0, a0, u0), (t1, a1, u1) in zip(tops, tops[1:]):        # one continuous column, not beads
            seg(m, a0, a1, 4.6 * (1 - t0 * .6), 4.6 * (1 - t1 * .6), 'lspine')
            seg(m, a0 + u0 * 1.4, a1 + u1 * 1.4, 2.2 * (1 - t0 * .6), 2.2 * (1 - t1 * .6), 'lcore')
        # broken gold collar behind the skull, with short hanging chains (Leviathan.png risen)
        t, p, w, h = st[2]; f, s, u = frame(2)
        yd = math.degrees(math.atan2(f[1], f[0])); rr = w * 1.08
        for a0, a1 in ((-160, -28), (24, 150)):
            for k in range(7):
                a = math.radians(a0 + (a1 - a0) * (k + .5) / 7)
                c = p + (s * math.cos(a) * rr * .95 + u * math.sin(a) * h * 1.05) + u * 2
                m.box(tuple(c), (4.6, 2 * math.pi * rr / 18, 2.6), 'gold', rot=(-math.degrees(a), 0, yd))
        for sd in (1, -1):
            for q in range(2):
                b0 = p + s * sd * rr * (.62 + .2 * q) + u * h * .5
                for j in range(4): m.sphere(tuple(b0 - u * (j * 2.6) - f * q), 1.6, 'iron')
    m.point('core', tuple(st[4][1] + V(0, 0, st[4][3] * .9)))
    if dead and beached:
        ang = (0, 38, 82)[beached]
        m.prims[:] = rig.ground_clamp(rig.xform(m.prims, rig.rotx(ang), (10, 0, 16), (0, 0, -(0, 6, 12)[beached])))
        if beached == 2:
            body = []
            for pr in m.prims:
                if pr.pos[0] < 20 and R.random() < .3:
                    body.extend(rig.xform([pr], rig.rotz(R.uniform(-14, 14)), tuple(pr.pos), (R.uniform(-3, 3), R.uniform(-3, 3), 0)))
                else: body.append(pr)
            m.prims[:] = rig.ground_clamp(body)
    return m


def preview(path, heads=(0, 8, 16, 24)):
    import bosses
    baker.ensure_tracer()
    f, size, el, stride, P, disp = bosses.BOSSES['leviathan']
    Pv = float(os.environ.get('PV', P))
    rows = []
    samp = []
    builds = [('h0', lambda: leviathan(0, 0, 0)), ('h1', lambda: leviathan(0, 0, 1)), ('h2', lambda: leviathan(0, 0, 2)), ('ruin0', lambda: leviathan(.18, 0, 2, beached=0))]
    ms = [(nm, b().scale(disp)) for nm, b in builds]
    bb = rig.bounds_for([(mm.prims, math.radians(h * 360 / 32)) for _, mm in ms for h in heads]); box = rig.box_for(bb, Pv)
    for nm, mm in ms:
        row = [rig.render_unit(mm.prims, h / 32 * TAU, box, Pv, 3, ao=RENDER['ao'], damage=(0, .45, .9, 1.0)[['h0', 'h1', 'h2', 'ruin0'].index(nm)], seed=1, tint=RENDER['tint'], extra=RENDER['extra']) for h in heads]
        rows.append(np.concatenate(row, axis=1))
    S = np.concatenate(rows, axis=0)
    bg = np.zeros(S.shape[:2] + (3,), np.uint8); bg[:] = (22, 20, 24)
    a = S[..., 3:4] / 255.0
    from PIL import Image
    out = (S[..., :3] * a + bg * (1 - a)).astype(np.uint8); Image.fromarray(out).save(path); print('preview', path, out.shape, 'P', Pv)


if __name__ == '__main__':
    if '--preview' in sys.argv: preview(sys.argv[sys.argv.index('--preview') + 1])
