# scanned trees -> decimated wood + one record per leaf (position, frame, size, occlusion); run with Blender's python
import bpy,sys,glob,numpy as np; S='/tmp/claude-0/s/339932951451/scratchpad/'; sys.path.insert(0,S+'pk')
import scipy.sparse as sp, scipy.sparse.csgraph as cg
from scipy.spatial import cKDTree
from pak import Pak
CFG=[('jacaranda_tree',.44,44000,(5200,15000),(900,2600)),('tree_small_02',1.6,30000,(3200,11000),(500,1900))]
P=Pak('nature',{}); meta=[]; rng=np.random.RandomState(5)
def arr(me,what,attr,n,dt=float): a=np.zeros(len(getattr(me,what))*n,dt); getattr(me,what).foreach_get(attr,a); return a.reshape(-1,n) if n>1 else a
def deci(V,T,target):
    me=bpy.data.meshes.new('d'); me.from_pydata(V.tolist(),[],T.tolist()); o=bpy.data.objects.new('d',me); bpy.context.scene.collection.objects.link(o); bpy.context.view_layer.objects.active=o; o.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=1e-4); bpy.ops.object.mode_set(mode='OBJECT')
    m=o.modifiers.new('x','DECIMATE'); m.ratio=min(1,target/max(1,len(me.polygons))); bpy.ops.object.modifier_apply(modifier='x'); me=o.data; me.calc_loop_triangles(); V2=arr(me,'vertices','co',3); T2=arr(me,'loop_triangles','vertices',3,int); N2=np.array([v.normal[:] for v in me.vertices]); bpy.data.objects.remove(o); return V2,T2,N2
for k,(name,sc,nl,w0,w1) in enumerate(CFG):
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=glob.glob(S+'shop/ph/'+name+'/**/*.gltf',recursive=True)[0]); o=[o for o in bpy.data.objects if o.type=='MESH'][0]; me=o.data
    V=arr(me,'vertices','co',3); T=arr(me,'polygons','vertices',3,int); mi=arr(me,'polygons','material_index',1,int); V=np.c_[V[:,0],V[:,2],-V[:,1]]*sc; V[:,1]-=.03*sc; mn=[m.name for m in me.materials]; part=lambda s:T[mi==[i for i,q in enumerate(mn) if s in q][0]]
    L=part('leav'); key=np.unique(V[L].reshape(-1,3).round(5),axis=0,return_inverse=True); U=key[0]; q=key[1].reshape(-1,3); g=sp.coo_matrix((np.ones(len(q)*2),(np.r_[q[:,0],q[:,1]],np.r_[q[:,1],q[:,2]])),shape=(len(U),)*2); c,lab=cg.connected_components(g,directed=False)
    cnt=np.bincount(lab); cen=np.stack([np.bincount(lab,U[:,i]) for i in range(3)],1)/cnt[:,None]; D=U-cen[lab]; cov=np.zeros((c,3,3))
    for i in range(3):
        for j in range(3): cov[:,i,j]=np.bincount(lab,D[:,i]*D[:,j])/cnt
    w,E=np.linalg.eigh(cov); ax=E[:,:,2]; nr=E[:,:,0]; ln=np.sqrt(np.maximum(w[:,2],1e-9))*3.4; wd=np.sqrt(np.maximum(w[:,1],1e-9))*3.4; ok=(cnt>3)&(cen[:,1]>(2.55 if k==0 else 2.2)); cen,ax,nr,ln,wd=(a[ok] for a in(cen,ax,nr,ln,wd)); print(name,'leaves',len(cen),'len %.3f wid %.3f'%(np.median(ln),np.median(wd)),'height %.2f'%V[:,1].max())
    trunk=V[:,1].min(); mid=np.array([cen[:,0].mean(),cen[:,1].mean(),cen[:,2].mean()]); base=V[part('trunk')]; base=base.reshape(-1,3); base=base[base[:,1]<base[:,1].min()+.4]; off=np.array([base[:,0].mean(),0,base[:,2].mean()])
    # occlusion: how much foliage lies between a point and the sky
    G=.22; lo=cen.min(0)-1; dim=np.ceil((cen.max(0)+1-lo)/G).astype(int); den=np.zeros(dim); np.add.at(den,tuple(((cen-lo)/G).astype(int).T),ln*wd*.5/G**2); dirs=rng.normal(size=(40,3)); dirs[:,1]=np.abs(dirs[:,1])*1.1-.25; dirs/=np.linalg.norm(dirs,axis=1,keepdims=True); wt=np.clip(dirs[:,1]+.45,.1,None); wt/=wt.sum()
    def ao(Q):
        s=np.zeros(len(Q))
        for d,x in zip(dirs,wt):
            t=np.zeros(len(Q))
            for i in range(1,15): c_=((Q+d*(i*G)-lo)/G).astype(int); in_=((c_>=0)&(c_<dim)).all(1); t[in_]+=den[tuple(c_[in_].T)]
            s+=x*np.exp(-t*.85)
        return s
    A=ao(cen); print('  leaf light',np.percentile(A,(5,50,95)).round(2)); pick=rng.permutation(len(cen))[:nl]; gs=(len(cen)/len(pick))**.5; out=cen-mid; out/=np.linalg.norm(out,axis=1,keepdims=True); fl=np.sign((nr*(out+np.array([0,.6,0]))).sum(1)); nr=nr*np.where(fl==0,1,fl)[:,None]
    P.add(f'l{k}.p',np.round((cen-off)[pick]*2500).astype('<i2')); P.add(f'l{k}.n',np.round(nr[pick]*127).astype('i1')); P.add(f'l{k}.a',np.round(ax[pick]*127).astype('i1')); P.add(f'l{k}.s',np.c_[np.clip(ln[pick]*gs*400,1,255),np.clip(wd[pick]*gs*400,1,255),A[pick]*255,rng.randint(0,256,len(pick))].round().astype('u1'))
    Tr,Br=part('trunk'),part('branch')
    if name.startswith('jac'): # twigs below a finger's width carry nothing visible once the leaves are on
        kk=np.unique(V[Br].reshape(-1,3).round(5),axis=0,return_inverse=True); q=kk[1].reshape(-1,3); c2,lb=cg.connected_components(sp.coo_matrix((np.ones(len(q)*2),(np.r_[q[:,0],q[:,1]],np.r_[q[:,1],q[:,2]])),shape=(len(kk[0]),)*2),directed=False); sz=np.bincount(lb[q[:,0]]); keep=np.argsort(-sz)[:2600]; lowy=np.full(c2,9e9); np.minimum.at(lowy,lb,kk[0][:,1]); far=np.zeros(c2); np.maximum.at(far,lb,np.hypot(kk[0][:,0],kk[0][:,2])); keep=[i for i in keep if not (lowy[i]<2.4 and far[i]>1.6)]; Br=Br[np.isin(lb[q[:,0]],keep)]
    info=dict(name=name,n=len(pick),h=round(float(V[:,1].max()),2),wood=[])
    for l,(a,b) in enumerate((w0,w1)):
        def comp(Q): u,i=np.unique(Q,return_inverse=True); return V[u],i.reshape(-1,3)
        (v1,t1,n1),(v2,t2,n2)=deci(*comp(Tr),a),deci(*comp(Br),b); v=np.r_[v1,v2]; t=np.r_[t1,t2+len(v1)]; n=np.r_[n1,n2]; assert len(v)<65536
        P.add(f'w{k}{l}.p',np.round((v-off)*2500).astype('<i2')); P.add(f'w{k}{l}.n',np.c_[np.round(n*127),np.zeros(len(n))].astype('i1')); P.add(f'w{k}{l}.o',np.round(np.sqrt(ao(v))*255).astype('u1')); P.add(f'w{k}{l}.i',t.ravel().astype('<u2')); info['wood'].append([len(v),t.size]); print('  wood',l,len(v),len(t))
    meta.append(info)
P.meta=dict(trees=meta); P.save([S+'proj/public/data'])
