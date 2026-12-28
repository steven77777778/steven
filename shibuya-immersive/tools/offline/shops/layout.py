# shop interiors. X along the front, floor at y 0, street at z 0, room towards -z
import math, random, numpy as np; import kit, protos as pr; from kit import box, quad, tube, grid as gridm
W,H=5.0,2.72
class Room:
    def __init__(s,D,seed=1): s.D=D; s.it=[]; s.sh=kit.G(); s.r=random.Random(seed); s.lamps=[]; s.npc=[]; s.door=None; s.exp=1.; s.amb=(.02,.02,.02); s.skip=[]
    def put(s,n,x,y,z,ry=0,sku=None,rx=0,sc=1.): s.it.append((n,x,y,z,ry%360,s.r.choice((4,20,36,52,68,2,6)) if n in('h_den','h_pants','f_den') else s.r.randrange(128)+(0 if n[:2] in('h_','f_','hb','to') else 128) if sku is None else sku%256,rx,sc)); return s
    def mod(s,x,z,ry):
        c,q=math.cos(math.radians(ry)),math.sin(math.radians(ry)); return lambda n,u,y,v,r=0,**k: s.put(n,x+u*c+v*q,y,z-u*q+v*c,ry+r,**k)
    def lamp(s,k,x,y,z,e,c=(1,.97,.92),**o): s.lamps.append((k,x,y,z,e,c,o))
def dims(n):
    P=pr.PROTO[n][0][0]; return np.ptp(P[:,0]),np.ptp(P[:,1]),np.ptp(P[:,2])
# ------------------------------------------------ shells
def shell(s,floor,wall,ceil,base='offwhite',back=None,wains=None):
    D=s.D; g=s.sh; hw=W/2; n=lambda a:max(1,int(math.ceil(a/.2)))
    def pl(m,o,a,b,na,nb,N):
        o,a,b=map(np.array,(o,a,b)); f=lambda u,v:tuple(o[i]+a[i]*u+b[i]*v for i in range(3)); u,v=np.meshgrid(np.linspace(0,1,na+1),np.linspace(0,1,nb+1)); Q=np.array([np.broadcast_to(c,u.shape) for c in f(u,v)]).transpose(1,2,0); w=na+1; I=[(j*w+i,j*w+i+1,j*w+i+w+1) for j in range(nb) for i in range(na)]+[(j*w+i,j*w+i+w+1,j*w+i+w) for j in range(nb) for i in range(na)]; I=np.array(I); q=np.cross(a,b)@np.array(N); I=I if q>0 else I[:,::-1]; la,lb=np.linalg.norm(a),np.linalg.norm(b); g.add(Q,np.tile(N,(Q.reshape(-1,3).shape[0],1)),np.stack([u*la,v*lb],2),I,m)
    pl(floor,(-hw,0,0),(W,0,0),(0,0,-D),n(W),n(D),(0,1,0)); pl(ceil,(-hw,H,0),(W,0,0),(0,0,-D),n(W),n(D),(0,-1,0))
    y0=0
    if wains: y0=1.0; [pl(wains,(x,0,0),(0,0,-D),(0,y0,0),n(D),3,(-sg,0,0)) for x,sg in((-hw,-1),(hw,1))]; pl(wains,(-hw,0,-D),(W,0,0),(0,y0,0),n(W),3,(0,0,1)); [box(g,'dwood',x,y0,-D/2,.03,.05,D,.004) for x in(-hw+.015,hw-.015)]; box(g,'dwood',0,y0,-D+.015,W,.05,.03,.004)
    pl(wall,(-hw,y0,0),(0,0,-D),(0,H-y0,0),n(D),5,(1,0,0)); pl(wall,(hw,y0,0),(0,0,-D),(0,H-y0,0),n(D),5,(-1,0,0)); pl(back or wall,(-hw,y0,-D),(W,0,0),(0,H-y0,0),n(W),5,(0,0,1))
    for x in(-hw+.006,hw-.006): box(g,base,x,0,-D/2,.012,.08,D,0)
    box(g,base,0,0,-D+.006,W,.08,.012,0)
def ceiling(s,kind,e=1.,c=(1,.97,.93)):
    D=s.D; 
    if kind=='panel':
        nz=max(1,round(D/1.35))
        for i in range(nz):
            z=-D*(i+.5)/nz
            for x in(-1.35,1.35): s.put('panel',x,H,z,0,0); s.lamp('area',x,H-.02,z,22*e,c,w=1.2,h=.22)
    if kind in('down','spot'):
        nz=max(1,round(D/1.5))
        for i in range(nz):
            z=-D*(i+.5)/nz
            for x in(-1.7,0,1.7): s.put('downl' if kind=='down' else 'spot',x,H,z,s.r.randrange(4)*90,0); s.lamp('spot',x,H-.05 if kind=='down' else H-.22,z,34*e,c,a=100)
    if kind=='track':
        [box(s.sh,'black',x,H-.03,-D/2,.035,.03,D-.4,.002) for x in(-1.35,1.35)]; nz=max(2,round(D/1.0))
        for i in range(nz):
            z=-D*(i+.5)/nz
            for x in(-1.35,1.35): s.put('spot',x,H-.02,z,90 if x>0 else -90,0); s.lamp('spot',x*1.06,H-.24,z,34*e,c,a=95,tilt=x)
    if D>4 and kind!='none': s.put('acu',0,H,-D*.5 if kind!='panel' else -D*.42,0,0)
def pendants(s,n,x,z,dx,dz,y=1.75,e=1.,c=(1,.7,.4),proto='pendant',sku=2):
    for i in range(n): s.put(proto,x+dx*i,y,z+dz*i,0,sku); s.lamp('point',x+dx*i,y-.04,z+dz*i,16*e,c)
# ------------------------------------------------ fronts
def front(s,kind,frame='black',dx=0.,dw=1.7,noren=None):
    g=s.sh; hw=W/2; t=.05
    if kind=='open':
        box(g,'steelb',0,H-.16,-.13,W,.16,.24,.004); [box(g,'steelb',x,0,-.06,.05,H,.09,.003) for x in(-hw+.025,hw-.025)]; return
    if kind=='glass':
        yt=2.25; [box(g,frame,x,0,-.07,t,H,.09,.003) for x in(-hw+t/2,hw-t/2,dx-dw/2-t/2,dx+dw/2+t/2)]; box(g,frame,0,yt,-.07,W,.09,.1,.003); box(g,frame,0,H-.05,-.07,W,.05,.09,.003); box(g,'glass',0,yt+.09,-.07,W-.1,H-yt-.14,.008,0,skip='lrud')
        for a,b in((-hw+t,dx-dw/2-t),(dx+dw/2+t,hw-t)):
            if b-a>.15: box(g,frame,(a+b)/2,0,-.07,b-a,.12,.08,.003); box(g,'glass',(a+b)/2,.12,-.07,b-a,yt-.12,.009,0,skip='lrud')
        box(g,'steel',dx,-.001,-.07,dw,.006,.12,0); box(g,'black',dx,yt-.01,-.02,.24,.06,.06,.008); s.door=(dx,dw/2,yt,frame)
        if s.D>2.5: box(g,'rubber',dx,.0,-.85,dw,.008,1.1,.002)
    if kind=='wood':
        yt=2.05; m='slat'; [box(g,'dwood',x,0,-.07,.1,H,.12,.004) for x in(-hw+.05,hw-.05,dx-dw/2-.05,dx+dw/2+.05)]; box(g,'dwood',0,yt,-.07,W,.12,.12,.004); box(g,'dwood',0,H-.06,-.07,W,.06,.12,.004)
        for a,b in((-hw+.1,dx-dw/2-.1),(dx+dw/2+.1,hw-.1)):
            if b-a>.2: box(g,m,(a+b)/2,0,-.07,b-a,.72,.05,.003); box(g,'dwood',(a+b)/2,.72,-.07,b-a,.05,.1,.004); box(g,'glass',(a+b)/2,.77,-.085,b-a,yt-.77,.006,0,skip='lrud'); k=max(3,int((b-a)/.11)); [box(g,'dwood',a+(b-a)*(i+.5)/k,.77,-.055,.022,yt-.77,.025,0) for i in range(k)]
        k=int(W/.13); [box(g,'dwood',-hw+W*(i+.5)/k,yt+.12,-.06,.022,H-yt-.18,.03,0) for i in range(k)]
        if noren: s.put(noren,dx,yt+.0,.03,0,0,sc=(dw+.1)/1.96)
def clutter(s,x=-2.1,z=-.35): pass
# ------------------------------------------------ goods on shelves
CAT={'snack':(['bag'],range(0,28)),'dry':(['bag'],range(28,48)),'noodle':(['cup','cupw'],range(16)),'drink':(['pet'],range(32)),'drinkL':(['petL'],range(32)),'beer':(['can'],range(0,8)),'coffee':(['can'],range(8,16)),'rice':(['onigiri'],range(64)),'bento':(['bento'],range(8)),'sand':(['sand'],range(64)),'bread':(['bread'],range(48)),'drug':(['boxS','boxM','boxL'],range(0,32)),'cosme':(['pump','jar','tubec','boxS','lip','cosm3','cosm4','serum'],range(64)),'cosme2':(['boxM','boxS','jar','cosm1','cosm6','shamp','cosm2'],range(28,64)),'daily':(['boxF','boxL','pump','boxM'],range(0,64)),'paperg':(['tissue','roll'],range(64)),'kitch':(['bowlY','bowlK','bowlW','mugW','mugB','mugY','bowlF','plateR','ramek','jug','teapot','trayW','bowlS'],range(4)),'store':(['sbin','baskn','bask','fbox','wbask'],range(4)),'toys':(['elef','dog','shark','drag','andr','panda','plush0','plush1','plush2','duck'],range(256)),'towel':(['towel','hanky','f_ging','towelb'],range(256)),'mag':(['mag'],range(24)),'sake':(['sake'],range(32)),'wine':(['wine'],range(32)),'elec':(['hset','hset2','spk','boom','clock'],range(8)),'pots':(['potT','succ','vase4'],range(8))}
def row(s,L,cat,w,y,v,rows=1,face=2,gap=.006,fill=.96,hmax=.3,deep=.3):
    """one shelf: facings of a few different articles, side by side"""
    ps,sk=CAT[cat] if isinstance(cat,str) else cat; u=-w/2+.01; r=s.r
    while u<w/2-.03:
        p=r.choice(ps); dw,dh,dd=dims(p); sku=r.choice(list(sk)); k=r.randint(1,face+1); 
        if dh>hmax or dw>w/2-u+.005:
            if dw<=w/2-u+.005 and len(ps)>1: ps=[q for q in ps if dims(q)[1]<=hmax] or ps; 
            if dims(p)[1]>hmax or dw>w/2-u: 
                if min(dims(q)[0] for q in ps)>w/2-u or all(dims(q)[1]>hmax for q in ps): break
                continue
        for _ in range(k):
            if u+dw>w/2: break
            n=rows if dd<.1 else 1
            for q in range(n):
                if r.random()<fill-.12*(q==0)*(r.random()<.25): L(p,u+dw/2,y,v-dd/2-q*(dd+.004)-r.random()*.006,r=r.uniform(-3,3),sku=sku)
            if dh<.12 and p in('boxF','boxS','can','cup','cupw','onigiri','jar','boxM') and hmax>dh*2+.02 and p!='onigiri':
                L(p,u+dw/2,y+dh,v-dd/2,r=r.uniform(-4,4),sku=sku)
            u+=dw+gap
LV={'gondola':[(.146,.41),(.466,.34),(.776,.32),(1.076,.3)],'wallshelf':[(.146,.37),(.486,.31),(.816,.31),(1.126,.29),(1.436,.29),(1.746,.27)],'oakshelf':[(.104,.33),(.444,.33),(.784,.33),(1.124,.33),(1.464,.33),(1.804,.33)],'blackshelf':[(.126,.33),(.526,.33),(.926,.33),(1.326,.33),(1.726,.33)],'fridge':[(.152,.5),(.482,.5),(.812,.5),(1.142,.5),(1.472,.5)],'chiller':[(.334,.7),(.694,.56),(1.014,.46),(1.314,.4),(1.594,.38)]}
WD={'gondola':.9,'wallshelf':.9,'oakshelf':.9,'blackshelf':.9,'fridge':.74,'chiller':.9}; DP={'gondola':.42,'wallshelf':.38,'oakshelf':.34,'blackshelf':.34,'fridge':.68,'chiller':.75}
def unit(s,kind,x,z,ry,cats,rows=1,face=2,sku=None):
    L=s.mod(x,z,ry); L(kind,0,0,0,sku=0 if sku is None else sku); lv=LV[kind]; lw=WD[kind]-.06; 
    if not cats: return
    for i,(y,d) in enumerate(lv):
        c=cats[min(i,len(cats)-1)] if isinstance(cats,(list,tuple)) and not (len(cats)==2 and isinstance(cats[1],range)) else cats; 
        if not c: continue
        fz={'gondola':[0,-.07,-.09,-.11],'wallshelf':[0,-.06,-.06,-.08,-.08,-.1],'chiller':[-.03,-.17,-.27,-.33,-.35]}.get(kind,[-.02]*8 if kind!='fridge' else [-.1]*8)[i]; hm=(lv[i+1][0]-y-.03) if i+1<len(lv) else .3
        row(s,L,c,lw,y,fz-.004,rows,face,hmax=hm)
def along(s,kind,side,z0,z1,cats,rows=1,face=2):
    """line shelves up along a side wall from z0 (front) to z1 (back)"""
    n=int((z0-z1+.02)/WD[kind]); d=DP[kind]
    for i in range(n): z=z0-WD[kind]*(i+.5); c=cats(i) if callable(cats) else cats; unit(s,kind,(-W/2+d) if side<0 else (W/2-d),z,90 if side<0 else -90,c,rows,face)
    return z0-WD[kind]*n
def backrow(s,kind,x0,x1,cats,rows=1,face=2):
    n=int((x1-x0+.02)/WD[kind]); d=DP[kind]
    for i in range(n): unit(s,kind,x0+WD[kind]*(i+.5),-s.D+d,0,cats(i) if callable(cats) else cats,rows,face)
    return x0+WD[kind]*n
def isle(s,x,z0,z1,cats,rows=1,ends=None):
    n=int((z0-z1+.02)/.9)
    for i in range(n): z=z0-.9*(i+.5); unit(s,'gondola',x+.42,z,90,cats(i,0),rows); unit(s,'gondola',x-.42,z,-90,cats(i,1),rows)
    if ends and n: unit(s,'gondola',x,z0+.42,0,ends,rows)
def till(s,x,z,ry,n=1,npc=True,reg=False):
    L=s.mod(x,z,ry); [L('counter',(i-(n-1)/2)*1.2,0,0,sku=0) for i in range(n)]; L('pos',(n-1)*.6-.1,.9,-.3,r=180,sku=0); npc and L_npc(s,L,(n-1)*.6-.1,-.95,'staff')
    L('m_burger' if 0 else 'basket',-(n-1)*.6-.3,.9,-.3,sku=8) if n>1 else None; return L
def L_npc(s,L,u,v,k,r=0): L('#'+k,u,0,v,r=r,sku=0)
def posters(s,side,zs,y=1.25,n='posterL'): [s.put(n,(-W/2+.02) if side<0 else (W/2-.02),y,z,90 if side<0 else -90) for z in zs]
def backdoor(s,x): box(s.sh,'grey',x,0,-s.D+.02,.82,2.05,.03,.004); box(s.sh,'steel',x+.3,.95,-s.D+.05,.03,.12,.04,.004); box(s.sh,'okg',x,2.16,-s.D+.03,.34,.14,.03,.004)
def safety(s): s.put('exting',W/2-.2,0,-s.D+.25,200,0) if s.D>3 else None
def sample(s,x,z,ry,foods,w=1.2):
    """glass case with wax food models beside the entrance"""
    L=s.mod(x,z,ry); q=kit.G(); box(q,'dwood',0,0,-.2,w,.62,.4,.004); box(q,'dwood',0,1.62,-.2,w,.08,.4,.004); box(q,'black',0,.62,-.385,w,1.,.02,0); [box(q,'dwood',a*(w/2-.02),.62,-.2,.04,1.,.4,.003) for a in(-1,1)]; box(q,'acryl',0,1.1,-.22,w-.08,.01,.3,0); box(q,'glass',0,.62,-.008,w-.08,1.,.006,0,skip='lrud'); box(q,'litew',0,1.612,-.05,w-.1,.008,.02,0); s.sh.put(q,x,0,z,ry=ry); R=kit.rot(ry)@np.array((0,1.55,-.1)); s.lamp('point',x+R[0],1.52,z+R[2],3.,(1,.85,.65))
    n=int((w-.1)/.27)
    for y in(.625,1.112):
        for i in range(n): L(foods[(i+(y>1)*2)%len(foods)],-w/2+.05+(w-.1)*(i+.5)/n,y,-.2,rx=8,sku=s.r.randrange(200))
