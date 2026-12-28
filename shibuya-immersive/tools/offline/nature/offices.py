# upper-floor interiors seen through the windows: modelled offices, path traced from the opening. argv: variant numbers
import bpy,bmesh,sys,math,glob,random,addon_utils; from mathutils import Vector,Matrix; S='/tmp/claude-0/s/339932951451/scratchpad/'
W,H,D=6.4,2.95,7.0
def run(v):
    R=random.Random(v*17+3); bpy.ops.wm.read_factory_settings(use_empty=True); addon_utils.enable('cycles'); sc=bpy.context.scene; M={}; G={}
    def mat(n,c,r=.6,m=0.,e=0,noise=0.):
        if n in M: return n
        q=bpy.data.materials.new(n); q.use_nodes=True; b=q.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value=(*c,1); b.inputs['Roughness'].default_value=r; b.inputs['Metallic'].default_value=m
        if e: b.inputs['Emission Color'].default_value=(*c,1); b.inputs['Emission Strength'].default_value=e
        if noise:
            N=q.node_tree; t=N.nodes.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value=noise; t.inputs['Detail'].default_value=6; x=N.nodes.new('ShaderNodeMixRGB'); x.blend_type='MULTIPLY'; x.inputs[0].default_value=.45; x.inputs[1].default_value=(*c,1); g=N.nodes.new('ShaderNodeTexCoord'); N.links.new(g.outputs['Object'],t.inputs['Vector']); N.links.new(t.outputs['Fac'],x.inputs[2]); N.links.new(x.outputs[0],b.inputs['Base Color'])
        M[n]=q; G[n]=bmesh.new(); return n
    def box(n,x,y,z,sx,sy,sz,ry=0,bev=0,o=None): # y = depth into the room (0 opening .. D), z up, centre
        m=(o or Matrix())@Matrix.Translation((x,y,z))@Matrix.Rotation(ry,4,'Z')@Matrix.Diagonal((sx,sy,sz,1)); bmesh.ops.create_cube(G[n],size=1,matrix=m)
    def cyl(n,x,y,z,r,h,o=None,r2=None): bmesh.ops.create_cone(G[n],cap_ends=True,segments=20,radius1=r,radius2=r if r2 is None else r2,depth=h,matrix=(o or Matrix())@Matrix.Translation((x,y,z)))
    wall=[(.78,.77,.74),(.7,.72,.73),(.8,.76,.68),(.62,.65,.68)][v%4]; car=[(.13,.14,.155),(.16,.14,.12),(.09,.115,.15),(.2,.2,.19)][v%4]
    mat('wall',wall,.8,noise=1.5); mat('floor',(.32,.22,.13) if v in(4,7) else car,.45 if v in(4,7) else .95,noise=9); mat('ceil',(.8,.8,.78),.9,noise=30); mat('grid',(.55,.55,.54),.5); warm=v in(4,7); mat('led',(1.,.86,.66) if warm else (.93,.97,1.),.5,0,17); mat('white',(.78,.78,.76),.35); mat('black',(.02,.02,.022),.4); mat('grey',(.3,.31,.32),.5); mat('steel',(.6,.6,.6),.3,.9); mat('wood',(.42,.27,.15),.4,noise=5); mat('screen',(.18,.42,.8),.2,0,2.2); mat('screen2',(.75,.82,.9),.2,0,1.6); mat('paper',(.85,.84,.8),.8); mat('fab',[(.05,.09,.16),(.22,.05,.04),(.04,.13,.12),(.1,.1,.1)][v%4],.95,noise=40); mat('night',(.012,.016,.03),.15); mat('part',[(.33,.4,.45),(.48,.45,.38),(.2,.33,.3),(.42,.42,.43)][v%4],.95,noise=30)
    B=[mat('bind%d'%i,c,.6) for i,c in enumerate([(.05,.12,.35),(.4,.05,.05),(.05,.25,.12),(.7,.7,.66),(.55,.35,.05),(.03,.03,.035),(.3,.1,.3)])]
    # shell
    box('floor',0,D/2,-.05,W,D,.1); box('ceil',0,D/2,H+.05,W,D,.1); box('wall',-W/2-.05,D/2,H/2,.1,D,H); box('wall',W/2+.05,D/2,H/2,.1,D,H); box('wall',0,D+.05,H/2,W,.1,H)
    for i in range(int(W/.6)+1): box('grid',-W/2+.2+i*.6,D/2,H-.004,.022,D,.012)
    for i in range(int(D/.6)+1): box('grid',0,.1+i*.6,H-.004,W,.022,.012)
    box('white',0,D-.01,.05,W,.02,.1); [box('white',s*(W/2-.01),D/2,.05,.02,D,.1) for s in(-1,1)]
    for y in(1.3,3.7,6.1):
        for x in(-1.6,1.6): box('white',x,y,H-.012,1.3,.34,.03); box('led',x,y,H-.03,1.2,.24,.01)
    for x,y in((-.0,2.5),(.0,5)): box('white',x,y,H-.02,.62,.62,.05); box('grey',x,y,H-.046,.4,.4,.01)
    def chair(x,y,a,c='fab'):
        o=Matrix.Translation((x,y,0))@Matrix.Rotation(a,4,'Z'); box(c,0,0,.47,.48,.47,.08,o=o); box(c,0,-.25,.8,.45,.06,.5,o=o@Matrix.Rotation(.0,4,'X')); cyl('grey',0,0,.28,.028,.32,o=o); [box('grey',.15*math.cos(k*1.2566),.15*math.sin(k*1.2566),.08,.3,.045,.035,ry=k*1.2566,o=o) for k in range(5)]; [box('black',s*.27,-.02,.66,.05,.28,.03,o=o) for s in(-1,1)]; [box('grey',s*.27,-.02,.56,.03,.04,.2,o=o) for s in(-1,1)]
    def monitor(x,y,z,a,on=True,w=.56):
        o=Matrix.Translation((x,y,z))@Matrix.Rotation(a,4,'Z'); box('black',0,0,.33,w,.03,w*.6,o=o); box(('screen' if R.random()<.5 else 'screen2') if on else 'night',0,-.0165,.33,w-.03,.003,w*.6-.03,o=o); box('black',0,.03,.12,.05,.03,.24,o=o); box('black',0,.03,.008,.24,.17,.015,o=o)
    def desk(x,y,a,top='white'):
        o=Matrix.Translation((x,y,0))@Matrix.Rotation(a,4,'Z'); box(top,0,0,.715,1.35,.68,.03,o=o); [box('grey',s*.64,0,.35,.035,.6,.7,o=o) for s in(-1,1)]; box('white',.45,.05,.33,.38,.55,.58,o=o); f=lambda px,py:(o@Vector((px,py,0)))[:2]; monitor(*f(R.uniform(-.2,.1),.16),.73,a,R.random()<.75)
        if R.random()<.4: monitor(*f(-.52,.12),.73,a+.35,R.random()<.75,.5)
        box('black',-.05,-.12,.74,.42,.13,.018,o=o); box('black',.27,-.11,.74,.06,.1,.02,o=o)
        for _ in range(R.randint(1,4)): h=R.uniform(.01,.12); box(R.choice(['paper','paper',*B]),R.uniform(-.6,.6),R.uniform(-.05,.28),.73+h/2,.21,.29,h,ry=R.uniform(-.3,.3),o=o)
        if R.random()<.6: cyl(R.choice(B),R.uniform(-.6,.6),-.1,.775,.038,.09,o=o)
    def shelf(x,y,a,w=1.6,h=1.9):
        o=Matrix.Translation((x,y,0))@Matrix.Rotation(a,4,'Z'); [box('grey',s*w/2,0,h/2,.03,.38,h,o=o) for s in(-1,1)]; box('grey',0,.18,h/2,w,.015,h,o=o)
        for k in range(6):
            z=.06+k*(h-.08)/5; box('grey',0,0,z,w,.38,.025,o=o)
            if k<5:
                u=-w/2+.05
                while u<w/2-.1:
                    t=R.choice([.03,.045,.06,.08]); 
                    if R.random()<.86: hh=R.uniform(.24,.31); box(R.choice(B+['paper']),u+t/2,-.02,z+.012+hh/2,t*.94,.26,hh,o=o)
                    u+=t
    def plant(x,y,n='pachira_aquatica_01',s=1.):
        a=set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=glob.glob(S+'shop/ph/'+n+'/**/*.gltf',recursive=True)[0]); new=[o for o in bpy.data.objects if o not in a]; e=bpy.data.objects.new('e',None); sc.collection.objects.link(e)
        for o in new:
            if o.parent is None: o.parent=e
        e.location=(x,y,0); e.scale=(s,)*3; e.rotation_euler=(0,0,R.random()*6)
    def door(x,back=True): box('wood',x,D-.02,1.02,.9,.05,2.04); box('steel',x+.36,D-.06,1.,.1,.04,.03)
    def window_back(x,w): box('night',x,D-.03,1.6,w,.02,1.4); box('white',x,D-.05,.88,w+.1,.1,.05); [box('white',x,D-.09,2.3-.045*k,w,.035,.004) for k in range(R.randint(6,28))]
    if v in(0,1,2): # open-plan offices
        rows=[(1.5,1),(4.3,1)] if v else [(1.2,1),(3.3,1),(5.4,1)]
        for y,_ in rows:
            for x in(-2.1,-.7,.7) if v<2 else (-.75,.75,2.15):
                desk(x,y,0,'white' if v!=1 else 'wood'); chair(x+R.uniform(-.1,.1),y-.72,R.uniform(-.5,.5)+math.pi*0)
                desk(x,y+.72,math.pi,'white' if v!=1 else 'wood'); chair(x+R.uniform(-.1,.1),y+1.45,math.pi+R.uniform(-.5,.5)); box('part',x,y+.36,.93,1.36,.035,.42)
        for y in(1.2,2.9,4.6): shelf((W/2-.22)*(1 if v<2 else -1),y,-math.pi/2 if v<2 else math.pi/2)
        window_back(-.6,3.2) if v else shelf(-1.4,D-.22,0,3.0); door(2.5); plant(-2.8 if v<2 else 2.8,.7,s=.9); box('white',2.3 if v<2 else -2.0,6.1,.55,.75,.65,1.1); box('grey',2.3 if v<2 else -2.0,6.1,1.12,.7,.6,.08)
    if v in(3,4): # meeting rooms
        box('wood' if v==4 else 'white',0,3.4,.73,1.5,4.0,.045); [box('grey',s*.5,y,.36,.08,.08,.7) for s in(-1,1) for y in(1.8,5.0)]
        for i in range(5): chair(-1.15,1.8+i*.8,-math.pi/2+R.uniform(-.3,.3)); chair(1.15,1.8+i*.8,math.pi/2+R.uniform(-.3,.3))
        box('black',0,D-.06,1.5,2.0,.07,1.15); box('screen2',0,D-.1,1.5,1.94,.005,1.09); [box('screen',-.55+.36*k,D-.105,1.2+.14*k,.24,.004,.28*(k+1)) for k in range(4)]
        for _ in range(9): box('paper',R.uniform(-.5,.5),R.uniform(1.7,5.1),.757,.21,.3,.006,ry=R.uniform(-.4,.4))
        for _ in range(4): box('grey',R.uniform(-.45,.45),R.uniform(1.8,5),.765,.32,.23,.02,ry=R.choice([-1.57,1.57]))
        box('white',-W/2+.03,3.2,1.5,.03,2.6,1.2); [box(R.choice(B[:3]),-W/2+.05,R.uniform(2.2,4.2),R.uniform(1.1,1.95),.004,R.uniform(.2,.7),.02) for _ in range(9)]; plant(2.7,6.3,'potted_plant_02',1.); door(2.6); shelf(W/2-.22,2.2,-math.pi/2,2.2,1.0)
    if v==5: # cram school
        for r in range(4):
            for x in(-2.1,-.7,.7,2.1): box('wood',x,1.2+r*1.15,.71,1.1,.42,.03); [box('grey',x+s*.5,1.2+r*1.15,.35,.03,.36,.7) for s in(-1,1)]; chair(x,.72+r*1.15,R.uniform(-.2,.2)); R.random()<.6 and box('paper',x+R.uniform(-.3,.3),1.18+r*1.15,.735,.21,.29,.012,ry=R.uniform(-.2,.2))
        box('white',0,D-.05,1.55,4.6,.05,1.25); box('steel',0,D-.09,.91,4.6,.08,.03); [box(R.choice(['black',B[0],B[1]]),R.uniform(-2,2),D-.08,R.uniform(1.1,2.05),R.uniform(.15,.8),.004,.018) for _ in range(26)]; box('wood',1.6,D-.9,.55,.7,.5,1.1); box('paper',-W/2+.02,3,1.6,.02,1.6,.9); [box(B[k%7],-W/2+.035,2.4+.42*k,1.6,.005,.34,.5) for k in range(4)]
    if v==6: # stock room
        for x,a in((-2.3,0),(-.2,0),(2.1,0)):
            for y in(2.2,4.4,6.5):
                [box('steel',x+s*.85,y+t*.25,1.05,.04,.04,2.1) for s in(-1,1) for t in(-1,1)]
                for k in range(4):
                    z=.15+k*.6; box('steel',x,y,z,1.7,.55,.03); u=-.78
                    while u<.6: w=R.uniform(.28,.5); h=R.uniform(.22,.48); R.random()<.85 and box(R.choice(['wood','card','card','white']) if 'card' in M else 'wood',x+u+w/2,y+R.uniform(-.05,.05),z+.02+h/2,w,.42,h,ry=R.uniform(-.08,.08)); u+=w+.03
        mat('card',(.45,.31,.18),.85)
    if v==7: # clinic or salon lounge
        for x in(-2.0,-.6,.8): box('fab',x,1.6,.29,1.25,.7,.34); box('fab',x,1.28,.45,1.25,.16,.66); [box('black',x+q*.55,1.45+w*.3,.06,.05,.05,.12) for q in(-1,1) for w in(-.4,1)]
        box('wood',0,3.1,.4,1.3,.6,.05); box('wood',1.3,5.2,.55,2.8,.6,1.1); box('white',1.3,5.2,1.12,2.9,.7,.05); monitor(1.6,5.2,1.14,math.pi); chair(1.5,5.9,math.pi); box('part',0,D-.04,1.5,3.4,.05,1.9); box('led',0,D-.08,1.9,1.1,.01,.16); plant(-2.8,5.8,s=1.); plant(2.8,1.,'potted_plant_04',1.2); [box(B[k%7],-W/2+.03,2+.9*k,1.6,.02,.6,.8) for k in range(4)]; shelf(-W/2+.2,4.6,math.pi/2,1.2,1.4)
    for n,b in G.items():
        if not b.verts: continue
        bmesh.ops.bevel(b,geom=[e for e in b.edges],offset=.004,segments=1) if n not in('night','screen','screen2','led','floor','ceil') and len(b.verts)<60000 else 0; me=bpy.data.meshes.new(n); b.to_mesh(me); o=bpy.data.objects.new(n,me); me.materials.append(M[n]); sc.collection.objects.link(o)
    f=D*.82; cd=bpy.data.cameras.new('c'); co=bpy.data.objects.new('c',cd); sc.collection.objects.link(co); sc.camera=co; co.location=(0,-f,H*.54); co.rotation_euler=(math.pi/2,0,0); cd.sensor_fit='HORIZONTAL'; cd.angle=2*math.atan(W/2/f); cd.shift_y=-(.04*H)/W; cd.clip_start=f-.02
    sc.render.resolution_x=sc.render.resolution_y=576; sc.render.pixel_aspect_x=W/H; sc.render.pixel_aspect_y=1; sc.render.engine='CYCLES'; sc.cycles.samples=72; sc.cycles.use_denoising=True; sc.cycles.max_bounces=7; sc.cycles.sample_clamp_indirect=6; sc.render.threads_mode='FIXED'; sc.render.threads=4 if len(sys.argv)==2 else 1; sc.render.image_settings.file_format='OPEN_EXR'; w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[1].default_value=.35; w.node_tree.nodes['Background'].inputs[0].default_value=(.8,.85,1,1)
    sc.render.filepath=S+f'out/off{v}.exr'; bpy.ops.render.render(write_still=True); print('OFFICE',v,flush=True)
for a in sys.argv[1:]: run(int(a))
