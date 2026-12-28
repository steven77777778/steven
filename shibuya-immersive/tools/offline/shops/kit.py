# mesh kit for shop interiors. X right, Y up, +Z faces the customer; origin at the middle of the base
import numpy as np, json, math, random; S='/tmp/claude-0/s/339932951451/scratchpad/shop/'; import mapbox_earcut as earcut
L=json.load(open(S+'lab/sets.json')); SETS=L['sets']; NAMED=L['named']; LOW=False
MATS={}; ML=[]   # name -> dict(kind, layer source, scale, tint, rough, metal, emit)
def mat(n,**k):
    if n not in MATS: MATS[n]=len(ML); ML.append(dict(name=n,**k))
    return n
class G:
    def __init__(s): s.P=[];s.N=[];s.U=[];s.M=[];s.K=[];s.I=[];s.n=0
    def add(s,P,N,U,I,m,sku=0):
        P=np.asarray(P,'f8').reshape(-1,3); k=len(P); s.P.append(P); s.N.append(np.asarray(N,'f8').reshape(-1,3)); s.U.append(np.asarray(U,'f8').reshape(-1,2)); s.I.append(np.asarray(I,'i8').reshape(-1,3)+s.n); s.M.append(np.full(k,MATS[m])); s.K.append(np.full(k,sku)); s.n+=k; return s
    def get(s):
        if not s.P: return [np.zeros((0,3)),np.zeros((0,3)),np.zeros((0,2)),np.zeros(0,int),np.zeros(0,int),np.zeros((0,3),int)]
        return [np.concatenate(s.P),np.concatenate(s.N),np.concatenate(s.U),np.concatenate(s.M),np.concatenate(s.K),np.concatenate(s.I)]
    def put(s,o,x=0,y=0,z=0,ry=0,rx=0,rz=0,sc=1,sku=None,m=None):
        P,N,U,M,K,I=o.get() if isinstance(o,G) else o
        if not len(P): return s
        R=rot(ry,rx,rz); sv=np.array(sc if hasattr(sc,'__len__') else (sc,)*3,'f8'); s.P.append((P*sv)@R.T+(x,y,z)); n=(N/sv); n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-12; s.N.append(n@R.T); s.U.append(U); s.M.append(M if m is None else np.full(len(P),MATS[m])); s.K.append(K if sku is None else (K+sku)%256); s.I.append(I+s.n); s.n+=len(P); return s
def rot(ry,rx=0,rz=0):
    a,b,c=[math.radians(q) for q in(ry,rx,rz)]; ca,sa,cb,sb,cc,sc=math.cos(a),math.sin(a),math.cos(b),math.sin(b),math.cos(c),math.sin(c)
    return np.array([[ca,0,sa],[0,1,0],[-sa,0,ca]])@np.array([[1,0,0],[0,cb,-sb],[0,sb,cb]])@np.array([[cc,-sc,0],[sc,cc,0],[0,0,1]])
def cell(name,u,v): # named piece -> sheet uv (label mode 'n')
    q=NAMED[name]; return q[1]+q[3]*u,q[2]+q[4]*v
FACES=[((0,0,1),(1,0,0),(0,1,0)),((0,0,-1),(-1,0,0),(0,1,0)),((1,0,0),(0,0,-1),(0,1,0)),((-1,0,0),(0,0,1),(0,1,0)),((0,1,0),(1,0,0),(0,0,-1)),((0,-1,0),(1,0,0),(0,0,1))]
def box(g,m,x,y,z,sx,sy,sz,b=.004,ry=0,rx=0,rz=0,sku=0,uv=None,skip='',mats=None):
    """rounded box standing on y; uv: None metric | 'carton' | callable(face,s,t)->uv | name of a piece on the front"""
    h=np.array([sx,sy,sz])/2; b=0 if LOW else min(b,min(h)*.6); R=rot(ry,rx,rz); c=np.array([x,y+sy/2,z]) ; P=[];N=[];U=[];I=[];ms=[]
    for f,(n,a,t) in enumerate(FACES):
        n,a,t=map(np.array,(n,a,t)); ha,ht=abs(a@h)-b,abs(t@h)-b; o=n*(abs(n@h))
        for s,q in((-1,-1),(1,-1),(1,1),(-1,1)):
            P.append(o+a*ha*s+t*ht*q); N.append(n); u,v=(s+1)/2,(1-q)/2
            if uv=='carton': U.append([(u*.62,v),(u*.62,v),(.62+u*.38,v),(.62+u*.38,v),(.05+u*.5,.0+v*.06),(.05+u*.5,.94)][f])
            elif callable(uv): U.append(uv(f,u,v))
            elif isinstance(uv,str): U.append(cell(uv,u,v) if f==0 else cell(uv,.01,.5))
            else: U.append((s*ha+(c@a if ry==0 else 0),-q*ht-(c@t if ry==0 else 0)))
    P=np.array(P);N=np.array(N,'f8'); keep=[f for f in range(6) if 'fbrlud'[f] not in skip]
    for f in keep: I+=[(4*f,4*f+1,4*f+2),(4*f,4*f+2,4*f+3)]
    if b>0:
        q=np.sign(P/h*1.0); key={}
        for i in range(24): key.setdefault(tuple(np.sign(P[i]).astype(int)),[]).append(i)
        def tri(a,b_,c_):
            nn=np.cross(P[b_]-P[a],P[c_]-P[a]); I.append((a,b_,c_) if nn@(N[a]+N[b_]+N[c_])>0 else (a,c_,b_))
        for k,v in key.items(): tri(*v)
        for ax in range(3):
            for s1 in(-1,1):
                for s2 in(-1,1):
                    e=[]
                    for s0 in(-1,1): k=[0,0,0]; k[ax]=s0; k[(ax+1)%3]=s1; k[(ax+2)%3]=s2; e.append([i for i in key[tuple(k)] if abs(N[i][ax])<.5])
                    a0,b0=e[0]; a1=[i for i in e[1] if (N[i]==N[a0]).all()][0]; b1=[i for i in e[1] if (N[i]==N[b0]).all()][0]; tri(a0,b0,b1); tri(a0,b1,a1)
    P=P@R.T+c; N=N@R.T
    if mats:
        for f in keep:
            pass
    g.add(P,N,U,I,m,sku); return g
def lathe(g,m,prof,x=0,y=0,z=0,seg=16,uv=None,sku=0,sharp=35,sc=(1,1),rx=0,ry=0,rz=0,open=False,lowseg=None):
    """profile [(r,y)..] bottom to top. uv 'wrap': u round the body with the label centred on +Z, v over its height"""
    if LOW: seg=lowseg or max(5,seg//3)
    pr=np.array(prof,'f8'); d=np.diff(pr,axis=0); k=len(d); nn=np.c_[d[:,1],-d[:,0]]; nn/=np.linalg.norm(nn,axis=1,keepdims=True)+1e-9; rows=[]
    for i in range(k):
        n0=nn[i]; a=n0; b=n0
        if i and nn[i-1]@n0>math.cos(math.radians(sharp)): a=nn[i-1]+n0
        if i<k-1 and nn[i+1]@n0>math.cos(math.radians(sharp)): b=nn[i+1]+n0
        rows+= [(pr[i],a/np.linalg.norm(a)),(pr[i+1],b/np.linalg.norm(b))]
    th=np.linspace(-math.pi,math.pi,seg+1); P=[];N=[];U=[];y0,y1=pr[:,1].min(),pr[:,1].max()
    for (r,h),(nr,ny) in rows:
        for q,t in enumerate(th): P.append((r*math.sin(t)*sc[0],h,r*math.cos(t)*sc[1])); N.append((nr*math.sin(t),ny,nr*math.cos(t))); U.append((q/seg,1-(h-y0)/(y1-y0+1e-9)) if uv=='wrap' else (r*math.sin(t),r*math.cos(t)) if uv=='top' else uv if isinstance(uv,tuple) else (t*max(r,.02),-h))
    I=[]; w=seg+1
    for i in range(k):
        a=2*i*w; b=a+w
        for q in range(seg):
            if pr[i][0]>1e-6: I.append((a+q,a+q+1,b+q+1))
            if pr[i+1][0]>1e-6: I.append((a+q,b+q+1,b+q))
    R=rot(ry,rx,rz); g.add(np.array(P)@R.T+(x,y,z),np.array(N)@R.T,U,I,m,sku); return g
def cyl(g,m,x,y,z,r,h,seg=12,rx=0,rz=0,ry=0,cap=True,b=.0,sku=0,r2=None):
    r2=r if r2 is None else r2; p=[(r,0),(r2,h)] if not cap else [(0,0),(r,0),(r2,h),(0,h)]; return lathe(g,m,p,x,y,z,seg,sku=sku,rx=rx,ry=ry,rz=rz)
def tube(g,m,path,r,seg=6,closed=False):
    if LOW: seg=3; path=path[::2]+([path[-1]] if len(path)%2==0 else []) if len(path)>4 else path
    p=np.array(path,'f8'); n=len(p); t=np.gradient(p,axis=0) if n>2 else np.repeat((p[1]-p[0])[None],2,0); t/=np.linalg.norm(t,axis=1,keepdims=True)+1e-9; u=np.cross(t[0],(0,1,0) if abs(t[0][1])<.9 else (1,0,0)); P=[];N=[];U=[];L0=0
    for i in range(n):
        u=u-t[i]*(u@t[i]); u/=np.linalg.norm(u)+1e-9; v=np.cross(t[i],u); L0+=np.linalg.norm(p[i]-p[i-1]) if i else 0
        for q in range(seg+1): a=2*math.pi*q/seg; d=u*math.cos(a)+v*math.sin(a); P.append(p[i]+d*r); N.append(d); U.append((a*r,L0))
    w=seg+1; I=[]
    for i in range(n-1):
        for q in range(seg): a=i*w+q; I+=[(a,a+1,a+w+1),(a,a+w+1,a+w)]
    P=np.array(P);N=np.array(N);I=np.array(I); f=np.cross(P[I[0][1]]-P[I[0][0]],P[I[0][2]]-P[I[0][0]])@N[I[0][0]]; I=I if f>0 else I[:,::-1]; g.add(P,N,U,I,m); return g
def slab(g,m,poly,y0,y1,x=0,y=0,z=0,ry=0,rx=0,rz=0,uvs=None,sku=0,side=None):
    """polygon in XY extruded along Z from y0 to y1 (names kept short: y0/y1 are z)"""
    p=np.array(poly,'f8'); a=.5*np.sum(p[:,0]*np.roll(p[:,1],-1)-np.roll(p[:,0],-1)*p[:,1]); p=p if a>0 else p[::-1]; k=len(p); T=earcut.triangulate_float64(p,np.array([k],'u4')).reshape(-1,3); q0,q1=p.min(0),p.max(0); uvf=(lambda c:np.c_[(c[:,0]-q0[0])/(q1-q0)[0],1-(c[:,1]-q0[1])/(q1-q0)[1]]) if uvs=='fit' else (lambda c:np.c_[c[:,0],-c[:,1]]); R=rot(ry,rx,rz); o=(x,y,z)
    for zz,s in((y1,1),(y0,-1)): P=np.c_[p,np.full(k,zz)]; tt=T; v=p[T[0]]; c=(v[1]-v[0])[0]*(v[2]-v[0])[1]-(v[1]-v[0])[1]*(v[2]-v[0])[0]; tt=T if (c>0)==(s>0) else T[:,::-1]; g.add(P@R.T+o,np.tile((0,0,s),(k,1))@R.T,uvf(p),tt,m,sku)
    e=np.roll(p,-1,0)-p; n=np.c_[e[:,1],-e[:,0]]; n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-9; P=[];N=[];U=[];I=[]; pn=np.roll(n,1,0); nx=np.roll(n,-1,0)
    for i in range(k):
        j=(i+1)%k; na=n[i]+pn[i] if n[i]@pn[i]>.75 else n[i]; nb=n[i]+nx[i] if n[i]@nx[i]>.75 else n[i]; na=na/np.linalg.norm(na); nb=nb/np.linalg.norm(nb); b=4*i; P+=[(*p[i],y0),(*p[j],y0),(*p[j],y1),(*p[i],y1)]; N+=[(*na,0),(*nb,0),(*nb,0),(*na,0)]; U+=[tuple(uvf(p[i:i+1])[0]),tuple(uvf(p[j:j+1])[0]),tuple(uvf(p[j:j+1])[0]),tuple(uvf(p[i:i+1])[0])]; I+=[(b,b+1,b+2),(b,b+2,b+3)]
    g.add(np.array(P)@R.T+o,np.array(N)@R.T,U,I,side or m,sku); return g
def quad(g,m,x,y,z,w,h,ry=0,rx=0,uv='',sku=0,flip=False):
    P=np.array([(-w/2,0,0),(w/2,0,0),(w/2,h,0),(-w/2,h,0)]); R=rot(ry,rx); t=[(0,1),(1,1),(1,0),(0,0)]; U=[cell(uv,*q) for q in t] if uv in NAMED else t if uv=='fit' else [(p[0],-p[1]) for p in P]; g.add(P@R.T+(x,y,z),np.tile(R@(0,0,1),(4,1)),U,[(0,1,2),(0,2,3)],m,sku); return g
def grid(g,m,f,nu,nv,sku=0,two=True,uvs=(1,1),lown=(4,4)):
    """surface f(u,v)->xyz, smooth normals; two = both sides"""
    if LOW: nu,nv=min(nu,lown[0]),min(nv,lown[1])
    u,v=np.meshgrid(np.linspace(0,1,nu+1),np.linspace(0,1,nv+1)); P=np.array(f(u,v)).transpose(1,2,0) if not isinstance(f,np.ndarray) else f; a=np.gradient(P,axis=1); b=np.gradient(P,axis=0); N=np.cross(a,b); N/=np.linalg.norm(N,axis=2,keepdims=True)+1e-12; w=nu+1; I=[]
    for j in range(nv):
        for i in range(nu): q=j*w+i; I+=[(q,q+1,q+w+1),(q,q+w+1,q+w)]
    I=np.array(I); U=np.stack([u*uvs[0],v*uvs[1]],2); g.add(P,N,U,I,m,sku)
    if two: g.add(P-N*.0015,-N,U,I[:,::-1],m,sku)
    return g
def blobm(g,m,x,y,z,rx_,ry_,rz_,seg=10,sku=0,rough=0,seed=0,ry=0,cut=-1.):
    """squashed sphere, lumpy when rough > 0"""
    if LOW: seg=5
    r=np.random.RandomState(seed); k=r.uniform(-3,3,(4,3)); ph=r.uniform(0,6,4); n=seg//2+1; th=np.linspace(-math.pi,math.pi,seg+1); la=np.linspace(math.asin(cut) if cut>-1 else -math.pi/2,math.pi/2,n+1); P=np.array([[(math.cos(a)*math.sin(t),math.sin(a),math.cos(a)*math.cos(t)) for t in th] for a in la]); d=1+rough*sum(np.sin(P@k[i]*2.2+ph[i]) for i in range(4))/4; d[:,-1]=d[:,0]; d[-1]=d[-1].mean(); Q=P*d[...,None]*(rx_,ry_,rz_); N=P/np.array((rx_,ry_,rz_)); 
    if rough: a=np.gradient(Q,axis=1); b=np.gradient(Q,axis=0); nn=np.cross(a,b); l=np.linalg.norm(nn,axis=2,keepdims=True); N=np.where(l>1e-9,nn,N); 
    N=N/(np.linalg.norm(N,axis=2,keepdims=True)+1e-12); N[:,-1]=N[:,0]; w=seg+1; I=[]
    for j in range(n):
        for i in range(seg): q=j*w+i; j>0 or cut>-1 ; I+=[(q,q+1,q+w+1),(q,q+w+1,q+w)]
    R=rot(ry); U=np.stack(np.meshgrid(np.linspace(0,1,seg+1),np.linspace(1,0,n+1)),2)*(6.28*rx_,3.14*ry_); g.add(Q@R.T+(x,y,z),N@R.T,U,I,m,sku); return g
