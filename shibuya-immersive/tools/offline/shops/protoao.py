# ambient occlusion of every prototype on its own (food in a bowl, folds of cloth): proto_ao.npz
import sys,os; sys.path.insert(0,'/tmp/claude-0/s/339932951451/scratchpad/shop'); import bake as B; from bake import *
sc=bl.reset(8,3); o={}; PP=[];NN=[];ks=[]
for l in(0,1):
    acc=[[] for _ in range(6)]; n=0
    for i,(k,v) in enumerate(pr.PROTO.items()):
        q=noglass(v[l]); off=np.array([(i%16)*12.,l*60.,(i//16)*12.]); P=q[0]+off
        for a,b in zip(acc,(P,q[1],q[2],q[3],q[4],q[5]+n)): a.append(b)
        n+=len(P); PP.append(pull(v[l])+off); NN.append(v[l][1]); ks.append((k,l,len(P)))
    bl.obj(f'l{l}',[np.concatenate(a) for a in acc],sc)
for m in bl._bm.values():
    b=m.node_tree.nodes['Principled BSDF']; [m.node_tree.links.remove(x) for x in list(m.node_tree.links) if x.to_node==b]; b.inputs['Base Color'].default_value=(.5,.5,.5,1); b.inputs['Emission Strength'].default_value=0; b.inputs['Metallic'].default_value=0
bl.world(sc,(1,1,1),1.); ob=probes(sc,np.concatenate(PP),np.concatenate(NN)); v=bake(sc,ob,32).mean(1); i=0; out={}
for k,l,n in ks: out[f'{k}.{l}']=np.clip(v[i:i+n],0,1).astype('f4'); i+=n
np.savez(S+'bk/proto_ao.npz',**out); print('AO',len(v),v.min(),v.max(),np.percentile(v,[5,50,95]))
