"""Quick look at v5.8 unit models: python3 tools/baker/preview_units.py out.png name [name...]
Rows: stages 0-2 (+ ruin); columns: headings 0, 45, 90, 135, 180, 270 deg at walk phase 0 / .25, and the strike pose."""
import sys, os, math
import numpy as np
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from multiprocessing import Pool
import rig, bosses
BB = {}


def _init(bb):
    BB.update(bb)


def cell(args):
    name, stage, h, ph, atk, ruin = args
    f = lambda ph, a, st: bosses.build(name, ph, a, st)
    if ruin is not None:
        prims = rig.collapse(f(0, 0, 2).prims, ruin, 7, 40)
    else:
        prims = f(ph, atk, stage).prims
    S = 2.0
    import json
    bb = BB[name]
    box = (bb[0], bb[2], int((bb[1] - bb[0]) * S), int((bb[3] - bb[2]) * S))
    img = rig.render_unit(prims, math.radians(h), box, S, 2, ao=(4, 12.0), damage=(0, .5, 1)[stage] if ruin is None else 1)
    return img


if __name__ == "__main__":
    import baker; baker.ensure_tracer()
    out = sys.argv[1]; names = sys.argv[2:]
    jobs = []
    for n in names:
        f = lambda ph, a, st, n=n: bosses.build(n, ph, a, st)
        BB[n] = rig.bounds_for([(f(ph, a, 0).prims, math.radians(h)) for h in range(0, 360, 45) for ph, a in ((0, 0), (.25, 0), (0, 1))])
    for n in names:
        for st in range(3):
            for (h, ph, atk) in [(0, 0, 0), (45, .25, 0), (90, .5, 0), (135, .75, 0), (210, .25, 0), (300, 0, 0), (20, 0, 1)]:
                jobs.append((n, st, h, ph, atk, None))
        for r in range(3): jobs.append((n, 2, 30 + r * 40, 0, 0, r))
    with Pool(8, initializer=_init, initargs=(BB,)) as p: imgs = p.map(cell, jobs)
    W, H = imgs[0].shape[1], imgs[0].shape[0]; cols = 7; rows = (len(imgs) + cols - 1) // cols
    sheet = Image.new('RGBA', (cols * W, rows * H), (52, 46, 40, 255))
    for i, a in enumerate(imgs):
        im = Image.fromarray(a); sheet.alpha_composite(im, ((i % cols) * W, (i // cols) * H))
    sheet = sheet.resize((int(sheet.width * .6), int(sheet.height * .6)), Image.LANCZOS)
    sheet.save(out)
