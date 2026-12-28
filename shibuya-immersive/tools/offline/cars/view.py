# cycles preview: view.py out.png yaw,pitch,zoom[;...] car.npz [wheel.npz]
import sys,json,math; import numpy as np, bpy
out,views,files=sys.argv[1],sys.argv[2],sys.argv[3:]
COL=dict(paint=(.55,.56,.57),glass=(.02,.025,.025),wglass=(.03,.035,.035),chrome=(.8,.8,.8),mirror=(.8,.8,.8),alloy=(.55,.55,.56),head=(1,1,1),drl=(1,1,1),clear=(.9,.9,.9),red=(.35,.005,.005),tail=(.6,.01,.01),indic=(.8,.3,.02),white=(.8,.8,.8),plate=(.75,.75,.72),seat=(.1,.1,.11),seat2=(.14,.14,.15),liner=(.35,.34,.32),disc=(.4,.4,.4),reverse=(.9,.9,.9))
bpy.ops.wm.read_factory_settings(use_empty=True); import addon_utils; addon_utils.enable('cycles'); sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.cycles.device='CPU'; sc.cycles.samples=24; sc.cycles.use_denoising=True; sc.render.threads_mode='FIXED'; sc.render.threads=4
mats={}
def mat(n):
    if n in mats: return mats[n]
    mt=bpy.data.materials.new(n); mt.use_nodes=True; b=mt.node_tree.nodes['Principled BSDF']; c=COL.get(n,(.012,.012,.013)); b.inputs['Base Color'].default_value=(*c,1); b.inputs['Roughness'].default_value={'paint':.25,'chrome':.08,'mirror':.02,'glass':.02,'wglass':.02,'alloy':.25,'black':.25,'pblack':.08}.get(n,.5); b.inputs['Metallic'].default_value=1. if n in('chrome','mirror','alloy','disc') else 0.
    if n=='paint': b.inputs['Coat Weight'].default_value=1.
    if n in('glass','wglass','clear','red'): b.inputs['Alpha'].default_value={'glass':.62,'wglass':.3,'clear':.12,'red':.6}[n]
    if n in('head','drl'): b.inputs['Emission Color'].default_value=(1,1,1,1); b.inputs['Emission Strength'].default_value=1.5
    mats[n]=mt; return mt
def load(f):
    z=np.load(f); meta=json.loads(str(z['meta'])); P=z['P'].reshape(-1,3); P=np.stack([P[:,0],-P[:,2],P[:,1]],1); N=z['N'].reshape(-1,3); N=np.stack([N[:,0],-N[:,2],N[:,1]],1); n=len(P); me=bpy.data.meshes.new(f); me.vertices.add(n); me.vertices.foreach_set('co',P.astype('f4').ravel()); me.loops.add(n); me.loops.foreach_set('vertex_index',np.arange(n,dtype='i4')); me.polygons.add(n//3); me.polygons.foreach_set('loop_start',np.arange(0,n,3,dtype='i4')); 
    for x in meta['names']: me.materials.append(mat(x))
    me.polygons.foreach_set('material_index',z['M'].astype('i4')); me.update(); me.shade_smooth(); me.normals_split_custom_set(N.astype('f4').tolist()); return me,meta
me,meta=load(files[0]); o=bpy.data.objects.new('car',me); sc.collection.objects.link(o)
if len(files)>1:
    wm,_=load(files[1]); 
    for x in meta['wh']:
        for s in(1,-1): w=bpy.data.objects.new('w',wm); sc.collection.objects.link(w); w.location=(x,-s*(meta['W']/2-meta['inset']),meta['R']); w.rotation_euler=(0,0,0 if s>0 else math.pi)
g=bpy.data.meshes.new('g'); g.from_pydata([(-30,-30,0),(30,-30,0),(30,30,0),(-30,30,0)],[],[(0,1,2,3)]); go=bpy.data.objects.new('g',g); sc.collection.objects.link(go); gm=bpy.data.materials.new('gm'); gm.use_nodes=True; gm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=(.16,.16,.165,1); gm.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value=.6; g.materials.append(gm)
for (x,y,z,s,e,r) in [(0,0,6,5,450,(0,0,0)),(3,-7,3.4,4,360,(65,0,24)),(-6,5,3,4,220,(-60,0,-130))]: a=bpy.data.lights.new('a','AREA'); a.energy=e; a.size=s; a.shape='RECTANGLE'; a.size_y=s*.35; q=bpy.data.objects.new('a',a); sc.collection.objects.link(q); q.location=(x,y,z); q.rotation_euler=[math.radians(v) for v in r]
w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.62,.72,.85,1); w.node_tree.nodes['Background'].inputs[1].default_value=.55
from mathutils import Vector
cam=bpy.data.cameras.new('c'); cam.lens=60; co=bpy.data.objects.new('c',cam); sc.collection.objects.link(co); sc.camera=co; sc.view_settings.view_transform='AgX'; sc.render.resolution_x=860; sc.render.resolution_y=500
for i,v in enumerate(views.split(';')):
    a=[float(q) for q in v.split(',')]; yaw,pit,dist=a[:3]; tx,tz=(a[3],a[4]) if len(a)>3 else (0,meta['H']*.46); T=Vector((tx,0,tz)); y,p=math.radians(yaw),math.radians(pit); co.location=T+Vector((math.cos(y)*math.cos(p),-math.sin(y)*math.cos(p),math.sin(p)))*dist; co.rotation_euler=(T-co.location).to_track_quat('-Z','Y').to_euler(); sc.render.filepath=out.replace('.png',f'_{i}.png'); bpy.ops.render.render(write_still=True)
