import sys; sys.path.insert(0,'/tmp/claude-0/s/339932951451/scratchpad/ppl')
from lib import *
T=S+'ppl/tex/'; w=[]
for n in ['Business_Male_02','Male_Adult_10','Male_Adult_09','Business_Male_03','Sports_Female_02','Female_Adult_03','Business_Female_03','Female_Adult_09']: w.append(load(T+n+'_head_color.png',1024)[100:560,220:804])
a=np.hstack(w[:4]); b=np.hstack(w[4:]); m=np.hstack([np.mean(w[:3],0),np.mean([w[0],w[1]],0),np.mean(w[4:6],0),np.mean([w[4],w[4][:,::-1]],0)]).astype(np.uint8)
o=np.vstack([a,b,m]); cv2.imwrite(S+'out/ov.jpg',cv2.cvtColor(cv2.resize(o,None,fx=.8,fy=.8,interpolation=cv2.INTER_AREA),cv2.COLOR_RGB2BGR))
