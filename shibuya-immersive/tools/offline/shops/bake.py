# bake.py "<type>:<depth>" ... -> bk/<type>_<depth>.npz : light of the lamps and of the street for every vertex of the fixtures, a light cube for every article, a distance field, a picture for far away
import sys,time,json,os; sys.path.insert(0,'/tmp/claude-0/s/339932951451/scratchpad/shop'); import scene; from scene import *
from scipy import ndimage
SPP=int(os.environ.get('SPP',40)); G=[i for i,m in enumerate(kit.ML) if m['kind']=='g']
def noglass(a): k=~np.isin(a[3][a[5][:,0]],G); return [*a[:5],a[5][k]]
def pull(a):
    """sample position of a vertex: a little off the surface and towards the middle of its faces"""
    P,N,_,_,_,I=a; c=P[I].mean(1); s=np.zeros_like(P); n=np.zeros(len(P)); [ (np.add.at(s,I[:,k],c),np.add.at(n,I[:,k],1)) for k in range(3)]; d=s/np.maximum(n,1)[:,None]-P; d-=N*(d*N).sum(1,keepdims=True); l=np.linalg.norm(d,axis=1,keepdims=True); return P+d/np.maximum(l,1e-9)*np.minimum(l*.3,.035)+N*.007
def probes(sc,P,N):
    t=np.cross(N,np.where(abs(N[:,1:2])<.9,[[0,1,0]],[[1,0,0]])); t/=np.linalg.norm(t,axis=1,keepdims=True)+1e-9; b=np.cross(N,t); r=.0015; Q=np.stack([P+t*r,P-t*r*.5+b*r*.87,P-t*r*.5-b*r*.87],1).reshape(-1,3); n=len(P); me=bpy.data.meshes.new('probe'); me.vertices.add(3*n); me.vertices.foreach_set('co',np.stack([Q[:,0],-Q[:,2],Q[:,1]],1).astype('f4').ravel()); me.loops.add(3*n); me.loops.foreach_set('vertex_index',np.arange(3*n,dtype='i4')); me.polygons.add(n); me.polygons.foreach_set('loop_start',np.arange(0,3*n,3,dtype='i4')); me.update(calc_edges=True); m=bpy.data.materials.new('pm'); m.use_nodes=True; m.node_tree.nodes['Principled BSDF'].inputs['Specular IOR Level'].default_value=0; me.materials.append(m); me.color_attributes.new('bake','FLOAT_COLOR','CORNER'); me.color_attributes.active_color=me.color_attributes['bake']; o=bpy.data.objects.new('probe',me); sc.collection.objects.link(o); [setattr(o,'visible_'+k,False) for k in('diffuse','glossy','transmission','shadow','volume_scatter')]; return o
def bake(sc,o,spp):
    sc.cycles.samples=spp; sc.cycles.use_denoising=False; sc.cycles.max_bounces=5; sc.cycles.diffuse_bounces=4; sc.cycles.glossy_bounces=1; sc.cycles.caustics_reflective=False; sc.cycles.caustics_refractive=False; sc.cycles.sample_clamp_indirect=4; sc.cycles.use_light_tree=True; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active=o; bpy.ops.object.bake(type='DIFFUSE',pass_filter={'DIRECT','INDIRECT'},target='VERTEX_COLORS',use_clear=True); d=o.data.color_attributes['bake'].data; v=np.empty(len(d)*4,'f4'); d.foreach_get('color',v); return v.reshape(-1,3,4)[:,:,:3].mean(1)
def field(a,D):
    P,I=a[0],a[5]; W=5.0; nx,nz=52,int(round((D+1.4)/.1)); occ=np.zeros((nz,nx),bool); T=P[I]; y0,y1=T[:,:,1].min(1),T[:,:,1].max(1); T=T[(y1>.22)&(y0<1.75)]; 
    for k in(1,2,3,5,9):
        for i in range(k+1):
            for j in range(k+1-i): q=T[:,0]*(i/k)+T[:,1]*(j/k)+T[:,2]*((k-i-j)/k); q=q[(q[:,1]>.2)&(q[:,1]<1.8)]; x=((q[:,0]+2.6)/.1).astype(int); z=((q[:,2]+D+.2)/.1).astype(int); s=(x>=0)&(x<nx)&(z>=0)&(z<nz); occ[z[s],x[s]]=True
    return occ
def run(t,D):
    t0=time.time(); sc=bl.reset(8,int(os.environ.get('TH',4))); bl._bm.clear(); bl._im.clear(); r=sl.make(t,D); items=[i for i in r.it if i[0][0]!='#']; npc=[(i[0][1:],i[1],i[2],i[3],i[4]) for i in r.it if i[0][0]=='#']
    ext=lambda n:max(np.ptp(pr.PROTO[n][0][0],axis=0)); big=[pr.PROTO[i[0]][2]=='f' and ext(i[0])*(max(i[7]) if hasattr(i[7],'__len__') else i[7])>.55 and i[0] not in('charcoal','lantern','lanternr','spot') for i in items]; F=[i for i,b in zip(items,big) if b]; A=[i for i,b in zip(items,big) if not b]
    sh=r.sh.get(); fh,_=expand(F,0); fl,_=expand(F,1); gl,_=expand(A,1) if A else (None,0); gh,_=expand(A,0) if A else (None,0)
    bl.obj('shell',noglass(sh),sc); bl.obj('fix',noglass(fh),sc); gl and bl.obj('goods',noglass(gl),sc)
    occ=np.logical_or.reduce([field(q,D) for q in(sh,fl,gl) if q])
    PP=[pull(sh),pull(fh),pull(fl)]; NN=[sh[1],fh[1],fl[1]]; dirs=np.array([(1,0,0),(-1,0,0),(0,1,0),(0,0,1),(0,0,-1)],'f8')
    for it in A:
        P=pr.PROTO[it[0]][1][0]; a,b=P.min(0),P.max(0); c=(a+b)/2; q=c+dirs*((b-a)/2+.012); R=kit.rot(it[4],it[6]); sv=np.array(it[7] if hasattr(it[7],'__len__') else (it[7],)*3); PP.append((q*sv)@R.T+it[1:4]); NN.append(dirs@R.T)
    PP.append(np.array([(0,1.5,1.2)])); NN.append(np.array([(0,0,1.)])); cnt=[len(p) for p in PP]; o=probes(sc,np.concatenate(PP),np.concatenate(NN)); w=bl.world(sc,(0,0,0),0); L0=set(bpy.data.objects); lamps(sc,r); L=[q for q in bpy.data.objects if q not in L0]; lamp=bake(sc,o,SPP); t1=time.time()
    pic=None
    if D>2:
        o.hide_render=True; cam=bpy.data.cameras.new('c'); co=bpy.data.objects.new('c',cam); sc.collection.objects.link(co); sc.camera=co; co.location=(0,-3.6,1.36); co.rotation_euler=(math.pi/2,0,0); cam.sensor_fit='HORIZONTAL'; cam.angle=2*math.atan(2.5/3.6); X=640; sc.render.resolution_x=X; sc.render.resolution_y=348; sc.cycles.samples=20; sc.cycles.use_denoising=True; w.node_tree.nodes['Background'].inputs[1].default_value=0; f=S+f'bk/{t}_{int(D)}.exr'; sc.render.image_settings.file_format='OPEN_EXR'; sc.render.filepath=f; bpy.ops.render.render(write_still=True); o.hide_render=False
    for q in L: q.hide_render=True
    for k,m in bl._bm.items():
        if k[0] in 'eL': m.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value=0; [m.node_tree.links.remove(l) for l in list(m.node_tree.links) if l.to_socket.name=='Emission Strength']
    nt=w.node_tree; tc=nt.nodes.new('ShaderNodeTexCoord'); sx=nt.nodes.new('ShaderNodeSeparateXYZ'); mr=nt.nodes.new('ShaderNodeMapRange'); nt.links.new(tc.outputs['Generated'],sx.inputs[0]); nt.links.new(sx.outputs[2],mr.inputs[0]); mr.inputs[1].default_value=-.25; mr.inputs[2].default_value=.7; mr.inputs[3].default_value=.35; mr.inputs[4].default_value=1.; nt.links.new(mr.outputs[0],nt.nodes['Background'].inputs[1]); nt.nodes['Background'].inputs[0].default_value=(1,1,1,1); day=bake(sc,o,max(16,SPP//2)).mean(1); day/=day[-1]
    c=np.cumsum([0]+cnt); names=sorted({i[0] for i in items}); full=lambda q:np.array([[names.index(i[0]),*i[1:7],*(i[7] if hasattr(i[7],'__len__') else (i[7],)*3)] for i in q],'f4').reshape(-1,10)
    np.savez_compressed(S+f'bk/{t}_{int(D)}.npz',names=names,F=full(F),A=full(A),sh=np.array(sh,dtype=object),lamp=lamp.astype('f2'),day=day.astype('f2'),cnt=np.array(cnt[:3]),occ=occ,npc=np.array(npc,dtype=object),door=np.array(r.door,dtype=object),name=r.name); print(f"DONE {t} {r.name} {D} pts {c[-1]} lamp {t1-t0:.0f}s all {time.time()-t0:.0f}s mean {lamp[:cnt[0]].mean():.2f} p99 {np.percentile(lamp,99):.2f} day {day[:cnt[0]].mean():.3f}",flush=True)
for j in (sys.argv[1:] if __name__=='__main__' else []):
    t,D=j.split(':')
    try: run(int(t),float(D))
    except Exception as e: import traceback; traceback.print_exc(); print('FAIL',j,flush=True)
