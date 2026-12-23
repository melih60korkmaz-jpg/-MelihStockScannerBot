# Gerçek dünya haritasını üretir: src/dunya.js. Kaynak: Natural Earth (kamu malı), Türkiye bakış açısı sınırları.
# python3 tools/dunya_uret.py KAYNAK_KLASORU [önizleme.png]
#   tur.json   = ne_10m_admin_0_countries_tur.geojson · sehir.json = ne_50m_populated_places_simple.geojson
#   r/NE2_50M_SR_W/NE2_50M_SR_W.tif = Natural Earth II kabartma (naturalearth.s3.amazonaws.com/50m_raster)
import numpy as np, json, base64, io, sys, math
import shapely
from shapely.geometry import shape, LineString, MultiLineString, Point
from shapely.ops import linemerge
from scipy import ndimage as nd
from skimage.graph import MCP_Geometric
from skimage import measure
from PIL import Image, ImageDraw, ImageEnhance
Image.MAX_IMAGE_PIXELS=None
K=sys.argv[1]; W=1000.; UST,ALT=83.8,-80.
ml=lambda f:1.25*np.log(np.tan(np.pi/4+.4*np.radians(f)))
Y0=ml(UST);H=float((Y0-ml(ALT))/(2*np.pi)*W)
def pr(a): a=np.asarray(a,float);return np.c_[(a[:,0]+180)/360*W,(Y0-ml(np.clip(a[:,1],-89,89)))/(2*np.pi)*W]
F=json.load(open(K+'/tur.json'))['features']
gs=[shapely.transform(shape(f['geometry']),pr) for f in F]
gs=[shapely.make_valid(g) for g in gs]
gs=list(shapely.coverage_simplify(np.array(gs,object),.3))
OYUN={}  # sahip kod -> özellik
def oyunda(p): return p['TYPE'] in('Sovereign country','Sovereignty') or p['ADM0_A3'] in('CHN','ISR','PSX','FRA','FIN','KOS','DNK','GBR','NLD','USA','AUS','NZL')
AD={'CHN':'Çin','TWN':'Tayvan','USA':'ABD','GBR':'Birleşik Krallık','CYN':'KKTC','CYP':'Güney Kıbrıs','CZE':'Çekya','ZAF':'Güney Afrika','COD':'Kongo DC','COG':'Kongo','CAF':'Orta Afrika','BLR':'Belarus','DOM':'Dominik Cum.','ARE':'BAE','BIH':'Bosna Hersek'}
KITA={'Europe':'Avrupa','Asia':'Asya','Africa':'Afrika','North America':'Kuzey Amerika','South America':'Güney Amerika','Oceania':'Okyanusya','Antarctica':'Antarktika','Seven seas (open ocean)':'Ada ülkesi'}
sov={}
for f in F:
    p=f['properties']
    if oyunda(p): sov[p['SOV_A3']]=p['ADM0_A3']; OYUN[p['ADM0_A3']]=p
def yol(g):
    ps=[q for q in (g.geoms if hasattr(g,'geoms') else [g]) if q.geom_type=='Polygon'];ps.sort(key=lambda q:-q.area);o=''
    for i,q in enumerate(ps):
        if i and q.area<.25: break
        for r in [q.exterior]+[r for r in q.interiors if shapely.Polygon(r).area>.15]:
            c=np.round(np.array(r.coords)[:-1]*10).astype(int);d=np.diff(c,axis=0);s='M%g,%gl'%(c[0][0]/10,c[0][1]/10)
            for a,b in d:
                if a or b: s+=('' if s[-1]=='l' else ' ')+('%g,%g'%(a/10,b/10)).replace('0.','.')
            if s[-1]=='l': s+='.3,0 0,.3 -.3,0'  # yuvarlamada noktaya dönen minik ada/ülke
            o+=s+'z' if len(c)>2 else ''
    return o
U={};DIG='';geo={}
for f,g in zip(F,gs):
    p=f['properties'];k=p['ADM0_A3']
    if k=='ATA': DIG+=yol(g);continue
    o=k if k in OYUN else sov.get(p['SOV_A3'])
    if o is None: continue
    geo.setdefault(o,[]).append((k==o,g))
tr=shapely.unary_union([g for a,g in geo['TUR']])
def puan(p): return .6*math.log10(max(p['GDP_MD'],50))+.4*math.log10(max(p['POP_EST'],1000)/1e3)
t0=puan(OYUN['TUR'])
ON=1 # px/birim çarpanı aşağıda
for k,p in OYUN.items():
    ana=[g for a,g in geo[k] if a][0];lx,ly=pr([[p['LABEL_X'],p['LABEL_Y']]])[0]
    if k=='TUR': lx,ly=pr([[32.85,39.93]])[0]
    u={'ad':AD.get(k,p['NAME_TR']),'k':KITA[p['CONTINENT']],'n':round(p['POP_EST']/1e6,1),'g':int(round(min(98,max(10,60+(puan(p)-t0)*30)))),'t':round(min(2.1,max(.3,.4+(math.log10(max(p['GDP_MD'],50))-4)*.5)),2),'m':[round(float(lx),1),round(float(ly),1)],'a':round(float(math.sqrt(ana.area)),1),'d':yol(ana)}
    ek=''.join(yol(g) for a,g in geo[k] if not a)
    if ek: u['e']=ek
    b=max(ana.geoms,key=lambda q:q.area).bounds if hasattr(ana,'geoms') else ana.bounds;u['b']=[round(float(x),1) for x in b]
    if k!='TUR' and ana.distance(tr)<.01:
        s=shapely.intersection(ana.boundary,tr.boundary,grid_size=.001);L=[q for q in (s.geoms if hasattr(s,'geoms') else [s]) if q.geom_type=='LineString']
        m=linemerge(L) if len(L)>1 else L[0] if L else None
        if m is not None:
            m=max(m.geoms,key=lambda q:q.length) if hasattr(m,'geoms') else m
            if m.length>.05: u['c']='M'+' '.join('%g,%g'%(round(a,1),round(b_,1)) for a,b_ in m.coords)
    iso=p['ISO_A2_EH'];iso='XK' if k=='KOS' else iso
    if len(iso)==2 and iso.isalpha(): u['f']=iso
    U[k]=u
# --- deniz yolları (2 hücre = 1 birim)
G=2;gw,gh=int(W*G),int(H*G);im=Image.new('L',(gw,gh),0);dr=ImageDraw.Draw(im)
def ciz(dr,g,s,v):
    for q in (g.geoms if hasattr(g,'geoms') else [g]):
        if q.geom_type=='Polygon':
            dr.polygon([(a*s,b*s) for a,b in q.exterior.coords],fill=v)
            for r in q.interiors: dr.polygon([(a*s,b*s) for a,b in r.coords],fill=0)
for g in gs: ciz(dr,g,G,1)
def su(*pts): dr.line([tuple(q*G) for q in pr(pts)],fill=0,width=2)
su([25.6,39.9],[26.7,40.4],[28,40.7],[28.9,40.9],[29.1,41.3]);su([-6.5,35.9],[-4,35.95]);su([32.3,31.6],[32.5,30],[33.2,28.3],[34.5,26.8]);su([-79.95,9.7],[-79.5,8.5]);su([42.3,14],[43.4,12.5],[44.6,12]);su([55,26],[56.5,26.6],[57.2,25.3]);su([10.7,58],[11.5,56.5],[12.7,55.9],[12.6,55.3],[13.5,54.9]);su([.5,50.4],[1.5,51],[2.5,51.8]);su([98,6],[101,2.6],[103.6,1.1],[105,1.6]);su([35.2,45],[36.6,45.1],[37,45.6]);su([38.9,20],[42,14.5])
land=np.array(im)>0;dw=nd.distance_transform_edt(~land)
cost=np.where(land,-1,1+5*np.exp(-dw/3.5));mcp=MCP_Geometric(cost);s=pr([[28.4,40.75]])[0]*G;s=(int(s[1]),int(s[0]))
if land[s]: yy,xx=np.nonzero(~land);j=np.hypot(yy-s[0],xx-s[1]).argmin();s=(yy[j],xx[j])
cum,_=mcp.find_costs([s]);ok=np.isfinite(cum)
for k,u in U.items():
    if k=='TUR': continue
    ana=[g for a,g in geo[k] if a][0];i2=Image.new('L',(gw,gh),0);b=u['b'];ciz(ImageDraw.Draw(i2),max(ana.geoms,key=lambda q:q.area) if hasattr(ana,'geoms') else ana,G,1)
    x0,y0,x1,y1=max(0,int(b[0]*G)-6),max(0,int(b[1]*G)-6),min(gw,int(b[2]*G)+7),min(gh,int(b[3]*G)+7)
    m=np.array(i2)[y0:y1,x0:x1]>0;m[int(min(u['m'][1]*G-y0,m.shape[0]-1)),int(min(u['m'][0]*G-x0,m.shape[1]-1))]=True
    r=nd.binary_dilation(m,iterations=3)&ok[y0:y1,x0:x1];yy,xx=np.nonzero(r)
    if not len(yy): continue
    w=np.hypot(xx+x0-u['m'][0]*G,yy+y0-u['m'][1]*G)+cum[y0:y1,x0:x1][yy,xx]*.12;j=w.argmin();pt=np.array(mcp.traceback((yy[j]+y0,xx[j]+x0)),float)
    if len(pt)<6: continue
    pt=nd.gaussian_filter1d(pt,2.2,axis=0,mode='nearest');pt=measure.approximate_polygon(pt,.7);u['y']='M'+' '.join('%g,%g'%(round((q[1]+.5)/G,1),round((q[0]+.5)/G,1)) for q in pt)
for u in U.values(): u.pop('b')
# --- görsel
PW=3000;s=PW/W;PH=int(H*s);src=np.array(Image.open(K+'/r/NE2_50M_SR_W/NE2_50M_SR_W.tif').convert('RGB').resize((PW,PW//2),Image.LANCZOS)).astype(np.float32)
yy=(np.arange(PH)+.5)/s;lat=np.degrees(2.5*(np.arctan(np.exp((Y0-yy/W*2*np.pi)*.8))-np.pi/4));row=(90-lat)/180*(PW/2)-.5
r0=np.clip(np.floor(row).astype(int),0,PW//2-2);t=(row-r0)[:,None,None];img=src[r0]*(1-t)+src[r0+1]*t
im=Image.new('L',(PW,PH),0);dr=ImageDraw.Draw(im)
for g in gs: ciz(dr,g,s,255)
L=np.array(im.resize((PW,PH)));m=nd.gaussian_filter((L>0).astype(np.float32),.8)[...,None];dw=nd.distance_transform_edt(L==0)
gri=img.mean(2,keepdims=True);kara=((gri+(img-gri)*1.3)/255).clip(0,1)**1.95*255*np.array([1,.97,.88])*1.05
buz=np.clip((gri-222)/22,0,1);kara=kara*(1-buz)+np.array([222,232,240])*(.75+.25*gri/255)*buz
z=((gri/255-.62)/.3).clip(0,1);dz=np.array([11,30,60])+(np.array([34,88,134])-np.array([11,30,60]))*z
par=np.exp(-dw/7)[...,None]*.55+np.exp(-dw/26)[...,None]*.22;dz=dz+(np.array([92,176,200])-dz)*par
out=dz*(1-m)+kara*m;pic=Image.fromarray(out.clip(0,255).astype('uint8'));buf=io.BytesIO();pic.save(buf,'WEBP',quality=80,method=6)
if len(sys.argv)>2: pic.save(sys.argv[2])
# --- bulut (yatayda tekrarlı)
def per(cell,seed):
    r=np.random.RandomState(seed);nx=int(round(400/cell));g=r.rand(int(250/cell)+4,nx);y,x=np.mgrid[0:250,0:400].astype(float)
    return nd.map_coordinates(np.pad(g,((0,0),(3,3)),mode='wrap'),[y/cell+1,x/(400/nx)+3],order=3)
q=sum(per(c_,700+i)*a for i,(c_,a) in enumerate([(100,1),(50,.6),(25,.36),(12.5,.2),(6.25,.1)]))/2.26
al=(np.clip((q-.54)/.2,0,1)**1.2*165).astype('uint8');cb=io.BytesIO();Image.fromarray(np.dstack([np.full_like(al,255)]*3+[al]),'RGBA').save(cb,'WEBP',quality=45,alpha_quality=50,method=6)
C=sorted(json.load(open(K+'/sehir.json'))['features'],key=lambda f:-f['properties']['pop_max'])[:320]
seh=[[round(float(v),1) for v in pr([f['geometry']['coordinates']])[0]]+[3 if f['properties']['pop_max']>8e6 else 2 if f['properties']['pop_max']>3e6 else 1] for f in C]
b64=lambda b:base64.b64encode(b.getvalue()).decode()
js='/* ÜRETİLDİ: tools/dunya_uret.py — sınırlar ve kabartma: Natural Earth (kamu malı) */\nvar DUNYA='+json.dumps({'w':int(W),'h':round(H,1),'u':U,'diger':DIG,'sehir':seh},separators=(',',':'),ensure_ascii=False)+';\nvar DUNYA_IMG="data:image/webp;base64,'+b64(buf)+'";\nvar DUNYA_BULUT="data:image/webp;base64,'+b64(cb)+'";\n'
open('src/dunya.js','w').write(js)
print('H',H,'ülke',len(U),'görsel KB',len(buf.getvalue())//1024,'veri KB',len(js)//1024,'deniz yolu',sum('y' in u for u in U.values()),'sınır',[u['ad'] for u in U.values() if 'c' in u])
print({k:(U[k]['g'],U[k]['t']) for k in('TUR','USA','CHN','RUS','DEU','GRC','MLT','CYN')})
