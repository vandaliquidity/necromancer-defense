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
    """v5: dark steel scales stay dark on the risen tail; the spectral light only seeps through in uneven patches between scales
    (the glow itself lives in the spine column, the fins and the baked smoke), so the tail is no longer an even mint wash."""
    a, _, _ = _gun(ctx, '#0b0e0e', '#1d2524', 521)
    P = ctx['P']; x = P[:, 0]
    k = np.clip((10 - x) / 120, 0, 1) ** 1.5
    patch = np.clip((fbm(P * .09, 2, 523) - .5) * 3.2, 0, 1) ** 2
    return a, MINT[None] * (k * (.03 + .2 * patch))[:, None], None


def m_lfin_r(ctx):
    n = len(ctx['P']); P = ctx['P']; g = np.clip((np.abs(P[:, 1]) - 26) / 46, 0, 1)
    a = mix(col('#121b19', n), col('#2c5549', n), np.clip(g * 1.2 + .15 * (fbm(P * .05, 1, 531) - .5), 0, 1))
    return a, MINT[None] * (.6 * g ** 1.4)[:, None], None


def m_lfluke_r(ctx):
    """v5 fan membrane: dark at the root, streaky spectral light building toward the torn tips."""
    n = len(ctx['P']); P = ctx['P']; g = np.clip((-P[:, 0] - 112) / 52, 0, 1)
    streak = fbm(P * np.array([.05, .3, .15]), 2, 541)
    return mix(col('#0a1412', n), col('#1f4a3e', n), g), MINT[None] * ((.02 + .95 * g ** 2.2) * (.45 + 1.1 * streak))[:, None], None


def m_lmem_r(ctx):
    """v5 wing membrane: thin dark teal skin, veined light rising toward the ragged outer edge."""
    n = len(ctx['P']); P = ctx['P']; g = np.clip((np.abs(P[:, 1]) - 26) / 62, 0, 1)
    vein = fbm(P * np.array([.25, .05, .25]), 2, 551)
    a = mix(col('#0a1110', n), col('#1d4339', n), np.clip(g * 1.1 + .2 * (vein - .5), 0, 1))
    return a, MINT[None] * ((.015 + .75 * g ** 2.4) * (.45 + 1.1 * vein))[:, None], None


def m_lrib_r(ctx):
    a, _, c = materials.m_bone(ctx, '#bdb59c', '#665c47')
    bleed = np.exp(-np.abs(ctx['P'][:, 1]) / 11.0)                   # green light from the spine core bleeding onto the ribs
    return mix(a, col('#6f8f7c', len(a)), .35 * bleed), MINT[None] * (.5 * bleed)[:, None], c


for k, f in {'lsteel_r': m_lsteel_r, 'lfin_r': m_lfin_r, 'lfluke_r': m_lfluke_r, 'lmem_r': m_lmem_r, 'lrib_r': m_lrib_r,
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
C_ = baker.C
HAZE = np.array([63, 214, 158]) / 255.0; HOT = np.array([190, 255, 232]) / 255.0


def _blur(E, sg):
    from scipy.ndimage import gaussian_filter
    return np.stack([gaussian_filter(E[..., i], sg) for i in range(3)], -1)


MEMBRANE = ('lmem_r', 'lfluke_r'); MEM_ALPHA = .5
SMOKE = np.array([52, 150, 112]) / 255.0; SMOKE_HOT = np.array([140, 236, 198]) / 255.0


def post_risen(img, E):
    """v5: only a tight light spill around the emissive parts (spine column, fin tips) - the broad blur haze is gone; the
    smoke trails (smoke_layer) carry the spectral atmosphere. Straight-alpha uint8 in and out."""
    Hz = _blur(E, 3.0) * 1.1 + _blur(E, 1.2) * .3
    inten = np.clip(Hz.max(-1) / .9, 0, 1)[..., None]
    hc = HAZE * (1 - inten) + HOT * inten * .55 + HAZE * inten * .45
    rgb = img[..., :3] / 255.0; a = img[..., 3:4] / 255.0
    ha = inten * .38
    A = ha + a * (1 - ha)
    out_rgb = (hc * ha + rgb * a * (1 - ha)) / np.maximum(A, 1e-6)
    body = a > .9
    out_rgb = np.where(body, np.clip(rgb + hc * inten ** 1.5 * .12, 0, 1), out_rgb)
    A = np.where(body, a, A)
    return np.concatenate([out_rgb, A], -1)


def smoke_layer(m, heading, box, P, c, shape):
    """v6 baked spectral smoke: a few long, thin, well-separated curling wisps (sharp-edged, translucent, fading at the tips) that peel
    off the tail and stream out of the fan. Every wisp is tapered to zero well before it reaches the render box edge and steers
    inward as it nears it, so nothing can be cut at the cell edge. Curl phase follows the walk cell so the wisps flow."""
    from scipy.ndimage import gaussian_filter
    H, W = shape; SS = 3; x0, y0 = box[0], box[1]
    ca, sa = math.cos(heading), math.sin(heading)
    def scr(q):
        wx = ca * q[0] - sa * q[1]; wy = sa * q[0] + ca * q[1]
        return np.array([(wx - x0) * P * SS, (wy - C_ * q[2] - y0) * P * SS])
    SIG = (.8 * SS, 1.25 * SS, 1.8 * SS)                                 # thin / medium / wide wisp cores (sharp edges, no fuzz)
    bufs = [np.zeros((H * SS, W * SS)) for _ in SIG]
    back = np.array([-ca, -sa]); perp = np.array([-back[1], back[0]])
    ph = (c / 6.0 if c < 6 else 0.0) * TAU
    root = scr(m.points['smroot'][0]); ctr = np.array([W * SS / 2.0, H * SS / 2.0])
    rng = np.random.RandomState(4242); step = .8 * SS
    MG = 7 * SS; FADE = 16 * SS                                          # hard keep-out margin and taper distance from the box edge
    def edge_dist(pt): return min(pt[0], W * SS - 1 - pt[0], pt[1], H * SS - 1 - pt[1])
    def splat(A, pt, wgt):
        x, y = pt; ix, iy = int(x), int(y)
        if 0 <= ix < A.shape[1] - 1 and 0 <= iy < A.shape[0] - 1:
            fx, fy = x - ix, y - iy
            A[iy, ix] += wgt * (1 - fx) * (1 - fy); A[iy, ix + 1] += wgt * fx * (1 - fy)
            A[iy + 1, ix] += wgt * (1 - fx) * fy; A[iy + 1, ix + 1] += wgt * fx * fy
    def stamp(pts, strength, seed, full=False):
        for pos, u_ in pts:
            ed = edge_dist(pos)
            env = (min(1.0, u_ / .08) * (1 - u_) ** 1.15 if not full else min(1.0, u_ / .1, (1 - u_) / .1)) * min(1.0, max(0.0, (ed - MG) / (FADE - MG)))
            wid = .35 + .65 * math.sin(math.pi * min(1.0, u_ * 1.25)) ** .8      # swells mid-wisp, thin at both ends
            b = 0 if wid < .5 else (1 if wid < .8 else 2)
            splat(bufs[b], pos, strength * env * (.75 + .25 * math.sin(u_ * 9 + seed)))
    def trace_wisp(q, d, Lpx, side, curl, seed):
        N = int(Lpx * SS / step); d = d / np.linalg.norm(d); pos = q.copy(); pts = []
        for k in range(N):
            u_ = k / N
            turn = side * (.012 + curl * u_ ** 2) + .05 * math.sin(k * .09 + seed + ph) * (1 - u_)    # drifting S-curve ending in a curl
            ed = edge_dist(pos)
            if ed < FADE:                                                  # near the cell edge: curl inward, toward the unit
                tc = ctr - pos; tc = tc / (np.linalg.norm(tc) + 1e-6)
                cr = d[0] * tc[1] - d[1] * tc[0]; turn += np.clip(cr, -1, 1) * .12 * (1 - ed / FADE)
            cs, sn = math.cos(turn), math.sin(turn); d = np.array([cs * d[0] - sn * d[1], sn * d[0] + cs * d[1]])
            pos = pos + d * step
            if edge_dist(pos) < MG: break
            pts.append((pos.copy(), u_))
        return pts
    # tail: thin wisps peeling off the flanks (v7: brighter and longer)
    for name in sorted(k for k in m.points if k.startswith('smt')):
        n_ = int(name[3:])
        if n_ < 10: continue
        q = scr(m.points[name][0]); sd = 1 if n_ % 8 == 4 else -1
        for L_, sd_, stg in ((rng.uniform(46, 70), sd, 1.2), (rng.uniform(34, 54), -sd, .9) if n_ in (14, 20) else (0, 0, 0)):
            if not L_: continue
            ang = rng.uniform(.55, 1.0); d = back * math.cos(ang) + perp * sd_ * math.sin(ang)
            stamp(trace_wisp(q, d, L_, sd_, .085, rng.uniform(0, TAU)), stg, 0.0)
    # fan (v7): a flowing sheet that starts AT the fan and wraps it. (a) rim arcs hugging the fan edge, (b) overlapping curls that
    # leave the rim tangentially and then sweep back, (c) curls rising from inside the membrane and spilling over the rim.
    fanp = [scr(m.points[k][0]) for k in sorted(k for k in m.points if k.startswith('smf'))]
    def outward(pt):
        v = pt - root; return v / (np.linalg.norm(v) + 1e-6)
    for off, stg in ((2.5 * SS, .75), (6.0 * SS, .45)):                 # three concentric rim wisps
        rim = []
        for a, b in zip(fanp, fanp[1:]):
            for t_ in np.linspace(0, 1, 9, endpoint=False):
                pt = a * (1 - t_) + b * t_; rim.append(pt + outward(pt) * off)
        rim.append(fanp[-1] + outward(fanp[-1]) * off)
        stamp([(pt, i_ / (len(rim) - 1)) for i_, pt in enumerate(rim)], stg, 1.0 + off, full=True)
    for k_, q in enumerate(fanp):
        o = outward(q); tg = np.array([-o[1], o[0]])
        for j_ in range(2):
            side = 1 if (k_ + j_) % 2 == 0 else -1
            d = o * .55 + tg * side * .8 + back * .35                       # leave the rim along it, then peel off
            start = q + o * rng.uniform(0, 2.5) * SS
            stamp(trace_wisp(start, d, rng.uniform(44, 88), side, .12, rng.uniform(0, TAU)), .8, 2.0)
    for k_ in (2, 5, 8):
        q = root + (fanp[k_] - root) * rng.uniform(.55, .75); o = outward(fanp[k_]); side = rng.choice([-1, 1])
        stamp(trace_wisp(q, o * .8 + back * .3, rng.uniform(46, 80), side, .1, rng.uniform(0, TAU)), .6, 3.0)
    D = np.zeros_like(bufs[0])
    for B, sg in zip(bufs, SIG): D += gaussian_filter(B, sg) * step * 2.5066 * sg
    D = D.reshape(H, SS, W, SS).mean((1, 3))
    D = (1 - np.exp(-D * 1.5)) ** 1.1                                  # soft saturation: overlaps build up without becoming a solid sheet
    yy, xx = np.mgrid[0:H, 0:W]; edge = np.clip((np.minimum(np.minimum(xx, W - 1 - xx), np.minimum(yy, H - 1 - yy)) - 2) / 5.0, 0, 1)
    return np.clip(D * edge, 0, 1)


def add_smoke(rgba, D):
    """smoke sits under the body (body occludes it) with a faint veil over the tail; colour deepens to a hot mint where dense."""
    rgb, a = rgba[..., :3], rgba[..., 3:4]; d = D[..., None]
    sc = SMOKE * (1 - d * .7) + SMOKE_HOT * d * .7
    sa = d * .8
    A = a + sa * (1 - a)
    out = (rgb * a + sc * sa * (1 - a)) / np.maximum(A, 1e-6)
    out = out + sc * d * .1 * a                                         # faint veil where it drifts over the body
    return (np.clip(np.concatenate([out, A], -1), 0, 1) * 255 + .5).astype(np.uint8)


def glow_frame(E, D=None):
    """additive pulse layer (drawn 'lighter' at runtime with a slow alpha pulse): colour = mint, alpha = glow intensity."""
    G = _blur(E, 2.5) * 1.8 + E * .6
    inten = np.clip(G.max(-1) / .8, 0, 1)
    if D is not None: inten = np.maximum(inten, D * .45)
    inten = inten[..., None]
    c = HAZE * (1 - inten * .5) + HOT * inten * .5
    return (np.clip(np.concatenate([c * (inten > 0), inten], -1), 0, 1) * 255 + .5).astype(np.uint8)


def _render(prims, d, box, P, st):
    return rig.render_unit(prims, d / 32 * TAU, box, P, 3, ao=RENDER['ao'], damage=(0, .45, .9)[st], seed=st,
                           tint=RENDER['tint'], extra=RISEN_EXTRA)


def _risen_job(a):
    st, d, c, box, P = a
    walk = 6
    m = leviathan(c / walk, 0, st, risen=True) if c < walk else leviathan(0, 1, st, risen=True)
    m.scale(1.28); prims = m.prims
    img, E = _render(prims, d, box, P, st)
    # see-through membranes: a second pass with the membranes hidden (same prim list/indices, so every other pixel matches),
    # then blend the membrane over what is behind it at MEM_ALPHA (premultiplied), emission likewise; its shadow is lighter too.
    hid = [baker.Prim(q.type, q.pos, q.size, q.R, q.mat, q.layer, q.k, q.tag, False, False) if q.mat in MEMBRANE else q for q in prims]
    img0, E0 = _render(hid, d, box, P, st)
    f1 = img.astype(float) / 255; f0 = img0.astype(float) / 255
    c1 = f1[..., :3] * f1[..., 3:4]; c0 = f0[..., :3] * f0[..., 3:4]
    A = f0[..., 3:4] + (f1[..., 3:4] - f0[..., 3:4]) * MEM_ALPHA
    C3 = c0 + (c1 - c0) * MEM_ALPHA
    mix_ = (np.clip(np.concatenate([C3 / np.maximum(A, 1e-6), A], -1), 0, 1) * 255 + .5).astype(np.uint8)
    E = E0 + (E - E0) * MEM_ALPHA
    D = smoke_layer(m, d / 32 * TAU, box, P, c, img.shape[:2])
    return add_smoke(post_risen(mix_, E), D), (glow_frame(E, D) if st == 0 else None)


def bake_risen(pool, meta, out, P):
    """risen Leviathan: its own 3-stage sheet set (spectral palette baked in) + one half-res glow sheet for the runtime pulse."""
    import bake2
    from PIL import Image
    samp = [(leviathan(ph, a_, st, risen=True).scale(1.28).prims, math.radians(h)) for st in (0, 2) for h in range(0, 360, 30)
            for ph, a_ in ((0, 0), (.25, 0), (.5, 0), (.75, 0), (0, 1))]
    bb = rig.bounds_for(samp); box = rig.box_for(bb, P, pad=10)         # v6: room for the long wisps; they are tapered to zero before the box edge
    x0, y0, W, H = box; nc = 7
    res = [pool.map(_risen_job, [(st, d, c, box, P) for d in range(32) for c in range(nc)], chunksize=4) for st in range(3)]
    cx0, cy0, cx1, cy1 = bake2.crop_box([[r[0] for r in rs] for rs in res], thr=1, pad=3)      # v6: crop at alpha>=2 + 3px, so cell edges are ~0 alpha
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


def _strip(m, a, b, wid, mat):
    dd = b - a; L2 = np.linalg.norm(dd)
    if L2 < 1.5: return
    yd = math.degrees(math.atan2(dd[1], dd[0])); pd = -math.degrees(math.atan2(dd[2], math.hypot(dd[0], dd[1])))
    m.box(tuple((a + b) * .5), (L2 + .6, wid, .7), mat, rot=(0, pd, yd))


def _membrane(m, root, tips, Rf, torn, mat, NQ, u, sag):
    """torn see-through membrane between finger rays: radial strips cut into inner/mid/outer pieces; outer pieces go missing or
    stop short at random, so the edge is ragged and the skin has rips. Composited translucent in _risen_job."""
    for k in range(len(tips) - 1):
        ta, tb = tips[k], tips[k + 1]; span = np.linalg.norm(tb - ta)
        for q in range(NQ):
            al = (q + .5) / NQ; tip = ta * (1 - al) + tb * al
            tip = tip - u * math.sin(al * math.pi) * sag
            frac = Rf.uniform(.7, 1.02) if Rf.random() < .55 else Rf.uniform(.4, .75)
            cuts = [0, .34, Rf.uniform(.55, .72), frac]
            for z in range(3):
                a0, a1 = cuts[z], cuts[z + 1]
                if a1 - a0 < .06: continue
                if z == 2 and Rf.random() < .18 + torn: continue                  # rip at the outer edge
                if z == 1 and Rf.random() < .07 + torn * .5: continue             # hole in the skin
                wid = span / NQ * (a0 + a1) * .5 * 1.3 + 1.0
                _strip(m, root + (tip - root) * a0, root + (tip - root) * a1, wid, mat)


def _risen_fins(m, roots, f, s, u, flap, Rf, torn, MS):
    """v5 risen wing fins: thin finger bones carrying tattered translucent membranes (no spined fans, no ember tips)."""
    for sd, root in zip((1, -1), roots):
        tips = []
        for k in range(6):
            a = math.radians(22 + k * 15)
            ln = (62 - k * 3.0) * Rf.uniform(.86, 1.08)
            d = _unit(s * sd * math.cos(a) - f * math.sin(a))
            tip = root + d * ln + u * (flap * (ln / 52) + 4 - k * 1.5)
            tips.append(tip)
            bones.chain(m, [root, root + (tip - root) * .5 + u * 3.0, tip], 2.4 if k == 0 else 1.6, .3, MS, joints=False)
        _membrane(m, root, tips, Rf, torn + .08, 'lmem_r', 7, u, 2.0)


def _risen_fluke(m, p, f, s, u, fl, R, MS):
    """v5 risen fan: a wide flowing fan of fine rays with a torn translucent membrane, tips lifting in a slow curl."""
    tips = []
    for k in range(11):
        a = math.radians(-75 + k * 15)
        d = _unit(-f * math.cos(a) + s * math.sin(a))
        ln = (40 + 14 * math.cos(a * 1.3)) * R.uniform(.8, 1.12)
        tip = p + d * ln + u * (fl * math.cos(a) + 3 * math.sin(k * 1.7)); tip[2] = max(1.0, tip[2])
        tips.append(tip)
        bones.chain(m, [p, p + (tip - p) * .5 + u * 1.2, tip], 1.5, .3, MS, joints=False)
        m.point('smf%02d' % k, tuple(tip))
    _membrane(m, p, tips, R, .12, 'lfluke_r', 4, u, .8)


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
    if risen and not dead:
        _risen_fins(m, [p + s * sd * w * .62 + u * h * .35 for sd in (1, -1)], f, s, u, flap, Rf, torn, MS)
    else:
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
    if risen and not dead:
        _risen_fluke(m, p, f, s, u, fl, R, MS)
    else:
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
        # smoke sources for the baked spectral trails: tail stations (drift off the flanks) and the fan
        for i in range(10, n + 1, 2): m.point('smt%02d' % i, tuple(st[i][1] + V(0, 0, st[i][3] * .5)))
        m.point('smroot', tuple(st[n][1]))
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
