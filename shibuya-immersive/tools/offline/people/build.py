"""One Rocketbox body + a blended East-Asian face -> game-ready character (npz + webp maps)"""
import sys,json,os; sys.path.insert(0,'/tmp/claude-0/s/339932951451/scratchpad/ppl')
from lib import *
RAW=S+'ppl/raw/'; TX=S+'ppl/tex/'; OUT=S+'ppl/out/'; G=512
E0=np.array([[.435,.275],[.565,.275]])
M8,M24,M17,M25,M20,M5='Business_Male_02','Male_Adult_10','Male_Adult_09','Business_Male_06','Business_Male_03','Business_Male_01'
F13,F3,F16,F11,F12,F9='Sports_Female_02','Female_Adult_03','Business_Female_03','Female_Adult_11','Female_Adult_12','Female_Adult_09'
_c={}
def raw(n):
    if n not in _c:
        z=np.load(RAW+n+'.npz'); d={k:z[k] for k in z.files}; d['uv']=d['uv'].copy(); d['uv'][:,1]=1-d['uv'][:,1]; g=list(d['g']); f=d['face']; ix=lambda s:g.index(s) if s in g else None
        d['eyeL']=f[:,ix('Bip01 LEye')]>.5; d['eyeR']=f[:,ix('Bip01 REye')]>.5; d['eye']=d['eyeL']|d['eyeR']
        T=d['T']; h=np.where(d['M']==1)[0]; from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
        key=np.round(np.concatenate([d['uv']*8192],1)).astype(np.int64); _,id_=np.unique(key[:,0]*100003+key[:,1],return_inverse=True); id_=id_.ravel(); a=id_[T[h]]; nn=id_.max()+1; g_=coo_matrix((np.ones(len(h)*2),(np.r_[a[:,0],a[:,1]],np.r_[a[:,1],a[:,2]])),shape=(nn,nn)); lb=connected_components(g_,False)[1][a[:,0]]
        cu=d['uv'][T[h]]; isl=np.zeros(len(T),bool)
        for l in np.unique(lb):
            c=cu[lb==l].reshape(-1,2)
            if c[:,0].max()<.375 and c[:,1].min()>.55: isl[h[lb==l]]=True
        d['isl']=isl  # eyeball / mouth interior islands
        _c[n]=d
    return _c[n]
_p={}
def posmap(n):
    if n not in _p:
        d=raw(n); t=(d['M']==1)&~d['isl']; T=d['T'][t]; uv=d['uv'][T]; w=(uv[:,:,0].min(1)>.14)&(uv[:,:,0].max(1)<.86)&(uv[:,:,1].max(1)<.72); T=T[w]; P,m=ras(d['uv'][T],d['V'][d['lv'][T]],G); _p[n]=(fill(P,m),m)
    return _p[n]
yy,xx=np.mgrid[0:G,0:G]; UX=(xx+.5)/G; UY=(yy+.5)/G
def ell(cx,cy,rx,ry,a=.75,b=1.25,U=None): X,Y=(UX,UY) if U is None else U; return 1-ss(a,b,np.hypot((X-cx)/rx,(Y-cy)/ry))
GEO=ell(.5,.36,.20,.185,.8,1.35)*ss(.13,.21,UY)
def gau(cx,cy,s,sy=None): return np.exp(-(((UX-cx)/s)**2+((UY-cy)/(sy or s))**2))
def morph(P,q):
    "small anatomical offsets on the uv position map (metres, face looks to -y)"
    D=np.zeros_like(P); X=P[...,0:1]; pair=lambda x,y,s,sy=None: (gau(x,y,s,sy)+gau(1-x,y,s,sy))[...,None]; sg=np.sign(X); one=lambda x,y,s,sy=None: gau(x,y,s,sy)[...,None]; e=np.eye(3)
    D+=pair(.37,.385,.06)*(sg*e[0]*.6-e[1])*q.get('cheek',0); D+=pair(.335,.445,.06)*sg*e[0]*q.get('jaw',0); D+=one(.5,.49,.06,.045)*(-e[2]*q.get('chinz',0)-e[1]*q.get('chiny',0)); D+=one(.5,.30,.022,.05)*-e[1]*q.get('bridge',0); D+=one(.5,.355,.03,.025)*-e[1]*q.get('tip',0)
    D+=pair(.468,.36,.018,.02)*sg*e[0]*q.get('nosew',0); D+=pair(.435,.235,.05,.02)*-e[1]*q.get('brow',0); D+=one(.5,.41,.05,.018)*-e[1]*q.get('lips',0); D+=pair(.39,.31,.035)*-e[1]*q.get('zygo',0)
    D+=(GEO[...,None]*X*e[0])*q.get('wide',0); return P+D
def identity(src):
    P=0; C=0; N=0; Sp=0; tw=sum(w for _,w,_ in src)
    for n,w,mir in src:
        p,_=posmap(n); c=headtex(n)
        if mir: p=p[:,::-1]*np.array([-1,1,1]); c={k:v[:,::-1] for k,v in c.items()}; nn=c['n'].copy(); nn[...,0]=255-nn[...,0]; c['n']=nn
        P=P+p*w/tw; C=C+c['l']*(w/tw); N=N+c['n'].astype(np.float32)*(w/tw); Sp=Sp+c['s'].astype(np.float32)*(w/tw)
    return P,C,N,Sp
_h={}
CH=(slice(int(.36*2048),int(.42*2048)),slice(int(.37*2048),int(.42*2048)))
def clean(L,bad,n=None):
    "replace marked pixels by skin diffused in from around them, keep a little pore noise"
    bad=np.clip(blur(nd.grey_dilation(bad,7),4)*1.5,0,1); v=1-bad; f=0; cw=0
    lo=lambda x,s: cv2.resize(cv2.GaussianBlur(cv2.resize(x.astype(np.float32),(256,256),interpolation=cv2.INTER_AREA),(0,0),s/8),(2048,2048))
    for s,wt in ((10,1),(30,.05),(90,.002)): f=f+lo(L*v[...,None],s)*wt; cw=cw+lo(v,s)*wt
    f=f/np.maximum(cw,1e-5)[...,None]; pore=L-cv2.GaussianBlur(L,(0,0),3); y0=int(.34*2048); patch=pore[y0:y0+90,int(.6*2048):int(.6*2048)+90]; h,w=patch.shape[:2]; til=np.tile(np.block([[[patch],[patch[:,::-1]]],[[patch[::-1]],[patch[::-1,::-1]]]]) if False else np.concatenate([np.concatenate([patch,patch[:,::-1]],1),np.concatenate([patch[::-1],patch[::-1,::-1]],1)],0),(2048//(2*h)+1,2048//(2*w)+1,1))[:2048,:2048]
    return L*(1-bad[...,None])+(f+til*.8)*bad[...,None]
def retouch(L,nm,U):
    "stray strands over the skin, the grey rim of removed hair and the shadow of a fringe around the brows"
    X,Y=U; both=lambda x,y,rx,ry,a=.85,b=1.1: np.maximum(ell(x,y,rx,ry,a,b,U),ell(1-x,y,rx,ry,a,b,U))
    keep=np.maximum.reduce([both(.435,.268,.066,.03),both(.432,.243,.066,.016),ell(.5,.372,.072,.05,.85,1.1,U),ell(.5,.408,.07,.032,.85,1.1,U),both(.47,.33,.03,.05)]); area=ell(.5,.35,.33,.24,.9,1.1,U)
    # dark patch under the brows: bring its skin up to the level of the forehead around it
    zone=both(.432,.243,.1,.05,.6,1.05)*(1-ss(.256,.27,Y)); sm=cv2.resize(L.astype(np.float32),(256,256),interpolation=cv2.INTER_AREA); env=np.stack([nd.percentile_filter(sm[...,c],82 if c==0 else 50,size=(7,9)) for c in range(3)],-1); env=cv2.resize(cv2.GaussianBlur(env,(0,0),1.6),(2048,2048),interpolation=cv2.INTER_CUBIC)
    out=1-np.maximum(both(.432,.25,.11,.06,.9,1.1),both(.435,.27,.09,.05,.9,1.1)); lo=lambda x,g: cv2.resize(cv2.GaussianBlur(cv2.resize(x.astype(np.float32),(256,256),interpolation=cv2.INTER_AREA),(0,0),g),(2048,2048)); q=(out*ell(.5,.30,.2,.13,.9,1.1,U)*ss(24,40,L[...,0])).astype(np.float32); far=lo(L*q[...,None],9)/np.maximum(lo(q,9),1e-4)[...,None]
    d=far-env; d[...,0]=np.clip(d[...,0],0,26); L=L+d*zone[...,None]
    l=L[...,0].astype(np.float32); thin=cv2.morphologyEx(l,cv2.MORPH_CLOSE,np.ones((13,13),np.uint8))-l; thin=cv2.GaussianBlur(thin,(0,0),1.2); wide=cv2.GaussianBlur(l,(0,0),42)-cv2.GaussianBlur(l,(0,0),7)
    red=L[...,1]-cv2.GaussianBlur(L[...,1].astype(np.float32),(0,0),40); bad=np.maximum(ss(3.2,5.5,thin),ss(2.6,5,wide)*ss(-.6,-2.2,red) if False else ss(3.,5.5,wide))*(1-keep)*area
    bad=cv2.GaussianBlur((nd.grey_dilation(cv2.resize(bad.astype(np.float32),(1024,1024),interpolation=cv2.INTER_AREA),7)>.3).astype(np.float32),(0,0),2.5); bad=np.clip(cv2.resize(bad,(2048,2048))*1.3,0,1)
    L=clean(L,bad); k=np.clip(cv2.GaussianBlur(bad,(0,0),4)*1.3,0,1)[...,None]; nm=nm*(1-k)+cv2.GaussianBlur(nm.astype(np.float32),(0,0),22)*k
    return L,nm
def headtex(n):
    "face map with the hair strands of the source replaced by the mirrored side, tone normalised at the cheeks"
    if n not in _h:
        c=load(TX+n+'_head_color.png'); L=lab(c); nm=load(TX+n+'_head_normal.png'); sp=load(TX+n+'_head_specular.png')
        cL=np.median(L[int(.335*2048):int(.375*2048),int(.59*2048):int(.64*2048)].reshape(-1,3),0); far=np.sqrt(((L-cL)/np.array([24,11,14]))**2).max(-1) if False else np.sqrt((((L-cL)/np.array([30,13,16]))**2).sum(-1))
        u=(np.arange(2048)+.5)/2048; U=np.meshgrid(u,u); prot=np.maximum.reduce([ell(.435,.264,.064,.031,.85,1.1,U),ell(.565,.264,.064,.031,.85,1.1,U),ell(.5,.375,.085,.07,.8,1.1,U)])
        hair=blur(ss(.9,1.5,far)*(1-prot),6); hair=np.clip(blur(hair,8)*1.6,0,1)
        if n in (F3,F16): hair=np.maximum(hair,(1-ss(.478,.497,U[0]))*ss(.2,.21,U[1])*(U[1]<.52)) if n==F3 else hair   # left brow of this source is under the fringe
        k=hair*(1-hair[:,::-1]); ml=L[:,::-1]; k=k[...,None]; mn=nm[:,::-1].copy(); mn[...,0]=255-mn[...,0]
        L=L*(1-k)+ml*k; nm=nm*(1-k)+mn*k; sp=sp*(1-k)+sp[:,::-1]*k; L=clean(L,np.maximum(hair*hair[:,::-1],ss(.8,1.4,np.sqrt((((L-cL)/np.array([26,12,15]))**2).sum(-1)))*(U[1]<.235)*(1-np.maximum(ell(.43,.252,.062,.019,.85,1.1,U),ell(.57,.252,.062,.019,.85,1.1,U)))),n)
        if 'Female' in n: L,nm=retouch(L,nm,U)
        L=L-cL; _h[n]={'l':L.astype(np.float32),'n':nm.astype(np.float32),'s':sp.astype(np.float32),'hair':(hair*hair[:,::-1]).astype(np.float32)}
        if n in (F16,F12):  # the fringe of these two covers the brows: forehead and brows come from another source
            g=headtex(F9 if n==F16 else F11); w=np.maximum((1-ss(.246,.258,U[1]))*1.,(1-ss(.262,.285,U[1]))*(1-np.maximum(ell(.435,.268,.055,.026,.85,1.15,U),ell(.565,.268,.055,.026,.85,1.15,U))))[...,None]; h=_h[n]
            for q_ in 'lns': h[q_]=(h[q_]*(1-w)+g[q_]*w).astype(np.float32)
            h['hair']=(h['hair']*(1-w[...,0])+g['hair']*w[...,0]).astype(np.float32)
    return _h[n]
u2=(np.arange(2048)+.5)/2048; U2=np.meshgrid(u2,u2)
TEXM=ell(.5,.36,.205,.185,.82,1.12,U2)*ss(.185,.215,U2[1])
TONE={'f1':(77.5,10.5,17),'f2':(74.5,11.5,18.5),'f3':(71,12.5,20.5),'m1':(71.5,12.5,19.5),'m2':(70,12.8,20.2),'m3':(67.5,13.2,21)}
HAIR={'black':((3,.6,-.3),(30,2.2,1.5)),'soft':((4,1.5,1.5),(36,5,7)),'dark':((6,3,3.5),(42,8,12)),'brown':((9,5,8),(52,12,20)),'ash':((10,2,4),(56,5,11)),'gold':((16,7,14),(70,11,28)),'pink':((14,14,2),(64,26,4)),'grey':((14,0,-1),(70,.3,1.2)),'blue':((6,2,-7),(44,1,-16))}
def tri_unique(d):
    T=d['T']; key=np.concatenate([d['lv'][:,None].astype(np.float64),np.round(d['uv']*16384),np.round(d['N']*127)],1); _,first,inv=np.unique(key,axis=0,return_index=True,return_inverse=True); return first,inv.ravel()[T]
def vnorm(V,T):
    n=np.cross(V[T[:,1]]-V[T[:,0]],V[T[:,2]]-V[T[:,0]]); o=np.zeros_like(V)
    for k in range(3): np.add.at(o,T[:,k],n)
    return o/(np.linalg.norm(o,axis=1,keepdims=True)+1e-12)
def face(d,n,q):
    "vertex positions of body avatar with the face of the identity"
    V=d['V'].astype(np.float64).copy(); P0,_=posmap(n); P,_,_,_=identity(q['src']); P=morph(P,q.get('m',{})); D=blur((P-P0),1.6)*GEO[...,None]
    hv=np.zeros(len(V),bool); vuv=np.zeros((len(V),2)); t=(d['M']==1)&~d['isl']; L=d['T'][t].ravel(); vuv[d['lv'][L]]=d['uv'][L]; hv[d['lv'][L]]=True; dl=samp(D,vuv)*hv[:,None]
    # eyeballs follow the source sockets
    for e,mask,x in (('eyeL',d['eyeL'],0),('eyeR',d['eyeR'],1)):
        c=V[mask].mean(0); tg=0; r=0; tw=0
        for nn,w,mir in q['src']:
            s=raw(nn); ms=s['eyeR' if (e=='eyeL')==bool(mir) else 'eyeL']; cs=s['V'][ms]; cc=cs.mean(0)*np.array([-1 if mir else 1,1,1]); tg=tg+cc*w; r+=w*np.linalg.norm(cs-cs.mean(0),axis=1).mean(); tw+=w
        tg=tg/tw; k=(r/tw)/np.linalg.norm(V[mask]-c,axis=1).mean(); side=0 if tg[0]<0 else 1; uvE=E0[0 if side==0 else 1]; mo=samp(morph(np.zeros_like(P)+np.array([tg[0],0,0]),q.get('m',{}))-np.array([tg[0],0,0]),uvE[None])[0]*0
        dl[mask]=(V[mask]-c)*k+tg+mo-V[mask]
    isl=np.zeros(len(V),bool); isl[d['lv'][d['T'][(d['M']==1)&d['isl']].ravel()]]=True; isl&=~d['eye']; dl[isl]=samp(D,np.array([[.5,.41]]))[0]
    # hair cards ride on the nearest skin
    ov=np.zeros(len(V),bool); ov[d['lv'][d['T'][d['M']==2].ravel()]]=True; ov&=~hv&(V[:,2]>1.3)
    if ov.any():
        from scipy.spatial import cKDTree; hi=np.where(hv)[0]; dist,ix=cKDTree(V[hi]).query(V[ov],k=6); w=1/(dist+.004)**2; w/=w.sum(1,keepdims=True); dl[ov]=(dl[hi[ix]]*w[...,None]).sum(1)
    return V+dl
def skinmask(L,ref,tol=(30,13,16)): return 1-ss(.85,1.55,np.sqrt((((L-ref)/np.array(tol))**2).sum(-1)))
def hairmap(L,ref,name,lo=None):
    a,b=HAIR[name]; l=L[...,0]; t=np.clip((l-ref[0])/max(ref[1]-ref[0],1),0,1.12)**.9; return np.array(a)+(np.array(b)-np.array(a))*t[...,None]
def charts(d,T0):
    "0 top, 1 bottom, 2 shoes: decided per uv chart from its height on the body"
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    key=np.round(d['uv']*8192).astype(np.int64); _,i=np.unique(key[:,0]*100003+key[:,1],return_inverse=True); i=i.ravel(); a=i[T0]; n=i.max()+1; g=coo_matrix((np.ones(len(a)*2),(np.r_[a[:,0],a[:,1]],np.r_[a[:,1],a[:,2]])),shape=(n,n)); lb=connected_components(g,False)[1][a[:,0]]; z=d['V'][d['lv'][T0]][...,2]; o=np.zeros(len(T0),int)
    for l in np.unique(lb):
        c=z[lb==l]; o[lb==l]=2 if c.max()<.42 else 1 if c.mean()<.86 and c.max()<1.16 else 0
    return o
def build(cid,q):
    n=q['body']; d=raw(n); tone=np.array(TONE[q['tone']],np.float32)
    col=load(TX+n+'_head_color.png'); L=lab(col); nm=load(TX+n+'_head_normal.png').astype(np.float32); sp=load(TX+n+'_head_specular.png').astype(np.float32)
    ref=np.median(L[int(.335*2048):int(.375*2048),int(.59*2048):int(.64*2048)].reshape(-1,3),0); T1=d['T'][d['M']==1]; cov=np.zeros((2048,2048,1)); cm=np.zeros((2048,2048),np.uint8); _=ras(d['uv'][T1],np.zeros((len(T1),3,1)),1024)[1]; cov=cv2.resize(_.astype(np.float32),(2048,2048))
    Ti=d['T'][(d['M']==1)&d['isl']]; isl=nd.binary_dilation(ras(d['uv'][Ti],np.zeros((len(Ti),3,1)),1024)[1],iterations=4).repeat(2,0).repeat(2,1); neck=U2[1]>.44
    br=np.maximum(ell(.43,.236,.075,.03,.85,1.1,U2),ell(.57,.236,.075,.03,.85,1.1,U2)); hb=ss(.9,1.4,np.sqrt((((L-ref)/np.array([30,13,16]))**2).sum(-1))); 
    if not q.get('bangs'): L=clean(L,br); 
    sk=skinmask(L,ref); sk=np.maximum(sk,neck*ss(18,30,L[...,0])*ss(3,7,L[...,1])*(U2[1]<.86)) if not q.get('longhair') else sk
    face0=ell(.5,.36,.2,.18,.85,1.1,U2); sk=np.maximum(sk,face0*(U2[1]>.21)*ss(20,34,L[...,0]+8*(U2[1]>.24)))
    ear=np.maximum(ell(.235,.36,.055,.075,.8,1.15,U2),ell(.765,.36,.055,.075,.8,1.15,U2)); sk=np.maximum(sk,ear*ss(16,30,L[...,0])*ss(4,9,L[...,1])); sk=blur(sk,1.2)*(~isl)
    hair=(1-sk)*(~isl)
    if q.get('clear'):  # hair is pulled back: single strands painted on the forehead and cheeks go away
        e=ell(.5,.36,.185,.165,.88,1.12,U2); L=clean(L,np.clip(np.maximum(hair,hb)*e,0,1)); hair=hair*(1-e); sk=np.maximum(sk,e*(~isl))
    if q.get('keep'):  # parts of the head sheet that are neither hair nor skin (hat, clip)
        for x0,y0,x1,y1 in q['keep']: hair*=~((U2[0]>=x0)&(U2[0]<=x1)&(U2[1]>=y0)&(U2[1]<=y1))
    hl=L[...,0][(hair>.8)&(_ if False else cov>.9)]; hr=(np.percentile(hl,3),np.percentile(hl,97)) if hl.size else (3,40)
    Ls=(L-ref)*np.array([.92,.85,.85],np.float32)+tone; Ls[...,0]=np.where(L[...,0]<ref[0],Ls[...,0],Ls[...,0]); H=hairmap(L,hr,q['hair']); o=L*(1-sk-hair)[...,None]+Ls*sk[...,None]+H*hair[...,None]
    # --- the face itself
    _,C,N,Sp=identity(q['src']); k=TEXM.copy(); front=hair*(1-np.maximum(ell(.435,.262,.06,.045,.85,1.1,U2),ell(.565,.262,.06,.045,.85,1.1,U2)))*(1-ell(.5,.40,.1,.07,.8,1.1,U2)); k*=1-np.clip(front*1.2,0,1)
    shair=0
    for nn,w,mir in q['src']: h=headtex(nn)['hair']; shair=np.maximum(shair,h[:,::-1] if mir else h)
    k*=1-shair; k=k[...,None]; F=C*np.array([1,.95,.95],np.float32)+tone
    mk=q.get('make',0)
    if mk:  # lips, eyeliner, blush
        lip=ell(.5,.408,.052,.024,.55,1.05,U2)*ss(1.5,6,C[...,1]); F[...,1]+=lip*9*mk; F[...,0]-=lip*3*mk; F[...,2]+=lip*2*mk; bl=(np.exp(-(((U2[0]-.385)/.035)**2+((U2[1]-.35)/.025)**2))+np.exp(-(((U2[0]-.615)/.035)**2+((U2[1]-.35)/.025)**2))); F[...,1]+=bl*3.5*mk
    if q.get('body','').find('Female')>=0:
        ring=(ss(.03,.25,k[...,0])*(1-ss(.75,.97,k[...,0]))*np.clip(sk-hair,0,1)*(U2[1]<.52)).astype(np.float32); lo=lambda x,g: cv2.resize(cv2.GaussianBlur(cv2.resize(x.astype(np.float32),(256,256),interpolation=cv2.INTER_AREA),(0,0),g),(2048,2048)); f=0; cw=0
        for g,wt in ((7,1),(24,.05),(70,.004)): f=f+lo((F-o)*ring[...,None],g)*wt; cw=cw+lo(ring,g)*wt
        o=o+(f/np.maximum(cw,1e-6)[...,None])*np.clip(sk-hair,0,1)[...,None]*(1-ss(.47,.6,U2[1]))[...,None]
    o=o*(1-k)+F*k; nm=nm*(1-k)+N*k; sp=sp*(1-k)+Sp*k
    # dark brown iris
    ir=np.hypot((U2[0]-.2625)/.0205,(U2[1]-.9305)/.0205); a=(1-ss(.85,1.02,ir)); e=o[...,0]*.62; I=np.stack([np.clip(e,2,34),np.full_like(e,5.),np.clip(e*.35,1,12)],-1); o=o*(1-a[...,None])+I*a[...,None]
    head=rgb(o); rough=np.where(sk>.5,.52,.46)-(sp.mean(-1)/255-.25)*.28; rough=np.clip(rough,.3,.75); ew=(1-ss(.9,1.1,np.hypot((U2[0]-.2625)/.06,(U2[1]-.9305)/.06))); rough=rough*(1-ew)+.12*ew
    hm=np.stack([rough*255,hair*255,np.clip(np.maximum(sk,k[...,0]),0,1)*255],-1).astype(np.uint8)
    # --- hair cards
    op=load(TX+n+'_opacity_color.png') if os.path.exists(TX+n+'_opacity_color.png') else None
    # --- body
    bc=load(TX+n+'_body_color.png'); bn=load(TX+n+'_body_normal.png').astype(np.float32); bs=load(TX+n+'_body_specular.png').astype(np.float32); BL=lab(bc); T0=d['T'][d['M']==0]; uvb=d['uv'][T0]; vb=d['lv'][T0]; W=d['W']
    hand=W[:,7:9].sum(1)*0+W[:,9:25].sum(1)+W[:,28:44].sum(1); at=np.stack([d['V'][vb][...,2],hand[vb],W[vb][...,44:].sum(-1),(W[:,7]+W[:,8]+W[:,26]+W[:,27])[vb]],-1); A,am=ras(uvb,at,1024); A=cv2.resize(fill(A,am).astype(np.float32),(2048,2048)); hp=(A[...,1]>.95)&(cv2.resize(am.astype(np.uint8),(2048,2048))>0)
    bref=np.median(BL[hp],0) if hp.sum()>500 else ref; bsk=skinmask(BL,bref,(26,10,13)); 
    allow=(A[...,1]>.5)|(q.get('arms',0)*(A[...,3]>.2)>0)|((q.get('legs',0)>0)&(A[...,0]<q.get('legs',0))&(A[...,2]>.3))|((q.get('chest',0)>0)&(A[...,0]>q.get('chest',0))); bsk=blur(bsk*allow,1.5)
    if 'Female' in n and (q.get('chest') or q.get('arms')):  # shaded skin that lies inside skin counts as skin too
        hue=ss(3,7,BL[...,1])*ss(4,9,BL[...,2])*ss(24,36,BL[...,0])*(1-ss(28,36,BL[...,1]))*allow; near=cv2.resize(cv2.GaussianBlur(cv2.resize(bsk.astype(np.float32),(512,512),interpolation=cv2.INTER_AREA),(0,0),14),(2048,2048)); bsk=np.maximum(bsk,blur(hue*ss(.25,.4,near),1.5))
    bo=BL*(1-bsk[...,None])+((BL-bref)*np.array([.92,.85,.85],np.float32)+tone-np.array([1.5,0,0],np.float32))*bsk[...,None]
    if 'Female' in n:  # neck (head sheet) and chest (body sheet) meet in the neckline: carry the colour of the neck down over the seam
        from scipy.spatial import cKDTree; th=d['T'][(d['M']==1)&~d['isl']]; hv=d['V'][d['lv'][th].ravel()]; hu=d['uv'][th].ravel(); hu=d['uv'][th.ravel()]; low=(hv[:,2]>1.2)&(hv[:,2]<1.5); tb=d['T'][d['M']==0].ravel(); bv=d['V'][d['lv'][tb]]; bu=d['uv'][tb]
        ds,ix=cKDTree(hv[low]).query(bv); at_=lambda I,uv: I[np.clip((uv[:,1]*2048).astype(int),0,2047),np.clip((uv[:,0]*2048).astype(int),0,2047)]
        o2=cv2.GaussianBlur(o.astype(np.float32),(0,0),9); num=cv2.GaussianBlur((bo*bsk[...,None]).astype(np.float32),(0,0),9); den=cv2.GaussianBlur(bsk.astype(np.float32),(0,0),9); b2=num/np.maximum(den,1e-3)[...,None]; good=(ds<.012)&(at_(den,bu)>.6)&(at_(sk,hu[low][ix])>.6)
        if good.sum()>12:
            df=at_(o2,hu[low][ix])-at_(b2,bu); med=np.median(df[good],0); gp=bv[good]; gd=np.clip(df[good],med-9,med+9); dd,ii=cKDTree(gp).query(bv,k=min(12,len(gp))); ww=1/(dd+.01)**2; fld=(gd[ii]*ww[...,None]).sum(1)/ww.sum(1)[:,None]; fld=fld*(1-ss(.10,.42,dd[:,0]))[:,None]
            FL,fm=ras(uvb,fld.reshape(-1,3,3),1024); FL=cv2.GaussianBlur(cv2.resize(fill(FL,fm).astype(np.float32),(2048,2048)),(0,0),4); bo=bo+FL*bsk[...,None]; print(cid,'neckline',np.round(med,1).tolist(),int(good.sum()),flush=True)
    if q.get('tattoo'):  # colour, relief and masks of a tattoo give way to the skin around it
        x0,y0,x1,y1=q['tattoo']; bad=ell((x0+x1)/2/2048,(y0+y1)/2/2048,(x1-x0)/2/2048,(y1-y0)/2/2048,.8,1.05,U2); v=((bad<.02)&(bsk>.9)).astype(np.float32); f=0; cw=0
        for g,wt in ((12,1),(40,.03),(90,.002)): f=f+cv2.GaussianBlur((bo*v[...,None]).astype(np.float32),(0,0),g)*wt; cw=cw+cv2.GaussianBlur(v,(0,0),g)*wt
        h=y1-y0+80; w0=x0-(x1-x0)-60; pat=(bo-cv2.GaussianBlur(bo.astype(np.float32),(0,0),4))[y0-40:y0-40+h,w0:w0+(x1-x0)+40]; por=np.zeros_like(bo); por[y0-40:y0-40+h,x0-20:x0-20+pat.shape[1]]=pat; bo=bo*(1-bad[...,None])+(f/np.maximum(cw,1e-6)[...,None]+por)*bad[...,None]; bsk=np.maximum(bsk,bad)
        k_=np.clip(cv2.GaussianBlur(bad.astype(np.float32),(0,0),5)*1.2,0,1)[...,None]; bn=bn*(1-k_)+cv2.GaussianBlur(bn,(0,0),26)*k_
    body=rgb(bo); lbl=charts(d,T0); LM=cv2.resize(fill(ras(uvb,np.repeat(lbl[:,None,None],3,1).astype(float),1024)[0],am)[...,0].astype(np.float32),(2048,2048),interpolation=cv2.INTER_NEAREST); top=(LM==0).astype(np.float32); shoe=(LM==2).astype(np.float32); mt=(1-bsk)*top*(1-shoe); mb=(1-bsk)*(1-top)*(1-shoe); br=np.clip(.86-.55*(bs.mean(-1)/255),.32,.95); br=br*(1-bsk)+.55*bsk; br=np.where(shoe>.5,np.minimum(br,.55),br)
    bm=np.stack([br*255,mt*255,mb*255],-1).astype(np.uint8)
    meta=dict(id=cid,body=n,sex='f' if 'Female' in n else 'm',topL=float(np.median(BL[...,0][(mt>.8)&(am.repeat(2,0).repeat(2,1))])) if (mt>.8).any() else 50.,botL=float(np.median(BL[...,0][(mb>.8)&(am.repeat(2,0).repeat(2,1))])) if (mb>.8).any() else 30.,hair=q['hair'])
    if op is not None:
        ol=lab(op[...,:3]); ab=np.hypot(ol[...,1],ol[...,2]-2); oh=ol[...,0]; vis=op[...,3]>90; r=(np.percentile(oh[vis],3),np.percentile(oh[vis],97)) if vis.any() else (3,40); ho=hairmap(ol,(min(r[0],hr[0]),max(r[1],hr[1])),q['hair']); km=np.zeros(op.shape[:2],np.float32)
        for x0,y0,x1,y1 in q.get('opkeep',[]): km[(U2[0]>=x0)&(U2[0]<=x1)&(U2[1]>=y0)&(U2[1]<=y1)]=1
        meta['opref']=[float(min(r[0],hr[0])),float(max(r[1],hr[1]))]; op=np.dstack([rgb(ho*(1-km[...,None])+ol*km[...,None]),op[...,3]])
        # bleed colour under the cut-out so mip levels stay clean
        m=op[...,3]>40; op[...,:3]=np.where(m[...,None],op[...,:3],fill(op[...,:3],m))
    return d,head,nm.clip(0,255).astype(np.uint8),hm,op,body,bn.clip(0,255).astype(np.uint8),bm,meta
def geometry(d,V):
    first,T=tri_unique(d); vi=d['lv'][first]; Tv=d['lv'][d['T']]; Ta=vnorm(d['V'].astype(np.float64),Tv); Tb=vnorm(V,Tv); N=d['N'][first]+(Tb-Ta)[vi]; N/=np.linalg.norm(N,axis=1,keepdims=True)
    W=d['W'][vi]; ix=np.argsort(-W,1)[:,:4]; w=np.take_along_axis(W,ix,1); w/=w.sum(1,keepdims=True); kind=np.zeros(len(first),np.uint8)
    for k in (0,1,2): kind[T[d['M']==k].ravel()]=k
    return V[vi],N,d['uv'][first],kind,ix.astype(np.uint8),w,T,d['M']
def save(cid,q):
    d,head,hn,hm,op,body,bn,bm,meta=build(cid,q); V=face(d,q['body'],q); g=geometry(d,V); o=OUT+cid
    np.savez(o+'.npz',**{k:v for k,v in zip(('V','N','uv','kind','ix','w','T','M'),g)})
    w=lambda p,i,**k: cv2.imwrite(p,cv2.cvtColor(i,cv2.COLOR_RGBA2BGRA if i.shape[2]==4 else cv2.COLOR_RGB2BGR),[cv2.IMWRITE_PNG_COMPRESSION,1])
    if q.get('share'): w=(lambda w0: (lambda p,i,**k: None if p[-7:] in ('_bc.png','_bn.png','_bm.png') else w0(p,i)))(w)
    w(o+'_hc.png',head); w(o+'_hn.png',hn); w(o+'_hm.png',hm); w(o+'_bc.png',body); w(o+'_bn.png',bn); w(o+'_bm.png',bm)
    if op is not None: w(o+'_op.png',op)
    json.dump(meta,open(o+'.json','w')); print(cid,meta,len(g[0]),len(g[6]),flush=True)
if __name__=='__main__':
    from cast import CAST
    for c in sys.argv[1:]: save(c,CAST[c])
