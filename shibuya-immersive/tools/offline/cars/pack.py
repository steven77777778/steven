import sys,json,io; import numpy as np; sys.path.insert(0,'/tmp/claude-0/s/339932951451/scratchpad/pk'); from pak import Pak; from PIL import Image
S='/tmp/claude-0/s/339932951451/scratchpad/cars/'; ids=['jpntaxi','alphard','prius','crown','nbox','hiace','gtr','elf','bus']; cars={}; pk=None; blobs=[]
for k in ids:
    for s in('','_w'):
        n=k+s; kp=np.fromfile(S+f'lod/{n}.keep','u4'); P=np.fromfile(S+f'lod/{n}.pos','f4').reshape(-1,3)[kp]; A=np.fromfile(S+f'lod/{n}.att','f4').reshape(-1,4)[kp]; U=np.fromfile(S+f'lod/{n}.uvs','f4').reshape(-1,2)[kp]; ao=np.fromfile(S+f'lod/{n}.ao','f4'); ix=np.fromfile(S+f'lod/{n}.ix','u4'); mat=np.round(A[:,3]*8).astype('i2')
        blobs+= [(n+'.p',np.c_[np.round(P*6000).astype('i2'),mat],'i16'),(n+'.n',np.c_[np.round(A[:,:3]*127),np.round(np.clip(ao,0,1)*127)].astype('i1'),'i8'),(n+'.uv',np.round(np.clip(U,0,1)*65535).astype('u2'),'u16'),(n+'.ix',ix.astype('u4'),'u32')]
    m=json.load(open(S+f'lod/{k}.json')); cars[k]={q:m[q] for q in('L','W','H','wh','R','inset','tw','dual','len')}; cars[k]['lod']=json.load(open(S+f'lod/{k}.lod.json')); cars[k]['wlod']=json.load(open(S+f'lod/{k}_w.lod.json'))
p=Pak('cars',dict(cars=cars,mats=m['mats'],uv=json.load(open(S+'out/atlas.json'))))
for n,a,t in blobs: p.add(n,a,t,True)
b=io.BytesIO(); Image.open(S+'out/atlas.png').save(b,'WEBP',quality=92,method=6); p.add('atlas',b.getvalue(),'u8',False); p.save(['/tmp/claude-0/s/339932951451/scratchpad/proj/public/data/'])
