# v18 data: whole-Hellas context DEM (~3.2 km, from the 200 m HRSC-MOLA blend overviews) + CTX regional mosaic at ~40 m (tile level 9)
import json, zlib, base64, io, os, numpy as np, rasterio, concurrent.futures as cf, urllib.request
from rasterio.windows import from_bounds
from rasterio.enums import Resampling
from PIL import Image
A = json.load(open('src/data/assets16.json'))
u = '/vsicurl/https://asc-pds-services.s3.us-west-2.amazonaws.com/mosaic/Mars/HRSC_MOLA_Blend/Mars_HRSC_MOLA_BlendDEM_Global_200mp_v2.tif'
W, E, S, N, step = 44.0, 97.0, -62.0, -22.0, 0.054
w, h = int(round((E - W) / step)), int(round((N - S) / step))
with rasterio.open(u) as d:
    win = from_bounds(W, S, E, N, d.transform)
    z = d.read(1, window=win, out_shape=(h, w), resampling=Resampling.average).astype(np.int16)
dz = np.diff(z, axis=1, prepend=0).astype(np.int16)
b64 = base64.b64encode(zlib.compress(dz.tobytes(), 9)).decode()
A['basin'] = {'w': w, 'h': h, 'lon0': W, 'lat0': N, 'dlon': (E - W) / w, 'dlat': -(N - S) / h, 'b64': b64, 'zmin': int(z.min()), 'zmax': int(z.max())}
print('basin', w, h, len(b64) // 1024, 'KB', z.min(), z.max())
# CTX level-9 tiles (512 px, 0.3515625° each) → crop to the analysis region
d9 = 0.3515625; ext = A['ctxRegion']['extent']; w0, s0, e0, n0 = ext
r0, r1 = int((90 - n0) // d9), int((90 - s0) // d9); c0, c1 = int((w0 + 180) // d9), int((e0 + 180) // d9)
def get(rc):
    r, c = rc; f = f'data_raw/t9/{r}_{c}.jpg'
    if not os.path.exists(f) or os.path.getsize(f) < 500:
        req = urllib.request.Request(f'https://astro.arcgis.com/arcgis/rest/services/OnMars/CTX1/MapServer/tile/9/{r}/{c}', headers={'User-Agent': 'hellas-recon-build'})
        open(f, 'wb').write(urllib.request.urlopen(req, timeout=60).read())
    return rc
with cf.ThreadPoolExecutor(12) as ex: list(ex.map(get, [(r, c) for r in range(r0, r1 + 1) for c in range(c0, c1 + 1)]))
def tile(r, c):
    f = f'data_raw/t9/{r}_{c}.jpg'
    try: return np.asarray(Image.open(f).convert('L').resize((512, 512)))
    except Exception: return np.full((512, 512), 128, np.uint8)
img = np.vstack([np.hstack([tile(r, c) for c in range(c0, c1 + 1)]) for r in range(r0, r1 + 1)])
top, left, px = 90 - r0 * d9, -180 + c0 * d9, d9 / 512
crop = img[int((top - n0) / px):int((top - s0) / px), int((w0 - left) / px):int((e0 - left) / px)]
im = Image.fromarray(crop); buf = io.BytesIO(); im.save(buf, 'JPEG', quality=70, optimize=True, progressive=True)
A['ctxRegion'] = {'extent': ext, 'w': im.width, 'h': im.height, 'b64': base64.b64encode(buf.getvalue()).decode()}
print('ctxRegion', im.size, len(buf.getvalue()) // 1024, 'KB')
json.dump(A, open('src/data/assets18.json', 'w'))
