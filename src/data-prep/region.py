import json, numpy as np, io, base64, os
from PIL import Image
from scipy import ndimage
import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
from shapely.geometry import LineString
m = json.load(open('/home/claude/hellas/data_raw/dem200.json')); H, W = m['height'], m['width']
s = m['lat0'] + H * m['dlat']; n = m['lat0']; w = m['lon0']; e = m['lon0'] + W * m['dlon']
L = 8; d = 512 * 0.3515625 / 2 ** L; px = d / 512
rows = sorted({int(l.split()[0]) for l in open('tiles8.txt')}); cols = sorted({int(l.split()[1]) for l in open('tiles8.txt')})
def tile(r, c):
    f = f't8/{r}_{c}.jpg'
    return np.asarray(Image.open(f).convert('L')) if os.path.exists(f) and os.path.getsize(f) > 1000 else np.full((512, 512), 128, np.uint8)
img = np.vstack([np.hstack([tile(r, c) for c in cols]) for r in rows])
top = 90 - rows[0] * d; left = -180 + cols[0] * d
crop = img[int((top - n) / px):int((top - s) / px), int((w - left) / px):int((e - left) / px)]
im = Image.fromarray(crop); buf = io.BytesIO(); im.save(buf, 'JPEG', quality=72, optimize=True, progressive=True)
ctx = {'extent': [w, s, e, n], 'w': im.width, 'h': im.height, 'b64': base64.b64encode(buf.getvalue()).decode()}
print('region ctx', im.size, len(buf.getvalue()) // 1024, 'KB')
z = np.load('/home/claude/hellas/data_raw/dem200.npy').astype(float); zs = ndimage.gaussian_filter(z, 1.3)
lon = m['lon0'] + (np.arange(W) + .5) * m['dlon']; lat = m['lat0'] + (np.arange(H) + .5) * m['dlat']
levels = np.arange(-5600, -3600, 100); cs = plt.contour(lon, lat, zs, levels=levels)
out = []
for lev, segs in zip(cs.levels, cs.allsegs):
    lines = []
    for sg in segs:
        if len(sg) < 6: continue
        ls = LineString(sg).simplify(0.0012)
        if ls.length < 0.02: continue
        lines.append([round(v, 4) for xy in ls.coords for v in xy])
    out.append({'z': int(lev), 'idx': int(lev) % 500 == 0, 'lines': lines})
js = json.dumps(out, separators=(',', ':')); print('contours', sum(len(o['lines']) for o in out), 'lines', len(js) // 1024, 'KB')
json.dump({'ctxRegion': ctx, 'contours': out}, open('region.json', 'w'), separators=(',', ':'))
