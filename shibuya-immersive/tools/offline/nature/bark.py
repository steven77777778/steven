import sys,json,struct,base64,io,cv2,numpy as np; S='/tmp/claude-0/s/339932951451/scratchpad/'; sys.path.insert(0,S+'pk'); from pak import Pak
f=S+'proj/public/data/nature.js'; t=open(f).read(); raw=base64.b64decode(t[t.index('="')+2:-2]); n=struct.unpack('<I',raw[4:8])[0]; h=json.loads(raw[8:8+n]); d=raw[8+n:]; P=Pak('nature',h['meta'])
for k,(o,b,t,r) in h['blobs'].items():
    if k.startswith('b'): continue
    P.d+=b'\0'*(-len(P.d)%8); P.b[k]=[len(P.d),b,t,r]; P.d+=d[o:o+b]
for i,t in enumerate(['bark_willow_02','bark_brown_02']):
    c,nn,a=(cv2.imread(f'{S}nature/bark/{t}_{m}.jpg') for m in('diff','nor_gl','arm')); m=c.reshape(-1,3).mean(0); print(t,'mean rgb',m[::-1].round())
    pk=np.dstack([a[:,:,1],nn[:,:,1],nn[:,:,2]]) # r,g = normal xy, b = roughness
    P.add(f'bc{i}',cv2.imencode('.webp',c,[cv2.IMWRITE_WEBP_QUALITY,88])[1].tobytes(),'webp',False); P.add(f'bn{i}',cv2.imencode('.webp',pk,[cv2.IMWRITE_WEBP_QUALITY,90])[1].tobytes(),'webp',False)
P.save([S+'proj/public/data'])
