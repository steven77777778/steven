import sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); from lib import *
HERE=os.path.dirname(os.path.abspath(__file__))
U=unary_union
def regs(b,r,x=None):
    """solid prism of a region given in one or more views"""
    L=b.L; o=None; a=lambda m:m if o is None else o^m
    if 'front' in r: o=a(pfront(r['front'],r.get('x0',-.15),r.get('x1',1.3)))
    if 'rear' in r: o=a(pfront(r['rear'],L-r.get('back',1.),L+.15))
    if 'side' in r: o=a(pside(r['side'],r.get('y0',.2)))
    if 'top' in r: o=a(ptop(r['top'],r.get('z0',.3),r.get('z1',2.5)))
    return o
def grow(r,d): return {k:(v.buffer(d,join_style=1) if isinstance(v,(Polygon,MultiPolygon)) else v) for k,v in r.items()}
def follow(m,r,d0,d1,mat,ang=35): m.add(regs(m.b,r)^m.b.shell(d0,d1),mat,ang=ang)
def skin(m,r,d,mat): m.add(regs(m.b,r)^m.b.level(d),mat,level=d)

def build(name,sp,vox=.012):
    b=Body(sp,vox); m=Model(b)
    if 'left' in sp:
        m.side=1; half(m,b,sp); m.side=-1; q=dict(sp); q.update(sp['left']); half(m,b,q); m.side=0
    else: half(m,b,sp)
    for f in sp.get('parts',[]): f(m,b,sp)
    return m
def half(m,b,sp):
    L,W=b.L,b.W; t=.036; R=sp['R']; xw=sp['wheels']
    body=b.level(0.); cab=poly(sp['cabin']); body-=pside(cab,-.01)^b.level(-t)
    for x in xw: body-=pside(Point(x,R+sp.get('archz',.0)).buffer(R+sp.get('archr',.052),48),W/2-.31)
    floors={}; zb=min(q[1] for q in sp['side']); up=cube(-1,L+1,-.1,W,zb+.03,9); low=body-up; body=body^up; m.add(low,'under')
    wins=sp.get('windows',[]); ws=sp.get('shield'); rw=sp.get('rearwin'); cutters=[pside(poly(w),.15) for w in wins]
    if ws: WS=poly(ws['poly']); cutters.append(pfront(WS,ws['x0'],ws['x1']))
    if rw: RW=poly(rw['poly']); cutters.append(pfront(RW,L-rw['back'],L+.1))
    # shut lines
    sl=[]; g=.0048
    if sp.get('lines'): sl.append(pside(U([strip(l,g) for l in sp['lines']]),W/2+float(b.sect(b.H*.935))-.02)-b.level(-.013))
    if sp.get('toplines'): sl.append(ptop(U([strip(l,g+.0015) for l in sp['toplines']]),.55,2.6)-b.level(-.013))
    if sp.get('rearlines'): sl.append(pfront(U([strip(l,g+.001) for l in sp['rearlines']]),L-.8,L+.1)-b.level(-.013))
    if sp.get('frontlines'): sl.append(pfront(U([strip(l,g) for l in sp['frontlines']]),-.1,.7)-b.level(-.013))
    lamps=sp.get('lamps',[]); 
    for q in lamps: d=q.get('depth',.05); cutters.append(regs(b,q['reg'])^(b.level(.012)-b.level(-d))); floors[round(-d,4)]=q.get('floor','lampblk')
    body-=Man.batch_boolean(cutters+sl,m3.OpType.Add)
    def mt(paint):
        def f(c,n,v):
            o=np.full(len(c),'gap',dtype=object); s=np.abs(v)<.0016; o[s]=paint; o[np.abs(v+t)<.0016]='liner'; o[(c[:,2]<zb+.03)]='under'
            for d,k in floors.items(): o[np.abs(v-d)<.0012]=k
            for x in xw: o[(np.hypot(c[:,0]-x,c[:,2]-R)<R+.07)&~s]='under'
            return o
        return f
    for mat,rs in sp.get('regions',{}).items():
        reg=Man.batch_boolean([regs(b,r) for r in rs],m3.OpType.Add); m.add(body^reg,mt(mat)); body-=reg
    m.add(body,mt(sp.get('paint','paint')))
    # glazing with rubber seals
    for w in wins: p=poly(w); skin(m,dict(side=p.buffer(-.011),y0=.15),-.007,'glass'); skin(m,dict(side=p.buffer(.004).difference(p.buffer(-.012)),y0=.15),-.004,'rubber')
    if ws: skin(m,dict(front=WS.buffer(-.02),x0=ws['x0'],x1=ws['x1']),-.007,'wglass'); skin(m,dict(front=WS.buffer(.004).difference(WS.buffer(-.028)),x0=ws['x0'],x1=ws['x1']),-.004,'frit')
    if rw: skin(m,dict(rear=RW.buffer(-.02),back=rw['back']),-.007,'glass'); skin(m,dict(rear=RW.buffer(.004).difference(RW.buffer(-.03)),back=rw['back']),-.004,'frit')
    for q in lamps:
        r=q['reg']
        if q.get('lens'): skin(m,r,-.0015,q['lens'])
        for it in q.get('items',[]): rr=dict(r); rr.update(it[0]); m.add(regs(b,r)^regs(b,{**{k:v for k,v in r.items() if k in('x0','x1','y0','back','z0','z1')},**it[0]})^b.shell(it[2],it[3]),it[1])
        for (view,u,z,rad,mat) in q.get('proj',[]): p,n=b.hit(view,u,z,-q.get('depth',.05)); d=-1 if view=='f' else 1; ax=np.array([d,0,0.]); F=frame(p+ax*.004,ax); m.add(Man.cylinder(.03,rad*1.12,rad*1.22,40).transform(F)-Man.cylinder(.04,rad*.98,rad*1.08,40).translate((0,0,.004)).transform(F),'chrome'); m.add((Man.sphere(rad*1.3,48).translate((0,0,-rad*.62))^Man.cylinder(.1,rad*.98,rad*.98,40)).transform(F),mat)
    for r,d0,d1,mat in sp.get('trims',[]): follow(m,r,d0,d1,mat)

# ------------------------------------------------------------- shared parts
def handle(x,z,w=.2,mat='chrome',h=.026):
    def f(m,b,sp): p,n=b.hit('s',x,z); F=frame(p+n*.022,n); m.add(rbox(w,h,.018,.0085).transform(F),mat); m.add(U_([rbox(.03,h*.9,.03,.006).translate((s*(w/2-.02),0,-.014)) for s in(-1,1)]).transform(F),mat); m.add(rbox(w*.62,h*1.9,.004,.0019,3).transform(frame(p-n*.0005,n)),'gap')
    return f
def U_(l): return Man.batch_boolean(l,m3.OpType.Add)
def mirror(x,z,w=.2,h=.15,arm=.06,mat='paint',up=.0,back=.0):
    def f(m,b,sp):
        p,n=b.hit('s',x,z); c=p+np.array([.01+back,arm+w/2,.05+up]); s=rbox(.12,w,h,.045,8); s=s.warp_batch(lambda V:np.c_[V[:,0]*(1-.25*(V[:,1]/w+.5)),V[:,1],V[:,2]*(1-.18*(V[:,1]/w+.5))]); s=s.translate(c); cut=cube(c[0]+.042,c[0]+.2,c[1]-1,c[1]+1,c[2]-1,c[2]+1); gl=s^cube(c[0]+.03,c[0]+.036,c[1]-1,c[1]+1,c[2]-1,c[2]+1); s-=cut; low=cube(c[0]-1,c[0]+1,c[1]-1,c[1]+1,c[2]-1,c[2]-h*.24); m.add(s-low,mat); m.add(s^low,'black'); m.add(gl.scale((1,1,1)),'mirror'); m.add(Man.batch_hull([rbox(.07,.03,.03,.01).translate(p-n*.01),rbox(.06,.03,.05,.012).translate(c+np.array([0,-w/2+.015,-h*.22]))]),'black'); q=c+np.array([-.052,w*.12,-.004]); m.add(rbox(.012,w*.5,.012,.004,3).translate(q),'indic')
    return f
def plate(front=True,z=.42,commercial=False,dz=0,out=.012):
    def f(m,b,sp):
        p,n=b.hit('f' if front else 'r',0.,z,.0); d=np.array([-1. if front else 1.,0,0]); p=p+d*out; pl=rbox(.33,.165,.004,.0018,3).transform(frame(p,d)); m.add(pl,'white',both=False); m.quad(p+d*.0026,d,.328,.163,'plate',(0,0,1,1)); br=rbox(.345,.18,.006,.002,3).transform(frame(p-d*.004,d)); m.add(br,'black',both=False)
        for s in(-1,1): m.add(Man.cylinder(.004,.007,.007,10).transform(frame(p+d*.002+np.array([0,s*.105,.066]),d)),'chrome',both=False)
    return f
def emblem(kind,front=True,z=.8,s=.12,mat='chrome',lift=.012):
    e=lambda w,h,t:affinity.scale(Point(0,0).buffer(.5,32),w,h).difference(affinity.scale(Point(0,0).buffer(.5,32),w-2*t,h-2*t)); T=affinity.translate
    if kind=='toyota': g=U([e(1.5,1.,.1),e(.55,.92,.1),T(e(1.02,.5,.09),0,.2)])
    elif kind=='honda': g=U([Polygon(rounded([(-.62,-.5,.1),(.62,-.5,.1),(.78,.5,.12),(-.78,.5,.12)])).difference(Polygon(rounded([(-.55,-.43,.08),(.55,-.43,.08),(.69,.43,.1),(-.69,.43,.1)]))),Polygon([(-.42,-.36),(-.22,-.36),(-.2,-.06),(.2,-.06),(.22,-.36),(.42,-.36),(.52,.36),(.3,.36),(.24,.08),(-.24,.08),(-.3,.36),(-.52,.36)])])
    elif kind=='nissan': g=U([e(1.25,1.25,.09).difference(sbox(-1,-.14,1,.14)),sbox(-.86,-.1,.86,.1)])
    elif kind=='gtr': g=U([strip([(-.9,-.3),(-.9,.35),(-.35,.35)],.17,False),strip([(-.9,-.3),(-.35,-.3),(-.35,.02),(-.6,.02)],.17,False),strip([(.0,.35),(.62,.35)],.17,False),strip([(.3,.35),(.3,-.38)],.17,False)])
    elif kind=='isuzu': g=U([sbox(-1.,-.2,1.,.2)])
    elif kind=='mazda': g=U([e(1.3,1.,.09),strip([(-.55,.2),(-.2,.12),(0,-.12),(.2,.12),(.55,.2)],.12)])
    elif kind=='crown': g=U([e(1.15,1.15,.07),Polygon([(-.34,-.28),(.34,-.28),(.42,.24),(.18,-.02),(0,.34),(-.18,-.02),(-.42,.24)]),sbox(-.34,-.4,.34,-.32)])
    else: g=Point(0,0).buffer(.5)
    def f(m,b,sp):
        p,n=b.hit('f' if front else 'r',0.,z); d=np.array([-1. if front else 1.,0,0]); q=affinity.scale(g,s,s,origin=(0,0)); n=n*.6+d*.4; F=frame(p-n*.004,n); m.add(_cs2(q).extrude(lift).transform(F),mat,both=False,ang=20)
    return f
def _cs2(p):
    from lib import _cs; return _cs(p)
def wipers(ws,x,z,mat='black',n=2,span=.62):
    def f(m,b,sp):
        for i in range(n):
            y0=-.52+i*.62; pts=[b.hit('f',min(b.W/2-.18,y0+span*k),z+.05*k,.0) for k in np.linspace(.08,1,12)]; P=np.array([p+nn*.012 for p,nn in pts]); m.add(tube(P,.0065,6),mat,both=False); a=np.array([p+nn*.03 for p,nn in pts[:7]]); a[0]=a[0]-[.03,0,.05]; m.add(tube(a,.006,6),mat,both=False)
    return f
def interior(rows,floor=.42,w=None,dash=(1.15,.95),col='seat',wheel=(1.45,.9,.38),dw=None,hr=True):
    """rows: [(x of seat back bottom, seat base height, count)]; driver sits on the right"""
    def seat(m,x,y,z,sw,mat):
        cl=m.b.level(-.05); w0=sw; add=lambda M,k,both=True:m.add(M^cl,k,both=True)
        add(rbox(.5,sw,.16,.06,6).rotate((0,-6,0)).translate((x-.27,y,z)),mat); bk=rbox(.13,sw,.62,.055,6).rotate((0,14,0)).translate((x+.05,y,z+.36)); add(bk,mat); add(rbox(.05,sw*.52,.56,.022,4).rotate((0,14,0)).translate((x-.018,y,z+.36)),'seat2')
        if hr: add(rbox(.09,sw*.5,.17,.04,5).rotate((0,10,0)).translate((x+.155,y,z+.78)),mat); [add(Man.cylinder(.16,.006,.006,8).translate((x+.13,y+s*.06,z+.6)),'chrome') for s in(-1,1)]
    def f(m,b,sp):
        hw=(w or b.W-.24)/2; x0=min(p[0] for p in sp['cabin']); x1=max(p[0] for p in sp['cabin']); m.add(cube(x0,x1,-hw,hw,floor-.03,floor),'carpet',both=False)
        for x,z,n in rows:
            if n==2: seat(m,x,hw*.5,z,hw*.72,col)
            else: [seat(m,x,s*hw*.62,z,hw*.6,col) for s in(0,1)]
        dx,dz=dash; m.add((pside(poly([(dx-.45,floor),(dx+.12,floor),(dx+.16,dz-.2,.05),(dx+.12,dz-.02,.05),(dx-.1,dz+.03,.08),(dx-.5,dz+.0,.05)]),-hw,hw)^b.level(-.045)) if False else Man.batch_boolean([pside(poly([(dx-.45,floor),(dx+.12,floor),(dx+.16,dz-.2,.05),(dx+.12,dz-.02,.05),(dx-.1,dz+.03,.08),(dx-.5,dz,.05)]),0,hw+.1),b.level(-.04)],m3.OpType.Intersect),'dash')
        y=hw*.5; sx,sz,rr=wheel; F=frame((sx,y,sz),(1,0,.42)); m.add(CS.circle(.0145,12).translate((rr/2,0)).revolve(48).transform(F),'rubber',both=False); m.add(U_([rbox(rr*.8,.035,.02,.008).translate((0,0,-.01)),rbox(.03,rr*.42,.02,.008).translate((0,-rr*.22,-.01)),rbox(.13,.1,.035,.015).translate((0,0,-.012))]).transform(F),'dash',both=False); a=np.array([sx,y,sz]); m.add(tube([a+[0,0,0],a-[.32,0,.13]],.03,12),'dash',both=False)
        m.add(rbox(.012,.24,.15,.005,3).rotate((0,-14,0)).translate((dx+.12,0,dz+.03)),'black',both=False); m.quad((dx+.127,0,dz+.031),(1,0,.25),.225,.13,'navi',(0,0,1,1)); m.quad((dx+.15,y,dz-.045),(1,0,.3),.25,.075,'gauge',(0,0,1,1))
        m.add(rbox(.02,.24,.06,.01).translate((sp['shield']['x1']-.12,0,b.H-.17)),'black',both=False)
    return f
def stick(pts,r,mat,both=True): return lambda m,b,sp:m.add(tube(pts,r,8),mat,both=both)
def solid(fn,mat,**k): return lambda m,b,sp:m.add(fn(b),mat,**k)

# ------------------------------------------------------------- wheels
class Dummy:
    L=0.;W=0.;H=0.
    def F(s,x,y,z): return np.full(len(x),9.)
    def grad(s,p,h=0): return np.zeros_like(p)
def wheel(R,rr,tw,style='multi',n=10,mat='alloy',cap=None):
    m=Model(Dummy()); h=tw/2; sw=R-rr; pr=[(rr-.004,-h+.01),(rr+.004,-h),(rr+sw*.45,-h-.006),(R-.018,-h+.004),(R-.004,-h+.02)]
    for g in (-.32,0,.32): y=g*tw; pr+=[(R,y-.005),(R-.007,y-.004),(R-.007,y+.004),(R,y+.005)]
    pr+=[(R-.004,h-.02),(R-.018,h-.004),(R-.03,h+.002),(rr+sw*.45,h+.007),(rr+.012,h+.002),(rr+.004,h-.001),(rr-.004,h-.01)]; m.add(revolve(pr,72),'tyre',both=False,ang=28)
    m.add(revolve([(rr-.016,-h+.012),(rr+.002,-h+.012),(rr+.002,h-.004),(rr-.008,h-.002),(rr-.016,h-.02)],72),mat,both=False); m.add(revolve([(.03,-.022),(min(.155,rr*.72),-.022),(min(.155,rr*.72),-.004),(.03,-.004)],56),'disc',both=False); m.add(cube(-.05,.05,-.05,.012,0,.06).translate((.0,0,min(.115,rr*.5))),'caliper',both=False)
    yf=h-.012; dish={'flat':.0,'multi':.018,'twin':.02,'cap':.004,'steel':.03,'sport':.03}[style]; prof=[(0,yf-dish*1.2),(rr*.2,yf-dish*1.2),(rr*.32,yf-dish),(rr*.8,yf-dish*.25),(rr-.012,yf+.002),(rr-.004,yf-.004),(rr-.004,yf-.022),(rr*.8,yf-dish*.25-.02),(rr*.3,yf-dish-.03),(0,yf-dish*1.2-.03)]; d=revolve(prof,96)
    def pol(a0,a1,r0,r1,rad): 
        A=np.linspace(0,1,10); p=[(r1*math.sin(x),r1*math.cos(x)) for x in a0[1]+(a1[1]-a0[1])*A]+[(r0*math.sin(x),r0*math.cos(x)) for x in a1[0]+(a0[0]-a1[0])*A]; q=Polygon(p); return q.buffer(-rad).buffer(rad)
    H=[]; da=2*math.pi/n
    for i in range(n):
        c=i*da
        if style=='multi': H.append(pol((c-da*.27,c-da*.36),(c+da*.27,c+da*.36),rr*.3,rr*.9,.008))
        elif style=='twin': H.append(pol((c-da*.24,c-da*.3),(c+da*.24,c+da*.3),rr*.34,rr*.9,.012)); H.append(pol((c+da*.44,c+da*.46),(c+da*.56,c+da*.54),rr*.42,rr*.86,.004))
        elif style=='sport': H.append(pol((c-da*.2,c-da*.33),(c+da*.2,c+da*.33),rr*.36,rr*.91,.014)); H.append(pol((c+da*.4,c+da*.45),(c+da*.6,c+da*.55),rr*.5,rr*.9,.006))
        elif style=='steel': H.append(affinity.translate(Point(0,0).buffer(rr*.12),rr*.62*math.sin(c),rr*.62*math.cos(c)))
        elif style=='cap': H.append(pol((c-da*.17,c-da*.2),(c+da*.17,c+da*.2),rr*.55,rr*.88,.01))
    d-=pside(U(H),-1,1).rotate((0,0,0)); m.add(d,mat,both=False,ang=24)
    m.add(revolve([(0,yf-dish*1.2+.006),(.026,yf-dish*1.2+.005),(.029,yf-dish*1.2-.004),(0,yf-dish*1.2-.004)],32),cap or mat,both=False)
    for i in range(5): a=i/5*2*math.pi+.3; m.add(Man.cylinder(.012,.0085,.0085,6).transform(frame((.052*math.sin(a),yf-dish*1.2-.006,.052*math.cos(a)),(0,1,0))),'chrome',both=False)
    return m
