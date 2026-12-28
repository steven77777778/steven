# npz -> indexed vertex data for the simplifier; opaque first, then see-through parts
import sys,json; import numpy as np; S='/tmp/claude-0/s/339932951451/scratchpad/cars/'
TR={'glass','wglass','clear','red','glassp'}; UV=json.load(open(S+'out/atlas.json')); 
MATS=['paint','pblack','black','rubber','frit','gap','under','liner','chrome','mirror','alloy','alloyd','tyre','disc','caliper','lampblk','redin','head','clearfog','drl','indic','tail','brake','reverse','tailr','white','plate','carpet','dash','seat','seat2','navi','gauge','led','tsign','sign','deco','livery','dest','busname','alu','bus','busred','busfloor','busseat','yellow','cablight','glass','wglass','clear','red','glassp']
for k in sys.argv[1:]:
    z=np.load(S+f'out/{k}.npz'); meta=json.loads(str(z['meta'])); P=z['P'].reshape(-1,3); N=z['N'].reshape(-1,3); U=z['U'].reshape(-1,2).copy(); g=np.array([MATS.index(n) for n in meta['names']])[z['M']]; M=np.repeat(g,3)
    for n,(u0,v0,u1,v1) in UV.items(): s=M==MATS.index(n); U[s]=np.c_[u0+(u1-u0)*U[s,0],v0+(v1-v0)*U[s,1]]
    s=M==MATS.index('plate'); U[s]=np.c_[.002+.246*U[s,0],.002+.121*U[s,1]]
    key=np.c_[np.round(P*8000),np.round(N*60),M,np.round(U*4096)].astype('i4'); _,first,inv=np.unique(key,axis=0,return_index=True,return_inverse=True); inv=inv.ravel(); t=np.isin(g,[MATS.index(x) for x in TR]); T=inv.reshape(-1,3); ok=(T[:,0]!=T[:,1])&(T[:,1]!=T[:,2])&(T[:,0]!=T[:,2])
    P[first].astype('f4').tofile(S+f'lod/{k}.pos'); np.c_[N[first],M[first]/8.].astype('f4').tofile(S+f'lod/{k}.att'); T[ok&~t].astype('u4').tofile(S+f'lod/{k}.o'); T[ok&t].astype('u4').tofile(S+f'lod/{k}.t'); U[first].astype('f4').tofile(S+f'lod/{k}.uvs'); json.dump(dict(meta,mats=MATS),open(S+f'lod/{k}.json','w')); print(k,len(first),'verts',ok.sum(),'tris')
