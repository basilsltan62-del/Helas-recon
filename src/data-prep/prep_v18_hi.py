# 5 m CTX boxes (tile level 12) around the three decision sites and their science targets
import json, io, os, base64, sys, numpy as np, urllib.request, concurrent.futures as cf
from PIL import Image
A = json.load(open('src/data/assets18.json')); boxes = json.loads(sys.argv[1]); d = 180 / 2 ** 12; hi = []
def get(rc):
    r, c = rc; f = f'data_raw/t12/{r}_{c}.jpg'
    if not os.path.exists(f) or os.path.getsize(f) < 500:
        req = urllib.request.Request(f'https://astro.arcgis.com/arcgis/rest/services/OnMars/CTX1/MapServer/tile/12/{r}/{c}', headers={'User-Agent': 'hellas-recon-build'}); open(f, 'wb').write(urllib.request.urlopen(req, timeout=60).read())
for (w, s, e, n) in boxes:
    r0, r1, c0, c1 = int((90 - n) // d), int((90 - s) // d), int((w + 180) // d), int((e + 180) // d)
    with cf.ThreadPoolExecutor(12) as ex: list(ex.map(get, [(r, c) for r in range(r0, r1 + 1) for c in range(c0, c1 + 1)]))
    def tile(r, c):
        try: return np.asarray(Image.open(f'data_raw/t12/{r}_{c}.jpg').convert('L').resize((512, 512)))
        except Exception: return np.full((512, 512), 128, np.uint8)
    img = np.vstack([np.hstack([tile(r, c) for c in range(c0, c1 + 1)]) for r in range(r0, r1 + 1)]); top, left, px = 90 - r0 * d, -180 + c0 * d, d / 512
    crop = img[int((top - n) / px):int((top - s) / px), int((w - left) / px):int((e - left) / px)]; im = Image.fromarray(crop); buf = io.BytesIO(); im.save(buf, 'JPEG', quality=68, optimize=True, progressive=True)
    hi.append({'extent': [w, s, e, n], 'w': im.width, 'h': im.height, 'b64': base64.b64encode(buf.getvalue()).decode()}); print('box', im.size, len(buf.getvalue()) // 1024, 'KB')
A['ctxHi'] = hi; json.dump(A, open('src/data/assets18.json', 'w'))
