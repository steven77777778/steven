import sys; sys.path[:0]=['/tmp/claude-0/s/339932951451/scratchpad/ppl','/tmp/claude-0/s/339932951451/scratchpad/pk']
from lib import *; from cast import B; from pak import Pak; import os; from concurrent.futures import ProcessPoolExecutor
DST=[S+'proj/public/data']; O=S+'ppl/out/'
def enc(i,q): return cv2.imencode('.webp',i,[cv2.IMWRITE_WEBP_QUALITY,q])[1].tobytes()
def rs(i,n): return cv2.resize(i,(n,n),interpolation=cv2.INTER_AREA)
def job(k):
    r={}
    for v in 'ab':
        for p in ('b','h'):
            if p=='b' and v=='b': continue
            f=O+k+v+'_'+p; key=k+('' if p=='b' else v)+'_'+p; c=cv2.imread(f+'c.png'); r[key+'c']=enc(c,77 if p=='h' else 78)
            n=cv2.imread(f+'n.png'); m=cv2.imread(f+'m.png'); nx,ny=n[...,2],n[...,1]; r[key+'n']=enc(np.hstack([rs(nx,1024),rs(ny,1024)]),74); r[key+'m']=enc(np.hstack([rs(m[...,j],512) for j in (2,1,0)]),82)
        if os.path.exists(O+k+v+'_op.png'):
            if v=='b': continue
            # strands as one grey ramp position + coverage; the colour comes from the character's hair ramp
            o=load(S+'ppl/tex/'+B[k][0]+'_opacity_color.png'); L=lab(o[...,:3])[...,0]; m=o[...,3]>90; a,b=np.percentile(L[m],3),np.percentile(L[m],97); t=np.clip((L-a)/max(b-a,1),0,1.12)/1.12*255; t=fill(t[...,None],o[...,3]>40)[...,0]; r[k+'_o']=enc(np.hstack([rs(t.astype(np.float32),1024),rs(o[...,3].astype(np.float32),1024)]).clip(0,255).astype(np.uint8),80)
    return k,r
if __name__=='__main__':
    ks=list(B); G=[ks[i::4] for i in range(4)]; res={}
    with ProcessPoolExecutor(4) as e:
        for k,r in e.map(job,ks): res[k]=r
    for i,g in enumerate(G):
        P=Pak(f'people_t{i}'); P.meta={'chars':g}
        for k in g:
            for a,d in res[k].items(): P.add(a,d,'webp',False)
        P.save(DST)
    import collections; t=collections.Counter()
    for r in res.values():
        for a,d in r.items(): t[a.split('_')[1]]+=len(d)
    print({k:round(v/1e6,2) for k,v in t.items()})
