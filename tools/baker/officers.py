"""v5.8.8 officer armour layers: gold epaulettes and heavier plate that grow with rank.

    python3 tools/baker/officers.py [unit ...] [--quick]      # bake assets/officers/<unit>.webp + manifest.js
    python3 tools/baker/officers.py --preview out.png unit [tier]   # overlay on the body sprite (needs /tmp/spr/*.png)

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
import materials
from materials import MATS, shade, m_cloth, m_emit, fbm, mix, col, sstep, CH
import rig

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'assets', 'officers')
QUICK = '--quick' in sys.argv
P = 2.2


# ------------------------------------------------------------------ materials
def m_steel(ctx):
    """dark blackened plate: blue-grey, faint hammered variance, a little wear."""
    n = len(ctx['P']); Pp = ctx['P']
    g = fbm(Pp * .5, 3, 301); w = sstep(.6, .8, fbm(Pp * .9 + 4, 3, 302))
    a = mix(col('#1b1b24', n), col('#4b4d5c', n), np.clip(.2 + .8 * g, 0, 1))
    return mix(a, col('#6d6f80', n), w * .4), None, None


def m_goldb(ctx):
    """bright worn gold: warm ramp, a touch of self-light so it still reads at 15 px."""
    n = len(ctx['P']); Pp = ctx['P']
    g = fbm(Pp * .7, 3, 311)
    a = mix(col('#3e2808', n), col('#b98a30', n), np.clip(.3 + .8 * g, 0, 1))
    return a, col('#ff9a20', n) * .02, None


def m_cape(ctx):
    n = len(ctx['P']); Pp = ctx['P']
    g = fbm(Pp * np.array([.5, .5, 1.1]), 3, 321)
    return col('#4a0f24', n) * (.55 + .8 * g)[:, None], None, None


for k, f in {'steel': m_steel, 'goldb': m_goldb, 'cape': m_cape}.items():
    MATS[k] = f


# ------------------------------------------------------------------ unit proportions (world units; 1 = 2.2 sprite px)
# cell, ax, ay = body sprite cell size and ground anchor; sz shoulder z, sw shoulder half width, tz chest centre z, th chest
# half height, td chest half depth, hz head centre z, hr head radius, lean = forward offset of head/shoulders, k = size boost
UNITS = {
    'warrior':  dict(cell=107, ax=53.0, ay=64.92, sz=21.5, sw=5.0, tz=17.0, th=4.6, td=3.2, hz=26.0, hr=3.6, lean=0.0, hip=11.0, k=1.0, hero=0),
    'mage':     dict(cell=106, ax=52.5, ay=63.1,  sz=21.5, sw=5.0, tz=17.0, th=4.8, td=3.4, hz=26.0, hr=3.5, lean=0.0, hip=9.0,  k=1.0, hero=0),
    'archer':   dict(cell=96,  ax=47.5, ay=58.1,  sz=19.5, sw=4.4, tz=15.5, th=4.2, td=3.0, hz=23.5, hr=3.3, lean=0.5, hip=10.0, k=1.0, hero=0),
    'runner':   dict(cell=96,  ax=47.5, ay=58.1,  sz=17.5, sw=4.2, tz=14.0, th=3.8, td=2.8, hz=21.0, hr=3.3, lean=2.0, hip=9.0,  k=1.0, hero=0),
    'hero':     dict(cell=155, ax=77.0, ay=91.57, sz=27.0, sw=6.6, tz=21.5, th=6.0, td=4.2, hz=33.0, hr=4.4, lean=0.0, hip=13.0, k=1.0, hero=1),
    'colossus': dict(cell=221, ax=110.0, ay=136.5, sz=29.0, sw=16.5, tz=21.0, th=8.5, td=10.0, hz=30.5, hr=8.0, lean=3.0, hip=14.0, k=2.2, hero=0),
}


def build(u, tier, part):
    """part 'proxy' (occluders only), 'front' or 'back' pieces for the tier.  Returns list of prims (proxy first)."""
    m = Model('off')
    k = u['k']; sz, sw, tz, th, td, hz, hr, ln = (u[x] for x in ('sz', 'sw', 'tz', 'th', 'td', 'hz', 'hr', 'lean'))
    # --- invisible proxy body (void), only there to hide the pieces on its far side
    m.sphere((0, 0, tz), (2 * td, 2 * sw * .95, 2 * th + 1), 'void', shadow=False)
    m.sphere((ln, 0, hz), (2 * hr * .95,) * 3, 'void', shadow=False)
    m.cyl((0, 0, u['hip'] / 2), 2 * sw * .75, u['hip'], 'void', shadow=False)
    for s in (-1, 1): m.cyl((0, s * (sw + .8), tz - 1), 2.6, 2 * th + 4, 'void', shadow=False)
    nproxy = len(m.prims)
    S = lambda *a, **kw: dict(shadow=False, **kw)
    cape_behind = part == 'back'
    def add(f, *a, **kw): kw['shadow'] = False; return f(*a, **kw)
    if part == 'front':
        # T1 gold epaulettes, breastplate with a gold ridge, gold gorget
        if tier >= 1:
            for s in (-1, 1):
                ez = sz + (2.4 if tier >= 2 else .5)
                add(m.cyl, (0, s * (sw + .8), ez), 5.2 * k, 1.4, 'goldb', rot=(s * -16, 0, 0), dy=4.4 * k)
                add(m.sphere, (0, s * (sw + 1.6), ez - .3), (3.0 * k, 3.0 * k, 1.8 * k), 'goldb')
                for j in (-1, 0, 1): add(m.sphere, (j * 1.7 * k, s * (sw + 2.8), ez - 1.6), 1.1 * k, 'goldb')
            add(m.sphere, (td * .35, 0, tz), (2 * td + 2.6, 2 * sw + .6, 2 * th + 1.4), 'steel')
            add(m.box, (td + 1.2, 0, tz), (.9, 1.3, 2 * th + .4), 'goldb')
            add(m.cyl, (ln * .6, 0, sz + 1.2), 2 * hr * 1.25, 1.6 * k, 'goldb', dy=2 * hr * 1.0)
        # T2 pauldrons: layered steel with a gold rim, epaulette rides on top
        if tier >= 2:
            for s in (-1, 1):
                add(m.sphere, (0, s * (sw + 1.4), sz - .6), (6.4 * k, 7.2 * k, 4.0 * k), 'steel')
                add(m.cyl, (0, s * (sw + 1.4), sz - 1.9), 7.0 * k, .8, 'goldb', dy=7.9 * k)
                add(m.sphere, (0, s * (sw + 2.0), sz - 3.2), (5.2 * k, 6.2 * k, 3.0 * k), 'steel')
                add(m.cyl, (0, s * (sw + 2.0), sz - 4.2), 6.0 * k, .7, 'goldb', dy=6.9 * k)
        # T3 faulds (hip plates), helm band + cap + small crest
        if tier >= 3:
            for j, y in enumerate((-sw * .62, 0, sw * .62)):
                add(m.box, (td + .6, y, tz - th - 1.6), (1.5, sw * .62, 3.8), 'steel', rot=(0, 8, 0))
                add(m.box, (td + 1.2, y, tz - th - 3.3), (1.6, sw * .66, .8), 'goldb', rot=(0, 8, 0))
            add(m.cyl, (ln, 0, hz + hr * .3), 2 * hr * 1.12, 1.0, 'goldb')
            add(m.sphere, (ln, 0, hz + hr * .75), (2 * hr * 1.08, 2 * hr * 1.08, hr * 1.1), 'steel')
            add(m.box, (ln, 0, hz + hr * 1.35), (hr * 1.8, .9, hr * .9 if tier < 4 else hr * 1.9), 'goldb')
        # T4 sash across the chest, taller crest
        if tier >= 4:
            add(m.box, (td + .9, 0, tz), (.9, 1.9 * k, 2 * th * 1.8), 'cape', rot=(38, 0, 0))
            add(m.box, (td + 1.3, 0, tz), (.5, .5, 2 * th * 1.8), 'goldb', rot=(38, 0, 0))
        # T5 heavy plate: gold filigree ribs, spiked pauldrons, gorget plates, bracers
        if tier >= 5:
            for j in range(3):
                zz = tz + th * (.55 - j * .5)
                add(m.box, (td + 1.4, 0, zz), (.6, 2 * sw * (.9 - j * .12), .7), 'goldb')
                for s in (-1, 1): add(m.box, (td + 1.5, s * sw * .45, zz - .6), (.5, .7, th * .55), 'goldb', rot=(s * 25, 0, 0))
            for s in (-1, 1):
                add(m.pyramid, (0, s * (sw + 2.2), sz + .6), (3.4 * k, 3.4 * k, 4.2 * k), 'goldb')
                add(m.cyl, (0, s * (sw + 1.0), tz - th + .5), 3.6 * k, 4.6 * k, 'steel')
                add(m.cyl, (0, s * (sw + 1.0), tz - th + 2.8), 3.9 * k, .8, 'goldb')
            add(m.sphere, (td * .3, 0, sz + 1.2), (2 * sw * 1.0, 2 * sw * 1.0, 3.2), 'steel')
            add(m.cyl, (ln, 0, hz - hr * .55), 2 * hr * 1.1, hr * .9, 'steel')
        # T6 colonel: gold mantle collar, three-fin crest, gold plated spikes on helm
        if tier >= 6:
            add(m.cyl, (ln * .5, 0, sz + 2.4), 2 * hr * 1.95, 1.1 * k, 'goldb', dy=2 * hr * 1.5)
            for j in (-1, 1): add(m.box, (ln, j * 1.7, hz + hr * 1.2), (hr * 1.6, .7, hr * 1.3), 'goldb', rot=(j * -22, 0, 0))
            add(m.pyramid, (ln + hr * .4, 0, hz + hr * 1.9), (hr * .8, hr * .8, hr * 1.6), 'goldb')
    else:
        if tier >= 4:
            L = 11 + (4 if tier >= 6 else 0) + (2 if tier >= 5 else 0)
            w = 2 * sw + (5 if tier >= 5 else 3)
            for j, yaw in ((0, 0), (-1, 14), (1, -14)):
                ww = w * (.52 if j == 0 else .3)
                add(m.box, (-td - 1.6 - abs(j) * .6, j * w * .38, sz - 1.0 - L / 2), (.9, ww, L - abs(j) * 1.5), 'cape', rot=(0, -7, j * -12))
            add(m.box, (-td - 2.4, 0, sz - 1.0 - L + .3), (.9, w + 1.6, .9 if tier < 6 else 1.5), 'goldb', rot=(0, -7, 0))
            add(m.box, (-td - 1.6, 0, sz - 1.4), (1.2, w + .4, .9), 'goldb')
    return m.prims, nproxy


def render(u, tier, part, d, quick=False):
    prims, npx = build(u, tier, part)
    heading = d * math.pi / 4
    cell = u['cell']
    box = (-u['ax'] / P, -u['ay'] / P, cell, cell)
    rt, T = turret_world(prims, heading, (0, 0))
    SS = 2 if quick else 3
    flags = [(1 if p.visible else 0) | (2 if p.shadow else 0) for p in rt]
    G = trace(rt, box, P, SS, ao=(4 if quick else 8, 6.0), flags=flags, tex=[T] * len(rt), ground=False)
    img = shade(G, rt, {}, seed=0)
    pid = G[..., CH['PRIM']].astype(int); hit = G[..., CH['A']] > .5
    img[(pid < npx) | ~hit, 3] = 0
    return downsample(img, SS)


def job(a):
    name, tier, part, d, quick = a
    u = UNITS[name]
    if part == 'back' and tier < 4: return np.zeros((u['cell'], u['cell'], 4), np.uint8)
    # capes sit in front of the body only when the unit faces away from the camera; otherwise they are under it
    face_away = math.sin(d * math.pi / 4) < -.3
    if part == 'back' and face_away: return np.zeros((u['cell'], u['cell'], 4), np.uint8)
    if part == 'front' and tier >= 4 and face_away:
        a1 = render(u, tier, 'front', d, quick); a2 = render(u, tier, 'back', d, quick)
        return np.array(Image.alpha_composite(Image.fromarray(a1), Image.fromarray(a2)))
    return render(u, tier, part, d, quick)


def bake(name, quick=False):
    u = UNITS[name]; cell = u['cell']
    jobs = [(name, t, part, d, quick) for t in range(1, 7) for part in ('front', 'back') for d in range(8)]
    with Pool(int(os.environ.get('BAKE_JOBS', os.cpu_count() or 4))) as p: cells = p.map(job, jobs, chunksize=2)
    A = np.stack(cells)  # 96, cell, cell, 4
    al = A[..., 3] > 6
    ys, xs = np.where(al.any(0).any(0) if False else al.any(0))
    x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    cw, ch = x1 - x0, y1 - y0
    sheet = np.zeros((12 * ch, 8 * cw, 4), np.uint8)
    for i, c in enumerate(A):
        t, rem = divmod(i, 16); part, d = divmod(rem, 8)
        r = t * 2 + part
        sheet[r * ch:(r + 1) * ch, d * cw:(d + 1) * cw] = c[y0:y1, x0:x1]
    Image.fromarray(sheet).save(os.path.join(OUT, name + '.webp'), 'WEBP', quality=90, method=5, alpha_quality=95)
    return dict(w=int(cw), h=int(ch), ox=int(x0), oy=int(y0), cell=cell)


if __name__ == '__main__':
    baker.ensure_tracer()
    os.makedirs(OUT, exist_ok=True)
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    if '--preview' in sys.argv:
        i = sys.argv.index('--preview'); out = sys.argv[i + 1]; name = sys.argv[i + 2]; tiers = [int(x) for x in sys.argv[i + 3:] if x.isdigit()] or [1, 6]
        u = UNITS[name]; cell = u['cell']
        body = Image.open('/tmp/spr/%s.png' % ('hero' if name == 'hero' else 'm_' + name)).convert('RGBA')
        W = cell * 8; sheet = Image.new('RGBA', (W, cell * len(tiers)), (50, 48, 56, 255))
        for ri, t in enumerate(tiers):
            for d in range(8):
                tile = Image.new('RGBA', (cell, cell), (50, 48, 56, 255))
                bk = Image.fromarray(job((name, t, 'back', d, True))); fr = Image.fromarray(job((name, t, 'front', d, True)))
                tile.alpha_composite(bk)
                tile.alpha_composite(body.crop((6 * cell, d * cell, 7 * cell, (d + 1) * cell)))
                tile.alpha_composite(fr)
                sheet.alpha_composite(tile, (d * cell, ri * cell))
        sheet = sheet.resize((sheet.width * 2, sheet.height * 2), Image.LANCZOS); sheet.save(out); print('preview', out)
        sys.exit(0)
    names = args or list(UNITS)
    man = {}
    mp = os.path.join(OUT, 'manifest.json')
    if os.path.exists(mp): man = json.load(open(mp))
    for n in names:
        man[n] = bake(n, QUICK); print(n, man[n], flush=True)
    json.dump(man, open(mp, 'w'), indent=1)
    open(os.path.join(OUT, 'manifest.js'), 'w').write('window.OFFICER_ART=' + json.dumps(man) + ';\n')
