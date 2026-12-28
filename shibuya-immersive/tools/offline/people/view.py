# cycles contact sheet of finished characters: view.py out.png mode(head|full|q) ids...
import sys,os,math,json; import numpy as np; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import bpy
S='/tmp/claude-0/s/339932951451/scratchpad/ppl/out/'; out,mode=sys.argv[1:3]; ids=sys.argv[3:]
bpy.ops.wm.read_factory_settings(use_empty=True); import addon_utils; addon_utils.enable('cycles'); sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.cycles.device='CPU'; sc.cycles.samples=int(os.environ.get("SPP","20")); sc.cycles.use_denoising=True; sc.render.threads_mode='FIXED'; sc.render.threads=2; sc.cycles.transparent_max_bounces=16
def tex(n,p,cs=None):
    t=n.new('ShaderNodeTexImage'); t.image=bpy.data.images.load(p); 
    if cs: t.image.colorspace_settings.name=cs
    return t
step=.42 if mode=='head' else .75
for i,c in enumerate(ids):
    z=np.load(S+c+'.npz'); V=z['V'].astype('f4').copy(); 
    if mode=='q': a=.7; R=np.array([[math.cos(a),-math.sin(a),0],[math.sin(a),math.cos(a),0],[0,0,1]]); V=(V@R.T).astype('f4')
    N=z['N']; N=N@R.T if mode=='q' else N; V[:,0]+=i*step; T=z['T']; m=bpy.data.meshes.new(c); m.vertices.add(len(V)); m.vertices.foreach_set('co',V.ravel()); m.loops.add(T.size); m.loops.foreach_set('vertex_index',T.ravel().astype('i4')); m.polygons.add(len(T)); m.polygons.foreach_set('loop_start',np.arange(0,T.size,3,dtype='i4')); m.polygons.foreach_set('material_index',z['M'].astype('i4')); u=m.uv_layers.new(); q=z['uv'][T.ravel()].copy(); q[:,1]=1-q[:,1]; u.data.foreach_set('uv',q.ravel().astype('f4')); m.update(); m.shade_smooth(); m.normals_split_custom_set_from_vertices(N.astype('f4').tolist()); o=bpy.data.objects.new(c,m); sc.collection.objects.link(o)
    for k,p in enumerate(('b','h','op')):
        mt=bpy.data.materials.new(p); m.materials.append(mt); mt.use_nodes=True; n=mt.node_tree.nodes; l=mt.node_tree.links; b=n['Principled BSDF']
        if p=='op':
            c=ids[i]
            if os.path.exists(S+c+'_op.png'): t=tex(n,S+c+'_op.png'); l.new(t.outputs[0],b.inputs['Base Color']); g=n.new('ShaderNodeNewGeometry'); mm=n.new('ShaderNodeMath'); mm.operation='SUBTRACT'; mm.use_clamp=True; l.new(t.outputs[1],mm.inputs[0]); l.new(g.outputs['Backfacing'],mm.inputs[1]); l.new(mm.outputs[0],b.inputs['Alpha']); b.inputs['Roughness'].default_value=.45
            continue
        c=(ids[i] if p=='h' else ids[i][:-1]+'a'); t=tex(n,S+c+'_'+p+'c.png'); l.new(t.outputs[0],b.inputs['Base Color']); t=tex(n,S+c+'_'+p+'n.png','Non-Color'); nn=n.new('ShaderNodeNormalMap'); l.new(t.outputs[0],nn.inputs['Color']); l.new(nn.outputs[0],b.inputs['Normal']); t=tex(n,S+c+'_'+p+'m.png','Non-Color'); s=n.new('ShaderNodeSeparateColor'); l.new(t.outputs[0],s.inputs[0]); l.new(s.outputs[0],b.inputs['Roughness'])
        if p=='h': b.inputs['Subsurface Weight'].default_value=.12; b.inputs['Subsurface Radius'].default_value=(.008,.003,.0015)
def area(e,s,loc,rot): a=bpy.data.lights.new('s','AREA'); a.energy=e; a.size=s; o=bpy.data.objects.new('s',a); sc.collection.objects.link(o); o.location=loc; o.rotation_euler=[math.radians(x) for x in rot]
cx=(len(ids)-1)*step/2; area(90+30*len(ids),2.2,(cx-1.6,-2.4,2.9),(58,0,-32))
w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.75,.8,.9,1); w.node_tree.nodes['Background'].inputs[1].default_value=.55
cam=bpy.data.cameras.new('c'); cam.type='ORTHO'; co=bpy.data.objects.new('c',cam); sc.collection.objects.link(co); sc.camera=co; co.rotation_euler=(math.pi/2,0,0); W=step*len(ids); hh=.46 if mode=='head' else 1.95; px=(430 if mode=='head' else 420)/step*(1 if mode=='head' else .8); sc.render.resolution_x=int(W*px); sc.render.resolution_y=int(hh*px); cam.ortho_scale=max(W,hh); co.location=(cx,-4,1.62 if mode=='head' else .93); sc.view_settings.view_transform='AgX'; sc.view_settings.look='AgX - Medium High Contrast' if 'AgX - Medium High Contrast' in [x.name for x in sc.view_settings.bl_rna.properties['look'].enum_items] else 'None'
sc.render.filepath=out; bpy.ops.render.render(write_still=True)
