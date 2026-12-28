# textures of the interiors: shops_t0.js (tiled scans: colour+roughness, normal), shops_t1/2.js (label sheets and atlas of the scanned objects)
import sys,os,io,json,math; sys.path.insert(0,'/tmp/claude-0/s/339932951451/scratchpad/shop'); sys.path.insert(0,'/tmp/claude-0/s/339932951451/scratchpad/pk')
import numpy as np, kit, protos as pr, pak; from PIL import Image; from concurrent.futures import ThreadPoolExecutor
S=kit.S; GSO='/home/user/kevinzakka/mujoco_scanned_objects/models/'; OUT=['/tmp/claude-0/s/339932951451/scratchpad/proj/public/data']; pr.build()
def webp(im,q,aq=None): b=io.BytesIO(); im.save(b,'WEBP',quality=q,method=5,**({'alpha_quality':aq,'exact':True} if aq else {})); return b.getvalue()
sq=lambda im,n: im if im.size==(n,n) else im.resize((n,n),Image.LANCZOS)
tiles=sorted({m['tex'] for m in kit.ML if m.get('tex')})
def tile(t):
    f=S+f'tex/{t}_n.jpg'; norm=os.path.exists(f); c=sq(Image.open(f if norm else S+f'tex/{t}_diff.jpg').convert('RGB'),1024); a=np.array(sq(Image.open(S+f'tex/{t}_arm.jpg').convert('RGB'),1024)); n=np.array(sq(Image.open(S+f'tex/{t}_nor_gl.jpg').convert('RGB'),1024))
    c.putalpha(Image.fromarray(a[:,:,1])); return webp(c,80,55),webp(Image.fromarray(np.concatenate([n[:,:,0],n[:,:,1]],1)),72),norm,float(a[:,:,2].mean()/255),float(a[:,:,1].mean()/255)
def fill(c):
    # colours grow into the empty parts of a scan's texture, so that distant mips do not turn dark along the seams
    a=(c.max(2)>5).astype('f4'); L=[(c.astype('f4')*a[...,None],a)]
    while L[-1][1].shape[0]>4: p,w=L[-1]; h=lambda q:(q[::2,::2]+q[1::2,::2]+q[::2,1::2]+q[1::2,1::2]); L.append((h(p),h(w)))
    q=L[-1][0]/np.maximum(L[-1][1],1e-3)[...,None]
    for p,w in L[-2::-1]: u=q.repeat(2,0).repeat(2,1); k=np.minimum(w,1)[...,None]; q=np.where(w[...,None]>0,p/np.maximum(w,1e-3)[...,None],u)*k+u*(1-k)
    return Image.fromarray(np.clip(q,0,255).astype('u1'))
def cellimg(m,n):
    p=GSO+m['src']+'/' if m['gso'] else S+'ph/'+m['src']+'/'; c=Image.open(p+m['maps'][0]).convert('RGB'); c=fill(np.asarray(c)) if m['gso'] else c; a=None; me=0.
    if m['maps'][2] and os.path.exists(p+m['maps'][2]):
        q=Image.open(p+m['maps'][2]).convert('RGB'); a=q.split()[1]; me=float(np.asarray(q)[:,:,2].mean()/255) if 'arm' in m['maps'][2] else 0.
    g=4; k=n-2*g
    if m['name']=='S:CashRegister_01:0': w=Image.new('RGB',(c.width*2,c.height)); w.paste(c,(0,0)); w.paste(c,(c.width,0)); c=w; w=Image.new('L',(a.width*2,a.height)); w.paste(a,(0,0)); w.paste(a,(a.width,0)); a=w
    c=np.pad(np.asarray(c.resize((k,k),Image.LANCZOS)),((g,g),(g,g),(0,0)),'edge'); a=np.pad(np.asarray(a.resize((k,k),Image.LANCZOS)),g,'edge') if a else np.full((n,n),int(255*(.42 if m['src'][:2]!='PH' else .6)),'u1'); return np.dstack([c,np.maximum(a,24)]),me
if __name__=='__main__':
    ex=ThreadPoolExecutor(3); T=list(ex.map(tile,tiles)); h=len(tiles)//2; mt={'tiles':tiles,'norm':[t[2] for t in T],'metal':[round(t[3],3) for t in T],'rough':[round(t[4],3) for t in T]}
    for k,(a,b) in enumerate(((0,h),(h,len(tiles)))):
        P=pak.Pak(f'shops_m{k}',mt); [(P.add(f'c{i}',T[i][0]),P.add(f'n{i}',T[i][1])) for i in range(a,b)]; P.save(OUT)
    big=lambda m: m['name'].startswith('S:') and (list(pr.IDX).index(m['src'])<34 or not m['gso'] and any(k in m['src'] for k in('chair','sofa','plant','stool','table','Register','cabinet','barrel','boombox','laptop','crate','Television','encyclo','cardboard')))
    ms=[m for m in kit.ML if m['kind']=='s' and m['maps'][0]]; B=[m for m in ms if big(m)]; L=[m for m in ms if not big(m)]; sheets=[]; at={}
    for i,m in enumerate(B): at[m['name']]=[i//4,(i%4)%2*1024,(i%4)//2*1024,1024]
    n0=math.ceil(len(B)/4); free=[(len(B)//4,(len(B)%4+j)%2*1024+(k%2)*512,(len(B)%4+j)//2*1024+(k//2)*512) for j in range(4-len(B)%4 if len(B)%4 else 0) for k in range(4)]
    for m in L:
        if not free: free=[(n0,x*512,y*512) for y in range(4) for x in range(4)]; n0+=1
        a=free.pop(0); at[m['name']]=[*a,512]
    N=n0; print(len(B),len(L),'sheets',N); S0=[np.zeros((2048,2048,4),'u1') for _ in range(N)]; metal={}
    def one(m): a=at[m['name']]; im,me=cellimg(m,a[3]); S0[a[0]][a[2]:a[2]+a[3],a[1]:a[1]+a[3]]=im; metal[m['name']]=me
    list(ex.map(one,ms)); blobs=[('L%d'%i,Image.open(S+f'lab/{i}.png').convert('RGB'),88) for i in range(7)]+[(f'S{i}',Image.fromarray(s),84) for i,s in enumerate(S0)]; W=list(ex.map(lambda b:webp(b[1],b[2],80 if b[1].mode=='RGBA' else None),blobs))
    half=7+max(0,(N-7)//2); 
    for k,(a,b) in enumerate(((0,half),(half,7+N))):
        P=pak.Pak(f'shops_s{k}',{'from':a,'layers':7+N}); [P.add(f's{i}',W[i]) for i in range(a,b)]; P.save(OUT)
    json.dump({'at':at,'metal':metal,'layers':7+N,'tiles':tiles,'norm':[t[2] for t in T],'tmetal':[t[3] for t in T]},open(S+'atlas.json','w')); [Image.fromarray(s[::4,::4,:3]).save(S+f'out/atlas{i}.png') for i,s in enumerate(S0)]
