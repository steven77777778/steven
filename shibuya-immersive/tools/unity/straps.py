"""Shoulder straps of the rucksack, laid on the body of each of the 32 people: straps.py <folder with *a.sman and cast.json> <out> [preview.png]
bytes: 'STRP', count, then per person: id (4 characters), how far the rucksack moves back, points, corners, position+normal+uv, indices"""
import json,struct,sys,glob,os,numpy as np
folder,out=sys.argv[1:3]; info=json.load(open(folder+'/cast.json')); TORSO=[0,1,2,3,4,6,25]
def body(f):
    b=open(f,'rb').read(); o=12; nv,a,h,s=struct.unpack_from('<4i',b,o); o+=16; take=lambda n,t:np.frombuffer(b,t,n,o)
    p=take(nv*3,'<f4').reshape(-1,3); o+=nv*24+nv*8; bone=take(nv*4,'u1').reshape(-1,4); o+=nv*4; w=take(nv*4,'u1').reshape(-1,4); o+=nv*4; ix=take(a,'<i4').reshape(-1,3); return p.astype(float),bone,w,ix
def norm(v): return v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1e-9)
def cast(T,o,d,far): # furthest hit within reach, so that jackets count and not the shirt under them
    a,e,f=T; p=np.cross(d,f); q=(e*p).sum(1); q=np.where(abs(q)<1e-12,1e-12,q); s=o-a; u=(s*p).sum(1)/q; r=np.cross(s,e); v=(r@d)/q; t=(f*r).sum(1)/q; ok=(u>=-1e-4)&(v>=-1e-4)&(u+v<=1.0002)&(t>.01)&(t<far); return t[ok].max() if ok.any() else None
done=[]
for c in info['chars']:
    p,bone,w,ix=body(f"{folder}/{c['id']}a.sman"); J=np.array(info['jointsF' if c['female'] else 'jointsM']).reshape(-1,3); C=J[3]; mine=(w*np.isin(bone,TORSO)).sum(1)/255.; t=ix[mine[ix].min(1)>.45]; T=(p[t[:,0]],p[t[:,1]]-p[t[:,0]],p[t[:,2]]-p[t[:,0]])
    back=[]
    for y in np.linspace(-.24,.08,9):
        for x in np.linspace(-.09,.09,5):
            h=cast(T,C+[x,y,0],np.array([0,0,-1.]),.3)
            if h: back.append(-h)
    move=np.percentile(back,12)+.0875+.006; x0=.082 if c['female'] else .098; V=[];N=[];U=[];I=[]
    for s in (-1,1):
        path=[]; o=C+[s*x0,-.01,.0]
        for a in np.linspace(-78,96,30):
            r=np.radians(a); k=(a+78)/174; d=norm(np.array([s*.10*k,np.cos(r),np.sin(r)])); h=cast(T,o,d,.26); path.append(o+d*h if h else [np.nan]*3)
        path=np.array(path); start=path[~np.isnan(path[:,0])][-1]; az0=np.degrees(np.arctan2(abs(start[0]),start[2]-C[2]))
        side=[]
        for k in np.linspace(.06,1,22):
            y=start[1]*(1-k)+(C[1]-.215)*k; a=np.radians(az0+(128-az0)*k**.85); d=np.array([s*np.sin(a),0,np.cos(a)]); o=np.array([0,y,C[2]]); h=cast(T,o,d,.27); side.append(o+d*h if h else [np.nan]*3)
        q=np.vstack([path,side]); q=q[~np.isnan(q[:,0])]; q=np.vstack([[s*.06,C[1]+.105,C[2]+move-.105],q,[s*.105,C[1]-.27,C[2]+move-.11]])
        keep=[q[0]]
        for a in q[1:]:
            if np.linalg.norm(a-keep[-1])>.008: keep.append(a)
        q=np.array(keep); raw=q.copy()
        for _ in range(10): q[1:-1]=q[1:-1]*.5+(q[:-2]+q[2:])*.25
        L=np.r_[0,np.cumsum(np.linalg.norm(np.diff(q,axis=0),axis=1))]; n=40; at=np.linspace(0,L[-1],n); q=np.stack([np.interp(at,L,q[:,i]) for i in range(3)],1)
        tan=norm(np.gradient(q,axis=0)); mid=C+[s*.055,0,0]; axis=np.stack([np.full(n,mid[0]),np.minimum(q[:,1],C[1]+.02),np.full(n,C[2])],1); up=q-axis; up=norm(up-tan*(up*tan).sum(1)[:,None])
        # turn towards the true surface
        for i in range(1,n-1):
            h=cast(T,q[i]-up[i]*.05,up[i],.08)
            if h: q[i]+=up[i]*max(h-.05,0)
        for _ in range(4): q[1:-1]=q[1:-1]*.6+(q[:-2]+q[2:])*.2; up=norm(np.vstack([up[:1],up[1:-1]*.5+(up[:-2]+up[2:])*.25,up[-1:]]))
        tan=norm(np.gradient(q,axis=0)); up=norm(up-tan*(up*tan).sum(1)[:,None]); right=np.cross(tan,up); wide=.021*(1-.45*np.clip((np.arange(n)/n-.78)/.12,0,1)); base=len(V)
        for i in range(n):
            for x,h,a in((-1,-.004,-80),(-.93,.0065,-40),(0,.0095,0),(.93,.0065,40),(1,-.004,80)):
                V.append(q[i]+right[i]*x*wide[i]+up[i]*h-C); r=np.radians(a); N.append(up[i]*np.cos(r)+right[i]*np.sin(r)); U.append((x*wide[i]*8,at[i]*8))
        for i in range(n-1):
            for k in range(4):
                a=base+i*5+k; quad=[(a,a+1,a+5),(a+1,a+6,a+5)]
                for z in quad:
                    f=np.cross(V[z[1]]-V[z[0]],V[z[2]]-V[z[0]]); I+=z if f@N[z[0]]>0 else (z[0],z[2],z[1])
    done.append((c['id'],move,np.hstack([V,N,U]).astype('<f4'),np.array(I,'<u4'),(p,ix,C)))
with open(out,'wb') as f:
    f.write(b'STRP'+struct.pack('<i',len(done)))
    for i,m,v,ix,_ in done: f.write(i.encode().ljust(4)+struct.pack('<fii',m,len(v),len(ix))+v.tobytes()+ix.tobytes())
print(len(done),'people, rucksack moved',[(d[0],round(d[1]*100,1)) for d in done],os.path.getsize(out))
if len(sys.argv)>3:
    from PIL import Image
    b=open(os.path.dirname(out)+'/carry.bytes','rb').read(); o=8; pack=None
    for k in range(3):
        nv,ni,ns=struct.unpack_from('<3i',b,o); o+=12+ns*8; v=np.frombuffer(b,'<f4',nv*8,o).reshape(-1,8); o+=nv*32; ii=np.frombuffer(b,'<u4',ni,o).reshape(-1,3); o+=ni*4; pack=(v,ii)
    def draw(parts,yaw,W=330,H=380):
        img=np.zeros((H,W,3)); zb=np.full((H,W),-1e9); c,s=np.cos(yaw),np.sin(yaw); R=np.array([[c,0,-s],[0,1,0],[s,0,c]])
        for p,ix,col in parts:
            q=p@R.T; X=W/2-q[:,0]*620; Y=H*.42-q[:,1]*620; Z=q[:,2]; a,e,f=q[ix[:,0]],q[ix[:,1]],q[ix[:,2]]; n=norm(np.cross(e-a,f-a)); sh=.25+.75*np.clip(n@norm(np.array([.3,.6,.7])),0,1)
            for t,l,nn in zip(ix,sh,n):
                if nn[2]<=0: continue
                x,y=X[t],Y[t]; x0,x1=int(max(0,x.min())),int(min(W-1,x.max()+1)); y0,y1=int(max(0,y.min())),int(min(H-1,y.max()+1)); d=(x[1]-x[0])*(y[2]-y[0])-(x[2]-x[0])*(y[1]-y[0])
                if abs(d)<1e-6 or x1<x0 or y1<y0: continue
                gx,gy=np.meshgrid(np.arange(x0,x1+1),np.arange(y0,y1+1)); u=((gx-x[0])*(y[2]-y[0])-(x[2]-x[0])*(gy-y[0]))/d; v=((x[1]-x[0])*(gy-y[0])-(gx-x[0])*(y[1]-y[0]))/d; k=1-u-v; z=k*Z[t[0]]+u*Z[t[1]]+v*Z[t[2]]; ok=(k>=-1e-3)&(u>=-1e-3)&(v>=-1e-3)&(z>zb[y0:y1+1,x0:x1+1]); zb[y0:y1+1,x0:x1+1][ok]=z[ok]; img[y0:y1+1,x0:x1+1][ok]=l*np.array(col)
        return (np.clip(img,0,1)**.45*255).astype('u1')
    rows=[]
    for i in (0,4,9,15,18,21,25,30):
        d,m,v,ix,(p,bi,C)=done[i]; parts=[(p-C,bi,(.5,.5,.5)),(v[:,:3].astype(float),ix.reshape(-1,3).astype(int),(.8,.15,.1)),(pack[0][:,:3]+[0,0,m],pack[1].astype(int),(.1,.3,.7))]; rows.append(np.hstack([draw(parts,a) for a in (0,.9,1.9,3.14)]))
    Image.fromarray(np.vstack([np.hstack(rows[k:k+2]) for k in range(0,8,2)])).save(sys.argv[3])
