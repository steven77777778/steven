import bpy,sys,glob,os,math
from mathutils import Vector
R='/home/user/microsoft/microsoft-rocketbox/Assets/Avatars/'
out=sys.argv[1]; names=sys.argv[2:]
bpy.ops.wm.read_factory_settings(use_empty=True)
import addon_utils; addon_utils.enable('cycles')
sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.cycles.device='CPU'; sc.cycles.samples=24; sc.cycles.use_denoising=True; sc.render.threads_mode='FIXED'; sc.render.threads=2
def mat(tex,pre,kind):
    m=bpy.data.materials.new(kind); m.use_nodes=True; n=m.node_tree.nodes; l=m.node_tree.links; b=n['Principled BSDF']; b.inputs['Roughness'].default_value=.5
    c=n.new('ShaderNodeTexImage'); c.image=bpy.data.images.load((glob.glob(tex+pre+'_'+kind+'_color.tga')+glob.glob(tex+'*'+kind+'*color*.tga'))[0]); l.new(c.outputs[0],b.inputs['Base Color'])
    if kind=='opacity': l.new(c.outputs[1],b.inputs['Alpha'])
    else:
        q=n.new('ShaderNodeTexImage'); q.image=bpy.data.images.load((glob.glob(tex+pre+'_'+kind+'_normal.tga')+glob.glob(tex+'*'+kind+'*normal*.tga'))[0]); q.image.colorspace_settings.name='Non-Color'; nm=n.new('ShaderNodeNormalMap'); l.new(q.outputs[0],nm.inputs['Color']); l.new(nm.outputs[0],b.inputs['Normal'])
        if kind=='head': b.inputs['Subsurface Weight'].default_value=.15; b.inputs['Subsurface Radius'].default_value=(.01,.004,.002)
    return m
for i,n in enumerate(names):
    d=glob.glob(R+'*/'+n)[0]; pre=len(bpy.data.objects); old=set(bpy.data.objects)
    bpy.ops.import_scene.fbx(filepath=d+'/Export/'+n+'.fbx',use_anim=False)
    new=[o for o in bpy.data.objects if o not in old]
    for o in new:
        if o.type=='MESH':
            code=o.material_slots[0].material.name.split('_')[0]
            hc=[s.material.name for s in o.material_slots]
            for s in o.material_slots:
                k=s.material.name.split('.')[0]; kind='body' if 'body' in k else 'head' if 'head' in k else 'opacity'; p=k[:-(len(kind)+1)]
                s.material=mat(d+'/Textures/',p,kind)
        if o.parent is None: o.location.x+=i*.42
sun=bpy.data.lights.new('s','AREA'); sun.energy=60; sun.size=2; so=bpy.data.objects.new('s',sun); sc.collection.objects.link(so); so.location=(-1.5,-2.2,2.8); so.rotation_euler=(math.radians(60),0,math.radians(-35))
w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.6,.65,.7,1); w.node_tree.nodes['Background'].inputs[1].default_value=.7
cam=bpy.data.cameras.new('c'); cam.type='ORTHO'; W=.42*len(names); cam.ortho_scale=W; co=bpy.data.objects.new('c',cam); sc.collection.objects.link(co); sc.camera=co
sc.render.resolution_x=int(380*len(names)); sc.render.resolution_y=420; cam.ortho_scale=max(W,.42*420/380); 
from mathutils import Euler
co.location=((len(names)-1)*.21,-3,1.62); co.rotation_euler=(math.pi/2,0,0)
sc.render.filepath=out; bpy.ops.render.render(write_still=True)
