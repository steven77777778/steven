import random
M8,M24,M17,M25,M20,M5='Business_Male_02','Male_Adult_10','Male_Adult_09','Business_Male_06','Business_Male_03','Business_Male_01'
F13,F3,F16,F11,F12,F9='Sports_Female_02','Female_Adult_03','Business_Female_03','Female_Adult_11','Female_Adult_12','Female_Adult_09'
B={ # id: body, flags (which bare skin the body sheet shows)
 'f01':('Business_Female_01',{}),'f02':('Business_Female_03',dict(legs=.6)),'f03':('Business_Female_04',dict(chest=1.2)),'f04':('Chef_Female_01',dict(keep=[(0,0,1,.18),(.62,.68,1,1)])),
 'f05':('Female_Adult_02',dict(legs=.6,keep=[(.13,.66,.21,.8)])),'f06':('Female_Adult_03',dict(arms=1,tattoo=(510,725,695,928),chest=1.2,longhair=1)),'f07':('Female_Adult_05',dict(longhair=1)),'f08':('Female_Adult_07',dict(chest=1.2)),'f09':('Female_Adult_08',dict(arms=1,longhair=1)),
 'f10':('Female_Adult_09',dict(chest=1.2)),'f11':('Female_Adult_11',dict(legs=.6,chest=1.2,keep=[(0,0,.2,.08),(.4,0,.6,.08),(.8,0,1,.08)])),'f12':('Female_Adult_12',dict(legs=.6,chest=1.2,bangs=1,keep=[(.26,.75,.42,.9)])),'f13':('Female_Adult_14',dict(chest=1.3)),
 'f14':('Female_Adult_15',dict(legs=.6,chest=1.2)),'f15':('Sports_Female_02',dict(arms=1,chest=1.2)),
 'm01':('Male_Adult_01',dict(arms=1,legs=.6)),'m02':('Male_Adult_02',{}),'m03':('Male_Adult_03',{}),'m04':('Male_Adult_06',dict(arms=1)),'m05':('Male_Adult_07',{}),'m06':('Male_Adult_08',dict(arms=1)),'m07':('Male_Adult_09',dict(arms=1,longhair=0)),'m08':('Male_Adult_10',{}),
 'm09':('Male_Adult_11',dict(arms=1)),'m10':('Male_Adult_13',{}),'m11':('Male_Adult_14',{}),'m12':('Male_Adult_20',dict(arms=1)),'m13':('Business_Male_01',{}),'m14':('Business_Male_02',{}),'m15':('Business_Male_03',{}),'m16':('Business_Male_06',{}),'m17':('Business_Male_07',{})}
OLD={'m03','m10','m11','m17','f02'}
def cast():
    R=random.Random(20); C={}
    for i,(k,(b,f)) in enumerate(B.items()):
        fem=k[0]=='f'; tone=(['f1','f2','f1','f3','f2'][i%5] if fem else ['m2','m1','m2','m3','m1'][i%5])
        for j,v in enumerate('ab'):
            r=lambda a: R.uniform(-a,a); m=dict(cheek=r(.0035)+.001,jaw=r(.0035),chinz=r(.0035),chiny=r(.003),bridge=r(.0016)-.0006,tip=r(.0016),nosew=r(.0013)+.0003,brow=r(.0012)-.0008,lips=r(.0012),zygo=r(.0018)+.0006,wide=r(.035)+(.01 if fem else .015))
            if fem:
                P=[[(F13,1,j)],[(F3,1,0)],[(F13,.55,1-j),(F3,.45,0)],[(F13,.7,j),(F16,.3,0)],[(F3,.7,0),(F9,.3,j)],[(F13,.6,j),(F12,.4,0)],[(F13,.75,0),(F11,.25,j)]]
                src=P[(i*2+j*3)%7]; hair=R.choice(['black','soft','soft','dark','dark','brown','brown','ash','gold' if j else 'soft']); 
                if k in OLD: hair=['dark','grey'][j]
            else:
                P=[[(M8,1,j)],[(M24,1,j)],[(M17,1,j)],[(M8,.5,0),(M24,.5,1)],[(M8,.55,1),(M17,.45,0)],[(M24,.55,0),(M17,.45,1)],[(M8,.7,0),(M20,.3,j)],[(M24,.7,1),(M25,.3,j)]]
                src=P[(i*2+j*3)%8]; hair=R.choice(['black','black','soft','soft','dark','dark','brown' if j else 'black','ash' if j else 'soft'])
                if k in OLD: src=[({'m03':M24,'m10':M17,'m11':M8,'m17':M24}[k] if not j else {'m03':M8,'m10':M24,'m11':M17,'m17':M8}[k],.9,j),(b,.1,0)]; hair=['grey','black'][j] if k!='m17' else 'grey'; m['bridge']-=.0012; m['tip']-=.0008; m['brow']-=.0012  # only the age lines of the original face are kept
            C[k+v]=dict(f,body=b,src=src,tone=tone,hair=hair,m=m,make=R.uniform(.3,1) if fem else 0,share=v=='b')
    for k in ('f05','f08','f10','f14','m06','m01','m04','m09'): C[k+'a']['hair']='black'; C[k+'b']['hair']='soft'
    for k in ('f08','f14','f10','f05'):
        for v in 'ab': C[k+v]['tone']='f2'; C[k+v]['clear']=1
    C['f13a']['hair']='soft'; C['f13b']['hair']='dark'; C['m03a']['hair']='soft'
    C['f04a']['hair']='black'; C['f04b']['hair']='soft'; C['f12a'].update(hair='brown'); C['m07b'].update(hair='dark')
    return C
CAST=cast()
