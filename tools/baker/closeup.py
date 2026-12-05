"""Close-up of one building (top level, intact) + turret at angle k: python3 tools/baker/closeup.py name out.png [level] [dir] [damaged]"""
import os, sys, json
from PIL import Image
def tframe(t, l, k):
    i = l * t['dirs'] + k; c, r = i % t['cols'], i // t['cols']
    return (c * t['w'], r * t['h'], (c + 1) * t['w'], (r + 1) * t['h'])
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')); D = os.path.join(ROOT, 'assets', 'baked')
man = json.load(open(os.path.join(D, 'manifest.json')))
n = sys.argv[1]; M = man['bld'][n]; l = int(sys.argv[3]) if len(sys.argv) > 3 else M['cols'] - 1
k = int(sys.argv[4]) if len(sys.argv) > 4 else 28; d = int(sys.argv[5]) if len(sys.argv) > 5 else 0
S = Image.open(os.path.join(D, n + '.webp')).convert('RGBA')
cv = Image.new('RGBA', (M['w'] + 20, M['h'] + 20), (52, 44, 40, 255))
cv.alpha_composite(S.crop((l * M['w'], d * M['h'], (l + 1) * M['w'], (d + 1) * M['h'])), (10, 10))
if 't' in M:
    T = Image.open(os.path.join(D, n + '_t.webp')).convert('RGBA'); t = M['t']
    cv.alpha_composite(T.crop(tframe(t, l, k)), (10 + int(M['ax'] - t['ax']), 10 + int(M['ay'] - t['ay'])))
cv.save(sys.argv[2])
