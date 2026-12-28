# every product and fixture. PROTO[name] = (high mesh, low mesh, kind); kind 'g' goods, 'f' fixture
import kit; from kit import *
C=lambda n,c,r=.5,m=0.,**k: mat(n,kind='c',tint=c,rough=r,metal=m,**k)
T=lambda n,tex,s=1.,tint=(1,1,1),r=1.,**k: mat(n,kind='t',tex=tex,scale=s,tint=tint,rough=r,metal=0,**k)
P=lambda n,tex=None,s=1.,r=.8,**k: mat(n,kind='p',tex=tex,scale=s,rough=r,metal=0,tint=(1,1,1),**k)
E=lambda n,c,e,**k: mat(n,kind='e',tint=c,emit=e,rough=.4,metal=0,**k)
# plain
C('white',(.86,.86,.85),.4);C('offwhite',(.8,.78,.73),.5);C('black',(.03,.03,.032),.42);C('dark',(.09,.09,.1),.5);C('grey',(.42,.43,.44),.45);C('steel',(.72,.73,.74),.24,1.);C('steelb',(.55,.56,.57),.38,1.);C('chrome',(.86,.87,.88),.07,1.);C('gold',(.86,.66,.34),.22,1.);C('copper',(.8,.42,.28),.26,1.);C('red',(.62,.02,.03),.35);C('blue',(.03,.13,.42),.35);C('green',(.02,.24,.13),.4);C('yellow',(.86,.6,.03),.4);C('orange',(.85,.27,.03),.4);C('pink',(.9,.34,.52),.35);C('purple',(.3,.12,.55),.35);C('teal',(.05,.38,.4),.4);C('cream',(.86,.78,.6),.5);C('ceram',(.88,.87,.84),.12);C('ceramb',(.035,.035,.04),.14);C('ceramc',(.08,.16,.34),.14);C('rice',(.88,.87,.82),.55);C('nori',(.02,.045,.03),.45);C('egg',(.92,.7,.22),.4);C('eggw',(.93,.92,.88),.3);C('yolk',(.93,.46,.05),.18);C('salmon',(.93,.36,.2),.24);C('tuna',(.62,.05,.06),.2);C('shrimp',(.93,.52,.36),.28);C('meat',(.3,.13,.075),.38);C('meatr',(.52,.12,.1),.35);C('fat',(.86,.7,.6),.35);C('fry',(.7,.4,.13),.6);C('bun',(.62,.33,.12),.42);C('leaf',(.16,.42,.08),.45);C('onion',(.45,.62,.2),.4);C('tomato',(.72,.05,.03),.2);C('cheese',(.95,.62,.12),.35);C('noodle',(.88,.7,.34),.35);C('udon',(.9,.88,.8),.3);C('broth',(.42,.2,.06),.06);C('brothw',(.78,.62,.42),.08);C('curry',(.36,.17,.035),.16);C('gyoza',(.82,.58,.3),.34);C('choc',(.1,.04,.022),.25);C('icing',(.95,.6,.7),.2);C('straw',(.8,.05,.09),.3);C('creamw',(.95,.93,.88),.4);C('beer',(.86,.5,.05),.04);C('foam',(.95,.93,.88),.7);C('char',(.05,.03,.02),.5);C('bottleg',(.02,.09,.04),.06);C('bottleb',(.13,.05,.012),.06);C('petc',(.55,.62,.66),.06);C('cap',(.9,.9,.9),.35);C('mirror',(.93,.94,.95),.015,1.);C('plastic',(.75,.78,.8),.12);C('screenb',(.012,.012,.014),.08);C('skinm',(.8,.77,.72),.5);C('paper',(.86,.84,.78),.8);C('kraft',(.52,.36,.2),.8);C('rubber',(.05,.05,.05),.8)
# tiled scans
for n,t,s,c in [('oak','oak_veneer_01',1.6,(1,1,1)),('dwood','dark_wood',1.2,(1,1,1)),('table','wood_table_001',1.4,(1,1,1)),('rose','rosewood_veneer1',1.4,(1,1,1)),('ply','plywood',1.6,(1,1,1)),('slat','wood_plank_wall',2.,(.75,.6,.5)),('leather','fabric_leather_02',.7,(.2,.1,.06)),('leatherb','fabric_leather_02',.7,(.03,.03,.032)),('leatherr','fabric_leather_02',.7,(.36,.02,.02)),('plate','metal_plate',1.,(.8,.8,.82)),('denim','denim_fabric',.5,(.05,.08,.16)),('marble','marble_01',1.4,(1,1,1)),('conc','concrete_wall_008',2.4,(1,1,1)),('cloth0','rough_linen',.4,(.9,.88,.84)),('carpet','dirty_carpet',1.2,(1,1,1)),('ltile','long_white_tiles',1.1,(1,1,1))]: T(n,t,s,c)
P('cot','cotton_jersey',.35);P('knit','knitted_fleece',.4);P('wool','poly_wool_herringbone',.4);P('ging','gingham_check',.4);P('flor','floral_jacquard',.5);P('caban','caban',.5);P('den','denim_fabric',.5);P('terry','terry_cloth',.4);P('velv','velour_velvet',.6,.6);P('pal',None,1.,.35);P('palm',None,1.,.2)
# light, glass, labels
E('lite',(1.,.97,.92),9.);E('litew',(1.,.72,.42),7.);E('led',(.92,.97,1.),6.);E('neonp',(1.,.2,.6),4.);E('neonb',(.15,.5,1.),4.);E('fire',(1.,.25,.04),3.);E('lantern',(1.,.42,.16),1.1);E('lanternr',(.95,.06,.03),1.);E('okg',(.1,1.,.4),2.)
mat('glass',kind='g',tint=(.8,.88,.86),alpha=.10,rough=.02,metal=0);mat('glassd',kind='g',tint=(.1,.1,.11),alpha=.55,rough=.03,metal=0);mat('acryl',kind='g',tint=(.95,.97,1.),alpha=.13,rough=.03,metal=0);mat('drink',kind='g',tint=(.75,.4,.06),alpha=.75,rough=.03,metal=0);mat('film',kind='g',tint=(.95,.96,.98),alpha=.16,rough=.12,metal=0)
for s in SETS: mat('L'+s,kind='l',set=s,rough=.28 if s in('bag','pet','can') else .45,metal=.0,tint=(1,1,1))
mat('Named',kind='n',rough=.5,metal=0,tint=(1,1,1));mat('NamedE',kind='ne',rough=.2,metal=0,tint=(1,1,1),emit=1.6);mat('Posl',kind='le',set='pos',rough=.3,metal=0,tint=(1,1,1),emit=1.1)
PROTO={}; FNS={}
def proto(name,kind='g'):
    def d(f): FNS[name]=(f,kind); return f
    return d
# ---------------------------------------------------------------- goods
@proto('bag')
def _(g):
    w,h,t=.155,.2,.05
    for s in(1,-1):
        f=lambda u,v:((u-.5)*w*(1-.05*np.sin(np.pi*v)),(1-v)*h,s*t*.5*np.clip(np.sin(np.pi*np.clip((v-.045)/.91,0,1)),0,1)**.55*np.clip(np.sin(np.pi*np.clip(u,.0,1.)),0,1)**.42*(1+.07*np.sin(u*23+v*9)*np.sin(v*17)))
        nu,nv=(3,3) if kit.LOW else (9,9); uu,vv=np.meshgrid(np.linspace(0,1,nu+1),np.linspace(0,1,nv+1)); Q=np.array(f(uu,vv)).transpose(1,2,0); a=np.gradient(Q,axis=1);b=np.gradient(Q,axis=0); N=np.cross(b,a)*s; N/=np.linalg.norm(N,axis=2,keepdims=True)+1e-9; W=nu+1; I=[]
        for j in range(nv):
            for i in range(nu): q=j*W+i; I+= [(q,q+W+1,q+1),(q,q+W,q+W+1)]
        I=np.array(I); I=I if s>0 else I[:,::-1]; g.add(Q,N,np.stack([uu if s>0 else 1-uu,vv],2),I,'Lbag')
def carton(n,w,h,d,b=.0025):
    @proto(n)
    def _(g): box(g,'Lbox',0,0,0,w,h,d,b,uv='carton')
carton('boxS',.055,.105,.03); carton('boxM',.085,.145,.045); carton('boxL',.13,.19,.06); carton('boxF',.16,.09,.1)
@proto('pet')
def _(g): lathe(g,'petc',[(.0,.0),(.03,.002),(.0325,.01),(.0325,.055)],seg=14); lathe(g,'Lpet',[(.0328,.055),(.0328,.135)],seg=16,uv='wrap'); lathe(g,'petc',[(.0325,.135),(.0325,.15),(.029,.17),(.017,.192),(.0125,.198)],seg=14); lathe(g,'cap',[(.0145,.198),(.0145,.213),(.0,.2135)],seg=10)
@proto('petL')
def _(g): lathe(g,'petc',[(0,0),(.042,.002),(.045,.012),(.045,.1)],seg=14); lathe(g,'Lpet',[(.0453,.1),(.0453,.21)],seg=16,uv='wrap'); lathe(g,'petc',[(.045,.21),(.042,.235),(.018,.285),(.0135,.29)],seg=14); lathe(g,'cap',[(.0155,.29),(.0155,.307),(0,.3075)],seg=10)
@proto('can')
def _(g): lathe(g,'steelb',[(0,.004),(.024,.002),(.0265,.0),(.033,.009)],seg=14); lathe(g,'Lcan',[(.033,.009),(.033,.108)],seg=16,uv='wrap'); lathe(g,'steelb',[(.033,.108),(.027,.12),(.0275,.1225),(.0255,.1225),(.025,.119),(0,.119)],seg=14)
@proto('cup')
def _(g): lathe(g,'Lcup',[(.036,0),(.048,.1)],seg=18,uv='wrap'); lathe(g,'paper',[(.048,.1),(.0505,.1),(.0505,.104),(.0,.1045)],seg=18)
@proto('cupw')
def _(g): lathe(g,'Lcup',[(.05,0),(.07,.075)],seg=18,uv='wrap'); lathe(g,'paper',[(.07,.075),(.0725,.075),(.0725,.079),(0,.0795)],seg=18)
@proto('onigiri')
def _(g):
    p=[(-.033,.0),(.033,.0),(.04,.008),(.036,.02),(.008,.06),(-.008,.06),(-.036,.02),(-.04,.008)]; slab(g,'rice',p,-.013,.013); slab(g,'nori',[(-.0415,-.001),(.0415,-.001),(.038,.022),(-.038,.022)] if 0 else [(-.022,-.0012),(.022,-.0012),(.022,.034),(-.022,.034)],-.0142,.0142); box(g,'Lbox',0,.012,.0146,.03,.018,.0006,0,uv='carton',skip='b')
def face(g,m,c,sx,sy,sz,rx,w,h,uv,dy=0):
    # picture on the front of a tilted box whose base point is c
    q=kit.G(); quad(q,m,0,-h/2+dy,sz/2+.0015,w,h,uv=uv); g.put(q,c[0],c[1]+sy/2,c[2],rx=rx)
def tray(g,w,d,h,m='black'):
    for x,z,sx,sz in((0,d/2,w,.004),(0,-d/2,w,.004),(w/2,0,.004,d),(-w/2,0,.004,d)): box(g,m,x,0,z,sx,h,sz,.001)
    box(g,m,0,0,0,w,.004,d,.001)
@proto('bento')
def _(g):
    w,d,h=.22,.165,.034; tray(g,w,d,h); box(g,'rice',-.052,.006,0,.1,.022,.15,.008); blobm(g,'straw',-.052,.027,0,.009,.006,.009,8); box(g,'black',.002,.004,0,.004,.03,.16,.001); box(g,'salmon',.05,.008,-.045,.085,.02,.042,.007,ry=8); [blobm(g,'fry',.03+.034*i,.018,.012,.018,.014,.02,8,rough=.3,seed=i) for i in range(3)]; [box(g,'egg',.03+.028*i,.006,.052,.024,.022,.03,.005) for i in range(2)]; blobm(g,'leaf',.092,.014,.052,.016,.014,.018,8,rough=.5,seed=5); box(g,'film',0,h,0,w,.012,d,.004,skip='d'); box(g,'Lbox',.05,h+.0125,.055,.07,.0006,.03,0,uv=lambda f,u,v:(u*.62,v))
@proto('sand')
def _(g):
    tri=[(-.055,0),(.055,0),(.0,.075)]
    for i,(m,t) in enumerate((('eggw',.012),('leaf',.005),('egg',.009),('meatr',.005),('eggw',.012))): z=-.022+[0,.012,.017,.026,.031][i]; slab(g,m,tri,z,z+t)
    box(g,'Lbox',0,.008,.0235,.045,.02,.0006,0,uv='carton',skip='b'); slab(g,'film',[(-.06,-.001),(.06,-.001),(0,.08)],-.0235,.0232)
@proto('bread')
def _(g): blobm(g,'bun',0,.025,0,.055,.028,.045,12,rough=.12,seed=2,cut=-.85); box(g,'Lbag',0,.02,.046,.07,.03,.001,0,uv=lambda f,u,v:(.05+.9*u,.05+.45*v),skip='b')
@proto('mag')
def _(g): box(g,'Lmag',0,0,0,.21,.28,.006,.001,uv=lambda f,u,v:[(u*.82,v),(u*.82,v),(.99,v),(.82+.18*u,v),(.5,.01),(.5,.99)][f])
@proto('book')
def _(g): box(g,'Lmag',0,0,0,.022,.186,.13,.001,uv=lambda f,u,v:[(.82+.18*u,v),(.83,v),(u*.82,v),(u*.82,v),(.1,.3),(.1,.3)][f]); box(g,'paper',0,.1862,-.002,.017,.0006,.124,0)
@proto('manga')
def _(g): box(g,'Lmag',0,0,0,.016,.176,.112,.001,uv=lambda f,u,v:[(.82+.18*u,v),(.83,v),(u*.82,v),(u*.82,v),(.1,.3),(.1,.3)][f]); box(g,'paper',0,.1762,-.002,.012,.0006,.107,0)
@proto('bookf')
def _(g): box(g,'Lmag',0,0,0,.13,.186,.02,.001,uv=lambda f,u,v:[(u*.82,v),(u*.82,v),(.1,.3),(.82+.18*u,v),(.1,.3),(.1,.3)][f])
@proto('lp')
def _(g): box(g,'Llp',0,0,0,.315,.315,.0045,.0005,uv='carton' if 0 else (lambda f,u,v:(u,v) if f<2 else (.03,.5)))
@proto('tissue')
def _(g): [box(g,'Lbox',0,.058*i,0,.225,.056,.115,.003,sku=0,uv=lambda f,u,v:(.05+u*.5,.2+v*.5)) for i in range(5)]; box(g,'film',0,-.001,0,.229,.295,.119,.004)
@proto('roll')
def _(g): [lathe(g,'paper',[(.02,0),(.055,0),(.055,.112),(.02,.112),(.02,.0)],x=x,y=.113*j,z=z,seg=14) for x in(-.056,.056) for z in(-.056,.056) for j in range(2)]; box(g,'film',0,0,0,.228,.235,.228,.02); box(g,'Lbag',0,.06,.1145,.2,.12,.0006,0,uv=lambda f,u,v:(.02+.96*u,.05+.5*v),skip='b')
@proto('pump')
def _(g): lathe(g,'pal',[(0,0),(.033,0),(.036,.01),(.036,.14),(.03,.155),(.012,.16)],seg=16,sc=(1,.72)); box(g,'Lbox',0,.03,.0262,.046,.09,.0008,0,uv=lambda f,u,v:(.03+.56*u,v),skip='b'); lathe(g,'cap',[(.012,.16),(.012,.175),(.004,.176),(.004,.2)],seg=8); box(g,'cap',0,.198,.014,.014,.009,.045,.003)
@proto('jar')
def _(g): lathe(g,'palm',[(0,0),(.03,0),(.033,.006),(.033,.034),(.03,.04)],seg=18); lathe(g,'gold',[(.0335,.04),(.0335,.062),(.031,.065),(0,.0655)],seg=18)
@proto('tubec')
def _(g): lathe(g,'cap',[(0,0),(.014,0),(.014,.022)],seg=12); grid(g,'pal',lambda u,v:((.016+(.026-.016)*v)*np.sin(u*6.283),.022+v*.1,(.016*(1-v)**.6)*np.cos(u*6.283)),14,5,two=False)
@proto('lip')
def _(g): lathe(g,'black',[(0,0),(.0095,0),(.0095,.045),(.0085,.046)],seg=10); lathe(g,'gold',[(.0085,.046),(.0085,.052),(.007,.052)],seg=10); lathe(g,'pal',[(.0068,.052),(.0068,.066),(.004,.072),(0,.073)],seg=10)
@proto('sake')
def _(g): lathe(g,'bottleg',[(0,0),(.05,0),(.0525,.008),(.0525,.06)],seg=16); lathe(g,'Lpet',[(.0528,.06),(.0528,.2)],seg=18,uv='wrap'); lathe(g,'bottleg',[(.0525,.2),(.0525,.235),(.045,.27),(.021,.325),(.0165,.375)],seg=16); lathe(g,'red',[(.0185,.37),(.0185,.395),(0,.396)],seg=10)
@proto('wine')
def _(g): lathe(g,'bottleb',[(0,0),(.036,0),(.0375,.006),(.0375,.05)],seg=16); lathe(g,'Lpet',[(.0378,.05),(.0378,.14)],seg=16,uv='wrap'); lathe(g,'bottleb',[(.0375,.14),(.0375,.19),(.03,.218),(.0145,.24),(.0135,.29)],seg=16); lathe(g,'pal',[(.0148,.265),(.0148,.302),(0,.303)],seg=10)
@proto('bbottle')
def _(g): lathe(g,'bottleb',[(0,0),(.035,0),(.0365,.006),(.0365,.05)],seg=14); lathe(g,'Lcan',[(.0368,.05),(.0368,.13)],seg=16,uv='wrap'); lathe(g,'bottleb',[(.0365,.13),(.0365,.15),(.028,.18),(.0135,.215),(.013,.24)],seg=14); lathe(g,'gold',[(.0145,.236),(.0145,.246),(0,.247)],seg=10)
@proto('mug')
def _(g): lathe(g,'glass',[(.042,.0),(.044,.135)],seg=16); lathe(g,'beer',[(0,.008),(.0385,.008),(.0405,.105)],seg=16); lathe(g,'foam',[(.041,.105),(.0425,.128),(.03,.137),(0,.139)],seg=14); tube(g,'glass',[(.042,.11,0),(.075,.105,0),(.08,.07,0),(.072,.035,0),(.043,.03,0)],.007,6)
@proto('glassw')
def _(g): lathe(g,'glass',[(.03,0),(.035,.11)],seg=14); lathe(g,'plastic',[(0,.004),(.028,.004),(.0315,.08),(0,.08)],seg=14)
def bowl(g,m,r,h,foot=.45,seg=24): lathe(g,m,[(0,.004),(r*foot,0),(r*foot,.012),(r*.8,h*.45),(r,h),(r*.965,h),(r*.77,h*.5),(r*.4,.02)],seg=seg)
def sticks(g,x,y,z,ry=0,m='dwood'): [tube(g,m,[(x-.11*math.cos(math.radians(ry)),y,z+.11*math.sin(math.radians(ry))+o),(x+.11*math.cos(math.radians(ry)),y,z-.11*math.sin(math.radians(ry))+o*1.6)],.0032,5) for o in(-.004,.004)]
def noodles(g,m,r,y,n,seed,t=.0022):
    q=random.Random(seed)
    for i in range(n if not kit.LOW else 0): a=q.random()*6.28; k=r*(.25+.6*q.random()); c=[(q.uniform(-.3,.3)*r,q.uniform(-.3,.3)*r)]; tube(g,m,[(c[0][0]+k*math.cos(a+s*.7),y+.004*math.sin(s*1.7+i),c[0][1]+k*math.sin(a+s*.7)*.7) for s in range(7)],t,5)
@proto('ramen')
def _(g): bowl(g,'red',.105,.075); lathe(g,'ceram',[(.1015,.0745),(.081,.038)],seg=24); lathe(g,'broth',[(.0,.058),(.0925,.058)][::-1],seg=24); noodles(g,'noodle',.075,.06,16,1); [lathe(g,'meat',[(0,0),(.027,0),(.028,.003),(.026,.006),(0,.0062)],x=-.028+.022*i,y=.062+.004*i,z=.03-.008*i,seg=14,rx=12,rz=8) for i in range(2)]; [lathe(g,'fat',[(0,0),(.009,0),(0,.001)],x=-.03+.02*i,y=.0695+.004*i,z=.031-.008*i,seg=8) for i in range(2)]; blobm(g,'eggw',.04,.06,.035,.021,.015,.017,12); blobm(g,'yolk',.04,.07,.035,.012,.0065,.01,10); [box(g,'nori',.03+.012*i,.045,-.06-.004*i,.045,.075,.0008,0,rx=-14) for i in range(2)]; [cyl(g,'onion',q.uniform(-.03,.05),.0635,q.uniform(-.035,.015),.005,.003,6) for q in [random.Random(4)] for i in range(14)]
@proto('udonb')
def _(g): bowl(g,'ceramc',.1,.075); lathe(g,'broth',[(.088,.058),(0,.058)],seg=22); noodles(g,'udon',.07,.061,16,3,.0036); box(g,'fry',-.02,.063,.02,.07,.008,.05,.003,ry=20); [cyl(g,'onion',q.uniform(-.02,.05),.066,q.uniform(-.045,.0),.005,.003,6) for q in [random.Random(5)] for i in range(12)]; [lathe(g,'pink',[(0,0),(.013,0),(.013,.004),(0,.0042)],x=.045,y=.065,z=.03-.02*i,seg=10,rx=10) for i in range(2)]
@proto('donb')
def _(g): bowl(g,'ceramb',.082,.075); blobm(g,'rice',0,.052,0,.068,.024,.068,16,rough=.05,seed=1,cut=0.); [blobm(g,'meat',.045*math.cos(i*1.1)*(i%3)/2,.077+.003*(i%2),.045*math.sin(i*1.1)*(i%3)/2,.028,.006,.017,8,rough=.5,seed=i,ry=i*50) for i in range(9)]; [blobm(g,'fat',.03*math.cos(i*2.2),.084,.03*math.sin(i*2.2),.018,.003,.005,6,rough=.4,seed=i,ry=i*80) for i in range(5)]; blobm(g,'straw',.05,.08,.02,.014,.007,.01,8,rough=.5,seed=9)
@proto('curryp')
def _(g): lathe(g,'ceram',[(0,.004),(.07,0),(.075,.006),(.125,.024),(.123,.027),(.075,.011),(0,.01)],seg=28); blobm(g,'rice',-.04,.012,0,.058,.032,.07,14,rough=.1,seed=1,cut=-.1); lathe(g,'curry',[(.075,.017),(.07,.021),(0,.023)],x=.03,seg=20,sc=(1,1.15)); [blobm(g,q,.03+.03*math.cos(i*1.7),.022,.045*math.sin(i*1.7),.013,.011,.012,8,rough=.25,seed=i) for i,q in enumerate(['meat','noodle','orange','meat','noodle'])]
@proto('sushi')
def _(g):
    lathe(g,'pal',[(0,.006),(.042,0),(.045,.005),(.075,.014),(.0755,.018),(.045,.011),(0,.011)],seg=24)
    for x in(-.021,.021): box(g,'rice',x,.012,0,.024,.02,.058,.009); box(g,'salmon',x,.0295,0,.028,.008,.074,.0035,rx=3); [box(g,'fat',x,.0372,-.024+.014*i,.0262,.0008,.0022,0,ry=22) for i in range(4)]
@proto('sushi2')
def _(g):
    lathe(g,'pal',[(0,.006),(.042,0),(.045,.005),(.075,.014),(.0755,.018),(.045,.011),(0,.011)],seg=24)
    for x in(-.021,.021): box(g,'rice',x,.012,0,.024,.02,.058,.009); box(g,'tuna',x,.0295,0,.028,.008,.074,.0035,rx=-3)
@proto('sushi3')
def _(g):
    lathe(g,'pal',[(0,.006),(.042,0),(.045,.005),(.075,.014),(.0755,.018),(.045,.011),(0,.011)],seg=24)
    for x in(-.021,.021): lathe(g,'nori',[(.0175,0),(.0175,.032)],x=x,y=.012,seg=14,sc=(1,1.5)); lathe(g,'rice',[(.0165,.028),(0,.03)],x=x,y=.012,seg=12,sc=(1,1.5)); [blobm(g,'yolk',x+q.uniform(-.011,.011),.045+q.random()*.004,q.uniform(-.019,.019),.0042,.0042,.0042,6) for q in [random.Random(int(x*1e4))] for _ in range(0 if kit.LOW else 14)]
@proto('gyozap')
def _(g): lathe(g,'ceram',[(0,.004),(.07,0),(.075,.005),(.115,.017),(.0,.012)],seg=24,sc=(1,.72)); [blobm(g,'gyoza',-.07+.028*i,.012,0,.015,.022,.043,10,rough=.12,seed=i,cut=-.05) for i in range(6)]; box(g,'fry',0,.0335,0,.165,.0025,.05,.001) if 0 else None
@proto('kushi')
def _(g):
    box(g,'ceramb',0,0,0,.24,.012,.12,.004)
    for i in range(4): z=-.039+.026*i; tube(g,'oak',[(-.12,.022,z),(.1,.022,z)],.0016,4); [blobm(g,'meat' if (i+j)%3 else 'onion',.075-.031*j,.024,z,.0145,.011,.0115,8,rough=.35,seed=i*7+j) for j in range(5)]
@proto('tempura')
def _(g): box(g,'dwood',0,0,0,.24,.014,.16,.004); box(g,'paper',0,.014,0,.2,.0012,.13,0,ry=12); [blobm(g,'fry',-.06+.045*i,.03,.02*(i%2)-.01,.062 if i<3 else .03,.0135,.014 if i<3 else .03,10,rough=.45,seed=i,ry=62+i*11) for i in range(4)]; [blobm(g,'shrimp',-.06+.045*i-.03,.034,.055,.012,.004,.008,6,ry=30) for i in range(3)]; blobm(g,'leaf',.07,.024,.03,.028,.004,.02,8,rough=.4,seed=8)
@proto('burger')
def _(g): lathe(g,'bun',[(0,0),(.046,0),(.05,.008),(.049,.016)],seg=18); lathe(g,'leaf',[(.05,.016),(.056,.02),(.05,.023)],seg=14); lathe(g,'meat',[(.049,.022),(.052,.028),(.05,.036)],seg=16); box(g,'cheese',0,.036,0,.085,.003,.085,.001,ry=30); lathe(g,'tomato',[(.045,.039),(.046,.045),(.04,.046)],seg=14); lathe(g,'bun',[(.05,.045),(.053,.055),(.046,.073),(.028,.087),(0,.091)],seg=18)
@proto('fries')
def _(g): slab(g,'red',[(-.03,0),(.03,0),(.042,.09),(-.042,.09)],-.016,.016); [box(g,'noodle',q.uniform(-.032,.032),.05,q.uniform(-.012,.012),.007,.07+q.random()*.035,.007,.001,rz=q.uniform(-10,10),rx=q.uniform(-8,8)) for q in [random.Random(1)] for _ in range(6 if kit.LOW else 20)]
@proto('soda')
def _(g): lathe(g,'pal',[(0,0),(.03,0),(.042,.13)],seg=16); lathe(g,'plastic',[(.044,.13),(.044,.137),(.03,.145),(0,.145)],seg=16); tube(g,'red',[(.008,.14,0),(.012,.2,0)],.003,5)
def donut(n,m,top):
    @proto(n)
    def _(g):
        k=(8,5) if kit.LOW else (20,10); f=lambda R,r,y0,s:(lambda u,v:((R+r*np.cos(v*6.283))*np.sin(u*6.283),y0+r*s*np.sin(v*6.283),(R+r*np.cos(v*6.283))*np.cos(u*6.283))); u,v=np.meshgrid(np.linspace(0,1,k[0]+1),np.linspace(0,1,k[1]+1))
        def tor(m,R,r,y0,s,lo=-9):
            P=np.array(f(R,r,y0,s)(u,v)).transpose(1,2,0); N=np.stack([np.cos(v*6.283)*np.sin(u*6.283),np.sin(v*6.283),np.cos(v*6.283)*np.cos(u*6.283)],2); W=k[0]+1; I=[]
            for j in range(k[1]):
                if math.sin((j+.5)/k[1]*6.283)<lo: continue
                for i in range(k[0]): q=j*W+i; I+=[(q,q+1,q+W+1),(q,q+W+1,q+W)]
            g.add(P,N,np.stack([u*.2,v*.1],2),I,m)
        tor(m,.028,.0155,.0155,1.); top and tor(top,.028,.0165,.0162,1.02,.12)
        top and not kit.LOW and [box(g,['yellow','teal','white'][i%3],(.028+.008*q.uniform(-1,1))*math.cos(a),.0325,(.028+.008*q.uniform(-1,1))*math.sin(a),.007,.0016,.0018,0,ry=q.random()*180) for q in [random.Random(3)] for i in range(22) for a in [q.random()*6.28]] if top=='icing' else None
donut('don0','bun',None); donut('don1','bun','choc'); donut('don2','bun','icing'); donut('don3','choc','creamw')
@proto('crepe')
def _(g): lathe(g,'paper',[(.004,0),(.036,.13)],seg=14); lathe(g,'gyoza',[(.02,.07),(.042,.16),(.044,.165),(.038,.16)],seg=14,rx=0); [blobm(g,m,x,.165,z,.017,.016,.017,10,rough=.2,seed=i) for i,(m,x,z) in enumerate([('creamw',0,0),('creamw',.014,.014),('straw',-.016,.01),('straw',.012,-.016),('choc',-.01,-.014)])]
@proto('coffeec')
def _(g): lathe(g,'white',[(0,0),(.028,0),(.04,.1)],seg=16); lathe(g,'kraft',[(.0325,.03),(.0385,.075)],seg=16); lathe(g,'black',[(.042,.1),(.042,.108),(.036,.114),(0,.114)],seg=16)
@proto('latte')
def _(g): lathe(g,'ceram',[(0,.002),(.045,0),(.072,.012),(.0,.007)],seg=22); lathe(g,'ceram',[(.02,.008),(.032,.02),(.04,.058),(.0375,.058),(.03,.03)],seg=20); lathe(g,'kraft',[(.037,.053),(.016,.0535)],seg=18); lathe(g,'creamw',[(.018,.0536),(0,.0538)],seg=12)
@proto('phone')
def _(g): box(g,'black',0,.0,0,.072,.148,.0085,.003); box(g,'NamedE',0,.004,.0044,.068,.14,.0004,0,uv='ph0',skip='b')
@proto('capsule')
def _(g): lathe(g,'pal',[(0,-.03),(.015,-.026),(.026,-.015),(.03,0)],y=.03,seg=12); lathe(g,'acryl',[(.03,0),(.026,.015),(.015,.026),(0,.03)],y=.03,seg=12); blobm(g,'pal',0,.028,0,.016,.018,.014,8,rough=.4,seed=3)
def plush(n,ear,seed):
    @proto(n)
    def _(g):
        m='palp'; mat('palp',kind='p',tex='terry_cloth',scale=.12,rough=.95,metal=0,tint=(1,1,1)); blobm(g,m,0,.085,0,.075,.085,.066,14); blobm(g,m,0,.21,.012,.08,.072,.07,16); blobm(g,'creamw',0,.08,.022,.052,.06,.053,12); blobm(g,'creamw',0,.195,.066,.03,.022,.02,10); blobm(g,'black',0,.206,.085,.009,.007,.005,8)
        for s in(-1,1):
            blobm(g,'black',s*.03,.226,.073,.0095,.0115,.006,8); blobm(g,'eggw',s*.028,.23,.0785,.003,.003,.002,5); blobm(g,m,s*.078,.115,.02,.028,.05,.028,10,ry=0); blobm(g,m,s*.05,.02,.055,.034,.028,.05,10)
            if ear==0: blobm(g,m,s*.058,.272,0,.03,.03,.014,10)
            elif ear==1: blobm(g,m,s*.032,.335,-.005,.02,.075,.013,10); blobm(g,'pink',s*.032,.335,.004,.012,.055,.008,8)
            else: slab(g,m,[(s*.02,.255),(s*.07,.235),(s*.062,.32)],-.012,.012)
        blobm(g,'pink',-.055,.2,.056,.012,.008,.006,6); blobm(g,'pink',.055,.2,.056,.012,.008,.006,6)
plush('plush0',0,1); plush('plush1',1,2); plush('plush2',2,3)
# ---------------------------------------------------------------- cloth
def shirt(g,m,L=.68,W=.44,sl=.55,seed=0,open_=False,thick=.055,col=None):
    r=np.random.RandomState(seed); a,b,c=r.uniform(0,6,3)
    sh=lambda v:np.clip(v/.1,0,1)  # shoulder slope
    for s in(1,-1):
        def f(u,v,s=s):
            x=(u-.5)*2; hw=W/2*(1+.05*v); X=x*hw; dy=.052*np.abs(x)**1.3*(1-v)+v*L*(1-.02*np.cos(x*3)); z=s*(thick*np.sqrt(np.clip(1-np.abs(x)**2.6,0,1))*(.35+.65*sh(v))+(.006+.012*v)*np.sin(x*9+a+v*2)*np.sin(np.pi*np.clip(.5+x/2.2,0,1))+.004*np.sin(x*21+b)); return X,-dy,z
        nu,nv=(4,3) if kit.LOW else (16,9); u,v=np.meshgrid(np.linspace(0,1,nu+1),np.linspace(0,1,nv+1)); Q=np.array(f(u,v)).transpose(1,2,0); q=np.gradient(Q,axis=1);t=np.gradient(Q,axis=0);N=np.cross(t,q)*s;N/=np.linalg.norm(N,axis=2,keepdims=True)+1e-9;w=nu+1;I=[]
        for j in range(nv):
            for i in range(nu): k=j*w+i; I+=[(k,k+w+1,k+1),(k,k+w,k+w+1)]
        I=np.array(I); g.add(Q,N,np.stack([Q[...,0],-Q[...,1]],2),I if s>0 else I[:,::-1],m)
    for s in(-1,1):
        n=2 if kit.LOW else 7; path=[(s*(W/2-.03+.05*math.sin(t*1.2)),-.05-t*sl,.01*math.sin(t*3+c)) for t in np.linspace(0,1,n)]; R=[.062-.022*t for t in np.linspace(0,1,n)]; Pp=[];Nn=[];U=[];sg=4 if kit.LOW else 9
        for (x,y,z),rr in zip(path,R):
            for q in range(sg+1): t=6.283*q/sg; Pp.append((x+rr*.55*math.cos(t),y,z+rr*(1+.08*math.sin(5*t+y*30))*math.sin(t))); Nn.append((math.cos(t),0.1,math.sin(t)*.6)); U.append((rr*t,-y))
        w=sg+1; I=[]
        for i in range(n-1):
            for q in range(sg): k=i*w+q; I+=[(k,k+1,k+w+1),(k,k+w+1,k+w)]
        g.add(Pp,np.array(Nn)/np.linalg.norm(Nn,axis=1,keepdims=True),U,I,m)
    tube(g,col or m,[(.075*math.sin(t),-.012+.02*(1-math.cos(t))*(-1 if math.cos(t)>0 else -.2),.05*math.cos(t)) for t in np.linspace(0,6.283,9)],.011,6)
def hanger(g): tube(g,'chrome',[(0,.0,0),(0,.045,0),(.012,.062,0),(.026,.055,0)] if 0 else [(0,-.02,0),(0,.05,0),(.0,.075,.012),(0,.075,.03)],.0022,5); [tube(g,'oak',[(0,-.012,0),(s*.1,-.03,0),(s*.19,-.062,0)],.007,6) for s in(-1,1)]
def hang(n,m,**k):
    @proto(n)
    def _(g): h=kit.G(); hanger(h); shirt(h,m,**k); g.put(h,0,-.06,0,ry=90)
hang('h_tee','cot',L=.66,sl=.2,seed=1); hang('h_shirt','ging',L=.74,sl=.56,seed=2); hang('h_knit','knit',L=.62,sl=.55,seed=3,thick=.07,W=.48); hang('h_coat','wool',L=1.02,sl=.6,seed=4,thick=.075,W=.47); hang('h_den','den',L=.6,sl=.56,seed=5,thick=.06,W=.5); hang('h_flor','flor',L=.95,sl=.3,seed=6,W=.4); hang('h_cab','caban',L=.84,sl=.58,seed=7,thick=.08,W=.5)
@proto('h_pants')
def _(g): h=kit.G(); hanger(h); [grid(h,'den',lambda u,v,s=s:((u-.5)*.19+s*.05,-.06-v*.98,.02*np.sin(u*3.14)*(1-.3*v)+.012*s+.004*np.sin(u*9+v*5)),6,6,uvs=(.19,.98)) for s in(-1,1)]; g.put(h,0,-.06,0,ry=90)
@proto('h_skirt')
def _(g): h=kit.G(); hanger(h); grid(h,'velv',lambda u,v:((.13+.1*v)*np.cos(u*6.283),-.07-v*.72,(.03+.05*v)*np.sin(u*6.283)+.012*v*np.sin(u*60)),30,5,uvs=(.8,.72),lown=(8,2)); g.put(h,0,-.06,0,ry=90)
def folded(n,m,w=.25,d=.3,h=.032):
    @proto(n)
    def _(g): f=lambda q,u,v:(u*w*2,v*h*4) if q in(0,1,2,3) else (u*w,v*d); box(g,m,0,0,0,w,h*.55,d,.011,uv=f); box(g,m,.004,h*.48,-.004,w*.985,h*.55,d*.985,.011,uv=f); tube(g,m,[(.05*math.cos(t),h*1.03,d*.32+.03*math.sin(t)) for t in np.linspace(0,6.283,9)],.006,5)
folded('f_tee','cot'); folded('f_knit','knit',.27,.3,.05); folded('f_den','den',.24,.32,.04); folded('f_ging','ging')
@proto('towel')
def _(g): [box(g,'terry',0,.028*i,0,.3,.03,.24,.012) for i in range(2)]
@proto('hbag')
def _(g): f=lambda s:(lambda u,v:((u-.5)*(.3+.05*v),(1-v)*.2,s*(.03+.045*v)*np.sin(np.pi*u)**.35)); [grid(g,'leatherp',f(s),10,5,two=True) for s in(1,-1)]; box(g,'leatherp',0,0,0,.33,.012,.12,.005); tube(g,'leatherp',[(.09*math.cos(t),.19+.15*math.sin(t),0) for t in np.linspace(0,3.14,9)],.007,6); box(g,'gold',0,.1,.07,.03,.022,.004,.001)
P('leatherp','fabric_leather_02',.5,.5)
# ---------------------------------------------------------------- shelving and fixtures
def rail(g,w,y,z,m='grey'): box(g,'Named',0,y,z,w,.034,.006,.001,uv=lambda f,u,v:cell('rail',u*min(1,w),v) if f==0 else cell('welcome',.01,.5))
@proto('gondola','f')
def _(g):
    w,d=.9,.42; box(g,'offwhite',0,0,-d/2,w,.13,d,.003); box(g,'offwhite',0,.13,-d+.012,w,1.32,.018,.002); [box(g,'grey',x,.0,-d+.02,.028,1.48,.034,.003) for x in(-w/2,w/2)]
    for y,dd in((.13,.41),(.45,.34),(.76,.32),(1.06,.3)): box(g,'offwhite',0,y,-d+dd/2+.01,w-.01,.016,dd,.002); rail(g,w-.012,y-.012,-d+dd+.016)
@proto('wallshelf','f')
def _(g):
    w,d=.9,.38; box(g,'offwhite',0,0,-d/2,w,.13,d,.003); box(g,'offwhite',0,.13,-d+.01,w,2.0,.016,.002); [box(g,'grey',x,0,-d+.02,.028,2.16,.034,.003) for x in(-w/2,w/2)]
    for y,dd in((.13,.37),(.47,.31),(.8,.31),(1.11,.29),(1.42,.29),(1.73,.27)): box(g,'offwhite',0,y,-d+dd/2+.01,w-.01,.016,dd,.002); rail(g,w-.012,y-.012,-d+dd+.016)
    box(g,'offwhite',0,2.08,-.14,w,.05,.28,.004); box(g,'led',0,2.074,-.03,w-.06,.008,.02,0)
@proto('oakshelf','f')
def _(g): w,d=.9,.34; [box(g,'oak',x,0,-d/2,.024,2.1,d,.002) for x in(-w/2+.012,w/2-.012)]; box(g,'oak',0,0,-d+.008,w,2.1,.012,0); [box(g,'oak',0,y,-d/2,w-.05,.024,d-.01,.002) for y in(.08,.42,.76,1.1,1.44,1.78,2.08)]
@proto('blackshelf','f')
def _(g): w,d=.9,.34; [box(g,'black',x,0,z,.022,2.1,.022,.002) for x in(-w/2+.011,w/2-.011) for z in(-.012,-d+.012)]; [box(g,'dwood',0,y,-d/2,w-.02,.026,d,.003) for y in(.1,.5,.9,1.3,1.7,2.08)]; box(g,'litew',0,2.07,-.05,w-.1,.006,.014,0)
@proto('fridge','f')
def _(g):
    w,d,h=.74,.68,2.05; box(g,'white',0,0,-d+.02,w,h,.04,.002); [box(g,'white',s*(w/2-.018),0,-d/2,.036,h,d-.03,.004) for s in(-1,1)]; box(g,'dark',0,0,-d/2,w,.12,d-.02,.004); box(g,'white',0,h-.1,-d/2,w,.1,d-.02,.004); box(g,'NamedE',0,h-.085,-.008,w-.02,.07,.004,0,uv='popB')
    [box(g,'plastic',0,y,-d/2-.03,w-.08,.012,d-.16,.002) for y in(.14,.47,.8,1.13,1.46)]; [rail(g,w-.09,y-.012,-.085) for y in(.14,.47,.8,1.13,1.46)]; [box(g,'led',s*(w/2-.045),.16,-.05,.014,h-.3,.02,0) for s in(-1,1)]
    [box(g,'black',s*(w/2-.022),.12,-.012,.036,h-.22,.024,.003) for s in(-1,1)]; [box(g,'black',0,y,-.012,w-.03,.036,.024,.003) for y in(.12,h-.136)]; box(g,'glass',0,.156,-.012,w-.08,h-.29,.008,0,skip='lrud'); box(g,'steel',w/2-.05,.8,.018,.016,.42,.02,.005)
@proto('chiller','f')
def _(g):
    w,d,h=.9,.75,1.95; box(g,'white',0,0,-d/2,w,.32,d,.006); box(g,'white',0,.3,-d+.03,w,h-.3,.06,.002); [slab(g,'white',[(-d,.3),(0,.3),(0,.46),(-.3,1.2),(-.3,h),(-d,h)],-.014,.014,x=s*(w/2-.014),ry=-90) for s in(-1,1)]; box(g,'white',0,h-.1,-d/2-.12,w,.1,d-.24,.006); box(g,'led',0,h-.108,-.33,w-.08,.008,.03,0)
    for y,z in((.32,-.02),(.68,-.16),(1.0,-.26),(1.3,-.32),(1.58,-.34)): box(g,'plastic',0,y,(z-d)/2,w-.05,.014,d+z-.06,.002); rail(g,w-.05,y-.01,z)
    box(g,'steel',0,.18,.004,w,.03,.012,.003)
@proto('freezer','f')
def _(g):
    w,d,h=1.5,.74,.86; box(g,'white',0,0,-d/2,w,h-.24,d,.02); [box(g,'white',0,h-.24,z,w,.24,.05,.01) for z in(-.025,-d+.025)]; [box(g,'white',s*(w/2-.025),h-.24,-d/2,.05,.24,d,.01) for s in(-1,1)]; box(g,'NamedE',0,.22,.002,w-.2,.22,.003,0,uv='popA'); box(g,'glass',0,h-.012,-d/2,w-.08,.008,d-.08,0,skip='lrfb'); [box(g,'grey',x,h-.006,-d/2,.03,.02,d-.04,.004) for x in(-w/2+.02,0,w/2-.02)]; [box(g,'steel',-.5+.5*i,h-.22,-d/2,.006,.12,d-.1,0) for i in range(3)]
@proto('counter','f')   # retail till counter, 1.2 m
def _(g): w,d=1.2,.62; box(g,'white',0,0,-d/2,w,.86,d-.04,.004); box(g,'oak',0,.86,-d/2,w,.04,d,.006); box(g,'dark',0,0,-.012,w,.08,.02,0); box(g,'green',0,.62,-.018,w,.1,.004,0); box(g,'orange',0,.58,-.018,w,.03,.004,0)
@proto('wcounter','f')  # wood bar, 1.2 m, 1.0 high; front leg room
def _(g): w,d=1.2,.5; box(g,'oak',0,.98,-d/2,w,.045,d,.008); box(g,'slat',0,0,-d+.06,w,.98,.05,.002); box(g,'dwood',0,.16,-.2,w,.04,.06,.01)
@proto('dcounter','f')
def _(g): w,d=1.2,.5; box(g,'table',0,.98,-d/2,w,.05,d,.008); box(g,'dwood',0,0,-d+.06,w,.98,.05,.002); box(g,'black',0,.16,-.2,w,.04,.06,.01)
@proto('cafebar','f')
def _(g): w,d=1.2,.68; box(g,'conc',0,0,-d/2-.02,w,1.0,d-.08,.004); box(g,'oak',0,1.0,-d/2,w,.05,d,.006); box(g,'black',0,0,-.05,w,.09,.02,0)
@proto('steelctr','f')
def _(g): w,d=1.2,.62; box(g,'steelb',0,.82,-d/2,w,.04,d,.004); box(g,'steelb',0,.86,-d+.012,w,.14,.02,.002); box(g,'steelb',0,.2,-d/2,w-.06,.02,d-.06,.002); [cyl(g,'steelb',x,0,z,.018,.82,8) for x in(-w/2+.04,w/2-.04) for z in(-.04,-d+.04)]
@proto('pos','f')
def _(g): box(g,'black',0,0,-.02,.3,.09,.3,.008); box(g,'black',0,.09,-.05,.05,.12,.05,.004); box(g,'black',0,.17,-.03,.34,.25,.028,.006,rx=-14); face(g,'NamedE',(0,.17,-.03),.34,.25,.028,-14,.31,.22,'pos_s'); box(g,'dark',.24,0,.0,.1,.12,.14,.012); quad(g,'NamedE',.24,.121,.05,.075,.075,rx=-88,uv='scr2'); box(g,'white',-.24,0,-.05,.13,.13,.16,.01)
@proto('hotcase','f')
def _(g):
    box(g,'steelb',0,0,-.2,.62,.06,.4,.006); box(g,'steelb',0,.46,-.22,.62,.05,.36,.006); [box(g,'steelb',x,.06,-.38,.016,.4,.016,0) for x in(-.3,.3)]; [box(g,'plate',0,y,-.21,.58,.008,.32,0) for y in(.08,.21,.34)]; box(g,'litew',0,.452,-.1,.5,.008,.03,0); box(g,'glass',0,.06,-.022,.6,.4,.006,0,skip='lrud')
    q=random.Random(2); [blobm(g,q.choice(['fry','bun','fry']),-.24+.075*i,y+.028,-.12-.1*j,.03,.022,.036,8,rough=.4,seed=i*3+j) for y in(.088,.218,.348) for i in range(7) for j in range(2)]
@proto('coffeem','f')
def _(g):
    box(g,'steel',0,.04,-.25,.78,.13,.5,.012); [cyl(g,'black',x,0,z,.02,.04,8) for x in(-.34,.34) for z in(-.06,-.44)]; box(g,'steel',0,.17,-.36,.76,.2,.26,.01); box(g,'steel',0,.36,-.26,.8,.1,.5,.02); box(g,'black',0,.165,-.13,.7,.012,.22,.002); box(g,'red',0,.4,-.004,.5,.03,.006,.002)
    for x in(-.2,.2): cyl(g,'chrome',x,.3,-.12,.036,.06,14); cyl(g,'chrome',x,.262,-.12,.034,.03,14); tube(g,'black',[(x,.275,-.1),(x,.268,.03)],.012,8); [tube(g,'chrome',[(x+s*.012,.26,-.12),(x+s*.012,.238,-.115)],.004,5) for s in(-1,1)]
    [tube(g,'chrome',[(s*.35,.36,-.03),(s*.37,.3,.03),(s*.36,.19,.045)],.005,6) for s in(-1,1)]; [cyl(g,'ceram',-.3+.075*i,.46,-.15-.09*j,.033,.055,10,r2=.038) for i in range(9) for j in range(3)]
@proto('grinder','f')
def _(g): box(g,'black',0,0,-.1,.18,.34,.24,.014); lathe(g,'acryl',[(.05,.34),(.095,.52),(.095,.55)],z=-.1,seg=14); lathe(g,'choc',[(.048,.35),(.085,.46),(0,.47)],z=-.1,seg=12); lathe(g,'black',[(.1,.55),(.1,.565),(0,.57)],z=-.1,seg=14); box(g,'steel',0,.1,.035,.08,.02,.06,.004)
@proto('pastry','f')
def _(g):
    w,d=1.2,.6; box(g,'conc',0,0,-d/2,w,.5,d-.04,.004); box(g,'black',0,.5,-d/2,w,.03,d,.004); box(g,'oak',0,1.24,-d/2-.04,w,.03,d-.08,.004); [box(g,'black',x,.53,-d+.03,.02,.71,.02,0) for x in(-w/2+.012,w/2-.012)]; [box(g,'acryl',0,y,-d/2-.03,w-.05,.01,d-.16,0) for y in(.76,1.0)]; [box(g,'litew',0,y,-.12,w-.08,.008,.014,0) for y in(1.228,.988,.748)]
    box(g,'glass',0,.53,-.012,w-.02,.71,.008,0,skip='lrud'); [box(g,'glass',s*(w/2-.006),.53,-d/2,.006,.71,d-.05,0,skip='fbud') for s in(-1,1)]
@proto('hood','f')
def _(g): w=1.6; slab(g,'steelb',[(-.75,0),(0,0),(0,.12),(-.4,.6),(-.75,.6)],-w/2,w/2,ry=-90); box(g,'black',0,-.002,-.36,w-.12,.004,.6,0); [box(g,'steelb',-.6+.4*i,-.006,-.36,.35,.006,.5,0,rx=8) for i in range(4)]; box(g,'lite',0,-.008,-.1,.6,.006,.06,0)
@proto('stove','f')
def _(g):
    w,d=1.2,.65; box(g,'steelb',0,0,-d/2,w,.72,d,.005); box(g,'black',0,.72,-d/2,w-.02,.012,d-.02,0); box(g,'steelb',0,.72,-d+.01,w,.35,.02,0); [cyl(g,'black',-.45+.18*i,.62,.012,.02,.026,10,rx=90) for i in range(6)]
    for i in range(2):
        x=-.3+.6*i; [box(g,'dark',x,.735,-d/2,.34,.012,.012,0,ry=a) for a in(0,60,120)]; [cyl(g,'fire' if i==0 else 'dark',x+.07*math.cos(a),.728,-d/2+.07*math.sin(a),.006,.02,5) for a in np.arange(0,6.2,.7)]
@proto('stockpot','f')
def _(g): lathe(g,'steel',[(0,0),(.2,0),(.205,.01),(.205,.36),(.215,.365),(.2,.366),(.198,.3)],seg=24); lathe(g,'brothw',[(.198,.3),(0,.302)],seg=20); [tube(g,'steel',[(s*.205,.28,-.05),(s*.245,.28,-.04),(s*.245,.28,.04),(s*.205,.28,.05)],.008,6) for s in(-1,1)]; tube(g,'steel',[(.05,.25,.04),(.14,.52,.1)],.008,6)
@proto('boiler','f')
def _(g):
    box(g,'steelb',0,0,-.3,.6,.84,.6,.006); box(g,'steel',0,.8,-.3,.58,.05,.58,.004); [cyl(g,'black',-.15+.3*(i%2),.846,-.15-.3*(i//2),.085,.004,16) for i in range(4)]; [lathe(g,'steelb',[(.06,.78),(.075,.93),(.078,.93),(.063,.78)],x=-.15+.3*(i%2),z=-.15-.3*(i//2),seg=14) for i in range(4)]; [tube(g,'oak',[(-.15+.3*(i%2),.92,-.08-.3*(i//2)),(-.15+.3*(i%2),1.0,.06-.3*(i//2))],.011,6) for i in range(4)]
@proto('fryer','f')
def _(g): box(g,'steelb',0,0,-.3,.6,.86,.6,.006); box(g,'steelb',0,.86,-.58,.6,.25,.03,.003); [box(g,'beer',s*.14,.855,-.28,.22,.008,.4,0) for s in(-1,1)]; [box(g,'steel',s*.14,.866,-.3,.19,.07,.28,.004,skip='u') for s in(-1,1)]; [tube(g,'black',[(s*.14,.93,-.14),(s*.14,.99,.06)],.011,6) for s in(-1,1)]
@proto('charcoal','f')
def _(g): w=1.; box(g,'black',0,0,-.17,w,.22,.34,.006); box(g,'fire',0,.2,-.17,w-.08,.022,.2,0); [tube(g,'steelb',[(-w/2,.245,z),(w/2,.245,z)],.006,6) for z in(-.06,-.28)]; [ (tube(g,'oak',[(-.44+.07*i,.252,-.32),(-.44+.07*i,.252,.03)],.002,4),[blobm(g,'meat' if (i+j)%4 else 'onion',-.44+.07*i,.256,-.26+.036*j,.013,.011,.015,7,rough=.3,seed=i+j) for j in range(5)]) for i in range(13)]
@proto('ticketm','f')
def _(g): box(g,'steelb',0,0,-.2,.56,1.62,.4,.01); quad(g,'NamedE',0,.8,.002,.5,.66,uv='ticket'); box(g,'black',0,.5,.0,.48,.16,.012,.004); box(g,'dark',0,.3,.003,.2,.09,.012,.004); box(g,'okg',.17,.62,.006,.03,.02,.006,0)
def nor(n,p):
    @proto(n,'f')
    def _(g): w=1.8; tube(g,'dwood',[(-w/2-.08,.0,0),(w/2+.08,.0,0)],.014,8); [grid(g,'Named2',lambda u,v,i=i:(-w/2+w*(i+.02+.96*u)/4,-.02-.56*v,.02*np.sin(u*6.28+i)*v+.03*v*np.sin(i*2.1)),6,5) for i in range(4)]
    return p
mat('Named2',kind='n',rough=.85,metal=0,tint=(1,1,1))
def norenp(n,p):
    @proto(n,'f')
    def _(g):
        w=1.8; tube(g,'dwood',[(-w/2-.08,0,0),(w/2+.08,0,0)],.014,8)
        for i in range(4):
            a=kit.G(); grid(a,'Named2',lambda u,v:(-w/2+w*(i+.02+.96*u)/4,-.02-.56*v,.02*np.sin(u*6.28+i)*v+.03*v*np.sin(i*2.1)),6,4,two=False,lown=(2,2)); 
            for q in range(len(a.U)): uv=a.U[q]; c=NAMED[p]; a.U[q]=np.c_[c[1]+c[3]*(i+.02+.96*uv[:,0])/4,c[2]+c[4]*uv[:,1]]
            f=a.get(); g.put(f); b=[x.copy() for x in f]; b[0][:,2]-=.002; b[1]*=-1; b[5]=b[5][:,::-1]; g.put(b)
for n in('ramen','sushi','udon','sake','yaki','ten','gyoza','curry'): norenp('no_'+n,'n_'+n)
def lant(n,m,t='#'):
    @proto(n,'f')
    def _(g): r=[(.05,0),(.05,.02)]+[(.05+.085*math.sin(math.pi*k/14)**.6+(.004 if k%2 else 0),.02+.3*k/14) for k in range(1,14)]+[(.05,.32),(.05,.34)]; lathe(g,'black',[(0,.0),(.052,0),(.052,.022)],seg=16); lathe(g,m,r[2:-2],seg=20); lathe(g,'black',[(.052,.318),(.052,.34),(0,.341)],seg=16); tube(g,'black',[(0,.34,0),(0,.5,0)],.004,4)
lant('lantern','lantern'); lant('lanternr','lanternr')
@proto('pendant','f')
def _(g): tube(g,'black',[(0,.0,0),(0,.75,0)],.004,5); lathe(g,'pal',[(.16,-.02),(.15,.02),(.09,.08),(.03,.11),(.025,.14),(0,.142)],seg=22); lathe(g,'white',[(.03,.1),(.088,.075),(.147,.018),(.157,-.02)],seg=22); blobm(g,'litew',0,.02,0,.035,.035,.035,10)
@proto('spot','f')
def _(g): cyl(g,'black',0,-.06,0,.02,.06,8); lathe(g,'black',[(.038,-.2),(.038,-.08),(.03,-.07),(0,-.069)],seg=14,rx=24,z=-.02); lathe(g,'lite',[(0,-.196),(.034,-.196)][::-1],seg=12,rx=24,z=-.02)
@proto('panel','f')   # ceiling light, recessed
def _(g): box(g,'lite',0,-.012,0,1.2,.012,.22,0); [box(g,'white',0,-.016,s*.125,1.24,.016,.03,.002) for s in(-1,1)]
@proto('downl','f')
def _(g): lathe(g,'white',[(.055,-.004),(.07,-.006),(.07,0)],seg=16); lathe(g,'litew',[(.052,-.003),(0,-.003)],seg=14)
@proto('duct','f')
def _(g): lathe(g,'steelb',[(.16,-1.2),(.16,1.2)],rx=90,seg=16); [lathe(g,'steelb',[(.17,z-.02),(.17,z+.02)],rx=90,seg=16) for z in(-1.18,0,1.18)]
@proto('acu','f')
def _(g): box(g,'white',0,-.04,0,.84,.04,.84,.01); box(g,'grey',0,-.045,0,.46,.006,.46,0); [box(g,'dark',0 if a%2==0 else s*.33,-.044,s*.33 if a%2==0 else 0,.5 if a%2==0 else .05,.004,.05 if a%2==0 else .5,0) for a in range(2) for s in(-1,1)]
def rack(n,L):
    @proto(n,'f')
    def _(g): [tube(g,'black',[(s*L/2,.0,0),(s*L/2,1.5,0)],.013,8) for s in(-1,1)]; tube(g,'black',[(-L/2,1.5,0),(L/2,1.5,0)],.013,8); [tube(g,'black',[(s*L/2,.015,-.25),(s*L/2,.015,.25)],.013,8) for s in(-1,1)]; tube(g,'black',[(-L/2,.2,0),(L/2,.2,0)],.01,6)
rack('rack',1.4); rack('racks',.9)
@proto('wrail','f')
def _(g): L=1.2; tube(g,'black',[(-L/2,0,0),(L/2,0,0)],.013,8); [tube(g,'black',[(s*(L/2-.08),0,0),(s*(L/2-.08),0,-.3)],.01,6) for s in(-1,1)]
@proto('table','f')
def _(g): w,d=1.4,.75; box(g,'oak',0,.74,0,w,.04,d,.005); [box(g,'black',x,0,z,.04,.74,.04,.003) for x in(-w/2+.04,w/2-.04) for z in(-d/2+.04,d/2-.04)]; box(g,'oak',0,.22,0,w-.1,.025,d-.1,.003)
@proto('dtable','f')   # restaurant table .7 x .7
def _(g): box(g,'table',0,.7,0,.72,.035,.7,.006); cyl(g,'black',0,.02,0,.035,.68,10); box(g,'black',0,0,0,.45,.02,.45,.004)
@proto('dtablew','f')
def _(g): box(g,'table',0,.7,0,1.15,.04,.7,.006); [box(g,'dwood',s*.5,0,z,.05,.7,.05,.004) for s in(-1,1) for z in(-.29,.29)]
@proto('ctable','f')
def _(g): lathe(g,'marble',[(0,.7),(.3,.7),(.302,.705),(.302,.722),(.298,.726),(0,.727)],seg=28); cyl(g,'black',0,.02,0,.022,.68,10); lathe(g,'black',[(0,0),(.21,0),(.21,.01),(.03,.025),(0,.026)],seg=20)
@proto('stool','f')
def _(g): lathe(g,'leatherr',[(0,.7),(.15,.7),(.165,.715),(.165,.745),(.15,.762),(0,.768)],seg=20); lathe(g,'chrome',[(.17,.698),(.17,.71)],seg=20); cyl(g,'chrome',0,.02,0,.025,.68,10); lathe(g,'chrome',[(0,0),(.2,0),(.2,.01),(.03,.028)],seg=20); lathe(g,'chrome',[(.14,.25),(.148,.258),(.14,.266),(.132,.258),(.14,.25)],seg=18)
@proto('stoolw','f')
def _(g): lathe(g,'table',[(0,.7),(.15,.7),(.158,.708),(.158,.728),(.15,.735),(0,.736)],seg=18); [tube(g,'dwood',[(.12*math.cos(a),.7,.12*math.sin(a)),(.19*math.cos(a),0,.19*math.sin(a))],.015,6) for a in(.78,2.35,3.93,5.5)]; [tube(g,'dwood',[(.166*math.cos(a),.24,.166*math.sin(a)),(.166*math.cos(a+1.57),.24,.166*math.sin(a+1.57))],.01,5) for a in(.78,2.35,3.93,5.5)]
@proto('zabuton','f')
def _(g): box(g,'velv',0,0,0,.42,.06,.42,.03)
@proto('bench','f')
def _(g): w=1.2; box(g,'leatherr',0,.34,-.22,w-.01,.11,.44,.03); box(g,'dwood',0,0,-.22,w,.34,.42,.004); box(g,'leatherr',0,.45,-.41,w-.01,.5,.09,.03)
@proto('mirror','f')
def _(g): box(g,'black',0,.05,0,.56,1.75,.03,.004,rx=-4); box(g,'mirror',0,.075,.017,.51,1.7,.002,0,rx=-4,skip='b')
@proto('curtain','f')
def _(g): tube(g,'black',[(-.5,2.05,0),(.5,2.05,0)],.012,6); grid(g,'velv2',lambda u,v:((u-.5)*.98,2.02-v*1.96,.045*np.sin(u*62)*(.6+.4*v)),46,3,uvs=(1.6,2),lown=(20,1))
T('velv2','velour_velvet',.8,(.2,.17,.14))
@proto('ufo','f')
def _(g):
    w,d,h=.86,.86,2.0; box(g,'pal',0,0,-d/2,w,.78,d,.012); quad(g,'NamedE',0,.12,.002,w-.1,.56,uv='ufo'); box(g,'white',0,.78,-d/2,w,.03,d,.004); [box(g,'chrome',sx*(w/2-.018),.8,-d/2+sz*(d/2-.018),.032,.9,.032,.003) for sx in(-1,1) for sz in(-1,1)]; box(g,'pal',0,1.7,-d/2,w,.3,d,.012); quad(g,'NamedE',0,1.73,.002,w-.08,.24,uv='scr0'); [box(g,'neonp',sx*(w/2-.004),.8,-d/2+sz*(d/2-.004),.012,.9,.012,0) for sx in(-1,1) for sz in(-1,1)]; box(g,'lite',0,1.694,-d/2,w-.2,.006,d-.3,0)
    [box(g,'glass',0,.81,z,w-.06,.89,.006,0,skip='lrud') for z in(-.02,)]; [box(g,'glass',s*(w/2-.02),.81,-d/2,.006,.89,d-.06,0,skip='fbud') for s in(-1,1)]; box(g,'pal',0,.7,.09,.6,.05,.2,.012,rx=8); cyl(g,'red',.16,.75,.1,.026,.02,12); cyl(g,'black',-.12,.75,.1,.008,.08,8); blobm(g,'red',-.12,.84,.11,.018,.018,.018,8)
    tube(g,'chrome',[(-w/2+.04,1.62,-.4),(w/2-.04,1.62,-.4)],.012,6); tube(g,'chrome',[(.1,1.62,-.4),(.1,1.42,-.4)],.01,6); lathe(g,'white',[(0,1.36),(.06,1.36),(.06,1.4),(.02,1.43)],x=.1,z=-.4,seg=12); [tube(g,'chrome',[(.1+.05*math.cos(a),1.37,-.4+.05*math.sin(a)),(.1+.1*math.cos(a),1.3,-.4+.1*math.sin(a)),(.1+.05*math.cos(a),1.22,-.4+.05*math.sin(a))],.007,5) for a in(0,2.1,4.2)]
@proto('arcade','f')
def _(g):
    slab(g,'pal',[(-.75,0),(0,0),(0,.9),(.12,.95),(.12,1.0),(-.12,1.05),(-.3,1.5),(-.1,1.62),(-.1,1.85),(-.75,1.85)],-.33,-.3,ry=-90); slab(g,'pal',[(-.75,0),(0,0),(0,.9),(.12,.95),(.12,1.0),(-.12,1.05),(-.3,1.5),(-.1,1.62),(-.1,1.85),(-.75,1.85)],.3,.33,ry=-90); box(g,'black',0,0,-.38,.6,.9,.7,0); box(g,'black',0,.93,-.02,.6,.05,.28,.004,rx=6); box(g,'black',0,1.05,-.34,.6,.55,.3,0,rx=-20); face(g,'NamedE',(0,1.05,-.34),.6,.55,.3,-20,.54,.42,'scr2'); box(g,'pal',0,1.62,-.42,.6,.23,.62,.004); quad(g,'NamedE',0,1.64,-.108,.58,.19,uv='scr0'); [cyl(g,['red','yellow','blue','green','white','pink'][i],.02+.07*(i%3),.975,-.04+.06*(i//3),.018,.014,10) for i in range(6)]; cyl(g,'chrome',-.16,.975,0,.007,.06,6); blobm(g,'red',-.16,1.05,.005,.02,.02,.02,8); box(g,'dark',0,.35,.002,.2,.24,.006,.003)
@proto('gacha','f')
def _(g):
    for j in range(2): y=.12+.62*j; box(g,'pal',0,y,-.2,.32,.24,.4,.008); box(g,'acryl',0,y+.24,-.2,.31,.34,.38,.004,skip='ud'); box(g,'pal',0,y+.58,-.2,.32,.03,.4,.006); quad(g,'Lpos',0,y+.27,-.005,.26,.28,uv='fit',sku=j*3+1); cyl(g,'chrome',.05,y+.13,.002,.034,.016,14,rx=90); box(g,'chrome',.05,y+.122,.018,.05,.012,.016,.003); box(g,'black',-.07,y+.03,.002,.11,.09,.01,.004)
    box(g,'dark',0,0,-.2,.32,.12,.36,.006)
@proto('recbin','f')
def _(g): w,d=1.02,.72; [box(g,'ply',s*(w/2-.009),.62,-d/2,.018,.3,d,.002) for s in(-1,0,1)]; [box(g,'ply',0,.62,z,w,.26,.018,.002) for z in(-.009,-d+.009)]; box(g,'ply',0,.62,-d/2,w,.018,d,0); [box(g,'black',x,0,z,.035,.62,.035,.002) for x in(-w/2+.03,w/2-.03) for z in(-.03,-d+.03)]; box(g,'ply',0,.14,-d/2,w-.05,.018,d-.08,.001)
@proto('eyerack','f')
def _(g):
    w=.9; box(g,'oak',0,.1,-.03,w,2.0,.03,.002)
    for j in range(7): box(g,'acryl',0,.55+.2*j,-.01+.05,w-.06,.008,.1,0); box(g,'led',0,.545+.2*j,-.012,w-.1,.004,.008,0)
@proto('glasses')
def _(g):
    m='palm'
    for s in(-1,1): tube(g,m,[(s*(.033+.024*math.cos(t)),.022+.018*math.sin(t),0) for t in np.linspace(0,6.283,13)],.0019,5); lathe(g,'acryl',[(.022,0),(0,.0003)],x=s*.033,y=.022,seg=12,rx=90,sc=(1.06,.8)); tube(g,m,[(s*.057,.026,0),(s*.066,.028,-.004),(s*.067,.028,-.1),(s*.066,.012,-.135)],.0018,4)
    tube(g,m,[(-.01,.026,0),(0,.029,.002),(.01,.026,0)],.0016,4)
@proto('phoned','f')
def _(g): w,d=1.4,.6; box(g,'white',0,0,-d/2,w-.1,.86,d-.1,.01); box(g,'white',0,.86,-d/2,w,.03,d,.006); box(g,'led',0,.846,-d/2,w-.08,.008,d-.08,0)
@proto('phstand')
def _(g): cyl(g,'plastic',0,0,0,.035,.006,14); cyl(g,'plastic',0,.006,-.005,.012,.05,8); box(g,'black',0,.045,.008,.072,.148,.0085,.003,rx=-22); a=kit.G(); quad(a,'NamedE',0,0,0,.067,.142,uv='ph0'); g.put(a,0,.049,.0135,rx=-22)
@proto('kdoor','f')
def _(g): box(g,'dwood',0,0,0,.92,2.12,.06,.004); box(g,'leatherb',0,.05,.034,.8,2.0,.012,.004); box(g,'glassd',0,.8,.042,.3,.9,.004,0,skip='b'); box(g,'gold',.34,.95,.055,.02,.2,.03,.006); box(g,'neonb',0,2.14,.01,.8,.02,.02,0)
@proto('cabinet','f')
def _(g): w,d=1.2,.36; box(g,'dwood',0,0,-d/2,w,.8,d,.004); [box(g,'dwood',s*.295,.06,.004,.56,.7,.012,.003) for s in(-1,1)]; [box(g,'gold',s*.06,.4,.014,.012,.09,.012,.003) for s in(-1,1)]
@proto('belt','f')   # conveyor section 1.2 m
def _(g): box(g,'steelb',0,0,0,1.2,.06,.3,.006); [box(g,'dark',-.52+.15*i,.061,0,.14,.004,.17,.001) for i in range(8)]; [box(g,'oak',0,.0,s*.17,1.2,.075,.045,.004) for s in(-1,1)]
@proto('sneeze','f')
def _(g): [tube(g,'chrome',[(s*.58,0,0),(s*.58,.42,0),(s*.58,.5,-.18)],.009,6) for s in(-1,1)]; box(g,'glass',0,.05,0,1.16,.38,.005,0,skip='lrud')
@proto('condi')
def _(g): box(g,'dwood',0,0,0,.2,.014,.1,.002); lathe(g,'bottleb',[(0,.014),(.02,.014),(.02,.08),(.012,.1)],x=-.065,seg=10); lathe(g,'red',[(.013,.1),(.013,.115),(0,.118)],x=-.065,seg=8); lathe(g,'ceram',[(0,.014),(.018,.014),(.018,.07),(.01,.085),(0,.086)],x=-.02,seg=10); cyl(g,'dwood',.035,.014,0,.026,.11,10); [tube(g,'oak',[(.035+.01*math.cos(a),.05,.01*math.sin(a)),(.035+.02*math.cos(a),.21,.02*math.sin(a))],.0028,4) for a in np.arange(0,6.2,.8)]; box(g,'chrome',.078,.014,0,.03,.09,.07,.003); box(g,'paper',.078,.02,0,.02,.1,.06,0)
@proto('napkin')
def _(g): box(g,'black',0,0,0,.12,.09,.07,.006); box(g,'paper',0,.088,0,.1,.03,.012,.002,rx=10)
@proto('tray')
def _(g): tray(g,.38,.28,.018,'dark')
@proto('basket','f')
def _(g): [box(g,'pal',x,0,z,sx,.22,sz,.003) for x,z,sx,sz in((0,.14,.42,.008),(0,-.14,.42,.008),(.21,0,.008,.28),(-.21,0,.008,.28))]; box(g,'pal',0,0,0,.42,.008,.28,0); tube(g,'steel',[(-.2,.22,0),(-.16,.36,0),(.16,.36,0),(.2,.22,0)],.005,5)
@proto('frame','f')
def _(g): box(g,'black',0,0,0,.44,.6,.022,.003); quad(g,'Lpos',0,.02,.012,.4,.56,uv='fit')
@proto('poster','f')
def _(g): quad(g,'Lpos',0,0,.002,.52,.73,uv='fit')
@proto('posterL','f')
def _(g): box(g,'black',0,0,0,.66,.9,.03,.004); quad(g,'Posl',0,.025,.016,.61,.85,uv='fit')
def named(n,p,w,h,m='NamedE',fr='black'):
    @proto(n,'f')
    def _(g): box(g,fr,0,0,0,w+.03,h+.03,.03,.003); quad(g,m,0,.015,.0155,w,h,uv=p)
for n in('m_ramen','m_cafe','m_don','m_burger','m_izaka','m_udon','m_sushi','m_crepe'): named(n,n,1.8,.45)
for i in range(4): named(f'tv{i}',f'scr{i}',.88,.5)
named('popa','popA',.8,.1,'Named','red'); named('popb','popB',.8,.1,'Named','green')
for i in range(8):
    (lambda i:proto(f'tan{i}')(lambda g:quad(g,'Named',0,0,.001,.09,.24,uv=f'tan{i}')))(i)
    (lambda i:proto(f'phs{i}')(lambda g:quad(g,'NamedE',0,0,0,.067,.142,uv=f'ph{i}')))(i)
def build():
    for n,(f,k) in FNS.items():
        m=[]
        for low in(False,True): kit.LOW=low; g=G(); f(g); m.append(g.get())
        PROTO[n]=(m[0],m[1],k)
    kit.LOW=False
# ---------------------------------------------------------------- scans
IDX=json.load(open(S+'scan/index.json')); SCANS={}
def scan(n,src,h=None,ry=0,part=None,rough=1.,kind='g',thin=False,sc=1.):
    """h: wanted height, part: index of a connected group along X"""
    X=IDX[src]; Pp=np.fromfile(S+f'scan/{src}.pos','f4').reshape(-1,3).astype('f8'); A=np.fromfile(S+f'scan/{src}.att','f4').reshape(-1,6).astype('f8'); out=[]
    for l in(0,1):
        t=np.fromfile(S+f'scan/{src}.lod{l}','u4').reshape(-1,3).astype(int)
        if part is not None:
            lo,hi=part; c=Pp[t].mean(1); t=t[(c[:,0]>=lo[0])&(c[:,0]<hi[0])&(c[:,1]>=lo[1])&(c[:,1]<hi[1])&(c[:,2]>=lo[2])&(c[:,2]<hi[2])]
        u,inv=np.unique(t,return_inverse=True); I=inv.reshape(-1,3); p=Pp[u].copy()
        if l==0: a,b=p.min(0),p.max(0); org=np.array([(a[0]+b[0])/2,a[1],(a[2]+b[2])/2]); s=(h/(b[1]-a[1]) if h else 1)*sc
        g=G(); mi=A[u,5].astype(int); p=(p-org)*s; M=np.zeros(len(u),int)
        for k,q in enumerate(X['mats']): 
            nm=f'S:{src}:{k}'; al=q[3]!='OPAQUE'; mat(nm,kind='s',src=src,mi=k,maps=q[:3],alpha=al,rough=rough,metal=0,tint=(1,1,1),gso=X['src']=='gso'); M[mi==k]=MATS[nm]
        o=[p,A[u,:3],A[u,3:5]%1. if False else A[u,3:5],M,np.zeros(len(u),int),I]; g.put(o,ry=ry); out.append(g.get())
    PROTO[n]=(out[0],out[1],kind)

# furniture and goods taken from scans
for n,a in dict(dchair=('dining_chair_02',.9),wchair=('painted_wooden_chair_01',.92),barst=('bar_chair_round_01',.75),mstool=('metal_stool_01',.7),lstool=('metal_stool_02',.45),ostool=('wooden_stool_01',.44),armch=('modern_arm_chair_01',.86),sofa=('sofa_02',.71),cofft=('modern_coffee_table_01',.39),plantL=('potted_plant_01',1.35),plantM=('potted_plant_02',.84),reg=('CashRegister_01',.42),indl=('hanging_industrial_lamp',1.0),modl=('modern_ceiling_lamp_01',.7),cage=('caged_hanging_light',.6),bench0=('WoodenTable_01',.55),crateW=('wooden_crate_01',.35),crateP=('plastic_crate_01',.27),crateG=('plastic_crate_02',.25),cardb=('cardboard_box_01',.3),exting=('korean_fire_extinguisher_01',.55),tvold=('Television_01',.46),vase1=('ceramic_vase_01',.36),vase4=('ceramic_vase_04',.3),barrel=('wine_barrel_01',.87),cabm=('modern_wooden_cabinet',.68)).items(): scan(n,a[0],a[1],kind='f')
SHOE=[]
for i,k in enumerate(list(IDX)[:26]):
    if k!='DIM_CDG': scan(f'sh{i}',k); SHOE.append(f'sh{i}')
LSHOE=[]
for i,k in enumerate(list(IDX)[26:34]): scan(f'ls{i}',k); LSHOE.append(f'ls{i}')
for n,k,h in [('bpack',34,.44),('hat0',35,.14),('hat1',36,.17),('lunch',38,.2),('elef',44,.27),('dog',43,.2),('shark',47,.16),('andr',49,.08),('panda',50,.08),('drag',52,.2),('dino',42,.11),('lion',51,.09),('bowlY',53,None),('bowlD',54,None),('bowlK',55,None),('bowlW',57,None),('plateR',58,None),('bowlS',59,None),('mugW',60,None),('teapot',61,None),('jug',62,None),('mugB',63,None),('mugY',64,None),('trayW',65,None),('bowlF',66,None),('sauc',67,None),('ramek',68,None),('pan',72,None),('potC',73,None),('ricec',74,None),('coffm',75,None),('serum',78,None),('cosm1',79,None),('cosm2',80,None),('cosm3',81,None),('cosm4',82,None),('cosm5',83,None),('cosm6',84,None),('shamp',85,None),('dryer',86,None),('hset',87,None),('hset2',88,None),('spk',89,None),('boom',90,None),('fbox',91,None),('sbin',92,None),('bask',93,None),('baskn',94,None),('hanky',95,None),('towelb',97,None),('potT',99,None),('clock',100,None),('wbask',129,None),('croi',139,None),('cake',140,None),('apple',141,None),('lime',142,None),('kiwi',143,None),('avo',144,None),('lemon',145,None),('potE',147,None),('uke',162,None),('boomb',163,.36),('cam',164,None),('pad',175,None),('duck',176,.12),('laptop',177,None),('succ',121,.2),('encyc',137,None),('brass',170,.45),('catst',205,None)]: scan(n,list(IDX)[k],h)
_rn=lambda p:tuple(p)
def split(n,src,x0,x1,h=None,**k): scan(n,src,h,part=((x0,-9,-9),(x1,99,9)),**k)
T('fwood','laminate_floor_02',2.);T('fherr','herringbone_parquet',1.6);T('ftile','floor_tiles_06',1.8,(.66,.66,.63),.35);T('fterr','terrazzo_tiles',1.6,(1.2,1.25,1.3),.6);T('fconc','concrete_wall_008',2.6,(.8,.8,.8),.6);T('fsq','square_tiles_02',1.);T('fsq3','square_tiles_03',1.2);T('frub','rubber_tiles',1.);T('fdark','dark_wooden_planks',1.8,(1.2,1.1,1.));T('fblue','blue_floor_tiles_01',1.2)
T('wwall','white_plaster_02',2.2,(0.851,0.851,0.836));T('wwarm','white_plaster_02',2.2,(0.798,0.730,0.623));T('wblack','white_plaster_02',2.2,(0.099,0.099,0.106));T('wred','white_plaster_02',2.2,(0.456,0.053,0.046));T('wpink','white_plaster_02',2.2,(0.798,0.547,0.593));T('wyel','white_plaster_02',2.2,(0.836,0.593,0.152));T('wblue','white_plaster_02',2.2,(0.091,0.198,0.456));T('wteal','white_plaster_02',2.2,(0.152,0.380,0.365));T('wbrick','red_brick_03',2.,(1.7,1.6,1.5));T('wconc','concrete_wall_008',2.4);T('wtile','long_white_tiles',1.1);T('wply','plywood',1.8);T('wslat','dark_wooden_planks',1.8,(1.75,1.3,1.0));T('cwhite','ceiling_interior',1.8,(.78,.78,.77));T('cblack','white_plaster_02',2.2,(0.038,0.038,0.042));T('cwood','oak_veneer_01',1.6,(.8,.7,.6))
T('carpet2','dirty_carpet',1.2,(.8,.2,.3))
