"""Car bodies as level sets. The three views (side outline, plan, section) define one smooth field f(x,y,z); panels, glass, lamps, trims and shut
lines are cut from offset shells of that field with exact booleans, so every part follows the bodywork. x: 0 front bumper .. L rear, y: right half, z up."""
import numpy as np, math, manifold3d as m3
from numba import njit, prange
from scipy.interpolate import PchipInterpolator
from scipy.ndimage import map_coordinates
from skimage.measure import marching_cubes
from shapely.geometry import Polygon, LineString, MultiPolygon, Point, box as sbox
from shapely.ops import unary_union
from shapely import affinity
Man=m3.Manifold; CS=m3.CrossSection

def rounded(pts,n=9,closed=True):
    """polygon with per-vertex blend length: [(x,z[,r])]"""
    P=[(p[0],p[1],p[2] if len(p)>2 else 0.) for p in pts]; out=[]; N=len(P)
    for i in range(N):
        p=np.array(P[i][:2]); r=P[i][2]
        if r<=0 or (not closed and i in(0,N-1)): out.append(p); continue
        a=np.array(P[i-1][:2]); b=np.array(P[(i+1)%N][:2]); la=np.linalg.norm(a-p); lb=np.linalg.norm(b-p); ra=min(r,la*.49); rb=min(r,lb*.49); A=p+(a-p)/la*ra; B=p+(b-p)/lb*rb
        for t in np.linspace(0,1,n): h=.62; c1=A+(p-A)*h; c2=B+(p-B)*h; out.append((1-t)**3*A+3*(1-t)**2*t*c1+3*(1-t)*t*t*c2+t**3*B)
    return np.array(out)
def curve(pts,n=60):
    """smooth open curve through points"""
    p=np.array(pts,float); d=np.r_[0,np.cumsum(np.linalg.norm(np.diff(p,axis=0),axis=1))]; t=np.linspace(0,d[-1],n); return np.c_[PchipInterpolator(d,p[:,0])(t),PchipInterpolator(d,p[:,1])(t)]
def poly(pts): return Polygon(rounded(pts))
def strip(pts,w,smooth=True,cap=2): return LineString(curve(pts) if smooth and len(pts)>2 else pts).buffer(w/2,cap_style=cap,join_style=2)
@njit(parallel=True,cache=True)
def _sd(P,X,Z):
    n=len(P); o=np.empty((len(X),len(Z)),np.float32)
    for i in prange(len(X)):
        for j in range(len(Z)):
            px=X[i]; pz=Z[j]; d=1e9; c=False
            for k in range(n):
                ax=P[k,0]; az=P[k,1]; bx=P[(k+1)%n,0]; bz=P[(k+1)%n,1]; ex=bx-ax; ez=bz-az; wx=px-ax; wz=pz-az; l=ex*ex+ez*ez
                t=0. if l==0 else min(1.,max(0.,(wx*ex+wz*ez)/l)); q=(wx-ex*t)**2+(wz-ez*t)**2
                if q<d: d=q
                if (az>pz)!=(bz>pz) and px<(bx-ax)*(pz-az)/(bz-az)+ax: c=not c
            o[i,j]=-math.sqrt(d) if c else math.sqrt(d)
    return o
class SD2:
    def __init__(s,P,h=.006,pad=.35):
        s.h=h; s.x0=P[:,0].min()-pad; s.z0=P[:,1].min()-pad; s.g=_sd(P.astype('f8'),np.arange(s.x0,P[:,0].max()+pad,h),np.arange(s.z0,P[:,1].max()+pad,h))
    def __call__(s,x,z): return map_coordinates(s.g,[(x-s.x0)/s.h,(z-s.z0)/s.h],order=1,mode='nearest')
def smax(a,b,k):
    h=np.maximum(k-np.abs(a-b),0.); return np.maximum(a,b)+h*h*h/(6*k*k)
def smin(a,b,k): return -smax(-a,-b,k)
def sst(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def pw(pts): p=np.array(pts,float); f=PchipInterpolator(p[:,0],p[:,1],extrapolate=False); lo,hi,a,b=p[0,0],p[-1,0],p[0,1],p[-1,1]; return lambda x:np.where(x<=lo,a,np.where(x>=hi,b,np.nan_to_num(f(np.clip(x,lo,hi)))))

class Body:
    """spec: side outline, plan half widths, section offsets, front/rear bow, crown, edge radii, flares, creases"""
    def __init__(s,sp,vox=.012):
        s.sp=sp; s.L=sp['L']; s.W=sp['W']; s.H=sp['H']; s.vox=vox; s.side=SD2(rounded(sp['side'],12)); s.plan=pw(sp['plan']); s.sect=pw(sp['sect']); s.bf=pw(sp.get('bowF',[(0,.12),(2,.12)])); s.br=pw(sp.get('bowR',[(0,.08),(2,.08)])); s.crown=pw(sp.get('crown',[(0,.03),(5,.03)])); s.kz=pw(sp.get('k',[(0,.06),(3,.09)])); s.cache={}; s.arch=sp.get('flare',[]); s.crease=sp.get('crease',[]); s.extra=sp.get('field')
    def F(s,x,y,z):
        ya=np.abs(y); w=s.plan(x)+s.sect(z)
        for (cx,cz,R,amp,wid) in s.arch: r=np.hypot(x-cx,z-cz); w=w+amp*np.exp(-((r-R)/wid)**2)*(z>-1)*sst(-.35,-.05,z-cz+.25)
        for (pts,amp,up,dn) in s.crease: # shoulder lines: soft above, tight below
            p=np.array(pts); zc=np.interp(x,p[:,0],p[:,1]); fd=sst(p[0,0]-.05,p[0,0]+.35,x)*(1-sst(p[-1,0]-.35,p[-1,0]+.05,x)); d=z-zc; w=w+amp*fd*np.where(d>0,np.exp(-(d/up)**2),np.exp(-np.abs(d/dn)**1.5))
        u=ya/(s.W/2); sf=1-sst(.12*s.L,.42*s.L,x); sr=sst(.62*s.L,.9*s.L,x); X=x+s.bf(z)*sf*-(u**2.4) if False else x-s.bf(z)*sf*u**2.4+s.br(z)*sr*u**2.6
        Z=z+s.crown(x)*u*u*sst(.45,.85,z); g=s.side(X,Z); h=ya-w; f=smax(g,h,s.kz(z))
        return s.extra(f,x,ya,z) if s.extra else f
    def grid(s):
        if 'g' not in s.cache:
            v=s.vox; X=np.arange(-.12,s.L+.12,v); Y=np.arange(-4*v,s.W/2+.14,v); Zz=np.arange(.02,s.H+.12,v); s.o=(X[0],Y[0],Zz[0]); a=np.empty((len(X),len(Y),len(Zz)),'f4'); y,z=np.meshgrid(Y,Zz,indexing='ij')
            for i,x in enumerate(X): a[i]=s.F(np.full(y.size,x),y.ravel(),z.ravel()).reshape(y.shape)
            s.cache['g']=a
        return s.cache['g']
    def level(s,d,mod=None,key=None):
        """solid {f < d} for y >= 0"""
        k=('L',round(d,5),key)
        if k in s.cache: return s.cache[k]
        a=s.grid()-d
        if mod is not None: a=mod(a)
        a=np.pad(a,1,constant_values=1.); a[:,0]=1.
        V,T,_,_=marching_cubes(a,0.,gradient_direction='ascent'); V=(V-1)*s.vox+np.array(s.o); M=mani(V,T).trim_by_plane((0,1,0),0.).simplify(.00025); s.cache[k]=M; return M
    def shell(s,a,b): return s.level(max(a,b))-s.level(min(a,b))
    def grad(s,p,h=.004):
        x,y,z=p.T; g=np.stack([s.F(x+h,y,z)-s.F(x-h,y,z),s.F(x,y+h,z)-s.F(x,y-h,z),s.F(x,y,z+h)-s.F(x,y,z-h)],1); return g/np.maximum(np.linalg.norm(g,axis=1,keepdims=True),1e-9)
    def hit(s,view,u,v,d=0.):
        """surface point seen from the front ('f'), rear ('r') or side ('s')"""
        t=np.linspace(0,1,1400); 
        if view=='s': p=np.c_[np.full(1400,u),(1-t)*(s.W/2+.1),np.full(1400,v)]
        elif view=='f': p=np.c_[-.1+t*2.4,np.full(1400,u),np.full(1400,v)]
        elif view=='r': p=np.c_[s.L+.1-t*2.4,np.full(1400,u),np.full(1400,v)]
        else: p=np.c_[np.full(1400,u),np.full(1400,v),(1-t)*(s.H+.1)+.2*t]
        f=s.F(*p.T); i=np.argmax(f<=d); q=p[i]; return q,s.grad(q[None])[0]
def mani(V,T):
    M=Man(m3.Mesh(np.asarray(V,'f4'),np.asarray(T,'u4')))
    if M.volume()<0: M=Man(m3.Mesh(np.asarray(V,'f4'),np.asarray(T,'u4')[:,::-1]))
    assert not M.is_empty(),M.status(); return M
def _cs(p):
    g=[p] if isinstance(p,Polygon) else [q for q in getattr(p,'geoms',[]) if isinstance(q,Polygon)]; r=[]
    for q in g:
        if q.is_empty or q.area<1e-9: continue
        r.append(np.array(q.exterior.coords)[:-1]); r+=[np.array(i.coords)[:-1] for i in q.interiors]
    return CS.even_odd(r)
def ext(p,h): return _cs(p).extrude(h)
def pside(p,y0=0.,y1=2.): return ext(p,y1-y0).transform(np.array([[1,0,0,0],[0,0,1,y0],[0,1,0,0]],'f4'))
def pfront(p,x0,x1): return ext(p,x1-x0).transform(np.array([[0,0,1,x0],[1,0,0,0],[0,1,0,0]],'f4'))
def ptop(p,z0,z1): return ext(p,z1-z0).translate((0,0,z0))
def cube(x0,x1,y0,y1,z0,z1): return Man.cube((x1-x0,y1-y0,z1-z0)).translate((x0,y0,z0))
def rbox(sx,sy,sz,r,n=5):
    """rounded box centred at the origin"""
    r=min(r,sx*.499,sy*.499,sz*.499); b=Man.sphere(r,n*4); a=[b.translate((i*(sx/2-r),j*(sy/2-r),k*(sz/2-r))) for i in(-1,1) for j in(-1,1) for k in(-1,1)]; return Man.batch_hull(a)
def frame(o,n,up=(0,0,1)):
    """matrix: local z = n, local y ~ up"""
    n=np.array(n,float); n/=np.linalg.norm(n); u=np.array(up,float); u=u-n*(u@n); u/=np.linalg.norm(u); x=np.cross(u,n); return np.c_[x,u,n,np.array(o,float)].astype('f4')
def tube(pts,r,n=10,closed=False):
    p=np.array(pts,float); N=len(p); t=np.gradient(p,axis=0); t/=np.linalg.norm(t,axis=1,keepdims=True); u=np.array([0,0,1.]) if abs(t[0][2])<.9 else np.array([1.,0,0]); V=[];rr=np.broadcast_to(r,(N,))
    for i in range(N):
        a=np.cross(t[i],u); a/=np.linalg.norm(a); b=np.cross(a,t[i]); u=b; th=np.arange(n)/n*2*math.pi; V.append(p[i]+rr[i]*(np.cos(th)[:,None]*a+np.sin(th)[:,None]*b))
    V=np.concatenate(V); T=[]
    for i in range(N-1):
        for k in range(n): a=i*n+k;b=i*n+(k+1)%n; T+=[(a,b,a+n),(b,b+n,a+n)]
    c0=len(V); V=np.r_[V,p[:1],p[-1:]]; 
    for k in range(n): T+=[(c0,(k+1)%n,k),(c0+1,(N-1)*n+k,(N-1)*n+(k+1)%n)]
    return mani(V,np.array(T))
def revolve(prof,n=64):
    """profile [(radius, axial)] around the y axis"""
    return CS.non_zero([np.array(prof,float)]).revolve(n).transform(np.array([[1,0,0,0],[0,0,1,0],[0,1,0,0]],'f4'))

@njit(cache=True)
def _smooth(P,off,idx,fn,area,cosa):
    out=np.zeros((len(P),3)); 
    for v in range(len(off)-1):
        for a in range(off[v],off[v+1]):
            c=idx[a]; f=c//3; n0=fn[f]; s0=0.;s1=0.;s2=0.
            for b in range(off[v],off[v+1]):
                g=idx[b]//3
                if n0[0]*fn[g,0]+n0[1]*fn[g,1]+n0[2]*fn[g,2]>cosa: s0+=fn[g,0]*area[g]; s1+=fn[g,1]*area[g]; s2+=fn[g,2]*area[g]
            l=math.sqrt(s0*s0+s1*s1+s2*s2)+1e-20; out[c,0]=s0/l; out[c,1]=s1/l; out[c,2]=s2/l
    return out
def tris(M):
    g=M.to_mesh(); return np.array(g.vert_properties[:,:3],'f8'),np.array(g.tri_verts,'i8')
class Model:
    """collects triangles in car space with normals and materials"""
    def __init__(s,body): s.b=body; s.P=[]; s.N=[]; s.M=[]; s.U=[]; s.mats={}; s.side=0
    def add(s,M,mat,level=None,both=True,ang=35,keep=None,uv=None,inner=False):
        """level: keep only faces lying on that level of the body field (a skin); otherwise all faces. mat may be a function(centres, normals, f) -> names"""
        if isinstance(M,Man):
            if M.is_empty(): return
            V,T=tris(M)
        else: V,T=M
        A,B,C=V[T[:,0]],V[T[:,1]],V[T[:,2]]; n=np.cross(B-A,C-A); ar=np.linalg.norm(n,axis=1); ok=ar>1e-11; T=T[ok]; n=n[ok]/ar[ok,None]; ar=ar[ok]; c=(V[T[:,0]]+V[T[:,1]]+V[T[:,2]])/3
        cap=(np.abs(V[T][:,:,1]).max(1)<2e-5)&both; 
        fv=s.b.F(*V.T); G=s.b.grad(V); fc=fv[T]; cg=G[T].mean(1); cg/=np.maximum(np.linalg.norm(cg,axis=1,keepdims=True),1e-9); d=(n*cg).sum(1); on=(np.ptp(fc,axis=1)<.0016)&(np.abs(d)>.94)
        k=~cap
        if level is not None: k&=on&(np.abs(fc.mean(1)-level)<.0016)
        if keep is not None: k&=keep(c,n,fc.mean(1))
        # corner normals
        _,inv=np.unique(np.round(V,5),axis=0,return_inverse=True); inv=inv.ravel(); vid=inv[T].ravel(); o=np.argsort(vid,kind='stable'); off=np.r_[0,np.flatnonzero(np.diff(vid[o]))+1,len(o)]; CN=_smooth(np.zeros((len(vid),3)),off.astype('i8'),o.astype('i8'),n,ar,math.cos(math.radians(ang))).reshape(-1,3,3)
        gn=G[T]*np.sign(d)[:,None,None]; CN=np.where(on[:,None,None],gn,CN); 
        P=V[T][k]; CN=CN[k]
        if not len(P): return
        ms=mat(c[k],n[k],fc.mean(1)[k]) if callable(mat) else np.full(len(P),mat,dtype=object); U=np.zeros((len(P),3,2)) if uv is None else uv(P)
        for f in ([0] if not both else [0,1] if s.side==0 else [0] if s.side>0 else [1]):
            Q=P.copy(); R=CN.copy(); UU=U
            if f: Q[...,1]*=-1; R[...,1]*=-1; Q=Q[:,::-1]; R=R[:,::-1]; UU=U[:,::-1]
            s.P.append(Q); s.N.append(R); s.M.append(ms); s.U.append(UU)
    def quad(s,o,n,w,h,mat,uvr,up=(0,0,1),both=False):
        """decal facing n; uvr = (u0,v0,u1,v1), v grows downwards"""
        F=frame(o,n,up); q=np.array([[-w/2,-h/2,0],[w/2,-h/2,0],[w/2,h/2,0],[-w/2,h/2,0]]); W=q@F[:,:3].T+F[:,3]; u0,v0,u1,v1=uvr; U=np.array([[u0,v1],[u1,v1],[u1,v0],[u0,v0]]); T=np.array([[0,1,2],[0,2,3]]); s.P.append(W[T]); s.N.append(np.broadcast_to(F[:,2],(2,3,3)).copy()); s.M.append(np.full(2,mat,dtype=object)); s.U.append(U[T])
    def save(s,path,**meta):
        import json
        P=np.concatenate(s.P); N=np.concatenate(s.N); M=np.concatenate(s.M).astype(str); U=np.concatenate(s.U); names=sorted(set(M)); ids=np.searchsorted(names,M); L=meta.pop('Lt',None) or s.b.L; Q=np.stack([L/2-P[...,0],P[...,2],P[...,1]],-1); R=np.stack([-N[...,0],N[...,2],N[...,1]],-1)
        np.savez(path,P=Q.astype('f4'),N=R.astype('f4'),M=ids.astype('u1'),U=U.astype('f4'),meta=json.dumps(dict(names=names,L=L,W=s.b.W,H=s.b.H,**meta))); print(path.split('/')[-1],len(P),'tris',{n:int((M==n).sum()) for n in names})
