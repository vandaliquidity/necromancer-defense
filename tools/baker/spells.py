"""v5.8.0 spell props, ray-traced into the fx sheet: erupting bone spikes, grasping skeletal hands, frost crystals.
They are drawn by spell-fx.js (grown out of the ground by scaling the sprite from its base)."""
import math, random
import numpy as np
from baker import Model, trace, downsample
from materials import shade
import bones

BOX = (-20, -36, 128, 128)   # 40 x 40 game px at P = 3.2; the ground point sits at px (64, 115) of the cell
PS = 3.2


def _mound(m, R, r=9):
    m.sphere((0, 0, -2.2), (r * 1.6, r * 1.2, 5), 'soil')
    for i in range(R.randint(4, 7)):
        a = R.random() * math.tau; d = R.uniform(r * .6, r * 1.3)
        m.box((math.cos(a) * d, math.sin(a) * d, .4), (R.uniform(2, 4.5), R.uniform(1.5, 3.5), R.uniform(.8, 1.8)), 'rubble', rot=(R.uniform(-20, 20), R.uniform(-20, 20), R.uniform(0, 90)))


def spike_model(seed):
    R = random.Random(seed); m = Model('bspike'); _mound(m, R)
    n = R.randint(2, 3)
    for i in range(n):
        a = R.random() * math.tau; off = 0 if i == 0 else R.uniform(3, 6)
        bx, by = math.cos(a) * off, math.sin(a) * off
        h = R.uniform(19, 25) if i == 0 else R.uniform(10, 16)
        lean = R.uniform(.15, .45); la = a if i else R.random() * math.tau
        tip = (bx + math.cos(la) * h * lean, by + math.sin(la) * h * lean, h)
        mid = (bx + (tip[0] - bx) * .45 + math.cos(la + 1.4) * 1.5, by + (tip[1] - by) * .45 + math.sin(la + 1.4) * 1.5, h * .45)
        d0 = R.uniform(4.6, 6.0) if i == 0 else R.uniform(3, 4)
        bones.limb(m, (bx, by, -1), mid, d0, d0 * .62); bones.limb(m, mid, tip, d0 * .62, .25)
        m.sphere(mid, d0 * .7, 'bone')
    if R.random() < .5: bones.skull(m, (R.uniform(-6, 6), R.uniform(3, 7), 1.6), .42, R.uniform(0, 360), 'void')
    return m


def hand_model(seed):
    R = random.Random(seed); m = Model('bhand'); _mound(m, R, 8)
    tilt = R.uniform(-.25, .25); g = R.uniform(.55, 1.0)          # g: how far the fingers are curled (grasp)
    wrist = np.array([tilt * 6, 0, 11.0])
    bones.limb(m, (0, -1.2, -2), tuple(wrist + (0, -.6, 0)), 2.6, 2.0); bones.limb(m, (0, 1.2, -2), tuple(wrist + (0, .6, 0)), 2.2, 1.7)
    m.box(tuple(wrist + (0, 0, 2.6)), (2.0, 6.2, 5.0), 'bone', rot=(0, tilt * 20, 0))
    for k, yo in enumerate((-2.4, -.8, .8, 2.4)):
        base = wrist + (0, yo, 5.2); L = (3.2, 3.6, 3.4, 2.8)[k]; pts = [base.copy()]; ang = 0.0; p = base.copy()
        for j in range(3):
            ang += g * .75; p = p + np.array([math.sin(ang) * L, yo * .05, math.cos(ang) * L]); pts.append(p.copy()); L *= .78
        bones.chain(m, pts, 1.15, .55)
    th = wrist + (0, -3.2, 2.0); bones.chain(m, [th, th + (1.6, -1.8, 2.2), th + (2.8, -1.2, 4.2)], 1.2, .6)
    return m


def ice_model(seed):
    R = random.Random(seed); m = Model('icesp'); m.sphere((0, 0, -2), (13, 10, 4), 'rubble')
    for i in range(R.randint(4, 6)):
        a = R.random() * math.tau; off = 0 if i == 0 else R.uniform(2.5, 6.5); h = R.uniform(18, 28) if i == 0 else R.uniform(8, 16)
        m.cone((math.cos(a) * off, math.sin(a) * off, h / 2 - 1), R.uniform(3.6, 5.6), h, .05, 'frost' if i % 3 == 0 else 'dstone',
               rot=(R.uniform(-22, 22), R.uniform(-22, 22), R.uniform(0, 90)))
    return m


def render(m):
    G = trace(m.prims, BOX, PS, 3, ao=(8, 6.0))
    return downsample(shade(G, m.prims), 3)


def items():
    out = []
    for i in range(4): out.append(('bspike', render(spike_model(600 + i))))
    for i in range(3): out.append(('bhand', render(hand_model(700 + i))))
    for i in range(3): out.append(('icesp', render(ice_model(800 + i))))
    return out
