import sys; sys.path[:0]=['/tmp/claude-0/s/339932951451/scratchpad/ppl','/tmp/claude-0/s/339932951451/scratchpad/pk','/tmp/claude-0/s/339932951451/scratchpad/bt']
from lib import *; from cast import B,CAST; from pak import Pak; import json,glob,os; from bones import K
DST=[S+'proj/public/data']; O=S+'ppl/out/'; C=np.array([[1,0,0],[0,0,1],[0,-1,0]],float)
def q16(V): return np.clip(np.round(V@C.T/2.*32767),-32767,32767).astype('<i2')
def n8(N):
    N=np.where(np.isfinite(N).all(1,keepdims=True),N,np.array([0,0,1.])); return np.clip(np.round(N@C.T*127),-127,127).astype('i1')
def ramp(n):
    import cv2; from build import HAIR; l=np.array(HAIR[n],np.float32)[None]; c=cv2.cvtColor(l,cv2.COLOR_LAB2LRGB); return np.round(np.clip(c[0],.001,1),4).tolist()
P=Pak('people'); chars=[]; opl=0
for i,k in enumerate(B):
    a=np.load(O+k+'a.npz'); b=np.load(O+k+'b.npz'); n=len(a['V']); assert len(b['V'])==n
    kd=a['kind']; pk=lambda V: np.concatenate([q16(V),(kd.astype(int)*8191).astype('<i2')[:,None]],1); nk=lambda N: np.concatenate([n8(N),np.zeros((n,1),'i1')],1)
    w=np.round(a['w']*255).astype(int); w[:,0]+=255-w.sum(1); op=os.path.exists(O+k+'a_op.png')
    P.add(k+'.p',pk(a['V'])); P.add(k+'.n',nk(a['N'])); P.add(k+'.pb',pk(b['V'])); P.add(k+'.nb',nk(b['N'])); P.add(k+'.uv',np.clip(np.round(a['uv']*65535),0,65535).astype('<u2')); P.add(k+'.si',a['ix'].astype('u1')); P.add(k+'.sw',w.astype('u1')); L=np.fromfile(S+f'ppl/lod/{k}.lod','<u4'); assert L.max()<65536; P.add(k+'.ix',L.astype('<u2'))
    ma,mb=(json.load(open(O+k+x+'.json')) for x in 'ab'); chars.append(dict(id=k,f=int(k[0]=='f'),nv=n,lod=json.load(open(S+f'ppl/lod/{k}.lod.json')),top=round(ma['topL'],1),bot=round(ma['botL'],1),op=opl if op else -1,hair=[ramp(ma['hair']),ramp(mb['hair'])])); opl+=1 if op else 0
# clips
def quat(M):
    from scipy.spatial.transform import Rotation as Ro; s=M.shape[:-2]; return Ro.from_matrix(M.reshape(-1,3,3)).as_quat().reshape(*s,4)
SEL={'walk':dict(f=['walk_neutral','walk_neutral_01','walk_neutral_02','walk_neutral_03','walk_neutral_04','walk_fast_01','walk_fast_02','walk_stroll_01','walk_slow_01','walk_self-assured'],m=['walk_neutral','walk_neutral_01','walk_neutral_02','walk_neutral_03','walk_fast_01','walk_stroll_01','walk_slow_01','walk_cool_01']),
 'run':dict(f=['run_slow_01','run_neutral'],m=['run_slow_01','run_neutral']),
 'idle':dict(f=['idle_neutral_01','idle_neutral_02','idle_look_around_01','idle_waiting_01','idle_breathe_01','idle_neutral_05'],m=['idle_neutral_01','idle_neutral_02','idle_look_around_01','idle_waiting_01','idle_breathe_01','idle_neutral_05']),
 'text':dict(f=['cell_phone_textmessage'],m=['cell_phone_textmessage']),'call':dict(f=['cell_phone_talk_01'],m=['cell_phone_talk_01']),'umb':dict(f=['umbrella_idle_01'],m=['umbrella_idle_01']),'bag':dict(f=['hold_bag_idle_01'],m=['hold_bag_idle']),
 'talk':dict(f=['gestic_talk_neutral_01','gestic_talk_neutral_02','gestic_talk_relaxed_01'],m=['gestic_talk_neutral_01','gestic_talk_neutral_02','gestic_talk_relaxed_01']),'listen':dict(f=['gestic_listen_neutral_01','gestic_listen_accept_01'],m=['gestic_listen_neutral_01','gestic_listen_accept_01']),
 'sit':dict(f=['sit_table_idle_neutral_01','sit_chair_idle_neutral_01'],m=['sit_table_idle_neutral_01','sit_chair_idle_neutral_01']),'work':dict(f=['work_table','work_mid'],m=['work_table','work_mid']),'drink':dict(f=['drink_idle'],m=['drink_idle'])}
rows=[]; clips=[]; n=0; C4=np.eye(4); C4[:3,:3]=C
for kind,g in SEL.items():
    for sx in 'fm':
        for c in g[sx]:
            p=S+f'ppl/anim/{sx}_{c}.npz'
            if not os.path.exists(p): print('missing',sx,c); continue
            z=np.load(p); SK=z['SK'].astype(float); T=len(SK)-1; mv=kind in('walk','run'); W=z['W']; sp=float(np.linalg.norm((W[-1,0,:2,3]-W[0,0,:2,3])))/(T/30.); M=C4@SK@np.linalg.inv(C4)
            if mv:  # take the travel out, keep the sway
                M=M.copy(); M[...,2,3]-=(np.arange(T+1)/T*np.linalg.norm(W[-1,0,:2,3]-W[0,0,:2,3]))[:,None]; F=np.arange(T)
            else: F=np.linspace(0,T,max(2,int(round(T/3))),endpoint=False)
            if kind=='text': F=np.arange(150,450,3.)
            if kind=='call': F=np.arange(120,480,3.) if T>520 else F
            i0=np.floor(F).astype(int); f=(F-i0)[:,None,None,None]; X=M[i0]*(1-f)+M[np.minimum(i0+1,T)]*f; U,_,Vt=np.linalg.svd(X[...,:3,:3]); X[...,:3,:3]=U@Vt
            rows.append(np.concatenate([np.round(quat(X[...,:3,:3])*32767),np.round(np.clip(X[...,:3,3]/3.,-1,1)*32767)],-1).astype('<i2')); clips.append(dict(k=kind,f=int(sx=='f'),n=c,s=n,c=len(F),fps=30 if mv else 10,v=round(sp,3) if mv else 0,pp=int(kind in('text','call')))); n+=len(F); print(clips[-1],'max |t|',np.abs(X[...,:3,3]).max().round(2))
A=np.concatenate(rows); P.add('anim',np.moveaxis(A,0,0).astype('<i2')); bd={s:(np.load(S+'ppl/raw/'+b+'.npz')['B'][:,:3,3]@C.T) for s,b in (('f','Female_Adult_03'),('m','Male_Adult_10'))}
P.meta=dict(chars=chars,clips=clips,rows=n,bones=[k[6:] for k in K],joints={s:np.round(v,4).tolist() for s,v in bd.items()}); print('rows',n); P.save(DST)
