# scans -> game-ready protos: scan.py ; writes raw buffers for the simplifier and a texture list
import sys,os,json,struct; import numpy as np; from PIL import Image
S='/tmp/claude-0/s/339932951451/scratchpad/shop/'; G='/home/user/kevinzakka/mujoco_scanned_objects/models/'; os.makedirs(S+'scan',exist_ok=True)
def obj(f):
    V=[];T=[];F=[]
    for l in open(f):
        if l.startswith('v '): V.append([float(x) for x in l.split()[1:4]])
        elif l.startswith('vt '): T.append([float(x) for x in l.split()[1:3]])
        elif l.startswith('f '):
            q=[tuple(int(x) if x else 0 for x in (a.split('/')+['',''])[:2]) for a in l.split()[1:]]; F+=[(q[0],q[i],q[i+1]) for i in range(1,len(q)-1)]
    F=np.array(F); V=np.array(V); T=np.array(T); c=F.reshape(-1,2)-1; P=V[c[:,0]]; U=T[c[:,1]]; P=np.stack([P[:,0],P[:,2],-P[:,1]],1); U[:,1]=1-U[:,1]; return P,U,None,[(0,len(P))]
def gltf(n):
    d=S+f'ph/{n}/'; j=json.load(open(d+n+'_1k.gltf')); B=[open(d+b['uri'],'rb').read() for b in j['buffers']]; CT={5126:'f4',5123:'u2',5125:'u4',5121:'u1'}; NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}
    def acc(i): a=j['accessors'][i]; bv=j['bufferViews'][a['bufferView']]; n=NC[a['type']]; dt=np.dtype(CT[a['componentType']]); o=bv.get('byteOffset',0)+a.get('byteOffset',0); st=bv.get('byteStride',0) or dt.itemsize*n; r=np.frombuffer(B[bv['buffer']],'u1',count=st*(a['count']-1)+dt.itemsize*n,offset=o); r=np.lib.stride_tricks.as_strided(r,(a['count'],dt.itemsize*n),(st,1)).copy().view(dt).reshape(a['count'],n); return r
    P=[];U=[];N=[];M=[]
    def walk(i,m):
        q=j['nodes'][i]; t=np.eye(4)
        if 'matrix' in q: t=np.array(q['matrix']).reshape(4,4).T
        else:
            s=np.array(q.get('scale',[1,1,1])); x,y,z,w=q.get('rotation',[0,0,0,1]); R=np.array([[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]]); t[:3,:3]=R*s; t[:3,3]=q.get('translation',[0,0,0])
        m=m@t
        if 'mesh' in q:
            for p in j['meshes'][q['mesh']]['primitives']:
                ix=acc(p['indices']).ravel(); a=p['attributes']; P.append(acc(a['POSITION'])[ix]@m[:3,:3].T+m[:3,3]); nn=acc(a['NORMAL'])[ix]@np.linalg.inv(m[:3,:3]); N.append(nn/np.maximum(np.linalg.norm(nn,axis=1,keepdims=True),1e-9)); U.append(acc(a['TEXCOORD_0'])[ix].astype('f8')); M.append((p.get('material',0),len(ix)))
        for c in q.get('children',[]): walk(c,m)
    for r in j['scenes'][j.get('scene',0)]['nodes']: walk(r,np.eye(4))
    seg=[];o=0; mats=[]
    for m,n0 in M: seg.append((m,o,o+n0)); o+=n0
    im=lambda i:None if i is None else j['images'][j['textures'][i]['source']]['uri']
    for q in j['materials']: b=q.get('pbrMetallicRoughness',{}); mats.append([im(b.get('baseColorTexture',{}).get('index')),im(q.get('normalTexture',{}).get('index')),im(b.get('metallicRoughnessTexture',{}).get('index')),q.get('alphaMode','OPAQUE')])
    return np.concatenate(P),np.concatenate(U),np.concatenate(N),seg,mats
out={}
def save(n,P,U,N,seg,mats,src):
    if N is None:
        k=np.round(P*20000).astype('i8'); _,inv=np.unique(k,axis=0,return_inverse=True); inv=inv.ravel(); T=P.reshape(-1,3,3); fn=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]); A=np.zeros((inv.max()+1,3)); np.add.at(A,inv,np.repeat(fn,3,0)); N=A[inv]; N/=np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-12)
    lo=P.min(0); hi=P.max(0); P=P-np.array([(lo[0]+hi[0])/2,lo[1],(lo[2]+hi[2])/2]); M=np.zeros(len(P))
    for m,a,b in seg: M[a:b]=m
    key=np.c_[np.round(P*20000),np.round(N*100),np.round(U*8192),M].astype('i8'); _,f,inv=np.unique(key,axis=0,return_index=True,return_inverse=True); inv=inv.ravel().astype('u4'); T=inv.reshape(-1,3); T=T[(T[:,0]!=T[:,1])&(T[:,1]!=T[:,2])&(T[:,2]!=T[:,0])]
    P[f].astype('f4').tofile(S+f'scan/{n}.pos'); np.c_[N[f],U[f],M[f]].astype('f4').tofile(S+f'scan/{n}.att'); T.astype('u4').tofile(S+f'scan/{n}.idx'); out[n]=dict(size=[round(float(x),4) for x in hi-lo],tris=len(T),mats=mats,src=src)
for n in open(S+'gso.txt').read().split():
    P,U,N,s=obj(G+n+'/model.obj'); save(n,P,U,None,[(0,0,len(P))],[['texture.png',None,None,'OPAQUE']],'gso')
for n in open(S+'ph.txt').read().split(): save(n,*gltf(n),'ph')
json.dump(out,open(S+'scan/index.json','w'),indent=0); print(len(out)); print({k:(v['size'],v['tris'],len(v['mats'])) for k,v in out.items()})
