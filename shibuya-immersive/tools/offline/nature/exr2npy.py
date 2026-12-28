import bpy,sys,numpy as np
for f in sys.argv[1:]:
    i=bpy.data.images.load(f); a=np.zeros(len(i.pixels),'f4'); i.pixels.foreach_get(a); np.save(f[:-4]+'.npy',a.reshape(i.size[1],i.size[0],-1)[::-1,:,:3])
