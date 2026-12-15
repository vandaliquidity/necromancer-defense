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


def m_lsteel(ctx):
    """dark blue steel scales with lighter plate edges."""
    n = len(ctx['P']); P = ctx['P']; g = fbm(P * .35, 3, 501); e = fbm(P * np.array([.9, .9, .3]), 2, 502)
    return mix(col('#0c1119', n), col('#36475a', n), np.clip(.25 + .8 * g + .3 * (e - .5), 0, 1)), None, None


def m_lskull(ctx):
    n = len(ctx['P']); g = fbm(ctx['P'] * .4, 4, 503)
    return mix(col('#5d5a57', n), col('#c4bdb0', n), np.clip(.2 + .9 * g, 0, 1)), None, None


def m_lfin(ctx):
    n = len(ctx['P']); P = ctx['P']; g = fbm(P * np.array([.2, .9, .2]), 3, 504)
    return mix(col('#0e141d', n), col('#33485e', n), np.clip(.2 + .85 * g, 0, 1)), None, None


for k, f in {'lsteel': m_lsteel, 'lskull': m_lskull, 'lfin': m_lfin, 'lember': m_emit('#ff6a12', 2.1), 'leye': m_emit('#ff9a2a', 3.2),
             'lrib': lambda c: materials.m_bone(c, '#eadfc4', '#8c7c5e'), 'lhorn': lambda c: materials.m_bone(c, '#d8cfbd', '#6f6658')}.items():
    MATS[k] = f


def _unit(v):
    v = np.asarray(v, float); n = np.linalg.norm(v); return v / n if n > 1e-9 else v


def leviathan(ph, atk, stage, beached=None):
    m = Model('leviathan'); R = random.Random(9100 + stage * 7 + (0 if beached is None else 50 + beached))
    dead = beached is not None
    phw = .18 if dead else ph
    wave = .25 if dead else 1.0
    lift = 10 if atk and not dead else 0
    skip = (0.0, .12, .3)[stage] if not dead else .3
    # ---------------------------------------------------------------- spine stations (neck t=0 .. fluke root t=1)
    X0, L, n = 82.0, 168.0, 24
    def prof(t):
        keys = [(0, 17, 15, 27), (.1, 25, 19, 28), (.22, 25, 19, 27), (.36, 19, 16, 25), (.5, 13, 11, 22), (.66, 9.5, 8, 19), (.82, 6.5, 5.5, 17), (1, 4.2, 3.6, 16)]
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
        k0 = .78 if t < .38 else 1.0; k1 = .78 if t2 < .38 else 1.0
        bones.limb(m, tuple(p), tuple(p2), (w + h) * k0, (w2 + h2) * k1, 'lsteel')
    for i, (t, p, w, h) in enumerate(st):
        f, s, u = frame(i); yd = math.degrees(math.atan2(f[1], f[0]))
        k = .78 if t < .38 else 1.0
        ball(m, p, (w * 1.15 * k, w * 1.7 * k, h * 1.55), 'lsteel')
        if i == 0 or i == n: continue
        lost = R.random() < skip
        top = p + u * h * (.82 if t < .38 else .9)
        sz = 7.0 * (1 - t * .55)
        if not lost:
            m.box(tuple(top - f * .8 + u * -.4), (sz * 1.1, w * 1.45 * k, 1.4), 'lember', rot=(0, 0, yd))           # ember seam under the plate
            for sd in (1, -1):                                                                                   # chevron back plate
                m.box(tuple(top + s * sd * w * .32 * k + u * .6), (sz, w * .78 * k, 1.8), 'lsteel', rot=(sd * 14, 0, yd + sd * 30))
            if t < .75: m.cone(tuple(top + u * 2.4), 2.6 * (1 - t * .5), 4.5 * (1 - t * .4), .1, 'lskull')    # dorsal spike
        if t > .36:                                                                                              # serrated tail edges
            for sd in (1, -1):
                if R.random() < skip: continue
                b0 = p + s * sd * w * 1.05
                seg(m, b0, b0 + s * sd * (3.0 + 2.5 * (1 - t)) - f * 2.6, 2.4 * (1 - t * .4), .3, 'lsteel')
        elif .12 < t:                                                                                            # flank scales under the ribs
            for sd in (1, -1):
                m.box(tuple(p + s * sd * w * .62 - u * h * .25), (5.5, 2.0, h * .9), 'lsteel', rot=(0, 0, yd + sd * 8))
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
            bones.chain(m, pts if not brk else pts[:4], 3.4 * (1 - t * .6), 2.2, 'lrib', joints=False)
    # ---------------------------------------------------------------- paired wing fins
    i_f = 3; t, p, w, h = st[i_f]; f, s, u = frame(i_f)
    flap = (math.sin(ph * TAU) * 7 if not dead else 0) + (9 if atk and not dead else 0)
    for sd in (1, -1):
        root = p + s * sd * w * .75 + u * h * .2
        rays = []
        for k in range(6):
            a = math.radians(18 + k * 13)
            ln = (58 - k * 4.2) * (1 if stage < 2 or k % 3 else .7)
            d = _unit(s * sd * math.cos(a) - f * math.sin(a))
            tip = root + d * ln + u * ((flap if not dead else 0) * (ln / 58) - (14 if dead else 0) + 2 - k * 1.2)
            if dead: tip[2] = max(1.0, tip[2])
            mid = root + (tip - root) * .5 + u * (2.5 if not dead else -2)
            rays.append((tip, mid))
            bones.chain(m, [root, mid, tip], 2.8, .5, 'lsteel', joints=False)
            if not dead and k < 5: seg(m, tip - d * 6, tip + d * 1.5, 2.6, .3, 'lember')                   # ember trailing tips
        for k in range(5):                                                                               # membrane between rays
            (ta, ma), (tb, mb) = rays[k], rays[k + 1]
            for q0, q1 in ((root, (ma + mb) / 2), ((ma + mb) / 2, (ta + tb) / 2)):
                c = (q0 + q1) / 2; dd = q1 - q0; L2 = np.linalg.norm(dd)
                if L2 < 1e-3: continue
                yd = math.degrees(math.atan2(dd[1], dd[0])); pd = -math.degrees(math.atan2(dd[2], math.hypot(dd[0], dd[1])))
                m.box(tuple(c), (L2 * 1.05, np.linalg.norm(ta - tb) * (.35 if q0 is root else .8) + 2, .9), 'lfin', rot=(0, pd, yd))
    # ---------------------------------------------------------------- fan fluke
    t, p, w, h = st[n]; f, s, u = frame(n)
    fl = math.sin(ph * TAU * 2) * 3 if not dead else 0
    prev = None
    for k in range(9):
        a = math.radians(-64 + k * 16)
        d = _unit(-f * math.cos(a) + s * math.sin(a))
        ln = 26 + 8 * math.cos(a * 1.4) + (R.uniform(-3, 2) if stage else 0)
        tip = p + d * ln + u * (fl * math.cos(a) - (3 if dead else 0)); tip[2] = max(1.0, tip[2])
        bones.chain(m, [p, p + (tip - p) * .5 + u * 1.2, tip], 2.6, .4, 'lsteel', joints=False)
        if prev is not None:
            c = (p + prev + tip) / 3; dd = (prev + tip) / 2 - p; L2 = np.linalg.norm(dd)
            yd = math.degrees(math.atan2(dd[1], dd[0]))
            m.box(tuple(p + dd * .55), (L2 * .95, np.linalg.norm(tip - prev) * .7 + 1.5, .8), 'lfin', rot=(0, 0, yd))
            if not dead and k % 2: seg(m, (prev + tip) / 2 - dd * .08, (prev + tip) / 2 + dd * .06, 2.0, .3, 'lember')
        prev = tip
    # ---------------------------------------------------------------- armoured skull with three horns
    t, p, w, h = st[0]; f, s, u = frame(0)
    yd = math.degrees(math.atan2(f[1], f[0]))
    eyem = 'void' if dead else 'leye'
    i0 = len(m.prims); org = p - f * 7 + V(0, 0, 2 + lift * .3)
    with m.group(tuple(org), rz=yd, ry=(-8 if atk and not dead else (6 if dead else 0))):
        m.sphere((10, 0, 4), (30, 25, 19), 'lskull')                               # cranium
        bones.limb(m, (16, 0, 4), (40, 0, 0), 19, 3.5, 'lskull')                    # tapering snout
        bones.limb(m, (12, 0, -4), (34, 0, -3.5), 14, 3, 'lsteel')                  # lower jaw
        m.box((22, 0, 12.5), (26, 2.4, 2.4), 'lhorn', rot=(0, 10, 0))               # midline ridge
        for sd in (1, -1):
            m.box((15, sd * 5.0, 11.5), (14, 5.0, 2.2), 'lskull', rot=(sd * -14, 6, sd * -8))   # brow plates
            m.sphere((20.0, sd * 9.6, 8.4), 6.0, 'void')                                    # socket
            m.sphere((21.4, sd * 10.2, 8.9), 4.2, eyem)                                     # eye
            for k in range(3):                                                              # spiky cheek fringe
                b0 = V(4 - k * 5, sd * 11.5, 1 - k)
                seg(m, b0, b0 + V(-7, sd * 6, -1 + k), 3.4, .3, 'lsteel')
            pts = bones.bez((4, sd * 9, 12), (-2, sd * 21, 22), (10, sd * 23, 38), 7)          # curved side horns
            bones.chain(m, pts, 5.0, .6, 'lhorn', joints=False)
        pts = bones.bez((10, 0, 14), (14, 0, 30), (27, 0, 41), 7)                             # long central horn
        bones.chain(m, pts, 5.4, .6, 'lhorn', joints=False)
        m.point('eye', (21.4, 0, 8.9))
    K = 1.3; org = np.array(org, float)
    for pr in m.prims[i0:]: pr.pos = org + (pr.pos - org) * K; pr.size = pr.size * K
    m.points['eye'] = (org + (m.points['eye'][0] - org) * K, m.points['eye'][1])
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
        row = [rig.render_unit(mm.prims, h / 32 * TAU, box, Pv, 3, ao=(5, 12.0), damage=(0, .45, .9, 1.0)[['h0', 'h1', 'h2', 'ruin0'].index(nm)], seed=1, tint=(1.26, 1.22, 1.2)) for h in heads]
        rows.append(np.concatenate(row, axis=1))
    S = np.concatenate(rows, axis=0)
    bg = np.zeros(S.shape[:2] + (3,), np.uint8); bg[:] = (22, 20, 24)
    a = S[..., 3:4] / 255.0
    from PIL import Image
    out = (S[..., :3] * a + bg * (1 - a)).astype(np.uint8); Image.fromarray(out).save(path); print('preview', path, out.shape, 'P', Pv)


if __name__ == '__main__':
    if '--preview' in sys.argv: preview(sys.argv[sys.argv.index('--preview') + 1])
