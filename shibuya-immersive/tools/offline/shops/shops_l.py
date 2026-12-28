# the shops themselves
from layout import *
import numpy as np
def books_run(s,L,y,w=.82,p=('book','manga')):
    u=-w/2; r=s.r
    while u<w/2-.025:
        n=r.randint(1,5); k=r.choice(p); q=r.randrange(48)
        for i in range(n):
            if u>w/2-.025: break
            L(k,u+.012,y,-.02-r.random()*.01,sku=q); u+=dims(k)[0]+.0012
        if r.random()<.12: u+=.03
def konbini(s):
    D=s.D; r=s.r; shell(s,'ftile','wwall','cwhite'); front(s,'glass','steelb',dx=.55); ceiling(s,'panel',1.25,(1,.98,.95))
    FR=[['drinkL','drink','drink','drink','coffee'],['drink']*5,['drinkL','drink','drink','drink','drink'],['beer','beer','beer','beer','coffee'],['beer','beer','coffee','coffee','drink']]
    backrow(s,'fridge',-2.46,1.3 if D>4 else 2.5,lambda i:FR[i%5],2,3); D>4 and backdoor(s,2.0)
    [(unit(s,'gondola',-2.0+.92*i,-.62,180,['mag']*4,1,1),s.put('posterL',-2.0+.92*i,.42,-.17,0,[13,10][i])) for i in range(2)]
    CH=[['bento','bento','sand','rice','rice'],['bento','sand','rice','rice','sand'],['drink','dry','sand','bread','bread'],['coffee','drink','dry','rice','rice']]; along(s,'chiller',-1,-1.6,-D+.95,lambda i:CH[i%4],1,3)
    IS=[['daily','snack','snack','snack'],['noodle','noodle','dry','dry'],['bread','bread','bread','snack'],['daily','drug','drug','cosme']]
    if D>5: isle(s,-.42,-2.35,-D+1.95,lambda i,q:IS[(i+2*q)%4],1,['snack']*4)
    n=max(1,min(3,int((D-3.2)/1.2))); z0=-1.75-.6*n; L=till(s,1.12,z0,-90,n); L('hotcase',-(n-1)*.6+.15,.9,-.14,sku=0)
    for i in range(n):
        z=z0+1.2*(i-(n-1)/2); box(s.sh,'offwhite',W/2-.05,.95,z,.1,1.1,1.18,.003); M=s.mod(W/2-.12,z,-90)
        for j in range(7): box(s.sh,'offwhite',W/2-.13,.985+.14*j,z,.08,.012,1.16,.001); row(s,M,(['boxS'],range(64)),1.12,.999+.14*j,.0,1,2,hmax=.125)
    if D>6: s.put('freezer',W/2-.74,0,-6.25,-90,0); M=s.mod(W/2-.74,-6.25,-90); [M('jar' if r.random()<.5 else 'boxS',-.66+.11*i,.64+.02*r.random(),-.12-.12*j,rx=-80 if r.random()<.5 else 0,sku=r.randrange(64)) for i in range(13) for j in range(5)]
    s.put('#cust',-1.4,0,-3.4,-90,0); D>5 and s.put('#cust',.35,0,-5.0,90,0)
def drug(s):
    D=s.D; shell(s,'ftile','wwall','cwhite'); front(s,'open'); ceiling(s,'panel',1.4,(1,.99,.97))
    A=[['paperg','daily','cosme','cosme','cosme','cosme2'],['daily','cosme2','cosme2','cosme','cosme','cosme'],['drug']*6,['daily','drug','drug','drug','drug','drug']]; B=[['paperg','daily','drug','drug','drug','drug'],['snack']*6,['daily','cosme','cosme','cosme2','cosme2','cosme']]
    along(s,'wallshelf',-1,-.5,-D+.4,lambda i:A[i%4]); along(s,'wallshelf',1,-.5,-D+2.6 if D>4 else -1.5,lambda i:B[i%3]); backrow(s,'wallshelf',-2.1,.7,lambda i:['drug']*6)
    if D>4: isle(s,-.45,-1.4,-D+1.7,lambda i,q:[['daily','drug','drug','drug'],['cosme','cosme','cosme2','cosme2'],['snack','snack','noodle','snack']][(i+q)%3],1,['drinkL','drink','drug','drug'])
    till(s,1.35,-D+1.5,-90,1); [s.put('popa',-2.07,2.22,-1-1.8*i,90,0) for i in range(max(1,int(D/2)))]; D>4 and [s.put('popb',2.07,2.22,-1.2-1.8*i,-90,0) for i in range(int((D-2)/2))]; s.put('#cust',.8,0,-2.3,90,0)
    for x in(-1.2,1.2): u=s.mod(x,-.4,0); u('crateG',0,0,0,sku=0); u('crateG',0,.25,0,sku=0); [u('boxF',-.17+.17*(i%3),.5+.091*(i//6),-.07+.12*(i//3%2),sku=20+int(x>0)) for i in range(12)]
def hyaku(s):
    D=s.D; shell(s,'ftile','wwall','cwhite'); front(s,'open'); ceiling(s,'panel',1.35)
    A=[['store','store','kitch','kitch','kitch','kitch'],['store','kitch','kitch','kitch','kitch','pots'],['store','store','towel','towel','towel','towel'],['daily','daily','cosme','cosme','cosme','cosme']]; B=[['toys']*6,['store','toys','toys','elec','elec','toys'],['daily']+['snack']*5]
    along(s,'wallshelf',-1,-.4,-D+.4,lambda i:A[i%4]); along(s,'wallshelf',1,-.4,-D+2.3 if D>4 else -1.4,lambda i:B[i%3]); backrow(s,'wallshelf',-2.1,.8,lambda i:['store','daily','daily','daily','drug','drug'])
    if D>4: isle(s,-.45,-1.2,-D+1.7,lambda i,q:[['kitch']*4,['snack','snack','dry','snack'],['store','towel','towel','towel'],['toys','toys','elec','elec']][(i+2*q)%4],1,['pots','kitch','kitch','kitch'])
    till(s,1.35,-D+1.4,-90,1); s.put('popa',0,2.25,-D+.04,0,0); s.put('#cust',-1.4,0,-2.8,-90,0)
def books(s):
    D=s.D; r=s.r; shell(s,'fwood','wwarm','cwhite'); front(s,'glass','black',dx=-.9); ceiling(s,'panel',1.0,(1,.94,.86))
    def bs(x,z,ry,mag=False):
        L=s.mod(x,z,ry); L('oakshelf',0,0,0,sku=0)
        for i,(y,d) in enumerate(LV['oakshelf']):
            if mag: [L('mag',-.32+.215*j,y,-.05,rx=-9,sku=r.randrange(24)) for j in range(4)]
            elif i==3: [L('bookf',-.36+.144*j,y,-.04,rx=-7,sku=r.randrange(24,48)) for j in range(6)]
            else: books_run(s,L,y,.82,('manga',) if i==0 else ('book','manga'))
    n=int((D-.9)/.9); [bs(-W/2+.34,-.5-.9*(i+.5),90,i==0) for i in range(n)]; [bs(W/2-.34,-.5-.9*(i+.5),-90,i<2) for i in range(max(1,n-2 if D>4 else 1))]; [bs(-1.6+.9*i,-D+.34,0) for i in range(3)]
    for k in range(int((D-2.6)/1.75)):
        z=-1.75-1.75*k; s.put('table',.0,0,z,90,0)
        for i in range(8):
            for j in range(4): q=r.randrange(48); m=r.randint(3,9); [s.put('bookf' if i%3 else 'mag',-.27+.18*j if i%3 else -.25+.25*min(j,2),.78+.021*t if i%3 else .78+.0065*t,z-.58+.165*i,r.uniform(-3,3),q,-90) for t in range(m)]
    L=till(s,1.3,-D+1.35,-90,1) if D>4 else till(s,1.35,-D+1.0,-90,1); s.put('#cust',-1.5,0,-2.4,-90,0); D>5 and s.put('#cust',1.45,0,-3.1,90,0); posters(s,1,[-D+.8],1.5,'frame')
def sneaker(s):
    D=s.D; r=s.r; shell(s,'fconc','wwall','cblack',back='wblack'); front(s,'glass','black',dx=.6); ceiling(s,'track',2.0,(1,.97,.92))
    for sg in(-1,1):
        n=int((D-1.0)/.42)
        for i in range(n):
            z=-.7-.42*i
            for j in range(5): y=.6+.34*j; box(s.sh,'acryl',sg*(W/2-.08),y,z,.15,.01,.32,0); s.put(r.choice(pr.SHOE),sg*(W/2-.085),y+.01,z,r.uniform(-4,4)+(0 if sg<0 else 180),0)
    for i in range(int(4.2/.42)):
        for j in range(4): x=-1.9+.42*i; box(s.sh,'black',x,.95+.36*j,-D+.09,.36,.02,.16,.002); s.put(r.choice(pr.SHOE),x,.97+.36*j,-D+.1,90+r.uniform(-4,4),0)
    box(s.sh,'neonb',0,2.45,-D+.03,3.4,.03,.02,0); 
    for k in range(max(1,int((D-2.6)/2.1))):
        z=-1.9-2.1*k; box(s.sh,'white',-.35,0,z,1.0,.55,1.2,.01); box(s.sh,'white',-.35,.55,z-.25,.7,.25,.5,.01); [s.put(r.choice(pr.SHOE),-.65+.3*i,.56,z+.36,r.choice([20,-30,50]),0) for i in range(3)]; [s.put(r.choice(pr.SHOE),-.5+.3*i,.81,z-.25,r.choice([20,-30,50]),0) for i in range(2)]
    [s.put('cardb',-2.0+.0*i,.3*i,-D+.5,90,0) for i in range(2)]; L=s.mod(1.3,-D+1.3,-90); L('counter',0,0,0,sku=0); L('pos',.1,.9,-.3,180,sku=0); L('#staff',0,0,-.95,sku=0); [s.put('lstool',1.2,0,-2.0-.7*i,0,0) for i in range(2 if D>4 else 0)]; s.put('#cust',-1.5,0,-2.6,-90,0)
def fashion(s,old=False):
    D=s.D; r=s.r; shell(s,'fconc' if old else 'fherr','wbrick' if old else 'wwarm','cblack' if old else 'cwhite',back='wslat' if old else 'wpink'); front(s,'glass','black' if old else 'gold',dx=.0 if old else -.7); ceiling(s,'track',2.6,(1,.9,.76) if old else (1,.95,.88)); K=['h_den','h_shirt','h_cab','h_tee','h_knit','h_pants'] if old else ['h_flor','h_knit','h_coat','h_skirt','h_tee','h_shirt']
    def hangrow(L,y,w,k=None,st=.055):
        u=-w/2+.05; 
        while u<w/2-.05:
            c=k or r.choice(K); q=r.randrange(256); m=r.randint(2,6)
            for _ in range(m):
                if u>w/2-.05: break
                L(c,u,y,0,r.uniform(-7,7),sku=q); u+=st+r.random()*.025
    for sg in(-1,1):
        n=int((D-1.9)/1.3)
        for i in range(n):
            z=-.95-1.3*i-.3; L=s.mod(sg*(W/2-.3),z,90 if sg<0 else -90)
            if (i+(sg>0))%2==0: L('wrail',0,1.72,0,sku=0); hangrow(L,1.66,1.15); [L('hat0' if q%2 else 'hbag' if not old else 'hat1',-.35+.35*q,1.93,-.12,sku=r.randrange(256)) for q in range(3)]; M=L; box(s.sh,'oak',sg*(W/2-.17),1.9,z,.34,.025,1.2,.003)
            else: L('wrail',0,1.98,0,sku=0); hangrow(L,1.92,1.15,K[3]); L('wrail',0,1.02,0,sku=0); hangrow(L,.96,1.15,r.choice([K[3],K[0]] if old else ['h_tee','h_tee']))
    [unit(s,'oakshelf' if not old else 'blackshelf',-1.6+.95*i,-D+.36,0,[]) for i in range(2)]
    for i in range(2):
        for j,(y,d) in enumerate(LV['oakshelf' if not old else 'blackshelf']):
            L=s.mod(-1.6+.95*i,-D+.36,0); [ [L(r.choice(['f_knit','f_tee','f_den','f_ging']),-.28+.28*q,y+.038*t,-.17,r.uniform(-3,3),sku=r.randrange(256)) for t in range(r.randint(2,5))] for q in range(3)] if j%2 else [L(r.choice(pr.LSHOE),-.33+.22*q,y,-.17,r.choice([0,20]),sku=0) if r.random()<.6 else L('hbag',-.33+.22*q,y,-.17,sku=r.randrange(256),sc=.7) for q in range(4)] if not old else [L(r.choice(['sh10','sh11','sh13','ls2','ls3','ls1']),-.33+.17*q,y,-.17,sku=0) for q in range(5)]
    for k in range(max(1,int((D-2.4)/2.0))):
        z=-1.9-2.0*k
        if k%2==0: s.put('table',.0,0,z,90,0); [[s.put(r.choice(['f_tee','f_knit','f_ging','f_den']),-.17+.34*(q%2),.78+.038*t,z-.45+.3*(q//2),r.uniform(-3,3)) for t in range(r.randint(3,6))] for q in range(8)]
        else: s.put('rack',0,0,z,90,0); hangrow(s.mod(0,z,90),1.44,1.3)
    s.put('curtain',1.75,0,-D+.95,0,0); s.put('mirror',W/2-.1,0,-D+1.6,-90,0); s.put('plantL' if not old else 'boomb',2.0 if not old else 1.0,0,-.6 if not old else -D+.35,30,0); D>4 and [s.mod(1.1,-D+1.75,-30)(q,0,h,v,sku=0) for q,h,v in(('dcounter' if old else 'cabinet',0,0),('reg' if old else 'pos',.98 if old else .8,-.25))]; s.put('#cust',-1.35,0,-2.6,-90,0); s.put('#staff',1.3,0,-D+2.6,-20,0)
    s.put('#mann',-1.75,0,-.55,10,0); s.put('#mann',1.6 if old else 1.2,0,-.6,-15,0)
def glasses(s):
    D=s.D; r=s.r; shell(s,'fterr','wwall','cwhite'); front(s,'glass','steelb',dx=0); ceiling(s,'down',1.2,(1,.97,.93)); ceiling(s,'panel',.55) if D>4 else None
    for sg in(-1,1):
        for i in range(int((D-1.0)/.95)):
            L=s.mod(sg*(W/2-.08),-1.0-.95*i,90 if sg<0 else -90); L('eyerack',0,0,0,sku=0); [L('glasses',-.33+.165*q,.56+.2*j,.05,sku=r.randrange(256)) for j in range(7) for q in range(5)]
    for k in range(max(1,int((D-2.8)/2.2))):
        z=-2.0-2.2*k; s.put('table',0,0,z,90,0); [s.put('glasses',-.22+.22*(i%3),.785,z-.5+.2*(i//3),r.uniform(-20,20)) for i in range(15)]; s.put('mirror',.0,.62,z-.62,0,0,sc=.28)
    s.put('table',.2,0,-D+1.2,0,0); s.put('laptop',.5,.78,-D+1.2,180,0,sc=.55); s.put('#staff',.3,0,-D+.6,0,0); [s.put('wchair',-.1+.7*i,0,-D+1.85,180,0) for i in range(2 if D>4 else 0)]; posters(s,0,[]); s.put('posterL',-1.4,1.2,-D+.02,0,0); s.put('posterL',1.7,1.2,-D+.02,0,1); s.put('plantL',2.0,0,-D+.6,0,0)
def mobile(s):
    D=s.D; r=s.r; shell(s,'fterr','wwall','cwhite',back='wblue'); front(s,'glass','white',dx=0); ceiling(s,'panel',1.3,(.97,.99,1.))
    for k in range(max(1,int((D-2.4)/1.9))):
        z=-1.75-1.9*k
        for x in(-1.1,1.1): s.put('phoned',x,0,z+.3,0,0); [s.put('phstand',x-.52+.26*i,.89,z+(.16 if q else -.16),0 if q else 180) for i in range(5) for q in(0,1)]
    for sg in(-1,1): [s.put('tv%d'%(i%4),sg*(W/2-.02),1.35,-1.4-1.6*i,90 if sg<0 else -90,0,sc=1.25) for i in range(int((D-1)/1.6))]; M=s.mod(sg*(W/2-.02),-D*.6,90 if sg<0 else -90)
    [s.put('posterL',-1.9+.76*i,1.3,-D+.02,0,[14,13,3,13,14,0][i]) for i in range(6)]; [s.put('cabinet',-.9+1.21*i,0,-D+1.05,0,0) for i in range(2)]; s.put('pos',.3,.8,-D+.85,180,0); s.put('#staff',.2,0,-D+.45,0,0); [s.put('barst',-.8+.75*i,0,-D+1.75,180,0) for i in range(3 if D>4 else 0)]; s.put('#cust',-1.1,0,-2.45 if D>4 else -1.1,180,0)
def records(s):
    D=s.D; r=s.r; shell(s,'fwood','wbrick','cblack'); front(s,'glass','black',dx=.8); ceiling(s,'track',1.1,(1,.88,.7))
    def bin_(x,z,ry): L=s.mod(x,z,ry); L('recbin',0,0,0,sku=0); [[L('lp',(q-.5)*.49,.645,-.07-.0135*i,sku=r.randrange(32),rx=-9-r.random()*7) for i in range(44)] for q in(0,1)]
    for sg in(-1,1):
        for i in range(int((D-1.4)/1.05)):
            z=-1.0-1.05*i; bin_(sg*(W/2-.72),z,90 if sg<0 else -90); L=s.mod(sg*(W/2-.02),z,90 if sg<0 else -90); [L('lp',-.35+.35*q,1.2+.42*j,.03,sku=r.randrange(32),rx=-5) for q in range(3) for j in range(3)]
            for j in range(3): box(s.sh,'oak',sg*(W/2-.03),1.185+.42*j,z,.06,.014,1.03,.001)
    D>4 and [bin_(0,-2.6-1.06*i,90 if q else -90) for i in range(int((D-4.4)/1.06)) for q in(0,1)]; s.put('dcounter',-.5,0,-D+1.3,0,0); s.put('reg',-.2,1.03,-D+1.05,0,0); s.put('hset2',-.85,1.03,-D+1.05,30,0); s.put('#staff',-.5,0,-D+.5,0,0); [s.put('lp',-1.6+.35*i,1.35+.42*j,-D+.03,0,r.randrange(32),-3) for i in range(8) for j in range(3)]; s.put('boomb',1.4,1.0 if 0 else .8,-D+.35,0,0); s.put('cabinet',1.4,0,-D+.5,0,0); pendants(s,max(1,int((D-3)/1.3)),0,-2.4,0,-1.3,1.95,2.0,(1,.84,.62)); s.put('uke',-2.2,1.5,-D+.06,0,0); s.put('#cust',-1.2,0,-2.3,-90,0); box(s.sh,'neonp',0,2.5,-D+.03,2.2,.03,.02,0)
def seat2(s,x,z,food=None,ry=0,ch='wchair',t='dtable',bench=0):
    L=s.mod(x,z,ry); L(t,0,0,0,sku=0); L('condi',.24,.735 if t=='dtable' else .74,0,90,sku=0); 
    for q in(0,1):
        if not(bench and q==0): L(ch,0,0,.62 if q else -.62,0 if (q==0) else 180,sku=0)
        if food and s.r.random()<.6: L(s.r.choice(food),0,.736,.2 if q else -.2,s.r.randrange(360),sku=s.r.randrange(200)); L('glassw',-.2,.736,.16 if q else -.16,sku=0)
def kitchen_back(s,x0,x1,z,food,k=('stove','boiler','steelctr'),ry=0,m='ramen'):
    """cooking line along a wall; x0..x1 along the module axis"""
    u=x0; i=0
    while u<x1-.5:
        n=k[i%len(k)]; w={'stove':1.2,'boiler':.6,'steelctr':1.2,'fryer':.6,'charcoal':1.}.get(n,1.2)
        if u+w>x1+.02: n='steelctr' if x1-u>=1.18 else 'boiler' if x1-u>=.6 else None; w=1.2 if n=='steelctr' else .6
        if not n: break
        yield n,u+w/2,w; u+=w+.01; i+=1
def bar(s,food,menu,noren,floor='fsq',wall='wwarm',wains='wslat',ceil='cwood',ctr='wcounter',stool='stoolw',lampk=('pendant',2),kit_=('stove','boiler','steelctr'),fr='wood',c=(1,.8,.56),extra=None,lan='lanternr',wallk='wtile',exp=1.):
    """counter restaurant: open kitchen on the right, stools along it, small tables on the left"""
    D=s.D; r=s.r; shell(s,floor,wall,ceil,wains=wains); front(s,fr,'black',dx=-.75,dw=1.5,noren=noren if fr=='wood' else None); fr!='wood' and s.put(noren,-.75,2.23,.06,0,0,sc=.8)
    zf=-1.35 if D>4 else -1.0; n=int((D+zf-.55)/1.2); L=s.mod(.55,zf-.6*n,-90)
    for i in range(n):
        u=(i-(n-1)/2)*1.2; L(ctr,u,0,0,sku=0); L('condi',u-.42,1.025,-.36,sku=0)
        for q in(-.3,.3):
            L(stool,u+q,0,.28,r.uniform(-9,9),sku=0)
            if r.random()<.62: L(r.choice(food),u+q,1.026,-.17,r.randrange(360),sku=r.randrange(200)); L('glassw',u+q-.16,1.026,-.2,sku=0)
        M=s.mod(.55+.5,zf-.6*n,-90); box(s.sh,'steelb',.55+.62,.0,zf-.6*n+u*1,.34,.86,1.2,.003)
    zc=zf-.6*n; K=s.mod(W/2-.65,zc,-90)
    for nme,u,w in kitchen_back(s,-n*.6,n*.6,0,food,kit_): 
        K(nme,u,0,0 if nme!='charcoal' else -.12,sku=0) if nme!='charcoal' else (K('steelctr',u,0,0,sku=0),K('charcoal',u,.86,-.12,sku=0))
        if nme=='stove': K('stockpot',u-.3,.735,-.33,sku=0); K('pan',u+.3,.75,-.33,sku=0); K('hood',u,2.05,.1,sku=0,sc=(.75,1,1))
        if nme=='steelctr': [K(r.choice(['bowlK','bowlW','potC','bowlS']),u-.45+.18*q,.86,-.3,sku=0) for q in range(5)]; [K('bowlK',u-.4+.2*q,.22+.06*t,-.3,sku=0) for q in range(4) for t in range(4)]
    box(s.sh,wallk,W/2-.012,0,zc,.02,2.0,n*1.2,0); box(s.sh,'steelb',W/2-.16,1.62,zc,.3,.02,n*1.2,.002); [s.put(r.choice(['bowlK','bowlW','bowlS','bowlF']),W/2-.16,1.64+.055*(t),zc-n*.6+.2+.24*q,0,0) for q in range(int(n*1.2/.24)) for t in range(r.randint(1,3))]
    M=s.mod(.93,zc,-90); [M(menu,(i-(int(n/1.6)-1)/2)*1.9,2.18,0,sku=0) for i in range(max(1,int(n/1.6)))]
    for i in range(n): lampk and pendants(s,lampk[0] and 1,.62,zc+(i-(n-1)/2)*1.2,0,0,1.72,1.15,c,lampk[0],lampk[1])
    s.put('#staff',1.5,0,zc+.4,-90,0); D>5 and s.put('#staff',1.5,0,zc-1.5,-90,0)
    m=int((D-2.3)/1.9)
    for i in range(m): z=-2.0-1.9*i; seat2(s,-1.95,z,food); pendants(s,1,-1.95,z,0,0,1.62,1.,c,lampk[0] if lampk else 'pendant',lampk[1] if lampk else 1); [s.put('frame' if i%2 else 'poster',-W/2+.02,1.35,z+.35-.7*q,90,[8,10,11,6][(i+q)%4]) for q in(0,1)]
    ceiling(s,'down',.55,(1,.88,.7)); [s.put('tan%d'%i,-1.9+.125*i,1.75,-D+.012,0,0) for i in range(8)]; [s.put('tan%d'%i,-.85+.125*i,1.75,-D+.012,0,0) for i in range(8)]; box(s.sh,'dwood',-.0,0,-D+.03,.86,2.0,.04,.004) if D>4 else None; s.put('ticketm',-2.05,0,-.72,90,0) if fr!='wood' or r.random()<.0 else None
    sample(s,1.45,-.12-.4,180,food,1.5) if 0 else None; extra and extra(s); s.put(lan,1.9,1.55,-.45,0,0) ; s.lamp('point',1.9,1.7,-.45,3,(1,.35,.15) if lan=='lanternr' else (1,.6,.3)); m>0 and s.put('#sit',-1.95,0,-2.0-.62,0,0); s.put('#cust',-.55,0,-D+1.0 if D>4 else -1.6,90,0)
def ramen(s): bar(s,['ramen','ramen','ramen','gyozap','mug'],'m_ramen','no_ramen',floor='fsq',wall='wwarm',wains='wslat',ctr='dcounter',stool='stool')
def gyudon(s): bar(s,['donb','donb','curryp','udonb'],'m_don','no_curry',floor='fsq3',wall='wwall',wains=None,ceil='cwhite',ctr='wcounter',stool='stool',fr='glass',c=(1,.92,.8),kit_=('steelctr','stove','boiler'),lan='lantern')
def udon(s): bar(s,['udonb','udonb','tempura'],'m_udon','no_udon',floor='fconc',wall='wwarm',wains='oak',ceil='cwood',kit_=('boiler','fryer','steelctr'),lan='lantern')
def tempura(s): bar(s,['tempura','tempura','udonb','sake'],'m_izaka','no_ten',floor='fdark',wall='wwarm',wains='oak',ceil='cwood',kit_=('fryer','steelctr','fryer'),lan='lantern',c=(1,.82,.6))
def gyoza(s): bar(s,['gyozap','gyozap','mug','ramen'],'m_ramen','no_gyoza',floor='fsq',wall='wyel',wains='wred' if 0 else 'wslat',ceil='cblack',ctr='dcounter',stool='stool')
def curry(s): bar(s,['curryp','curryp','mug','udonb'],'m_don','no_curry',floor='fsq3',wall='wyel',wains='wslat',ceil='cwhite',fr='glass',kit_=('stove','steelctr','boiler'),lan='lantern')
def yakitori(s):
    def ex(s): [s.put('lanternr',-2.1+.46*i,1.95,-D_-.0,0,0) for D_ in [-.3] for i in range(4)] if 0 else None
    bar(s,['kushi','kushi','mug','mug','sake'],'m_izaka','no_yaki',floor='fconc',wall='wslat',wains='wslat',ceil='cblack',ctr='dcounter',stool='stoolw',lampk=('lanternr',1),kit_=('charcoal','steelctr','charcoal'),c=(1,.5,.25))
def izakaya(s):
    D=s.D; r=s.r; food=['mug','mug','kushi','sake','gyozap','tempura','bbottle']; shell(s,'fdark','wslat','cblack',wains='dwood'); front(s,'wood',dx=.4,dw=1.6,noren='no_sake'); m=int((D-1.5)/1.75)
    for sg in(-1,1):
        for i in range(m if sg<0 else max(1,m-1 if D>4 else 1)):
            z=-1.55-1.75*i; s.put('dtablew',sg*1.72,0,z,0,0); s.put('bench',sg*1.72,0,z-1.0+.08,0,0); s.put('bench',sg*1.72,0,z+1.0-.08,180,0) if i==0 else None; [s.put('mstool' if 0 else 'ostool',sg*1.72+.3*q,0,z+.62,0,0) for q in(-1,1)] if i else None; [s.put(r.choice(food),sg*1.72-.42+.21*q,.74,z+r.uniform(-.2,.2),r.randrange(360),r.randrange(200)) for q in range(5)]; s.put('condi',sg*2.2,.74,z,90,0); pendants(s,1,sg*1.72,z,0,0,1.55,1.1,(1,.55,.28),'lanternr' if (i+(sg>0))%2 else 'lantern'); [s.put('tan%d'%((q+i)%8),sg*(W/2-.012),1.45,z-.45+.13*q,90 if sg<0 else -90,0) for q in range(8)]
    n=2; [s.put('dcounter',-1.3+1.2*i,0,-D+1.35,0,0) for i in range(3 if D>4 else 0)]; 
    if D>4:
        for j in range(3): box(s.sh,'dwood',-.1,1.05+.42*j,-D+.14,3.6,.03,.26,.004); [s.put(r.choice(['sake','sake','wine','bbottle']),-1.8+.115*i,1.08+.42*j,-D+.14,0,r.randrange(32)) for i in range(31)]
        [s.put('stoolw',-1.75+.45*i,0,-D+1.65,0,0) for i in range(8)]; [s.put(r.choice(food),-1.6+.4*i,1.03,-D+1.1,0) for i in range(8)]; s.put('barrel',2.05,0,-D+.6,0,0); s.put('#staff',-.4,0,-D+.62,0,0); [s.lamp('point',-1.2+1.1*i,2.3,-D+.5,8,(1,.65,.35)) for i in range(3)]; s.put('m_izaka',-.1,2.24,-D+.03,0,0,sc=.95)
    [s.put('lanternr',-2.0+.5*i,1.98,.0-.32,0,0) for i in range(2)]; ceiling(s,'down',.5,(1,.72,.45)); s.put('#sit',-1.72,0,-1.55-.9,0,0); s.put('#sit',1.72,0,-1.55-.9,0,0); s.put('#cust',.2,0,-D+2.3 if D>4 else -1.5,180,0)
def yakiniku(s):
    D=s.D; r=s.r; food=['mug','bowlK','gyozap','bbottle','sauc']; shell(s,'fdark','wblack','cblack',wains='wslat',back='wred'); front(s,'glass','black',dx=0); m=int((D-1.3)/1.8)
    for sg in(-1,1):
        for i in range(m):
            z=-1.5-1.8*i; s.put('dtablew',sg*1.7,0,z,0,0); s.put('bench',sg*1.7,0,z-1.0+.08,0,0); s.put('bench',sg*1.7,0,z+1.0-.08,180,0); q=kit.G(); kit.lathe(q,'black',[(.15,0),(.17,.012),(.15,.02),(.14,.0)],y=.742,seg=20); kit.lathe(q,'fire',[(.14,.744),(0,.744)],seg=16); [box(q,'steelb',0,.756,-.12+.03*k,.27,.003,.004,0) for k in range(9)]; [kit.blobm(q,'meat' if k%2 else 'meatr',-.07+.07*(k%3),.764,-.06+.06*(k//3),.03,.005,.02,8,rough=.4,seed=k) for k in range(7)]; s.sh.put(q,sg*1.7,0,z); s.put('duct',sg*1.7,1.45+1.2,z,0,0,sc=1) if 0 else kit.lathe(s.sh,'copper',[(.17,1.5),(.12,1.62),(.07,1.7),(.07,H)],x=sg*1.7,z=z,seg=18); s.lamp('point',sg*1.7+.35,1.75,z,13,(1,.72,.45)); [s.put(r.choice(food),sg*1.7+(.3 if k%2 else -.35)+r.uniform(-.06,.06),.74,z-.22+.22*(k//2),r.randrange(360),0) for k in range(5)]; pendants(s,1,sg*1.7-.35*sg,z,0,0,1.75,.5,(1,.7,.4),'pendant',2)
    if D>4: s.put('dcounter',0,0,-D+1.0,0,0); s.put('reg',.1,1.03,-D+.75,0,0); s.put('#staff',.1,0,-D+.45,0,0)
    s.put('m_izaka',0,2.0,-D+.03,0,0); ceiling(s,'down',.35,(1,.75,.5)); posters(s,-1,[-1.5-1.8*i for i in range(m)],1.35,'frame'); posters(s,1,[-1.5-1.8*i for i in range(m)],1.35,'frame'); s.put('#sit',-1.7,0,-1.5-.9,0,0); s.put('#cust',0,0,-3 if D>4 else -1.5,0,0)
def sushi(s):
    D=s.D; r=s.r; P_=['sushi','sushi2','sushi3']; shell(s,'fsq3','wwarm','cwhite',wains='oak'); front(s,'glass','black',dx=-1.2,dw=1.6); s.put('no_sushi',-1.2,2.23,.06,0,0,sc=.85); n=max(1,int((D-1.9)/1.2)); zc=-1.35-.6*n
    for sg in(-1,1):
        L=s.mod(.55+sg*.45,zc,90 if sg>0 else -90)
        for i in range(n):
            u=(i-(n-1)/2)*1.2; box(s.sh,'oak',.55+sg*.36,.72,zc+u,.42,.04,1.2,.005); box(s.sh,'slat',.55+sg*.2,0,zc+u,.05,.72,1.2,.002); box(s.sh,'oak',.55+sg*.17,.76,zc+u,.04,.22,1.2,.003)
            for q in(-.3,.3): s.put('lstool' if 0 else 'ostool',.55+sg*.78,0,zc+u+q,r.uniform(-9,9),0); [s.put(r.choice(P_),.55+sg*.42,.762,zc+u+q,90*sg,r.randrange(200)) for _ in range(1 if r.random()<.7 else 0)]; s.put('mugW' if r.random()<.5 else 'glassw',.55+sg*.32,.762,zc+u+q+.17,0,0)
    for i in range(n): u=(i-(n-1)/2)*1.2; s.put('belt',.55,.9,zc+u,90,0); [s.put(r.choice(P_),.55,.968,zc+u-.5+.2*q,90+r.uniform(-9,9),[0,8,16,24,60][r.randrange(5)]) for q in range(6) if r.random()<.85]; box(s.sh,'steelb',.55,0,zc+u,.3,.9,1.2,0); pendants(s,1,.55,zc+u,0,0,1.75,1.2,(1,.85,.66),'pendant',0); box(s.sh,'oak',.55,1.42,zc+u,.34,.025,1.2,.003); [s.put('tan%d'%((q+i*3)%8),.55+.172,1.44 if 0 else 1.18,zc+u-.5+.14*q,90,0) for q in range(8)] if 0 else None
    m=int((D-2.2)/1.9)
    for i in range(m): z=-2.1-1.9*i; seat2(s,-1.85,z,P_+['mug']); s.put('frame',-W/2+.02,1.35,z,90,[8,10,6][i%3])
    s.put('m_sushi',-1.0,1.9,-D+.03,0,0); D>4 and (s.put('counter',-1.2,0,-D+1.0,0,0),s.put('pos',-1.1,.9,-D+.72,180,0),s.put('#staff',-1.2,0,-D+.42,0,0)); s.put('m_sushi',1.3,1.9,-D+.03,0,0); ceiling(s,'panel',1.0,(1,.95,.86)); m>0 and s.put('#sit',-1.85,0,-2.1-.62,0,0)
def cafe(s,don=False,cr=False):
    D=s.D; r=s.r; shell(s,'fherr' if not don else 'fsq3','wwarm' if not don else 'wpink','cblack' if not don else 'cwhite',back='wtile' if don else 'wslat',wains=None); front(s,'glass','black' if not don else 'steelb',dx=-1.1 if not don else 0); ceiling(s,'down',.5,(1,.86,.66)); zb=-D+1.75
    xs=[-1.2,0.,1.2] if D>4 else [.0,1.2]; box(s.sh,'conc',0,0,0,.001,.001,.001,0)
    for i,x in enumerate(xs):
        s.put('pastry' if i==0 or (don and i<2) else 'cafebar',x+.35,0,zb,0,0); G=['croi','cake','don1','don2','croi'] if not don else ['don0','don1','don2','don3']
        if i==0 or (don and i<2): [[s.put('trayW',x+.35-.42+.21*q,y,zb-.3,0,0) if not don and y>9 else s.put(G[(q+j)%len(G)],x+.35-.45+.113*q*(1 if don else 2),y,zb-.2-.14*w_,r.uniform(-9,9),0) for q in range(9 if don else 5) for w_ in range(2)] for j,y in enumerate((.535,.772,1.012))]
        else: s.put('coffeem' if i==1 else 'pos',x+.35,1.05,zb-.62 if i==1 and 0 else zb-.3,180,0) if i!=1 else (s.put('coffeem',x+.35,1.05,zb-.62,180,0),)
    if D>4 and don: s.put('coffeem',1.55,1.05,zb-.62,180,0)
    s.put('grinder',2.2 if D>4 else .2,1.05 if 0 else .92,-D+.3,0,0); s.put('steelctr',1.6,0,-D+.62,0,0); s.put('steelctr',.35,0,-D+.62,0,0); [s.put('coffeec',.0+.09*(q%7),.86,-D+.2+.1*(q//7),0,0) for q in range(14)]
    for j in range(2): box(s.sh,'oak',.9,1.45+.38*j,-D+.14,2.9,.03,.26,.004); [s.put(r.choice(['mugW','mugB','teapot','mugY','jug','ramek','potT']),-.42+.21*i,1.48+.38*j,-D+.14,r.randrange(360),0) for i in range(13)]
    s.put('m_cafe' if not don else 'm_crepe',.6,2.1 if 0 else 2.2,-D+1.1,0,0); s.put('#staff',.2,0,zb-1.0+.1,0,0); D>4 and s.put('#staff',1.5,0,zb-1.0+.1,0,0)
    [s.lamp('area',x,2.0,-D+.45,12,(1,.85,.65),w=1.,h=.2) for x in(0,1.4)]; pendants(s,3,-.6,zb-.1,.9,0,1.78,1.,(1,.75,.48),'pendant',2); m=int((-zb-1.1)/1.45)
    for i in range(m):
        z=-1.35-1.45*i
        for x in((-1.75,1.6) if not(i==0 and not don) else (1.6,)):
            if x>0 and i%2==1 and not don: s.put('sofa',1.95,0,z-.1,-90,0); s.put('cofft',1.15,0,z-.1,0,0); s.put('latte',1.15,.39,z,30,0); s.put('plantM',2.1,0,z-1.05,0,0); continue
            s.put('ctable',x,0,z,0,0); s.put('wchair' if don else 'dchair',x-.62,0,z,90,0); s.put('wchair' if don else 'dchair',x+.62,0,z,-90,0); s.put('latte' if r.random()<.7 else 'coffeec',x-.13,.728,z+.05,r.randrange(360),0); (lambda q_:s.put(q_,x+.12,.728,z-.03,-90,0,sc=.5 if q_=='laptop' else 1))(r.choice(G+['laptop'])); pendants(s,1,x,z,0,0,1.8,.8,(1,.75,.48),'modl' if 0 else 'pendant',0 if don else 2)
    n=0 if don else 3; [s.put('frame',-W/2+.02,1.3,-1.6-1.3*i,90,i*3+1) for i in range(m)]; s.put('plantL',-2.1,0,-D+2.6 if D>4 else -.6,0,0); s.put('#sit',1.6-.62,0,-1.35,90,0); s.put('#cust',-.5,0,zb+.65,180,0)
def burger(s):
    D=s.D; r=s.r; food=['burger','fries','soda','burger']; shell(s,'fsq3','wwall','cwhite',back='wred',wains='wred'); front(s,'glass','red',dx=-.6); zb=-D+2.0; ceiling(s,'panel',.8,(1,.95,.86))
    [s.put('counter',-1.1+1.2*i,0,zb,0,0) for i in range(3)]; [s.put('pos',-1.1+1.2*i,.9,zb-.3,180,0) for i in range(0,3,2)]; s.put('tray',.1,.9,zb-.25,0,0); [s.put(f,.0+.13*i,.905,zb-.25,0,0) for i,f in enumerate(['burger','fries','soda'])]; [s.put('m_burger',-1.25+1.85*i,2.02,-D+1.15,0,0,sc=.97) for i in range(2)]; L=s.mod(0,-D,0); [L(n_,-1.8+i*.95 if 0 else u,0,.65,sku=0) for i,(n_,u) in enumerate((('fryer',-2.1),('fryer',-1.45),('stove',-.5),('steelctr',.75),('boiler',1.7)))]; L('hood',-1.2,2.0,.75,sku=0); [L('burger',.35+.13*i,.86,.3,sku=0) for i in range(6)]
    s.put('#staff',-1.1,0,zb-.95,0,0); D>4 and s.put('#staff',1.3,0,zb-.95,0,0); m=int((-zb-1.0)/1.9)
    for i in range(m):
        z=-1.5-1.9*i
        for x in(-1.9,1.75):
            if i==0 and x<0 and 0: continue
            seat2(s,x,z,food,0,'wchair'); s.put('tray',x,.737,z-.15,0,0); s.put('posterL' if i%2 else 'frame',np.sign(x)*(W/2-.02),1.2,z,90 if x<0 else -90,[6,4,5,10][i%4])
    m>0 and s.put('#sit',1.75,0,-1.5-.62,0,0); s.put('#cust',-1.0,0,zb+.6,180,0); s.put('sbin',2.2,0,zb+.4,0,0) if 0 else None
def crepe(s):
    D=s.D; r=s.r; shell(s,'fsq','wpink','cwhite'); front(s,'open'); ceiling(s,'down',1.0,(1,.93,.85)); z=-1.1; [s.put('pastry' if i<2 else 'counter',-1.75+1.2*i,0,z,0,0) for i in range(3)]; [s.put('crepe',-2.2+.13*i,(.54,.775,1.02)[j],z-.22,0,0) for i in range(16) for j in range(3)]; s.put('pos',.8,.9,z-.3,180,0); s.put('m_crepe',-1.0,2.12,z-.75,0,0); s.put('m_crepe',1.0,2.12,z-.75,0,0); s.put('#staff',-.4,0,z-1.05,0,0); L=s.mod(0,-D,0); [L(q,u,0,.65,sku=0) for q,u in(('steelctr',-1.6),('stove',-.35),('steelctr',.9))]; [L(q,-2.0+.22*i,.86,.3,sku=0) for i,q in enumerate(['bowlS','ricec','apple','lemon','kiwi','jug','potC'])]; posters(s,-1,[-.6],1.2); s.put('#cust',.2,0,-.45,180,0)
    if D>4: [seat2(s,1.75,-3.0-1.9*i,None) for i in range(int((D-4)/1.9))]
def game(s):
    D=s.D; r=s.r; shell(s,'frub','wblack','cblack',back='wblue'); front(s,'open'); ceiling(s,'panel',.75,(.95,.93,1.)); n=int((D-.7)/.9)
    for sg in(-1,1):
        for i in range(n):
            z=-.75-.9*i; L=s.mod(sg*(W/2-.87),z,90 if sg<0 else -90)
            if i<n-2 or D<4: L('ufo',0,0,0,sku=[161,169,175,171,167,177][(i+sg)%6]); [L(r.choice(['plush0','plush1','plush2','elef','dog','plush0']),r.uniform(-.3,.3),.815+.1*(q//6),-.2-.42*r.random(),r.randrange(-60,60),sku=r.randrange(256),rx=r.choice([0,-50,40,0])) for q in range(9)]
            else: L=s.mod(sg*(W/2-.8),z,90 if sg<0 else -90); L('arcade',0,0,0,sku=128+[33,49,51][i%3]); L('mstool',0,0,.5,sku=0,sc=.8)
    if D>4: 
        for i in range(int((D-3.2)/.9)): z=-1.6-.9*i; s.put('gacha',.2,0,z,90,161+2*i); s.put('gacha',-.2,0,z,-90,169+2*i); s.put('gacha',.2,0,z-.34,90,163+2*i); s.put('gacha',-.2,0,z-.34,-90,165+2*i)
    [s.put('arcade',-1.2+.75*i,0,-D+.8,0,128+[33,49,35,51][i]) for i in range(4)] if D>4 else None; [box(s.sh,m,x,H-.05,-D/2,.03,.03,D-.4,0) for x,m in((-1.0,'neonp'),(1.0,'neonb'))]; box(s.sh,'neonp',0,2.35,-D+.03,3.8,.03,.02,0); [s.lamp('area',sg*.9,2.55,-D/2,9,c_,w=.1,h=D*.8) for sg,c_ in((-1,(1,.3,.7)),(1,(.35,.6,1)))]; s.put('#cust',-1.1,0,-2.0,-90,0); D>5 and s.put('#cust',1.1,0,-4.4,90,0)
def karaoke(s):
    D=s.D; r=s.r; shell(s,'carpet2','wblack','cblack',back='wblue'); front(s,'glass','gold',dx=0); ceiling(s,'down',1.5,(1,.85,.72)); s.put('dcounter',-1.4,0,-2.1 if D>4 else -1.5,90,0); s.put('dcounter',-1.4,0,-3.3 if D>4 else -2.7,90,0); s.put('pos',-1.68,1.03,-2.4 if D>4 else -1.6,-90,0); s.put('#staff',-2.05,0,-2.4 if D>4 else -1.7,90,0); [s.put('tv%d'%(i%4),-W/2+.02,1.4,-1.7-1.2*i,90,0) for i in range(2)]
    n=int((D-1.6)/1.35); [s.put('kdoor',W/2-.03,0,-1.6-1.35*i,-90,0) for i in range(n)]; [s.put('tv%d'%((i+1)%4),W/2-.02,2.18 if 0 else 1.6,-1.6-1.35*i-.68,-90,0,sc=.3) for i in range(n)]; D>5 and [s.put('kdoor',-W/2+.03,0,-5.1-1.35*i,90,0) for i in range(2)]
    [s.put('kdoor',[-1.75,1.9][i],0,-D+.03,0,0) for i in range(2)]; (s.put('sofa',.1,0,-D+.62,0,0),s.put('cofft',.1,0,-D+1.5,90,0),s.put('plantM',1.45,0,-D+.5,0,0)) if D>5 else None; [s.put('mug',.0+.2*i,.39,-D+1.5,40*i,0) for i in range(2 if D>5 else 0)]; s.lamp('point',.1,2.2,-D+1.2,16,(1,.8,.65)); s.lamp('point',-1.5,2.2,-2.6,18,(1,.85,.7)); [s.put('posterL',-.65+.75*i,1.25,-D+.02,0,[3,5,9][i]) for i in range(3)]; [box(s.sh,m,x,2.5,-D/2,.03,.03,D-.3,0) for x,m in((-W/2+.03,'neonp'),(W/2-.03,'neonb'))]; [s.lamp('area',sg*2.3,2.5,-D/2,10,c_,w=.1,h=D*.8) for sg,c_ in((-1,(1,.25,.65)),(1,(.25,.5,1)))]; s.put('plantL',2.05,0,-.6,0,0); s.put('#cust',-.65,0,-2.5 if D>4 else -1.7,-90,0)
def lottery(s): booth(s,'lottery')
FOOD={'ramen':(['ramen','gyozap'],'m_ramen','no_ramen'),'gyudon':(['donb','curryp'],'m_don','no_curry'),'udon':(['udonb','tempura'],'m_udon','no_udon'),'tempura':(['tempura','udonb'],'m_izaka','no_ten'),'gyoza':(['gyozap','ramen'],'m_ramen','no_gyoza'),'curry':(['curryp','donb'],'m_don','no_curry'),'yakitori':(['kushi','mug'],'m_izaka','no_yaki'),'izakaya':(['mug','kushi','sake','gyozap'],'m_izaka','no_sake'),'yakiniku':(['kushi','mug','bowlK'],'m_izaka','no_yaki'),'sushi':(['sushi','sushi2','sushi3'],'m_sushi','no_sushi'),'cafe':(['latte','cake','croi','coffeec'],'m_cafe',None),'donut':(['don0','don1','don2','don3'],'m_crepe',None),'burger':(['burger','fries','soda'],'m_burger',None),'crepe':(['crepe','crepe','soda'],'m_crepe',None)}
def booth(s,k):
    """1.3 m deep: take-away counter for food, display window for the rest"""
    D=s.D; r=s.r; food=k in FOOD
    if food:
        f,m,no=FOOD[k]; shell(s,'fsq','wwarm' if k not in('burger','donut','crepe') else 'wpink' if k!='burger' else 'wred','cwhite',back='wtile'); sample(s,-1.62,-.1,0,f,1.5); [s.put('wcounter' if no else 'cafebar',-.2+1.2*i,0,-.12,0,0) for i in range(3)] ; s.put(m,-.0+1.0,2.05,-.18,0,0); no and s.put(no,.9,2.68,-.06,0,0,sc=.95); s.put('pos',1.9,1.03,-.4,180,0); s.put('sneeze',.4,1.03,-.1,0,0); [s.put(r.choice(f),-.05+.2*i,1.03,-.32,0) for i in range(5)]; s.put('steelctr',.4,0,-D+.35,0,0,sc=(1,1,.5)); s.put('steelctr',1.6,0,-D+.35,0,0,sc=(1,1,.5)); [s.put('bowlW',.0+.2*i,.86,-D+.16,0,0) for i in range(4)]; [s.lamp('area',x,2.6,-.6,16,(1,.88,.7),w=.9,h=.2) for x in(-1.3,1.)]; [s.put('panel',x,H,-.6,0,0) for x in(-1.3,1.)]; s.put('#staff',1.0,0,-.93,0,0); return
    shell(s,'fwood','wwall','cwhite',back={'sneaker':'wblack','game':'wblue','records':'wbrick','vintage':'wslat','ladies':'wpink','mobile':'wblue','lottery':'wyel'}.get(k,'wwarm')); front(s,'glass','black',dx=0,dw=.001) if k!='lottery' else front(s,'open'); s.door=None; [s.lamp('area',x,2.6,-.5,18,(1,.95,.88),w=.9,h=.2) for x in(-1.3,1.3)]; [s.put('panel',x,H,-.5,0,0) for x in(-1.3,1.3)]; box(s.sh,'oak',0,0,-.62,W-.02,.38,1.0,.004); y=.38
    if k in('ladies','vintage'): [s.put('#mann',-1.7+1.13*i,y,-.6,[10,-12,6,-8][i],0) for i in range(4)]; [s.put(r.choice(pr.LSHOE+['hat0','hbag']),-1.2+.6*i,y,-.3,20) for i in range(5)]
    elif k=='sneaker': [[s.put(r.choice(pr.SHOE),-2.1+.42*i,y+.02+.38*j,-1.0+.32*(j==0),90,0) for i in range(11)] for j in range(5)]; [box(s.sh,'black',0,y+.38*j,-1.05,4.6,.018,.32,.002) for j in range(1,5)]
    elif k=='mobile': [s.put('phoned',-1.4+1.4*i,y,-.4,0,0,sc=(1,.5,1)) for i in range(3)]; [s.put('phstand',-1.95+.26*i,y+.445,-.6,0) for i in range(16)]; [s.put('posterL',-1.6+.8*i,1.45,-D+.03,0,[14,13,3,14,13][i]) for i in range(5)]
    elif k=='books': [[s.put('mag' if j%2 else 'bookf',-2.2+.24*i,y+.02+.42*j,-1.05,0,r.randrange(24) if j%2 else r.randrange(24,48),-8) for i in range(19)] for j in range(4)]; [box(s.sh,'oak',0,y+.42*j,-1.08,4.7,.02,.24,.002) for j in range(1,4)]
    elif k=='records': [[s.put('lp',-2.1+.35*i,y+.02+.42*j,-1.1,0,r.randrange(32),-6) for i in range(13)] for j in range(4)]; [box(s.sh,'oak',0,y+.42*j,-1.12,4.7,.02,.14,.002) for j in range(1,4)]; s.put('boomb',1.2,y,-.4,-15,0); s.put('uke',-1.5,y,-.5,20,0)
    elif k=='glasses': [[s.put('glasses',-2.1+.2*i,y+.05+.3*j,-.6-.1*j,0) for i in range(22)] for j in range(4)]; [box(s.sh,'acryl',0,y+.04+.3*j,-.65-.1*j,4.6,.01,.18,0) for j in range(4)]; s.put('posterL',0,1.55,-D+.03,0,2,sc=1.1)
    elif k=='game': [s.put(r.choice(['plush0','plush1','plush2','elef','dog','shark']),-2.2+.29*(i%16),y+.27*(i//16),-.95+.3*(i//16==0),r.uniform(-25,25),sc=1) for i in range(48)]; [box(s.sh,'acryl',0,y+.27*j,-1.0,4.6,.01,.3,0) for j in(1,2)]
    elif k=='karaoke': [s.put('tv%d'%i,-1.7+1.13*i,1.2,-D+.05,0,0,sc=1.15) for i in range(4)]; s.put('boomb',0,y,-.5,0,0); s.put('uke',1.4,y,-.5,-15,0)
    elif k=='lottery': [s.put('cabinet',-1.25+1.22*i,0,-.35,0,0,sc=(1,1.2,.8)) for i in range(3)]; box(s.sh,'glass',0,1.0,-.35,3.7,1.1,.008,0,skip='lrud'); [s.put('poster',-2.0+.57*i,1.3,-D+.02,0,15) for i in range(8)]; s.put('#staff',0,0,-.95,0,0)
    else:
        c={'konbini':['snack','noodle','drink','rice'],'drug':['cosme','cosme2','drug','cosme']}.get(k,['kitch','toys','kitch','pots']); [row(s,s.mod(0,-1.0+.12*(j==0),0),q,4.5,y+.005+.42*j,0,1,3,hmax=.38) for j,q in enumerate(c)]; [box(s.sh,'acryl',0,y-.006+.42*j,-1.1,4.6,.01,.3,0) for j in range(1,4)]
TYPES={0:('konbini',konbini),1:('drug',drug),2:('sneaker',sneaker),3:('cafe',cafe),4:('ramen',ramen),5:('game',game),6:('ladies',fashion),7:('izakaya',izakaya),8:('karaoke',karaoke),9:('vintage',lambda s:fashion(s,True)),10:('gyudon',gyudon),11:('sushi',sushi),12:('hyaku',hyaku),13:('mobile',mobile),14:('crepe',crepe),15:('yakiniku',yakiniku),16:('glasses',glasses),17:('yakitori',yakitori),18:('books',books),19:('tempura',tempura),25:('burger',burger),26:('gyoza',gyoza),27:('donut',lambda s:cafe(s,True)),28:('lottery',None),29:('curry',curry),30:('records',records),31:('udon',udon)}
def make(t,D):
    s=Room(D,t*7+int(D)); n,f=TYPES[t]; s.name=n
    booth(s,n) if D<2 or not f else f(s); return s
