# tattoos and stray patches inside bare skin: painted over with the surrounding skin, and taken out of the clothing mask. argv: write
import cv2,numpy as np,glob,sys; from scipy import ndimage as ni; S='/tmp/claude-0/s/339932951451/scratchpad/'; W='write' in sys.argv; T=[]
for f in sorted(glob.glob(S+'ppl/out/*a_bc.png')):
    k=f.split('/')[-1][:3]; z=np.load(f.replace('_bc.png','.npz'),allow_pickle=True)
    if f.endswith('f01a_bc.png'): print({q:z[q].shape for q in z.files})
    c=cv2.imread(f); m=cv2.imread(f.replace('_bc','_bm')); n=c.shape[0]
    uv=z['uv']; kind=z['kind'] if 'kind' in z.files else None; Ti=z['T'] if 'T' in z.files else z['idx']; Ti=Ti.reshape(-1,3)
    if kind is not None: Ti=Ti[kind[Ti[:,0]]==0]
    cov=np.zeros((n,n),'u1')
    for t in uv[Ti]: cv2.fillConvexPoly(cov,np.round(t%1.0001*n).astype(int),1)
    cl=np.maximum(m[...,1],m[...,0])>70; bad=np.zeros((n,n),bool); lab,cnt=ni.label(cl&(cov>0)); ob=ni.find_objects(lab); area=np.bincount(lab.ravel(),minlength=cnt+1)
    for i in range(1,cnt+1):
        if area[i]<6 or area[i]>.0009*n*n: continue
        s=tuple(slice(max(0,q.start-9),q.stop+9) for q in ob[i-1]); b=lab[s]==i; ring=ni.binary_dilation(b,iterations=7)&~b&(cov[s]>0); 
        if ring.sum()<8: continue
        sk=(ring&~cl[s]&(m[s][...,2]>110)).sum()/ring.sum()
        if sk>.8: bad[s]|=ni.binary_dilation(b,iterations=5)
    small=bad&(cl|True); bad=np.zeros((n,n),bool)
    TAT={'f06':(.2,.3,.36,.47),'m07':(.05,.68,.21,.86)}
    if k in TAT: # tattoos: everything that is not skin inside the box
        x0,y0,x1,y1=(int(q*n) for q in TAT[k]); b=np.zeros((n,n),bool); b[y0:y1,x0:x1]=ni.binary_dilation(cl[y0:y1,x0:x1],iterations=3); bad=ni.binary_dilation(b,iterations=7)&(cov>0)
    m[small,1]=m[small,0]=0
    print(k,n,'pixels',int(bad.sum()),'mask only',int(small.sum()))
    if W and small.any() and not bad.any(): cv2.imwrite(f.replace('_bc','_bm'),m)
    if bad.any():
        g=(bad*255).astype('u1'); c2=cv2.inpaint(c,g,9,cv2.INPAINT_TELEA); nz=np.random.default_rng(1).normal(0,2.2,(n,n,1)); a=cv2.GaussianBlur(bad.astype('f4'),(0,0),2)[...,None]; c2=np.clip(c2+nz*bad[...,None],0,255); c2=(c*(1-a)+c2*a).astype('u1'); m2=cv2.inpaint(m,g,9,cv2.INPAINT_TELEA); m2[bad,1]=m2[bad,0]=0
        v=np.hstack([c,c2]); v=v.copy(); y,x=np.nonzero(bad); cv2.putText(v,k,(40,120),0,4,(0,0,255),9); T.append(cv2.resize(v,(800,400),interpolation=cv2.INTER_AREA))
        if W: cv2.imwrite(f,c2); cv2.imwrite(f.replace('_bc','_bm'),m2)
if T: T+=[T[0]*0]*(-len(T)%3); cv2.imwrite(S+'out/fix.jpg',np.vstack([np.hstack(T[i:i+3]) for i in range(0,len(T),3)]),[1,88])
