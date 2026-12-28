# shops.js: prototypes, room templates with baked light, far pictures. Run after all rooms are baked
import sys,os,io,json,math,glob; os.environ['OPENCV_IO_ENABLE_OPENEXR']='1'; sys.path.insert(0,'/tmp/claude-0/s/339932951451/scratchpad/shop'); sys.path.insert(0,'/tmp/claude-0/s/339932951451/scratchpad/pk')
import numpy as np, cv2, kit, protos as pr, pak; from PIL import Image
S=kit.S; OUT=['/tmp/claude-0/s/339932951451/scratchpad/proj/public/data']; pr.build(); AT=json.load(open(S+'atlas.json')); W,H=5.0,2.72; LM,DM,PS=12.,1.5,4000.
import OpenEXR
def exr(f):
    c=OpenEXR.File(f).channels(); q=c['RGBA'].pixels if 'RGBA' in c else c['RGB'].pixels if 'RGB' in c else np.stack([c[k].pixels for k in 'RGB'],2); return np.asarray(q)[:,:,:3].astype('f4')
# palette as in bl.py
src=open(S+'bl.py').read(); a=src.index('_r=random'); b=src.index('GSO='); ns={}; exec('import random,colorsys,numpy as np\n'+src[a:b],ns); PAL=ns['PAL']
frames=['black','white','steelb','red','gold']
def leaf(fr):
    out=[]
    for low in(False,True):
        kit.LOW=low; g=kit.G(); w,h,t=.87,2.235,.045; [kit.box(g,fr,s*(w/2-t/2),0,0,t,h,.035,.002) for s in(-1,1)]; kit.box(g,fr,0,0,0,w,.1,.035,.002); kit.box(g,fr,0,h-.06,0,w,.06,.035,.002); kit.box(g,'glass',0,.1,0,w-.08,h-.16,.008,0,skip='lrud'); kit.box(g,'white',0,1.06,.006,w-.09,.05,.001,0,skip='lrudb'); out.append(g.get())
    kit.LOW=False; return out
for f in frames: a=leaf(f); pr.PROTO['leaf_'+f]=(a[0],a[1],'f')
# ---- materials
MT=np.zeros((len(kit.ML),8),'f4'); SETR=[None]*len(kit.ML); GL=[]
for i,m in enumerate(kit.ML):
    k=m['kind']; t=list(m['tint']); r=min(1.,m['rough']); me=m['metal']; mode=0; lay=0; em=0.
    if k in 'tp' and m.get('tex'): q=AT['tiles'].index(m['tex']); lay=q; mode=1 if k=='t' else 3; t=[c/(.7 if AT['norm'][q] else 1.) for c in t]; me=AT['tmetal'][q] if AT['tmetal'][q]>.3 else 0.; em=.4 if 'plank' in m['tex'] else 1. # strength of the normal map
    elif k=='p': mode=2
    elif k in('l','le'): s=kit.SETS[m['set']]; mode=5 if k=='le' else 4; lay=s[0]; em=m.get('emit',0); SETR[i]=[round(v,6) for v in s[1:5]]+[s[5],s[6]]
    elif k in('n','ne'): mode=5 if k=='ne' else 4; lay=6; em=m.get('emit',0)
    elif k=='s':
        if m['name'] in AT['at']: a=AT['at'][m['name']]; mode=8; lay=7+a[0]; q=AT['metal'][m['name']]; me=q if q>.12 else 0.; SETR[i]=[(a[1]+4)/2048,(a[2]+4)/2048,(a[3]-8)/2048,(a[3]-8)/2048,.5 if m['name']=='S:CashRegister_01:0' else 1]
        else: t=[.72,.72,.7]; r=.35
    elif k=='e': mode=6; em=m['emit']
    elif k=='g': mode=7; em=m['alpha']; GL.append(i)
    MT[i]=(*t,r,me,mode,lay,em)
def euv(U,M,sku=None):
    """final texture coordinates as u16: tiles +-16, sheets 0..1"""
    U=U.copy(); o=np.zeros((len(U),2)); 
    for i in np.unique(M):
        s=M==i; md=int(MT[i][5]); u=U[s]
        if md in(1,3): o[s]=(u/kit.ML[i]['scale'])/32+.5
        elif md==8: q=SETR[i]; o[s]=np.c_[q[0]+np.clip(u[:,0]*q[4],0,1)*q[2],q[1]+np.clip(u[:,1],0,1)*q[3]]
        elif SETR[i] and sku is not None: x,y,w,h,c,n=SETR[i]; q=sku[s]%n; o[s]=np.c_[x+(q%c+np.clip(u[:,0],.004,.996))*w,y+(q//c+np.clip(u[:,1],.004,.996))*h]
        else: o[s]=np.clip(u,.004 if SETR[i] else 0,.996 if SETR[i] else 1)
    return np.clip(np.round(o*65535),0,65535).astype('u2')
i16=lambda v,s: np.clip(np.round(v*s),-32767,32767).astype('i2')
def dl(a,axis=0): return a   # deflate handles the rest
def planar(a): return np.ascontiguousarray(a.T)
def dplanar(a): # delta per component, planar: compresses well
    a=np.asarray(a); d=np.diff(a,axis=0,prepend=np.zeros((1,)+a.shape[1:],a.dtype)); return np.ascontiguousarray(d.T)
P=pak.Pak('shops')
ao=np.load(S+'bk/proto_ao.npz'); names=list(pr.PROTO); PP=[];NN=[];MM=[];KK=[];UU=[];AA=[];II=[]; info={}; nv=ni=0; gset=set(GL)
for n in names:
    r=[]
    for l in(0,1):
        p,nn,u,m,k,ix=pr.PROTO[n][l]; g=np.isin(m[ix[:,0]],GL); o,t=ix[~g],ix[g]; PP.append(p);NN.append(nn);MM.append(m);KK.append(k);UU.append(euv(u,m)); AA.append(ao[f'{n}.{l}'] if f'{n}.{l}' in ao else np.ones(len(p))); II+= [o.ravel(),t.ravel()]; r.append([nv,len(p),ni,o.size,t.size]); nv+=len(p); ni+=ix.size
    info[n]=r
PP=np.concatenate(PP); assert np.abs(PP).max()<4, np.abs(PP).max()
P.add('pp',dplanar(i16(PP,8000.))); P.add('pn',dplanar(np.round(np.concatenate(NN)*127).astype('i1'))); P.add('pu',dplanar(np.concatenate(UU))); P.add('pm',dplanar(np.concatenate(MM).astype('u2')[:,None])); P.add('pk',np.concatenate(KK).astype('u1')); P.add('pa',np.round(np.clip(np.concatenate(AA),0,1)*255).astype('u1')); P.add('pi',np.concatenate(II).astype('u2')); print('protos',len(names),nv,ni//3)
enc=lambda L,m: np.round(np.sqrt(np.clip(L,0,m)/m)*255).astype('u1')
from scipy.spatial import cKDTree
def lift(P,N,L,Q,M,V,k,R=.5,sg=.3):
    # vertices buried in furniture are black; between them and their lit neighbours that would smear a dark blotch over the visible part
    t=cKDTree(P); s=t.query_ball_point(Q,R); o=V.copy()
    for i,j in enumerate(s):
        if len(j)<2: continue
        j=np.array(j); j=j[(N[j]@M[i])>.6]
        if len(j)<2: continue
        w=np.exp(-((P[j]-Q[i])**2).sum(1)/(2*sg*sg)); g=(L[j]*w[:,None]).sum(0)/w.sum(); o[i]=np.maximum(V[i],k*g)
    return o
# exposure of a room: brings the picture seen from the street to a common brightness, most of the way
def gain(t,di):
    fs=[f'{S}bk/{t}_{di}.exr']+[f'{S}bk/{t}_{k}.exr' for k in(3,5,8)]; f=next((f for f in fs if os.path.exists(f)),None); v=float(exr(f).clip(0,8).mean((0,1))@(.2126,.7152,.0722)) if f else .3; return float(np.clip((.5/max(v,.005))**.82,.75,14)),v
def smooth(P,N,V):
    # takes the grain of the path tracer out of flat walls and ceilings; shadows keep their shape at this radius
    t=cKDTree(P); o=V.copy()
    for i,j in enumerate(t.query_ball_point(P,.62)):
        j=np.array(j); d=P[j]-P[i]; j=j[((N[j]@N[i])>.98)&(np.abs(d@N[i])<.012)]; sg=.27 if N[i,1]<-.9 else .15 if N[i,1]>.9 else .19
        w=np.exp(-((P[j]-P[i])**2).sum(1)/(2*sg*sg)); e=np.sqrt(np.maximum(V[j],0)); o[i]=((e*w[:,None]).sum(0)/w.sum())**2
    return o
def prep(f):
    b=os.path.basename(f)[:-4]
    t,di=map(int,b.split('_')); D={8:8.,5:5.2,3:3.4,1:1.3}[di]; z=np.load(f,allow_pickle=True); sh=[np.array(q) for q in z['sh']]; sh=[q.astype('i8') if i>2 else q.astype('f8') for i,q in enumerate(sh)]; c=z['cnt']; gn,lu=gain(t,di); lamp=z['lamp'].astype('f4')*gn; day=np.clip(z['day'].astype('f4'),0,DM); nm=list(z['names']); F,A=z['F'],z['A']; ld=np.c_[np.clip(lamp,0,LM),day]
    fx=[]
    for l in(0,1):
        a=[]; b=[]
        for q in F: g=pr.PROTO[nm[int(q[0])]][l]; R=kit.rot(q[4],q[6]); a.append((g[0]*q[7:10])@R.T+q[1:4]); n_=g[1]/q[7:10]; b.append((n_/(np.linalg.norm(n_,axis=1,keepdims=True)+1e-9))@R.T)
        fx.append((np.concatenate(a) if a else np.zeros((0,3)),np.concatenate(b) if b else np.zeros((0,3))))
    a,b=c[0],c[0]+c[1]; ld[:a]=lift(sh[0],sh[1],ld[:a].copy(),sh[0],sh[1],ld[:a],.5); AP,AN=np.r_[sh[0],fx[0][0]],np.r_[sh[1],fx[0][1]]; AL=ld[:b].copy(); sub=np.random.RandomState(1).permutation(len(AP))[:16000]; tr=[AP[sub],AN[sub],AL[sub]]; ld[a:b]=lift(*tr,fx[0][0],fx[0][1],ld[a:b],.42,.4,.22); ld[b:b+c[2]]=lift(*tr,fx[1][0],fx[1][1],ld[b:b+c[2]],.42,.4,.22)
    ld[:a]=smooth(sh[0],sh[1],ld[:a])
    return ld,gn,'%d %s %.1f lum %.3f gain %.2f'%(t,z['name'],D,lu,gn)
T=[]; pics=[]; tot=0
files=[f for f in sorted(glob.glob(S+'bk/*_*.npz'),key=lambda f:[int(q) if q.isdigit() else -1 for q in os.path.basename(f)[:-4].split('_')]) if 'proto' not in f]
import multiprocessing as mp
with mp.get_context('fork').Pool(4) as pool: LD=pool.map(prep,files,1)
for f,(ld,gn,msg) in zip(files,LD):
    print(msg); b=os.path.basename(f)[:-4]
    t,di=map(int,b.split('_')); D={8:8.,5:5.2,3:3.4,1:1.3}[di]; z=np.load(f,allow_pickle=True); sh=[np.array(q) for q in z['sh']]; sh=[q.astype('i8') if i>2 else q.astype('f8') for i,q in enumerate(sh)]; c=z['cnt']; nm=list(z['names']); F,A=z['F'],z['A']; a,b=c[0],c[0]+c[1]
    q=ld[b+c[2]:-1].reshape(-1,5,4); ld[b+c[2]:-1]=np.maximum(q,.3*q.mean(1,keepdims=True)).reshape(-1,4); lamp=ld[:,:3]; day=ld[:,3]; L=np.c_[enc(lamp,LM),enc(day,DM)]; k=f't{len(T)}'
    p,nn,u,m,kk,ix=sh; g=np.isin(m[ix[:,0]],GL); P.add(k+'.sp',dplanar(np.c_[i16(p,PS),m.astype('i2')])); P.add(k+'.sn',dplanar(np.c_[np.round(nn*127).astype('i1'),kk.astype('u1').view('i1')])); P.add(k+'.su',dplanar(euv(u,m,kk))); P.add(k+'.si',np.concatenate([ix[~g].ravel(),ix[g].ravel()]).astype('u4' if len(p)>65535 else 'u2')); P.add(k+'.sl',dplanar(L[:c[0]]))
    def it(Q): ids=np.array([names.index(nm[int(i)]) for i in Q[:,0]],'i2') if len(Q) else np.zeros(0,'i2'); return np.c_[ids,i16(Q[:,1:4],PS),np.round(np.mod(Q[:,4],360)/360*65536).astype('i8').astype('u2').view('i2'),Q[:,5].astype('i2'),i16(Q[:,6],80.),i16(Q[:,7:10],8000.)].astype('i2') if len(Q) else np.zeros((0,10),'i2')
    o0=np.argsort(-F[:,3],kind='stable') if len(F) else np.zeros(0,int) # front to back
    fo=[np.cumsum([0]+[len(pr.PROTO[nm[int(i)]][l][0]) for i in F[:,0]]) for l in(0,1)]; assert len(F)==0 or fo[0][-1]==c[1] and fo[1][-1]==c[2]
    fl=[np.concatenate([L[c[0]+(c[1] if l else 0)+fo[l][i]:c[0]+(c[1] if l else 0)+fo[l][i+1]] for i in o0]) if len(F) else np.zeros((0,4),'u1') for l in(0,1)]
    P.add(k+'.fi',dplanar(it(F[o0]))); P.add(k+'.f0',dplanar(fl[0])); P.add(k+'.f1',dplanar(fl[1])); a0=np.argsort(-A[:,3],kind='stable') if len(A) else np.zeros(0,int); al=L[c.sum():-1].reshape(-1,20)[a0] if len(A) else np.zeros((0,20),'u1'); assert len(al)==len(A); P.add(k+'.ai',dplanar(it(A[a0]))); P.add(k+'.al',dplanar(al))
    occ=z['occ'].copy(); zi=int(round((D+.2-.05)/.1))
    if t in(4,7,11,17,19,26,31) and D>2: # the shop curtain hangs at head height: people walk through it
        row=occ[zi+1:zi+4].any(0); best=(0,0); q=0
        while q<52:
            e=q
            while e<52 and row[e]: e+=1
            if e-q>best[1]-best[0]: best=(q,e)
            q=e+1
        occ[zi-3:zi+4,best[0]+1:best[1]-1]=False
    P.add(k+'.oc',np.packbits(occ)); row=~occ[zi-1:zi+1].any(0); best=(0,0); q=0
    while q<52:
        e=q
        while e<52 and row[e]: e+=1
        if e-q>best[1]-best[0]: best=(q,e)
        q=e+1
    door=z['door'].tolist() if z['door'].ndim else z['door'].item(); lp=[len(names),0]
    # light for people: samples between knee and head height, smoothed
    sp=np.concatenate([sh[0]]+([np.concatenate([(A[:,1:4])]*5)] if 0 else [])); nl=lamp[:c[0]]; nd=day[:c[0]]; s=(sp[:,1]<2.2)&(np.abs(sh[1][:,1])<.5) | (sp[:,1]<.1); sp,nl,nd=sp[s],nl[s],nd[s]; gz=max(1,round(D)); G=[]
    for j in range(gz):
        for i in range(5): d=((sp-np.array([-2+i,1.2,-D*(j+.5)/gz]))**2).sum(1); w=np.exp(-d/1.1)+1e-9; G.append([round(float(v),3) for v in (*((nl*w[:,None]).sum(0)/w.sum()),(nd*w).sum()/w.sum())])
    pic=-1
    if D>2: e=exr(S+f'bk/{t}_{di}.exr')*gn; pic=len(pics); pics.append(np.round(np.sqrt(np.clip(cv2.resize(e,(480,261),interpolation=cv2.INTER_AREA),0,8)/8)*255).astype('u1'))
    T.append(dict(t=t,D=D,name=str(z['name']),shell=[len(p),int((~g).sum()*3),int(g.sum()*3)],nf=len(F),na=len(A),nl=[int(c[1]),int(c[2])],cor=[round((best[0]+best[1])/2*.1-2.6,3),round((best[1]-best[0])/2*.1,3)],door=door,npc=[[q[0],*[round(float(v),3) for v in q[1:]]] for q in z['npc'].tolist()] if z['npc'].size else [],grid=G,gz=gz,pic=pic,mean=[round(float(v),3) for v in lamp[:c[0]].mean(0)],pm=[round(float(v),3) for v in ((gn*exr(S+f'bk/{t}_{di}.exr')).clip(0,8).mean((0,1)) if pic>=0 else (0,0,0))]))
cols=8; rows=math.ceil(len(pics)/cols); at=np.zeros((rows*264,cols*484,3),'u1')
for i,q in enumerate(pics): y,x=i//cols*264+1,i%cols*484+2; at[y-1:y+262,x-2:x+482]=np.pad(q,((1,1),(2,2),(0,0)),'edge')
b=io.BytesIO(); Image.fromarray(at).save(b,'WEBP',quality=88,method=5); P.add('pics',b.getvalue()); Image.fromarray(at[::2,::2]).save(S+'out/pics.png')
P.meta=dict(mat=[[round(float(v),4) for v in r] for r in MT],set=SETR,pal=[[round(float(v),4) for v in r] for r in PAL],protos=names,info=[info[n] for n in names],rooms=T,LM=LM,DM=DM,pics=[cols,rows,at.shape[1],at.shape[0]],layers=AT['layers'],tiles=len(AT['tiles']))
P.save(OUT); print(len(T),'rooms')
