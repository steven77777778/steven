# blender side: turns kit meshes into objects with materials that match the runtime shader
import bpy, math, numpy as np, colorsys, random, os, sys; sys.path.insert(0,'/tmp/claude-0/s/339932951451/scratchpad/shop')
import kit, protos as pr; S=kit.S
_r=random.Random(77); PAL=[]
for i in range(256): # muted garments and packaging colours
    k=i%16; h=_r.random(); PAL.append([(.82,.81,.78),(.03,.03,.035),(.045,.06,.13),(.36,.37,.38),(.62,.52,.38),(.22,.24,.12),(.45,.06,.07),(.75,.72,.62)][k//2] if k%2==0 and k<16 else tuple(c**1.8 for c in (colorsys.hsv_to_rgb(h,.05+.32*_r.random()**1.3,.3+.5*_r.random()) if i<128 else ((lambda v:(v,v*.97,v*.9))(.55+.4*_r.random()) if _r.random()<.3 else colorsys.hsv_to_rgb(h,.25+.5*_r.random(),.45+.45*_r.random())))))
PAL=np.array(PAL)
GSO='/home/user/kevinzakka/mujoco_scanned_objects/models/'
def reset(samples=16,threads=4):
    bpy.ops.wm.read_factory_settings(use_empty=True); import addon_utils; addon_utils.enable('cycles'); sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.cycles.samples=samples; sc.cycles.use_denoising=True; sc.render.threads_mode='FIXED'; sc.render.threads=threads; sc.view_settings.view_transform='AgX'; return sc
def world(sc,c,s=1.): w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(*c,1); w.node_tree.nodes['Background'].inputs[1].default_value=s; return w
_im={}
def img(p,data=False):
    if p not in _im: _im[p]=bpy.data.images.load(p); data and setattr(_im[p].colorspace_settings,'name','Non-Color')
    return _im[p]
def key(m):
    k=m['kind']
    if k=='c': return ('c',)
    if k in 'tp': return ('t',m.get('tex'),m['scale'])
    if k=='l': return ('L',kit.SETS[m['set']][0],0)
    if k=='le': return ('L',kit.SETS[m['set']][0],m['emit'])
    if k=='n': return ('L',6,0)
    if k=='ne': return ('L',6,m['emit'])
    if k=='e': return ('e',)
    if k=='g': return ('g',m['name'])
    if k=='s': return ('s',m['src'],m['mi'])
def blmat(k,ms,emit=True,sharedim=True):
    M=bpy.data.materials.new(str(k)); M.use_nodes=True; nt=M.node_tree; b=nt.nodes['Principled BSDF']; N=nt.nodes.new; L=nt.links.new; at=N('ShaderNodeAttribute'); at.attribute_name='tint'; a2=N('ShaderNodeAttribute'); a2.attribute_name='surf'; sp=N('ShaderNodeSeparateColor'); L(a2.outputs['Color'],sp.inputs[0]); L(sp.outputs[0],b.inputs['Roughness']); L(sp.outputs[1],b.inputs['Metallic']); L(at.outputs['Color'],b.inputs['Base Color'])
    def tex(p,data=False,uv='uv'): i=N('ShaderNodeTexImage'); i.image=img(p,data); return i
    if k[0]=='t' and k[1]:
        nn=S+f'tex/{k[1]}_n.jpg'; nn=nn if os.path.exists(nn) else S+f'tex/{k[1]}_diff.jpg'; i=tex(nn); mx=N('ShaderNodeMix'); mx.data_type='RGBA'; mx.blend_type='MULTIPLY'; mx.inputs[0].default_value=1; L(i.outputs[0],mx.inputs[6]); L(at.outputs['Color'],mx.inputs[7]); L(mx.outputs[2],b.inputs['Base Color'])
    if k[0]=='L':
        i=tex(S+f'lab/{k[1]}.png'); L(i.outputs[0],b.inputs['Base Color']); 
        if k[2]: L(i.outputs[0],b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value=k[2]
    if k[0]=='e': L(at.outputs['Color'],b.inputs['Emission Color']); L(sp.outputs[2],N('ShaderNodeMath').inputs[0]); m=nt.nodes[-1]; m.operation='MULTIPLY'; m.inputs[1].default_value=20; L(m.outputs[0],b.inputs['Emission Strength'])
    if k[0]=='g':
        g=ms[0]; b.inputs['Alpha'].default_value=g['alpha']; b.inputs['Roughness'].default_value=.05
    if k[0]=='s':
        g=ms[0]; p=GSO+f"{k[1]}/" if g['gso'] else S+f'ph/{k[1]}/'
        if g['maps'][0]:
            i=tex(p+g['maps'][0]); L(i.outputs[0],b.inputs['Base Color']); g['alpha'] and L(i.outputs[1],b.inputs['Alpha'])
        if g['maps'][2]: i=tex(p+g['maps'][2],True); q=N('ShaderNodeSeparateColor'); L(i.outputs[0],q.inputs[0]); L(q.outputs[1],b.inputs['Roughness']); L(q.outputs[2],b.inputs['Metallic'])
    return M
def resolve(a):
    """final uv, tint, surface values per vertex from (mat, sku)"""
    P,N,U,M,K,I=a; U=U.copy(); T=np.ones((len(P),3)); F=np.zeros((len(P),3))
    for i in np.unique(M):
        m=kit.ML[i]; s=M==i; k=m['kind']; T[s]=m['tint']; F[s]=(m['rough'] if m['rough']<=1 else 1,m['metal'],m.get('emit',0)/20)
        if k=='p': T[s]=PAL[K[s]%256]
        if m.get('tex') and os.path.exists(S+f"tex/{m['tex']}_n.jpg"): T[s]=T[s]/.7
        if k in 'tp': U[s]/=m['scale']
        if k in('l','le'): sh,x,y,w,h,cols,n=kit.SETS[m['set']]; q=K[s]%n; U[s]=np.c_[x+(q%cols+np.clip(U[s][:,0],.004,.996))*w,y+(q//cols+np.clip(U[s][:,1],.004,.996))*h]
        if k in('t','p') and m.get('tex')=='cotton_jersey': pass
    return U,T,F
def obj(name,a,sc,col=None,emit=True):
    P,N,U,M,K,I=a; U,T,F=resolve(a); me=bpy.data.meshes.new(name); nv,nt_=len(P),len(I); Q=np.stack([P[:,0],-P[:,2],P[:,1]],1); me.vertices.add(nv); me.vertices.foreach_set('co',Q.astype('f4').ravel()); me.loops.add(nt_*3); me.loops.foreach_set('vertex_index',I.astype('i4').ravel()); me.polygons.add(nt_); me.polygons.foreach_set('loop_start',np.arange(0,nt_*3,3,dtype='i4')); me.update(calc_edges=True)
    ks={}; mi=np.zeros(len(kit.ML),'i4')
    for i in np.unique(M):
        k=key(kit.ML[i])
        if k not in ks: ks[k]=len(ks); 
        mi[i]=ks[k]
    by={}; [by.setdefault(key(kit.ML[i]),[]).append(kit.ML[i]) for i in np.unique(M)]
    for k in ks: me.materials.append(cache_mat(k,by[k]))
    me.polygons.foreach_set('material_index',mi[M[I[:,0]]]); uv=me.uv_layers.new(); uu=U[I.ravel()].copy(); uu[:,1]=1-uu[:,1]; uv.data.foreach_set('uv',uu.astype('f4').ravel())
    for n,v in(('tint',T),('surf',F)): c=me.color_attributes.new(n,'FLOAT_COLOR','POINT'); c.data.foreach_set('color',np.c_[v,np.ones(nv)].astype('f4').ravel())
    me.shade_smooth(); me.normals_split_custom_set_from_vertices(np.stack([N[:,0],-N[:,2],N[:,1]],1).astype('f4').tolist()); o=bpy.data.objects.new(name,me); (col or sc.collection).objects.link(o); return o
_bm={}
def cache_mat(k,ms):
    if k not in _bm: _bm[k]=blmat(k,ms)
    return _bm[k]
