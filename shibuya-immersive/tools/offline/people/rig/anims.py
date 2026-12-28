import sys,glob,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import bpy; import numpy as np
from bones import K
A='/home/user/microsoft/microsoft-rocketbox/Assets/Animations/'; out=sys.argv[1]; raw=sys.argv[2]
B={g:np.load(raw+'/'+n+'.npz')['B'] for g,n in (('f','Female_Adult_03'),('m','Male_Adult_10'))}
for f in sys.argv[3:]:
    p=glob.glob(A+'*/'+f+'.max.fbx')[0]; bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.fbx(filepath=p,use_anim=True)
    arm=[o for o in bpy.data.objects if o.type=='ARMATURE'][0]; sc=bpy.context.scene; a=[a for a in bpy.data.actions if a.name.startswith('Bip01|')][0]; f0,f1=map(int,a.frame_range); n=f1-f0+1; W=np.empty((n,len(K),4,4))
    for i in range(n):
        sc.frame_set(f0+i); M=np.array(arm.matrix_world)
        for j,k in enumerate(K): W[i,j]=M@np.array(arm.pose.bones[k].matrix)
    s=np.linalg.norm(W[...,:3,:3],axis=2,keepdims=True); W[...,:3,:3]/=s
    IB=np.linalg.inv(B[f[0]]); SK=W@IB
    root=W[:,0,:3,3]; print(f,n,'travel',(root[-1]-root[0]).round(3),'loop err',np.abs(SK[-1]-SK[0])[...,:3,:3].max().round(4))
    np.savez_compressed(out+'/'+f+'.npz',SK=SK.astype('f4'),W=W.astype('f4'))
