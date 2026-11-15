"""v14 data prep: THEMIS thermal inertia, Robbins craters, HiRISE footprints, SIM3292 geology, offline CTX demo mosaic.
All sources fetched live from USGS / Esri services; outputs merged into src/data/assets.json."""
import json, math, zlib, base64, io, os, sys
import numpy as np, rasterio
from rasterio.windows import Window
from PIL import Image

ROOT = '/home/claude/hellas'; AUD = sys.argv[1]
m = json.load(open(f'{ROOT}/data_raw/dem200.json')); H, W = m['height'], m['width']
assets = json.load(open(f'{ROOT}/src/data/assets.json'))
lat_c = m['lat0'] + (np.arange(H) + 0.5) * m['dlat']; lon_c = m['lon0'] + (np.arange(W) + 0.5) * m['dlon']

# ---- 1. THEMIS quantitative thermal inertia (Christensen/Fergason; USGS mosaic 60S060E, 100 m/px) ----
u = '/vsicurl/https://asc-astropedia.s3.us-west-2.amazonaws.com/Mars/Odyssey/THEMIS-Global-Thermal-Inertia-Mosaic/Quantitative-32-Bit/THEMIS_TI_Mosaic_Quant_60S060E_100mpp.cub'
R = 3396190.0; k = R * math.pi / 180
cache = f'{ROOT}/data_raw/ti_window.npz'
if os.path.exists(cache):
    z_ = np.load(cache); A = z_['A']; c0, r0 = int(z_['c0']), int(z_['r0']); Tt = z_['T']
    x = lon_c * k; y = lat_c * k; cols = (x - Tt[2]) / Tt[0]; rows = (y - Tt[5]) / Tt[4]
else:
  with rasterio.open(u) as s:
    T = s.transform; nod = s.nodata
    x = lon_c * k; y = lat_c * k
    cols = (x - T.c) / T.a; rows = (y - T.f) / T.e
    c0, c1 = int(cols.min()) - 2, int(cols.max()) + 3; r0, r1 = int(rows.min()) - 2, int(rows.max()) + 3
    A = s.read(1, window=Window(c0, r0, c1 - c0, r1 - r0)).astype(np.float64)
    np.savez_compressed(cache, A=A.astype(np.float32), c0=c0, r0=r0, T=np.array([T.a, T.b, T.c, T.d, T.e, T.f]))
A = A.astype(np.float64); A[(A <= 0) | (A > 5000) | ~np.isfinite(A)] = np.nan
cc = cols - c0; rr = rows - r0
ti = np.full((H, W), np.nan)
for di in (-0.5, 0.5):
    pass
# 2×2 block mean around each 200 m cell centre (100 m source)
ci = np.floor(cc - 0.5).astype(int); ri = np.floor(rr - 0.5).astype(int)
stack = np.stack([A[np.ix_(ri + a, ci + b)] for a in (0, 1) for b in (0, 1)])
with np.errstate(all='ignore'): ti = np.nanmean(stack, axis=0)
valid = np.isfinite(ti)
print('TI valid %.1f%%' % (100 * valid.mean()), 'p5/50/95', np.nanpercentile(ti, [5, 50, 95]).round(0))
lo, hi = math.log(30), math.log(2000)
q = np.zeros((H, W), np.uint8)
q[valid] = np.clip(np.round((np.log(np.clip(ti[valid], 30, 2000)) - lo) / (hi - lo) * 254) + 1, 1, 255)
assets['ti'] = {'w': W, 'h': H, 'enc': 'u8log', 'lnMin': lo, 'lnMax': hi, 'b64': base64.b64encode(zlib.compress(q.tobytes(), 9)).decode(),
                'src': 'THEMIS_TI_Mosaic_Quant_60S060E_100mpp (USGS Astrogeology; Christensen et al.)'}

# ---- 2. Robbins & Hynek 2012 craters >= 1 km (USGS pygeoapi) ----
rob = json.load(open(f'{AUD}/rob.json'))
assets['craters'] = [{'id': f['properties']['craterid'], 'lat': round(f['properties']['lat'], 4), 'lon': round(f['properties']['lon_e'], 4), 'D': f['properties']['diamkm']}
                     for f in rob['features']]

# ---- 3. HiRISE RED observation footprints (PDS ODE via USGS pygeoapi) ----
hir = json.load(open(f'{AUD}/hir.json')); fp = []
for f in hir['features']:
    p = f['properties']
    if not p['productid'].endswith('_RED'): continue
    g = f['geometry']; ring = g['coordinates'][0] if g['type'] == 'Polygon' else g['coordinates'][0][0]
    fp.append({'id': p['productid'].replace('_RED', ''), 'date': (p.get('utcstart') or '')[:10], 'ls': p.get('sollong'), 'inc': p.get('inangle'), 'em': p.get('emangle'),
               'ring': [[round(a, 4), round(b, 4)] for a, b in ring]})
assets['hirise'] = fp

# ---- 4. Global geologic map SIM 3292 (Tanaka et al. 2014), clipped ----
from shapely.geometry import shape, box, mapping
geo = json.load(open(f'{AUD}/geo.json')); bb = box(m['lon0'] - 0.05, m['lat0'] + H * m['dlat'] - 0.05, m['lon0'] + W * m['dlon'] + 0.05, m['lat0'] + 0.05); units = []
for f in geo['features']:
    gg = shape(f['geometry']).buffer(0).intersection(bb).simplify(0.004)
    if gg.is_empty: continue
    polys = [gg] if gg.geom_type == 'Polygon' else [p for p in getattr(gg, 'geoms', []) if p.geom_type == 'Polygon']
    for pgn in polys:
        if pgn.area < 1e-4: continue
        units.append({'unit': f['properties']['unit'], 'desc': f['properties']['unitdesc'],
                      'rings': [[[round(a, 4), round(b, 4)] for a, b in pgn.exterior.coords]] + [[[round(a, 4), round(b, 4)] for a, b in r.coords] for r in pgn.interiors]})
assets['geology'] = units
print('craters', len(assets['craters']), 'hirise', len(fp), 'geo polys', len(units), sorted(set(u_['unit'] for u_ in units)))

# ---- 5. offline CTX demo mosaic (Murray Lab CTX via Esri OnMars, level 12 -> ~10 m/px) ----
L = 12; d = 512 * 0.3515625 / 2 ** L; td = f'{ROOT}/../sample/tiles'
rs = sorted({int(f.split('_')[1]) for f in os.listdir(td) if f.startswith('12_')}); cs = sorted({int(f.split('_')[2][:-4]) for f in os.listdir(td) if f.startswith('12_')})
img = np.vstack([np.hstack([np.asarray(Image.open(f'{td}/12_{r}_{c}.png').convert('L')) for c in cs]) for r in rs])
top = 90 - rs[0] * d; left = -180 + cs[0] * d; bottom = 90 - (rs[-1] + 1) * d; right = -180 + (cs[-1] + 1) * d
im = Image.fromarray(img).resize((img.shape[1] // 2, img.shape[0] // 2), Image.LANCZOS)
buf = io.BytesIO(); im.save(buf, 'JPEG', quality=80, optimize=True, progressive=True)
assets['ctxDemo'] = {'extent': [left, bottom, right, top], 'w': im.width, 'h': im.height, 'b64': base64.b64encode(buf.getvalue()).decode()}
print('ctx demo', im.size, len(buf.getvalue()) // 1024, 'KB', [round(v, 4) for v in (left, bottom, right, top)])
json.dump(assets, open(f'{ROOT}/src/data/assets.json', 'w'), separators=(',', ':'))
print('assets.json', os.path.getsize(f'{ROOT}/src/data/assets.json') // 1024, 'KB')
