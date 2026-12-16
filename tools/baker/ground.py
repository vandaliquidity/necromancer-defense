"""Battleground baker: seamless tileable ground materials + ray-traced props/details (shadows and AO from the game sun).

Tiles (assets/baked/ground_*.webp) are periodic (FFT noise / wrapped Voronoi) and lit from the same sun as the
buildings; the runtime blends them with low-frequency masks so no tiling is visible. Props go into one atlas
(ground_props.webp) with anchors; the runtime stamps them into the cached terrain canvas once per map.
"""
import os, math, random
import numpy as np
from PIL import Image
from baker import Model, trace, downsample, screen_bounds, SUN, lin, to_srgb
from materials import shade
import bones

TAU = math.tau
LDIR = np.array([-SUN[0], SUN[1], SUN[2]])          # ground-plane light (x flipped for gradient convention below)


# ------------------------------------------------------------------ periodic noise
def pn(n, beta, seed, shape=None):
    """periodic 1/f^beta noise in ~[0,1] (n x n or shape)."""
    sh = shape or (n, n); rng = np.random.RandomState(seed)
    F = np.fft.fft2(rng.randn(*sh))
    fy = np.fft.fftfreq(sh[0])[:, None]; fx = np.fft.fftfreq(sh[1])[None, :]
    f = np.hypot(fx, fy); f[0, 0] = 1
    F *= f ** (-beta / 2.0); F[0, 0] = 0
    r = np.fft.ifft2(F).real
    r = r / (r.std() * 5.0 + 1e-9) + .5
    return np.clip(r, 0, 1)


def sstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0 + 1e-12), 0, 1); return t * t * (3 - 2 * t)


def mixc(a, b, t):
    return a * (1 - t[..., None]) + b * t[..., None]


def hexc(h):
    h = h.lstrip('#'); return np.array([int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4)])


def voronoi(n, g, seed, jitter=.85):
    """periodic Voronoi: returns (d1, d2, cell id) with distances in cell units."""
    rng = np.random.RandomState(seed)
    pts = (np.stack(np.meshgrid(np.arange(g), np.arange(g), indexing='xy'), -1) + .5 + (rng.rand(g, g, 2) - .5) * jitter)
    y, x = np.mgrid[0:n, 0:n].astype(np.float64); x = x / n * g; y = y / n * g
    d1 = np.full((n, n), 1e9); d2 = np.full((n, n), 1e9); cid = np.zeros((n, n), np.int64)
    for gy in range(g):
        for gx in range(g):
            px, py = pts[gy, gx]
            for oy in (-g, 0, g):
                for ox in (-g, 0, g):
                    d = np.hypot(x - (px + ox), y - (py + oy))
                    m1 = d < d1; m2 = (d >= d1) & (d < d2)
                    d2 = np.where(m1, d1, np.where(m2, d, d2)); cid = np.where(m1, gy * g + gx, cid); d1 = np.where(m1, d, d1)
    return d1, d2, cid


def lit(albedo, h, k=2.2, ao=.5, amb=.55, dif=.9, spec=None, spec_mask=None, tint=(1.0, .96, .9)):
    """bake sun lighting from a height field h (periodic): albedo (n,n,3) 0..1 -> 0..1 colour."""
    gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * .5; gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * .5
    nrm = np.stack([-gx * k * 12, -gy * k * 12, np.ones_like(h)], -1); nrm /= np.linalg.norm(nrm, axis=-1, keepdims=True)
    L = np.array([SUN[0], SUN[1], SUN[2]]); L = L / np.linalg.norm(L)
    lam = np.clip(nrm @ L, 0, 1) / L[2]
    blur = h.copy()
    for _ in range(3):
        blur = (blur + np.roll(blur, 1, 0) + np.roll(blur, -1, 0) + np.roll(blur, 1, 1) + np.roll(blur, -1, 1)) / 5
    cav = np.clip(1 - ao * np.clip((blur - h) * 14, 0, 1), 0, 1)
    c = albedo * ((amb + dif * lam) * cav)[..., None] * np.array(tint)
    if spec is not None:
        c = c + spec[..., None] * np.array([.55, .62, .78])
    return c


def finish(c, contrast=1.12, gamma=1.0):
    c = np.clip(c, 0, 1); c = (c - .5) * contrast + .5
    return np.clip(c, 0, 1) ** gamma


# ------------------------------------------------------------------ tiles
def tile_soil(n=1024, seed=1):
    h = .5 * pn(n, 2.4, seed) + .3 * pn(n, 1.5, seed + 1) + .2 * pn(n, .5, seed + 2)
    dry = pn(n, 2.6, seed + 3)
    d1, d2, _ = voronoi(n, 6, seed + 4)
    crack = sstep(.05, .0, d2 - d1) * sstep(.32, .58, dry) * .9
    d1c, d2c, _ = voronoi(n, 15, seed + 14, .9); crack = np.maximum(crack, sstep(.025, .0, d2c - d1c) * sstep(.45, .7, dry) * .6)   # fine crazing
    peb = pn(n, .1, seed + 5); pebm = sstep(.93, .97, peb)
    pebh = np.roll(np.roll(pebm, 1, 0), 1, 1) * 0 + pebm
    for _ in range(2): pebh = (pebh + np.roll(pebh, 1, 0) + np.roll(pebh, 1, 1) + np.roll(pebh, -1, 0) + np.roll(pebh, -1, 1)) / 5
    hh = h * 1.0 + pebh * 2.2 - crack * .35
    a = mixc(np.tile(hexc('#141311'), (n, n, 1)), np.tile(hexc('#3f3b36'), (n, n, 1)), np.clip(h * 1.1 + .15 * (dry - .5), 0, 1))
    a = mixc(a, np.tile(hexc('#7a766f'), (n, n, 1)), pebm * .85)
    a = a * (1 - crack[..., None] * .75)
    grave = sstep(.6, .8, pn(n, 2.2, seed + 12)); a = mixc(a, a * np.array([.72, .74, .7]), grave * .6)            # darker grave-soil blotches
    patch = sstep(.55, .75, pn(n, 2.8, seed + 9))                       # lighter, drier dust
    a = mixc(a, a * 1.25 + .02, patch * .55)
    c = lit(a, hh, k=2.4, ao=.7)
    return finish(c, 1.2)


def tile_grass(n=1024, seed=11):
    base = pn(n, 2.2, seed)
    hs = max(8, n // 4)
    st = pn(hs, 1.0, seed + 1, shape=(hs, n))
    big = np.kron(np.ones((1, 1)), st)
    # stretch vertical streaks by resampling rows (periodic): blades point "up" the screen
    rows = (np.arange(n) / 4.0)
    i0 = np.floor(rows).astype(int) % hs; i1 = (i0 + 1) % hs; f = (rows - np.floor(rows))[:, None]
    blades = st[i0] * (1 - f) + st[i1] * f
    fine = pn(n, .2, seed + 2)
    blades = .55 * blades + .1 * fine + .35 * pn(n, 1.6, seed + 6)
    bare = sstep(.58, .74, pn(n, 2.6, seed + 3))                         # bare earth showing through
    straw = hexc('#4f5044'); olive = hexc('#2a3023'); dead = hexc('#171914')
    a = mixc(np.tile(dead, (n, n, 1)), np.tile(olive, (n, n, 1)), np.clip(blades * 1.05 - .02, 0, 1))
    a = mixc(a, np.tile(straw, (n, n, 1)), sstep(.55, .85, blades * .5 + base * .5))
    a = mixc(a, np.tile(hexc('#2e2b27'), (n, n, 1)), bare * .85)
    a = mixc(a, np.tile(hexc('#a3adb6'), (n, n, 1)), sstep(.72, .95, blades) * .45 * sstep(.3, .7, pn(n, 2.0, seed + 8)))   # rime on the blade tips
    h = blades * .8 + base * .4 - bare * .4
    c = lit(a, h, k=1.7, ao=.8, amb=.62, dif=.8)
    return finish(c, 1.18)


def tile_mud(n=512, seed=21):
    h = .6 * pn(n, 2.6, seed) + .4 * pn(n, 1.4, seed + 1)
    puddle = sstep(.40, .34, h)                                           # low areas hold water
    a = mixc(np.tile(hexc('#17110d'), (n, n, 1)), np.tile(hexc('#33271d'), (n, n, 1)), np.clip(h * 1.4 - .2 + .2 * pn(n, .4, seed + 2), 0, 1))
    hh = np.where(puddle > .5, .36, h) * 1.0 + .02 * pn(n, .3, seed + 3)
    hh = h * (1 - puddle) + .34 * puddle
    sky = np.tile(hexc('#28313f'), (n, n, 1)) + .55 * np.tile(hexc('#2c384a'), (n, n, 1)) * pn(n, 2.2, seed + 4)[..., None]
    a = mixc(a, sky, puddle * .9)
    c = lit(a, hh, k=2.0, ao=.6, amb=.5, dif=.85)
    gl = sstep(.5, .85, pn(n, 1.8, seed + 5)) * puddle
    wet = sstep(.55, .9, np.clip((np.roll(hh, 1, 1) - hh) * 30 + .5, 0, 1)) * (1 - puddle) * .08
    c = c + (gl * .22)[..., None] * np.array([.5, .62, .8]) + wet[..., None]
    return finish(c, 1.15)


def _ridge(n, beta, seed):
    """periodic ridged noise: thin meandering crests (organic crack lines, no cells)."""
    return 1 - np.abs(2 * pn(n, beta, seed) - 1)


def _blades(n, seed, count, lmin, lmax, width=1):
    """periodic layer of short thin curved strokes (frosted grass blades / twigs), 0..1."""
    from PIL import ImageDraw
    rng = np.random.RandomState(seed); big = Image.new('L', (n * 3, n * 3), 0); d = ImageDraw.Draw(big)
    for _ in range(count):
        x, y = rng.rand(2) * n; a = rng.rand() * TAU; L = lmin + rng.rand() * (lmax - lmin); bend = (rng.rand() - .5) * .9
        pts = []
        for t in np.linspace(0, 1, 6):
            aa = a + bend * t; pts.append((x + math.cos(aa) * L * t, y + math.sin(aa) * L * t))
        v = int(120 + rng.rand() * 135)
        for ox in (0, n, 2 * n):
            for oy in (0, n, 2 * n): d.line([(px + ox, py + oy) for px, py in pts], fill=v, width=width)
    a = np.asarray(big, np.float64) / 255.0
    return np.maximum.reduce([a[oy:oy + n, ox:ox + n] for ox in (0, n, 2 * n) for oy in (0, n, 2 * n)])


def _soft(x, k=2):
    for _ in range(k): x = (x + np.roll(x, 1, 0) + np.roll(x, -1, 0) + np.roll(x, 1, 1) + np.roll(x, -1, 1)) / 5
    return x


def tile_frost(n=512, seed=31):
    """round 3: moonlit hoarfrost, no cells / polygons.  RGBA: a feathered, lacy frost film whose alpha thins out in
    organic noise, thick rime on the lips of meandering cracks, crystalline sparkle; the dark ground shows through."""
    body = pn(n, 2.2, seed + 5) * .6 + pn(n, 1.5, seed + 6) * .4
    cr = _ridge(n, 2.4, seed + 1); core = sstep(.955, .985, cr); lip = sstep(.86, .95, cr) * (1 - core)
    cr2 = _ridge(n, 1.9, seed + 2); core2 = sstep(.965, .99, cr2) * sstep(.45, .65, pn(n, 2.0, seed + 3))
    spk = sstep(.62, .8, pn(n, .6, seed + 7)) * sstep(.35, .6, body)                        # ice crystals
    bl = _blades(n, seed + 9, 420, 6, 16) * .8
    alpha = sstep(.28, .78, body) * .75 + lip * .7 + spk * .2 + bl * .35
    alpha = alpha * (1 - core * .9) * (1 - core2 * .7)
    alpha = np.clip(_soft(alpha, 1), 0, 1)
    a = mixc(np.tile(hexc('#7f8c9c'), (n, n, 1)), np.tile(hexc('#dfe7f1'), (n, n, 1)), np.clip(.35 + .5 * body + .4 * lip + .3 * spk + .3 * bl, 0, 1))
    h = body * .35 + lip * .25 + spk * .2 + bl * .15
    c = lit(a, h, k=1.4, ao=.35, amb=.72, dif=.6, tint=(.92, .97, 1.06))
    c = finish(c, 1.08)
    return np.dstack([c, alpha])


def tile_rime(n=512, seed=91):
    """round 3: thin rime that reaches past the frost patches: crystals along fine cracks and on grass blades (RGBA)."""
    cr = _ridge(n, 2.2, seed + 1); lip = sstep(.9, .965, cr) * (1 - sstep(.975, .995, cr))
    lip = lip * sstep(.3, .6, pn(n, 2.0, seed + 2))
    bl = _blades(n, seed + 3, 900, 5, 14)
    spk = sstep(.72, .86, pn(n, .5, seed + 4))
    alpha = np.clip(lip * .7 + bl * .75 + spk * .45, 0, 1) * (.55 + .45 * pn(n, 2.0, seed + 5))
    a = mixc(np.tile(hexc('#a9b6c6'), (n, n, 1)), np.tile(hexc('#eef3fa'), (n, n, 1)), np.clip(.4 + .6 * bl + .4 * spk, 0, 1))
    return np.dstack([a, np.clip(alpha, 0, 1)])


def tile_lane(n=512, seed=41):
    h = .5 * pn(n, 2.0, seed) + .35 * pn(n, 1.0, seed + 1) + .15 * pn(n, .3, seed + 2)
    peb = sstep(.935, .975, pn(n, .1, seed + 3))
    a = mixc(np.tile(hexc('#1c1916'), (n, n, 1)), np.tile(hexc('#4a433b'), (n, n, 1)), np.clip(h * 1.2 - .05, 0, 1))
    a = mixc(a, np.tile(hexc('#8e8a83'), (n, n, 1)), peb * .75)
    pud = sstep(.36, .3, h)                                                # rain-filled hollows
    a = mixc(a, np.tile(hexc('#1a1b1f'), (n, n, 1)) + .3 * np.tile(hexc('#3a4658'), (n, n, 1)) * pn(n, 1.8, seed + 6)[..., None], pud * .85)
    hh = h * .6 + peb * 1.2
    hh = hh * (1 - pud) + .3 * pud
    c = lit(a, hh, k=1.6, ao=.6, amb=.6, dif=.85)
    return finish(c, 1.1)


def tile_flag(n=512, seed=51):
    g = 6
    d1, d2, cid = voronoi(n, g, seed, .7)
    rng = np.random.RandomState(seed + 2); tc = rng.rand(g * g); t = tc[cid]
    edge = d2 - d1
    mortar = sstep(.07, .02, edge)
    bevel = sstep(.02, .2, edge)
    a = mixc(np.tile(hexc('#222221'), (n, n, 1)), np.tile(hexc('#585751'), (n, n, 1)), np.clip(.15 + .65 * t + .3 * (pn(n, 1.6, seed + 3) - .5), 0, 1))
    warm = sstep(.5, .8, pn(n, 2.4, seed + 4)); a = mixc(a, a * np.array([1.15, 1.0, .85]), warm * .7)
    d1b, d2b, _ = voronoi(n, 19, seed + 9, .9); crk = sstep(.025, .0, d2b - d1b) * sstep(.5, .7, pn(n, 1.8, seed + 8))
    a = a * (1 - crk[..., None] * .7)
    a = mixc(a, np.tile(hexc('#14110f'), (n, n, 1)), mortar)
    moss = sstep(.55, .8, pn(n, 1.5, seed + 5) + .4 * mortar) * sstep(.0, .6, 1 - bevel + mortar)
    a = mixc(a, np.tile(hexc('#36422b'), (n, n, 1)), moss * .45)
    h = bevel * .8 + .1 * pn(n, 1.4, seed + 6) - crk * .3 - mortar * .3
    c = lit(a, h, k=2.2, ao=.7, amb=.52, dif=.95)
    return finish(c, 1.15)


def tile_snow(n=512, seed=61):
    """wind-packed snow: soft drifts and wind ripples, a few dark stones poking through (Act II)."""
    h = .6 * pn(n, 3.0, seed) + .3 * pn(n, 2.4, seed + 1) + .04 * pn(n, 1.4, seed + 7)
    hs = n // 8; st = pn(hs, 2.2, seed + 2, shape=(hs, n)); rows = np.arange(n) / 8.0
    i0 = np.floor(rows).astype(int) % hs; i1 = (i0 + 1) % hs; f = (rows - np.floor(rows))[:, None]
    rip = st[i0] * (1 - f) + st[i1] * f                                   # soft wind ripples
    rock = sstep(.89, .97, pn(n, 2.6, seed + 4)) * (.55 + .45 * sstep(.35, .7, pn(n, .9, seed + 8)))   # round 3: feathered, snow-dusted stones
    hh = h + .08 * rip + rock * .35
    a = mixc(np.tile(hexc('#9aa4b0'), (n, n, 1)), np.tile(hexc('#dde3ea'), (n, n, 1)), np.clip(.2 + h * .9, 0, 1))
    a = mixc(a, np.tile(hexc('#3b3b3d'), (n, n, 1)), rock * .7)
    a = a * .86
    c = lit(a, hh, k=.9, ao=.45, amb=.66, dif=.7, tint=(.93, .97, 1.04))
    return finish(c, 1.05)


def tile_slush(n=512, seed=71):
    """trampled snow churned into frozen mud: brown meltwater, ruts and grey slush (Act II)."""
    h = .6 * pn(n, 2.8, seed) + .35 * pn(n, 2.0, seed + 1) + .05 * pn(n, 1.2, seed + 8)
    m = sstep(.5, .66, h + .25 * (pn(n, 2.2, seed + 2) - .5))              # how much snow is left
    a = mixc(np.tile(hexc('#211a15'), (n, n, 1)), np.tile(hexc('#44382d'), (n, n, 1)), np.clip(pn(n, 2.4, seed + 3), 0, 1))
    a = mixc(a, np.tile(hexc('#9aa1a9'), (n, n, 1)), m * .85)
    pud = sstep(.33, .27, h); a = mixc(a, np.tile(hexc('#262a2f'), (n, n, 1)) + .25 * np.tile(hexc('#3a4658'), (n, n, 1)) * pn(n, 2.0, seed + 9)[..., None], pud * .85)
    hh = h * .8 + m * .25 - pud * .2
    c = lit(a, hh, k=1.2, ao=.5, amb=.58, dif=.8, tint=(.95, .97, 1.02))
    return finish(c, 1.1)


def tile_ash(n=512, seed=81):
    """burnt ground: grey ash drifts over charred soil and blackened splinters, no glow (Act II)."""
    h = .55 * pn(n, 2.8, seed) + .35 * pn(n, 2.0, seed + 1) + .1 * pn(n, 1.2, seed + 2)
    ash = sstep(.45, .65, h)
    a = mixc(np.tile(hexc('#161414'), (n, n, 1)), np.tile(hexc('#2c2724'), (n, n, 1)), np.clip(pn(n, 2.4, seed + 3), 0, 1))
    a = mixc(a, np.tile(hexc('#6a6763'), (n, n, 1)), ash * .8)
    d1, d2, _ = voronoi(n, 9, seed + 5, .9); spl = sstep(.025, .0, d2 - d1) * sstep(.55, .75, pn(n, 2.4, seed + 6))
    a = a * (1 - spl[..., None] * .75)
    c = lit(a, h * .8 + ash * .2 - spl * .2, k=1.2, ao=.6, amb=.6, dif=.8)
    return finish(c, 1.08)


TILES = {'snow': tile_snow, 'slush': tile_slush, 'ash': tile_ash, 'soil': tile_soil, 'grass': tile_grass, 'mud': tile_mud, 'frost': tile_frost, 'rime': tile_rime, 'lane': tile_lane, 'flag': tile_flag}


def tile_job(name):
    c = TILES[name]()
    return name, (np.clip(c, 0, 1) * 255 + .5).astype(np.uint8)


# ------------------------------------------------------------------ props
def _chain_tree(m, R, base, ang, length, d0, depth, spread=.5, wob=.28):
    """gnarled dead tree branch: tapering chain of bark limbs that forks."""
    pts = [np.array(base, float)]; a = np.array([math.cos(ang[0]) * math.cos(ang[1]), math.sin(ang[0]) * math.cos(ang[1]), math.sin(ang[1])])
    n = 4 if depth else 6
    for i in range(n):
        a = a + np.array([R.uniform(-wob, wob), R.uniform(-wob, wob), R.uniform(-.1, .22)]); a /= np.linalg.norm(a)
        pts.append(pts[-1] + a * length / n)
    bones.chain(m, pts, d0, d0 * .55, mat='bark', joints=True)
    if depth > 0:
        for k in range(R.randint(2, 3)):
            t = R.randint(2, len(pts) - 1)
            ph = R.uniform(0, TAU); el = R.uniform(.15, .75)
            _chain_tree(m, R, pts[t], (ph, el), length * R.uniform(.45, .65), d0 * .5, depth - 1)
    return pts


def tree(seed, scale=1.0, glow=False):
    R = random.Random('tree%d' % seed); m = Model('tree')
    h = R.uniform(46, 66) * scale
    for k in range(5):                              # roots
        a = k / 5 * TAU + R.uniform(-.3, .3)
        bones.chain(m, [(0, 0, 4), (math.cos(a) * 6, math.sin(a) * 6, 1.5), (math.cos(a) * 13, math.sin(a) * 13, 0.6)], 5.5 * scale, 1.6 * scale, mat='bark')
    m.cone((0, 0, 8 * scale), 11 * scale, 16 * scale, .6, 'bark')
    pts = _chain_tree(m, R, (0, 0, 12 * scale), (R.uniform(0, TAU), 1.5), h, 7.5 * scale, 2, wob=.1)
    if glow:
        for _ in range(3): m.sphere((R.uniform(-3, 3), R.uniform(-3, 3), R.uniform(10, 24)), (3, 3, 2), 'ley')
    return m


def stump(seed):
    R = random.Random('stump%d' % seed); m = Model('stump')
    m.cone((0, 0, 7), 15, 14, .8, 'bark')
    m.cyl((0, 0, 14.4), 11.5, 1.2, 'bone')
    for k in range(4):
        a = k / 4 * TAU + R.uniform(0, 1)
        bones.chain(m, [(math.cos(a) * 5, math.sin(a) * 5, 4), (math.cos(a) * 11, math.sin(a) * 11, 1.8), (math.cos(a) * 17, math.sin(a) * 17, .6)], 4.5, 1.4, mat='bark')
    bones.chain(m, [(2, 0, 13), (5, 1, 24), (3, 3, 33)], 4.5, 1.6, mat='bark')
    return m


def headstone(kind, seed):
    R = random.Random('hs%d-%d' % (kind, seed)); m = Model('hs')
    tilt = R.uniform(-10, 10); lean = R.uniform(-6, 6)
    m.sphere((0, 5, 1.2), (22, 14, 4.5), 'soil')
    with m.group((0, 0, 0), rz=R.uniform(-12, 12), rx=lean, ry=tilt * .4):
        if kind == 0:     # round-topped slab
            m.box((0, 0, 8), (12, 3.6, 16), 'mossy'); m.cyl((0, 0, 16), 12, 3.6, 'mossy', rot=(90, 0, 0))
            m.box((0, 2, 11), (6, .8, .9), 'void'); m.box((0, 2, 8), (7, .8, .8), 'void'); m.box((0, 2, 5.5), (5, .8, .8), 'void')
        elif kind == 1:   # cross
            m.box((0, 0, 9), (4.4, 4, 18), 'mossy'); m.box((0, 0, 14), (14, 4, 4.4), 'mossy')
            m.box((0, 0, 1.5), (10, 8, 3), 'block')
        elif kind == 2:   # broken obelisk
            m.cone((0, 0, 11), 11, 22, .7, 'mossy', rot=(0, 0, 0)); m.box((0, 0, 1.5), (14, 12, 3), 'block')
            m.box((3, 2, 23), (5, 5, 3), 'rubble', rot=(20, 15, 30))
        else:             # fallen / sunken slab with bone
            m.box((0, 0, 4), (16, 3.6, 12), 'stone', rot=(-30, 0, 0)); m.box((4, 6, 2), (8, 3.4, 6), 'block', rot=(-8, 0, 25))
            bones.limb(m, (-9, 7, 1.4), (4, 10, 2.2), 2.0); bones.skull(m, (8, 8, 2.8), .5, 140, 'void')
    return m


def fence(seed, kind):
    R = random.Random('fence%d-%d' % (kind, seed)); m = Model('fence')
    n = 5; L = 18
    for i in range(n):
        x = (i - (n - 1) / 2) * L; h = R.uniform(18, 26) if R.random() > .25 else R.uniform(8, 14)
        lean = R.uniform(-12, 12)
        with m.group((x, R.uniform(-1, 1), 0), rx=lean * .5, ry=lean):
            if kind == 2: bones.femur(m, (0, 0, 0), (0, 0, h), 3.6)
            else: m.box((0, 0, h / 2), (3.6, 3.6, h), 'wood'); m.cone((0, 0, h + 1.5), 3.6, 3, .15, 'wood')
        if i < n - 1 and R.random() > .15:
            for z in (h * .45, h * .78):
                z += R.uniform(-1.5, 1.5)
                if kind == 2: bones.limb(m, (x + 1, 0, z), (x + L - 1, R.uniform(-1, 1), z + R.uniform(-3, 3)), 2.0)
                else: m.box((x + L / 2, 0, z), (L + 1, 1.6, 2.2), 'wood', rot=(0, R.uniform(-8, 8), 0))
    return m


def rubble(seed, n):
    R = random.Random('rub%d-%d' % (seed, n)); m = Model('rubble')
    for i in range(n):
        a = R.random() * TAU; d = R.uniform(0, 14) * (n / 10) ** .5; s = R.uniform(4, 10)
        m.box((math.cos(a) * d, math.sin(a) * d, s * .3 + max(0, 8 - d) * .35), (s, s * R.uniform(.6, 1.2), s * R.uniform(.5, .9)),
              R.choice(['rubble', 'stone', 'block', 'dstone']), rot=(R.uniform(-30, 30), R.uniform(-30, 30), R.uniform(0, 360)))
    m.cyl((R.uniform(-5, 5), R.uniform(-5, 5), 7), 9, 12 + R.uniform(0, 8), 'stone', rot=(R.uniform(-40, 40), R.uniform(-30, 30), 0))
    bones.limb(m, (-10, 8, 1.4), (4, 12, 2.2), 2.0)
    return m


def bonepile(seed):
    R = random.Random('bp%d' % seed); m = Model('bp')
    bones.arch(m, (0, 0, 0), 9, 13, R.uniform(0, 180), 3.0, 8, 0, 160)
    bones.bone_pile(m, (0, 0, 0), R, 16, 14, .62)
    for i in range(3):
        a = R.random() * TAU; bones.femur(m, (math.cos(a) * 4, math.sin(a) * 4, 3), (math.cos(a) * 15, math.sin(a) * 15, 7 + R.uniform(0, 4)), 2.8)
    return m


def ribarch(seed):
    R = random.Random('ra%d' % seed); m = Model('ra')
    for sg in (-1, 1):
        bones.arch(m, (0, sg * 3, 0), 22, 34, R.uniform(-5, 5), 4.2, 10, 0, 180)
    for sx in (-1, 1): bones.skull(m, (sx * 22, 0, 6), 1.0, 90, 'void')
    bones.skull(m, (0, 0, 34), 1.2, 90, 'eye')
    return m


def crystals(seed):
    R = random.Random('cr%d' % seed); m = Model('cr')
    for i in range(5):
        a = R.random() * TAU; d = R.uniform(0, 12); s = R.uniform(6, 11)
        m.box((math.cos(a) * d, math.sin(a) * d, s * .3), (s * 1.2, s, s * .7), 'dstone', rot=(R.uniform(-20, 20), R.uniform(-20, 20), R.uniform(0, 360)))
    for i in range(R.randint(4, 6)):
        a = R.random() * TAU; d = R.uniform(0, 9)
        with m.group((math.cos(a) * d, math.sin(a) * d, 4), rx=R.uniform(-22, 22), ry=R.uniform(-22, 22), rz=R.uniform(0, 360)):
            h = R.uniform(10, 26); mat = 'ley' if R.random() > .2 else 'violet'
            m.pyramid((0, 0, h * .35), (R.uniform(4, 6.5),) * 2 + (h * .7,), mat, rot=(0, 0, 45))
            m.pyramid((0, 0, -h * .05), (5, 5, h * .3), mat, rot=(180, 0, 45))
    return m


def skullpike(seed):
    R = random.Random('sp%d' % seed); m = Model('sp')
    with m.group((0, 0, 0), rx=R.uniform(-6, 6), ry=R.uniform(-8, 8)):
        m.cyl((0, 0, 14), 2.4, 28, 'wood'); bones.skull(m, (0, 0, 30), 1.0, R.uniform(60, 120), 'eye' if seed % 2 == 0 else 'void')
        m.box((0, 1.4, 22), (7, .6, 9), 'cloth', rot=(R.uniform(-10, 10), 0, 0))
    m.cyl((0, 0, 1), 12, 2, 'rubble')
    return m


def tuft(seed):
    R = random.Random('tuft%d' % seed); m = Model('tuft')
    for i in range(R.randint(8, 12)):
        a = R.random() * TAU; d = R.uniform(0, 3.5); h = R.uniform(6, 12)
        with m.group((math.cos(a) * d, math.sin(a) * d, 0), rx=math.sin(a) * R.uniform(8, 28), ry=-math.cos(a) * R.uniform(8, 28)):
            m.cone((0, 0, h / 2), 1.7, h, .06, 'straw')
    return m


def pebbles(seed):
    R = random.Random('peb%d' % seed); m = Model('peb')
    for i in range(R.randint(3, 6)):
        a = R.random() * TAU; d = R.uniform(0, 7); s = R.uniform(1.8, 4.2)
        m.sphere((math.cos(a) * d, math.sin(a) * d, s * .3), (s * 1.2, s, s * .75), R.choice(['rubble', 'stone']))
    return m


def roots(seed):
    R = random.Random('root%d' % seed); m = Model('root')
    a = R.uniform(0, TAU); pts = [np.array([-14.0, 0, 1.5])]
    for i in range(6):
        pts.append(pts[-1] + np.array([5.0, R.uniform(-3, 3), R.uniform(-.2, .8) if i < 3 else R.uniform(-.8, .1)]))
    with m.group((0, 0, 0), rz=math.degrees(a)):
        bones.chain(m, [tuple(p) for p in pts], 3.4, 1.2, mat='bark')
        for k in range(2):
            t = R.randint(2, 4); bones.chain(m, [tuple(pts[t]), tuple(pts[t] + np.array([4, R.choice([-1, 1]) * 5, .8])), tuple(pts[t] + np.array([7, R.choice([-1, 1]) * 9, .3]))], 2.0, .8, mat='bark')
    return m


def bonescatter(seed):
    R = random.Random('bs%d' % seed); m = Model('bs')
    for i in range(R.randint(2, 4)):
        a = R.random() * TAU; d = R.uniform(0, 7); q = R.uniform(0, TAU); l = R.uniform(5, 9)
        bones.limb(m, (math.cos(a) * d - math.cos(q) * l / 2, math.sin(a) * d - math.sin(q) * l / 2, 1.1), (math.cos(a) * d + math.cos(q) * l / 2, math.sin(a) * d + math.sin(q) * l / 2, 1.3), 1.9)
    if seed % 2 == 0: bones.skull(m, (R.uniform(-4, 4), R.uniform(-4, 4), 2.3), .55, R.uniform(0, 360), 'void')
    else:
        for k in range(4):
            bones.arch(m, (R.uniform(-3, 3), -4 + k * 2.6, 0), 4.5, 5, 90 + R.uniform(-6, 6), 1.3, 5, 0, 180)
    return m


# name -> (builder, count) ; sprites are rendered in this order
PROPS = [
    ('tree', lambda i: tree(i, 1.0 if i < 4 else 1.25, glow=(i % 5 == 2)), 7),
    ('stump', stump, 3),
    ('hs0', lambda i: headstone(0, i), 3), ('hs1', lambda i: headstone(1, i), 3), ('hs2', lambda i: headstone(2, i), 2), ('hs3', lambda i: headstone(3, i), 2),
    ('fence', lambda i: fence(i, i % 3), 6),
    ('rubble', lambda i: rubble(i, 8 + (i % 3) * 5), 5),
    ('bonepile', bonepile, 4), ('ribarch', ribarch, 2), ('crystal', crystals, 5), ('skullpike', skullpike, 3),
    ('tuft', tuft, 8), ('pebbles', pebbles, 6), ('roots', roots, 4), ('bonescatter', bonescatter, 6),
]
P = 2.0


def prop_job(args):
    name, i = args
    fn = [p[1] for p in PROPS if p[0] == name][0]
    m = fn(i)
    b = screen_bounds(m.prims)
    pad = 3 / P
    x0, x1, y0, y1 = b[0] - pad, b[1] + pad, b[2] - pad, b[3] + pad
    W = int(math.ceil((x1 - x0) * P)); H = int(math.ceil((y1 - y0) * P))
    G = trace(m.prims, (x0, y0, W, H), P, 3, ao=(8, 12.0))
    img = downsample(shade(G, m.prims, {}, seed=i), 3)
    return name, i, img, dict(ax=round(-x0 * P, 2), ay=round(-y0 * P, 2))


def bake_ground(pool, OUT):
    import time
    t0 = time.time(); man = {'tiles': {}, 'props': {}, 'P': P}
    for name, arr in pool.map(tile_job, list(TILES)):
        Image.fromarray(arr).save(os.path.join(OUT, 'ground_%s.webp' % name), 'WEBP', quality=86, method=6)
        man['tiles'][name] = arr.shape[0]
    jobs = [(n, i) for n, _, c in PROPS for i in range(c)]
    res = pool.map(prop_job, jobs, chunksize=1)
    # shelf packing, tallest first
    items = sorted(res, key=lambda r: -r[2].shape[0]); W = 2048; x = y = rowh = 0; place = []
    for name, i, img, meta in items:
        h, w = img.shape[:2]
        if x + w + 2 > W: x = 0; y += rowh + 2; rowh = 0
        place.append((name, i, img, meta, x, y)); x += w + 2; rowh = max(rowh, h)
    H = y + rowh + 2
    atlas = np.zeros((H, W, 4), np.uint8)
    for name, i, img, meta, px, py in place:
        h, w = img.shape[:2]; atlas[py:py + h, px:px + w] = img
        man['props'].setdefault(name, []).append(dict(i=i, x=px, y=py, w=w, h=h, ax=meta['ax'], ay=meta['ay']))
    for k in man['props']: man['props'][k].sort(key=lambda d: d['i'])
    Image.fromarray(atlas).save(os.path.join(OUT, 'ground_props.webp'), 'WEBP', quality=90, method=6, alpha_quality=95)
    print('baked ground: %d tiles, %d props, atlas %dx%d (%.1fs)' % (len(TILES), len(jobs), W, H, time.time() - t0), flush=True)
    return man
