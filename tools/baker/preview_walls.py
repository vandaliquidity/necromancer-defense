"""Composite test of auto-tiled walls: python3 tools/baker/preview_walls.py out.png [lvl] [stage]"""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from PIL import Image
from multiprocessing import Pool
import baker, walls

LAYOUT = ["..#######..",
          "..#.....#..",
          "..#..####..",
          "..#.....#..",
          "####..#.#..",
          "......#....",
          "...#..###.."]
P = 2.0


def job(a):
    mask, lvl, st = a
    m = walls.bone_wall(mask, lvl, st)
    box = (-34, -80, int(74 * P), int(114 * P))
    return walls.render_piece(m, box, P, 2, walls.own_region(mask, 16), walls.STAGE_DMG[st], ao=(5, 12.0))


if __name__ == '__main__':
    baker.ensure_tracer()
    out = sys.argv[1]; lvl = int(sys.argv[2]) if len(sys.argv) > 2 else 0; stg = sys.argv[3] if len(sys.argv) > 3 else '0'
    cells = []
    for j, row in enumerate(LAYOUT):
        for i, c in enumerate(row):
            if c != '#': continue
            g = lambda x, y: 0 <= y < len(LAYOUT) and 0 <= x < len(LAYOUT[y]) and LAYOUT[y][x] == '#'
            mask = (1 if g(i, j - 1) else 0) | (2 if g(i + 1, j) else 0) | (4 if g(i, j + 1) else 0) | (8 if g(i - 1, j) else 0)
            st = (i + j) % 4 if stg == 'mix' else int(stg)
            cells.append((i, j, mask, st))
    with Pool(8) as p: imgs = p.map(job, [(m, lvl, st) for _, _, m, st in cells])
    W = int(len(LAYOUT[0]) * 32 * P + 200); H = int(len(LAYOUT) * 32 * P + 260)
    sheet = Image.new('RGBA', (W, H), (58, 52, 44, 255))
    for (i, j, m, st), a in sorted(zip(cells, imgs), key=lambda q: q[0][1]):
        x = int(100 + (i * 32 + 16 - 34) * P); y = int(180 + (j * 32 + 16 - 80) * P)
        sheet.alpha_composite(Image.fromarray(a), (x, y))
    sheet.save(out)
