"""One command re-bakes every sprite sheet:  python3 tools/baker/bake.py [names...] [--quick]

Writes assets/baked/<name>.webp (+ _t turret sheets, fx atlas) and assets/baked/manifest.js.
Deterministic: identical code gives identical pixels.
"""
import os, sys, json, math, time
from multiprocessing import Pool
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import baker
from baker import screen_bounds, turret_world, trace, downsample, C
from materials import shade
import models

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'assets', 'baked')
P = 2.0           # sprite pixels per game pixel
SS = 3            # supersampling per axis
NDIR = 32
TCOLS = 16          # turret sheets wrap at 16 columns (keeps sheets under 8192 px wide for GPUs)
QUICK = '--quick' in sys.argv


def split(m):
    base = [p for p in m.prims if p.layer != 'turret']; tur = [p for p in m.prims if p.layer == 'turret']
    return base, tur


def union(bs):
    return min(b[0] for b in bs), max(b[1] for b in bs), min(b[2] for b in bs), max(b[3] for b in bs)


def frame_box(b, pad=3):
    x0, x1, y0, y1 = b
    W = int(math.ceil((x1 - x0) * P)) + 2 * pad; H = int(math.ceil((y1 - y0) * P)) + 2 * pad
    return (x0 - pad / P, y0 - pad / P, W, H)


def job_base(args):
    name, lvl, dmg, box = args
    m = models.build(name, lvl, dmg); base, _ = split(m)
    G = trace(base, box, P, SS, ao=(6 if QUICK else 12, 14.0))
    img = shade(G, base, {'damage': dmg}, seed=lvl)
    return downsample(img, SS)


def job_turret(args):
    name, lvl, k, box = args
    m = models.build(name, lvl, 0); base, tur = split(m)
    a = k / NDIR * math.tau
    rt, T = turret_world(tur, a, (0, 0))
    prims = base + rt
    flags = [2] * len(base) + [1 | 2 | 4] * len(rt)
    tex = [None] * len(base) + [T] * len(rt)
    G = trace(prims, box, P, SS, ao=(6 if QUICK else 10, 12.0), flags=flags, tex=tex)
    img = shade(G, prims, {}, seed=lvl)
    return downsample(img, SS)


def sheet(frames, cols):
    h, w = frames[0].shape[:2]; rows = (len(frames) + cols - 1) // cols
    S = np.zeros((rows * h, cols * w, 4), np.uint8)
    for i, f in enumerate(frames):
        r, c = divmod(i, cols); S[r * h:(r + 1) * h, c * w:(c + 1) * w] = f
    return S


def save(arr, path):
    Image.fromarray(arr).save(path, 'WEBP', quality=90, method=6, alpha_quality=95)


def proj(p):
    return [round(float(p[0]), 2), round(float(p[1] - C * p[2]), 2)]


def bake_tower(name, pool):
    fn, nl, has_t = models.TOWERS[name]
    t0 = time.time()
    ms = [models.build(name, l, d) for l in range(nl) for d in (0, 1)]
    bb = union([screen_bounds(split(m)[0]) for m in ms])
    box = frame_box(bb)
    frames = pool.map(job_base, [(name, l, d, box) for l in range(nl) for d in (0, 1)])
    # sheet: columns = levels, rows = intact / damaged
    order = [frames[l * 2 + d] for d in (0, 1) for l in range(nl)]
    save(sheet(order, nl), os.path.join(OUT, name + '.webp'))
    x0, y0, W, H = box
    meta = dict(P=P, w=W, h=H, ax=round(-x0 * P, 2), ay=round(-y0 * P, 2), cols=nl, rows=2, lv=nl)
    pts = {}
    for l in range(nl):
        m = models.build(name, l, 0)
        for k, (pt, layer) in m.points.items():
            if layer == 'turret': pts.setdefault(k, []).append([round(float(v), 2) for v in pt])
            else: pts.setdefault(k, []).append(proj(pt))
    meta['pts'] = pts
    if has_t:
        tb = []
        for l in range(nl):
            base, tur = split(models.build(name, l, 0))
            for k in range(0, NDIR, 2):
                rt, _ = turret_world(tur, k / NDIR * math.tau, (0, 0)); tb.append(screen_bounds(rt))
        tbox = frame_box(union(tb), 4)
        tf = pool.map(job_turret, [(name, l, k, tbox) for l in range(nl) for k in range(NDIR)])
        save(sheet(tf, TCOLS), os.path.join(OUT, name + '_t.webp'))
        x0, y0, W, H = tbox
        meta['t'] = dict(w=W, h=H, ax=round(-x0 * P, 2), ay=round(-y0 * P, 2), cols=TCOLS, rows=(nl * NDIR + TCOLS - 1) // TCOLS, dirs=NDIR)
    print('baked %-10s %5.1fs' % (name, time.time() - t0), flush=True)
    return meta


def main():
    os.makedirs(OUT, exist_ok=True)
    names = [a for a in sys.argv[1:] if not a.startswith('--')]
    mpath = os.path.join(OUT, 'manifest.json')
    man = json.load(open(mpath)) if os.path.exists(mpath) else {}
    man.setdefault('bld', {})
    baker.ensure_tracer()
    with Pool(int(os.environ.get('BAKE_JOBS', '6'))) as pool:
        want_fx = not names or 'fx' in names
        for n in (names or list(models.TOWERS)):
            if n in models.TOWERS: man['bld'][n] = bake_tower(n, pool)
        if want_fx:
            import fx
            man['fx'] = fx.bake_all(pool, OUT, P)
        if not names or 'ground' in names:
            import ground
            man['ground'] = ground.bake_ground(pool, OUT)
    man['version'] = 1
    json.dump(man, open(mpath, 'w'), indent=0, sort_keys=True)
    with open(os.path.join(OUT, 'manifest.js'), 'w') as f:
        f.write('window.BAKED=' + json.dumps(man, sort_keys=True, separators=(',', ':')) + ';\n')


if __name__ == '__main__':
    main()
