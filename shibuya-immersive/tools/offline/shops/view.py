# view.py out.png samples "type:depth:cam" ...   cam o = from the street, i = inside, b = from the back
import sys; sys.path.insert(0,'/tmp/claude-0/s/339932951451/scratchpad/shop'); import scene; from scene import *; import os
out,spp,*jobs=sys.argv[1:]
for j in jobs:
    t,D,c=j.split(':'); D=float(D); sc=bl.reset(int(spp),2); bl._bm.clear(); bl._im.clear(); bl.world(sc,(.5,.6,.75),.35); r=sl.make(int(t),D); g=[i for i in r.it if i[0][0]!='#']; a,_=expand(g,0); bl.obj('goods',a,sc); bl.obj('shell',r.sh.get(),sc); lamps(sc,r); cam=bpy.data.cameras.new('c'); co=bpy.data.objects.new('c',cam); sc.collection.objects.link(co); sc.camera=co; cam.lens_unit='FOV'
    import mathutils
    E_,T_,f={'o':((.5,1.6,2.9),(0,1.25,-3),75),'i':((.3,1.62,-.5),(-.35,1.2,-D),88),'l':((1.2,1.6,-1.1),(-2.2,1.1,-3.4),80),'r':((-1.6,1.6,-.9),(1.6,1.1,-3.6),80),'b':((-.6,1.62,-D+1.9),(.6,1.2,0),85)}[c]; e=mathutils.Vector((E_[0],-E_[2],E_[1])); q=mathutils.Vector((T_[0],-T_[2],T_[1])); co.location=e; co.rotation_euler=(q-e).to_track_quat('-Z','Y').to_euler(); cam.angle=math.radians(f); X=int(os.environ.get('RX',800)); sc.render.resolution_x=X; sc.render.resolution_y=X*5//8; sc.view_settings.exposure=.2; sc.cycles.max_bounces=5; sc.cycles.transparent_max_bounces=12; sc.render.filepath=f'{S}out/{out}_{t}_{int(D)}_{c}.png'; bpy.ops.render.render(write_still=True)
