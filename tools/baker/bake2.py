"""v5.8 "Siege & Sovereigns" baker: bosses, walls / gates / ramps and siege machines.

    python3 tools/baker/bake2.py                 # everything (~15-25 min on 8 cores)
    python3 tools/baker/bake2.py rotKing walls   # only these groups / bosses
    python3 tools/baker/bake2.py --quick ...     # fewer AO samples

Writes assets/baked2/*.webp and assets/baked2/manifest.js (window.BAKED2). Separate from assets/baked so the
building / fx bakes are untouched. Deterministic.
"""
import os, sys, json, math, time
from multiprocessing import Pool
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import baker
import rig

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'assets', 'baked2')
QUICK = '--quick' in sys.argv
NDIR = 32
WALK = 6
BRIGHT = (1.26, 1.22, 1.2)
MAXPX = 8192


def save(arr, path, q=88):
    Image.fromarray(arr).save(path, 'WEBP', quality=q, method=5, alpha_quality=92)


def grid(frames, nper, w, h):
    """pack frames (len = n_blocks * nper) row-major with as many columns (multiples of nper) as fit under MAXPX."""
    n = len(frames); k = 1
    while math.ceil(n / (nper * k)) * h > MAXPX and (k + 1) * nper * w <= MAXPX: k += 1
    cols = nper * k; rows = math.ceil(n / cols)
    S = np.zeros((rows * h, cols * w, 4), np.uint8)
    for i, f in enumerate(frames):
        r, c = divmod(i, cols); S[r * h:(r + 1) * h, c * w:(c + 1) * w] = f
    return S, cols, rows


def crop_box(sets, thr=6, pad=1):
    acc = None
    for fs in sets:
        for f in fs:
            a = f[..., 3] > thr
            acc = a if acc is None else (acc | a)
    ys, xs = np.nonzero(acc)
    H, W = acc.shape
    return int(max(0, xs.min() - pad)), int(max(0, ys.min() - pad)), int(min(W, xs.max() + 1 + pad)), int(min(H, ys.max() + 1 + pad))


# ====================================================================== bosses
_B = {}


def _boss_job(a):
    name, stage, d, col, box, P = a
    import bosses
    walk = WALK
    prims = bosses.build(name, col / walk, 0, stage).prims if col < walk else bosses.build(name, 0, 1, stage).prims
    kw = getattr(bosses, 'RENDER', {}).get(name, {})     # per-boss lighting/AO overrides (Leviathan: neutral steel, cleaner AO)
    return rig.render_unit(prims, d / NDIR * math.tau, box, P, 3, ao=kw.get('ao', (5 if QUICK else 9, 12.0)),
                           damage=(0, .45, .9)[stage], seed=stage, tint=kw.get('tint', BRIGHT), extra=kw.get('extra'))


def _ruin_prims(name, fr):
    import bosses
    custom = getattr(bosses, 'ruin', None)
    if custom is not None:
        p = custom(name, fr)
        if p is not None:
            return p
    return rig.collapse(bosses.build(name, 0, 0, 2).prims, fr, sum(map(ord, name)), 40)


def _ruin_job(a):
    name, d, fr, box, P = a
    import bosses
    kw = getattr(bosses, 'RENDER', {}).get(name, {})
    return rig.render_unit(_ruin_prims(name, fr), d / 8 * math.tau, box, P, 3, ao=kw.get('ao', (5 if QUICK else 9, 12.0)), damage=1.0, seed=9, tint=kw.get('tint', BRIGHT), extra=kw.get('extra_ruin', kw.get('extra')))


def bake_boss(name, pool):
    import bosses
    f, size, el, stride, P, disp = bosses.BOSSES[name]
    f = lambda ph, a, st: bosses.build(name, ph, a, st)
    t0 = time.time(); walk = WALK; nc = walk + 1
    samp = [(f(ph, a, st).prims, math.radians(h)) for st in (0, 2) for h in range(0, 360, 30) for ph, a in ((0, 0), (.25, 0), (.5, 0), (.75, 0), (0, 1))]
    bb = rig.bounds_for(samp); box = rig.box_for(bb, P)
    x0, y0, W, H = box
    meta = dict(P=P, w=W, h=H, ax=round(-x0 * P, 2), ay=round(-y0 * P, 2), nc=nc, walk=walk, dirs=NDIR, stages=3,
                r0=round(8.5 * size + 1.5, 2), stride=round(stride * disp, 1), el=el, files=[])
    # top of the silhouette above the feet (screen px at r0) for HP bars
    meta['top'] = round(-bb[2], 1)
    if getattr(bosses, 'ART', {}).get(name): meta['art'] = bosses.ART[name]   # native art pass: runtime overlays skip painted parts
    m0 = f(0, 0, 0)
    meta['pts'] = {k: [round(float(v), 2) for v in p] for k, (p, _) in m0.points.items()}
    allf = []
    for st in range(3):
        jobs = [(name, st, d, c, box, P) for d in range(NDIR) for c in range(nc)]
        allf.append(pool.map(_boss_job, jobs, chunksize=4))
    # crop every frame to the union of what was actually drawn (prim bounds are conservative)
    cx0, cy0, cx1, cy1 = crop_box(allf)
    W, H = cx1 - cx0, cy1 - cy0
    meta.update(w=W, h=H, ax=round(meta['ax'] - cx0, 2), ay=round(meta['ay'] - cy0, 2))
    for st in range(3):
        frames = [f[cy0:cy1, cx0:cx1] for f in allf[st]]
        S, cols, rows = grid(frames, nc, W, H)
        fn = '%s_%d.webp' % (name, st); save(S, os.path.join(OUT, fn)); meta['files'].append(fn)
        meta['cols'] = cols; meta['rows'] = rows
    del allf
    # death / ruin: 8 headings x (buckle, toppled, broken heap)
    rs = []
    for fr in range(3):
        pr = _ruin_prims(name, fr)
        for d in range(0, 8, 2): rs.append((pr, d / 8 * math.tau))
    rb = rig.bounds_for(rs); rbox = rig.box_for(rb, P)
    rf = pool.map(_ruin_job, [(name, d, fr, rbox, P) for d in range(8) for fr in range(3)])
    cx0, cy0, cx1, cy1 = crop_box([rf])
    rf = [f[cy0:cy1, cx0:cx1] for f in rf]
    S, cols, rows = grid(rf, 3, cx1 - cx0, cy1 - cy0)
    fn = '%s_ruin.webp' % name; save(S, os.path.join(OUT, fn))
    meta['ruin'] = dict(file=fn, w=cx1 - cx0, h=cy1 - cy0, ax=round(-rbox[0] * P - cx0, 2), ay=round(-rbox[1] * P - cy0, 2), nc=3, cols=cols, dirs=8)
    hook = getattr(bosses, 'RENDER', {}).get(name, {}).get('bake_extra')   # opt-in extra sheets (Leviathan: risen form)
    if hook: hook(pool, meta, OUT, P)
    print('baked boss %-12s %6.1fs  cell %dx%d (%.1f MB decoded / stage)' % (name, time.time() - t0, meta['w'], meta['h'], meta['w'] * meta['h'] * 4 * NDIR * nc / 1e6), flush=True)
    return meta


def write_manifest(group, key, meta):
    """merge one entry into manifest.json / manifest.js right away (safe to interrupt, parallel groups don't clobber)."""
    mpath = os.path.join(OUT, 'manifest.json')
    man = json.load(open(mpath)) if os.path.exists(mpath) else {}
    for k in ('boss', 'wall', 'machine'): man.setdefault(k, {})
    if key is None: man[group] = meta
    else: man[group][key] = meta
    man['version'] = 1
    tmp = mpath + '.tmp'; json.dump(man, open(tmp, 'w'), indent=0, sort_keys=True); os.replace(tmp, mpath)
    with open(os.path.join(OUT, 'manifest.js.tmp'), 'w') as f:
        f.write('window.BAKED2=' + json.dumps(man, sort_keys=True, separators=(',', ':')) + ';\n')
    os.replace(os.path.join(OUT, 'manifest.js.tmp'), os.path.join(OUT, 'manifest.js'))


def main():
    os.makedirs(OUT, exist_ok=True)
    names = [a for a in sys.argv[1:] if not a.startswith('--')]
    baker.ensure_tracer()
    import bosses
    with Pool(int(os.environ.get('BAKE_JOBS', '8'))) as pool:
        for n in bosses.BOSSES:
            if not names or n in names or 'bosses' in names:
                write_manifest('boss', n, bake_boss(n, pool))
        if not names or 'walls' in names:
            import walls
            write_manifest('wall', None, walls.bake(pool, OUT))
        if not names or 'machines' in names:
            import machines
            write_manifest('machine', None, machines.bake(pool, OUT))


if __name__ == '__main__':
    main()
