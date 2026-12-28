# expands a room into meshes and lamps for blender
import bl, bpy, math, numpy as np; from bl import kit, pr, S; import shops_l as sl
pr.build()
def xform(P,N,it):
    n,x,y,z,ry,sku,rx,sc=it; R=kit.rot(ry,rx); sv=np.array(sc if hasattr(sc,'__len__') else (sc,)*3,'f8'); n2=N/sv; n2/=np.linalg.norm(n2,axis=1,keepdims=True)+1e-12; return (P*sv)@R.T+(x,y,z), n2@R.T
def expand(items,lod):
    A=[[] for _ in range(6)]; n=0; off=[]
    for it in items:
        o=pr.PROTO[it[0]][lod(it) if callable(lod) else lod]; P,N=xform(o[0],o[1],it); off.append((n,len(P)))
        for a,b in zip(A,(P,N,o[2],o[3],(o[4]+it[5])%256,o[5]+n)): a.append(b)
        n+=len(P)
    return [np.concatenate(a) for a in A] if n else None, off
def lamps(sc,room,k=1.):
    for kd,x,y,z,e,c,o in room.lamps:
        l=bpy.data.lights.new('l',{'area':'AREA','spot':'SPOT','point':'POINT'}[kd]); l.energy=e*k; l.color=c; ob=bpy.data.objects.new('l',l); ob.location=(x,-z,y); sc.collection.objects.link(ob)
        if kd=='area': l.shape='RECTANGLE'; l.size=o['w']; l.size_y=o['h']
        if kd=='spot': l.spot_size=math.radians(o.get('a',90)); l.spot_blend=.7; l.shadow_soft_size=.05; t=o.get('tilt',0); ob.rotation_euler=(0,math.radians(28)*(1 if t>0 else -1 if t<0 else 0)*-1,0)
        if kd=='point': l.shadow_soft_size=.07
