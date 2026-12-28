import sys,glob,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import bpy; import numpy as np
from bones import K,IX
R='/home/user/microsoft/microsoft-rocketbox/Assets/Avatars/'; out=sys.argv[1]
for n in sys.argv[2:]:
    d=glob.glob(R+'*/'+n)[0]; bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.fbx(filepath=d+'/Export/'+n+'.fbx',use_anim=False)
    ob=[o for o in bpy.data.objects if o.type=='MESH']; assert len(ob)==1,(n,[o.name for o in ob]); o=ob[0]
    pre=[b.name for a in bpy.data.objects if a.type=='ARMATURE' for b in a.data.bones if b.name.endswith(' Pelvis')][0][:-7]
    for v in o.vertex_groups:
        if v.name.startswith(pre) and pre!='Bip01': v.name='Bip01'+v.name[len(pre):]
    for a in bpy.data.objects:
        if a.type=='ARMATURE' and pre!='Bip01':
            for b in a.data.bones:
                if b.name.startswith(pre): b.name='Bip01'+b.name[len(pre):]
    arm=[a for a in bpy.data.objects if a.type=='ARMATURE'][0]; m=o.data; m.calc_loop_triangles()
    MW=np.array(o.matrix_world); V=np.empty(len(m.vertices)*3); m.vertices.foreach_get('co',V); V=V.reshape(-1,3)@MW[:3,:3].T+MW[:3,3]
    nl=len(m.loops); lv=np.empty(nl,int); m.loops.foreach_get('vertex_index',lv); uv=np.empty(nl*2); 
    # the uv set used by the materials is the first one
    m.uv_layers[0].data.foreach_get('uv',uv); uv=uv.reshape(-1,2); N=np.empty(nl*3); m.corner_normals.foreach_get('vector',N); N3=np.linalg.inv(MW[:3,:3]).T; N=N.reshape(-1,3)@N3.T; N/=np.linalg.norm(N,axis=1,keepdims=True)+1e-9
    nt=len(m.loop_triangles); T=np.empty(nt*3,int); m.loop_triangles.foreach_get('loops',T); T=T.reshape(-1,3); M=np.empty(nt,int); m.loop_triangles.foreach_get('material_index',M)
    kinds=[]; 
    for s in o.material_slots: k=s.material.name.lower(); kinds.append(0 if 'body' in k else 1 if 'head' in k else 2)
    M=np.array(kinds)[M]
    g=[v.name for v in o.vertex_groups]; W=np.zeros((len(V),len(K)),np.float32); face=np.zeros((len(V),len(g)),np.float32)
    par={b.name:(b.parent.name if b.parent else None) for b in arm.data.bones}
    def up(x):
        while x is not None and x not in IX: x=par.get(x)
        return IX.get(x,0)
    mp=[up(x) if x in par else 0 for x in g]
    for i,v in enumerate(m.vertices):
        for q in v.groups: W[i,mp[q.group]]+=q.weight; face[i,q.group]=q.weight
    AW=np.array(arm.matrix_world); B=np.array([AW@np.array(arm.data.bones[k].matrix_local) for k in K]); jb={x:(AW@np.array(arm.data.bones[x].matrix_local))[:3,3] for x in par}
    # rigid bind frames (drop the unit scale)
    for i in range(len(B)): B[i,:3,:3]/=np.linalg.norm(B[i,:3,:3],axis=0)
    np.savez_compressed(out+'/'+n+'.npz',V=V.astype('f4'),lv=lv,uv=uv.astype('f4'),N=N.astype('f4'),T=T,M=M,W=W,face=face,g=np.array(g),B=B,jn=np.array(list(jb)),jp=np.array(list(jb.values())))
    print(n,V.min(0).round(3),V.max(0).round(3),nt,np.bincount(M),'head bone',B[5][:3,3].round(4))
