import sys; sys.path.insert(0,'/tmp/claude-0/s/339932951451/scratchpad/ppl')
from lib import *; from cast import B; import os
O=S+'ppl/lod/'; os.makedirs(O,exist_ok=True)
for k in B:
    z=np.load(S+f'ppl/out/{k}a.npz'); z['V'].astype('<f4').tofile(O+k+'.pos'); np.concatenate([z['N'],z['uv']],1).astype('<f4').tofile(O+k+'.att'); 
    # draw body, head, then cards
    o=np.argsort(z['M'],kind='stable'); z['T'][o].astype('<u4').tofile(O+k+'.idx')
