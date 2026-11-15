import numpy as np, json, zlib, base64, math
from scipy import ndimage
from dbfread import DBF
a=np.load('data_raw/dem200.npy').astype(np.int16); m=json.load(open('data_raw/dem200.json'))
H,W=a.shape
# --- DEM pack: row-wise delta, zlib
d=a.copy().astype(np.int32); d[:,1:]=a[:,1:].astype(np.int32)-a[:,:-1].astype(np.int32)
assert np.abs(d[:,1:]).max()<32767
raw=d.astype('<i2').tobytes(); z=zlib.compress(raw,9)
print('DEM',H,W,'raw',len(raw),'zlib',len(z))
dem=dict(w=W,h=H,lon0=m['lon0'],lat0=m['lat0'],dlon=m['dlon'],dlat=m['dlat'],
  zmin=int(a.min()),zmax=int(a.max()),encoding='int16 row-delta, zlib',b64=base64.b64encode(z).decode())
# --- IAU features within box (+margin for names)
lon_min,lon_max=m['lon0'],m['lon0']+W*m['dlon']; lat_max,lat_min=m['lat0'],m['lat0']+H*m['dlat']
print('box lon',lon_min,lon_max,'lat',lat_min,lat_max)
feats=[]
for r in DBF('data_raw/nom/MARS_nomenclature_center_pts.dbf',encoding='utf-8'):
    lat=float(r['center_lat']); lon=float(r['center_lon']); lon=lon-360 if lon>180 else lon
    if lat_min-1.2<=lat<=lat_max+0.8 and lon_min-1.2<=lon<=lon_max+1.2:
        feats.append(dict(name=r['clean_name'],lat=round(lat,4),lon=round(lon,4),diam_km=round(float(r['diameter'] or 0),2),
          type=r['type'],inside=bool(lat_min<=lat<=lat_max and lon_min<=lon<=lon_max),
          bbox=[r['min_lat'],r['max_lat'],r['min_lon'],r['max_lon']],approved=str(r['approvaldt'])[:10],link=r['link']))
print('IAU features',len(feats),[f['name'] for f in feats if f['inside']])
# --- DEM-derived high points (candidate landmarks)
af=a.astype(float)
mx=ndimage.maximum_filter(af,size=31)  # ~6 km window
mn=ndimage.minimum_filter(af,size=31)
pk=(af==mx)&((af-mn)>=120)
ys,xs=np.nonzero(pk)
cand=sorted([(af[y,x]-mn[y,x],y,x) for y,x in zip(ys,xs)],reverse=True)
sel=[]
for prom,y,x in cand:
    if y<8 or x<8 or y>H-9 or x>W-9: continue
    if all((y-yy)**2+(x-xx)**2>45**2 for _,yy,xx in sel): sel.append((prom,y,x))
    if len(sel)>=36: break
lm=[]
for k,(prom,y,x) in enumerate(sel):
    lat=m['lat0']+(y+0.5)*m['dlat']; lon=m['lon0']+(x+0.5)*m['dlon']
    near=None
    for f in feats:
        if 'Crater' in f['type'] and f['diam_km']>0:
            dkm=math.hypot((lat-f['lat'])*59.27,(lon-f['lon'])*59.27*math.cos(math.radians(lat)))
            if dkm<=f['diam_km']*0.75: near=f['name']
    lm.append(dict(id=f'HR-L{k+1:03d}',lat=round(lat,5),lon=round(lon,5),elev_m=int(a[y,x]),prominence_m=int(prom),near=near))
print('landmarks',len(lm), lm[:3])
sw=json.load(open('data_raw/swim_box.json'))
out=dict(dem=dem,iau=feats,landmarks=lm,swim=sw)
json.dump(out,open('src/data/assets.json','w'))
import os; print('assets.json KB',os.path.getsize('src/data/assets.json')//1024)
