import bpy,sys,glob,os
import numpy as np
R='/home/user/microsoft/microsoft-rocketbox/Assets/Avatars/'
def load(n):
    p=glob.glob(R+'*/'+n+'/Export/'+n+'.fbx')[0]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=p,use_anim=False)
for n in sys.argv[1:]:
    load(n)
    print('==',n)
    for o in bpy.data.objects:
        if o.type=='MESH':
            m=o.data; m.calc_loop_triangles()
            print(o.name,o.type,len(m.vertices),len(m.loop_triangles),[ (s.material.name) for s in o.material_slots],'uv',len(m.uv_layers),'scale',tuple(round(x,4) for x in o.scale),tuple(round(x,3) for x in o.dimensions), 'vg',len(o.vertex_groups))
            for i,s in enumerate(o.material_slots):
                f=[p for p in m.polygons if p.material_index==i]
                vs=set(v for p in f for v in p.vertices)
                print('   ',s.material.name,len(f),'verts',len(vs))
        elif o.type=='ARMATURE': print(o.name,len(o.data.bones),tuple(o.scale), tuple(round(x,3) for x in o.rotation_euler)); print([b.name for b in o.data.bones]) if n==sys.argv[1] else None
        else: print(o.name,o.type)
