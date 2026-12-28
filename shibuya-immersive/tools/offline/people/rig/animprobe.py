import bpy,sys,glob,os,time
A='/home/user/microsoft/microsoft-rocketbox/Assets/Animations/'
for f in sys.argv[1:]:
    p=glob.glob(A+'*/'+f+'.max.fbx')[0]; t=time.time()
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.fbx(filepath=p,use_anim=True)
    arm=[o for o in bpy.data.objects if o.type=='ARMATURE']
    print('==',f,[ (o.name,o.type) for o in bpy.data.objects][:6],'fps',bpy.context.scene.render.fps, 'range',bpy.context.scene.frame_start,bpy.context.scene.frame_end, [ (a.name,tuple(a.frame_range)) for a in bpy.data.actions], round(time.time()-t,1))
    a=arm[0]; sc=bpy.context.scene; fr=bpy.data.actions[0].frame_range
    for k in (fr[0],(fr[0]+fr[1])/2,fr[1]):
        sc.frame_set(int(k)); W=a.matrix_world; q=lambda n: tuple(round(x,3) for x in (W@a.pose.bones[n].matrix).translation)
        print(int(k),'pel',q('Bip01 Pelvis'),'Lf',q('Bip01 L Foot'),'Rf',q('Bip01 R Foot'),'RH',q('Bip01 R Hand'),'LH',q('Bip01 L Hand'),'obj',tuple(round(x,3) for x in a.matrix_world.translation))
