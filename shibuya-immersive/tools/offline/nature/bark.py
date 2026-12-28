import sys,json,struct,base64,io,cv2,numpy as np; S='/tmp/claude-0/s/339932951451/scratchpad/'; sys.path.insert(0,S+'pk'); from pak import Pak
f=S+'proj/public/data/nature.js'; t=open(f).read(); raw=base64.b64decode(t[t.index('="')+2:-2]); n=struct.unpack('<I',raw[4:8])[0]; h=json.loads(raw[8:8+n]); d=raw[8+n:]; P=Pak('nature',h['meta'])
for k,(o,b,t,r) in h['blobs'].items():
    if k[0] in 'bx': continue
    P.d+=b'\0'*(-len(P.d)%8); P.b[k]=[len(P.d),b,t,r]; P.d+=d[o:o+b]
for i,t in enumerate(['bark_willow_02','bark_brown_02']):
    c,nn,a=(cv2.imread(f'{S}nature/bark/{t}_{m}.jpg') for m in('diff','nor_gl','arm')); m=c.reshape(-1,3).mean(0); print(t,'mean rgb',m[::-1].round())
    pk=np.dstack([a[:,:,1],nn[:,:,1],nn[:,:,2]]) # r,g = normal xy, b = roughness
    P.add(f'bc{i}',cv2.imencode('.webp',c,[cv2.IMWRITE_WEBP_QUALITY,88])[1].tobytes(),'webp',False); P.add(f'bn{i}',cv2.imencode('.webp',pk,[cv2.IMWRITE_WEBP_QUALITY,90])[1].tobytes(),'webp',False)
NM={'mh':'water_manhole_cover','ub1':'utility_box_01','ub2':'utility_box_02','pb':'power_box_01','cam':'security_camera_02'}
for k,n in NM.items():
    z=np.load(f'{S}nature/x_{k}.npz'); g=lambda m: cv2.imread(f'{S}shop/ph/{n}/textures/{n}_{m}_1k.jpg'); c,nn,a=g('diff'),g('nor_gl'),g('arm'); s=512 if k=='cam' else 1024; r=lambda q: q if s==1024 else cv2.resize(q,(s,s),interpolation=cv2.INTER_AREA)
    for q,d in(('p',np.round(z['P']*8000).astype('<i2')),('n',np.round(z['N']*127).astype('i1')),('u',np.round(np.clip(z['U'],0,1)*65535).astype('<u2')),('i',z['I'].astype('<u2'))): P.add(f'x{k}.{q}',d)
    for q,d in(('c',c),('o',a),('t',nn)): P.add(f'x{k}.{q}',cv2.imencode('.webp',r(d),[cv2.IMWRITE_WEBP_QUALITY,86])[1].tobytes(),'webp',False)
P.save([S+'proj/public/data'])
