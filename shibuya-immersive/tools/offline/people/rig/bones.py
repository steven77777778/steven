F=[('Finger%d'%i,'Finger%d1'%i,'Finger%d2'%i) for i in range(5)]
K=['Pelvis','Spine','Spine1','Spine2','Neck','Head']
for s in 'LR': K+=[s+' Clavicle',s+' UpperArm',s+' Forearm',s+' Hand']+[s+' '+x for f in F for x in f]
for s in 'LR': K+=[s+' Thigh',s+' Calf',s+' Foot',s+' Toe0']
K=['Bip01 '+k for k in K]; IX={k:i for i,k in enumerate(K)}
