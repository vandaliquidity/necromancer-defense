"""One cell per building (highest level, intact + damaged, turret at ~-45deg): python3 tools/baker/gallery.py out.png [scale]"""
import os, sys, json
from PIL import Image, ImageDraw

def tframe(t, l, k):
    i = l * t['dirs'] + k; c, r = i % t['cols'], i // t['cols']
    return (c * t['w'], r * t['h'], (c + 1) * t['w'], (r + 1) * t['h'])
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
D = os.path.join(ROOT, 'assets', 'baked'); man = json.load(open(os.path.join(D, 'manifest.json')))
sc = float(sys.argv[2]) if len(sys.argv) > 2 else 1.0
cells = []
for n, M in man['bld'].items():
    S = Image.open(os.path.join(D, n + '.webp')).convert('RGBA')
    T = Image.open(os.path.join(D, n + '_t.webp')).convert('RGBA') if 't' in M else None
    for d in (0, 1):
        l = M['cols'] - 1; W = 260 if n in ('base', 'merc') else 190
        cv = Image.new('RGBA', (W, 260), (48, 40, 36, 255)); ax, ay = W / 2, 260 * .72
        cv.alpha_composite(S.crop((l * M['w'], d * M['h'], (l + 1) * M['w'], (d + 1) * M['h'])), (int(ax - M['ax']), int(ay - M['ay'])))
        if T:
            t = M['t']; k = 28
            cv.alpha_composite(T.crop(tframe(t, l, k)), (int(ax - t['ax']), int(ay - t['ay'])))
        ImageDraw.Draw(cv).text((4, 4), n + (' dmg' if d else ''), fill=(220, 220, 220, 255)); cells.append(cv)
x = 0; rows = [[]]; maxw = 1600
for c in cells:
    if sum(i.width for i in rows[-1]) + c.width > maxw: rows.append([])
    rows[-1].append(c)
sheet = Image.new('RGBA', (maxw, 260 * len(rows)), (20, 20, 20, 255))
for r, row in enumerate(rows):
    x = 0
    for c in row: sheet.paste(c, (x, r * 260)); x += c.width
if sc != 1: sheet = sheet.resize((int(sheet.width * sc), int(sheet.height * sc)), Image.LANCZOS)
sheet.save(sys.argv[1])
