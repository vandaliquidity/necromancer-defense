"""Contact sheet of baked buildings composited on dark ground: python3 tools/baker/preview.py out.png [names...]"""
import os, sys, json
from PIL import Image, ImageDraw

def tframe(t, l, k):
    i = l * t['dirs'] + k; c, r = i % t['cols'], i // t['cols']
    return (c * t['w'], r * t['h'], (c + 1) * t['w'], (r + 1) * t['h'])
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
D = os.path.join(ROOT, 'assets', 'baked')
man = json.load(open(os.path.join(D, 'manifest.json')))
out = sys.argv[1]; names = sys.argv[2:] or list(man['bld'])
cells = []
for n in names:
    M = man['bld'][n]; S = Image.open(os.path.join(D, n + '.webp')).convert('RGBA')
    T = Image.open(os.path.join(D, n + '_t.webp')).convert('RGBA') if 't' in M else None
    for d in (0, 1):
        for l in range(M['cols']):
            for k in ([0, 4, 8, 12, 20, 28] if (T and d == 0) else [None]):
                W = 200; cv = Image.new('RGBA', (W, W), (44, 38, 36, 255))
                ax, ay = W / 2, W * .66
                b = S.crop((l * M['w'], d * M['h'], (l + 1) * M['w'], (d + 1) * M['h']))
                cv.alpha_composite(b, (int(ax - M['ax']), int(ay - M['ay'])))
                if k is not None:
                    t = M['t']; f = T.crop(tframe(t, l, k))
                    cv.alpha_composite(f, (int(ax - t['ax']), int(ay - t['ay'])))
                ImageDraw.Draw(cv).text((4, 4), '%s L%d %s%s' % (n, l, 'dmg' if d else '', '' if k is None else ' a%d' % k), fill=(200, 200, 200, 255))
                cells.append(cv)
cols = 6; rows = (len(cells) + cols - 1) // cols
sheet = Image.new('RGBA', (cols * 200, rows * 200), (20, 20, 20, 255))
for i, c in enumerate(cells): sheet.paste(c, ((i % cols) * 200, (i // cols) * 200))
sheet.save(out)
