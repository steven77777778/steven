# window interiors: the eight shop pictures of the original project stay in the upper half, the rendered offices fill the lower half

import cv2,numpy as np; S='/tmp/claude-0/s/339932951451/scratchpad/'
a=cv2.imread(S+'orig/src/assets/rooms.webp'); a=a[:1152]; C=576; out=np.zeros((C*4,C*4,3),np.uint8); out[:C*2]=a
for v in range(8):
    e=np.maximum(np.load(S+f'out/off{v}.npy')[...,::-1],0); L=e@np.float32([.0722,.7152,.2126]); k=.2/np.exp(np.log(L+1e-3).mean()); x=e*k; x=x*(1+x/16)/(1+x*.75); g=np.where(x<.0031308,x*12.92,1.055*np.maximum(x,1e-6)**(1/2.4)-.055); r=C*2+(v//4)*C; c=(v%4)*C; out[r:r+C,c:c+C]=(np.clip(g,0,1)*255+.5).astype(np.uint8); print(v,'gain',round(float(k),2),'mean',out[r:r+C,c:c+C].mean().round(1))
cv2.imwrite(S+'proj/src/assets/rooms.webp',out,[cv2.IMWRITE_WEBP_QUALITY,84]); cv2.imwrite(S+'out/rooms2.jpg',cv2.resize(out[C*2:],(1600,800),interpolation=cv2.INTER_AREA))
