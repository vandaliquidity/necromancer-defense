"""Necromancer Defense offline sprite baker (core).

Models are lists of primitives (box, cylinder, sphere, frustum, wedge, pyramid) placed in game
pixels (x east, y south/down-screen, z up). tracer.c ray-traces them with the game's oblique
projection (screen y = y - C*z, C = cos 48deg) and returns a G-buffer; materials.py turns that into
colour with procedural textures; frames are packed into sprite sheets by pack.py.
Everything is deterministic: same code -> same pixels.
"""
import math, os, subprocess, struct, hashlib, shutil
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
TRACER = os.path.join(HERE, '.bin', 'tracer.exe' if os.name == 'nt' else 'tracer')
C = math.cos(math.radians(48))
SUN = np.array([-1.0, 0.45, 2.3]); SUN = SUN / np.linalg.norm(SUN)   # from upper-left, slightly toward camera
TYPES = {'box': 0, 'cyl': 1, 'sphere': 2, 'cone': 3, 'wedge': 4, 'pyramid': 5}
NCH = 21
CH = dict(A=0, MAT=1, PRIM=2, TX=3, TY=4, TZ=5, TNX=6, TNY=7, TNZ=8, NX=9, NY=10, NZ=11, LX=12, LY=13, LZ=14,
          SUN=15, AO=16, GSH=17, GAO=18, RSH=19, DEPTH=20)


def ensure_tracer():
    src = os.path.join(HERE, 'tracer.c')
    if not os.path.exists(TRACER) or os.path.getmtime(TRACER) < os.path.getmtime(src):
        os.makedirs(os.path.dirname(TRACER), exist_ok=True)
        zig = os.path.join(HERE, '.bin', 'zigpkg', 'ziglang', 'zig.exe')
        cc = ['gcc'] if shutil.which('gcc') else ([zig, 'cc'] if os.path.exists(zig) else ['gcc'])
        subprocess.check_call(cc + ['-O3', '-w', '-o', TRACER, src, '-lm'])


def rot_matrix(rx=0, ry=0, rz=0):
    rx, ry, rz = (math.radians(a) for a in (rx, ry, rz))
    cx, sx, cy, sy, cz, sz = math.cos(rx), math.sin(rx), math.cos(ry), math.sin(ry), math.cos(rz), math.sin(rz)
    Rx = np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]])
    Ry = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]])
    Rz = np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])
    return Rz @ Ry @ Rx


class Prim:
    __slots__ = ('type', 'pos', 'size', 'R', 'mat', 'layer', 'k', 'tag', 'shadow', 'visible')

    def __init__(self, type, pos, size, R, mat, layer, k, tag, shadow=True, visible=True):
        self.type, self.pos, self.size, self.R, self.mat = type, np.array(pos, float), np.array(size, float), R, mat
        self.layer, self.k, self.tag, self.shadow, self.visible = layer, k, tag, shadow, visible

    def l2w(self):
        M = np.zeros((3, 4)); M[:, :3] = self.R @ np.diag(self.size / 2.0); M[:, 3] = self.pos
        return M


class Model:
    """Collects primitives. Sizes are FULL extents (w, d, h) in game px; pos is the centre.
    Cylinders/frustums/spheres: size = (diameter_x, diameter_y, height). Frustum k = top/bottom radius."""

    def __init__(self, name=''):
        self.name = name; self.prims = []; self._stack = [(np.eye(3), np.zeros(3), None)]
        self.points = {}   # named points (e.g. glow, muzzle) in model space, per layer

    class _Grp:
        def __init__(s, m, off, rz, layer, rx, ry):
            s.m, s.off, s.rz, s.layer, s.rx, s.ry = m, off, rz, layer, rx, ry

        def __enter__(s):
            R0, o0, l0 = s.m._stack[-1]
            R = R0 @ rot_matrix(s.rx, s.ry, s.rz); o = o0 + R0 @ np.array(s.off, float)
            s.m._stack.append((R, o, s.layer if s.layer is not None else l0)); return s.m

        def __exit__(s, *a):
            s.m._stack.pop()

    def group(self, off=(0, 0, 0), rz=0, layer=None, rx=0, ry=0):
        return Model._Grp(self, off, rz, layer, rx, ry)

    def add(self, type, pos, size, rot=(0, 0, 0), mat='stone', k=1.0, tag=None, shadow=True, visible=True):
        R0, o0, layer = self._stack[-1]
        R = R0 @ rot_matrix(*rot); p = o0 + R0 @ np.array(pos, float)
        self.prims.append(Prim(TYPES[type], p, size, R, mat, layer, k, tag, shadow, visible)); return self.prims[-1]

    def scale(self, f):
        for p in self.prims: p.pos = p.pos * f; p.size = p.size * f
        self.points = {k: (v[0] * f, v[1]) for k, v in self.points.items()}
        return self

    def point(self, name, pos):
        R0, o0, layer = self._stack[-1]
        self.points[name] = (o0 + R0 @ np.array(pos, float), layer)

    # convenience shapes
    def box(self, pos, size, mat='stone', rot=(0, 0, 0), **kw): return self.add('box', pos, size, rot, mat, **kw)
    def cyl(self, pos, d, h, mat='stone', rot=(0, 0, 0), dy=None, **kw): return self.add('cyl', pos, (d, dy or d, h), rot, mat, **kw)
    def sphere(self, pos, d, mat='bone', rot=(0, 0, 0), **kw):
        if np.isscalar(d): d = (d, d, d)
        return self.add('sphere', pos, d, rot, mat, **kw)
    def cone(self, pos, d, h, k, mat='stone', rot=(0, 0, 0), dy=None, **kw): return self.add('cone', pos, (d, dy or d, h), rot, mat, k=k, **kw)
    def wedge(self, pos, size, mat='stone', rot=(0, 0, 0), **kw): return self.add('wedge', pos, size, rot, mat, **kw)
    def pyramid(self, pos, size, mat='roof', rot=(0, 0, 0), **kw): return self.add('pyramid', pos, size, rot, mat, **kw)


def screen_bounds(prims, shadow=True):
    xs, ys = [], []
    for p in prims:
        M = p.l2w()
        for c in range(8):
            q = np.array([1 if c & 1 else -1, 1 if c & 2 else -1, 1 if c & 4 else -1, 1.0])
            w = M @ q
            xs.append(w[0]); ys.append(w[1] - C * w[2])
            if shadow and p.shadow:
                z = max(w[2], 0); g = w[:2] - SUN[:2] / SUN[2] * z
                xs.append(g[0]); ys.append(g[1])
    return min(xs), max(xs), min(ys), max(ys)


def turret_world(prims, angle, pivot):
    """Rotate layer prims about the vertical axis through pivot (x,y) by angle (rad, game atan2 convention)."""
    ca, sa = math.cos(angle), math.sin(angle)
    Rz = np.array([[ca, -sa, 0], [sa, ca, 0], [0, 0, 1]]); pv = np.array([pivot[0], pivot[1], 0.0])
    out = []
    for p in prims:
        q = Prim(p.type, Rz @ (p.pos - pv) + pv, p.size, Rz @ p.R, p.mat, p.layer, p.k, p.tag, p.shadow, p.visible)
        out.append(q)
    T = np.zeros((3, 4)); T[:, :3] = Rz.T; T[:, 3] = -Rz.T @ pv + pv
    return out, T


def trace(prims, box, P, SS=3, ao=(10, 12.0), ground=True, tex=None, flags=None):
    """box = (x0, y0, w_px, h_px) screen-space origin (game px) and size in final pixels."""
    ensure_tracer()
    x0, y0, W, H = box
    lines = ['%d %d %.6f %.6f %.8f %.8f' % (W * SS, H * SS, x0, y0, 1.0 / (P * SS), C),
             '%.8f %.8f %.8f' % tuple(SUN), '%d %.4f %d' % (ao[0], ao[1], 1 if ground else 0), str(len(prims))]
    I = np.hstack([np.eye(3), np.zeros((3, 1))])
    for i, p in enumerate(prims):
        fl = flags[i] if flags is not None else (1 if p.visible else 0) | (2 if p.shadow else 0)
        T = tex[i] if tex is not None and tex[i] is not None else I
        lines.append('%d %d %d %.6f ' % (p.type, i, fl, p.k) + ' '.join('%.7g' % v for v in p.l2w().ravel()) + ' ' +
                     ' '.join('%.7g' % v for v in np.asarray(T).ravel()))
    r = subprocess.run([TRACER], input=('\n'.join(lines) + '\n').encode(), stdout=subprocess.PIPE, check=True)
    G = np.frombuffer(r.stdout, dtype=np.float32).reshape(H * SS, W * SS, NCH)
    return G


def downsample(rgba, SS):
    """rgba float (H*SS, W*SS, 4) straight alpha -> premultiplied box filter -> straight alpha uint8."""
    H, W = rgba.shape[0] // SS, rgba.shape[1] // SS
    a = rgba[..., 3:4]; pm = np.concatenate([rgba[..., :3] * a, a], -1)
    pm = pm.reshape(H, SS, W, SS, 4).mean((1, 3))
    a = pm[..., 3:4]; rgb = np.where(a > 1e-6, pm[..., :3] / np.maximum(a, 1e-6), 0)
    out = np.concatenate([rgb, a], -1)
    return (np.clip(out, 0, 1) * 255 + .5).astype(np.uint8)


def lin(hexcol):
    h = hexcol.lstrip('#'); c = np.array([int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4)])
    return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)


def to_srgb(c):
    c = np.clip(c, 0, None)
    return np.where(c <= .0031308, c * 12.92, 1.055 * np.power(c, 1 / 2.4) - .055)
