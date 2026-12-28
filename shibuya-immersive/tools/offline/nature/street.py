# scanned street furniture -> compact meshes + three maps each; runs with Blender's python, appended to the nature pack by bark.py
import bpy,glob,json,numpy as np; S='/tmp/claude-0/s/339932951451/scratchpad/'
CFG={'water_manhole_cover':(1.0,'mh'),'utility_box_01':(1.05,'ub1'),'utility_box_02':(1.05,'ub2'),'power_box_01':(1.0,'pb'),'security_camera_02':(1.15,'cam')}
for name,(sc,key) in CFG.items():
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=glob.glob(S+'shop/ph/'+name+'/**/*.gltf',recursive=True)[0]); P,N,U,I=[],[],[],[]; n=0
    for o in [o for o in bpy.data.objects if o.type=='MESH']:
        if name=='power_box_01' and o.data.name.startswith('Plane'): continue
        if len(o.data.polygons)>7000: m=o.modifiers.new('d','DECIMATE'); m.ratio=7000/len(o.data.polygons); bpy.context.view_layer.objects.active=o; bpy.ops.object.modifier_apply(modifier='d')
        me=o.data; me.calc_loop_triangles(); L=len(me.loops); co=np.zeros(len(me.vertices)*3); me.vertices.foreach_get('co',co); co=co.reshape(-1,3); M=np.array(o.matrix_world); co=co@M[:3,:3].T+M[:3,3]; vi=np.zeros(L,int); me.loops.foreach_get('vertex_index',vi); no=np.zeros(L*3); me.corner_normals.foreach_get('vector',no); no=no.reshape(-1,3)@np.linalg.inv(M[:3,:3]); no/=np.linalg.norm(no,axis=1,keepdims=True)+1e-9; uv=np.zeros(L*2); me.uv_layers[0].data.foreach_get('uv',uv); uv=uv.reshape(-1,2); tl=np.zeros(len(me.loop_triangles)*3,int); me.loop_triangles.foreach_get('loops',tl)
        P.append(co[vi]); N.append(no); U.append(uv); I.append(tl+n); n+=L
    P,N,U,I=(np.concatenate(a) for a in(P,N,U,I)); P=np.c_[P[:,0],P[:,2],-P[:,1]]*sc; N=np.c_[N[:,0],N[:,2],-N[:,1]]; U=np.c_[U[:,0],1-U[:,1]]; K=np.c_[P.round(4),(N*50).round(),U.round(4)]; _,f,inv=np.unique(K,axis=0,return_index=True,return_inverse=True); np.savez(S+f'nature/x_{key}.npz',P=P[f],N=N[f],U=U[f],I=inv.ravel()[I]); print(name,len(f),len(I)//3,'box',P.min(0).round(2),P.max(0).round(2),'uv',U.min().round(2),U.max().round(2))
