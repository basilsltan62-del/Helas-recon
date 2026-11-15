# HELLAS RECON v19 — extra measured layers: OMEGA global maps (ESA PSA, Ody et al. 2012; Carter et al. 2013), cropped to the Hellas study box.
import numpy as np, json, base64, zlib, csv, math, os
R='pre/raw19/'; out={}
SC={'NNPHS':(6.8393632054e-01,1.0866524335e-05),'BD530':(1.2999182165e-01,3.9675827702e-06),'PYX':(5.9983480522e-02,1.5256060329e-06),'ALB':(5.2414565669e-01,1.4522365285e-05)}
L0, S0 = 5050, 10640   # first line / sample (0-based) of the downloaded crop
for k,(off,sc) in SC.items():
    a=np.load(R+f'omega_{k}.npy')  # int16, -32768 missing
    h,w=a.shape
    out[k]={'w':w,'h':h,'lon0':(S0-7199.5)/40,'lat0':(3599.5-L0)/40,'d':0.025,'off':off,'sc':sc,'miss':-32768,
            'b64':base64.b64encode(zlib.compress(a.astype('<i2').tobytes(),9)).decode()}
    v=a[a!=-32768]*sc+off; print(k,w,h,out[k]['lon0'],out[k]['lat0'],'valid',round((a!=-32768).mean(),3))
# hydrated-mineral detections (Carter et al. 2013) within ~25° of the box centre, with distance
c=(-38.3,89.0); sites=[]
for row in csv.reader(open(R+'HYDROUS_SITES_GEO_MAP.CSV')):
    lon,lat=float(row[0]),float(row[1]); 
    d=3396.19*math.acos(max(-1,min(1,math.sin(math.radians(lat))*math.sin(math.radians(c[0]))+math.cos(math.radians(lat))*math.cos(math.radians(c[0]))*math.cos(math.radians(lon-c[1])))))
    if d<1500: sites.append([round(lon,3),round(lat,3),(row[2] or '').strip(),(row[3] or '').strip(),round(d)])
sites.sort(key=lambda s:s[4]); out['hydSites']=sites; print('hydrous sites <1500 km:',len(sites),'nearest',sites[:3])
g=json.load(open(R+'omega_global_pct.json')) if os.path.exists(R+'omega_global_pct.json') else None
out['omegaGlobal']=g
json.dump({'omega':out},open('src/data/assets19x.json','w'))
print('size KB',os.path.getsize('src/data/assets19x.json')//1024)
